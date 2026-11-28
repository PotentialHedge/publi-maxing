import type { Metadata, Viewport } from 'next';
import { Hind } from 'next/font/google';
import { Disclaimer } from '@/components/Disclaimer';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { TooltipProvider } from '@/components/ui/Tooltip';
import './globals.css';

// Frutiger is PubliBike's (licensed) face; Hind is a free humanist sans in the same mould.
const hind = Hind({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-hind', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? 'http://localhost:3000'),
  title: { default: 'publimaxing: PubliBike leaderboards', template: '%s · publimaxing' },
  description:
    'Who rides PubliBike the most in Zürich? Leaderboards, route records and personal stats. Unofficial, not affiliated with PubliBike.',
};

export const viewport: Viewport = {
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0a0308' },
    { media: '(prefers-color-scheme: light)', color: '#2b0f23' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={hind.variable}>
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <TooltipProvider>
          <Disclaimer />
          <SiteHeader />
          <main className="mx-auto max-w-5xl px-4 pt-6">{children}</main>
          <SiteFooter />
        </TooltipProvider>
      </body>
    </html>
  );
}
