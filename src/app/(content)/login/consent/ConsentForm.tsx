'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useId, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';
import { SwitchField } from '@/components/ui/Switch';
import { NICKNAME_HINT } from '@/lib/nickname';
import { proofErrorText, proveHistory } from '@/lib/tlsn-browser';
import { dropHeldLogin, forgetHeldLogin, heldLogin, settle } from '@/lib/velospot-browser';

const noSubscribe = () => () => {};
// A string snapshot, so useSyncExternalStore sees a stable value.
const heldLoginRaw = () => JSON.stringify(heldLogin());
const parse = (raw: string) => JSON.parse(raw) as ReturnType<typeof heldLogin>;

export function ConsentForm({ suggestion }: { suggestion: string }) {
  const router = useRouter();
  const [nickname, setNickname] = useState(suggestion);
  const [isPublic, setPublic] = useState(true);
  // The PubliBike login lives in this tab (sessionStorage), never on our server.
  const held = useSyncExternalStore(noSubscribe, heldLoginRaw, () => undefined);
  const [expired, setExpired] = useState(false);
  const pending = expired || held === undefined ? (held === undefined ? undefined : null) : parse(held);
  const [progress, setProgress] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = useId();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pending) return;
    setErr(null);
    setBusy(true);
    const res = await fetch('/api/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket: pending.ticket, agree, nickname, isPublic }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 410) {
      await dropHeldLogin();
      setExpired(true);
    }
    if (!res.ok) {
      setErr(data.error ?? 'Something went wrong.');
      setBusy(false);
      return;
    }
    // The account exists now: prove the whole ride history, a few pages per proof.
    setProgress('Proving your rides to us… the login stays on this device.');
    const r = await proveHistory(pending.token, {
      pagesPerProof: 5,
      maxProofs: 40,
      onProgress: (n) => setProgress(`Imported ${n} rides so far…`),
    });
    await settle(pending.token, pending.keep);
    forgetHeldLogin();
    router.push(r.ok ? data.next : `/me?import=failed&why=${encodeURIComponent(proofErrorText(r.error))}`);
    router.refresh();
  }

  async function onCancel() {
    setBusy(true);
    await dropHeldLogin();
    router.push('/');
    router.refresh();
  }

  if (pending === undefined) return null;
  if (pending === null) {
    return (
      <div className="mt-6 rounded-card bg-surface-2 p-5 text-center">
        <p className="font-bold">No PubliBike login in this tab</p>
        <p className="mt-1 text-muted">
          It expired, or you logged in in another tab.{' '}
          <Link href="/login" className="font-bold text-accent underline">
            Start again
          </Link>
        </p>
      </div>
    );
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
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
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
        {busy ? 'Importing your rides… (up to a few minutes)' : 'Import my rides'}
      </Button>
      {progress ? (
        <p role="status" className="text-center text-sm text-muted">
          {progress}
        </p>
      ) : null}
      <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={onCancel}>
        Cancel, import nothing
      </Button>
    </form>
  );
}
