import { z } from 'zod';
import { NICKNAME_HINT, NICKNAME_RE } from '@/lib/nickname';
import { clientIp, error, json, rateLimited, sameOrigin } from '@/server/http';
import { createRider, nicknameTaken, riderByPbId } from '@/server/riders';
import { createSession } from '@/server/session';
import { ticketUser } from '@/server/tlsn';

const Body = z.object({
  ticket: z.string(),
  agree: z.literal(true),
  nickname: z.string().trim(),
  isPublic: z.boolean(),
});

/**
 * A new rider agreed: create them from the ticket their browser's proof earned. The
 * browser then proves their ride history page by page (`/api/internal/tlsn` stores it).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  if (rateLimited(`consent:${clientIp(req)}`, 10, 15 * 60_000))
    return error('Too many attempts. Wait a few minutes.', 429);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error('Please tick the box to agree before we import anything.');
  const { ticket, nickname, isPublic } = parsed.data;
  if (!NICKNAME_RE.test(nickname)) return error(`Nickname: ${NICKNAME_HINT}`);
  const pbUserId = ticketUser(ticket);
  if (!pbUserId) return error('That login expired. Start again.', 410);

  const existing = await riderByPbId(pbUserId);
  if (existing) {
    // Signed up in another tab meanwhile: just log in.
    await createSession(existing.id);
    return json({ next: '/me', created: false });
  }
  if (await nicknameTaken(nickname)) return error('That nickname is taken.', 409);
  const riderId = await createRider({ pbUserId, nickname, isPublic });
  await createSession(riderId);
  return json({ next: '/me', created: true });
}
