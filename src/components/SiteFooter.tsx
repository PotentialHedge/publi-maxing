import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-4 px-4 py-8 text-sm text-muted">
        <p>
          publimaxing is an independent project by{' '}
          <a href="https://potentialhedge.com" className="underline underline-offset-2">
            Potential Hedge
          </a>
          . Station data:{' '}
          <a href="https://sharedmobility.ch" className="underline underline-offset-2">
            sharedmobility.ch
          </a>
          .
        </p>
        <nav aria-label="Footer" className="flex gap-4">
          <Link href="/about">About</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}
