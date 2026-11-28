/**
 * Bike routes on the road network between two stations, from the public FOSSGIS OSRM
 * bike router. Each pair is fetched once and cached in `road_paths`. Calls are serialised
 * and spaced out to respect the router's usage policy.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/db';
import { ZURICH_REGION } from './stations';

const ROUTER = 'https://routing.openstreetmap.de/routed-bike/route/v1/driving';
const GAP_MS = 1100;

export type RoadPath = { coords: [number, number][]; distanceM: number; durationS: number };

let queue: Promise<unknown> = Promise.resolve();
let last = 0;
const inflight = new Map<string, Promise<RoadPath | null>>();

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

async function fetchRoute(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const res = await fetch(`${ROUTER}/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`, {
    headers: { 'User-Agent': 'publimaxxing (https://publi.potentialhedge.com)' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;
  const d = (await res.json()) as {
    code: string;
    routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
  };
  const r = d.code === 'Ok' ? d.routes?.[0] : undefined;
  if (!r) return null;
  // ~1 m precision is plenty and keeps the cache small.
  const coords = r.geometry.coordinates.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)] as [number, number]);
  return { coords, distanceM: Math.round(r.distance), durationS: Math.round(r.duration) };
}

/** The cached or freshly fetched road path between two Zürich stations, or null. */
export async function roadPath(fromId: string, toId: string): Promise<RoadPath | null> {
  const t = schema.roadPaths;
  const [hit] = await db()
    .select({ coords: t.coords, distanceM: t.distanceM, durationS: t.durationS })
    .from(t)
    .where(and(eq(t.fromId, fromId), eq(t.toId, toId)))
    .limit(1);
  if (hit) return hit;
  const key = `${fromId}>${toId}`;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    const st = await db()
      .select({ id: schema.stations.id, lat: schema.stations.lat, lon: schema.stations.lon })
      .from(schema.stations)
      .where(and(eq(schema.stations.regionId, ZURICH_REGION), inArray(schema.stations.id, [fromId, toId])));
    const a = st.find((s) => s.id === fromId);
    const b = st.find((s) => s.id === toId);
    if (!a || !b || fromId === toId) return null;
    const path = await throttled(() => fetchRoute(a, b)).catch(() => null);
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
