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
 * What to prove next after a page. History is newest first, so once the first import is
 * done (`resumeAt` null) a page with nothing new means we have caught up. While it is
 * still going, a page with nothing new is only the part we already have: skip ahead to
 * `resumeAt`, and keep going until a short page, the end of their history.
 */
export function nextStep(
  page: { offset: number; limit: number; count: number; added: number },
  resumeAt: number | null,
): { more: boolean; nextOffset: number; resumeAt: number | null } {
  const end = page.offset + page.limit;
  if (page.count < page.limit) return { more: false, nextOffset: end, resumeAt: null };
  if (resumeAt === null) return { more: page.added > 0, nextOffset: end, resumeAt };
  const nextOffset = page.added === 0 && resumeAt > end ? resumeAt : end;
  return { more: true, nextOffset, resumeAt: Math.max(resumeAt, nextOffset) };
}

/**
 * Stores ride pages that came in a TLSNotary proof and records the run. `more`: the
 * browser should prove from `nextOffset` next (see `nextStep`).
 */
export async function importPages(
  riderId: string,
  pages: ProvenPage[],
  d: Db = db(),
): Promise<{ seen: number; added: number; more: boolean; nextOffset: number; complete: boolean }> {
  const [run] = await d.insert(schema.importRuns).values({ riderId }).returning({ id: schema.importRuns.id });
  let seen = 0;
  let added = 0;
  let more = false;
  let nextOffset = 0;
  try {
    const [rider] = await d
      .select({ resumeAt: schema.riders.historyResumeAt })
      .from(schema.riders)
      .where(eq(schema.riders.id, riderId));
    let resumeAt = rider?.resumeAt ?? null;
    const st = await stationIndex(d);
    for (const page of [...pages].sort((a, b) => a.offset - b.offset)) {
      const rides = parseRides(page.rides);
      seen += page.rides.length;
      const n = await storeRides(riderId, rides, st, d);
      added += n;
      ({ more, nextOffset, resumeAt } = nextStep(
        { offset: page.offset, limit: page.limit, count: page.rides.length, added: n },
        resumeAt,
      ));
    }
    await d
      .update(schema.importRuns)
      .set({ finishedAt: sql`now()`, ridesSeen: seen, ridesNew: added })
      .where(eq(schema.importRuns.id, run.id));
    await d
      .update(schema.riders)
      .set({ lastImportAt: sql`now()`, historyResumeAt: resumeAt })
      .where(eq(schema.riders.id, riderId));
    return { seen, added, more, nextOffset, complete: resumeAt === null };
  } catch (err) {
    await d
      .update(schema.importRuns)
      .set({ finishedAt: sql`now()`, ridesSeen: seen, ridesNew: added, error: String(err).slice(0, 500) })
      .where(eq(schema.importRuns.id, run.id));
    throw err;
  }
}
