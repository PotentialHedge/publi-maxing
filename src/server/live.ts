/**
 * How many bikes stand at each station right now, from the public GBFS feed (never from
 * velospot: only the rider's browser talks to it). One upstream call a minute at most, shared by
 * everyone and made only while somebody looks. A failed refresh keeps the last counts.
 */
import { z } from 'zod';

const STATUS = 'https://sharedmobility.ch/v2/gbfs/velospot/station_status';
const TTL_MS = 60_000;

const Status = z.object({
  data: z.object({
    stations: z.array(
      z.object({
        station_id: z.string(),
        vehicle_types_available: z.array(z.object({ vehicle_type_id: z.string(), count: z.number() })),
      }),
    ),
  }),
});

/** Station id → [bikes, e-bikes]. */
export type Counts = Record<string, [number, number]>;
export type Live = { at: number; stale: boolean; stations: Counts };

export function parseStatus(body: unknown): Counts {
  return Object.fromEntries(
    Status.parse(body).data.stations.map((s) => {
      // Cargo bikes count as bikes; e-scooters are left out.
      const n = (...types: string[]) =>
        s.vehicle_types_available.reduce((sum, t) => (types.includes(t.vehicle_type_id) ? sum + t.count : sum), 0);
      return [s.station_id, [n('mbike', 'hbike', 'cargo'), n('ebike')]];
    }),
  );
}

let last: { at: number; stations: Counts } | null = null;
let triedAt = 0;
let pending: Promise<void> | null = null;

async function refresh() {
  const contact = process.env.GBFS_CONTACT_EMAIL;
  if (!contact) throw new Error('Set GBFS_CONTACT_EMAIL: sharedmobility.ch requires a contact address.');
  const res = await fetch(STATUS, {
    headers: { Authorization: contact },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GBFS station_status ${res.status}`);
  last = { at: Date.now(), stations: parseStatus(await res.json()) };
}

/** The latest counts, or null when there have never been any. */
export async function liveCounts(): Promise<Live | null> {
  // Counted from the last try, not the last success, so an outage isn't hammered.
  if (!pending && Date.now() - triedAt >= TTL_MS) {
    triedAt = Date.now();
    pending = refresh()
      .catch((e) => console.error('live counts', e))
      .finally(() => (pending = null));
  }
  if (pending) await pending;
  return last && { ...last, stale: Date.now() - last.at > 2 * TTL_MS };
}
