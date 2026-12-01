/** When zoomed in, a bubble over each station: how many e-bikes and bikes stand there now. */
import type { ExpressionSpecification, Map as MlMap } from 'maplibre-gl';
import type { Live } from '@/server/live';
import type { StationPoint } from '@/server/stats';

/** The counts show from this zoom on. */
export const LIVE_ZOOM = 13.8;

/** One bubble per station the feed knows: e-bikes and bikes standing there now. */
export function liveGeojson(stations: StationPoint[], live: Live | null) {
  return {
    type: 'FeatureCollection' as const,
    features: stations.flatMap((s) => {
      const counts = live?.stations[s.id];
      if (!counts) return [];
      const [bikes, ebikes] = counts;
      return [
        {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
          properties: { bikes, ebikes },
        },
      ];
    }),
  };
}

const BOLT = 'M10 2L3 13.5H8L6 22L13.5 9.5H8.5L11 2Z';

/**
 * The lightning bolt in front of the e-bike count, the height of a capital. Crossed out, it
 * marks the count of normal bikes: a slash with a gap in the bubble colour around it.
 */
function drawBolt(color: string, crossed?: { gap: string }): ImageData {
  const c = document.createElement('canvas');
  c.width = 68;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.scale(4, 4);
  g.fillStyle = color;
  g.fill(new Path2D(BOLT));
  if (crossed) {
    g.lineCap = 'round';
    for (const [stroke, w] of [
      [crossed.gap, 4.4],
      [color, 2],
    ] as const) {
      g.strokeStyle = stroke;
      g.lineWidth = w;
      g.stroke(new Path2D('M2 3L15 21'));
    }
  }
  return g.getImageData(0, 0, c.width, c.height);
}

// The bubble, drawn at 4x: a rounded box with a little tail pointing down at the station.
const R = 8; // corner radius
const TAIL = 7; // tail height, and half its width
const BW = 48;
const BH = 32 + TAIL;
function drawBubble(fill: string, edge: string): ImageData {
  const c = document.createElement('canvas');
  c.width = BW * 4;
  c.height = BH * 4;
  const g = c.getContext('2d')!;
  g.scale(4, 4);
  const [l, t, r, b, mid] = [1, 1, BW - 1, BH - TAIL - 1, BW / 2];
  g.beginPath();
  g.moveTo(l + R, t);
  g.arcTo(r, t, r, b, R);
  g.arcTo(r, b, l, b, R);
  g.lineTo(mid + TAIL, b);
  g.lineTo(mid, b + TAIL);
  g.lineTo(mid - TAIL, b);
  g.arcTo(l, b, l, t, R);
  g.arcTo(l, t, r, t, R);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = 1;
  g.stroke();
  return g.getImageData(0, 0, c.width, c.height);
}

/** The bubble's text: ⚡ e-bikes, then (unless hidden) crossed-out ⚡ normal bikes. */
export function liveText(showManual: boolean) {
  const count = (icon: string, prop: string) => [
    ['image', icon],
    { 'vertical-align': 'center' },
    ' ',
    {},
    ['to-string', ['get', prop]],
    {},
  ];
  return [
    'format',
    ...count('pm-bolt', 'ebikes'),
    ...(showManual ? ['   ', {}, ...count('pm-nobolt', 'bikes')] : []),
  ] as unknown as ExpressionSpecification;
}

/** Adds the bike counts above the station dots. Call on every style load. */
export function addLiveLayer(
  m: MlMap,
  data: ReturnType<typeof liveGeojson>,
  color: { ebike: string; bike: string; ink: string; fill: string; edge: string },
  showManual: boolean,
) {
  const add = (id: string, img: ImageData, opts: Parameters<MlMap['addImage']>[2] = {}) => {
    // A style switch can keep the old theme's images.
    if (m.hasImage(id)) m.removeImage(id);
    m.addImage(id, img, { pixelRatio: 4, ...opts });
  };
  add('pm-bolt', drawBolt(color.ebike));
  add('pm-nobolt', drawBolt(color.bike, { gap: color.fill }));
  // Stretch the sides and the middle of the box, never the corners or the tail.
  const px = (n: number) => n * 4;
  add('pm-bubble', drawBubble(color.fill, color.edge), {
    stretchX: [
      [px(R), px(BW / 2 - TAIL)],
      [px(BW / 2 + TAIL), px(BW - R)],
    ],
    stretchY: [[px(R), px(BH - TAIL - R)]],
    content: [px(6), px(4), px(BW - 6), px(BH - TAIL - 4)],
  });
  m.addSource('live', { type: 'geojson', data });
  m.addLayer({
    id: 'live',
    type: 'symbol',
    source: 'live',
    minzoom: LIVE_ZOOM,
    layout: {
      'icon-image': 'pm-bubble',
      'icon-text-fit': 'both',
      'text-anchor': 'bottom',
      // The bubble wraps the text, its tail below it: lift the text so the tail tip meets the dot.
      'text-offset': [0, -1.3],
      'text-size': 13,
      'text-field': liveText(showManual),
      // Crowded spots: some bubbles give way, the closer you zoom the more show.
      'symbol-sort-key': ['-', ['+', ['get', 'bikes'], ['get', 'ebikes']]],
    },
    paint: { 'text-color': color.ink },
  });
}
