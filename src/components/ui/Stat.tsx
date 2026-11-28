import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Stat({
  label,
  value,
  sub,
  accent,
  unit,
}: {
  label: string;
  value: ReactNode;
  /** A small prefix such as "CHF", so a long amount still fits a half-width phone card. */
  unit?: string;
  sub?: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-card bg-surface p-3 ring-1 ring-line sm:p-4">
      <p className="text-sm text-muted">{label}</p>
      <p
        className={cn(
          // Two stats per row on a phone: smaller there. Words never break inside, but a
          // value too long for the card can still wrap between words.
          'mt-1 text-2xl leading-none font-bold [overflow-wrap:anywhere] sm:text-3xl',
          accent && 'text-accent',
        )}
      >
        {unit ? <span className="mr-1 align-[0.15em] text-sm font-bold text-muted">{unit}</span> : null}
        <span className={unit ? 'whitespace-nowrap' : undefined}>{value}</span>
      </p>
      {sub ? <p className="mt-1.5 text-sm text-muted">{sub}</p> : null}
    </div>
  );
}
