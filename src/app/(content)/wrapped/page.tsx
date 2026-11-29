import type { Metadata } from 'next';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { Segmented } from '@/components/ui/Segmented';
import { WrappedStory } from '@/components/WrappedStory';
import { CHROME } from '@/lib/i18n';
import { DEMO_WRAPPED } from '@/lib/wrapped';
import { WRAPPED_STRINGS } from '@/lib/wrapped-strings';
import { currentLocale } from '@/server/locale';
import { currentRider } from '@/server/session';
import { wrapped, wrappedShareUrl, wrappedYears } from '@/server/wrapped';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const s = WRAPPED_STRINGS[await currentLocale()];
  return { title: s.ui.title, description: s.ui.lede };
}

export default async function WrappedPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const [rider, locale, url] = await Promise.all([currentRider(), currentLocale(), wrappedShareUrl()]);
  const s = WRAPPED_STRINGS[locale];
  const years = rider ? await wrappedYears(rider.id) : [];
  const asked = Number((await searchParams).year);
  const year = years.includes(asked) ? asked : (years[0] ?? new Date().getFullYear());
  const data = rider ? await wrapped(rider, year) : DEMO_WRAPPED;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-4xl font-bold">
            {s.ui.title} <span className="text-accent">{year}</span>
          </h1>
          <p className="mt-2 text-muted">{s.ui.lede}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {years.length > 1 ? (
            <Segmented
              param="year"
              label={s.ui.year}
              value={String(year)}
              options={years.slice(0, 4).map((y) => ({ value: String(y), label: String(y) }))}
            />
          ) : null}
          <LanguageSwitch value={locale} label={CHROME[locale].language} />
        </div>
      </div>
      {rider && data.rides === 0 ? (
        <p className="rounded-card bg-surface p-6 text-muted ring-1 ring-line">{s.ui.noRides(year)}</p>
      ) : (
        <WrappedStory key={`${year}-${locale}`} data={data} locale={locale} shareUrl={url} demo={!rider} />
      )}
    </div>
  );
}
