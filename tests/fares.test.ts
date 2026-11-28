import { describe, expect, it } from 'vitest';
import { estimateTickets, estimateTicketsByCity, FARES, type FareRide } from '@/lib/fares';

const ZVV = FARES['36'];

const ride = (start: string, min: number, distanceM: number | null, roundTrip = false): FareRide => {
  const startedAt = new Date(start);
  return {
    startedAt,
    endedAt: new Date(startedAt.getTime() + min * 60_000),
    durationS: min * 60,
    distanceM,
    roundTrip,
    day: start.slice(0, 10),
  };
};

describe('estimateTickets', () => {
  it('buys a Kurzstrecke for a short hop and a 1 h ticket otherwise', () => {
    const e = estimateTickets([ride('2026-11-02T08:00:00Z', 5, 900), ride('2026-11-03T08:00:00Z', 15, 3000)]);
    expect(e).toMatchObject({ trips: 2, tickets: 2, short: 1, hour: 1 });
    expect(e.rappen).toBe(ZVV.short!.rappen + ZVV.hour.rappen);
  });

  it('reuses a ticket that is still valid when the next ride ends', () => {
    const e = estimateTickets([ride('2026-11-02T08:00:00Z', 15, 3000), ride('2026-11-02T08:30:00Z', 15, 3000)]);
    expect(e).toMatchObject({ trips: 2, tickets: 1 });
  });

  it('skips loops and false starts', () => {
    const e = estimateTickets([ride('2026-11-02T08:00:00Z', 20, 0, true), ride('2026-11-02T10:00:00Z', 0.5, 800)]);
    expect(e).toMatchObject({ trips: 0, tickets: 0, rappen: 0 });
  });

  it('caps a busy day at a 24 h ticket', () => {
    const e = estimateTickets(
      [8, 10, 12, 14].map((h) => ride(`2026-11-02T${String(h).padStart(2, '0')}:00:00Z`, 15, 3000)),
    );
    expect(e).toMatchObject({ trips: 4, tickets: 1, dayPasses: 1, rappen: ZVV.day!.rappen });
  });
});

describe('estimateTicketsByCity', () => {
  it('prices each city at its own fares and leaves out rides without one', () => {
    const at = (cityId: string | null, start: string) => ({ ...ride(start, 15, 3000), cityId });
    const e = estimateTicketsByCity([
      at('36', '2026-11-02T08:00:00Z'),
      at('36', '2026-11-03T08:00:00Z'),
      at(null, '2026-11-04T08:00:00Z'),
      at('no-such-city', '2026-11-05T08:00:00Z'),
    ]);
    expect(e).toMatchObject({ trips: 2, tickets: 2, rappen: 2 * ZVV.hour.rappen });
    expect(e.cities).toEqual([expect.objectContaining({ cityId: '36', trips: 2 })]);
  });

  it('does not let a ticket bought in one city cover a ride in another', () => {
    const fares = Object.keys(FARES);
    if (fares.length < 2) return;
    const [a, b] = fares;
    const e = estimateTicketsByCity([
      { ...ride('2026-11-02T08:00:00Z', 15, 3000), cityId: a },
      { ...ride('2026-11-02T08:20:00Z', 15, 3000), cityId: b },
    ]);
    expect(e.tickets).toBe(2);
  });
});
