import Link from 'next/link';
import { cookies } from 'next/headers';
import { CityPicker } from '@/components/CityPicker';
import { CollapsibleBoard } from '@/components/CollapsibleBoard';
import { Leaderboard } from '@/components/Leaderboard';
import { CopyProfileLink } from '@/components/CopyProfileLink';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { Stat } from '@/components/ui/Stat';
import { WrappedPromo } from '@/components/WrappedPromo';
import { YourRecords } from '@/components/YourRecords';
import { CITIES, cityById, cityBySlug } from '@/lib/cities';
import { hms, int } from '@/lib/format';
import { WRAPPED_SEEN_COOKIE } from '@/lib/i18n';
import { parseRecord, RECORDS, recordsFor, yourRecords, type RecordKey } from '@/lib/records';
import { DEMO_WRAPPED } from '@/lib/wrapped';
import { currentLocale } from '@/server/locale';
import { currentRider } from '@/server/session';
import { wrapped, wrappedShareUrl, wrappedYears } from '@/server/wrapped';
import {
  boardCityIds,
  cityBoard,
  homeCityId,
  isMonth,
  leaderboard,
  parseWindow,
  rideMonths,
  riderRecords,
  windowLabel,
  WINDOWS,
} from '@/server/stats';

export const dynamic = 'force-dynamic';

const WINDOW_SHORT = { week: 'Week', month: 'Month', year: 'Year', all: 'All time' } as const;

/** `?city=all` is the whole country; it is also the default for visitors. */
const ALL = 'all';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ w?: string; city?: string; sort?: string; deleted?: string }>;
}) {
  const sp = await searchParams;
  const w = parseWindow(sp.w);
  const records = recordsFor(w);
  const sort = parseRecord(sp.sort, w);
  const rider = await currentRider();
  // Only cities with enough public riders get a board, so a town's board never singles one
  // person out. Without a choice, a rider sees the city they ride in most.
  const [withBoard, home] = await Promise.all([boardCityIds(), rider ? homeCityId(rider.id) : null]);
  const asked = sp.city === ALL ? null : (cityBySlug(sp.city) ?? (sp.city ? null : cityById(home)));
  const city = asked && withBoard.has(asked.id) ? asked : null;
  const noBoard = sp.city && asked && !city ? asked : null;
  const viewer = rider ? { id: rider.id, isPublic: rider.isPublic } : undefined;
  const [b, cities, months, mine] = await Promise.all([
    leaderboard(w, sort, viewer, city ?? undefined),
    city ? null : cityBoard(w),
    rideMonths(),
    // Your records are always all time and all of Switzerland.
    rider ? riderRecords('all', rider.id).then((l) => yourRecords(l, rider.id)) : null,
  ]);
  const sortHref = (k: RecordKey) => {
    const q = new URLSearchParams({ ...(sp.city ? { city: sp.city } : {}), w, sort: k });
    return `/?${q}#leaderboard`;
  };
  const monthOptions = [
    // Only shown on the Month tab: the rolling 30 days, or one calendar month.
    { value: 'month', label: 'Last 30 days' },
    ...months.map((m) => ({ value: m, label: windowLabel(m as `${number}-${number}`) })),
  ];
  const cityOptions = [
    { value: ALL, label: 'All of Switzerland' },
    ...CITIES.filter((c) => withBoard.has(c.id)).map((c) => ({ value: c.slug, label: c.name })),
  ];

  const promo = await wrappedPromo(rider);

  return (
    <div className="space-y-8">
      {sp.deleted ? (
        <p role="status" className="rounded-card bg-surface-2 px-5 py-3">
          Your account and all your rides are deleted.
        </p>
      ) : null}

      {rider && mine ? <YourRecords records={mine} isPublic={rider.isPublic} /> : null}

      {promo}

      <section className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl">
          <h1 className="text-4xl leading-tight font-bold sm:text-5xl">
            Who&rsquo;s <span className="text-accent">maxxing</span> PubliBike?
          </h1>
          <p className="mt-3 text-lg text-muted">
            PubliBike riders {city ? `in ${city.name}` : 'all over Switzerland'}, ranked by time in the saddle, rides, streaks and more. Log in
            with your PubliBike number to import your rides and join the board.
          </p>
          {!rider ? (
            <Button asChild size="lg" className="mt-5">
              <Link href="/login">Import my rides</Link>
            </Button>
          ) : null}
        </div>
        <div className="flex w-full flex-wrap items-end gap-3 sm:w-auto">
          <CityPicker value={city?.slug ?? ALL} options={cityOptions} />
          {w === 'month' || isMonth(w) ? (
            <CityPicker param="w" label="Month" value={w} options={monthOptions} className="w-full sm:w-48" />
          ) : null}
          <Segmented
            param="w"
            value={isMonth(w) ? 'month' : w}
            label="Time window"
            options={WINDOWS.map((v) => ({ value: v, label: WINDOW_SHORT[v] }))}
          />
        </div>
      </section>

      {cities ? (
        <CollapsibleBoard
          id="cities"
          title="City against city"
          nameLabel="City"
          valueLabel="Time"
          empty="A city shows up here once three public riders ride there."
          entries={cities.map((c) => {
            const info = cityById(c.cityId);
            return {
              key: c.cityId,
              rank: c.rank,
              name: info?.name ?? c.cityId,
              href: info ? `/?city=${info.slug}&w=${w}` : undefined,
              value: hms(c.totalS),
              sub: `${int(c.riders)} riders · ${int(c.rides)} rides`,
            };
          })}
        />
      ) : null}

      {noBoard ? (
        <p role="status" className="rounded-card bg-surface-2 px-5 py-3">
          {noBoard.name} gets its own board once three public riders ride there. Until then, here is all of Switzerland.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Rides" value={int(b.totals.rides)} />
        <Stat label="Time in the saddle" value={hms(b.totals.totalS)} accent />
      </div>

      {rider && b.you ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card bg-accent-soft px-5 py-3 ring-1 ring-accent">
          <p>
            {rider.isPublic ? 'You are' : 'You would be'} <strong>#{b.you.rank}</strong> for{' '}
            {RECORDS[sort].title.toLowerCase()} ({city ? `${city.name}, ` : ''}
            {isMonth(w) ? windowLabel(w) : windowLabel(w).toLowerCase()}).
            {!rider.isPublic ? (
              <>
                {' '}
                You are hidden from the board.{' '}
                <Link href="/me#settings" className="font-bold underline">
                  Go public
                </Link>
              </>
            ) : null}
          </p>
          {rider.isPublic ? <CopyProfileLink nickname={rider.nickname} /> : null}
        </div>
      ) : null}

      <Leaderboard
        rows={b.rows}
        sort={sort}
        records={records}
        sortHref={sortHref}
        empty="Nobody rode in this window. Yet."
      />
    </div>
  );
}

/**
 * The "year on Publi" card: always for visitors (an example), and for a rider until they have
 * watched their latest year (WRAPPED_SEEN_COOKIE, set by /wrapped).
 */
async function wrappedPromo(rider: Awaited<ReturnType<typeof currentRider>>) {
  const [locale, url] = await Promise.all([currentLocale(), wrappedShareUrl()]);
  if (!rider) return <WrappedPromo data={DEMO_WRAPPED} locale={locale} url={url} guest />;
  const [latest] = await wrappedYears(rider.id);
  const seen = Number((await cookies()).get(WRAPPED_SEEN_COOKIE)?.value);
  if (!latest || seen >= latest) return null;
  return <WrappedPromo data={await wrapped(rider, latest)} locale={locale} url={url} guest={false} />;
}
