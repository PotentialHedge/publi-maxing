'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function NavLink({ href, children, cta }: { href: string; children: ReactNode; cta?: boolean }) {
  const path = usePathname();
  const active = href === '/' ? path === '/' : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-full px-3 py-1.5 transition',
        cta
          ? 'bg-accent text-accent-ink hover:brightness-110'
          : active
            ? 'bg-white/12 text-white'
            : 'text-white/70 hover:text-white',
      )}
    >
      {children}
    </Link>
  );
}
