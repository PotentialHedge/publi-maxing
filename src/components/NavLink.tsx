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
        'rounded-full px-2.5 py-1.5 whitespace-nowrap transition sm:px-3',
        cta
          ? 'bg-accent text-accent-ink hover:bg-accent-hover'
          : active
            ? 'bg-chrome-2 text-white'
            : 'text-chrome-ink hover:text-white',
      )}
    >
      {children}
    </Link>
  );
}
