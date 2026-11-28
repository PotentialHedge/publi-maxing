import { riderCard } from '@/server/card';

/** A public rider's share card as a PNG; `?download=1` saves it as a file. */
export async function GET(req: Request, { params }: { params: Promise<{ nickname: string }> }) {
  const { nickname } = await params;
  const name = decodeURIComponent(nickname);
  const card = await riderCard(name);
  if (!card) return new Response('Not found', { status: 404 });
  const headers = new Headers(card.headers);
  headers.set('Cache-Control', 'public, max-age=600');
  if (new URL(req.url).searchParams.has('download')) {
    headers.set('Content-Disposition', `attachment; filename="publimaxxing-${name.replace(/[^\w-]/g, '')}.png"`);
  }
  return new Response(card.body, { status: 200, headers });
}
