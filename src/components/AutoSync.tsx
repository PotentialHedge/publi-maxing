'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { track } from '@/lib/analytics';
import { proveHistory, tlsnSupported } from '@/lib/tlsn-browser';
import { forgetSync, markSynced, SYNC_EVERY_MS, syncState } from '@/lib/velospot-browser';

/**
 * Daily sync (on unless the rider switched it off): this browser keeps their PubliBike
 * login and, on a visit, at most once a day, proves their new rides to us with TLSNotary.
 * The login never leaves the device. Renders nothing.
 */
export function AutoSync() {
  const router = useRouter();
  useEffect(() => {
    const due = () => {
      const s = syncState();
      return s && Date.now() - s.last >= SYNC_EVERY_MS ? s : null;
    };
    if (!due() || !tlsnSupported()) return;

    async function run() {
      const s = due(); // again, inside the lock: another tab may just have synced
      if (!s) return;
      markSynced(); // before the proof, so a reload or a second tab doesn't start another
      // Usually one page brings everything new. If not (a first import that got cut short,
      // or a long time away), go on in bigger proofs.
      const r = await proveHistory(s.token, { firstPages: 1, pagesPerProof: 5, maxProofs: 5 });
      if (!r.ok) {
        track('sync-failed', { reason: r.error });
        // PubliBike dropped the login: forget it. Anything else: try again tomorrow.
        if (r.error === 'expired') forgetSync();
        return;
      }
      if (!r.known) {
        // No account here any more (deleted elsewhere): stop keeping the login.
        forgetSync();
        return;
      }
      // Logs this browser back in if its session ran out (never switches accounts).
      await fetch('/api/auth/ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket: r.ticket }),
      }).catch(() => null);
      // Still behind: carry on at the next visit after a few minutes, not tomorrow.
      if (r.more) markSynced(10 * 60_000);
      track('sync-done', { more: r.more ? 'yes' : 'no' });
      if (r.added) router.refresh();
    }
    // One tab at a time, where the browser has Web Locks.
    if (navigator.locks) navigator.locks.request('pm-sync', { ifAvailable: true }, (l) => (l ? run() : undefined));
    else run();
  }, [router]);
  return null;
}
