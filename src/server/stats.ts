/**
 * Read models. Public views only ever include riders with is_public; a private rider
 * sees their own numbers in /me and a "you would be #n" rank.
 */
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { estimateTickets } from '@/lib/fares';

export const WINDOWS = ['today', 'day', 'week', 'month', 'all'] as const;
export type Window = (typeof WINDOWS)[number];
export const WINDOW_LABEL: Record<Window, string> = {
  today: 'Today',
  day: 'Last 24 hours',
  week: 'Last 7 days',
  month: 'Last 30 days',
  all: 'All time',
};

export function parseWindow(v: unknown): Window {
  return WINDOWS.includes(v as Window) ? (v as Window) : 'week';
}

function since(w: Window): SQL {
  switch (w) {
    case 'today':
      // Since midnight in Zürich.
      return sql`date_trunc('day', now() at time zone 'Europe/Zurich') at time zone 'Europe/Zurich'`;
    case 'day':
      return sql`now() - interval '1 day'`;
    case 'week':
      return sql`now() - interval '7 days'`;
    case 'month':
      return sql`now() - interval '30 days'`;
    case 'all':
      return sql`'-infinity'::timestamptz`;
  }
}

async function rows<T>(q: SQL): Promise<T[]> {
  const r = await db().execute(q);
  return r.rows as T[];
}

export type BoardRow = { riderId: string; nickname: string; totalS: number; rides: number; distanceM: number };

/** Per rider totals in the window, public riders plus (optionally) one private viewer. */
async function totals(w: Window, includeRider?: string): Promise<BoardRow[]> {
  return rows<BoardRow>(sql`
    select r.id as "riderId", r.nickname,
           sum(x.duration_s)::int as "totalS", count(*)::int as rides,
           coalesce(sum(x.distance_m), 0)::int as "distanceM"
    from rides x join riders r on r.id = x.rider_id
    where x.started_at >= ${since(w)}
      and (r.is_public ${includeRider ? sql`or r.id = ${includeRider}` : sql``})
    group by r.id, r.nickname`);
}

export type Ranked = BoardRow & { rank: number; isYou: boolean };

function rank(list: BoardRow[], key: 'totalS' | 'rides', you?: string): Ranked[] {
  const sorted = [...list].sort((a, b) => b[key] - a[key] || b.totalS - a.totalS);
  let prev = -1;
  let r = 0;
  return sorted.map((row, i) => {
    if (row[key] !== prev) r = i + 1;
    prev = row[key];
    return { ...row, rank: r, isYou: row.riderId === you };
  });
}

export async function leaderboards(w: Window, viewer?: { id: string; isPublic: boolean }) {
  const list = await totals(w, viewer?.id);
  const byTime = rank(list, 'totalS', viewer?.id);
  const byRides = rank(list, 'rides', viewer?.id);
  const hidePrivate = (l: Ranked[]) => l.filter((r) => r.riderId !== viewer?.id || viewer.isPublic);
  const you = viewer
    ? { time: byTime.find((r) => r.isYou) ?? null, rides: byRides.find((r) => r.isYou) ?? null }
    : null;
  const pub = list.filter((r) => r.riderId !== viewer?.id || viewer?.isPublic);
  return {
    byTime: hidePrivate(byTime).slice(0, 50),
    byRides: hidePrivate(byRides).slice(0, 50),
    you,
    totals: {
      riders: pub.length,
      rides: pub.reduce((s, r) => s + r.rides, 0),
      totalS: pub.reduce((s, r) => s + r.totalS, 0),
    },
  };
}

export type StationPoint = { id: string; name: string; lat: number; lon: number; rides: number };

/** Zürich stations, with how many public rides start or end there. */
export async function zurichStations(): Promise<StationPoint[]> {
  return rows<StationPoint>(sql`
    select s.id, s.name, s.lat, s.lon,
      (select count(*) from rides x join riders r on r.id = x.rider_id
        where r.is_public and (x.start_station_id = s.id or x.end_station_id = s.id))::int as rides
    from stations s where s.region_id = '36' order by s.name`);
}

export type RouteRecord = {
  rank: number;
  nickname: string;
  durationS: number;
  day: string;
  vehicleType: number | null;
};
export type RouteCount = { rank: number; nickname: string; rides: number; bestS: number };

export async function routeBoard(from: string, to: string) {
  const visible = sql`r.is_public and r.show_on_routes`;
  const fastest = await rows<Omit<RouteRecord, 'rank'>>(sql`
    select distinct on (r.id) r.nickname, x.duration_s as "durationS",
           to_char(x.started_at at time zone 'Europe/Zurich', 'YYYY-MM-DD') as day,
           x.vehicle_type as "vehicleType"
    from rides x join riders r on r.id = x.rider_id
    where x.start_station_id = ${from} and x.end_station_id = ${to} and not x.implausible and ${visible}
    order by r.id, x.duration_s, x.started_at`);
  fastest.sort((a, b) => a.durationS - b.durationS);
  const most = await rows<Omit<RouteCount, 'rank'>>(sql`
    select r.nickname, count(*)::int as rides, min(x.duration_s)::int as "bestS"
    from rides x join riders r on r.id = x.rider_id
    where x.start_station_id = ${from} and x.end_station_id = ${to} and ${visible}
    group by r.id, r.nickname order by rides desc, "bestS" asc limit 20`);
  const [meta] = await rows<{ distanceM: number | null; rides: number; medianS: number | null }>(sql`
    select (select round(6371000 * 2 * asin(sqrt(
              sin(radians(b.lat - a.lat) / 2) ^ 2 +
              cos(radians(a.lat)) * cos(radians(b.lat)) * sin(radians(b.lon - a.lon) / 2) ^ 2)))::int
            from stations a, stations b where a.id = ${from} and b.id = ${to}) as "distanceM",
           count(*)::int as rides,
           percentile_cont(0.5) within group (order by x.duration_s)::int as "medianS"
    from rides x join riders r on r.id = x.rider_id
    where x.start_station_id = ${from} and x.end_station_id = ${to} and not x.implausible and ${visible}`);
  return {
    fastest: fastest.slice(0, 20).map((r, i) => ({ ...r, rank: i + 1 })),
    most: most.map((r, i) => ({ ...r, rank: i + 1 })),
    ...meta,
  };
}

export type PopularRoute = {
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  rides: number;
  riders: number;
  bestS: number;
};

export async function popularRoutes(limit = 12): Promise<PopularRoute[]> {
  return rows<PopularRoute>(sql`
    select x.start_station_id as "fromId", x.end_station_id as "toId",
           a.name as "fromName", b.name as "toName",
           count(*)::int as rides, count(distinct x.rider_id)::int as riders,
           min(x.duration_s) filter (where not x.implausible)::int as "bestS"
    from rides x join riders r on r.id = x.rider_id
      join stations a on a.id = x.start_station_id join stations b on b.id = x.end_station_id
    where r.is_public and r.show_on_routes and x.start_station_id <> x.end_station_id
      and a.region_id = '36' and b.region_id = '36'
    group by 1, 2, 3, 4 order by rides desc, riders desc limit ${limit}`);
}

export type TopRoute = {
  nickname: string;
  isYou: boolean;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  rides: number;
};

/**
 * Each rider's most ridden Zürich route: riders who are public and on route boards,
 * plus the viewer's own. Ties go to the more recent route.
 */
export async function topRoutes(viewerId?: string): Promise<TopRoute[]> {
  return rows<TopRoute>(sql`
    select distinct on (r.id) r.nickname, (r.id = ${viewerId ?? ''}) as "isYou",
           x.start_station_id as "fromId", x.end_station_id as "toId", a.name as "fromName", b.name as "toName",
           count(*)::int as rides
    from rides x join riders r on r.id = x.rider_id
      join stations a on a.id = x.start_station_id join stations b on b.id = x.end_station_id
    where ((r.is_public and r.show_on_routes) ${viewerId ? sql`or r.id = ${viewerId}` : sql``})
      and x.start_station_id <> x.end_station_id and a.region_id = '36' and b.region_id = '36'
    group by r.id, r.nickname, 3, 4, 5, 6
    order by r.id, rides desc, max(x.started_at) desc`);
}

/** Everything /me and /u/<nickname> show. */
export async function riderStats(riderId: string) {
  const [tot] = await rows<{
    rides: number;
    totalS: number;
    distanceM: number;
    firstRide: string | null;
    lastRide: string | null;
    ebikeShare: number;
    longestS: number;
    days: number;
  }>(sql`
    select count(*)::int as rides, coalesce(sum(duration_s), 0)::int as "totalS",
      coalesce(sum(distance_m), 0)::int as "distanceM",
      min(started_at) as "firstRide", max(started_at) as "lastRide",
      coalesce(avg((vehicle_type = 2)::int), 0)::float as "ebikeShare",
      coalesce(max(duration_s), 0)::int as "longestS",
      count(distinct (started_at at time zone 'Europe/Zurich')::date)::int as days
    from rides where rider_id = ${riderId}`);

  const windows = await rows<{ w: Window; rides: number; totalS: number }>(sql`
    select w, count(x.*)::int as rides, coalesce(sum(x.duration_s), 0)::int as "totalS"
    from (values ('day', now() - interval '1 day'), ('week', now() - interval '7 days'),
                 ('month', now() - interval '30 days')) v(w, t)
    left join rides x on x.rider_id = ${riderId} and x.started_at >= v.t
    group by w`);

  // Weekday (0 = Monday) × hour, Zürich time.
  const heat = await rows<{ dow: number; hour: number; rides: number }>(sql`
    select (extract(isodow from started_at at time zone 'Europe/Zurich') - 1)::int as dow,
           extract(hour from started_at at time zone 'Europe/Zurich')::int as hour,
           count(*)::int as rides
    from rides where rider_id = ${riderId} group by 1, 2`);

  const months = await rows<{ month: string; rides: number; totalS: number }>(sql`
    select to_char(date_trunc('month', started_at at time zone 'Europe/Zurich'), 'YYYY-MM') as month,
           count(*)::int as rides, sum(duration_s)::int as "totalS"
    from rides where rider_id = ${riderId} group by 1 order by 1`);

  const topStations = await rows<{ name: string; rides: number }>(sql`
    select name, count(*)::int as rides from (
      select start_station_name as name from rides where rider_id = ${riderId}
      union all select end_station_name from rides where rider_id = ${riderId}) s
    group by name order by rides desc limit 5`);

  // Your most ridden routes, your best time, and where that puts you among public riders.
  const topRoutes = await rows<{
    fromId: string;
    toId: string;
    fromName: string;
    toName: string;
    rides: number;
    bestS: number | null;
    rank: number | null;
    of: number;
  }>(sql`
    with mine as (
      select start_station_id as f, end_station_id as t,
             min(start_station_name) as fn, min(end_station_name) as tn,
             count(*)::int as rides, min(duration_s) filter (where not implausible)::int as best
      from rides where rider_id = ${riderId} and start_station_id is not null and end_station_id is not null
        and start_station_id <> end_station_id
      group by 1, 2 order by rides desc limit 8),
    bests as (
      select x.start_station_id as f, x.end_station_id as t, x.rider_id, min(x.duration_s) as best
      from rides x join riders r on r.id = x.rider_id join mine m on m.f = x.start_station_id and m.t = x.end_station_id
      where not x.implausible and ((r.is_public and r.show_on_routes) or r.id = ${riderId})
      group by 1, 2, 3)
    select m.f as "fromId", m.t as "toId", m.fn as "fromName", m.tn as "toName", m.rides, m.best as "bestS",
      case when m.best is null then null else
        (select count(*) from bests b where b.f = m.f and b.t = m.t and b.best < m.best)::int + 1 end as rank,
      (select count(*) from bests b where b.f = m.f and b.t = m.t)::int as of
    from mine m order by m.rides desc`);

  // Longest run of consecutive days with a ride, and the current one.
  const [streak] = await rows<{ best: number; current: number }>(sql`
    with d as (select distinct (started_at at time zone 'Europe/Zurich')::date as day from rides where rider_id = ${riderId}),
    g as (select day, day - (row_number() over (order by day))::int as grp from d),
    runs as (select min(day) as s, max(day) as e, count(*)::int as n from g group by grp)
    select coalesce(max(n), 0)::int as best,
      coalesce(max(n) filter (where e >= (now() at time zone 'Europe/Zurich')::date - 1), 0)::int as current
    from runs`);

  const recent = await rows<{
    startedAt: string;
    durationS: number;
    from: string;
    to: string;
    vehicleType: number | null;
  }>(sql`
    select started_at as "startedAt", duration_s as "durationS", start_station_name as "from",
           end_station_name as "to", vehicle_type as "vehicleType"
    from rides where rider_id = ${riderId} order by started_at desc limit 10`);

  // What the trips would have cost on ZVV (src/lib/fares.ts), and what PubliBike charged on top.
  const fareRides = await rows<{
    startedAt: string;
    endedAt: string;
    durationS: number;
    distanceM: number | null;
    roundTrip: boolean;
    day: string;
  }>(sql`
    select started_at as "startedAt", ended_at as "endedAt", duration_s as "durationS", distance_m as "distanceM",
           coalesce(start_station_id = end_station_id, start_station_name = end_station_name) as "roundTrip",
           to_char(started_at at time zone 'Europe/Zurich', 'YYYY-MM-DD') as day
    from rides where rider_id = ${riderId}`);
  const tickets = estimateTickets(
    fareRides.map((r) => ({ ...r, startedAt: new Date(r.startedAt), endedAt: new Date(r.endedAt) })),
  );
  const [fees] = await rows<{ rappen: number; rides: number; maxRappen: number }>(sql`
    select coalesce(sum(fee_rappen), 0)::int as rappen, count(*) filter (where fee_rappen > 0)::int as rides,
           coalesce(max(fee_rappen), 0)::int as "maxRappen"
    from rides where rider_id = ${riderId}`);

  return { totals: tot, windows, heat, months, topStations, topRoutes, streak, recent, tickets, fees };
}

export type RiderStats = Awaited<ReturnType<typeof riderStats>>;
