import { error, json, sameOrigin } from '@/server/http';
import { clearPending, getPending } from '@/server/session';
import { logout } from '@/server/velospot';

/** "Cancel" on the consent screen: log the PubliBike token out and forget the half-finished login. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  const pending = await getPending();
  if (pending?.step === 'consent') await logout(pending.token);
  await clearPending();
  return json({ next: '/' });
}
