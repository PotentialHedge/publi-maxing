import { z } from 'zod';
import { clientIp, error, json, rateLimited, sameOrigin } from '@/server/http';
import { riderByPbId } from '@/server/riders';
import { createSession, currentRider } from '@/server/session';
import { ticketUser } from '@/server/tlsn';

const Body = z.object({ ticket: z.string() });

/**
 * The browser proved a PubliBike login (TLSNotary) and got a ticket for it. A known rider
 * is logged in; someone new goes to the consent screen, ticket in hand.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  if (rateLimited(`ticket:${clientIp(req)}`, 30, 15 * 60_000))
    return error('Too many attempts. Wait a few minutes.', 429);
  const body = Body.safeParse(await req.json().catch(() => null));
  const pbUserId = body.success ? ticketUser(body.data.ticket) : null;
  if (!pbUserId) return error('That login expired. Start again.', 410);
  const rider = await riderByPbId(pbUserId);
  if (!rider) return json({ next: '/login/consent', known: false });
  // A logged-out browser gets logged in. One logged in as someone else stays as it is
  // (a daily sync in the background must never switch accounts).
  const me = await currentRider();
  if (!me) await createSession(rider.id);
  return json({ next: '/me', known: true });
}
