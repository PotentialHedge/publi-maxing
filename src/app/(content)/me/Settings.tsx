'use client';

import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/Dialog';
import { SwitchField } from '@/components/ui/Switch';
import { NICKNAME_HINT } from '@/lib/nickname';
import { proofErrorText, proveHistory } from '@/lib/tlsn-browser';
import { forgetSync, markSynced, stopSync, syncState } from '@/lib/velospot-browser';

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong.');
  return data;
}

export function MeActions() {
  const router = useRouter();
  const [fetching, setFetching] = useState<string | null>(null);

  async function fetchNew() {
    // With sync in this browser, prove new rides right away; without, log in again.
    const s = syncState();
    if (!s) return router.push('/login?again=1');
    setFetching('Proving your new rides…');
    const r = await proveHistory(s.token, { firstPages: 1, pagesPerProof: 5, maxProofs: 10 });
    if (r.ok) {
      markSynced(r.more ? 10 * 60_000 : undefined);
      const n = r.added ? `${r.added} new rides.` : 'No new rides.';
      setFetching(r.more ? `${n} There are more; they come in on your next visits.` : n);
      router.refresh();
    } else if (r.error === 'expired') {
      forgetSync();
      router.push('/login?again=1');
    } else setFetching(proofErrorText(r.error));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={fetchNew} disabled={fetching === 'Proving your new rides…'}>
        Fetch new rides
      </Button>
      {fetching ? (
        <span role="status" className="text-sm text-muted">
          {fetching}
        </span>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        onClick={async () => {
          // Logged out here means no more daily sync from this browser either.
          await stopSync();
          await post('/api/auth/logout');
          router.push('/');
          router.refresh();
        }}
      >
        Log out
      </Button>
    </div>
  );
}

const noSubscribe = () => () => {};
const syncing = () => syncState() !== null;

/** Daily sync in this browser: on (with a way to stop) or off (log in again to turn it on). */
function SyncField() {
  const router = useRouter();
  const on = useSyncExternalStore(noSubscribe, syncing, () => null);
  const [, rerender] = useState(0);
  if (on === null) return null;
  return (
    <SwitchField
      label="Keep me synced in this browser"
      hint={
        on
          ? 'Your PubliBike login never leaves this device. When you visit, at most once a day, this browser fetches your new rides and proves them to us (TLSNotary), so we never see the login. Switching off logs it out at PubliBike.'
          : 'Off. To turn it on, use “Fetch new rides” and leave “Keep me synced” on when you log in.'
      }
      checked={on}
      onCheckedChange={async (v) => {
        if (v) return router.push('/login?again=1');
        await stopSync();
        rerender((n) => n + 1);
      }}
    />
  );
}

export function Settings(props: { nickname: string; isPublic: boolean; showOnRoutes: boolean }) {
  const router = useRouter();
  const [nickname, setNickname] = useState(props.nickname);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(body: Record<string, unknown>) {
    setErr(null);
    setSaved(false);
    try {
      await post('/api/me/settings', body);
      setSaved(true);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <Card id="settings" className="scroll-mt-6">
      <Eyebrow>Settings & your data</Eyebrow>
      <form
        className="flex flex-wrap items-end gap-3 pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          save({ nickname });
        }}
      >
        <div className="min-w-56 flex-1">
          <label htmlFor="nick" className="font-bold">
            Nickname
          </label>
          <p id="nick-hint" className="text-sm text-muted">
            {NICKNAME_HINT}
          </p>
          <input
            id="nick"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            aria-describedby="nick-hint"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="mt-1 w-full rounded-2xl bg-surface-2 px-4 py-2.5 ring-1 ring-line focus:ring-2 focus:ring-accent focus:outline-none"
          />
        </div>
        <Button type="submit" size="md" variant="secondary">
          Save
        </Button>
      </form>
      <div className="divide-y divide-line border-t border-line">
        <SwitchField
          label="Show me on the leaderboards"
          hint="Your nickname and totals on public boards, and a public profile page."
          checked={props.isPublic}
          onCheckedChange={(v) => save({ isPublic: v })}
        />
        <SwitchField
          label="Show me on the map"
          hint="Your best times between stations, with the month (never the day or time)."
          checked={props.showOnRoutes}
          disabled={!props.isPublic}
          onCheckedChange={(v) => save({ showOnRoutes: v })}
        />
        <SyncField />
      </div>
      {err ? (
        <p role="alert" className="mt-2 text-danger-ink">
          {err}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="mt-2 text-sm text-lime">
          Saved.
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <Button asChild variant="secondary" size="sm">
          <a href="/api/me/export" download>
            Export my data (JSON)
          </a>
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="danger" size="sm">
              Delete everything
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Delete your account?"
            description="This deletes your nickname and every imported ride. It can't be undone. Your PubliBike account itself is not touched."
          >
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button variant="ghost">Keep it</Button>
              </DialogClose>
              <Button
                variant="danger"
                onClick={async () => {
                  await stopSync();
                  const r = await post('/api/me/delete');
                  router.push(r.next);
                  router.refresh();
                }}
              >
                Delete for good
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </Card>
  );
}
