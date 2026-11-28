'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { Button } from '@/components/ui/Button';
import { Card, Eyebrow } from '@/components/ui/Card';
import { clock, km, stationShort, VEHICLE } from '@/lib/format';
import type { PopularRoute, StationPoint } from '@/server/stats';

type RouteData = {
  fastest: { rank: number; nickname: string; durationS: number; day: string; vehicleType: number | null }[];
  most: { rank: number; nickname: string; rides: number; bestS: number }[];
  distanceM: number | null;
  rides: number;
  medianS: number | null;
};

const ZURICH: [number, number] = [8.5417, 47.3769];

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ff4fb8';
}

export function RouteDuel({
  stations,
  popular,
  initialFrom,
  initialTo,
  initialBoard,
}: {
  stations: StationPoint[];
  popular: PopularRoute[];
  initialFrom: string | null;
  initialTo: string | null;
  initialBoard: RouteData | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [fetched, setFetched] = useState<{ key: string; data: RouteData } | null>(
    initialFrom && initialTo && initialBoard ? { key: `${initialFrom}>${initialTo}`, data: initialBoard } : null,
  );
  const key = from && to ? `${from}>${to}` : null;
  const board = key && fetched?.key === key ? fetched.data : null;
  const loading = Boolean(key && !board);
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const sel = useRef({ from, to });
  useEffect(() => {
    sel.current = { from, to };
  }, [from, to]);
  const ids = { from: useId(), to: useId() };
  const byId = new Map(stations.map((s) => [s.id, s]));

  const pick = useCallback((id: string) => {
    const { from, to } = sel.current;
    if (!from || (from && to)) {
      setFrom(id);
      setTo(null);
    } else if (id !== from) {
      setTo(id);
    }
  }, []);

  // Keep the URL shareable and fetch the boards when both ends are set.
  useEffect(() => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
    if (!from || !to || fetched?.key === `${from}>${to}`) return;
    const ac = new AbortController();
    fetch(`/api/routes?from=${from}&to=${to}`, { signal: ac.signal })
      .then((r) => r.json())
      .then((d: RouteData) => setFetched({ key: `${from}>${to}`, data: d }))
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, pathname, router]);

  // The map: loaded only on this page, styles follow the colour scheme.
  useEffect(() => {
    let cancelled = false;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const style = () => `https://tiles.openfreemap.org/styles/${mq.matches ? 'positron' : 'dark'}`;
    let onScheme: (() => void) | null = null;
    import('maplibre-gl').then((ml) => {
      if (cancelled || !mapEl.current) return;
      // The worker is served from public/maplibre (copied by `npm run copy:maplibre`):
      // its default URL is relative to the bundle chunk, which the bundler moves.
      ml.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      const m = new ml.Map({
        container: mapEl.current,
        style: style(),
        center: ZURICH,
        zoom: 12,
        attributionControl: { compact: true },
      });
      map.current = m;
      m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
      const addLayers = () => {
        if (m.getSource('stations')) return;
        m.addSource('stations', { type: 'geojson', data: geojson(stations, sel.current) });
        m.addSource('route', { type: 'geojson', data: line(byId, sel.current) });
        m.addLayer({
          id: 'route',
          type: 'line',
          source: 'route',
          paint: { 'line-color': cssVar('--accent'), 'line-width': 3, 'line-dasharray': [2, 1.5] },
        });
        m.addLayer({
          id: 'stations',
          type: 'circle',
          source: 'stations',
          paint: {
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              11,
              ['case', ['!=', ['get', 'role'], 'none'], 8, 3],
              15,
              ['case', ['!=', ['get', 'role'], 'none'], 11, 7],
            ],
            'circle-color': [
              'match',
              ['get', 'role'],
              'from',
              cssVar('--accent'),
              'to',
              cssVar('--lime'),
              ['case', ['>', ['get', 'rides'], 0], cssVar('--mauve'), '#8a8290'],
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': cssVar('--surface'),
          },
        });
        m.addLayer({
          id: 'labels',
          type: 'symbol',
          source: 'stations',
          filter: ['!=', ['get', 'role'], 'none'],
          layout: { 'text-field': ['get', 'short'], 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-size': 13 },
          paint: { 'text-color': cssVar('--ink'), 'text-halo-color': cssVar('--bg'), 'text-halo-width': 1.5 },
        });
        fitRoute(m, byId, sel.current, 0);
      };
      m.on('style.load', addLayers);
      m.on('click', 'stations', (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) pick(String(id));
      });
      m.on('mouseenter', 'stations', () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', 'stations', () => (m.getCanvas().style.cursor = ''));
      onScheme = () => m.setStyle(style());
      mq.addEventListener('change', onScheme);
    });
    return () => {
      cancelled = true;
      if (onScheme) mq.removeEventListener('change', onScheme);
      map.current?.remove();
      map.current = null;
    };
    // stations never change on this page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Repaint selection.
  useEffect(() => {
    const m = map.current;
    if (!m?.isStyleLoaded()) return;
    (m.getSource('stations') as GeoJSONSource | undefined)?.setData(geojson(stations, { from, to }));
    (m.getSource('route') as GeoJSONSource | undefined)?.setData(line(byId, { from, to }));
    fitRoute(m, byId, { from, to });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const A = from ? byId.get(from) : null;
  const B = to ? byId.get(to) : null;
  const options = stations.map((s) => (
    <option key={s.id} value={s.id}>
      {stationShort(s.name)}
    </option>
  ));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div>
          <label htmlFor={ids.from} className="text-sm font-bold text-muted">
            <span className="mr-1.5 inline-block size-2.5 rounded-full bg-accent" aria-hidden="true" />
            Start
          </label>
          <select
            id={ids.from}
            value={from ?? ''}
            onChange={(e) => setFrom(e.target.value || null)}
            className="mt-1 w-full rounded-2xl bg-surface px-4 py-3 ring-1 ring-line"
          >
            <option value="">Tap the map or choose…</option>
            {options}
          </select>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Swap start and finish"
          disabled={!from || !to}
          onClick={() => (setFrom(to), setTo(from))}
        >
          ⇄
        </Button>
        <div>
          <label htmlFor={ids.to} className="text-sm font-bold text-muted">
            <span className="mr-1.5 inline-block size-2.5 rounded-full bg-lime" aria-hidden="true" />
            Finish
          </label>
          <select
            id={ids.to}
            value={to ?? ''}
            onChange={(e) => setTo(e.target.value || null)}
            className="mt-1 w-full rounded-2xl bg-surface px-4 py-3 ring-1 ring-line"
          >
            <option value="">Then the finish…</option>
            {options}
          </select>
        </div>
      </div>

      <div
        ref={mapEl}
        className="h-[55vh] min-h-80 overflow-hidden rounded-card ring-1 ring-line"
        role="application"
        aria-label="Map of PubliBike stations in Zürich. Use the Start and Finish menus above to pick stations with the keyboard."
      />

      {A && B ? (
        <section aria-live="polite" className={loading ? 'opacity-60' : undefined}>
          <h2 className="text-2xl font-bold">
            {stationShort(A.name)} <span className="text-accent">→</span> {stationShort(B.name)}
          </h2>
          {board ? (
            <p className="mt-1 text-muted">
              {board.distanceM ? `${km(board.distanceM)} as the crow flies · ` : ''}
              {board.rides} public rides{board.medianS ? ` · median ${clock(board.medianS)}` : ''}
            </p>
          ) : null}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Board
              id="fastest"
              title="Fastest"
              valueLabel="Time"
              empty="No record yet. Go set one."
              entries={(board?.fastest ?? []).map((r) => ({
                key: r.nickname,
                rank: r.rank,
                name: r.nickname,
                href: `/u/${encodeURIComponent(r.nickname)}`,
                value: clock(r.durationS),
                sub: `${r.day}${r.vehicleType ? ` · ${VEHICLE[r.vehicleType]}` : ''}`,
              }))}
            />
            <Board
              id="most"
              title="Most rides"
              valueLabel="Rides"
              empty="Nobody has ridden this one."
              entries={(board?.most ?? []).map((r) => ({
                key: r.nickname,
                rank: r.rank,
                name: r.nickname,
                href: `/u/${encodeURIComponent(r.nickname)}`,
                value: r.rides,
                sub: `best ${clock(r.bestS)}`,
              }))}
            />
          </div>
        </section>
      ) : (
        <Card>
          <Eyebrow>Popular duels</Eyebrow>
          {popular.length === 0 ? (
            <p className="text-muted">No public rides yet.</p>
          ) : (
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {popular.map((r) => (
                <li
                  key={`${r.fromId}-${r.toId}`}
                  className="border-t border-line first:border-0 sm:[&:nth-child(2)]:border-0"
                >
                  <Link
                    href={`/routes?from=${r.fromId}&to=${r.toId}`}
                    onClick={(e) => {
                      e.preventDefault();
                      setFrom(r.fromId);
                      setTo(r.toId);
                    }}
                    className="flex items-center justify-between gap-3 py-2.5 hover:text-accent"
                  >
                    <span className="min-w-0 truncate font-semibold">
                      {stationShort(r.fromName)} → {stationShort(r.toName)}
                    </span>
                    <span className="shrink-0 text-sm text-muted">
                      {r.rides} rides{r.bestS ? ` · ${clock(r.bestS)}` : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function fitRoute(
  m: MlMap,
  byId: Map<string, StationPoint>,
  sel: { from: string | null; to: string | null },
  duration = 600,
) {
  const a = sel.from ? byId.get(sel.from) : null;
  const b = sel.to ? byId.get(sel.to) : null;
  if (!a || !b) return;
  m.fitBounds(
    [
      [Math.min(a.lon, b.lon), Math.min(a.lat, b.lat)],
      [Math.max(a.lon, b.lon), Math.max(a.lat, b.lat)],
    ],
    { padding: 80, maxZoom: 15, duration },
  );
}

function geojson(stations: StationPoint[], sel: { from: string | null; to: string | null }) {
  return {
    type: 'FeatureCollection' as const,
    features: stations.map((s) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
      properties: {
        id: s.id,
        short: stationShort(s.name),
        rides: s.rides,
        role: s.id === sel.from ? 'from' : s.id === sel.to ? 'to' : 'none',
      },
    })),
  };
}

function line(byId: Map<string, StationPoint>, sel: { from: string | null; to: string | null }) {
  const a = sel.from ? byId.get(sel.from) : null;
  const b = sel.to ? byId.get(sel.to) : null;
  return {
    type: 'FeatureCollection' as const,
    features:
      a && b
        ? [
            {
              type: 'Feature' as const,
              geometry: {
                type: 'LineString' as const,
                coordinates: [
                  [a.lon, a.lat],
                  [b.lon, b.lat],
                ],
              },
              properties: {},
            },
          ]
        : [],
  };
}
