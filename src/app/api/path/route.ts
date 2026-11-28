import { clientIp, error, json, rateLimited } from '@/server/http';
import { roadPath } from '@/server/roads';

/** The bike route on the roads between two stations. 404 when there is none (the map then draws a straight line), 503 when the router is down. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get('from');
  const to = u.searchParams.get('to');
  if (!from || !to || !/^\w{1,20}$/.test(from) || !/^\w{1,20}$/.test(to)) return error('from and to are station ids');
  if (rateLimited(`path:${clientIp(req)}`, 300, 60_000)) return error('slow down', 429);
  let path;
  try {
    path = await roadPath(from, to);
  } catch (e) {
    console.error('road path', from, to, e);
    const res = error('router unavailable, try again later', 503);
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }
  // Computed once and cached for good on our side, so browsers and Cloudflare may keep it too.
  const res = path ? json(path) : error('no route', 404);
  res.headers.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
  return res;
}
