import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentRider } from '@/server/session';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ again?: string }> }) {
  // `?again=1`: a logged-in rider logging in again to fetch new rides.
  if (!(await searchParams).again && (await currentRider())) redirect('/me');
  return (
    <div className="mx-auto max-w-md pt-6">
      <div className="mx-auto mb-5 grid size-14 place-items-center rounded-full bg-mauve text-white">
        <svg
          viewBox="0 0 24 24"
          className="size-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path
            d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <h1 className="text-center text-4xl font-bold">Log in to max</h1>
      <p className="mt-3 text-center text-muted">
        With your PubliBike phone number. Your login never leaves this device.
      </p>
      <p role="note" className="mt-4 rounded-card bg-surface-2 px-4 py-3 text-center text-sm">
        <strong>Not the PubliBike website:</strong> an independent fan project.
      </p>
      <LoginForm />
      <details className="group mt-6 text-sm text-muted">
        <summary className="cursor-pointer text-center font-bold text-accent underline">More</summary>
        <div className="mt-3 space-y-2">
          <p>
            Your browser logs in to PubliBike directly: the number, the SMS code and the login never reach our server.
            Your browser proves your rides to us with a cryptographic proof (TLSNotary) that hides the login.
          </p>
          <p>Nothing is imported until you agree on the next screen.</p>
          <p>
            <strong>Keep me synced:</strong> when you visit, at most once a day, this browser fetches your new rides the
            same way. Anyone using this browser could use the login, so switch it off on shared devices. You can stop
            any time on your stats page.
          </p>
          <p>
            publimaxxing is not affiliated with PubliBike AG or Velospot. Only enter your number if you want your rides
            on these boards.
          </p>
        </div>
      </details>
    </div>
  );
}
