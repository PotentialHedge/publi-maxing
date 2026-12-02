/**
 * The records riders are ranked by. One leaderboard sorts by any of them, and the home page
 * shows a rider where they stand in each. Everything here is an aggregate: a longest ride is
 * a duration without a date, and a biggest month or week names the month only.
 */
import { hms, int, km } from './format';

/** One rider's records in a time window (and city). */
export type RecordRow = {
  riderId: string;
  nickname: string;
  totalS: number;
  rides: number;
  /** Straight line between the stations. */
  distanceM: number;
  /** The longest plausible ride. */
  longestS: number;
  /** Days with at least one ride (Zürich time). */
  days: number;
  /** Most consecutive days with a ride. */
  streak: number;
  /** The biggest calendar month by time, and which month ("Nov 2026"). */
  monthS: number;
  month: string | null;
  /** The biggest ISO week by time, labelled with the month it starts in. */
  weekS: number;
  week: string | null;
};

export const RECORD_KEYS = ['time', 'rides', 'distance', 'longest', 'days', 'streak', 'month', 'week'] as const;
export type RecordKey = (typeof RECORD_KEYS)[number];

type RecordDef = {
  /** "Most time riding": the board's title and the sort option. */
  title: string;
  /** The column heading. */
  column: string;
  value: (r: RecordRow) => number;
  show: (r: RecordRow) => string;
  /** A small second line under the value. */
  sub?: (r: RecordRow) => string | undefined;
};

export const RECORDS: Record<RecordKey, RecordDef> = {
  time: {
    title: 'Most time riding',
    column: 'Time',
    value: (r) => r.totalS,
    show: (r) => hms(r.totalS),
  },
  rides: {
    title: 'Most rides',
    column: 'Rides',
    value: (r) => r.rides,
    show: (r) => int(r.rides),
    sub: (r) => `Ø ${hms(Math.round(r.totalS / Math.max(1, r.rides)))}`,
  },
  distance: {
    title: 'Furthest',
    column: 'Distance',
    value: (r) => r.distanceM,
    show: (r) => km(r.distanceM),
    sub: () => 'as the crow flies',
  },
  longest: {
    title: 'Longest ride',
    column: 'Longest',
    value: (r) => r.longestS,
    show: (r) => hms(r.longestS),
  },
  days: {
    title: 'Most days on a bike',
    column: 'Days',
    value: (r) => r.days,
    show: (r) => int(r.days),
  },
  streak: {
    title: 'Longest streak',
    column: 'Streak',
    value: (r) => r.streak,
    show: (r) => `${int(r.streak)} ${r.streak === 1 ? 'day' : 'days'}`,
  },
  month: {
    title: 'Biggest month',
    column: 'Month',
    value: (r) => r.monthS,
    show: (r) => hms(r.monthS),
    sub: (r) => r.month ?? undefined,
  },
  week: {
    title: 'Biggest week',
    column: 'Week',
    value: (r) => r.weekS,
    show: (r) => hms(r.weekS),
    sub: (r) => (r.week ? `a week in ${r.week}` : undefined),
  },
};

/**
 * The records that make sense for a time window: a biggest month or week only over a year or
 * more, and a streak not in the last 7 days.
 */
export function recordsFor(w: string): RecordKey[] {
  const long = w === 'all' || w === 'year';
  return RECORD_KEYS.filter((k) => (k === 'month' || k === 'week' ? long : k === 'streak' ? w !== 'week' : true));
}

export function parseRecord(v: unknown, w: string): RecordKey {
  const ok = recordsFor(w);
  return ok.includes(v as RecordKey) ? (v as RecordKey) : 'time';
}

export type Ranked = RecordRow & { rank: number; isYou: boolean };

/** Highest first, ties share a rank; equal values fall back to time. Riders without one drop out. */
export function rankBy(list: RecordRow[], key: RecordKey, you?: string): Ranked[] {
  const v = RECORDS[key].value;
  const sorted = list.filter((r) => v(r) > 0).sort((a, b) => v(b) - v(a) || b.totalS - a.totalS);
  let prev = -1;
  let n = 0;
  return sorted.map((row, i) => {
    if (v(row) !== prev) n = i + 1;
    prev = v(row);
    return { ...row, rank: n, isYou: row.riderId === you };
  });
}

export type YourRecord = { key: RecordKey; rank: number; of: number; row: RecordRow };

/** Where one rider stands in every record, best placing first (ties in record order). */
export function yourRecords(list: RecordRow[], you: string): YourRecord[] {
  const out: YourRecord[] = [];
  for (const key of RECORD_KEYS) {
    const ranked = rankBy(list, key, you);
    const me = ranked.find((r) => r.isYou);
    if (me) out.push({ key, rank: me.rank, of: ranked.length, row: me });
  }
  return out.sort((a, b) => a.rank - b.rank);
}
