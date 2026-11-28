import Link from 'next/link';
import { currentRider } from '@/server/session';
import { Logo } from './Logo';
import { NavLink } from './NavLink';

export async function SiteHeader() {
  const rider = await currentRider();
  return (
    <header className="bg-chrome">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 sm:gap-x-6">
        <Link href="/" aria-label="publimaxxing home">
          {/* On the narrowest phones the tile alone, so the nav fits on the same row. */}
          <Logo wordmarkClassName="max-[24rem]:sr-only" />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-0.5 text-sm font-bold sm:gap-1 sm:text-[15px]">
          <NavLink href="/">Leaderboard</NavLink>
          <NavLink href="/map">Map</NavLink>
          {rider ? (
            <NavLink href="/me">My stats</NavLink>
          ) : (
            <NavLink href="/login" cta>
              Log in
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}
