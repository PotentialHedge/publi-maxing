/**
 * Fills `road_paths` with the bike route between every ordered pair of stations in the same
 * city (src/lib/cities.ts), so the map never routes on the fly. Skips pairs that are already cached, so it can be
 * re-run after a station refresh.
 *
 * Needs our own OSRM bike router (never the public one: bulk use breaks its policy):
 *   ./scripts/osrm-prepare.sh
 *   docker compose -f docker-compose.dev.yml --profile routing up -d osrm
 *   OSRM_URL=http://127.0.0.1:55500 npm run paths:precompute -- [concurrency=8]
 *
 * In production, build the same OSRM data on the server (Zürich's 86k pairs take about
 * 6 minutes and 29 MB; all cities together are about 420k pairs) and run the router only for the job, capped so it doesn't crowd the
 * host's other services:
 *   docker run -d --name pm-osrm --cpus=4 --memory=4g --network publimaxing_default \
 *     -v "$OSRM_DATA:/data:ro" ghcr.io/project-osrm/osrm-backend:v6.0.0 osrm-routed --algorithm mld /data/switzerland.osrm
 *   docker run --rm --cpus=2 --env-file .env.production -e OSRM_URL=http://pm-osrm:5000 \
 *     --network publimaxing_default publimaxing-tools npm run paths:precompute -- 4
 *   docker rm -f pm-osrm
 */
import 'dotenv/config';
import { inArray } from 'drizzle-orm';
import { db, pool, schema } from '@/db';
import { osrmRoute, PUBLIC_ROUTER, roadPathRow } from '@/server/roads';
import { CITY_IDS } from '@/lib/cities';

async function main() {
  const base = process.env.OSRM_URL;
  if (!base) throw new Error('set OSRM_URL to our own OSRM bike router (see the header of this script)');
  if (base.startsWith(PUBLIC_ROUTER)) throw new Error('refusing to bulk-route against the public router');
  const conc = Number(process.argv[2] ?? 8);

  const st = await db()
    .select({
      id: schema.stations.id,
      lat: schema.stations.lat,
      lon: schema.stations.lon,
      regionId: schema.stations.regionId,
    })
    .from(schema.stations)
    .where(inArray(schema.stations.regionId, CITY_IDS));
  const have = new Set(
    (await db().select({ f: schema.roadPaths.fromId, t: schema.roadPaths.toId }).from(schema.roadPaths)).map(
      (r) => `${r.f}>${r.t}`,
    ),
  );
  const todo = st.flatMap((a) =>
    st.filter((b) => b.regionId === a.regionId && b.id !== a.id && !have.has(`${a.id}>${b.id}`)).map((b) => [a, b]),
  );
  console.log(`${st.length} stations, ${have.size} pairs cached, ${todo.length} to route`);

  const batch: ReturnType<typeof roadPathRow>[] = [];
  const flush = async () => {
    if (!batch.length) return;
    await db().insert(schema.roadPaths).values(batch.splice(0)).onConflictDoNothing();
  };
  let done = 0;
  let none = 0;
  let failed = 0;
  let next = 0;
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: conc }, async () => {
      while (next < todo.length) {
        const [a, b] = todo[next++];
        // "No route" is cached like a route; a transient error is left for the next run.
        try {
          const p = await osrmRoute(base, a, b, 30_000);
          if (!p) none++;
          batch.push(roadPathRow(a.id, b.id, p));
        } catch {
          failed++;
        }
        if (batch.length >= 500) await flush();
        if (++done % 5000 === 0)
          console.log(
            `${done}/${todo.length} (${Math.round((Date.now() - t0) / 1000)} s, ${none} no route, ${failed} failed)`,
          );
      }
    }),
  );
  await flush();
  const [{ n }] = (
    await pool().query<{ n: number }>(
      `select count(*)::int as n from road_paths p join stations a on a.id = p.from_id where a.region_id = any($1)`,
      [CITY_IDS],
    )
  ).rows;
  console.log(
    `done: ${n} pairs cached (${none} new without a route), ${failed} failed (re-run to retry), ${Math.round((Date.now() - t0) / 1000)} s`,
  );
  await pool().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
