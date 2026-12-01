'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MlMap, Popup } from 'maplibre-gl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Board } from '@/components/Board';
import { Button } from '@/components/ui/Button';
import { Eyebrow } from '@/components/ui/Card';
import { Combobox } from '@/components/ui/Combobox';
import { Segmented } from '@/components/ui/Segmented';
import { SwitchField } from '@/components/ui/Switch';
import type { City } from '@/lib/cities';
import { cn } from '@/lib/cn';
import { clock, km, stationShort, VEHICLE } from '@/lib/format';
import { decodePolyline } from '@/lib/polyline';
import type { PodiumRoute, PopularRoute, StationPoint } from '@/server/stats';
import { addLiveLayer, LIVE_ZOOM, liveGeojson, liveText } from './liveBikes';
import { parseTop, TOP_CHOICES, type Top } from './top';
import { useLive } from './useLive';
import { useSheet } from './useSheet';

const MANUAL_KEY = 'pm_map_manual';
/**
 * "Show normal bikes": on unless switched off in this browser. Kept in localStorage, and in
 * memory too so the switch still works where storage is blocked.
 */
const manual = {
  on: null as boolean | null,
  subs: new Set<() => void>(),
  get: () => {
    if (manual.on === null)
      try {
        manual.on = localStorage.getItem(MANUAL_KEY) !== '0';
      } catch {
        manual.on = true;
      }
    return manual.on;
  },
  set: (on: boolean) => {
    manual.on = on;
    try {
      localStorage.setItem(MANUAL_KEY, on ? '1' : '0');
    } catch {}
    manual.subs.forEach((f) => f());
  },
  subscribe: (f: () => void) => {
    manual.subs.add(f);
    return () => manual.subs.delete(f);
  },
};

type RouteData = {
  fastest: { rank: number; nickname: string; durationS: number; month: string; vehicleType: number | null }[];
  most: { rank: number; nickname: string; rides: string; bestS: number }[];
  distanceM: number | null;
  /** Null (with medianS) until enough riders share the route. */
  rides: number | null;
  medianS: number | null;
  /** The signed-in rider's place on the Fastest board (null if signed out or never ridden). */
  myRank: number | null;
};

/** Thin dotted lines: round dots, spaced by the dash gap (in line widths). */
const DOTTED = { layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const }, dash: [0, 2] };

type Coords = [number, number][];
type Pair = { fromId: string; toId: string };
const pairKey = (p: Pair) => `${p.fromId}>${p.toId}`;

/** Medal colours, as on the boards (`Board`): gold for #1, silver for #2, bronze for #3. */
const SILVER = '#c9c3cc';
const BRONZE = '#c98a5a';

/** The picked route's colour: your medal when you hold #1–#3 on it, else the accent. */
function routeColor(myRank: number | null | undefined) {
  return myRank === 1 ? cssVar('--gold') : myRank === 2 ? SILVER : myRank === 3 ? BRONZE : cssVar('--accent');
}

/** `a` moved `t` of the way towards `b` (both #rrggbb); `a` unchanged if either is not hex. */
function mix(a: string, b: string, t: number) {
  const rgb = (h: string) => (/^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null);
  const [x, y] = [rgb(a), rgb(b)];
  if (!x || !y) return a;
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i] - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/**
 * With a route picked, the other routes fade into the map so the picked one stands out.
 * Faded with a darker, solid colour rather than opacity: hundreds of routes share streets,
 * and translucent lines drawn over each other add back up to full strength.
 */
function dimOthers(m: MlMap, picked: boolean) {
  const fade = (c: string) => (picked ? mix(c, cssVar('--bg'), 0.7) : c);
  if (m.getLayer('tops')) m.setPaintProperty('tops', 'line-color', fade(cssVar('--mauve')));
  if (m.getLayer('podium')) {
    m.setPaintProperty('podium', 'line-color', ['match', ['get', 'rank'], 1, fade(cssVar('--gold')), fade(SILVER)]);
    m.setPaintProperty('podium', 'line-opacity', picked ? 1 : 0.85);
  }
}

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#ff4fb8';
}

export function RouteDuel({
  city,
  cities,
  stations,
  popular,
  podium,
  initialTop,
  initialFrom,
  initialTo,
  initialBoard,
}: {
  city: City;
  cities: readonly City[];
  stations: StationPoint[];
  popular: PopularRoute[];
  /** The signed-in rider's #1 and #2 routes here (null when nobody is signed in). */
  podium: PodiumRoute[] | null;
  initialTop: Top;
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
  const myRank = board?.myRank;
  const myRankRef = useRef(myRank);
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const popup = useRef<Popup | null>(null);
  const sel = useRef({ from, to });
  useEffect(() => {
    sel.current = { from, to };
  }, [from, to]);
  const ids = { from: useId(), to: useId(), sheet: useId() };
  const byId = new Map(stations.map((s) => [s.id, s]));
  const [top, setTop] = useState<Top>(initialTop);
  // Phones: the panel is a bottom sheet you drag between closed (its title row), half and
  // full. It starts closed unless a route is already picked, and opens to half when one is.
  const {
    snap,
    setSnap,
    sheetRef: sheetEl,
    headRef: sheetHeadEl,
    dragProps,
  } = useSheet(initialFrom && initialTo ? 'half' : 'closed');
  const sheetOpen = snap !== 'closed';
  const openSheet = useCallback(() => setSnap((s) => (s === 'closed' ? 'half' : s)), [setSnap]);
  const resultsEl = useRef<HTMLDivElement>(null);
  // On a phone the boards sit below the pickers: scroll the sheet to them when a route is picked.
  useEffect(() => {
    const sheet = sheetEl.current;
    const results = resultsEl.current;
    if (!key || !sheet || !results || window.innerWidth >= 768) return;
    const head = sheetHeadEl.current?.offsetHeight ?? 0;
    sheet.scrollTo({ top: results.offsetTop - head - 4, behavior: 'smooth' });
  }, [key, sheetEl, sheetHeadEl]);
  // Zoomed in far enough to see the bikes standing at each station.
  const [near, setNear] = useState(false);
  const { live, failed: liveFailed } = useLive(city.slug, near);
  const liveRef = useRef(live);
  // Normal bikes in the bubbles too, or only e-bikes. Remembered in this browser.
  const showManual = useSyncExternalStore(manual.subscribe, manual.get, () => true);
  const showManualRef = useRef(showManual);
  const tops = popular.slice(0, top);
  const topsRef = useRef(tops);
  const [showPodium, setShowPodium] = useState(true);
  const podiumShown = showPodium ? (podium ?? []) : [];
  const podiumRef = useRef(podiumShown);
  // Road geometry per station pair; a straight line until it arrives. The podium routes bring
  // theirs along (there can be hundreds, too many to ask for one by one).
  const [paths, setPaths] = useState<Record<string, Coords>>(() =>
    Object.fromEntries((podium ?? []).flatMap((r) => (r.polyline ? [[pairKey(r), decodePolyline(r.polyline)]] : []))),
  );
  const pathsRef = useRef(paths);
  const asked = useRef(new Set<string>());
  // Arrivals are drawn in batches, so hundreds of podium paths don't redraw the map hundreds of times.
  const arrived = useRef<Record<string, Coords>>({});
  const flushAt = useRef<number | null>(null);
  const fetchPath = useCallback(async (p: Pair) => {
    const k = pairKey(p);
    const d = await fetch(`/api/path?from=${p.fromId}&to=${p.toId}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ polyline: string }>) : null))
      .catch(() => null);
    if (!d?.polyline) return;
    arrived.current[k] = decodePolyline(d.polyline);
    flushAt.current ??= window.setTimeout(() => {
      const batch = arrived.current;
      arrived.current = {};
      flushAt.current = null;
      setPaths((prev) => ({ ...prev, ...batch }));
    }, 400);
  }, []);
  /** Fetch these pairs' road paths (each once), a few at a time, in the order given. */
  const want = useCallback(
    (pairs: Pair[], parallel = 6) => {
      const queue = pairs.filter((p) => {
        const k = pairKey(p);
        if (asked.current.has(k)) return false;
        asked.current.add(k);
        return true;
      });
      const worker = async () => {
        for (let p = queue.shift(); p; p = queue.shift()) await fetchPath(p);
      };
      for (let i = 0; i < Math.min(parallel, queue.length); i++) void worker();
    },
    [fetchPath],
  );
  useEffect(
    () => () => {
      if (flushAt.current) clearTimeout(flushAt.current);
    },
    [],
  );

  const pick = useCallback(
    (id: string) => {
      const { from, to } = sel.current;
      if (!from || (from && to)) {
        setFrom(id);
        setTo(null);
      } else if (id !== from) {
        setTo(id);
        openSheet();
      }
    },
    [openSheet],
  );

  // Keep the URL shareable and fetch the boards when both ends are set.
  useEffect(() => {
    const q = new URLSearchParams({ city: city.slug });
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    if (top) q.set('top', String(top));
    router.replace(`${pathname}?${q}`, { scroll: false });
    if (!from || !to || fetched?.key === `${from}>${to}`) return;
    const ac = new AbortController();
    fetch(`/api/routes?from=${from}&to=${to}`, { signal: ac.signal })
      .then((r) => r.json())
      .then((d: RouteData) => setFetched({ key: `${from}>${to}`, data: d }))
      .catch(() => {});
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, top, pathname, router]);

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
        // The whole city at first; a picked route zooms in once the layers are up.
        bounds: cityBounds(stations),
        fitBoundsOptions: { padding: mapPadding(Boolean(initialFrom && initialTo)), maxZoom: 13 },
        attributionControl: { compact: true },
      });
      map.current = m;
      m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
      const addLayers = () => {
        if (m.getSource('stations')) return;
        m.addSource('stations', { type: 'geojson', data: geojson(stations, sel.current) });
        m.addSource('route', { type: 'geojson', data: line(byId, sel.current, pathsRef.current) });
        m.addSource('tops', { type: 'geojson', data: topLines(byId, topsRef.current, pathsRef.current) });
        // The rider's own #1 (gold) and #2 (silver) routes, solid, under everything else; gold on top.
        m.addSource('podium', { type: 'geojson', data: podiumLines(byId, podiumRef.current, pathsRef.current) });
        m.addLayer({
          id: 'podium',
          type: 'line',
          source: 'podium',
          layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['-', 3, ['get', 'rank']] },
          paint: {
            'line-color': ['match', ['get', 'rank'], 1, cssVar('--gold'), SILVER],
            'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 15, 4],
            'line-opacity': 0.85,
          },
        });
        m.addLayer({
          id: 'podium-hit',
          type: 'line',
          source: 'podium',
          paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 14 },
        });
        m.addLayer({
          id: 'tops',
          type: 'line',
          source: 'tops',
          layout: DOTTED.layout,
          paint: { 'line-color': cssVar('--mauve'), 'line-width': 2, 'line-dasharray': DOTTED.dash },
        });
        // Invisible, wider twin of the dotted lines, so they are easy to hover and click.
        m.addLayer({
          id: 'tops-hit',
          type: 'line',
          source: 'tops',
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
          paint: { 'line-color': cssVar('--accent'), 'line-width': 4 },
        });
        m.addLayer({
          id: 'route',
          type: 'line',
          source: 'route',
          layout: DOTTED.layout,
          paint: { 'line-color': routeColor(myRankRef.current), 'line-width': 3, 'line-dasharray': DOTTED.dash },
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
        // Above the dots: each bubble points down at its station.
        addLiveLayer(
          m,
          liveGeojson(stations, liveRef.current),
          {
            ebike: cssVar('--accent'),
            bike: cssVar('--mauve'),
            ink: cssVar('--ink'),
            fill: cssVar('--surface'),
            edge: cssVar('--line'),
          },
          showManualRef.current,
        );
        dimOthers(m, Boolean(sel.current.from && sel.current.to));
        fitRoute(m, byId, sel.current, 0);
      };
      m.on('style.load', addLayers);
      m.on('zoom', () => setNear(m.getZoom() >= LIVE_ZOOM));
      // A station dot is a few pixels wide, too small for a finger: take the nearest one
      // within a thumb's reach of the tap. Otherwise a tap on a top route picks that route.
      m.on('click', (e) => {
        if (!m.getLayer('stations')) return;
        const r = 18;
        const { x, y } = e.point;
        const near = m.queryRenderedFeatures(
          [
            [x - r, y - r],
            [x + r, y + r],
          ],
          { layers: ['stations'] },
        );
        let best: { id: string; d: number } | null = null;
        for (const f of near) {
          const id = f.properties?.id;
          const s = id ? byId.get(String(id)) : null;
          if (!s) continue;
          const p = m.project([s.lon, s.lat]);
          const d = Math.hypot(p.x - x, p.y - y);
          if (d <= r && (!best || d < best.d)) best = { id: String(id), d };
        }
        if (best) return pick(best.id);
        // Routes overlap along shared streets: the first tap picks the top one, and tapping
        // again where the picked route is cycles through the others there.
        const under: Pair[] = [];
        for (const f of m.queryRenderedFeatures(e.point, { layers: ['tops-hit', 'podium-hit'] })) {
          const p = f.properties;
          if (!p?.from || !p?.to) continue;
          const pair = { fromId: String(p.from), toId: String(p.to) };
          if (!under.some((u) => pairKey(u) === pairKey(pair))) under.push(pair);
        }
        if (under.length) {
          const { from, to } = sel.current;
          const at = under.findIndex((u) => u.fromId === from && u.toId === to);
          const next = under[(at + 1) % under.length];
          setFrom(next.fromId);
          setTo(next.toId);
          openSheet();
          return;
        }
        // A tap on empty map (MapLibre fires no click after a drag) clears the picked route.
        setFrom(null);
        setTo(null);
      });
      popup.current = new ml.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'pm-popup' });
      // Hovering a top route or one of your podium routes: draw it solid and say what it is.
      let hovered = '';
      const unhover = () => {
        if (!hovered) return;
        hovered = '';
        (m.getSource('hover') as GeoJSONSource | undefined)?.setData(EMPTY);
        popup.current?.remove();
      };
      m.on('mousemove', (e) => {
        if (!m.getLayer('stations')) return;
        const f = m.queryRenderedFeatures(e.point, { layers: ['stations', 'tops-hit', 'podium-hit'] });
        const hit = f.find((x) => x.layer.id !== 'stations');
        m.getCanvas().style.cursor = f.length ? 'pointer' : '';
        const p = hit?.properties;
        if (!hit || !p?.from || !p?.to) return unhover();
        const pair = { fromId: String(p.from), toId: String(p.to) };
        const k = `${hit.layer.id}:${pairKey(pair)}`;
        popup.current?.setLngLat(e.lngLat);
        if (k === hovered) return;
        let card: HTMLElement | null = null;
        if (hit.layer.id === 'tops-hit') {
          const rank = popular.findIndex((t) => pairKey(t) === pairKey(pair));
          if (rank >= 0) card = hoverCard(popular[rank], rank + 1);
        } else {
          const r = podiumRef.current.find((t) => pairKey(t) === pairKey(pair));
          if (r) card = podiumCard(r, byId);
        }
        if (!card) return unhover();
        hovered = k;
        (m.getSource('hover') as GeoJSONSource | undefined)?.setData(
          hoverData(coordsFor(byId, pair, pathsRef.current)),
        );
        popup.current?.setDOMContent(card).addTo(m);
      });
      m.on('mouseout', () => {
        m.getCanvas().style.cursor = '';
        unhover();
      });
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

  // Ask for road paths of what is on screen. Podium routes mostly bring theirs; the rest
  // (pairs not precomputed yet) load in the background, gold first.
  useEffect(() => {
    if (from && to) want([{ fromId: from, toId: to }]);
  }, [from, to, want]);
  useEffect(() => {
    want(popular.slice(0, top));
  }, [top, popular, want]);
  useEffect(() => {
    if (!showPodium || !podium) return;
    const missing = podium.filter((r) => !r.polyline).sort((a, b) => a.rank - b.rank);
    want(missing, 3);
  }, [showPodium, podium, want]);

  // Show or hide everyone's top routes and your podium; redraw lines when road paths arrive.
  useEffect(() => {
    topsRef.current = popular.slice(0, top);
    podiumRef.current = podiumShown;
    pathsRef.current = paths;
    // Not isStyleLoaded(): it is false while tiles load. Before the layers exist, addLayers reads the refs.
    const m = map.current;
    if (!m?.getSource('tops')) return;
    (m.getSource('hover') as GeoJSONSource | undefined)?.setData(EMPTY);
    popup.current?.remove();
    (m.getSource('tops') as GeoJSONSource | undefined)?.setData(topLines(byId, topsRef.current, paths));
    (m.getSource('podium') as GeoJSONSource | undefined)?.setData(podiumLines(byId, podiumRef.current, paths));
    (m.getSource('route') as GeoJSONSource | undefined)?.setData(line(byId, sel.current, paths));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top, paths, showPodium]);

  // New live counts: redraw the bikes. Before the layer exists, addLayers reads the ref.
  useEffect(() => {
    liveRef.current = live;
    (map.current?.getSource('live') as GeoJSONSource | undefined)?.setData(liveGeojson(stations, live));
  }, [live, stations]);

  useEffect(() => {
    showManualRef.current = showManual;
    if (map.current?.getLayer('live')) map.current.setLayoutProperty('live', 'text-field', liveText(showManual));
  }, [showManual]);

  // The picked route in your medal colour.
  useEffect(() => {
    myRankRef.current = myRank;
    if (map.current?.getLayer('route')) map.current.setPaintProperty('route', 'line-color', routeColor(myRank));
  }, [myRank]);

  // Repaint selection.
  useEffect(() => {
    const m = map.current;
    if (!m?.isStyleLoaded()) return;
    (m.getSource('stations') as GeoJSONSource | undefined)?.setData(geojson(stations, { from, to }));
    (m.getSource('route') as GeoJSONSource | undefined)?.setData(line(byId, { from, to }, pathsRef.current));
    dimOthers(m, Boolean(from && to));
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
          aria-label={`Map of PubliBike stations in ${city.name}. Use the Start and Finish menus to pick stations with the keyboard.`}
        />
      </div>

      {near && liveFailed ? (
        <p
          role="status"
          className="absolute top-3 right-14 z-10 rounded-full bg-surface px-3 py-1.5 text-sm text-muted ring-1 ring-line"
        >
          {live
            ? `Live bikes not updating, last ${new Date(live.at).toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' })}`
            : 'Live bikes unavailable'}
        </p>
      ) : null}

      {/*
        The panel: on phones a bottom sheet with three heights (useSheet), dragged by its
        head; from md up a left sidebar card. While dragging, useSheet sets the height inline.
      */}
      <section
        ref={sheetEl}
        aria-label="Map controls and route boards"
        data-snap={snap}
        className={cn(
          'group absolute inset-x-0 bottom-0 z-10 overflow-y-auto overscroll-contain rounded-t-card bg-surface px-3 pb-3 shadow-[0_-4px_24px_rgb(0_0_0/0.18)] ring-1 ring-line',
          'transition-[height] duration-300 ease-out data-[dragging]:transition-none motion-reduce:transition-none',
          'max-md:data-[snap=closed]:h-[var(--sheet-head,4.75rem)] max-md:data-[snap=closed]:overflow-hidden max-md:data-[snap=full]:h-[calc(100%-0.75rem)] max-md:data-[snap=half]:h-1/2',
          'md:inset-x-auto md:top-4 md:bottom-auto md:left-4 md:h-auto md:max-h-[calc(100%-2rem)] md:w-[26rem] md:rounded-card md:p-4 md:shadow-none md:transition-none',
        )}
      >
        {/* The handle: sticky, so it stays in reach while the sheet scrolls. */}
        <div
          ref={sheetHeadEl}
          {...dragProps}
          className="top-0 z-10 -mx-3 flex touch-none items-center justify-between gap-3 bg-surface px-3 pt-5 pb-3 select-none max-md:sticky max-md:cursor-grab max-md:active:cursor-grabbing md:m-0 md:touch-auto md:p-0 md:select-auto"
        >
          <span
            aria-hidden="true"
            className="absolute top-2 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-line md:hidden"
          />
          <div className="min-w-0">
            <h1 className="text-xl font-bold md:text-2xl">Map</h1>
            {!sheetOpen ? (
              <p className="truncate text-sm text-muted md:hidden">
                {A
                  ? `${stationShort(A.name)}${B ? ` → ${stationShort(B.name)}` : ' → tap a finish'}`
                  : 'Tap a start station, then a finish.'}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="md:hidden"
            aria-expanded={sheetOpen}
            aria-controls={ids.sheet}
            onClick={() => setSnap(sheetOpen ? 'closed' : 'half')}
          >
            {sheetOpen ? 'Hide' : 'Show'}
            <span aria-hidden="true" className={`inline-block transition ${sheetOpen ? '' : 'rotate-180'}`}>
              ▾
            </span>
          </Button>
        </div>
        <div id={ids.sheet} className={sheetOpen ? undefined : 'max-md:hidden max-md:group-data-[dragging]:block'}>
          <Combobox
            label="City"
            className="mt-1"
            value={city.slug}
            options={cities.map((c) => ({ value: c.slug, label: c.name }))}
            onChange={(slug) => router.push(`${pathname}?city=${slug}${top ? `&top=${top}` : ''}`, { scroll: false })}
          />
          <p className="mt-3 text-sm text-muted">Tap a start station, then a finish.</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="font-bold">Top routes</span>
            <Segmented
              label="How many of the most ridden routes to draw"
              value={String(top)}
              options={TOP_CHOICES.map((n) => ({ value: String(n), label: n ? String(n) : 'Off' }))}
              onChange={(v) => setTop(parseTop(v))}
            />
          </div>

          {podium ? (
            <SwitchField
              label="Your records"
              hint={
                podium.length ? (
                  <>
                    <span className="mr-1 inline-block h-1 w-4 rounded-full bg-gold align-middle" aria-hidden="true" />
                    #1 on {podium.filter((r) => r.rank === 1).length}
                    <span
                      className="mr-1 ml-3 inline-block h-1 w-4 rounded-full align-middle"
                      style={{ background: SILVER }}
                      aria-hidden="true"
                    />
                    #2 on {podium.filter((r) => r.rank === 2).length}
                  </>
                ) : (
                  `No #1 or #2 route in ${city.name} yet.`
                )
              }
              checked={showPodium}
              onCheckedChange={setShowPodium}
              disabled={!podium.length}
            />
          ) : null}

          <SwitchField
            label="Show normal bikes"
            hint="Zoomed in, each station shows its e-bikes and, with this on, its normal bikes."
            checked={showManual}
            onCheckedChange={manual.set}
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
            <div ref={resultsEl} aria-live="polite" className={`mt-5 space-y-4 ${loading ? 'opacity-60' : ''}`}>
              <div>
                <h2 className="text-xl leading-tight font-bold">
                  {stationShort(A.name)} <span className="text-accent">→</span> {stationShort(B.name)}
                </h2>
                {board ? (
                  <p className="mt-1 text-sm text-muted">
                    {board.distanceM ? `${km(board.distanceM)} as the crow flies · ` : ''}
                    {board.rides !== null
                      ? `${board.rides} public rides${board.medianS ? ` · median ${clock(board.medianS)}` : ''}`
                      : 'Few riders on this route'}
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
                  sub: `${r.month}${r.vehicleType ? ` · ${VEHICLE[r.vehicleType]}` : ''}`,
                }))}
              />
              <Board
                id="most"
                title="Most rides"
                valueLabel="Rides"
                empty="Shown once three riders share this route."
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
            <div className="mt-5">
              <div>
                <Eyebrow>{top ? `Top ${top} routes` : 'Popular duels'}</Eyebrow>
                {popular.length === 0 ? (
                  <p className="text-muted">No public rides yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {popular.slice(0, top || 12).map((r, i) => (
                      <li key={`${r.fromId}-${r.toId}`}>
                        <Link
                          href={`/map?city=${city.slug}&from=${r.fromId}&to=${r.toId}`}
                          onClick={(e) => {
                            e.preventDefault();
                            setFrom(r.fromId);
                            setTo(r.toId);
                          }}
                          className="flex items-center justify-between gap-3 py-2.5 hover:text-accent"
                        >
                          <span className="min-w-0 truncate font-semibold">
                            {top ? <span className="mr-2 text-muted tabular-nums">#{i + 1}</span> : null}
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
        </div>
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
    { padding: mapPadding(), maxZoom: 15, duration },
  );
}

/** Room for the panel: a sidebar on the left from md up, the bottom sheet on phones (half open, or just its head). */
function mapPadding(sheetOpen = true) {
  if (window.innerWidth >= 768) return { top: 80, bottom: 80, right: 80, left: 480 };
  return { top: 60, left: 40, right: 40, bottom: sheetOpen ? window.innerHeight * 0.55 + 20 : 110 };
}

/** The box around a city's stations (or Switzerland, if it has none). */
function cityBounds(stations: StationPoint[]): [[number, number], [number, number]] {
  if (!stations.length)
    return [
      [5.96, 45.82],
      [10.49, 47.81],
    ];
  const lons = stations.map((s) => s.lon);
  const lats = stations.map((s) => s.lat);
  return [
    [Math.min(...lons), Math.min(...lats)],
    [Math.max(...lons), Math.max(...lats)],
  ];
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

function hoverData(coords: Coords | null) {
  if (!coords) return EMPTY;
  const pt = (c: [number, number], end: string) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: c },
    properties: { end },
  });
  return {
    type: 'FeatureCollection' as const,
    features: [
      { type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: coords }, properties: {} },
      pt(coords[0], 'from'),
      pt(coords[coords.length - 1], 'to'),
    ],
  };
}

/** Popup for a hovered top route: its rank, the route, and how many rides and riders. */
function hoverCard(r: PopularRoute, rank: number) {
  const el = document.createElement('div');
  const route = document.createElement('p');
  route.className = 'font-bold';
  route.textContent = `#${rank} ${stationShort(r.fromName)} → ${stationShort(r.toName)}`;
  const sub = document.createElement('p');
  sub.className = 'text-sm text-muted';
  sub.textContent = `${r.rides} rides · ${r.riders} riders${r.bestS ? ` · best ${clock(r.bestS)}` : ''}`;
  el.append(route, sub);
  return el;
}

/** Popup for one of your podium routes: your place and your best time. */
function podiumCard(r: PodiumRoute, byId: Map<string, StationPoint>) {
  const el = document.createElement('div');
  const route = document.createElement('p');
  route.className = 'font-bold';
  const name = (id: string) => stationShort(byId.get(id)?.name ?? '');
  route.textContent = `${name(r.fromId)} → ${name(r.toId)}`;
  const sub = document.createElement('p');
  sub.className = 'text-sm text-muted';
  sub.textContent = `You're #${r.rank} · best ${clock(r.bestS)}`;
  el.append(route, sub);
  return el;
}

function podiumLines(byId: Map<string, StationPoint>, routes: PodiumRoute[], paths: Record<string, Coords>) {
  return {
    type: 'FeatureCollection' as const,
    features: routes.flatMap((r) => {
      const coordinates = coordsFor(byId, r, paths);
      if (!coordinates) return [];
      return [
        {
          type: 'Feature' as const,
          geometry: { type: 'LineString' as const, coordinates },
          properties: { from: r.fromId, to: r.toId, rank: r.rank },
        },
      ];
    }),
  };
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

function topLines(byId: Map<string, StationPoint>, tops: PopularRoute[], paths: Record<string, Coords>) {
  return {
    type: 'FeatureCollection' as const,
    features: tops.flatMap((t) => {
      const coordinates = coordsFor(byId, t, paths);
      if (!coordinates) return [];
      return [
        {
          type: 'Feature' as const,
          geometry: { type: 'LineString' as const, coordinates },
          properties: { from: t.fromId, to: t.toId },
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
