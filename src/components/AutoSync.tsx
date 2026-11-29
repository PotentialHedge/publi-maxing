'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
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
      const r = await proveHistory(s.token, { pagesPerProof: 1, maxProofs: 5 });
      if (!r.ok) {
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
      if (r.added) router.refresh();
    }
    // One tab at a time, where the browser has Web Locks.
    if (navigator.locks) navigator.locks.request('pm-sync', { ifAvailable: true }, (l) => (l ? run() : undefined));
    else run();
  }, [router]);
  return null;
}
