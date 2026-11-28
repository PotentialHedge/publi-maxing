'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { Button } from '@/components/ui/Button';
import { Eyebrow } from '@/components/ui/Card';
import { SwitchField } from '@/components/ui/Switch';
import { clock, km, stationShort, VEHICLE } from '@/lib/format';
import type { MyTopRoute, PopularRoute, StationPoint } from '@/server/stats';

type RouteData = {
  fastest: { rank: number; nickname: string; durationS: number; day: string; vehicleType: number | null }[];
  most: { rank: number; nickname: string; rides: number; bestS: number }[];
  distanceM: number | null;
  rides: number;
  medianS: number | null;
};

const ZURICH: [number, number] = [8.5417, 47.3769];
const PEAK_LAYERS = ['peak-routes', 'mine', 'busy', 'busy-labels'];
const BUSY_TOP = 8;

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ff4fb8';
}

export function RouteDuel({
  stations,
  popular,
  mine,
  initialPeaks,
  initialFrom,
  initialTo,
  initialBoard,
}: {
  stations: StationPoint[];
  popular: PopularRoute[];
  mine: MyTopRoute | null;
  initialPeaks: boolean;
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
  const busiest = stations
    .filter((s) => s.rides > 0)
    .sort((a, b) => b.rides - a.rides)
    .slice(0, BUSY_TOP);
  const [peaks, setPeaks] = useState(initialPeaks);
  const peaksRef = useRef(peaks);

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
    if (peaks) q.set('peaks', '1');
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
    if (!from || !to || fetched?.key === `${from}>${to}`) return;
    const ac = new AbortController();
    fetch(`/api/routes?from=${from}&to=${to}`, { signal: ac.signal })
      .then((r) => r.json())
      .then((d: RouteData) => setFetched({ key: `${from}>${to}`, data: d }))
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, peaks, pathname, router]);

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
        m.addSource('peak-routes', { type: 'geojson', data: peakLines(byId, popular, mine) });
        const vis = peaksRef.current ? 'visible' : 'none';
        const maxRoute = Math.max(1, ...popular.map((r) => r.rides));
        const maxStation = Math.max(1, ...stations.map((s) => s.rides));
        m.addLayer({
          id: 'peak-routes',
          type: 'line',
          source: 'peak-routes',
          filter: ['==', ['get', 'kind'], 'popular'],
          layout: { visibility: vis, 'line-cap': 'round' },
          paint: {
            'line-color': cssVar('--mauve'),
            'line-opacity': 0.85,
            'line-width': ['interpolate', ['linear'], ['get', 'rides'], 1, 1.5, maxRoute, 7],
          },
        });
        m.addLayer({
          id: 'mine',
          type: 'line',
          source: 'peak-routes',
          filter: ['==', ['get', 'kind'], 'mine'],
          layout: { visibility: vis, 'line-cap': 'round' },
          paint: { 'line-color': cssVar('--gold'), 'line-width': 5 },
        });
        m.addLayer({
          id: 'busy',
          type: 'circle',
          source: 'stations',
          filter: ['>', ['get', 'rides'], 0],
          layout: { visibility: vis },
          paint: {
            'circle-color': cssVar('--accent'),
            'circle-opacity': ['interpolate', ['linear'], ['get', 'rides'], 1, 0.15, maxStation, 0.5],
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              11,
              ['interpolate', ['linear'], ['get', 'rides'], 1, 5, maxStation, 18],
              15,
              ['interpolate', ['linear'], ['get', 'rides'], 1, 10, maxStation, 36],
            ],
          },
        });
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
        m.addLayer({
          id: 'busy-labels',
          type: 'symbol',
          source: 'stations',
          filter: ['all', ['==', ['get', 'role'], 'none'], ['>', ['get', 'busyRank'], 0]],
          layout: {
            visibility: vis,
            'text-field': ['concat', '#', ['to-string', ['get', 'busyRank']], ' ', ['get', 'short']],
            'text-offset': [0, 1.3],
            'text-anchor': 'top',
            'text-size': 12,
          },
          paint: { 'text-color': cssVar('--ink'), 'text-halo-color': cssVar('--bg'), 'text-halo-width': 1.5 },
        });
        fitRoute(m, byId, sel.current, 0);
      };
      m.on('style.load', addLayers);
      m.on('click', 'stations', (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id) pick(String(id));
      });
      m.on('click', 'peak-routes', (e) => {
        const p = e.features?.[0]?.properties;
        if (p?.from && p?.to && !m.queryRenderedFeatures(e.point, { layers: ['stations'] }).length) {
          setFrom(String(p.from));
          setTo(String(p.to));
        }
      });
      m.on('mouseenter', 'peak-routes', () => (m.getCanvas().style.cursor = 'pointer'));
      m.on('mouseleave', 'peak-routes', () => (m.getCanvas().style.cursor = ''));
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

  // Show or hide the peaks layers.
  useEffect(() => {
    peaksRef.current = peaks;
    const m = map.current;
    if (!m?.isStyleLoaded()) return;
    for (const id of PEAK_LAYERS) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', peaks ? 'visible' : 'none');
  }, [peaks]);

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
    <>
      {/* MapLibre sets position: relative on its container, so the absolute box wraps it. */}
      <div className="absolute inset-0">
        <div
          ref={mapEl}
          className="h-full w-full"
          role="application"
          aria-label="Map of PubliBike stations in Zürich. Use the Start and Finish menus to pick stations with the keyboard."
        />
      </div>

      {/* The panel: bottom sheet on phones, a left sidebar card from md up. */}
      <section
        aria-label="Map controls and route boards"
        className="absolute inset-x-3 bottom-3 z-10 max-h-[55%] overflow-y-auto rounded-card bg-surface p-4 ring-1 ring-line md:inset-x-auto md:top-4 md:bottom-auto md:left-4 md:max-h-[calc(100%-2rem)] md:w-[26rem]"
      >
        <h1 className="text-2xl font-bold">Map</h1>
        <p className="mt-1 text-sm text-muted">Tap a start station, then a finish.</p>
        <SwitchField
          label="Peaks"
          hint={
            mine
              ? 'Busiest stations, most ridden routes, and your top route.'
              : 'Busiest stations and most ridden routes.'
          }
          checked={peaks}
          onCheckedChange={setPeaks}
        />

        <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-x-2 gap-y-3">
          <div>
            <label htmlFor={ids.from} className="text-sm font-bold text-muted">
              <span className="mr-1.5 inline-block size-2.5 rounded-full bg-accent" aria-hidden="true" />
              Start
            </label>
            <select
              id={ids.from}
              value={from ?? ''}
              onChange={(e) => setFrom(e.target.value || null)}
              className="mt-1 w-full rounded-2xl bg-surface-2 px-3 py-2.5 ring-1 ring-line"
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
            className="row-span-2 self-center"
          >
            ⇅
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
              className="mt-1 w-full rounded-2xl bg-surface-2 px-3 py-2.5 ring-1 ring-line"
            >
              <option value="">Then the finish…</option>
              {options}
            </select>
          </div>
        </div>

        {A && B ? (
          <div aria-live="polite" className={`mt-5 space-y-4 ${loading ? 'opacity-60' : ''}`}>
            <div>
              <h2 className="text-xl leading-tight font-bold">
                {stationShort(A.name)} <span className="text-accent">→</span> {stationShort(B.name)}
              </h2>
              {board ? (
                <p className="mt-1 text-sm text-muted">
                  {board.distanceM ? `${km(board.distanceM)} as the crow flies · ` : ''}
                  {board.rides} public rides{board.medianS ? ` · median ${clock(board.medianS)}` : ''}
                </p>
              ) : null}
            </div>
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
        ) : (
          <div className="mt-5 space-y-5">
            {peaks ? (
              <>
                {mine ? (
                  <div>
                    <Eyebrow>Your most ridden route</Eyebrow>
                    <button
                      type="button"
                      onClick={() => (setFrom(mine.fromId), setTo(mine.toId))}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:text-accent"
                    >
                      <span className="min-w-0 truncate font-semibold">
                        <span
                          className="mr-1.5 inline-block h-1 w-4 rounded-full bg-gold align-middle"
                          aria-hidden="true"
                        />
                        {stationShort(mine.fromName)} → {stationShort(mine.toName)}
                      </span>
                      <span className="shrink-0 text-sm text-muted">
                        {mine.rides} rides{mine.bestS ? ` · ${clock(mine.bestS)}` : ''}
                      </span>
                    </button>
                    <p className="text-xs text-muted">Only you see this.</p>
                  </div>
                ) : null}
                <div>
                  <Eyebrow>Busiest stations</Eyebrow>
                  {busiest.length === 0 ? (
                    <p className="text-muted">No public rides yet.</p>
                  ) : (
                    <ol className="divide-y divide-line">
                      {busiest.map((s, i) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => pick(s.id)}
                            className="flex w-full items-center justify-between gap-3 py-2 text-left hover:text-accent"
                          >
                            <span className="min-w-0 truncate font-semibold">
                              <span className="mr-2 text-muted tabular-nums">#{i + 1}</span>
                              {stationShort(s.name)}
                            </span>
                            <span className="shrink-0 text-sm text-muted">{s.rides} rides</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </>
            ) : null}
            <div>
              <Eyebrow>{peaks ? 'Most ridden routes' : 'Popular duels'}</Eyebrow>
              {popular.length === 0 ? (
                <p className="text-muted">No public rides yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {popular.map((r) => (
                    <li key={`${r.fromId}-${r.toId}`}>
                      <Link
                        href={`/map?from=${r.fromId}&to=${r.toId}`}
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
            </div>
          </div>
        )}
      </section>
    </>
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
    {
      padding:
        window.innerWidth >= 768
          ? { top: 80, bottom: 80, right: 80, left: 480 }
          : { top: 60, left: 40, right: 40, bottom: window.innerHeight * 0.55 + 20 },
      maxZoom: 15,
      duration,
    },
  );
}

function geojson(stations: StationPoint[], sel: { from: string | null; to: string | null }) {
  const busyRank = new Map(
    stations
      .filter((s) => s.rides > 0)
      .sort((a, b) => b.rides - a.rides)
      .slice(0, BUSY_TOP)
      .map((s, i) => [s.id, i + 1]),
  );
  return {
    type: 'FeatureCollection' as const,
    features: stations.map((s) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
      properties: {
        id: s.id,
        short: stationShort(s.name),
        rides: s.rides,
        busyRank: busyRank.get(s.id) ?? 0,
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

function peakLines(byId: Map<string, StationPoint>, popular: PopularRoute[], mine: MyTopRoute | null) {
  const routes = [...popular.map((r) => ({ ...r, kind: 'popular' })), ...(mine ? [{ ...mine, kind: 'mine' }] : [])];
  return {
    type: 'FeatureCollection' as const,
    features: routes.flatMap((r) => {
      const a = byId.get(r.fromId);
      const b = byId.get(r.toId);
      if (!a || !b) return [];
      return [
        {
          type: 'Feature' as const,
          geometry: {
            type: 'LineString' as const,
            coordinates: [
              [a.lon, a.lat],
              [b.lon, b.lat],
            ],
          },
          properties: { kind: r.kind, from: r.fromId, to: r.toId, rides: r.rides },
        },
      ];
    }),
  };
}
