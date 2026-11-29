import type { Metadata, Viewport } from 'next';
import { Hind } from 'next/font/google';
import { Analytics } from '@/components/Analytics';
import { AutoSync } from '@/components/AutoSync';
import { ImportRunner } from '@/components/ImportRunner';
import { Disclaimer } from '@/components/Disclaimer';
import { SiteHeader } from '@/components/SiteHeader';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { HTML_LANG } from '@/lib/i18n';
import { currentLocale } from '@/server/locale';
import './globals.css';

// Frutiger is PubliBike's (licensed) face; Hind is a free humanist sans in the same mould.
const hind = Hind({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-hind', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? 'http://localhost:3000'),
  title: { default: 'publimaxxing: PubliBike leaderboards', template: '%s · publimaxxing' },
  description:
    'Who rides PubliBike the most? Leaderboards for Zürich, Bern, Basel and every other PubliBike town, route records and personal stats. Unofficial, not affiliated with PubliBike.',
  openGraph: { siteName: 'publimaxxing', locale: 'en_CH', type: 'website' },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { title: 'publimaxxing', statusBarStyle: 'black' },
};

export const viewport: Viewport = {
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0a0308' },
    { media: '(prefers-color-scheme: light)', color: '#2b0f23' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await currentLocale();
  return (
    <html lang={HTML_LANG[locale]} className={hind.variable}>
      {/* Where the browser finds the TLSNotary verifier; unset, the same origin's /tlsn-verifier. */}
      {process.env.TLSN_VERIFIER_URL ? <meta name="tlsn-verifier" content={process.env.TLSN_VERIFIER_URL} /> : null}
      <body className="flex min-h-dvh flex-col bg-bg text-ink antialiased">
        <TooltipProvider>
          <Disclaimer />
          <SiteHeader />
          {children}
        </TooltipProvider>
        <Analytics />
        <AutoSync />
        <ImportRunner />
      </body>
    </html>
  );
}
