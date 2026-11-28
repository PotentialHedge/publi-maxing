/**
 * What the same trips would roughly have cost on ZVV trams and buses instead.
 *
 * An estimate, and labelled as one wherever it is shown. Prices are ZVV single
 * tickets, 2nd class, full fare, for the city of Zürich (zone 110, which counts
 * as two zones). Update them here when ZVV changes its fares.
 */
export const FARES = {
  /** Kurzstrecke: a few stops, valid 30 minutes. */
  short: { rappen: 280, validS: 30 * 60, label: 'Kurzstrecke' },
  /** 1 hour, zone 110. */
  hour: { rappen: 460, validS: 60 * 60, label: '1 h, zone 110' },
  /** 24 hours, zone 110: nobody would buy more single tickets than this in a day. */
  day: { rappen: 920, label: '24 h, zone 110' },
} as const;

/** Straight-line station-to-station distance up to which a trip counts as a Kurzstrecke. */
export const SHORT_TRIP_M = 1500;
/** Shorter rides are false starts (a bike that wouldn't unlock, a swap), not trips. */
export const MIN_TRIP_S = 60;

export type FareRide = {
  startedAt: Date;
  endedAt: Date;
  durationS: number;
  distanceM: number | null;
  /** Started and ended at the same station: a loop, not a trip a tram would replace. */
  roundTrip: boolean;
  /** Europe/Zurich calendar day, YYYY-MM-DD. */
  day: string;
};

export type TicketEstimate = {
  /** Rides that replaced a tram or bus trip. */
  trips: number;
  /** Tickets those trips would have needed (a ticket can cover several rides). */
  tickets: number;
  short: number;
  hour: number;
  /** Days where a 24 h ticket would have been the cheaper buy. */
  dayPasses: number;
  rappen: number;
};

/**
 * Walks the rides in order and buys the cheapest ticket a rider would plausibly
 * have bought for each trip: a Kurzstrecke for short hops, otherwise a 1 h ticket,
 * reusing a still-valid ticket for a trip that ends before it runs out, and capping
 * each day at the price of a 24 h ticket.
 */
export function estimateTickets(rides: FareRide[]): TicketEstimate {
  const trips = rides
    .filter((r) => !r.roundTrip && r.durationS >= MIN_TRIP_S)
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const byDay = new Map<string, { short: number; hour: number; rappen: number }>();
  let validUntil = 0;
  for (const r of trips) {
    if (r.endedAt.getTime() <= validUntil) continue;
    const d = byDay.get(r.day) ?? { short: 0, hour: 0, rappen: 0 };
    const short = r.distanceM != null && r.distanceM <= SHORT_TRIP_M && r.durationS <= FARES.short.validS;
    const f = short ? FARES.short : FARES.hour;
    if (short) d.short++;
    else d.hour++;
    d.rappen += f.rappen;
    validUntil = r.startedAt.getTime() + f.validS * 1000;
    byDay.set(r.day, d);
  }
  const out: TicketEstimate = { trips: trips.length, tickets: 0, short: 0, hour: 0, dayPasses: 0, rappen: 0 };
  for (const d of byDay.values()) {
    if (d.rappen > FARES.day.rappen) {
      out.dayPasses++;
      out.tickets++;
      out.rappen += FARES.day.rappen;
    } else {
      out.short += d.short;
      out.hour += d.hour;
      out.tickets += d.short + d.hour;
      out.rappen += d.rappen;
    }
  }
  return out;
}
