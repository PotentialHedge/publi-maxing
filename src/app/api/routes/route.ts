import { clientIp, error, json, rateLimited } from '@/server/http';
import { routeBoard } from '@/server/stats';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get('from');
  const to = u.searchParams.get('to');
  if (!from || !to || !/^\w{1,20}$/.test(from) || !/^\w{1,20}$/.test(to)) return error('from and to are station ids');
  // Enough for people clicking around the map, too slow to scrape every pair.
  if (rateLimited(`routes:${clientIp(req)}`, 60, 60_000)) return error('Slow down a little.', 429);
  return json(await routeBoard(from, to));
}
