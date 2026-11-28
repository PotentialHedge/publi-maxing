import { z } from 'zod';
import { clientIp, error, json, rateLimited, sameOrigin } from '@/server/http';
import { importAndSettle, latestConsent, riderByPbId } from '@/server/riders';
import { clearPending, createSession, getPending, setPending } from '@/server/session';
import { userId, verifyOtp } from '@/server/velospot';

export const maxDuration = 120;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  if (rateLimited(`otp:${clientIp(req)}`, 10, 15 * 60_000)) return error('Too many attempts. Wait a few minutes.', 429);
  const body = z.object({ code: z.string().regex(/^\d{4,8}$/) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return error('Enter the code from the SMS.');
  const pending = await getPending();
  if (!pending || pending.step !== 'otp') return error('That login expired. Start again.', 410);

  let token: string;
  let pbUserId: string;
  try {
    token = await verifyOtp(pending.loginToken, Number(body.data.code));
    pbUserId = await userId(token);
  } catch (e) {
    console.error('verifyOtpCode failed', e);
    return error('That code did not work. Check the SMS and try again.', 401);
  }

  const rider = await riderByPbId(pbUserId);
  if (rider) {
    // Returning rider: log in and pick up new rides. Their earlier re-sync choice stands.
    const consent = await latestConsent(rider.id);
    await importAndSettle(rider.id, token, consent?.resync ?? false, false).catch((e) => console.error('import', e));
    await clearPending();
    await createSession(rider.id);
    return json({ next: '/me' });
  }
  await setPending({ step: 'consent', token, pbUserId, phoneHash: pending.phoneHash, exp: Date.now() + 15 * 60_000 });
  return json({ next: '/login/consent' });
}
