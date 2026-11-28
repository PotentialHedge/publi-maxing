/**
 * Bike routes on the road network between two stations. Every Zürich pair is meant to be
 * precomputed into `road_paths` (scripts/precompute-paths.ts, against our own OSRM). A pair
 * that is missing (a new station) is fetched once on demand and cached.
 *
 * On-demand calls go to OSRM_URL when it is set, else to the public FOSSGIS bike router,
 * serialised and spaced out to respect its usage policy. Bulk runs never use the public one.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/db';
import { encodePolyline, simplify, type LonLat } from '@/lib/polyline';
import { ZURICH_REGION } from './stations';

export const PUBLIC_ROUTER = 'https://routing.openstreetmap.de/routed-bike';
const GAP_MS = 1100;

export type RoadPath = { polyline: string; distanceM: number; durationS: number };
type Pt = { lat: number; lon: number };

/** One route from an OSRM server (base URL without /route/v1). */
export async function osrmRoute(base: string, a: Pt, b: Pt, timeoutMs = 15_000): Promise<RoadPath | null> {
  const res = await fetch(
    `${base}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`,
    {
      headers: { 'User-Agent': 'publimaxxing (https://publi.potentialhedge.com)' },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!res.ok) return null;
  const d = (await res.json()) as {
    code: string;
    routes?: { distance: number; duration: number; geometry: { coordinates: LonLat[] } }[];
  };
  const r = d.code === 'Ok' ? d.routes?.[0] : undefined;
  if (!r) return null;
  return {
    polyline: encodePolyline(simplify(r.geometry.coordinates)),
    distanceM: Math.round(r.distance),
    durationS: Math.round(r.duration),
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

/** The cached road path between two Zürich stations, fetched once if missing. Null if there is none. */
export async function roadPath(fromId: string, toId: string): Promise<RoadPath | null> {
  const t = schema.roadPaths;
  const [hit] = await db()
    .select({ polyline: t.polyline, distanceM: t.distanceM, durationS: t.durationS })
    .from(t)
    .where(and(eq(t.fromId, fromId), eq(t.toId, toId)))
    .limit(1);
  if (hit) return hit;
  const key = `${fromId}>${toId}`;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    if (fromId === toId) return null;
    const st = await db()
      .select({ id: schema.stations.id, lat: schema.stations.lat, lon: schema.stations.lon })
      .from(schema.stations)
      .where(and(eq(schema.stations.regionId, ZURICH_REGION), inArray(schema.stations.id, [fromId, toId])));
    const a = st.find((s) => s.id === fromId);
    const b = st.find((s) => s.id === toId);
    if (!a || !b) return null;
    const own = process.env.OSRM_URL;
    const path = await (own ? osrmRoute(own, a, b) : throttled(() => osrmRoute(PUBLIC_ROUTER, a, b))).catch(() => null);
    if (path)
      await db()
        .insert(t)
        .values({ fromId, toId, ...path })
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
