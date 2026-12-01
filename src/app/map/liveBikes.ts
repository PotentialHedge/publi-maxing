/** The little bikes around each station when zoomed in: one per bike standing there now. */
import type { Map as MlMap } from 'maplibre-gl';
import type { Live } from '@/server/live';
import type { StationPoint } from '@/server/stats';

/** Bikes show from this zoom on. */
export const LIVE_ZOOM = 13.8;

// Rings around the station, in pixels at icon size 1: they scale with the icon, so zoomed-out
// bikes can be bigger than life without piling up.
const FIRST_RING = 40;
const RING_GAP = 27;
const BIKE = 34;

/** Where `n` bikes stand around a station: [right, down] offsets, inner ring first. */
export function ringOffsets(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let ring = 0; out.length < n; ring++) {
    const r = FIRST_RING + ring * RING_GAP;
    const here = Math.min(Math.floor((2 * Math.PI * r) / BIKE), n - out.length);
    for (let i = 0; i < here; i++) {
      const a = (2 * Math.PI * i) / here;
      out.push([r * Math.sin(a), -r * Math.cos(a)]);
    }
  }
  return out;
}

export function liveGeojson(stations: StationPoint[], live: Live | null) {
  return {
    type: 'FeatureCollection' as const,
    features: stations.flatMap((s) => {
      const [bikes, ebikes] = live?.stations[s.id] ?? [0, 0];
      return ringOffsets(bikes + ebikes).map((offset, i) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
        properties: { offset, icon: i < ebikes ? 'pm-ebike' : 'pm-bike' },
      }));
    }),
  };
}

/** Our own little step-through bike, side on, drawn at 4x so it stays sharp up close. */
function drawBike(frame: string, ink: string, halo: string, electric: boolean): ImageData {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.scale(4, 4);
  g.lineCap = g.lineJoin = 'round';
  const stroke = (color: string, w: number, d: string) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke(new Path2D(d));
  };
  const wheels = 'M12 16a5 5 0 1 1-10 0a5 5 0 1 1 10 0M30 16a5 5 0 1 1-10 0a5 5 0 1 1 10 0';
  const frameD = 'M7 16L11 8M7 16H14M11 10L14 16M14 16Q18 14 23 7M22 4L25 16';
  const trim = 'M8.5 6.5H13M11 8V6.5M22 4H19.5M22 4L24 3.5M23.5 8H28V5';
  for (const d of [wheels, frameD, trim]) stroke(halo, 4.2, d);
  stroke(ink, 1.6, wheels);
  stroke(frame, 2.2, frameD);
  stroke(ink, 1.5, trim);
  if (electric) {
    // The battery behind the seat tube.
    g.fillStyle = frame;
    g.fillRect(3.5, 8.5, 6, 2.6);
    g.fill(new Path2D('M17.5 1L13.5 6H16L15 10L19.5 4.5H17Z'));
  }
  return g.getImageData(0, 0, c.width, c.height);
}

/** Adds the bikes under the station dots. Call on every style load. */
export function addLiveLayer(
  m: MlMap,
  data: ReturnType<typeof liveGeojson>,
  color: { bike: string; ebike: string; ink: string; halo: string },
) {
  for (const [id, img] of [
    ['pm-bike', drawBike(color.bike, color.ink, color.halo, false)],
    ['pm-ebike', drawBike(color.ebike, color.ink, color.halo, true)],
  ] as const)
    // A style switch can keep the old theme's images.
    if (m.hasImage(id)) m.updateImage(id, img);
    else m.addImage(id, img, { pixelRatio: 4 });
  m.addSource('live', { type: 'geojson', data });
  m.addLayer({
    id: 'live',
    type: 'symbol',
    source: 'live',
    minzoom: LIVE_ZOOM,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-offset': ['get', 'offset'],
      'icon-size': ['interpolate', ['exponential', 1.6], ['zoom'], 14, 0.3, 18, 1.6],
    },
  });
}
