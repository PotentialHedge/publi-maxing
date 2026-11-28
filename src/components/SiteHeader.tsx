import Link from 'next/link';
import { currentRider } from '@/server/session';
import { Logo } from './Logo';
import { NavLink } from './NavLink';

export async function SiteHeader() {
  const rider = await currentRider();
  return (
    <header className="bg-chrome">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" aria-label="publimaxing home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 text-[15px] font-bold">
          <NavLink href="/">Leaderboard</NavLink>
          <NavLink href="/routes">Route duels</NavLink>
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
