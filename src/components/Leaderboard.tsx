import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { RECORDS, type Ranked, type RecordKey } from '@/lib/records';
import { RankBadge } from './Board';
import { CityPicker } from './CityPicker';

/** Shown next to the record the board is sorted by, on wider screens. */
const ALSO: RecordKey[] = ['time', 'rides', 'distance'];

/**
 * One rider board for every record. A phone shows the record it is sorted by and a picker;
 * a wider screen also shows time, rides and distance, and their headings sort too.
 */
export function Leaderboard({
  rows,
  sort,
  records,
  sortHref,
  empty,
}: {
  rows: Ranked[];
  sort: RecordKey;
  /** The records this window can sort by. */
  records: RecordKey[];
  sortHref: (k: RecordKey) => string;
  empty: ReactNode;
}) {
  const columns = [sort, ...ALSO.filter((k) => k !== sort && records.includes(k))];
  // The edge padding goes on the last visible column: the sorted one on a phone, where the rest are hidden.
  const edge = (i: number) =>
    cn(i === 0 && 'pr-5', i === 0 && columns.length > 1 && 'md:pr-0', i === columns.length - 1 && 'md:pr-5');
  return (
    <section id="leaderboard" className="scroll-mt-6 overflow-hidden rounded-card bg-surface ring-1 ring-line">
      <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-4 pb-2">
        <h2 id="leaderboard-title" className="text-lg font-bold">
          {RECORDS[sort].title}
        </h2>
        <CityPicker
          param="sort"
          label="Sort by"
          value={sort}
          options={records.map((k) => ({ value: k, label: RECORDS[k].title }))}
          className="w-full sm:w-56"
        />
      </div>
      <table className="w-full border-separate border-spacing-0 text-left" aria-labelledby="leaderboard-title">
        <thead className="text-xs tracking-wide text-muted uppercase">
          <tr>
            <th scope="col" className="w-14 px-5 py-2 font-bold">
              #
            </th>
            <th scope="col" className="w-full py-2 font-bold">
              Rider
            </th>
            {columns.map((k, i) => (
              <th
                key={k}
                scope="col"
                aria-sort={i === 0 ? 'descending' : undefined}
                className={cn(
                  'py-2 pl-3 text-right font-bold whitespace-nowrap',
                  edge(i),
                  i > 0 && 'hidden md:table-cell',
                  i === 0 && 'text-accent',
                )}
              >
                {i === 0 ? (
                  RECORDS[k].column
                ) : (
                  <Link href={sortHref(k)} scroll={false} className="hover:text-accent">
                    {RECORDS[k].column}
                  </Link>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={2 + columns.length} className="px-5 py-8 text-center text-muted">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.riderId} className={cn(r.isYou && 'bg-accent-soft')}>
                <td className="border-t border-line px-5 py-2.5">
                  <RankBadge rank={r.rank} />
                </td>
                <th scope="row" className="max-w-0 truncate border-t border-line py-2.5 font-semibold">
                  <Link href={`/u/${encodeURIComponent(r.nickname)}`} className="hover:text-accent">
                    {r.nickname}
                  </Link>
                  {r.isYou ? (
                    <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs text-accent-ink">you</span>
                  ) : null}
                </th>
                {columns.map((k, i) => {
                  const sub = i === 0 ? RECORDS[k].sub?.(r) : undefined;
                  return (
                    <td
                      key={k}
                      className={cn(
                        'border-t border-line py-2.5 pl-3 text-right whitespace-nowrap',
                        edge(i),
                        i > 0 && 'hidden text-muted md:table-cell',
                      )}
                    >
                      <span className={cn(i === 0 && 'font-bold')}>{RECORDS[k].show(r)}</span>
                      {sub ? <span className="block text-xs text-muted">{sub}</span> : null}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}
