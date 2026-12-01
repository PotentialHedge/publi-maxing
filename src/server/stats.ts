/**
 * Read models. Public views only ever include riders with is_public; a private rider
 * sees their own numbers in /me and a "you would be #n" rank.
 */
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { CITY_IDS, type City } from '@/lib/cities';
import { estimateTicketsByCity } from '@/lib/fares';

export const WINDOWS = ['week', 'month', 'year', 'all'] as const;
/** A rolling window, or one calendar month as `YYYY-MM` (Zurich time). */
export type Window = (typeof WINDOWS)[number] | `${number}-${number}`;
export const WINDOW_LABEL: Record<(typeof WINDOWS)[number], string> = {
  week: 'Last 7 days',
  month: 'Last 30 days',
  year: 'Last 12 months',
  all: 'All time',
};

const MONTH_RE = /^(20\d\d)-(0[1-9]|1[0-2])$/;

export function isMonth(w: Window): w is `${number}-${number}` {
  return MONTH_RE.test(w);
}

export function parseWindow(v: unknown): Window {
  if (typeof v === 'string' && MONTH_RE.test(v)) return v as Window;
  return WINDOWS.includes(v as (typeof WINDOWS)[number]) ? (v as Window) : 'all';
}

/** "Jul 2026" for `2026-07`, or the rolling window's label. */
export function windowLabel(w: Window): string {
  if (!isMonth(w)) return WINDOW_LABEL[w as (typeof WINDOWS)[number]];
  const [y, m] = w.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** `x.started_at` inside the window. A month runs from its first midnight in Zurich to the next. */
function inWindow(w: Window): SQL {
  if (isMonth(w)) {
    const start = sql`(${`${w}-01`}::timestamp at time zone 'Europe/Zurich')`;
    const end = sql`((${`${w}-01`}::timestamp + interval '1 month') at time zone 'Europe/Zurich')`;
    return sql`x.started_at >= ${start} and x.started_at < ${end}`;
  }
  switch (w) {
    case 'week':
      return sql`x.started_at >= now() - interval '7 days'`;
    case 'month':
      return sql`x.started_at >= now() - interval '30 days'`;
    case 'year':
      return sql`x.started_at >= now() - interval '365 days'`;
    default:
      return sql`true`;
  }
}

async function rows<T>(q: SQL): Promise<T[]> {
  const r = await db().execute(q);
  return r.rows as T[];
}

export type BoardRow = { riderId: string; nickname: string; totalS: number; rides: number; distanceM: number };

/**
 * Per rider totals in the window, public riders plus (optionally) one private viewer. With a
 * city, only rides that start there (a ride belongs to the city of its start station).
 */
async function totals(w: Window, includeRider?: string, city?: City): Promise<BoardRow[]> {
  return rows<BoardRow>(sql`
    select r.id as "riderId", r.nickname,
           sum(x.duration_s)::int as "totalS", count(*)::int as rides,
           coalesce(sum(x.distance_m), 0)::int as "distanceM"
    from rides x join riders r on r.id = x.rider_id
    ${city ? sql`join stations s on s.id = x.start_station_id and s.region_id = ${city.id}` : sql``}
    where ${inWindow(w)}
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

export async function leaderboards(w: Window, viewer?: { id: string; isPublic: boolean }, city?: City) {
  const list = await totals(w, viewer?.id, city);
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

/** Months (`YYYY-MM`, newest first) in which public riders rode, for the month picker. */
export async function rideMonths(): Promise<string[]> {
  const list = await rows<{ m: string }>(sql`
    select distinct to_char(x.started_at at time zone 'Europe/Zurich', 'YYYY-MM') as m
    from rides x join riders r on r.id = x.rider_id
    where r.is_public order by 1 desc`);
  return list.map((r) => r.m);
}

export type RecordRow = { riderId: string; nickname: string; totalS: number; rides: number; month: string };
export type RankedRecord = RecordRow & { rank: number; isYou: boolean };

/**
 * Each rider's biggest calendar month or ISO week (by time, Zurich time), public riders plus
 * the viewer. Like route records, it names the month only: a week is labelled with the month
 * it starts in, never its dates.
 */
export async function bestPeriods(
  unit: 'month' | 'week',
  viewer?: { id: string; isPublic: boolean },
  city?: City,
): Promise<{ list: RankedRecord[]; you: RankedRecord | null }> {
  const list = await rows<RecordRow>(sql`
    select distinct on (p.rider_id) p.rider_id as "riderId", r.nickname, p."totalS", p.rides,
           to_char(p.start, 'Mon YYYY') as month
    from (
      select x.rider_id, date_trunc(${unit}, x.started_at at time zone 'Europe/Zurich') as start,
             sum(x.duration_s)::int as "totalS", count(*)::int as rides
      from rides x
      ${city ? sql`join stations s on s.id = x.start_station_id and s.region_id = ${city.id}` : sql``}
      group by 1, 2
    ) p join riders r on r.id = p.rider_id
    where r.is_public ${viewer ? sql`or r.id = ${viewer.id}` : sql``}
    order by p.rider_id, p."totalS" desc, p.start desc`);
  const sorted = list.sort((a, b) => b.totalS - a.totalS);
  let prev = -1;
  let n = 0;
  const ranked = sorted.map((row, i) => {
    if (row.totalS !== prev) n = i + 1;
    prev = row.totalS;
    return { ...row, rank: n, isYou: row.riderId === viewer?.id };
  });
  return {
    list: ranked.filter((r) => !r.isYou || viewer?.isPublic).slice(0, 50),
    you: ranked.find((r) => r.isYou) ?? null,
  };
}

/**
 * Public aggregates over places only count once this many different public riders are in
 * them, so a busy station or a popular route is never one person's home or commute.
 */
export const MIN_RIDERS = 3;

/** A rough count for public boards: "1", "2+", "5+", "10+", "20+", "50+", "100+". */
export function vagueCount(n: number): string {
  for (const step of [100, 50, 20, 10, 5, 2]) if (n >= step) return `${step}+`;
  return String(n);
}

/**
 * Cities with a board of their own: at least MIN_RIDERS public riders have started a ride
 * there (all time), so a city board never singles out the one person who rides in a town.
 */
export async function boardCityIds(): Promise<Set<string>> {
  const list = await rows<{ id: string }>(sql`
    select s.region_id as id
    from rides x join riders r on r.id = x.rider_id join stations s on s.id = x.start_station_id
    where r.is_public and s.region_id in ${IN_CITIES}
    group by 1 having count(distinct r.id) >= ${MIN_RIDERS}`);
  return new Set(list.map((c) => c.id));
}

/** The city where a rider starts most of their rides, if it is one we show. */
export async function homeCityId(riderId: string): Promise<string | null> {
  const [top] = await rows<{ id: string }>(sql`
    select s.region_id as id from rides x join stations s on s.id = x.start_station_id
    where x.rider_id = ${riderId} and s.region_id is not null
    group by 1 order by count(*) desc limit 1`);
  return top?.id ?? null;
}

/** `region_id in (...)` for the cities we show (constants from src/lib/cities.ts, not user input). */
const IN_CITIES = sql.raw(`(${CITY_IDS.map((id) => `'${id}'`).join(',')})`);

export type CityRow = { cityId: string; riders: number; rides: number; totalS: number; rank: number };

/**
 * Cities against each other in the window: public riders, rides and time, by the city each
 * ride starts in. A city only appears once MIN_RIDERS public riders rode there in the window.
 */
export async function cityBoard(w: Window): Promise<CityRow[]> {
  const list = await rows<Omit<CityRow, 'rank'>>(sql`
    select s.region_id as "cityId", count(distinct r.id)::int as riders, count(*)::int as rides,
           sum(x.duration_s)::int as "totalS"
    from rides x join riders r on r.id = x.rider_id join stations s on s.id = x.start_station_id
    where r.is_public and ${inWindow(w)}
      and s.region_id in ${IN_CITIES}
    group by 1 having count(distinct r.id) >= ${MIN_RIDERS}
    order by "totalS" desc`);
  return list.map((c, i) => ({ ...c, rank: i + 1 }));
}

export type StationPoint = { id: string; name: string; lat: number; lon: number; rides: number };

/**
 * A city's stations, with how many public rides start or end there: 0 unless at least
 * MIN_RIDERS public riders use the station.
 */
export async function cityStations(city: City): Promise<StationPoint[]> {
  return rows<StationPoint>(sql`
    select s.id, s.name, s.lat, s.lon,
      (select case when count(distinct x.rider_id) >= ${MIN_RIDERS} then count(*) else 0 end
        from rides x join riders r on r.id = x.rider_id
        where r.is_public and (x.start_station_id = s.id or x.end_station_id = s.id))::int as rides
    from stations s where s.region_id = ${city.id} order by s.name`);
}

/** The city a station belongs to (its GBFS region), or null. */
export async function stationRegion(stationId: string): Promise<string | null> {
  const [s] = await rows<{ id: string | null }>(sql`select region_id as id from stations where id = ${stationId}`);
  return s?.id ?? null;
}

export type RouteRecord = {
  rank: number;
  nickname: string;
  durationS: number;
  /** "Nov 2026": the month only, so a record is not pinned to a day. */
  month: string;
  vehicleType: number | null;
};
/** `rides` is rough ("10+"): exact counts per route would give away someone's commute. */
export type RouteCount = { rank: number; nickname: string; rides: string; bestS: number };

/**
 * The boards for one station pair. Records show the month, never the day or time. The
 * "most rides" list, the ride count and the median only appear once MIN_RIDERS public
 * riders share the route, and its counts are rough.
 */
export async function routeBoard(from: string, to: string) {
  const visible = sql`r.is_public and r.show_on_routes`;
  const fastest = await rows<Omit<RouteRecord, 'rank'>>(sql`
    select distinct on (r.id) r.nickname, x.duration_s as "durationS",
           to_char(x.started_at at time zone 'Europe/Zurich', 'Mon YYYY') as month,
           x.vehicle_type as "vehicleType"
    from rides x join riders r on r.id = x.rider_id
    where x.start_station_id = ${from} and x.end_station_id = ${to} and not x.implausible and ${visible}
    order by r.id, x.duration_s, x.started_at`);
  fastest.sort((a, b) => a.durationS - b.durationS);
  const most = await rows<{ nickname: string; rides: number; bestS: number }>(sql`
    select r.nickname, count(*)::int as rides, min(x.duration_s)::int as "bestS"
    from rides x join riders r on r.id = x.rider_id
    where x.start_station_id = ${from} and x.end_station_id = ${to} and ${visible}
    group by r.id, r.nickname order by rides desc, "bestS" asc`);
  const shared = most.length >= MIN_RIDERS;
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
    most: shared ? most.slice(0, 20).map((r, i) => ({ ...r, rides: vagueCount(r.rides), rank: i + 1 })) : [],
    distanceM: meta?.distanceM ?? null,
    rides: shared ? (meta?.rides ?? 0) : null,
    medianS: shared ? (meta?.medianS ?? null) : null,
  };
}

/**
 * The rider's place on a route's "Fastest" board, ranked like `podiumRoutes` (against riders
 * shown on route boards; the rider always counts). Null if they never rode it. Only for the
 * rider themselves.
 */
export async function riderRouteRank(riderId: string, from: string, to: string): Promise<number | null> {
  const [r] = await rows<{ rank: number | null }>(sql`
    with mine as (
      select min(duration_s) as best from rides
      where rider_id = ${riderId} and start_station_id = ${from} and end_station_id = ${to} and not implausible)
    select case when m.best is null then null else (
      select count(distinct x.rider_id) from rides x join riders r on r.id = x.rider_id
      where x.start_station_id = ${from} and x.end_station_id = ${to} and not x.implausible
        and r.is_public and r.show_on_routes and r.id <> ${riderId} and x.duration_s < m.best)::int + 1 end as rank
    from mine m`);
  return r?.rank ?? null;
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

export async function popularRoutes(city: City, limit = 12): Promise<PopularRoute[]> {
  return rows<PopularRoute>(sql`
    select x.start_station_id as "fromId", x.end_station_id as "toId",
           a.name as "fromName", b.name as "toName",
           count(*)::int as rides, count(distinct x.rider_id)::int as riders,
           min(x.duration_s) filter (where not x.implausible)::int as "bestS"
    from rides x join riders r on r.id = x.rider_id
      join stations a on a.id = x.start_station_id join stations b on b.id = x.end_station_id
    where r.is_public and r.show_on_routes and x.start_station_id <> x.end_station_id
      and a.region_id = ${city.id} and b.region_id = ${city.id}
    group by 1, 2, 3, 4 having count(distinct x.rider_id) >= ${MIN_RIDERS}
    order by rides desc, riders desc limit ${limit}`);
}

/** A route where the rider holds the fastest (1) or second-fastest (2) time. */
export type PodiumRoute = { fromId: string; toId: string; rank: 1 | 2; bestS: number; polyline: string | null };

/**
 * The routes in a city where the rider's best time is #1 or #2, ranked like the map's
 * "Fastest" board (against riders shown on route boards; the rider always counts). Only for
 * the rider themselves: it maps out where they ride. Comes with the road paths, as there can
 * be hundreds.
 */
export async function podiumRoutes(riderId: string, city: City): Promise<PodiumRoute[]> {
  return rows<PodiumRoute>(sql`
    with mine as (
      select x.start_station_id as f, x.end_station_id as t, min(x.duration_s) as best
      from rides x join stations a on a.id = x.start_station_id join stations b on b.id = x.end_station_id
      where x.rider_id = ${riderId} and not x.implausible and a.region_id = ${city.id} and b.region_id = ${city.id}
      group by 1, 2),
    others as (
      select x.start_station_id as f, x.end_station_id as t, min(x.duration_s) as best
      from rides x join riders r on r.id = x.rider_id
        join mine m on m.f = x.start_station_id and m.t = x.end_station_id
      where not x.implausible and r.is_public and r.show_on_routes and r.id <> ${riderId}
      group by x.start_station_id, x.end_station_id, x.rider_id),
    ranked as (
      select m.f, m.t, m.best,
        (select count(*) from others o where o.f = m.f and o.t = m.t and o.best < m.best)::int + 1 as rank
      from mine m)
    select k.f as "fromId", k.t as "toId", k.rank, k.best::int as "bestS", p.polyline
    from ranked k left join road_paths p on p.from_id = k.f and p.to_id = k.t
    where k.rank <= 2`);
}

/** Everything /me and /u/<nickname> show. */
export async function riderStats(riderId: string) {
  const [tot] = await rows<{
    rides: number;
    totalS: number;
    distanceM: number;
    /** By road where we have the route, else straight line: what a car would have driven. */
    roadM: number;
    firstRide: string | null;
    lastRide: string | null;
    ebikeShare: number;
    longestS: number;
    days: number;
  }>(sql`
    select count(*)::int as rides, coalesce(sum(r.duration_s), 0)::int as "totalS",
      coalesce(sum(r.distance_m), 0)::int as "distanceM",
      coalesce(sum(coalesce(p.distance_m, r.distance_m)), 0)::int as "roadM",
      min(started_at) as "firstRide", max(started_at) as "lastRide",
      coalesce(avg((vehicle_type = 2)::int), 0)::float as "ebikeShare",
      coalesce(max(r.duration_s), 0)::int as "longestS",
      count(distinct (started_at at time zone 'Europe/Zurich')::date)::int as days
    from rides r
    left join road_paths p on p.from_id = r.start_station_id and p.to_id = r.end_station_id
    where r.rider_id = ${riderId}`);

  const windows = await rows<{ w: 'day' | 'week' | 'month'; rides: number; totalS: number }>(sql`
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

  // What the trips would have cost on local transport in the city each one started in
  // (src/lib/fares.ts), and what PubliBike charged on top.
  const fareRides = await rows<{
    startedAt: string;
    endedAt: string;
    durationS: number;
    distanceM: number | null;
    roundTrip: boolean;
    day: string;
    cityId: string | null;
  }>(sql`
    select x.started_at as "startedAt", x.ended_at as "endedAt", x.duration_s as "durationS",
           x.distance_m as "distanceM",
           coalesce(x.start_station_id = x.end_station_id, x.start_station_name = x.end_station_name) as "roundTrip",
           to_char(x.started_at at time zone 'Europe/Zurich', 'YYYY-MM-DD') as day,
           s.region_id as "cityId"
    from rides x left join stations s on s.id = x.start_station_id where x.rider_id = ${riderId}`);
  const tickets = estimateTicketsByCity(
    fareRides.map((r) => ({ ...r, startedAt: new Date(r.startedAt), endedAt: new Date(r.endedAt) })),
  );
  const [fees] = await rows<{ rappen: number; rides: number; maxRappen: number }>(sql`
    select coalesce(sum(fee_rappen), 0)::int as rappen, count(*) filter (where fee_rappen > 0)::int as rides,
           coalesce(max(fee_rappen), 0)::int as "maxRappen"
    from rides where rider_id = ${riderId}`);

  return { totals: tot, windows, heat, months, topStations, topRoutes, streak, recent, tickets, fees };
}

export type RiderStats = Awaited<ReturnType<typeof riderStats>>;

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' });
/** "2026-11-28" in Zürich, at midnight, so nothing downstream can read a time from it. */
function zurichDay(ts: string): string {
  return `${dayFmt.format(new Date(ts))}T00:00:00+01:00`;
}

/**
 * What other people may see of a rider: aggregates only. Drops everything that says when
 * or where they ride (heatmap, stations, routes, latest rides, cities) and their fees.
 */
export function publicView(s: RiderStats): RiderStats {
  return {
    ...s,
    // Day only: the profile shows "since <date>"; times of day stay private.
    totals: { ...s.totals, firstRide: s.totals.firstRide && zurichDay(s.totals.firstRide), lastRide: null },
    heat: [],
    topStations: [],
    topRoutes: [],
    recent: [],
    // The total only: which cities someone rides in is theirs to know.
    tickets: { ...s.tickets, cities: [] },
    fees: { ...s.fees, rappen: 0, rides: 0, maxRappen: 0 },
  };
}
