import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { NICKNAME_HINT, NICKNAME_RE } from '@/lib/nickname';
import { error, json, sameOrigin } from '@/server/http';
import { CONSENT_VERSION, nicknameTaken } from '@/server/riders';
import { currentRider } from '@/server/session';

const Body = z.object({
  nickname: z.string().trim().optional(),
  isPublic: z.boolean().optional(),
  showOnRoutes: z.boolean().optional(),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const rider = await currentRider();
  if (!rider) return error('Not logged in', 401);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return error('Bad request');
  const { nickname, isPublic, showOnRoutes } = p.data;
  if (nickname !== undefined) {
    if (!NICKNAME_RE.test(nickname)) return error(`Nickname: ${NICKNAME_HINT}`);
    if (await nicknameTaken(nickname, rider.id)) return error('That nickname is taken.', 409);
  }
  await db().update(schema.riders).set({ nickname, isPublic, showOnRoutes }).where(eq(schema.riders.id, rider.id));
  if (isPublic !== undefined) {
    await db().insert(schema.consents).values({ riderId: rider.id, version: CONSENT_VERSION, isPublic });
  }
  return json({ ok: true });
}
