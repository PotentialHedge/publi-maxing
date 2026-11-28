import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { NICKNAME_HINT, NICKNAME_RE } from '@/lib/nickname';
import { error, json, sameOrigin } from '@/server/http';
import { CONSENT_VERSION, latestConsent, nicknameTaken } from '@/server/riders';
import { currentRider } from '@/server/session';
import { logout } from '@/server/velospot';
import { unseal } from '@/server/crypto';

const Body = z.object({
  nickname: z.string().trim().optional(),
  isPublic: z.boolean().optional(),
  showOnRoutes: z.boolean().optional(),
  /** Only `false` is accepted here: turning re-sync on needs a fresh login. */
  resync: z.literal(false).optional(),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const rider = await currentRider();
  if (!rider) return error('Not logged in', 401);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return error('Bad request');
  const { nickname, isPublic, showOnRoutes, resync } = p.data;
  if (nickname !== undefined) {
    if (!NICKNAME_RE.test(nickname)) return error(`Nickname: ${NICKNAME_HINT}`);
    if (await nicknameTaken(nickname, rider.id)) return error('That nickname is taken.', 409);
  }
  await db().update(schema.riders).set({ nickname, isPublic, showOnRoutes }).where(eq(schema.riders.id, rider.id));
  if (resync === false) {
    const [t] = await db().select().from(schema.pbTokens).where(eq(schema.pbTokens.riderId, rider.id));
    if (t) {
      const token = unseal(t.tokenEnc, 'pb-token');
      if (token) await logout(token);
      await db().delete(schema.pbTokens).where(eq(schema.pbTokens.riderId, rider.id));
    }
  }
  if (isPublic !== undefined || resync !== undefined) {
    const prev = await latestConsent(rider.id);
    await db()
      .insert(schema.consents)
      .values({
        riderId: rider.id,
        version: CONSENT_VERSION,
        isPublic: isPublic ?? rider.isPublic,
        resync: resync ?? prev?.resync ?? false,
      });
  }
  return json({ ok: true });
}
