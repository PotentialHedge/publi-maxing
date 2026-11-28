import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { error, json, sameOrigin } from '@/server/http';
import { currentRider, destroySession } from '@/server/session';

/** Deletes the rider and, by cascade, every ride, session and consent. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const rider = await currentRider();
  if (!rider) return error('Not logged in', 401);
  await destroySession();
  await db().delete(schema.riders).where(eq(schema.riders.id, rider.id));
  return json({ next: '/?deleted=1' });
}
