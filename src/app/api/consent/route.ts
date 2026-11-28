import { z } from 'zod';
import { NICKNAME_HINT, NICKNAME_RE } from '@/lib/nickname';
import { error, json, sameOrigin } from '@/server/http';
import { createRider, importAndSettle, nicknameTaken } from '@/server/riders';
import { clearPending, createSession, getPending } from '@/server/session';

export const maxDuration = 300;

const Body = z.object({
  agree: z.literal(true),
  nickname: z.string().trim(),
  isPublic: z.boolean(),
  resync: z.boolean(),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error('Please tick the box to agree before we import anything.');
  const { nickname, isPublic, resync } = parsed.data;
  if (!NICKNAME_RE.test(nickname)) return error(`Nickname: ${NICKNAME_HINT}`);
  const pending = await getPending();
  if (!pending || pending.step !== 'consent') return error('That login expired. Start again.', 410);
  if (await nicknameTaken(nickname)) return error('That nickname is taken.', 409);

  const riderId = await createRider({
    pbUserId: pending.pbUserId,
    phoneHash: pending.phoneHash,
    nickname,
    isPublic,
    resync,
  });
  await clearPending();
  await createSession(riderId);
  try {
    const r = await importAndSettle(riderId, pending.token, resync, true);
    return json({ next: '/me', imported: r.added });
  } catch (e) {
    console.error('first import failed', e);
    return json({ next: '/me?import=failed' });
  }
}
