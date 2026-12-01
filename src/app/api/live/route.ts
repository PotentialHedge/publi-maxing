import { cityBySlug } from '@/lib/cities';
import { clientIp, error, json, rateLimited } from '@/server/http';
import { liveCounts } from '@/server/live';
import { cityStations } from '@/server/stats';

/** Bikes and e-bikes at each of a city's stations right now. */
export async function GET(req: Request) {
  const city = cityBySlug(new URL(req.url).searchParams.get('city'));
  if (!city) return error('unknown city');
  if (rateLimited(`live:${clientIp(req)}`, 60, 60_000)) return error('slow down', 429);
  const [live, stations] = await Promise.all([liveCounts(), cityStations(city)]);
  const res = live
    ? json({
        ...live,
        stations: Object.fromEntries(
          stations.flatMap((s) => (live.stations[s.id] ? [[s.id, live.stations[s.id]]] : [])),
        ),
      })
    : error('live counts unavailable', 503);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
