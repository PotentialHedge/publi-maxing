'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { importState, resumeImport, subscribeImport } from '@/lib/background-import';

/**
 * Keeps a ride import going on every page (it survives moving around the app, and picks up
 * again after a reload), and shows a small pill with its progress. /me shows the full banner.
 */
export function ImportRunner() {
  const router = useRouter();
  const path = usePathname();
  const s = useSyncExternalStore(subscribeImport, importState, () => null);
  useEffect(() => resumeImport(() => router.refresh()), [router]);
  if (s?.phase !== 'running' || path === '/me') return null;
  return (
    <Link
      href="/me"
      role="status"
      className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-50 flex items-center gap-2 rounded-full bg-chrome px-4 py-2 text-sm font-bold text-chrome-ink shadow-lg"
    >
      <span className="size-2.5 animate-pulse rounded-full bg-accent" aria-hidden="true" />
      Importing rides{s.added ? `: ${s.added}` : '…'}
    </Link>
  );
}
