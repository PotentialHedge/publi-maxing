import Link from 'next/link';
import { CHROME } from '@/lib/i18n';
import { currentLocale } from '@/server/locale';
import { currentRider } from '@/server/session';
import { Logo } from './Logo';
import { NavLink } from './NavLink';

export async function SiteHeader() {
  const [rider, locale] = await Promise.all([currentRider(), currentLocale()]);
  const t = CHROME[locale];
  return (
    <header className="bg-chrome">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:gap-x-6">
        <Link href="/" aria-label="publimaxxing home">
          {/* On the narrowest phones the tile alone, so the nav fits on the same row. */}
          <Logo wordmarkClassName="max-[24rem]:sr-only" />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-0.5 text-sm font-bold sm:gap-1 sm:text-[15px]">
          <NavLink href="/">{t.leaderboard}</NavLink>
          <NavLink href="/map">{t.map}</NavLink>
          <NavLink href="/wrapped">{t.wrapped}</NavLink>
          {rider ? (
            <NavLink href="/me">{t.me}</NavLink>
          ) : (
            <NavLink href="/login" cta>
              {t.login}
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}
