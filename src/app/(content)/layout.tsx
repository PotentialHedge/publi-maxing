import { AddRidesButton } from '@/components/AddRidesButton';
import { SiteFooter } from '@/components/SiteFooter';
import { currentRider } from '@/server/session';

/** Regular pages: a centred column and the footer. Full-screen pages (/map) sit outside this group. */
export default async function ContentLayout({ children }: { children: React.ReactNode }) {
  const rider = await currentRider();
  return (
    <>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6">{children}</main>
      <SiteFooter />
      {rider ? null : (
        <>
          {/* Room below the footer, so the floating button never hides its links. */}
          <div aria-hidden="true" className="h-20" />
          <AddRidesButton />
        </>
      )}
    </>
  );
}
