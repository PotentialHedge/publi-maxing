'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { track } from '@/lib/analytics';
import { WRAPPED_SEEN_COOKIE, type Locale } from '@/lib/i18n';
import { useCanvasFont } from '@/lib/use-canvas-font';
import type { WrappedData } from '@/lib/wrapped';
import { buildSlides, drawFrame, H, slideAt, totalDuration, W } from '@/lib/wrapped-render';
import { WRAPPED_STRINGS } from '@/lib/wrapped-strings';
import { renderVideo, type VideoMode } from '@/lib/wrapped-video';
import { Button } from './ui/Button';
import { Segmented } from './ui/Segmented';
import { SwitchField } from './ui/Switch';

const HOLD_MS = 200;

/**
 * The story player: a 9:16 canvas that plays like an Instagram story (tap the right side for
 * the next slide, the left for the one before, hold to pause), then makes the same frames into a video the
 * rider can share or download. Everything is drawn here, in the rider's browser.
 */
export function WrappedStory({
  data,
  locale,
  shareUrl,
  demo,
}: {
  data: WrappedData;
  locale: Locale;
  /** The page people land on from a shared video ("publi.potentialhedge.com/wrapped"). */
  shareUrl: string;
  demo?: boolean;
}) {
  const s = WRAPPED_STRINGS[locale];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const family = useCanvasFont();
  const [hideStations, setHideStations] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [index, setIndex] = useState(0);
  const timeRef = useRef(0);
  // Holding a finger or the mouse on the story pauses it, like Instagram; letting go plays on.
  const heldRef = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipClick = useRef(false);
  const [mode, setMode] = useState<VideoMode>('slides');
  const [made, setMade] = useState<{ files: File[]; urls: string[]; key: unknown } | null>(null);
  const [making, setMaking] = useState<number | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Seen: the front page stops showing it off (src/app/(content)/page.tsx).
  useEffect(() => {
    if (demo) return;
    // Watching an older year leaves a newer one unseen.
    const seen = Number(new RegExp(`${WRAPPED_SEEN_COOKIE}=(\\d+)`).exec(document.cookie)?.[1] ?? 0);
    if (data.year > seen)
      document.cookie = `${WRAPPED_SEEN_COOKIE}=${data.year}; path=/; max-age=${400 * 86400}; samesite=lax`;
  }, [demo, data.year]);

  const display = shareUrl.replace(/^https?:\/\//, '');
  const slides = useMemo(
    () => (family ? buildSlides(data, s, { family, hideStations, url: display }) : null),
    [data, s, family, hideStations, display],
  );
  const duration = slides ? totalDuration(slides) : 0;

  // Videos made before the station names were hidden (or in the other mode) no longer match.
  const key = useMemo(() => [slides, mode], [slides, mode]);
  const current = made && made.key === key ? made : null;
  useEffect(() => () => made?.urls.forEach((u) => URL.revokeObjectURL(u)), [made]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !slides) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      if (playing && !heldRef.current) timeRef.current = Math.min(duration, timeRef.current + (now - last) / 1000);
      last = now;
      const at = slideAt(slides, timeRef.current);
      drawFrame(ctx, slides, timeRef.current);
      setIndex(at.index);
      if (fillRef.current) fillRef.current.style.width = `${Math.min(100, (at.t / slides[at.index].dur) * 100)}%`;
      if (timeRef.current >= duration) setPlaying(false);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [slides, playing, duration]);

  function jump(dir: -1 | 1) {
    if (!slides) return;
    const at = slideAt(slides, timeRef.current);
    const target = Math.max(0, Math.min(slides.length - 1, at.index + dir));
    // Back within the first second goes to the slide before; later, to the start of this one.
    const i = dir < 0 && at.t > 1 ? at.index : target;
    timeRef.current = slides.slice(0, i).reduce((sum, x) => sum + x.dur, 0) + (i > 0 ? 0.41 : 0);
    if (dir > 0 && at.index === slides.length - 1) timeRef.current = duration;
    setPlaying(true);
  }

  /** A press that lasts past HOLD_MS is a hold (pause), not a tap (next/previous). */
  function pressStart() {
    skipClick.current = false;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      heldRef.current = true;
    }, HOLD_MS);
  }
  function pressEnd() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    // The click that follows a hold must not also change the slide.
    if (heldRef.current) skipClick.current = true;
    heldRef.current = false;
  }
  function tap(dir: -1 | 1) {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    jump(dir);
  }
  const press = {
    onPointerDown: pressStart,
    onPointerUp: pressEnd,
    onPointerCancel: pressEnd,
    onPointerLeave: pressEnd,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  };

  async function make() {
    if (!slides) return;
    setStatus(null);
    setMaking(0);
    try {
      const r = await renderVideo(slides, `publimaxxing-${data.year}`, mode, (p) => setMaking(Math.round(p * 100)));
      if ('error' in r) setStatus(s.ui.noVideo);
      else {
        setMade({ files: r.files, urls: r.files.map((f) => URL.createObjectURL(f)), key });
        track('wrapped-video-made', { mode });
      }
    } catch {
      setStatus(s.ui.noVideo);
    } finally {
      setMaking(null);
    }
  }

  async function share() {
    if (!current) return;
    setStatus(null);
    try {
      await navigator.share({ files: current.files, title: s.ui.title, text: `${s.ui.shareText} ${shareUrl}` });
      track('wrapped-shared', { mode });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus(s.ui.shareFailed);
    }
  }
  const canShareFile =
    !!current && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: current.files });

  return (
    <div className="flex flex-col items-center gap-6 lg:flex-row lg:items-start lg:justify-center lg:gap-10">
      <div className="relative w-full max-w-[min(26rem,calc((100dvh-9rem)*9/16))] shrink-0 touch-manipulation select-none [-webkit-touch-callout:none]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          role="img"
          aria-label={`${s.ui.title} ${data.year}`}
          className="aspect-[9/16] w-full rounded-card bg-black ring-1 ring-line"
        />
        {/* Story bars and tap zones sit on top of the canvas; they are not in the video. */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex gap-1" aria-hidden="true">
          {(slides ?? []).map((sl, i) => (
            <div key={sl.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              {i < index ? <div className="h-full w-full bg-white" /> : null}
              {i === index ? <div ref={fillRef} className="h-full w-0 bg-white" /> : null}
            </div>
          ))}
        </div>
        <button
          type="button"
          aria-label="Previous"
          className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize"
          onClick={() => tap(-1)}
          {...press}
        />
        <button
          type="button"
          aria-label="Next"
          className="absolute inset-y-0 right-0 w-2/3 cursor-e-resize"
          onClick={() => tap(1)}
          {...press}
        />
        {demo ? (
          <span className="absolute top-7 right-3 rounded-full bg-gold px-3 py-1 text-sm font-bold text-black">
            {s.ui.example}
          </span>
        ) : null}
      </div>

      <div className="w-full max-w-md space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPlaying((p) => !p)} disabled={!slides}>
            {playing ? s.ui.pause : s.ui.play}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              timeRef.current = 0;
              setPlaying(true);
            }}
          >
            {s.ui.again}
          </Button>
        </div>
        <p className="text-sm text-muted">{s.ui.tap}</p>

        {demo ? (
          <Button asChild size="lg">
            <Link href="/login">{s.ui.loginCta}</Link>
          </Button>
        ) : (
          <>
            <div className="rounded-card bg-surface px-4 ring-1 ring-line">
              <SwitchField
                label={s.ui.hideStations}
                hint={s.ui.hideStationsHint}
                checked={hideStations}
                onCheckedChange={setHideStations}
              />
            </div>
            <div className="space-y-2">
              <Segmented
                label={s.ui.make}
                value={mode}
                onChange={(v) => setMode(v as VideoMode)}
                options={[
                  { value: 'slides', label: s.ui.modeSlides },
                  { value: 'one', label: s.ui.modeOne },
                ]}
              />
              <p className="text-sm text-muted">{s.ui.modeHint}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {current ? (
                <>
                  {canShareFile ? (
                    <Button size="lg" onClick={share}>
                      {s.ui.share}
                    </Button>
                  ) : null}
                  {current.files.length === 1 ? (
                    <Button size="lg" variant={canShareFile ? 'secondary' : 'primary'} asChild>
                      <a
                        href={current.urls[0]}
                        download={current.files[0].name}
                        onClick={() => track('wrapped-downloaded', { mode })}
                      >
                        {s.ui.download}
                      </a>
                    </Button>
                  ) : (
                    // Browsers block a burst of downloads from one click: one link per clip.
                    <div className="w-full">
                      <p className="mb-2 text-sm font-bold">
                        {s.ui.download} · {s.ui.clips(current.files.length)}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {current.files.map((f, i) => (
                          <a
                            key={f.name}
                            href={current.urls[i]}
                            download={f.name}
                            onClick={() => track('wrapped-downloaded', { mode })}
                            className="inline-flex size-10 items-center justify-center rounded-full bg-surface-2 font-bold ring-1 ring-line hover:bg-accent hover:text-accent-ink"
                          >
                            {i + 1}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <Button size="lg" onClick={make} disabled={!slides || making !== null}>
                  {making !== null ? s.ui.making(making) : s.ui.make}
                </Button>
              )}
            </div>
          </>
        )}
        <p role="status" className="min-h-5 text-sm text-muted">
          {status}
        </p>
      </div>
    </div>
  );
}
