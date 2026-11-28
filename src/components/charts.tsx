'use client';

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

/** Monthly time in the saddle: one series, so no legend; the value is in each bar's tooltip. */
export function MonthBars({ months }: { months: { month: string; rides: number; totalS: number }[] }) {
  const max = Math.max(1, ...months.map((m) => m.totalS));
  const fmt = new Intl.DateTimeFormat('en', { month: 'short' });
  return (
    <figure>
      <div className="flex h-40 items-end gap-[2px]" role="list" aria-label="Time riding per month">
        {months.map((m) => {
          const [y, mo] = m.month.split('-').map(Number);
          const label = `${fmt.format(new Date(y, mo - 1))} ${y}`;
          return (
            <Tooltip key={m.month} content={`${label}: ${hms(m.totalS)}, ${m.rides} rides`}>
              <div
                role="listitem"
                aria-label={`${label}: ${hms(m.totalS)}`}
                className="group flex h-full min-w-0 flex-1 flex-col justify-end"
              >
                <div
                  className="rounded-t-[4px] bg-accent transition group-hover:bg-accent-hover"
                  style={{ height: `${Math.max(2, (m.totalS / max) * 100)}%` }}
                />
                <span className="mt-1 truncate text-center text-[10px] text-muted">
                  {fmt.format(new Date(y, mo - 1))[0]}
                </span>
              </div>
            </Tooltip>
          );
        })}
      </div>
      <figcaption className="mt-2 text-sm text-muted">
        Time riding per month. Hover or tap a bar for the numbers.
      </figcaption>
    </figure>
  );
}
