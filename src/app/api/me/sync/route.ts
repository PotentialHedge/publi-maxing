import { eq, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { unseal } from '@/server/crypto';
import { error, json, rateLimited, sameOrigin } from '@/server/http';
import { importHistory } from '@/server/importer';
import { currentRider } from '@/server/session';
import { VelospotError } from '@/server/velospot';

export const maxDuration = 120;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const rider = await currentRider();
  if (!rider) return error('Not logged in', 401);
  if (rateLimited(`sync:${rider.id}`, 3, 10 * 60_000))
    return error('You just synced. Try again in a few minutes.', 429);
  const [t] = await db().select().from(schema.pbTokens).where(eq(schema.pbTokens.riderId, rider.id));
  const token = t && !t.invalidAt ? unseal(t.tokenEnc, 'pb-token') : null;
  if (!token) return json({ next: '/login' });
  try {
    const r = await importHistory(rider.id, token, { stopWhenKnown: true });
    return json({ added: r.added });
  } catch (e) {
    if (e instanceof VelospotError && e.status === 401) {
      await db()
        .update(schema.pbTokens)
        .set({ invalidAt: sql`now()` })
        .where(eq(schema.pbTokens.riderId, rider.id));
      return json({ next: '/login' });
    }
    console.error('sync failed', e);
    return error('PubliBike did not answer. Try again later.', 502);
  }
}
