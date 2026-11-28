import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex-1 px-4 py-16 text-center">
      <p className="text-6xl font-bold text-accent">404</p>
      <h1 className="mt-3 text-2xl font-bold">Nobody parked here</h1>
      <p className="mt-2 text-muted">
        That page or rider doesn&rsquo;t exist, or went private.{' '}
        <Link href="/" className="font-bold underline">
          Back to the board
        </Link>
      </p>
    </main>
  );
}
