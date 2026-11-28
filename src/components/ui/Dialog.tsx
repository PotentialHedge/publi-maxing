'use client';

import * as D from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title,
  description,
  children,
  wide,
}: {
  wide?: boolean;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-chrome" />
      <D.Content
        className={`fixed top-1/2 left-1/2 z-50 ${wide ? 'w-[min(92vw,44rem)]' : 'w-[min(92vw,28rem)]'} -translate-x-1/2 -translate-y-1/2 rounded-card bg-surface p-6 ring-1 ring-line`}
      >
        <D.Title className="text-xl font-bold">{title}</D.Title>
        {description ? <D.Description className="mt-2 text-muted">{description}</D.Description> : null}
        <div className="mt-5">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
