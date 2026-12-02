import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BoardEntry = {
  key: string;
  rank: number;
  name: string;
  href?: string;
  value: ReactNode;
  sub?: ReactNode;
  isYou?: boolean;
};

const MEDAL = ['', 'bg-gold text-black', 'bg-[#c9c3cc] text-black', 'bg-[#c98a5a] text-black'];

/** The rank in a circle: gold, silver and bronze for the podium. */
export function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={cn('inline-grid size-7 place-items-center rounded-full text-sm font-bold', MEDAL[rank] ?? 'text-muted')}
    >
      {rank}
    </span>
  );
}

/** A ranked list as a real table: rank, rider, value. Fits a phone without stacking. */
export function Board({
  id,
  title,
  valueLabel,
  entries,
  empty,
  nameLabel = 'Rider',
}: {
  id: string;
  title: string;
  valueLabel: string;
  nameLabel?: string;
  entries: BoardEntry[];
  empty: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-card bg-surface ring-1 ring-line">
      <table className="w-full border-separate border-spacing-0 text-left" aria-labelledby={`${id}-caption`}>
        <caption id={`${id}-caption`} className="px-5 pt-4 pb-2 text-left text-lg font-bold">
          {title}
        </caption>
        <thead className="text-xs tracking-wide text-muted uppercase">
          <tr>
            <th scope="col" className="w-14 px-5 py-2 font-bold">
              #
            </th>
            <th scope="col" className="w-full py-2 font-bold">
              {nameLabel}
            </th>
            <th scope="col" className="px-5 py-2 text-right font-bold whitespace-nowrap">
              {valueLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.length === 0 ? (
            <tr>
              <td colSpan={3} className="px-5 py-8 text-center text-muted">
                {empty}
              </td>
            </tr>
          ) : (
            entries.map((e) => (
              <tr key={e.key} className={cn(e.isYou && 'bg-accent-soft')}>
                <td className="border-t border-line px-5 py-2.5">
                  <RankBadge rank={e.rank} />
                </td>
                <th scope="row" className="max-w-0 truncate border-t border-line py-2.5 font-semibold">
                  {e.href ? (
                    <Link href={e.href} className="hover:text-accent">
                      {e.name}
                    </Link>
                  ) : (
                    e.name
                  )}
                  {e.isYou ? (
                    <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs text-accent-ink">you</span>
                  ) : null}
                </th>
                <td className="border-t border-line px-5 py-2.5 text-right whitespace-nowrap">
                  <span className="font-bold">{e.value}</span>
                  {e.sub ? <span className="block text-xs text-muted">{e.sub}</span> : null}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
