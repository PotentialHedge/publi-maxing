import type { Metadata } from 'next';
import { currentRider } from '@/server/session';
import { myTopRoute, popularRoutes, routeBoard, zurichStations } from '@/server/stats';
import { RouteDuel } from './RouteDuel';

export const metadata: Metadata = {
  title: 'Map',
  description: 'Pick two PubliBike stations in Zürich and see who rides between them fastest, and most often.',
};
export const dynamic = 'force-dynamic';

/** Full screen: the map fills everything below the header; the controls float on top. */
export default async function RoutesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; peaks?: string }>;
}) {
  const sp = await searchParams;
  const rider = await currentRider();
  const [stations, popular, mine] = await Promise.all([
    zurichStations(),
    popularRoutes(),
    rider ? myTopRoute(rider.id) : null,
  ]);
  const valid = (id?: string) => (id && stations.some((s) => s.id === id) ? id : null);
  const from = valid(sp.from);
  const to = valid(sp.to);
  const initial = from && to ? await routeBoard(from, to) : null;
  return (
    <main className="relative min-h-[32rem] flex-1">
      <RouteDuel
        stations={stations}
        popular={popular}
        mine={mine}
        initialPeaks={sp.peaks === '1'}
        initialFrom={from}
        initialTo={to}
        initialBoard={initial}
      />
    </main>
  );
}
