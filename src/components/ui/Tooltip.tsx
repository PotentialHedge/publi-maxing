'use client';

import * as T from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <T.Provider delayDuration={150}>{children}</T.Provider>;
}

export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          sideOffset={6}
          className="z-50 rounded-lg bg-chrome px-2.5 py-1.5 text-sm text-white shadow-lg ring-1 ring-white/10"
        >
          {content}
          <T.Arrow className="fill-chrome" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
