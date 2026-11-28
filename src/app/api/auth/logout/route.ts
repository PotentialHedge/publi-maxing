import { error, json, sameOrigin } from '@/server/http';
import { destroySession } from '@/server/session';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error('Bad origin', 403);
  await destroySession();
  return json({ next: '/' });
}
