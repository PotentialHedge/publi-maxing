'use client';

import * as ToggleGroup from '@radix-ui/react-toggle-group';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { cn } from '@/lib/cn';

/**
 * A segmented control bound to one URL search param, so the server renders the
 * selection and a link to it is shareable. With `onChange`, the caller owns the state instead.
 */
export function Segmented({
  param,
  value,
  options,
  label,
  onChange,
}: {
  param?: string;
  value: string;
  options: { value: string; label: string; title?: string }[];
  label: string;
  onChange?: (v: string) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      aria-label={label}
      onValueChange={(v) => {
        if (!v) return;
        if (onChange || !param) return onChange?.(v);
        const next = new URLSearchParams(params);
        next.set(param, v);
        start(() => router.replace(`${pathname}?${next}`, { scroll: false }));
      }}
      className={cn('inline-flex rounded-full bg-surface-2 p-1 ring-1 ring-line', pending && 'opacity-70')}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          title={o.title}
          aria-label={o.title}
          className="min-h-9 rounded-full px-3.5 text-sm font-bold text-muted transition data-[state=on]:bg-accent data-[state=on]:text-accent-ink sm:px-4"
        >
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
