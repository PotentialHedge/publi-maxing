'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

/**
 * A floating "Add your rides" pill that keeps inviting visitors who are not logged in.
 * Callers only render it without a session; it hides itself on the login flow.
 *
 * `onMap`: the map page places it inside its own (relative) box so it stays clear of the
 * map's controls: top-left on phones (the bottom sheet owns the bottom edge), and
 * bottom-right above the attribution button from md up. Elsewhere it is fixed bottom-right.
 */
export function AddRidesButton({ onMap }: { onMap?: boolean }) {
  const path = usePathname();
  if (path.startsWith('/login')) return null;
  return (
    <Button
      asChild
      className={cn(
        'z-20 shadow-[0_4px_24px_rgb(0_0_0/0.35)]',
        onMap
          ? 'absolute top-3 left-3 md:top-auto md:right-3 md:bottom-12 md:left-auto'
          : 'fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))]',
      )}
    >
      <Link href="/login">
        <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
          <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
        Add your rides
      </Link>
    </Button>
  );
}
