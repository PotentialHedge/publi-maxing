import { eq, sql } from 'drizzle-orm';
import { db, schema, type Db } from '@/db';
import { parseRide, type StationIndex } from './parse';
import { stationIndex } from './stations';
import { rideHistory, type VelospotRide } from './velospot';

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

/**
 * Pulls a rider's whole history (or, with `stopWhenKnown`, only until a page brings
 * nothing new: history is newest first) and records the run.
 */
export async function importHistory(
  riderId: string,
  token: string,
  opts: { stopWhenKnown?: boolean } = {},
  d: Db = db(),
): Promise<{ seen: number; added: number }> {
  const [run] = await d.insert(schema.importRuns).values({ riderId }).returning({ id: schema.importRuns.id });
  let seen = 0;
  let added = 0;
  try {
    const st = await stationIndex(d);
    for await (const page of rideHistory(token)) {
      seen += page.length;
      const n = await storeRides(riderId, page, st, d);
      added += n;
      if (opts.stopWhenKnown && n === 0 && page.length > 0) break;
    }
    await d
      .update(schema.importRuns)
      .set({ finishedAt: sql`now()`, ridesSeen: seen, ridesNew: added })
      .where(eq(schema.importRuns.id, run.id));
    await d
      .update(schema.riders)
      .set({ lastImportAt: sql`now()` })
      .where(eq(schema.riders.id, riderId));
    return { seen, added };
  } catch (err) {
    await d
      .update(schema.importRuns)
      .set({ finishedAt: sql`now()`, ridesSeen: seen, ridesNew: added, error: String(err).slice(0, 500) })
      .where(eq(schema.importRuns.id, run.id));
    throw err;
  }
}
