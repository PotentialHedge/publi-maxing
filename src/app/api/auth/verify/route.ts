import { z } from 'zod';
import { clientIp, error, json, rateLimited, sameOrigin } from '@/server/http';
import { importWithToken, riderByPbId } from '@/server/riders';
import { createSession } from '@/server/session';
import { userId } from '@/server/velospot';

export const maxDuration = 120;

const TokenBody = z.object({ token: z.string().min(8).max(200), keep: z.boolean().default(false) });

/**
 * The browser has logged in to PubliBike and hands us its token. A returning rider gets
 * their new rides imported and is logged in; the token is logged out at PubliBike right
 * after (unless `keep`: daily sync, the browser keeps it). A new rider goes to the consent
 * screen first, and the browser holds the token until then.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  if (rateLimited(`otp:${clientIp(req)}`, 10, 15 * 60_000)) return error('Too many attempts. Wait a few minutes.', 429);
  const body = TokenBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return error('Bad request');

  let pbUserId: string;
  try {
    pbUserId = await userId(body.data.token);
  } catch (e) {
    console.error('getUserDetails failed', e);
    return error('PubliBike did not accept that login. Start again.', 401);
  }

  const rider = await riderByPbId(pbUserId);
  if (!rider) return json({ next: '/login/consent' });
  await importWithToken(rider.id, body.data.token, { full: false, keep: body.data.keep }).catch((e) =>
    console.error('import', e),
  );
  await createSession(rider.id);
  return json({ next: '/me', done: true });
}
