import type { Metadata } from 'next';
import { popularRoutes, routeBoard, zurichStations } from '@/server/stats';
import { RouteDuel } from './RouteDuel';

export const metadata: Metadata = {
  title: 'Route duels',
  description: 'Pick two PubliBike stations in Zürich and see who rides between them fastest, and most often.',
};
export const dynamic = 'force-dynamic';

export default async function RoutesPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  const [stations, popular] = await Promise.all([zurichStations(), popularRoutes()]);
  const valid = (id?: string) => (id && stations.some((s) => s.id === id) ? id : null);
  const from = valid(sp.from);
  const to = valid(sp.to);
  const initial = from && to ? await routeBoard(from, to) : null;
  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-bold">Route duels</h1>
        <p className="mt-2 text-lg text-muted">
          Tap a start station, then a finish. See who holds the record between them, and who rides it most.
        </p>
      </div>
      <RouteDuel stations={stations} popular={popular} initialFrom={from} initialTo={to} initialBoard={initial} />
    </div>
  );
}
