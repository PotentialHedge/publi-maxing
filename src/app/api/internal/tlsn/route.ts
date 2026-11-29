import { error, json } from '@/server/http';
import { acceptProof, fromVerifier, ProvenSchema } from '@/server/tlsn';

export const maxDuration = 60;

/** Called by the verifier service only (shared secret), never by browsers. */
export async function POST(req: Request) {
  if (!fromVerifier(req)) return error('Not found', 404);
  const body = ProvenSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return error('Bad request');
  return json(await acceptProof(body.data));
}
