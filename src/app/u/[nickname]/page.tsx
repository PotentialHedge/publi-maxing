import { sql } from 'drizzle-orm';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db, schema } from '@/db';
import { RiderProfile } from '@/components/RiderProfile';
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
  return { title: decodeURIComponent(nickname) };
}

export default async function RiderPage({ params }: { params: Promise<{ nickname: string }> }) {
  const { nickname } = await params;
  const rider = await publicRider(decodeURIComponent(nickname));
  if (!rider) notFound();
  const s = await riderStats(rider.id);
  // Public profile: aggregates only. Route records only if the rider shows on routes.
  const shown = rider.showOnRoutes ? s : { ...s, topRoutes: [] };
  return (
    <RiderProfile
      s={shown}
      header={
        <div>
          <p className="text-muted">Rider</p>
          <h1 className="text-4xl font-bold">{rider.nickname}</h1>
        </div>
      }
    />
  );
}
