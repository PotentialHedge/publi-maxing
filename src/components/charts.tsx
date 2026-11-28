'use client';

import { useState } from 'react';
import { hms, int } from '@/lib/format';
import { Tooltip } from './ui/Tooltip';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Weekday × hour heatmap, one sequential hue (the accent, by opacity step).
 * Cells carry their count in a tooltip and an aria-label; the visually hidden
 * caption explains the encoding.
 */
export function Heatmap({ cells }: { cells: { dow: number; hour: number; rides: number }[] }) {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const c of cells) grid[c.dow][c.hour] = c.rides;
  const max = Math.max(1, ...cells.map((c) => c.rides));
  const step = (n: number) => (n === 0 ? 0 : Math.ceil((n / max) * 5)); // 0..5
  const alpha = ['0', '.18', '.35', '.55', '.75', '1'];
  return (
    <figure>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Rides by weekday and hour">
        <div className="grid min-w-[26rem] grid-cols-[2.5rem_repeat(24,1fr)] gap-[2px]">
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center text-[10px] text-muted">
              {h % 3 === 0 ? h : ''}
            </span>
          ))}
          {grid.map((row, d) => (
            <div key={d} className="contents">
              <span className="pr-1 text-xs leading-5 text-muted">{DAYS[d]}</span>
              {row.map((n, h) => (
                <Tooltip key={h} content={`${DAYS[d]} ${h}:00–${h + 1}:00 · ${n} ride${n === 1 ? '' : 's'}`}>
                  <span
                    role="img"
                    aria-label={`${DAYS[d]} ${h}:00, ${n} rides`}
                    className="h-5 rounded-[4px] ring-1 ring-line"
                    style={{ background: n ? `rgb(from var(--accent) r g b / ${alpha[step(n)]})` : 'var(--surface-2)' }}
                  />
                </Tooltip>
              ))}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-2 text-sm text-muted">
        Darker = more rides (Zürich time). Busiest cell: {int(max)} rides.
      </figcaption>
    </figure>
  );
}

/**
 * Monthly time in the saddle. One series, so no legend. Tooltips under a finger are
 * fiddly, so the numbers for one month sit in a line above the bars: the latest month
 * at first, then whichever bar is tapped, hovered or focused.
 */
export function MonthBars({ months }: { months: { month: string; rides: number; totalS: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...months.map((m) => m.totalS));
  const fmt = new Intl.DateTimeFormat('en', { month: 'short' });
  const label = (m: { month: string }) => {
    const [y, mo] = m.month.split('-').map(Number);
    return { short: fmt.format(new Date(y, mo - 1)), long: `${fmt.format(new Date(y, mo - 1))} ${y}` };
  };
  const shown = months[active ?? months.length - 1];
  return (
    <figure>
      <p className="mb-3 text-sm" aria-live="polite">
        {shown ? (
          <>
            <span className="font-bold">{label(shown).long}:</span> {hms(shown.totalS)}, {int(shown.rides)} ride
            {shown.rides === 1 ? '' : 's'}
          </>
        ) : null}
      </p>
      <div
        className="flex h-40 items-end gap-[2px]"
        onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
      >
        {months.map((m, i) => {
          const l = label(m);
          const on = i === (active ?? months.length - 1);
          return (
            <button
              key={m.month}
              type="button"
              aria-label={`${l.long}: ${hms(m.totalS)}, ${m.rides} rides`}
              aria-pressed={on}
              onClick={() => setActive(i)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
              onFocus={() => setActive(i)}
              className="group flex h-full min-w-0 flex-1 touch-manipulation flex-col justify-end rounded-t-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span
                className={`block w-full rounded-t-[4px] transition ${on ? 'bg-accent-hover' : 'bg-accent group-hover:bg-accent-hover'}`}
                style={{ height: `${Math.max(2, (m.totalS / max) * 100)}%` }}
              />
              <span
                className={`mt-1 block truncate text-center text-[10px] ${on ? 'font-bold text-ink' : 'text-muted'}`}
              >
                {l.short[0]}
              </span>
            </button>
          );
        })}
      </div>
      <figcaption className="mt-2 text-sm text-muted">
        Time riding per month. Tap or hover a bar for its numbers.
      </figcaption>
    </figure>
  );
}
