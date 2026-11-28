'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { SwitchField } from '@/components/ui/Switch';
import { NICKNAME_HINT } from '@/lib/nickname';

export function ConsentForm({ suggestion }: { suggestion: string }) {
  const router = useRouter();
  const [nickname, setNickname] = useState(suggestion);
  const [isPublic, setPublic] = useState(true);
  const [resync, setResync] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = useId();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const res = await fetch('/api/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agree, nickname, isPublic, resync }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(data.error ?? 'Something went wrong.');
      setBusy(false);
      return;
    }
    router.push(data.next);
    router.refresh();
  }

  async function onCancel() {
    setBusy(true);
    await fetch('/api/auth/cancel', { method: 'POST' }).catch(() => {});
    router.push('/');
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5">
      <div className="space-y-2">
        <label htmlFor={`${id}-nick`} className="font-bold">
          Your nickname
        </label>
        <p id={`${id}-nick-hint`} className="text-sm text-muted">
          What the boards show. Don&rsquo;t use your real name. {NICKNAME_HINT}
        </p>
        <input
          id={`${id}-nick`}
          required
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9][A-Za-z0-9_.\-]{1,18}[A-Za-z0-9]"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          aria-describedby={`${id}-nick-hint`}
          autoComplete="nickname"
          className="w-full rounded-2xl bg-surface px-4 py-3 text-lg ring-1 ring-line focus:ring-2 focus:ring-accent focus:outline-none"
        />
      </div>

      <div className="divide-y divide-line rounded-card bg-surface px-5 ring-1 ring-line">
        <SwitchField
          label="Show me on the leaderboards"
          hint="Your nickname and totals appear on public boards. You can switch this off at any time."
          checked={isPublic}
          onCheckedChange={setPublic}
        />
        <SwitchField
          label="Keep syncing every night"
          hint="We keep your PubliBike login (encrypted) and fetch new rides nightly. Off: we import once and log out of PubliBike right away; log in again to update."
          checked={resync}
          onCheckedChange={setResync}
        />
      </div>

      <label className="flex items-start gap-3 rounded-card bg-surface-2 p-4">
        <input
          type="checkbox"
          required
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
          className="mt-1 size-5 shrink-0"
        />
        <span>
          I want publimaxxing to import my PubliBike ride history as described above. I can export or delete everything
          at any time from my stats page. I understand publimaxxing is not affiliated with PubliBike. (
          <a href="/privacy" target="_blank" className="underline">
            Privacy
          </a>
          )
        </span>
      </label>

      {err ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-2 text-danger-ink">
          {err}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy || !agree}>
        {busy ? 'Importing your rides… (up to a minute)' : 'Import my rides'}
      </Button>
      <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={onCancel}>
        Cancel, import nothing
      </Button>
    </form>
  );
}
