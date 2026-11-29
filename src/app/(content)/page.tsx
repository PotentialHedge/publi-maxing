import Link from 'next/link';
import { cookies } from 'next/headers';
import { Board } from '@/components/Board';
import { CityPicker } from '@/components/CityPicker';
import { CollapsibleBoard } from '@/components/CollapsibleBoard';
import { CopyProfileLink } from '@/components/CopyProfileLink';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { Stat } from '@/components/ui/Stat';
import { WrappedPromo } from '@/components/WrappedPromo';
import { CITIES, cityById, cityBySlug } from '@/lib/cities';
import { hms, int, km } from '@/lib/format';
import { WRAPPED_SEEN_COOKIE } from '@/lib/i18n';
import { DEMO_WRAPPED } from '@/lib/wrapped';
import { currentLocale } from '@/server/locale';
import { currentRider } from '@/server/session';
import { wrapped, wrappedShareUrl, wrappedYears } from '@/server/wrapped';
import { boardCityIds, cityBoard, homeCityId, leaderboards, parseWindow, WINDOW_LABEL, WINDOWS } from '@/server/stats';

export const dynamic = 'force-dynamic';

const WINDOW_SHORT = { week: 'Week', month: 'Month', all: 'All time' } as const;

/** `?city=all` is the whole country; it is also the default for visitors. */
const ALL = 'all';

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ w?: string; city?: string; deleted?: string }>;
}) {
  const sp = await searchParams;
  const w = parseWindow(sp.w);
  const rider = await currentRider();
  // Only cities with enough public riders get a board, so a town's board never singles one
  // person out. Without a choice, a rider sees the city they ride in most.
  const [withBoard, home] = await Promise.all([boardCityIds(), rider ? homeCityId(rider.id) : null]);
  const asked = sp.city === ALL ? null : (cityBySlug(sp.city) ?? (sp.city ? null : cityById(home)));
  const city = asked && withBoard.has(asked.id) ? asked : null;
  const noBoard = sp.city && asked && !city ? asked : null;
  const [b, cities] = await Promise.all([
    leaderboards(w, rider ? { id: rider.id, isPublic: rider.isPublic } : undefined, city ?? undefined),
    city ? null : cityBoard(w),
  ]);
  const cityOptions = [
    { value: ALL, label: 'All of Switzerland' },
    ...CITIES.filter((c) => withBoard.has(c.id)).map((c) => ({ value: c.slug, label: c.name })),
  ];

  const promo = await wrappedPromo(rider);

  const href = (n: string) => `/u/${encodeURIComponent(n)}`;
  return (
    <div className="space-y-8">
      {sp.deleted ? (
        <p role="status" className="rounded-card bg-surface-2 px-5 py-3">
          Your account and all your rides are deleted.
        </p>
      ) : null}

      {promo}

      <section className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl">
          <h1 className="text-4xl leading-tight font-bold sm:text-5xl">
            Who&rsquo;s <span className="text-accent">maxxing</span> PubliBike?
          </h1>
          <p className="mt-3 text-lg text-muted">
            PubliBike riders {city ? `in ${city.name}` : 'all over Switzerland'}, ranked by time in the saddle. Log in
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
          <Segmented
            param="w"
            value={w}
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

      {rider && b.you?.time ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-card bg-accent-soft px-5 py-3 ring-1 ring-accent">
          <p>
            {rider.isPublic ? 'You are' : 'You would be'} <strong>#{b.you.time.rank}</strong> by time and{' '}
            <strong>#{b.you.rides?.rank}</strong> by rides ({city ? `${city.name}, ` : ''}
            {WINDOW_LABEL[w].toLowerCase()}).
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Board
          id="by-time"
          title="Most time riding"
          valueLabel="Time"
          empty="Nobody rode in this window. Yet."
          entries={b.byTime.map((r) => ({
            key: r.riderId,
            rank: r.rank,
            name: r.nickname,
            href: href(r.nickname),
            value: hms(r.totalS),
            sub: r.distanceM ? `${km(r.distanceM)} as the crow flies` : undefined,
            isYou: r.isYou,
          }))}
        />
        <Board
          id="by-rides"
          title="Most rides"
          valueLabel="Rides"
          empty="No rides here."
          entries={b.byRides.map((r) => ({
            key: r.riderId,
            rank: r.rank,
            name: r.nickname,
            href: href(r.nickname),
            value: int(r.rides),
            sub: `Ø ${hms(Math.round(r.totalS / Math.max(1, r.rides)))}`,
            isYou: r.isYou,
          }))}
        />
      </div>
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
