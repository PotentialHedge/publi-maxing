'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { cn } from '@/lib/cn';
import { Combobox, type ComboOption } from './ui/Combobox';

/** A combobox bound to one search param: `city` by default (like Segmented is to `w`). */
export function CityPicker({
  value,
  options,
  className,
  param = 'city',
  label = 'City',
}: {
  param?: string;
  label?: string;
  value: string;
  options: ComboOption[];
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <Combobox
      label={label}
      value={value}
      options={options}
      className={cn(className ?? 'w-full sm:w-64', pending && 'opacity-70')}
      onChange={(v) => {
        const next = new URLSearchParams(params);
        next.set(param, v);
        start(() => router.replace(`${pathname}?${next}`, { scroll: false }));
      }}
    />
  );
}
