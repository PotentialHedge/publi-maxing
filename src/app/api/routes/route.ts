import { clientIp, error, json, rateLimited } from '@/server/http';
import { currentRider } from '@/server/session';
import { riderRouteRank, routeBoard } from '@/server/stats';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get('from');
  const to = u.searchParams.get('to');
  if (!from || !to || !/^\w{1,20}$/.test(from) || !/^\w{1,20}$/.test(to)) return error('from and to are station ids');
  // Enough for people clicking around the map, too slow to scrape every pair.
  if (rateLimited(`routes:${clientIp(req)}`, 60, 60_000)) return error('Slow down a little.', 429);
  const rider = await currentRider();
  const [board, myRank] = await Promise.all([routeBoard(from, to), rider ? riderRouteRank(rider.id, from, to) : null]);
  // myRank is the signed-in rider's own place, so the response must not be cached for others.
  const res = json({ ...board, myRank });
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}
