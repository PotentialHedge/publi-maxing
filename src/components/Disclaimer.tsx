import Link from 'next/link';

/** Always first on the page: we are not PubliBike, and say so everywhere. */
export function Disclaimer() {
  return (
    <div role="note" className="bg-gold px-4 py-1.5 text-center text-[13px] leading-snug font-bold text-black">
      Unofficial fan project. Not affiliated with, endorsed by or connected to PubliBike AG or Velospot.{' '}
      <Link href="/about" className="underline underline-offset-2">
        More
      </Link>
    </div>
  );
}
