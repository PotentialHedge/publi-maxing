import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Stat({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-card bg-surface p-3 ring-1 ring-line sm:p-4">
      <p className="text-sm text-muted">{label}</p>
      <p
        className={cn(
          // Two stats per row on a phone: smaller there, and long values like CHF amounts wrap.
          'mt-1 text-2xl leading-none font-bold [overflow-wrap:anywhere] sm:text-3xl',
          accent && 'text-accent',
        )}
      >
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-sm text-muted">{sub}</p> : null}
    </div>
  );
}
