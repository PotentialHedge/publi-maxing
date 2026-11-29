import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { RiderProfile } from '@/components/RiderProfile';
import { Button } from '@/components/ui/Button';
import { ShareStats } from '@/components/ShareStats';
import { currentRider } from '@/server/session';
import { riderStats } from '@/server/stats';
import { ImportProgress } from './ImportProgress';
import { MeActions, Settings } from './Settings';

export const metadata: Metadata = { title: 'My stats' };
export const dynamic = 'force-dynamic';

export default async function MePage({ searchParams }: { searchParams: Promise<{ import?: string; why?: string }> }) {
  const rider = await currentRider();
  if (!rider) redirect('/login');
  const sp = await searchParams;
  const s = await riderStats(rider.id);
  const last = rider.lastImportAt
    ? new Intl.DateTimeFormat('en-CH', { timeZone: 'Europe/Zurich', dateStyle: 'medium', timeStyle: 'short' }).format(
        rider.lastImportAt,
      )
    : 'never';
  return (
    <div className="space-y-8">
      {sp.import === 'failed' ? (
        <p role="alert" className="rounded-card bg-danger-soft px-5 py-3 text-danger-ink">
          The import from PubliBike failed{sp.why ? `: ${sp.why.slice(0, 200)}` : '.'} Use “Fetch new rides” to log in
          again and retry.
        </p>
      ) : null}
      <ImportProgress partial={!!rider.lastImportAt && rider.historyResumeAt !== null} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted">Logged in as</p>
          <h1 className="text-4xl font-bold">{rider.nickname}</h1>
          <p className="mt-1 text-sm text-muted">
            {rider.isPublic ? 'Public on the boards' : 'Private: hidden from the boards'} · last import {last}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {s.totals.rides ? (
            <Button size="sm" variant="secondary" asChild>
              <Link href="/wrapped">Your year on Publi</Link>
            </Button>
          ) : null}
          <ShareStats nickname={rider.nickname} own isPublic={rider.isPublic} />
          <MeActions />
        </div>
      </div>
      <RiderProfile s={s} privateDetails />
      <Settings nickname={rider.nickname} isPublic={rider.isPublic} showOnRoutes={rider.showOnRoutes} />
    </div>
  );
}
