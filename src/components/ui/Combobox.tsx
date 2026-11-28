'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

export type ComboOption = { value: string; label: string };

/** Lowercase and without accents, so "zur" finds "Zürich" and "neuch" finds "Neuchâtel". */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * A select you can type into (the WAI-ARIA combobox pattern: an input with a listbox).
 * Typing filters the options; arrows move, Enter picks, Escape gives up and restores the
 * current choice. Leaving the field without picking keeps the current value.
 */
export function Combobox({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const current = options.find((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const shown = useMemo(() => {
    if (!query) return options;
    const q = fold(query.trim());
    return options.filter((o) => fold(o.label).includes(q));
  }, [options, query]);

  const close = () => {
    setOpen(false);
    setQuery(null);
  };
  const choose = (o: ComboOption | undefined) => {
    if (o && o.value !== value) onChange(o.value);
    close();
  };
  const move = (to: number) => {
    const n = Math.max(0, Math.min(shown.length - 1, to));
    setActive(n);
    list.current?.children[n]?.scrollIntoView({ block: 'nearest' });
  };
  const openList = () => {
    setOpen(true);
    setActive(
      Math.max(
        0,
        shown.findIndex((o) => o.value === value),
      ),
    );
  };

  return (
    <div className={cn('relative', className)}>
      <label htmlFor={id} className="text-sm font-bold text-muted">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[active] ? `${id}-${shown[active].value}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={query ?? current?.label ?? ''}
        onFocus={(e) => e.currentTarget.select()}
        onClick={() => !open && openList()}
        onBlur={close}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!open) openList();
            else move(active + 1);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (open) move(active - 1);
          } else if (e.key === 'Home' && open) {
            e.preventDefault();
            move(0);
          } else if (e.key === 'End' && open) {
            e.preventDefault();
            move(shown.length - 1);
          } else if (e.key === 'Enter' && open) {
            e.preventDefault();
            choose(shown[active]);
          } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            close();
          }
        }}
        className="mt-1 w-full rounded-2xl bg-surface-2 py-2.5 pr-9 pl-3 ring-1 ring-line focus:ring-2 focus:ring-accent focus:outline-none"
      />
      <span aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3 text-muted">
        ▾
      </span>
      <ul
        ref={list}
        id={listId}
        role="listbox"
        aria-label={label}
        hidden={!open}
        className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-2xl bg-surface p-1 shadow-[0_8px_32px_rgb(0_0_0/0.3)] ring-1 ring-line"
      >
        {shown.length === 0 ? (
          <li className="px-3 py-2 text-muted">No match</li>
        ) : (
          shown.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${o.value}`}
              role="option"
              aria-selected={o.value === value}
              // mousedown, not click: the input's blur would close the list first.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
              onMouseMove={() => i !== active && setActive(i)}
              className={cn(
                'cursor-pointer rounded-xl px-3 py-2',
                i === active && 'bg-surface-2',
                o.value === value && 'font-bold text-accent',
              )}
            >
              {o.label}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
