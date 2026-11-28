import { SiteFooter } from '@/components/SiteFooter';

/** Regular pages: a centred column and the footer. Full-screen pages (/map) sit outside this group. */
export default function ContentLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6">{children}</main>
      <SiteFooter />
    </>
  );
}
