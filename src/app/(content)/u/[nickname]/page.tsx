import { sql } from 'drizzle-orm';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db, schema } from '@/db';
import { RiderProfile } from '@/components/RiderProfile';
import { ShareStats } from '@/components/ShareStats';
import { riderStats } from '@/server/stats';

export const dynamic = 'force-dynamic';

async function publicRider(nickname: string) {
  const [r] = await db()
    .select()
    .from(schema.riders)
    .where(sql`lower(${schema.riders.nickname}) = lower(${nickname}) and ${schema.riders.isPublic}`);
  return r ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ nickname: string }> }): Promise<Metadata> {
  const { nickname } = await params;
  const name = decodeURIComponent(nickname);
  return {
    title: name,
    description: `${name}'s PubliBike stats in Zürich: time in the saddle, rides, streaks and tickets saved.`,
    openGraph: { type: 'profile', url: `/u/${encodeURIComponent(name)}` },
  };
}

export default async function RiderPage({ params }: { params: Promise<{ nickname: string }> }) {
  const { nickname } = await params;
  const rider = await publicRider(decodeURIComponent(nickname));
  if (!rider) notFound();
  const s = await riderStats(rider.id);
  // Public profile: aggregates only. A rider's routes say where they live and work.
  const shown = { ...s, topRoutes: [] };
  return (
    <RiderProfile
      s={shown}
      header={
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-muted">Rider</p>
            <h1 className="text-4xl font-bold">{rider.nickname}</h1>
          </div>
          <ShareStats nickname={rider.nickname} own={false} />
        </div>
      }
    />
  );
}
