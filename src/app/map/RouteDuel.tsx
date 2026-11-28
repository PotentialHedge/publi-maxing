'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MlMap, Popup } from 'maplibre-gl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { Button } from '@/components/ui/Button';
import { Eyebrow } from '@/components/ui/Card';
import { SwitchField } from '@/components/ui/Switch';
import { clock, km, stationShort, VEHICLE } from '@/lib/format';
import { decodePolyline } from '@/lib/polyline';
import type { PopularRoute, StationPoint, TopRoute } from '@/server/stats';

type RouteData = {
  fastest: { rank: number; nickname: string; durationS: number; day: string; vehicleType: number | null }[];
  most: { rank: number; nickname: string; rides: number; bestS: number }[];
  distanceM: number | null;
  rides: number;
  medianS: number | null;
};

const ZURICH: [number, number] = [8.5417, 47.3769];
/** Thin dotted lines: round dots, spaced by the dash gap (in line widths). */
const DOTTED = { layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const }, dash: [0, 2] };

type Coords = [number, number][];
type Pair = { fromId: string; toId: string };
const pairKey = (p: Pair) => `${p.fromId}>${p.toId}`;

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ff4fb8';
}

export function RouteDuel({
  stations,
  popular,
  tops,
  initialTops,
  initialFrom,
  initialTo,
  initialBoard,
}: {
  stations: StationPoint[];
  popular: PopularRoute[];
  tops: TopRoute[];
  initialTops: boolean;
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
  const popup = useRef<Popup | null>(null);
  const sel = useRef({ from, to });
  useEffect(() => {
    sel.current = { from, to };
  }, [from, to]);
  const ids = { from: useId(), to: useId() };
  const byId = new Map(stations.map((s) => [s.id, s]));
  const [showTops, setShowTops] = useState(initialTops);
  const showTopsRef = useRef(showTops);
  // Road geometry per station pair; a straight line until it arrives.
  const [paths, setPaths] = useState<Record<string, Coords>>({});
  const pathsRef = useRef(paths);
  const asked = useRef(new Set<string>());
  const want = useCallback((p: Pair) => {
    const k = pairKey(p);
    if (asked.current.has(k)) return;
    asked.current.add(k);
    fetch(`/api/path?from=${p.fromId}&to=${p.toId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { polyline: string } | null) => {
        if (d?.polyline) setPaths((prev) => ({ ...prev, [k]: decodePolyline(d.polyline) }));
      })
      .catch(() => {});
  }, []);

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
    if (showTops) q.set('tops', '1');
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
    if (!from || !to || fetched?.key === `${from}>${to}`) return;
    const ac = new AbortController();
    fetch(`/api/routes?from=${from}&to=${to}`, { signal: ac.signal })
      .then((r) => r.json())
      .then((d: RouteData) => setFetched({ key: `${from}>${to}`, data: d }))
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, showTops, pathname, router]);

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
        m.addSource('route', { type: 'geojson', data: line(byId, sel.current, pathsRef.current) });
        m.addSource('tops', { type: 'geojson', data: topLines(byId, tops, pathsRef.current) });
        m.addLayer({
          id: 'tops',
          type: 'line',
          source: 'tops',
          layout: { ...DOTTED.layout, visibility: showTopsRef.current ? 'visible' : 'none' },
          paint: {
            'line-color': ['case', ['get', 'you'], cssVar('--gold'), cssVar('--mauve')],
            'line-width': ['case', ['get', 'you'], 3, 2],
            'line-dasharray': DOTTED.dash,
          },
        });
        // Invisible, wider twin of the dotted lines, so they are easy to hover and click.
        m.addLayer({
          id: 'tops-hit',
          type: 'line',
          source: 'tops',
          layout: { visibility: showTopsRef.current ? 'visible' : 'none' },
          paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 14 },
        });
        // Hovered top route: drawn solid from start to finish, with both ends marked.
        m.addSource('hover', { type: 'geojson', data: EMPTY });
        m.addLayer({
          id: 'hover-line',
          type: 'line',
          source: 'hover',
          filter: ['==', ['geometry-type'], 'LineString'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': ['case', ['get', 'you'], cssVar('--gold'), cssVar('--accent')], 'line-width': 4 },
        });
        m.addLayer({
          id: 'route',
          type: 'line',
          source: 'route',
          layout: DOTTED.layout,
          paint: { 'line-color': cssVar('--accent'), 'line-width': 3, 'line-dasharray': DOTTED.dash },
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
          id: 'hover-ends',
          type: 'circle',
          source: 'hover',
          filter: ['==', ['geometry-type'], 'Point'],
          paint: {
            'circle-radius': 7,
            'circle-color': ['match', ['get', 'end'], 'from', cssVar('--accent'), cssVar('--lime')],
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
      m.on('click', 'tops-hit', (e) => {
        const p = e.features?.[0]?.properties;
        if (p?.from && p?.to && !m.queryRenderedFeatures(e.point, { layers: ['stations'] }).length) {
          setFrom(String(p.from));
          setTo(String(p.to));
        }
      });
      popup.current = new ml.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'pm-popup' });
      let hovered = '';
      m.on('mousemove', 'tops-hit', (e) => {
        const p = e.features?.[0]?.properties;
        if (!p?.from || !p?.to) return;
        m.getCanvas().style.cursor = 'pointer';
        const pair = { fromId: String(p.from), toId: String(p.to) };
        popup.current?.setLngLat(e.lngLat);
        if (pairKey(pair) === hovered) return;
        hovered = pairKey(pair);
        const riders = tops.filter((t) => pairKey(t) === hovered);
        const coords = coordsFor(byId, pair, pathsRef.current);
        (m.getSource('hover') as GeoJSONSource | undefined)?.setData(
          hoverData(
            coords,
            riders.some((r) => r.isYou),
          ),
        );
        popup.current?.setDOMContent(hoverCard(byId, pair, riders)).addTo(m);
      });
      m.on('mouseleave', 'tops-hit', () => {
        m.getCanvas().style.cursor = '';
        hovered = '';
        (m.getSource('hover') as GeoJSONSource | undefined)?.setData(EMPTY);
        popup.current?.remove();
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

  // Ask for road paths of what is on screen.
  useEffect(() => {
    if (from && to) want({ fromId: from, toId: to });
  }, [from, to, want]);
  useEffect(() => {
    if (showTops) for (const t of tops) want(t);
  }, [showTops, tops, want]);

  // Show or hide everyone's top routes; redraw lines when road paths arrive.
  useEffect(() => {
    showTopsRef.current = showTops;
    pathsRef.current = paths;
    // Not isStyleLoaded(): it is false while tiles load. Before the layers exist, addLayers reads the refs.
    const m = map.current;
    if (!m?.getSource('tops')) return;
    for (const id of ['tops', 'tops-hit'])
      if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', showTops ? 'visible' : 'none');
    if (!showTops) {
      (m.getSource('hover') as GeoJSONSource | undefined)?.setData(EMPTY);
      popup.current?.remove();
    }
    (m.getSource('tops') as GeoJSONSource | undefined)?.setData(topLines(byId, tops, paths));
    (m.getSource('route') as GeoJSONSource | undefined)?.setData(line(byId, sel.current, paths));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTops, paths]);

  // Repaint selection.
  useEffect(() => {
    const m = map.current;
    if (!m?.isStyleLoaded()) return;
    (m.getSource('stations') as GeoJSONSource | undefined)?.setData(geojson(stations, { from, to }));
    (m.getSource('route') as GeoJSONSource | undefined)?.setData(line(byId, { from, to }, pathsRef.current));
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
        <SwitchField label="Everyone's top route" checked={showTops} onCheckedChange={setShowTops} />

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
            {showTops ? (
              <div>
                <Eyebrow>Everyone&apos;s top route</Eyebrow>
                {tops.length === 0 ? (
                  <p className="text-muted">No public rides yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {[...tops]
                      .sort((a, b) => Number(b.isYou) - Number(a.isYou) || b.rides - a.rides)
                      .map((t) => (
                        <li key={t.nickname}>
                          <button
                            type="button"
                            onClick={() => (setFrom(t.fromId), setTo(t.toId))}
                            className="flex w-full items-center justify-between gap-3 py-2 text-left hover:text-accent"
                          >
                            <span className="min-w-0">
                              <span className={`block text-sm font-bold ${t.isYou ? 'text-gold' : 'text-muted'}`}>
                                {t.isYou ? `${t.nickname} (you)` : t.nickname}
                              </span>
                              <span className="block truncate font-semibold">
                                {stationShort(t.fromName)} → {stationShort(t.toName)}
                              </span>
                            </span>
                            <span className="shrink-0 text-sm text-muted">{t.rides} rides</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            ) : null}
            <div>
              <Eyebrow>Popular duels</Eyebrow>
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

const EMPTY = { type: 'FeatureCollection' as const, features: [] };

function hoverData(coords: Coords | null, you: boolean) {
  if (!coords) return EMPTY;
  const pt = (c: [number, number], end: string) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: c },
    properties: { end },
  });
  return {
    type: 'FeatureCollection' as const,
    features: [
      { type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: coords }, properties: { you } },
      pt(coords[0], 'from'),
      pt(coords[coords.length - 1], 'to'),
    ],
  };
}

/** Popup for a hovered top route: the route, then whose top route it is. */
function hoverCard(byId: Map<string, StationPoint>, pair: Pair, riders: TopRoute[]) {
  const el = document.createElement('div');
  const route = document.createElement('p');
  route.className = 'font-bold';
  route.textContent = `${stationShort(byId.get(pair.fromId)?.name ?? '')} → ${stationShort(byId.get(pair.toId)?.name ?? '')}`;
  el.append(route);
  for (const r of riders) {
    const p = document.createElement('p');
    p.className = r.isYou ? 'text-sm text-gold' : 'text-sm text-muted';
    p.textContent = `${r.isYou ? `${r.nickname} (you)` : r.nickname} · ${r.rides} rides`;
    el.append(p);
  }
  return el;
}

function coordsFor(byId: Map<string, StationPoint>, p: Pair, paths: Record<string, Coords>): Coords | null {
  const road = paths[pairKey(p)];
  if (road) return road;
  const a = byId.get(p.fromId);
  const b = byId.get(p.toId);
  return a && b
    ? [
        [a.lon, a.lat],
        [b.lon, b.lat],
      ]
    : null;
}

function topLines(byId: Map<string, StationPoint>, tops: TopRoute[], paths: Record<string, Coords>) {
  // Yours last, so it draws on top.
  const sorted = [...tops].sort((a, b) => Number(a.isYou) - Number(b.isYou));
  return {
    type: 'FeatureCollection' as const,
    features: sorted.flatMap((t) => {
      const coordinates = coordsFor(byId, t, paths);
      if (!coordinates) return [];
      return [
        {
          type: 'Feature' as const,
          geometry: { type: 'LineString' as const, coordinates },
          properties: { from: t.fromId, to: t.toId, you: t.isYou, nickname: t.nickname },
        },
      ];
    }),
  };
}

function line(
  byId: Map<string, StationPoint>,
  sel: { from: string | null; to: string | null },
  paths: Record<string, Coords>,
) {
  const coordinates = sel.from && sel.to ? coordsFor(byId, { fromId: sel.from, toId: sel.to }, paths) : null;
  return {
    type: 'FeatureCollection' as const,
    features: coordinates
      ? [{ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates }, properties: {} }]
      : [],
  };
}
