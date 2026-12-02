import Link from 'next/link';
import { cn } from '@/lib/cn';
import { RECORDS, type YourRecord } from '@/lib/records';

/**
 * The rider's own placing in every record (all time, all of Switzerland), the best one big.
 * Each links to the board sorted by that record.
 */
export function YourRecords({ records, isPublic }: { records: YourRecord[]; isPublic: boolean }) {
  const [best, ...rest] = records;
  if (!best) return null;
  const def = RECORDS[best.key];
  const sub = def.sub?.(best.row);
  const href = (k: string) => `/?city=all&w=all&sort=${k}#leaderboard`;
  return (
    <section aria-labelledby="your-records" className="rounded-card bg-accent-soft p-5 ring-1 ring-accent">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id="your-records" className="text-sm font-bold tracking-wide text-muted uppercase">
            Your record
          </h2>
          <p className="mt-1 text-2xl leading-tight font-bold sm:text-3xl">
            <Link href={href(best.key)} className="hover:underline">
              <span className="text-accent">#{best.rank}</span> {def.title.toLowerCase()}
            </Link>
          </p>
          <p className="mt-1 text-muted">
            {def.show(best.row)}
            {sub ? ` · ${sub}` : ''} · out of {best.of} riders in Switzerland, all time
          </p>
        </div>
        {!isPublic ? (
          <p className="text-sm">
            You are hidden from the boards.{' '}
            <Link href="/me#settings" className="font-bold underline">
              Go public
            </Link>
          </p>
        ) : null}
      </div>
      {rest.length ? (
        <ul className="-mx-5 mt-4 flex snap-x gap-2 overflow-x-auto px-5 pb-1 sm:flex-wrap sm:overflow-visible">
          {rest.map((r) => (
            <li key={r.key} className="shrink-0 snap-start">
              <Link
                href={href(r.key)}
                className="flex items-baseline gap-2 rounded-full bg-surface px-3 py-1.5 text-sm ring-1 ring-line hover:ring-accent"
              >
                <span className={cn('font-bold', r.rank <= 3 ? 'text-accent' : 'text-muted')}>#{r.rank}</span>
                <span>{RECORDS[r.key].column}</span>
                <span className="font-bold">{RECORDS[r.key].show(r.row)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
