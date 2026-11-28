'use client';

import { forwardRef, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * A one-time code as separate boxes. Underneath it is one ordinary input stretched
 * invisibly over the boxes, so typing, deleting, pasting, SMS autofill
 * (`autocomplete="one-time-code"`) and screen readers all work as with a text field.
 */
export const OtpInput = forwardRef<
  HTMLInputElement,
  {
    id?: string;
    length?: number;
    value: string;
    onChange: (value: string) => void;
    /** Called once all boxes are filled. */
    onComplete?: (value: string) => void;
    autoFocus?: boolean;
    'aria-describedby'?: string;
  }
>(function OtpInput({ id, length = 6, value, onChange, onComplete, autoFocus, ...aria }, ref) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, length - 1);
  return (
    <div className="relative">
      <div className="flex justify-between gap-2" aria-hidden="true">
        {Array.from({ length }, (_, i) => (
          <div
            key={i}
            className={cn(
              'grid aspect-[4/5] w-full max-w-14 place-items-center rounded-2xl bg-surface text-2xl font-bold ring-1 ring-line transition',
              focused && i === active && 'ring-2 ring-accent',
            )}
          >
            {value[i] ?? (focused && i === active ? <span className="h-7 w-0.5 animate-pulse bg-accent" /> : null)}
          </div>
        ))}
      </div>
      <input
        ref={ref}
        id={id}
        type="text"
        name="otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={`\\d{${length}}`}
        maxLength={length}
        required
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, length);
          onChange(v);
          if (v.length === length && v !== value) onComplete?.(v);
        }}
        onFocus={(e) => {
          setFocused(true);
          // Keep the caret at the end: the boxes fill left to right.
          const end = e.currentTarget.value.length;
          e.currentTarget.setSelectionRange(end, end);
        }}
        onBlur={() => setFocused(false)}
        {...aria}
        // Over the boxes, invisible, still clickable and selectable. 16px avoids iOS zoom.
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
});
