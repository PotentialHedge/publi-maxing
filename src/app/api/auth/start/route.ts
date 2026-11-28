import { z } from 'zod';
import { normalizePhone } from '@/lib/phone';
import { phoneHash } from '@/server/crypto';
import { clientIp, error, json, rateLimited, sameOrigin } from '@/server/http';
import { getPending, setPending } from '@/server/session';
import { logout, startLogin, VelospotError } from '@/server/velospot';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const body = z.object({ phone: z.string().max(40) }).safeParse(await req.json().catch(() => null));
  const phone = body.success ? normalizePhone(body.data.phone) : null;
  if (!phone) return error('That does not look like a phone number. Swiss numbers work as 078 123 45 67.');
  if (rateLimited(`ip:${clientIp(req)}`, 8, 15 * 60_000) || rateLimited(`phone:${phone}`, 3, 15 * 60_000)) {
    return error('Too many codes requested. Wait a few minutes and try again.', 429);
  }
  // A login left on the consent screen: its token is replaced below, so log it out at PubliBike first.
  const prev = await getPending();
  if (prev?.step === 'consent') await logout(prev.token);
  try {
    const loginToken = await startLogin(phone);
    await setPending({ step: 'otp', loginToken, phoneHash: phoneHash(phone), exp: Date.now() + 10 * 60_000 });
    return json({ ok: true, phone });
  } catch (e) {
    console.error('loginProcess failed', e);
    const status = e instanceof VelospotError ? e.status : 502;
    return error(
      status === 404 || status === 422
        ? 'PubliBike does not know this number. You need a PubliBike account first.'
        : 'PubliBike did not answer. Try again in a moment.',
      502,
    );
  }
}
