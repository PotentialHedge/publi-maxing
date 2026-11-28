'use client';

import { type ComponentProps, useState } from 'react';
import { Board } from './Board';
import { Button } from './ui/Button';

/** A Board that shows its first `initial` rows, and the rest behind "Show more". */
export function CollapsibleBoard({
  initial = 3,
  entries,
  ...props
}: ComponentProps<typeof Board> & { initial?: number }) {
  const [open, setOpen] = useState(false);
  const hidden = entries.length - initial;
  return (
    <div>
      <Board {...props} entries={open ? entries : entries.slice(0, initial)} />
      {hidden > 0 ? (
        <div className="mt-2 flex justify-center">
          <Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Show less' : `Show ${hidden} more`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
