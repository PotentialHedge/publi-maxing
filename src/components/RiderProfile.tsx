import Link from 'next/link';
import type { ReactNode } from 'react';
import { cityById } from '@/lib/cities';
import { carCo2Kg, co2 } from '@/lib/co2';
import { FARES, type FareTable } from '@/lib/fares';
import { chf, chfAmount, clock, hms, int, km, stationShort, VEHICLE } from '@/lib/format';
import type { RiderStats } from '@/server/stats';
import { Heatmap, MonthBars } from './charts';
import { Card, Eyebrow } from './ui/Card';
import { Stat } from './ui/Stat';

const dateFmt = new Intl.DateTimeFormat('en-CH', {
  timeZone: 'Europe/Zurich',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dtFmt = new Intl.DateTimeFormat('en-CH', {
  timeZone: 'Europe/Zurich',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** Shared by /me (with `privateDetails`) and /u/<nickname> (aggregates only). */
export function RiderProfile({
  s,
  privateDetails,
  header,
}: {
  s: RiderStats;
  privateDetails?: boolean;
  header?: ReactNode;
}) {
  const t = s.totals;
  const w = Object.fromEntries(s.windows.map((x) => [x.w, x]));
  if (t.rides === 0) {
    return <p className="rounded-card bg-surface p-6 text-muted ring-1 ring-line">No rides imported yet.</p>;
  }
  return (
    <div className="space-y-6">
      {header}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Time in the saddle"
          value={hms(t.totalS)}
          sub={`since ${dateFmt.format(new Date(t.firstRide!))}`}
          accent
        />
        <Stat label="Rides" value={int(t.rides)} sub={`on ${int(t.days)} days`} />
        <Stat label="Distance (straight line)" value={km(t.distanceM)} sub="station to station" />
        <Stat label="Day streak" value={s.streak?.current ?? 0} sub={`best ${s.streak?.best ?? 0} days`} />
        <Stat label="Last 7 days" value={hms(w.week?.totalS ?? 0)} sub={`${w.week?.rides ?? 0} rides`} />
        <Stat label="Last 30 days" value={hms(w.month?.totalS ?? 0)} sub={`${w.month?.rides ?? 0} rides`} />
        <Stat label="Longest ride" value={hms(t.longestS)} />
        <Stat label="E-bike share" value={`${Math.round(t.ebikeShare * 100)}%`} />
        {privateDetails ? (
          <Stat label="CO₂ saved" value={co2(carCo2Kg(t.roadM))} sub={`vs driving ${km(t.roadM)} by car`} />
        ) : null}
      </div>

      <TramCompare s={s} privateDetails={privateDetails} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <Eyebrow>Every month</Eyebrow>
          <MonthBars months={s.months} />
        </Card>
        {/* When and where someone rides gives away home and work: only the rider sees these. */}
        {privateDetails ? (
          <Card>
            <Eyebrow>When you ride (only you see this)</Eyebrow>
            <Heatmap cells={s.heat} />
          </Card>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {privateDetails ? (
          <Card>
            <Eyebrow>Top routes & records (only you see this)</Eyebrow>
            <ul className="divide-y divide-line">
              {s.topRoutes.map((r) => (
                <li key={`${r.fromId}-${r.toId}`}>
                  <Link
                    href={`/map?from=${r.fromId}&to=${r.toId}`}
                    className="flex items-center justify-between gap-3 py-2.5 hover:text-accent"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {stationShort(r.fromName)} → {stationShort(r.toName)}
                      </span>
                      <span className="text-sm text-muted">
                        {r.rides} rides{r.bestS ? ` · best ${clock(r.bestS)}` : ''}
                      </span>
                    </span>
                    {r.rank ? (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-sm font-bold ${r.rank === 1 ? 'bg-gold text-black' : 'bg-surface-2'}`}
                      >
                        #{r.rank} of {r.of}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {privateDetails ? (
          <Card>
            <Eyebrow>Home turf (only you see this)</Eyebrow>
            <ol className="space-y-2">
              {s.topStations.map((st, i) => (
                <li key={st.name} className="flex justify-between gap-3">
                  <span className="truncate">
                    <span className="mr-2 text-muted">{i + 1}.</span>
                    {stationShort(st.name)}
                  </span>
                  <span className="font-bold">{st.rides}</span>
                </li>
              ))}
            </ol>
          </Card>
        ) : null}
      </div>

      {privateDetails ? (
        <Card>
          <Eyebrow>Latest rides (only you see these)</Eyebrow>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Latest rides">
            <table className="w-full min-w-[32rem] text-left">
              <thead className="text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="py-2">
                    When
                  </th>
                  <th scope="col">Route</th>
                  <th scope="col">Vehicle</th>
                  <th scope="col" className="text-right">
                    Time
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.recent.map((r) => (
                  <tr key={r.startedAt} className="border-t border-line">
                    <td className="py-2 whitespace-nowrap">{dtFmt.format(new Date(r.startedAt))}</td>
                    <td className="max-w-0 truncate pr-3">
                      {stationShort(r.from)} → {stationShort(r.to)}
                    </td>
                    <td>{r.vehicleType ? VEHICLE[r.vehicleType] : '–'}</td>
                    <td className="text-right font-bold">{clock(r.durationS)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

/** Tickets the rides replaced, and (for the rider only) what PubliBike charged on top. */
function TramCompare({ s, privateDetails }: { s: RiderStats; privateDetails?: boolean }) {
  const t = s.tickets;
  const net = t.rappen - s.fees.rappen;
  return (
    <section aria-labelledby="tram-heading" className="space-y-3">
      <h2 id="tram-heading" className="text-xl font-bold">
        Versus the tram <span className="text-base font-normal text-muted">(estimate)</span>
      </h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Tickets saved"
          value={int(t.tickets)}
          sub={`for ${int(t.trips)} trips${t.dayPasses ? `, ${t.dayPasses} as day passes` : ''}`}
          accent
        />
        <Stat label="Ticket value" unit="CHF" value={chfAmount(t.rappen)} sub="at local single fares" />
        {privateDetails ? (
          <>
            <Stat
              label="Overdraft fees paid"
              unit="CHF"
              value={chfAmount(s.fees.rappen)}
              sub={
                s.fees.rides
                  ? `on ${int(s.fees.rides)} rides · biggest ${chf(s.fees.maxRappen)}`
                  : 'never charged extra'
              }
            />
            <Stat
              label="Saved (only you see this)"
              unit="CHF"
              value={chfAmount(net)}
              sub="ticket value − overdraft fees"
            />
          </>
        ) : null}
      </div>
      {t.cities.length ? (
        <ul className="divide-y divide-line rounded-card bg-surface px-4 ring-1 ring-line">
          {t.cities.map((c) => {
            const f = FARES[c.cityId];
            return (
              <li key={c.cityId} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
                <span className="font-semibold">
                  {cityById(c.cityId)?.name ?? c.cityId} <span className="font-normal text-muted">({f.network})</span>
                </span>
                <span className="text-sm text-muted">
                  {int(c.tickets)} tickets for {int(c.trips)} trips · {chf(c.rappen)}
                </span>
                <span className="basis-full text-sm text-muted">{fareRule(f)}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-sm text-muted">
        Each ride between two different stations counts as a trip you would otherwise have taken by tram or bus, priced
        at the single fares of the town where it starts: a short-hop ticket for a short hop where there is one, else an
        ordinary single ticket. A ride that ends while the last ticket is still valid needs no new one, and a day never
        costs more than a day ticket. Full fare, 2nd class. Towns without a fare table here are not counted.
        {privateDetails
          ? ' Overdraft fees are what PubliBike charged on top of your subscription, as listed in your ride history. The price of the subscription itself is not counted.'
          : ''}
      </p>
    </section>
  );
}

/** "Up to 1.5 km and 30 min: Kurzstrecke (CHF 2.80). Else 1 h, zone 110 (CHF 4.60). Day cap: 24 h, zone 110 (CHF 9.20)." */
function fareRule(f: FareTable) {
  const parts = [];
  if (f.short)
    parts.push(`Up to ${km(f.short.maxM)} and ${f.short.validS / 60} min: ${f.short.label} (${chf(f.short.rappen)}).`);
  parts.push(`${f.short ? 'Else' : 'Each trip'}: ${f.hour.label} (${chf(f.hour.rappen)}).`);
  if (f.day) parts.push(`Day cap: ${f.day.label} (${chf(f.day.rappen)}).`);
  return parts.join(' ');
}
