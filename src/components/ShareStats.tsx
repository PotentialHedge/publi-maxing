'use client';

import { useEffect, useState } from 'react';
import { Button } from './ui/Button';
import { Dialog, DialogContent, DialogTrigger } from './ui/Dialog';

/**
 * "Share": the rider's card (/api/card/<nickname>) with the system share sheet where there is one
 * (image and link together where the browser can share files), plus copy-link and download.
 * Only public riders have a card; a private rider is told how to get one.
 */
export function ShareStats({ nickname, own, isPublic = true }: { nickname: string; own: boolean; isPublic?: boolean }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const path = `/u/${encodeURIComponent(nickname)}`;
  const card = `/api/card/${encodeURIComponent(nickname)}`;
  const text = own ? 'My PubliBike stats on publimaxxing' : `${nickname}'s PubliBike stats on publimaxxing`;

  // Fetch the image as soon as the dialog opens: Safari only shares within the click that asked for it,
  // so there is no time to download it then.
  useEffect(() => {
    if (!open || !isPublic || file) return;
    let live = true;
    fetch(card)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (live && b) setFile(new File([b], `publimaxxing-${nickname}.png`, { type: 'image/png' }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, isPublic, file, card, nickname]);

  const url = () => new URL(path, window.location.origin).toString();
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  async function share() {
    setStatus(null);
    const data: ShareData = { title: 'publimaxxing', text, url: url() };
    try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ ...data, files: [file] });
      else await navigator.share(data);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus('Sharing did not work here. Copy the link instead.');
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setStatus('Link copied.');
    } catch {
      setStatus(url());
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setStatus(null);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <path
              d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {own ? 'Share my stats' : 'Share'}
        </Button>
      </DialogTrigger>
      {isPublic ? (
        <DialogContent
          wide
          title={own ? 'Share your stats' : `Share ${nickname}'s stats`}
          description="Anyone with the link sees the public profile; the card shows up as the preview."
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated PNG, already the right size */}
          <img
            src={card}
            alt={`Share card: ${nickname}'s PubliBike stats`}
            width={1200}
            height={630}
            className="aspect-[1200/630] w-full rounded-xl bg-surface-2 ring-1 ring-line"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            {canShare ? <Button onClick={share}>Share…</Button> : null}
            <Button variant="secondary" onClick={copy}>
              Copy link
            </Button>
            <Button variant="ghost" asChild>
              <a href={`${card}?download=1`} download>
                Download image
              </a>
            </Button>
          </div>
          <p role="status" className="mt-3 min-h-5 text-sm break-all text-muted">
            {status}
          </p>
        </DialogContent>
      ) : (
        <DialogContent
          title="Your profile is private"
          description="Only public riders have a profile page and a share card. Turn on “Show me on the leaderboards” in your settings below, then come back here."
        >
          <Button variant="secondary" onClick={() => setOpen(false)}>
            OK
          </Button>
        </DialogContent>
      )}
    </Dialog>
  );
}
