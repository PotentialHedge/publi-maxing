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
    <div className="rounded-card bg-surface p-4 ring-1 ring-line">
      <p className="text-sm text-muted">{label}</p>
      <p className={cn('mt-1 text-3xl leading-none font-bold', accent && 'text-accent')}>{value}</p>
      {sub ? <p className="mt-1.5 text-sm text-muted">{sub}</p> : null}
    </div>
  );
}
