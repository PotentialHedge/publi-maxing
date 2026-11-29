import Link from 'next/link';
import { CHROME } from '@/lib/i18n';
import { currentLocale } from '@/server/locale';
import { LanguageSwitch } from './LanguageSwitch';

export async function SiteFooter() {
  const locale = await currentLocale();
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-4 px-4 py-8 text-sm text-muted">
        <p>
          publimaxxing is an independent project by{' '}
          <a href="https://potentialhedge.com" className="underline underline-offset-2">
            Potential Hedge
          </a>
          . Station data:{' '}
          <a href="https://sharedmobility.ch" className="underline underline-offset-2">
            sharedmobility.ch
          </a>
          .
        </p>
        <p className="basis-full">
          Not affiliated with, endorsed by or connected to PubliBike AG or Velospot. PubliBike is a trademark of
          PubliBike AG; it is used here only to say which service this site works with.
        </p>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-4">
          <Link href="/wrapped">{CHROME[locale].wrapped}</Link>
          <Link href="/about">About</Link>
          <Link href="/privacy">Privacy</Link>
          <a href="https://github.com/PotentialHedge/publi-maxing">GitHub</a>
        </nav>
        <LanguageSwitch value={locale} label={CHROME[locale].language} />
      </div>
    </footer>
  );
}
