import { z } from 'zod';
import { NICKNAME_HINT, NICKNAME_RE } from '@/lib/nickname';
import { clientIp, error, json, rateLimited, sameOrigin } from '@/server/http';
import { createRider, importAndLogout, nicknameTaken, riderByPbId } from '@/server/riders';
import { createSession } from '@/server/session';
import { logout, userId } from '@/server/velospot';

export const maxDuration = 300;

const Body = z.object({
  token: z.string().min(8).max(200),
  agree: z.literal(true),
  nickname: z.string().trim(),
  isPublic: z.boolean(),
});

/** A new rider agreed: create them, import with the token from their browser, log it out. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  if (rateLimited(`consent:${clientIp(req)}`, 10, 15 * 60_000))
    return error('Too many attempts. Wait a few minutes.', 429);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error('Please tick the box to agree before we import anything.');
  const { token, nickname, isPublic } = parsed.data;
  if (!NICKNAME_RE.test(nickname)) return error(`Nickname: ${NICKNAME_HINT}`);
  if (await nicknameTaken(nickname)) return error('That nickname is taken.', 409);

  let pbUserId: string;
  try {
    pbUserId = await userId(token);
  } catch {
    return error('That login expired. Start again.', 410);
  }
  const existing = await riderByPbId(pbUserId);
  if (existing) {
    // Signed up in another tab meanwhile: just log in.
    await logout(token);
    await createSession(existing.id);
    return json({ next: '/me' });
  }

  const riderId = await createRider({ pbUserId, nickname, isPublic });
  await createSession(riderId);
  try {
    const r = await importAndLogout(riderId, token, true);
    return json({ next: '/me', imported: r.added });
  } catch (e) {
    console.error('first import failed', e);
    return json({ next: '/me?import=failed' });
  }
}
