import Link from 'next/link';
import type { Locale } from '@/lib/i18n';
import type { WrappedData } from '@/lib/wrapped';
import { WRAPPED_STRINGS } from '@/lib/wrapped-strings';
import { WrappedPreview } from './WrappedPreview';

/**
 * The front page's "year on Publi" card: for visitors (an example), and for riders until they
 * have watched theirs (their own, station names hidden).
 */
export function WrappedPromo({
  data,
  locale,
  guest,
  url,
}: {
  data: WrappedData;
  locale: Locale;
  guest: boolean;
  url: string;
}) {
  const s = WRAPPED_STRINGS[locale].ui;
  // Visitors go straight to logging in: that is how they get theirs.
  const href = guest ? '/login' : '/wrapped';
  return (
    <section
      aria-labelledby="wrapped-promo"
      className="flex items-center gap-5 rounded-card bg-accent p-5 text-accent-ink sm:gap-8 sm:p-6"
    >
      <Link href={href} tabIndex={-1} className="w-24 shrink-0 sm:w-32">
        <WrappedPreview data={data} locale={locale} url={url} />
      </Link>
      <div className="min-w-0">
        <h2 id="wrapped-promo" className="text-2xl leading-tight font-bold sm:text-3xl">
          {s.promoTitle(data.year)}
        </h2>
        <p className="mt-2 max-w-xl sm:text-lg">{guest ? s.promoBodyGuest : s.promoBody}</p>
        {/* The site's pill, inverted to stand on the accent. */}
        <Link
          href={href}
          className="mt-4 inline-flex min-h-11 items-center rounded-full bg-accent-ink px-5 font-bold text-accent transition hover:opacity-90 active:translate-y-px"
        >
          {guest ? s.promoCtaGuest : s.promoCta}
        </Link>
      </div>
    </section>
  );
}
