'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { Locale } from '@/lib/i18n';
import { useCanvasFont } from '@/lib/use-canvas-font';
import type { WrappedData } from '@/lib/wrapped';
import { buildSlides, drawFrame, H, totalDuration, W } from '@/lib/wrapped-render';
import { WRAPPED_STRINGS } from '@/lib/wrapped-strings';

/** A small looping story, no controls: the teaser on the front page. Still with reduced motion. */
export function WrappedPreview({ data, locale, url }: { data: WrappedData; locale: Locale; url: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const family = useCanvasFont();
  const slides = useMemo(
    () => (family ? buildSlides(data, WRAPPED_STRINGS[locale], { family, hideStations: true, url }) : null),
    [data, locale, family, url],
  );

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || !slides) return;
    const total = totalDuration(slides);
    // The intro alone reads as the title; still frames start on the first stat.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return drawFrame(ctx, slides, slides[0].dur + 2.9);
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      drawFrame(ctx, slides, ((now - t0) / 1000) % total);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [slides]);

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      aria-hidden="true"
      className="aspect-[9/16] w-full rounded-xl bg-black ring-2 ring-accent-ink"
    />
  );
}
