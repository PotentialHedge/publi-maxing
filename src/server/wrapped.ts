/**
 * "Your year on Publi" for one rider. Only the rider gets this (it names their routes); they
 * can then share the video their own browser renders from it.
 */
import { sql, type SQL } from 'drizzle-orm';
import { headers } from 'next/headers';
import { db } from '@/db';
import { estimateTicketsByCity } from '@/lib/fares';
import { stationShort } from '@/lib/format';
import type { WrappedData } from '@/lib/wrapped';

async function rows<T>(q: SQL): Promise<T[]> {
  return (await db().execute(q)).rows as T[];
}

/** Where a shared video points: the site's own /wrapped, so a viewer can make theirs. */
export async function wrappedShareUrl() {
  if (process.env.APP_URL) return new URL('/wrapped', process.env.APP_URL).toString();
  const h = await headers();
  return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host') ?? 'localhost:3000'}/wrapped`;
}

/** Years (Zürich time) the rider has rides in, newest first. */
export async function wrappedYears(riderId: string): Promise<number[]> {
  const list = await rows<{ y: number }>(sql`
    select distinct extract(year from started_at at time zone 'Europe/Zurich')::int as y
    from rides where rider_id = ${riderId} order by 1 desc`);
  return list.map((r) => r.y);
}

export async function wrapped(rider: { id: string; nickname: string; isPublic: boolean }, year: number) {
  const id = rider.id;
  const from = sql`make_timestamptz(${year}, 1, 1, 0, 0, 0, 'Europe/Zurich')`;
  const to = sql`make_timestamptz(${year + 1}, 1, 1, 0, 0, 0, 'Europe/Zurich')`;
  const inYear = (col: SQL) => sql`${col} >= ${from} and ${col} < ${to}`;

  const [tot] = await rows<{
    rides: number;
    totalS: number;
    distanceM: number;
    activeDays: number;
    ebikeShare: number;
    daysInYear: number;
  }>(sql`
    select count(*)::int as rides, coalesce(sum(duration_s), 0)::int as "totalS",
      coalesce(sum(distance_m), 0)::int as "distanceM",
      count(distinct (started_at at time zone 'Europe/Zurich')::date)::int as "activeDays",
      coalesce(avg((vehicle_type = 2)::int), 0)::float as "ebikeShare",
      (least((now() at time zone 'Europe/Zurich')::date, make_date(${year}, 12, 31)) - make_date(${year}, 1, 1) + 1)::int
        as "daysInYear"
    from rides where rider_id = ${id} and ${inYear(sql`started_at`)}`);

  const [streak] = await rows<{ best: number }>(sql`
    with d as (select distinct (started_at at time zone 'Europe/Zurich')::date as day from rides
               where rider_id = ${id} and ${inYear(sql`started_at`)}),
    g as (select day - (row_number() over (order by day))::int as grp from d)
    select coalesce(max(n), 0)::int as best from (select count(*)::int as n from g group by grp) runs`);

  // Time riding this year, against public riders (the rider counts even when private).
  const [rank] = await rows<{ rank: number; of: number }>(sql`
    with t as (
      select x.rider_id, sum(x.duration_s) as s from rides x join riders r on r.id = x.rider_id
      where ${inYear(sql`x.started_at`)} and (r.is_public or r.id = ${id}) group by 1)
    select (select count(*) from t where s > (select s from t where rider_id = ${id}))::int + 1 as rank,
           count(*)::int as of
    from t having bool_or(rider_id = ${id})`);

  // Routes ridden this year; the rider's all-time best against the visible riders' bests.
  const [fastest] = await rows<{ from: string; to: string; bestS: number; riders: number; rank: number }>(sql`
    with mine as (
      select start_station_id as f, end_station_id as t, min(start_station_name) as fn, min(end_station_name) as tn
      from rides where rider_id = ${id} and ${inYear(sql`started_at`)} and not implausible
        and start_station_id is not null and end_station_id is not null and start_station_id <> end_station_id
      group by 1, 2),
    bests as (
      select x.start_station_id as f, x.end_station_id as t, x.rider_id, min(x.duration_s) as best
      from rides x join riders r on r.id = x.rider_id join mine m on m.f = x.start_station_id and m.t = x.end_station_id
      where not x.implausible and ((r.is_public and r.show_on_routes) or r.id = ${id})
      group by 1, 2, 3),
    ranked as (
      select m.fn, m.tn, b.best,
        (select count(*) from bests o where o.f = b.f and o.t = b.t and o.best < b.best)::int + 1 as rank,
        (select count(*) from bests o where o.f = b.f and o.t = b.t)::int as riders
      from mine m join bests b on b.f = m.f and b.t = m.t and b.rider_id = ${id})
    select fn as "from", tn as "to", best::int as "bestS", riders, rank from ranked
    order by rank, riders desc, best limit 1`);

  const [longest] = await rows<{ durationS: number; from: string; to: string; month: number }>(sql`
    select duration_s as "durationS", start_station_name as "from", end_station_name as "to",
           extract(month from started_at at time zone 'Europe/Zurich')::int as month
    from rides where rider_id = ${id} and ${inYear(sql`started_at`)} and not implausible
    order by duration_s desc limit 1`);

  const [topMonth] = await rows<{ month: number; rides: number }>(sql`
    select extract(month from started_at at time zone 'Europe/Zurich')::int as month, count(*)::int as rides
    from rides where rider_id = ${id} and ${inYear(sql`started_at`)} group by 1 order by 2 desc, 1 limit 1`);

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
           to_char(x.started_at at time zone 'Europe/Zurich', 'YYYY-MM-DD') as day, s.region_id as "cityId"
    from rides x left join stations s on s.id = x.start_station_id
    where x.rider_id = ${id} and ${inYear(sql`x.started_at`)}`);
  const tickets = estimateTicketsByCity(
    fareRides.map((r) => ({ ...r, startedAt: new Date(r.startedAt), endedAt: new Date(r.endedAt) })),
  );
  const [fees] = await rows<{ rappen: number; rides: number }>(sql`
    select coalesce(sum(fee_rappen), 0)::int as rappen, count(*) filter (where fee_rappen > 0)::int as rides
    from rides where rider_id = ${id} and ${inYear(sql`started_at`)}`);

  const data: WrappedData = {
    year,
    nickname: rider.nickname,
    rides: tot.rides,
    totalS: tot.totalS,
    distanceM: tot.distanceM,
    activeDays: tot.activeDays,
    daysInYear: Math.max(1, tot.daysInYear),
    bestStreak: streak?.best ?? 0,
    rank: rank ? { ...rank, isPublic: rider.isPublic } : null,
    fastestRoute: fastest ? { ...fastest, from: stationShort(fastest.from), to: stationShort(fastest.to) } : null,
    longest: longest ? { ...longest, from: stationShort(longest.from), to: stationShort(longest.to) } : null,
    topMonth: topMonth ?? null,
    ticketRappen: tickets.rappen,
    feeRappen: fees?.rappen ?? 0,
    feeRides: fees?.rides ?? 0,
    ebikeShare: tot.ebikeShare,
  };
  return data;
}
