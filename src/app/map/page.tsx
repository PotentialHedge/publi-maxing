import type { Metadata } from 'next';
import { AddRidesButton } from '@/components/AddRidesButton';
import { CITIES, cityById, cityBySlug, DEFAULT_CITY } from '@/lib/cities';
import { currentRider } from '@/server/session';
import {
  cityStations,
  homeCityId,
  podiumRoutes,
  popularRoutes,
  riderRouteRank,
  routeBoard,
  stationRegion,
} from '@/server/stats';
import { RouteDuel } from './RouteDuel';
import { parseTop, TOP_MAX } from './top';

export const metadata: Metadata = {
  title: 'Map',
  description: 'Pick two PubliBike stations and see who rides between them fastest, and most often.',
};
export const dynamic = 'force-dynamic';

/** Full screen: the map fills everything below the header; the controls float on top. */
export default async function RoutesPage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string; from?: string; to?: string; top?: string }>;
}) {
  const sp = await searchParams;
  const rider = await currentRider();
  // The city: as asked, else the one a shared route is in, else where you ride most, else Zürich.
  const city =
    cityBySlug(sp.city) ??
    (sp.from ? cityById(await stationRegion(sp.from)) : null) ??
    (rider ? cityById(await homeCityId(rider.id)) : null) ??
    DEFAULT_CITY;
  const [stations, popular, podium] = await Promise.all([
    cityStations(city),
    popularRoutes(city, TOP_MAX),
    rider ? podiumRoutes(rider.id, city) : null,
  ]);
  const valid = (id?: string) => (id && stations.some((s) => s.id === id) ? id : null);
  const from = valid(sp.from);
  const to = valid(sp.to);
  const initial =
    from && to
      ? {
          ...(await routeBoard(from, to)),
          myRank: rider ? await riderRouteRank(rider.id, from, to) : null,
        }
      : null;
  return (
    <main className="relative min-h-[32rem] flex-1 overflow-hidden">
      <RouteDuel
        // A new city is a new map: remount, so the map fits the new stations.
        key={city.id}
        city={city}
        cities={CITIES}
        stations={stations}
        popular={popular}
        podium={podium}
        initialTop={parseTop(sp.top)}
        initialFrom={from}
        initialTo={to}
        initialBoard={initial}
      />
      {rider ? null : <AddRidesButton onMap />}
    </main>
  );
}
