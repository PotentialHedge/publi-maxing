import { z } from 'zod';
import { clientIp, error, json, rateLimited, sameOrigin } from '@/server/http';
import { importWithToken, riderByPbId } from '@/server/riders';
import { createSession, currentRider } from '@/server/session';
import { userId, VelospotError } from '@/server/velospot';

export const maxDuration = 120;

const Body = z.object({ token: z.string().min(8).max(200) });

/** Server side of "at most once a day", whatever the browser says. A bit under 24h, so a daily visit still syncs. */
const MIN_GAP_MS = 20 * 3600_000;

/**
 * Daily sync: a rider who opted in has their browser keep the PubliBike token (never our
 * server) and hand it over here at most once a day. We read their new rides and leave the
 * token logged in for next time. 410 means PubliBike no longer accepts it: the browser
 * forgets it.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  if (rateLimited(`sync:${clientIp(req)}`, 10, 60 * 60_000)) return error('Too many syncs.', 429);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error('Bad request');

  const recent = (at: Date | null) => at !== null && Date.now() - at.getTime() < MIN_GAP_MS;
  const me = await currentRider();
  // Synced recently (another tab, a manual login): don't even ask PubliBike.
  if (me && recent(me.lastImportAt)) return json({ skipped: true });

  let pbUserId: string;
  try {
    pbUserId = await userId(body.data.token);
  } catch (e) {
    if (e instanceof VelospotError && (e.status === 401 || e.status === 403)) return error('Login expired.', 410);
    console.error('sync getUserDetails failed', e);
    return error('PubliBike did not answer.', 502);
  }

  const rider = await riderByPbId(pbUserId);
  // No account (deleted) or someone else's: this browser should not keep the token.
  if (!rider || (me && me.id !== rider.id)) return error('Not your account.', 410);
  if (!me && recent(rider.lastImportAt)) return json({ skipped: true });

  try {
    const r = await importWithToken(rider.id, body.data.token, { full: false, keep: true });
    if (!me) await createSession(rider.id);
    return json({ added: r.added });
  } catch (e) {
    console.error('sync import failed', e);
    return error('Import failed.', 502);
  }
}
