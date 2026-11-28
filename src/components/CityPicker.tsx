'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { cn } from '@/lib/cn';
import { Combobox, type ComboOption } from './ui/Combobox';

/** The city combobox, bound to the `city` search param (like Segmented is to `w`). */
export function CityPicker({
  value,
  options,
  className,
}: {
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
      label="City"
      value={value}
      options={options}
      className={cn('w-full sm:w-64', pending && 'opacity-70', className)}
      onChange={(v) => {
        const next = new URLSearchParams(params);
        next.set('city', v);
        start(() => router.replace(`${pathname}?${next}`, { scroll: false }));
      }}
    />
  );
}
