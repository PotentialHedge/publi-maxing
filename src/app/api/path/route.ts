import { clientIp, error, json, rateLimited } from '@/server/http';
import { roadPath } from '@/server/roads';

/** The bike route on the roads between two stations. 404 when there is none (the map then draws a straight line). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get('from');
  const to = u.searchParams.get('to');
  if (!from || !to || !/^\w{1,20}$/.test(from) || !/^\w{1,20}$/.test(to)) return error('from and to are station ids');
  if (rateLimited(`path:${clientIp(req)}`, 300, 60_000)) return error('slow down', 429);
  const path = await roadPath(from, to);
  if (!path) return error('no route', 404);
  const res = json(path);
  res.headers.set('Cache-Control', 'public, max-age=86400');
  return res;
}
