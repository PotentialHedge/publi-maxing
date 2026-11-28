import type { Metadata } from 'next';
import { randomNickname } from '@/lib/nickname';
import { ConsentForm } from './ConsentForm';

export const metadata: Metadata = { title: 'Before we import' };
export const dynamic = 'force-dynamic';

export default function ConsentPage() {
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
            Your PubliBike account id, so we recognise you next time. Your phone number and the SMS code went straight
            from your browser to PubliBike; we never saw them.
          </li>
          <li>
            Your PubliBike login is used once for this import and logged out right after. We never store it. To fetch
            new rides later, just log in again.
          </li>
        </ul>
        <h2 className="text-lg font-bold">What we never do</h2>
        <p>Rent, unlock, pay or change anything in your PubliBike account. We only make read-only calls.</p>
        <h2 className="text-lg font-bold">What becomes public</h2>
        <p>
          If you choose to appear on the boards: your nickname, your totals (time, rides, distance) and your best times
          between stations, with the month but never the day or time. Your individual rides stay private.
        </p>
      </div>

      <ConsentForm suggestion={randomNickname()} />
    </div>
  );
}
