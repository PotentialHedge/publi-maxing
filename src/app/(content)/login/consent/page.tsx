import type { Metadata } from 'next';
import Link from 'next/link';
import { randomNickname } from '@/lib/nickname';
import { getPending } from '@/server/session';
import { ConsentForm } from './ConsentForm';

export const metadata: Metadata = { title: 'Before we import' };
export const dynamic = 'force-dynamic';

export default async function ConsentPage() {
  const pending = await getPending();
  if (!pending || pending.step !== 'consent') {
    return (
      <div className="mx-auto max-w-md pt-10 text-center">
        <h1 className="text-3xl font-bold">That login expired</h1>
        <p className="mt-3 text-muted">
          For your safety the login only lasts 15 minutes.{' '}
          <Link href="/login" className="font-bold text-accent underline">
            Start again
          </Link>
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-bold sm:text-4xl">Before we import anything</h1>
      <p className="mt-3 text-muted">You&rsquo;re logged in to PubliBike. Here is exactly what happens next.</p>

      <div className="mt-6 space-y-4 rounded-card bg-surface p-5 ring-1 ring-line">
        <h2 className="text-lg font-bold">What we read</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Your ride history: start and end station, start and end time, vehicle type. Nothing else from your account.
            Not your name, email, payment details or subscription.
          </li>
          <li>
            Your PubliBike account id, so we recognise you next time. Your phone number is only stored as a one-way
            hash.
          </li>
        </ul>
        <h2 className="text-lg font-bold">What we never do</h2>
        <p>Rent, unlock, pay or change anything in your PubliBike account. We only make read-only calls.</p>
        <h2 className="text-lg font-bold">What becomes public</h2>
        <p>
          If you choose to appear on the boards: your nickname, your totals (time, rides, distance) and your best times
          between stations, with the date but never the time of day. Your individual rides stay private.
        </p>
      </div>

      <ConsentForm suggestion={randomNickname()} />
    </div>
  );
}
