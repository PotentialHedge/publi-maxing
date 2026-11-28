import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-card bg-surface p-5 shadow-sm ring-1 ring-line', className)} {...props} />;
}

/** The small muted label above a group, like the app's "Help" heading. */
export function Eyebrow({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mb-2 text-sm font-bold tracking-wide text-muted uppercase', className)} {...props} />;
}
