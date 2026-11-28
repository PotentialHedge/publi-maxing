'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/Dialog';
import { SwitchField } from '@/components/ui/Switch';
import { NICKNAME_HINT } from '@/lib/nickname';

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

export function MeActions({ resync }: { resync: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {msg ? (
        <span role="status" className="text-sm text-muted">
          {msg}
        </span>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={async () => {
          if (!resync) {
            router.push('/login?again=1');
            return;
          }
          setBusy(true);
          try {
            const r = await post('/api/me/sync');
            if (r.next) {
              router.push(r.next);
              return;
            }
            setMsg(r.added ? `${r.added} new rides` : 'Up to date');
            router.refresh();
          } catch (e) {
            setMsg((e as Error).message);
          }
          setBusy(false);
        }}
      >
        {busy ? 'Syncing…' : 'Fetch new rides'}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={async () => {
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

export function Settings(props: { nickname: string; isPublic: boolean; showOnRoutes: boolean; resync: boolean }) {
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
          label="Show me on route duels"
          hint="Your best times between stations, with the date (never the time of day)."
          checked={props.showOnRoutes}
          disabled={!props.isPublic}
          onCheckedChange={(v) => save({ showOnRoutes: v })}
        />
        <SwitchField
          label="Nightly re-sync"
          hint={
            props.resync
              ? 'On: we keep your PubliBike login, encrypted. Switching off deletes it and logs it out at PubliBike.'
              : 'Off: we keep no PubliBike login. To turn it on, log out and log in again.'
          }
          checked={props.resync}
          disabled={!props.resync}
          onCheckedChange={(v) => {
            if (!v) save({ resync: false });
          }}
        />
      </div>
      {err ? (
        <p role="alert" className="mt-2 text-[#ff8a9c]">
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
            description="This deletes your nickname, every imported ride, and any stored PubliBike login. It can't be undone. Your PubliBike account itself is not touched."
          >
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button variant="ghost">Keep it</Button>
              </DialogClose>
              <Button
                variant="danger"
                onClick={async () => {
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
