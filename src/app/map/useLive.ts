'use client';

import { useEffect, useState } from 'react';
import type { Live } from '@/server/live';

const POLL_MS = 60_000;

/**
 * Live counts for a city, polled only while `active` and the tab is visible. The last counts
 * stay through failures and reloads; `failed` says they could not be refreshed.
 */
export function useLive(slug: string, active: boolean): { live: Live | null; failed: boolean } {
  const [live, setLive] = useState<Live | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active) return;
    const key = `pm_live_${slug}`;
    let stop = false;
    let fresh = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`/api/live?city=${slug}`);
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as Live;
        if (stop) return;
        fresh = true;
        setLive(d);
        setFailed(d.stale);
        try {
          localStorage.setItem(key, JSON.stringify(d));
        } catch {}
      } catch {
        if (stop) return;
        setFailed(true);
        if (fresh) return;
        try {
          const old = localStorage.getItem(key);
          if (old) setLive((cur) => cur ?? (JSON.parse(old) as Live));
        } catch {}
      }
    };
    void load();
    const timer = setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [slug, active]);
  return { live, failed };
}
