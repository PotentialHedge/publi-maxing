import type { Metadata } from 'next';
import { randomNickname } from '@/lib/nickname';
import { ConsentForm } from './ConsentForm';

export const metadata: Metadata = { title: 'Before we import' };
export const dynamic = 'force-dynamic';

export default function ConsentPage() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-bold sm:text-4xl">Before we import</h1>
      <p className="mt-3 text-muted">You&rsquo;re logged in to PubliBike.</p>

      <ul className="mt-6 list-disc space-y-1 rounded-card bg-surface py-4 pr-5 pl-9 ring-1 ring-line">
        <li>We only read your rides and your PubliBike account id.</li>
        <li>We never rent, unlock, pay or change anything.</li>
        <li>Public only if you choose: your nickname and totals. Single rides stay private.</li>
      </ul>

      <details className="mt-3 text-sm text-muted">
        <summary className="cursor-pointer font-bold text-accent underline">Details</summary>
        <div className="mt-3 space-y-3">
          <h2 className="font-bold text-ink">What we read</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Your ride history: start and end station, start and end time, vehicle type. Nothing else from your
              account. Not your name, email, payment details or subscription.
            </li>
            <li>
              Your PubliBike account id, so we recognise you next time. Your phone number and the SMS code went straight
              from your browser to PubliBike; we never saw them.
            </li>
            <li>
              Your PubliBike login never leaves this device. Your browser fetches the rides from PubliBike itself and
              proves them to us with a cryptographic proof (TLSNotary), with the login hidden, so we can trust the rides
              without ever seeing it. With &ldquo;Keep me synced&rdquo; this browser keeps the login and does this again
              when you visit, at most once a day.
            </li>
          </ul>
          <h2 className="font-bold text-ink">What we never do</h2>
          <p>Rent, unlock, pay or change anything in your PubliBike account. We only make read-only calls.</p>
          <h2 className="font-bold text-ink">What becomes public</h2>
          <p>
            If you choose to appear on the boards: your nickname, your totals (time, rides, distance) and your best
            times between stations, with the month but never the day or time. Your individual rides stay private.
          </p>
          <p>
            You can export or delete everything at any time from your stats page. publimaxxing is not affiliated with
            PubliBike.
          </p>
        </div>
      </details>

      <ConsentForm suggestion={randomNickname()} />
    </div>
  );
}
