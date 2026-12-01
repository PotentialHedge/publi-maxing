import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncDue } from '@/lib/velospot-browser';

// Days are local: pin the zone so the tests mean the same everywhere.
const tz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Zurich';
});
afterAll(() => {
  process.env.TZ = tz;
});

const at = (s: string) => new Date(s).getTime();

describe('syncDue', () => {
  it('syncs on the first visit of a new day, though less than 24 hours passed', () => {
    expect(syncDue(at('2026-12-01T20:00'), at('2026-12-02T08:00'))).toBe(true);
  });
  it('does not sync twice in a day', () => {
    expect(syncDue(at('2026-12-02T08:00'), at('2026-12-02T22:00'))).toBe(false);
  });
  it('counts the small hours as the evening before', () => {
    expect(syncDue(at('2026-12-01T22:00'), at('2026-12-02T01:30'))).toBe(false);
  });
  it('waits a few hours across the 04:00 boundary', () => {
    expect(syncDue(at('2026-12-02T03:30'), at('2026-12-02T04:30'))).toBe(false);
    expect(syncDue(at('2026-12-02T03:30'), at('2026-12-02T07:00'))).toBe(true);
  });
  it('always syncs after 24 hours, which retries rely on', () => {
    expect(syncDue(at('2026-12-02T05:00'), at('2026-12-03T05:00'))).toBe(true);
  });
});
