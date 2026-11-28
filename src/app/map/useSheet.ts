'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

/** The three resting heights of the phone bottom sheet. */
export type Snap = 'closed' | 'half' | 'full';
const ORDER: Snap[] = ['closed', 'half', 'full'];

/** A flick faster than this (px per ms) moves one stop in its direction, however short. */
const FLICK = 0.45;
/** A drag shorter than this (px) counts as a tap, not a drag. */
const SLOP = 6;

/**
 * A bottom sheet with three stops (closed: just its head, half, full), dragged by its head.
 * It changes height rather than sliding, so what is visible can always scroll to the end.
 * Only applies below `md`; the CSS for each stop lives with the sheet (see RouteDuel).
 */
export function useSheet(initial: Snap) {
  const [snap, setSnap] = useState<Snap>(initial);
  const sheet = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; h: number; t: number; lastY: number; lastT: number; moved: boolean } | null>(null);

  // The closed sheet is exactly as tall as its head; the head's height depends on the text.
  useEffect(() => {
    const el = head.current;
    const s = sheet.current;
    if (!el || !s) return;
    const ro = new ResizeObserver(() => s.style.setProperty('--sheet-head', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Heights of the three stops, in px, for the current container. */
  const stops = useCallback((): number[] => {
    const s = sheet.current!;
    const box = (s.offsetParent as HTMLElement | null)?.clientHeight ?? window.innerHeight;
    const closed = head.current?.offsetHeight ?? 72;
    const full = box - 12;
    return [closed, Math.max(closed, Math.round(box / 2)), full];
  }, []);

  const onPointerDown = useCallback((e: PointerEvent) => {
    if (window.innerWidth >= 768 || (e.target as HTMLElement).closest('button, a, select, input')) return;
    const s = sheet.current;
    if (!s) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const h = s.getBoundingClientRect().height;
    drag.current = { y: e.clientY, h, t: e.timeStamp, lastY: e.clientY, lastT: e.timeStamp, moved: false };
  }, []);

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      const s = sheet.current;
      if (!d || !s) return;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dy) < SLOP) return;
      d.moved = true;
      const [min, , max] = stops();
      s.dataset.dragging = '';
      s.style.height = `${Math.min(max, Math.max(min, d.h - dy))}px`;
      d.lastY = e.clientY;
      d.lastT = e.timeStamp;
    },
    [stops],
  );

  const onPointerUp = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      const s = sheet.current;
      drag.current = null;
      if (!d || !s || !d.moved) return;
      const h = s.getBoundingClientRect().height;
      const dt = Math.max(1, e.timeStamp - d.lastT);
      // Upward is positive: the sheet grows.
      const v = (d.lastY - e.clientY) / dt || (d.y - e.clientY) / Math.max(1, e.timeStamp - d.t);
      const hs = stops();
      let i = hs.reduce((best, x, j) => (Math.abs(x - h) < Math.abs(hs[best] - h) ? j : best), 0);
      if (Math.abs(v) > FLICK) {
        // A flick goes to the next stop past where the sheet is now, in the flick's direction.
        const next = v > 0 ? hs.findIndex((x) => x > h + 1) : hs.findLastIndex((x) => x < h - 1);
        if (next !== -1) i = next;
      }
      delete s.dataset.dragging;
      s.style.height = '';
      setSnap(ORDER[i]);
    },
    [stops],
  );

  return {
    snap,
    setSnap,
    sheetRef: sheet,
    headRef: head,
    /** Spread on the sheet's head: the part you drag. */
    dragProps: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
  };
}
