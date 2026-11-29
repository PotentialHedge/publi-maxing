'use client';

import { useEffect, useState } from 'react';
import { Button } from './ui/Button';

/** "Share with your friends": copies the link to the rider's public profile (/u/<nickname>). */
export function CopyProfileLink({ nickname }: { nickname: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | string>('idle');
  useEffect(() => {
    if (status !== 'copied') return;
    const t = setTimeout(() => setStatus('idle'), 2500);
    return () => clearTimeout(t);
  }, [status]);

  async function copy() {
    const url = new URL(`/u/${encodeURIComponent(nickname)}`, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus(url); // no clipboard: show the link to copy by hand
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={copy}>
        {status === 'copied' ? 'Link copied ✓' : 'Share with your friends'}
      </Button>
      <span role="status" className="text-sm break-all">
        {status !== 'idle' && status !== 'copied' ? status : ''}
      </span>
    </span>
  );
}
