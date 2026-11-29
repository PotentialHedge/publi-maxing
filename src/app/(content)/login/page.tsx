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
        Use the phone number of your PubliBike account. Your browser logs in to PubliBike directly: the number and the
        SMS code never reach our server, and neither does your PubliBike login: your browser proves your rides to us
        with a cryptographic proof. Nothing is imported until you agree on the next screen.
      </p>
      <p role="note" className="mt-4 rounded-card bg-surface-2 px-4 py-3 text-center text-sm">
        <strong>This is not the PubliBike website.</strong> publimaxxing is an independent fan project, not affiliated
        with PubliBike AG or Velospot. Only enter your number here if you want your rides on these boards.
      </p>
      <LoginForm />
    </div>
  );
}
