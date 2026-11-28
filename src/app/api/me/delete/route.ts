import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { unseal } from '@/server/crypto';
import { error, json, sameOrigin } from '@/server/http';
import { currentRider, destroySession } from '@/server/session';
import { logout } from '@/server/velospot';

/** Deletes the rider and, by cascade, every ride, session, consent and token. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const rider = await currentRider();
  if (!rider) return error('Not logged in', 401);
  const [t] = await db().select().from(schema.pbTokens).where(eq(schema.pbTokens.riderId, rider.id));
  const token = t ? unseal(t.tokenEnc, 'pb-token') : null;
  if (token) await logout(token);
  await destroySession();
  await db().delete(schema.riders).where(eq(schema.riders.id, rider.id));
  return json({ next: '/?deleted=1' });
}
