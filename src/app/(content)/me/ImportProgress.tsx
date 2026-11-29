'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { importState, resumeImport, subscribeImport } from '@/lib/background-import';

/**
 * Runs a queued ride import and shows how far it got; the page refreshes as rides come in.
 * `partial`: an earlier first import was cut short (and nothing runs here now).
 */
export function ImportProgress({ partial }: { partial: boolean }) {
  const router = useRouter();
  const s = useSyncExternalStore(subscribeImport, importState, () => null);
  useEffect(() => resumeImport(() => router.refresh()), [router]);
  if (!s)
    return partial ? (
      <p role="status" className="rounded-card bg-surface-2 px-5 py-3">
        Your older rides are still coming in. The rest arrive on your next visits (with daily sync on), or use “Fetch
        new rides”.
      </p>
    ) : null;
  if (s.phase === 'running')
    return (
      <p role="status" className="flex items-center gap-3 rounded-card bg-accent-soft px-5 py-3">
        <span className="size-3 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden="true" />
        <span>
          Importing your rides{s.added ? `: ${s.added} so far` : ''}… Keep this tab open. The login stays on this
          device.
        </span>
      </p>
    );
  if (s.phase === 'failed')
    return (
      <p role="alert" className="rounded-card bg-danger-soft px-5 py-3 text-danger-ink">
        The import stopped{s.added ? ` after ${s.added} rides` : ''}: {s.message}
      </p>
    );
  return (
    <p role="status" className="rounded-card bg-surface-2 px-5 py-3">
      {s.more ? `Imported ${s.added} rides. The rest come in on your next visits.` : `Done: ${s.added} rides imported.`}
    </p>
  );
}
