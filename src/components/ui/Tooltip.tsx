'use client';

import * as T from '@radix-ui/react-tooltip';
import { useRef, useState, type ReactNode } from 'react';

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <T.Provider delayDuration={150}>{children}</T.Provider>;
}

/**
 * Radix tooltips open on hover and focus only, never on touch. On a touch screen a tap
 * toggles this one instead, and a tap anywhere else closes it.
 */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  // Open when the tap began: Radix counts the trigger as outside the tooltip and closes it
  // on pointer down, before the click that should toggle it.
  const wasOpen = useRef(false);
  return (
    <T.Root open={open} onOpenChange={setOpen}>
      <T.Trigger
        asChild
        onPointerDown={(e) => {
          touch.current = e.pointerType !== 'mouse';
          wasOpen.current = open;
          // Radix closes an open tooltip on pointer down; the click below decides instead.
          if (touch.current) e.preventDefault();
        }}
        onClick={(e) => {
          if (!touch.current) return;
          e.preventDefault(); // keeps Radix from closing it again
          setOpen(!wasOpen.current);
        }}
      >
        {children}
      </T.Trigger>
      <T.Portal>
        <T.Content
          sideOffset={6}
          collisionPadding={8}
          className="z-50 max-w-[calc(100vw-1rem)] rounded-lg bg-chrome px-2.5 py-1.5 text-sm text-white ring-1 ring-chrome-2"
        >
          {content}
          <T.Arrow className="fill-chrome" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
