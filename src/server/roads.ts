/**
 * Bike routes on the road network between two stations. Every pair within a city is computed once
 * and cached in `road_paths` for good: precomputed in bulk (scripts/precompute-paths.ts,
 * against our own OSRM), and a pair that is still missing (a new station) is fetched once
 * on demand. "No route" is a final answer too and is cached as a row without a path; only
 * transient failures (router down, timeout) are retried.
 *
 * On-demand calls go to OSRM_URL when it is set, else to the public FOSSGIS bike router,
 * serialised and spaced out to respect its usage policy. Bulk runs never use the public one.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/db';
import { encodePolyline, simplify, type LonLat } from '@/lib/polyline';
import { CITY_IDS } from '@/lib/cities';

export const PUBLIC_ROUTER = 'https://routing.openstreetmap.de/routed-bike';
const GAP_MS = 1100;

export type RoadPath = { polyline: string; distanceM: number; durationS: number };
type Pt = { lat: number; lon: number };

/** OSRM codes that mean there is no route between the points: final, so they are cached. */
const NO_ROUTE_CODES = new Set(['NoRoute', 'NoSegment']);

/**
 * One route from an OSRM server (base URL without /route/v1). Null means OSRM says there
 * is no route; anything transient (network, timeout, 5xx, rate limit) throws instead.
 */
export async function osrmRoute(base: string, a: Pt, b: Pt, timeoutMs = 15_000): Promise<RoadPath | null> {
  const res = await fetch(
    `${base}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`,
    {
      headers: { 'User-Agent': 'publimaxxing (https://publi.potentialhedge.com)' },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  // OSRM answers "no route" with a 400 and a JSON code, so read the body before the status.
  const d = (await res.json().catch(() => null)) as {
    code?: string;
    routes?: { distance: number; duration: number; geometry: { coordinates: LonLat[] } }[];
  } | null;
  if (d?.code && NO_ROUTE_CODES.has(d.code)) return null;
  const r = res.ok && d?.code === 'Ok' ? d.routes?.[0] : undefined;
  if (!r) throw new Error(`osrm: ${res.status} ${d?.code ?? 'no body'}`);
  return {
    polyline: encodePolyline(simplify(r.geometry.coordinates)),
    distanceM: Math.round(r.distance),
    durationS: Math.round(r.duration),
  };
}

/** The `road_paths` row for a pair; a null path is stored as "no route" (null columns). */
export function roadPathRow(fromId: string, toId: string, path: RoadPath | null) {
  return {
    fromId,
    toId,
    polyline: path?.polyline ?? null,
    distanceM: path?.distanceM ?? null,
    durationS: path?.durationS ?? null,
  };
}

let queue: Promise<unknown> = Promise.resolve();
let last = 0;
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return fn();
  });
  queue = run.catch(() => {});
  return run;
}

const inflight = new Map<string, Promise<RoadPath | null>>();

/**
 * The road path between two stations of the same city: from the cache, or fetched once and
 * cached for good. Null if there is no route (or the stations are in different cities).
 * Throws on a transient router failure (nothing cached).
 */
export async function roadPath(fromId: string, toId: string): Promise<RoadPath | null> {
  const t = schema.roadPaths;
  const [hit] = await db()
    .select({ polyline: t.polyline, distanceM: t.distanceM, durationS: t.durationS })
    .from(t)
    .where(and(eq(t.fromId, fromId), eq(t.toId, toId)))
    .limit(1);
  if (hit) return hit.polyline === null ? null : (hit as RoadPath);
  const key = `${fromId}>${toId}`;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    if (fromId === toId) return null;
    const st = await db()
      .select({
        id: schema.stations.id,
        lat: schema.stations.lat,
        lon: schema.stations.lon,
        regionId: schema.stations.regionId,
      })
      .from(schema.stations)
      .where(and(inArray(schema.stations.regionId, CITY_IDS), inArray(schema.stations.id, [fromId, toId])));
    const a = st.find((s) => s.id === fromId);
    const b = st.find((s) => s.id === toId);
    if (!a || !b || a.regionId !== b.regionId) return null;
    const own = process.env.OSRM_URL;
    const path = await (own ? osrmRoute(own, a, b) : throttled(() => osrmRoute(PUBLIC_ROUTER, a, b)));
    await db()
      .insert(t)
      .values(roadPathRow(fromId, toId, path))
      .onConflictDoNothing();
    return path;
  })();
  inflight.set(key, p);
  try {
    return await p;
  } finally {
    inflight.delete(key);
  }
}
