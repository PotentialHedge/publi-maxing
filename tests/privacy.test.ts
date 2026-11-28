import { describe, expect, it } from 'vitest';
import { publicView, vagueCount, type RiderStats } from '@/server/stats';

describe('vagueCount', () => {
  it('rounds down to a rough step', () => {
    expect([0, 1, 2, 4, 5, 9, 10, 19, 20, 49, 50, 99, 100, 981].map(vagueCount)).toEqual([
      '0',
      '1',
      '2+',
      '2+',
      '5+',
      '5+',
      '10+',
      '10+',
      '20+',
      '20+',
      '50+',
      '50+',
      '100+',
      '100+',
    ]);
  });
});

describe('publicView', () => {
  const s = {
    totals: { rides: 3, totalS: 900, firstRide: '2026-03-01T22:30:00.000Z', lastRide: '2026-11-28T07:12:00.000Z' },
    heat: [{ dow: 0, hour: 7, rides: 3 }],
    topStations: [{ name: 'Home', rides: 3 }],
    topRoutes: [{ fromId: '1', toId: '2' }],
    recent: [{ startedAt: '2026-11-28T07:12:00.000Z' }],
    fees: { rappen: 250, rides: 1, maxRappen: 250 },
    tickets: { trips: 3, tickets: 3, rappen: 1380, cities: [{ cityId: '36', trips: 3, tickets: 3, rappen: 1380 }] },
    months: [{ month: '2026-11', rides: 3, totalS: 900 }],
  } as unknown as RiderStats;

  it('drops when and where someone rides, and their fees', () => {
    const p = publicView(s);
    expect(p.heat).toEqual([]);
    expect(p.topStations).toEqual([]);
    expect(p.topRoutes).toEqual([]);
    expect(p.recent).toEqual([]);
    expect(p.fees).toMatchObject({ rappen: 0, rides: 0, maxRappen: 0 });
    // The ticket total stays; the cities it was earned in do not.
    expect(p.tickets).toMatchObject({ tickets: 3, rappen: 1380, cities: [] });
    expect(p.months).toEqual(s.months);
  });

  it('keeps only the Zürich day of the first ride, and no last ride', () => {
    const p = publicView(s);
    expect(p.totals.lastRide).toBeNull();
    // 22:30 UTC on 1 March is 23:30 in Zürich: still 1 March, and no time of day.
    expect(p.totals.firstRide).toBe('2026-03-01T00:00:00+01:00');
  });
});
