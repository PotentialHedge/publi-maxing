import { eq, sql } from 'drizzle-orm';
import { db, schema, type Db } from '@/db';
import { parseRide, type StationIndex } from './parse';
import { stationIndex } from './stations';
import { parseRides, type VelospotRide } from './velospot-ride';

/** Upserts parsed rides for one rider. Returns how many were new. */
export async function storeRides(riderId: string, rides: VelospotRide[], st: StationIndex, d: Db = db()) {
  const rows = rides.flatMap((r) => {
    const p = parseRide(r, st);
    return p ? [{ ...p, riderId }] : [];
  });
  if (rows.length === 0) return 0;
  const inserted = await d
    .insert(schema.rides)
    .values(rows)
    // A charge can be settled after the ride first shows up, so refresh it on re-import.
    .onConflictDoUpdate({ target: schema.rides.pbRideId, set: { feeRappen: sql`excluded.fee_rappen` } })
    .returning({ isNew: sql<boolean>`xmax = 0` });
  return inserted.filter((r) => r.isNew).length;
}

export type ProvenPage = { offset: number; limit: number; rides: unknown[] };

/**
 * Stores ride pages that came in a TLSNotary proof (newest first) and records the run.
 * `more`: the last page was full and still brought new rides, so the browser should
 * prove the next pages (history is newest first, so a page with nothing new means we
 * are caught up).
 */
export async function importPages(
  riderId: string,
  pages: ProvenPage[],
  d: Db = db(),
): Promise<{ seen: number; added: number; more: boolean; nextOffset: number }> {
  const [run] = await d.insert(schema.importRuns).values({ riderId }).returning({ id: schema.importRuns.id });
  let seen = 0;
  let added = 0;
  let more = false;
  let nextOffset = 0;
  try {
    const st = await stationIndex(d);
    for (const page of [...pages].sort((a, b) => a.offset - b.offset)) {
      const rides = parseRides(page.rides);
      seen += page.rides.length;
      const n = await storeRides(riderId, rides, st, d);
      added += n;
      nextOffset = page.offset + page.limit;
      more = page.rides.length === page.limit && n > 0;
    }
    await d
      .update(schema.importRuns)
      .set({ finishedAt: sql`now()`, ridesSeen: seen, ridesNew: added })
      .where(eq(schema.importRuns.id, run.id));
    await d
      .update(schema.riders)
      .set({ lastImportAt: sql`now()` })
      .where(eq(schema.riders.id, riderId));
    return { seen, added, more, nextOffset };
  } catch (err) {
    await d
      .update(schema.importRuns)
      .set({ finishedAt: sql`now()`, ridesSeen: seen, ridesNew: added, error: String(err).slice(0, 500) })
      .where(eq(schema.importRuns.id, run.id));
    throw err;
  }
}
