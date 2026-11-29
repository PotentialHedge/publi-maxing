'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { markSynced, stopSync, SYNC_EVERY_MS, syncState } from '@/lib/velospot-browser';

/**
 * Daily sync for riders who opted in: this browser keeps their PubliBike token and, on a
 * visit, hands it to our server at most once a day to read new rides. Renders nothing.
 */
export function AutoSync() {
  const router = useRouter();
  useEffect(() => {
    const due = () => {
      const s = syncState();
      return s && Date.now() - s.last >= SYNC_EVERY_MS ? s : null;
    };
    if (!due()) return;

    async function run() {
      const s = due(); // again, inside the lock: another tab may just have synced
      if (!s) return;
      markSynced(); // before the call, so a reload or a second tab doesn't try again meanwhile
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: s.token }),
      }).catch(() => null);
      if (res?.status === 410) await stopSync();
      else if (res?.ok && !((await res.json().catch(() => ({}))) as { skipped?: boolean }).skipped) router.refresh();
    }
    // One tab at a time, where the browser has Web Locks.
    if (navigator.locks) navigator.locks.request('pm-sync', { ifAvailable: true }, (l) => (l ? run() : undefined));
    else run();
  }, [router]);
  return null;
}
