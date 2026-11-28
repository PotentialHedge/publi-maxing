import { asc, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { error } from '@/server/http';
import { currentRider } from '@/server/session';

export async function GET() {
  const rider = await currentRider();
  if (!rider) return error('Not logged in', 401);
  const d = db();
  const rides = await d
    .select()
    .from(schema.rides)
    .where(eq(schema.rides.riderId, rider.id))
    .orderBy(asc(schema.rides.startedAt));
  const consents = await d.select().from(schema.consents).where(eq(schema.consents.riderId, rider.id));
  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      rider: {
        nickname: rider.nickname,
        isPublic: rider.isPublic,
        showOnRoutes: rider.showOnRoutes,
        createdAt: rider.createdAt,
      },
      consents,
      rides: rides.map(({ id: _id, riderId: _r, ...r }) => r),
    },
    null,
    2,
  );
  return new Response(body, {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="publimaxxing-${rider.nickname}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
