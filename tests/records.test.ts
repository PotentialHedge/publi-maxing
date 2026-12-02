import { describe, expect, it } from 'vitest';
import { parseRecord, rankBy, recordsFor, yourRecords, type RecordRow } from '@/lib/records';

const row = (riderId: string, o: Partial<RecordRow>): RecordRow => ({
  riderId,
  nickname: riderId,
  totalS: 0,
  rides: 0,
  distanceM: 0,
  longestS: 0,
  days: 0,
  streak: 0,
  monthS: 0,
  month: null,
  weekS: 0,
  week: null,
  ...o,
});

const list = [
  row('a', { totalS: 900, rides: 3, streak: 2, longestS: 0 }),
  row('b', { totalS: 600, rides: 3, streak: 5, longestS: 400 }),
  row('c', { totalS: 300, rides: 1, streak: 1, longestS: 300 }),
];

describe('rankBy', () => {
  it('shares a rank on ties, ordered by time, and drops riders without the record', () => {
    expect(rankBy(list, 'rides').map((r) => [r.riderId, r.rank])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 3],
    ]);
    expect(rankBy(list, 'longest').map((r) => r.riderId)).toEqual(['b', 'c']);
  });
});

describe('yourRecords', () => {
  it('puts the best placing first', () => {
    const mine = yourRecords(list, 'b');
    expect(mine[0]).toMatchObject({ rank: 1, of: 3, key: 'rides' });
    expect(mine.find((r) => r.key === 'time')).toMatchObject({ rank: 2, of: 3 });
  });
});

describe('records per window', () => {
  it('offers the biggest month and week only over a year or more', () => {
    expect(recordsFor('all')).toContain('month');
    expect(recordsFor('month')).not.toContain('week');
    expect(recordsFor('week')).not.toContain('streak');
    expect(parseRecord('month', '2026-11')).toBe('time');
    expect(parseRecord('streak', 'all')).toBe('streak');
  });
});
