/** Google encoded polylines (precision 5, about 1 m) and Douglas–Peucker simplification. */
export type LonLat = [number, number];

export function encodePolyline(coords: LonLat[]): string {
  let out = '';
  let plat = 0;
  let plon = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    out += String.fromCharCode(n + 63);
  };
  for (const [lon, lat] of coords) {
    const la = Math.round(lat * 1e5);
    const lo = Math.round(lon * 1e5);
    enc(la - plat);
    enc(lo - plon);
    plat = la;
    plon = lo;
  }
  return out;
}

export function decodePolyline(s: string): LonLat[] {
  const out: LonLat[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const dec = () => {
    let shift = 0;
    let res = 0;
    let b: number;
    do {
      b = s.charCodeAt(i++) - 63;
      res |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return res & 1 ? ~(res >> 1) : res >> 1;
  };
  while (i < s.length) {
    lat += dec();
    lon += dec();
    out.push([lon / 1e5, lat / 1e5]);
  }
  return out;
}

/** Drops points that are within `toleranceM` metres of the simplified line. */
export function simplify(coords: LonLat[], toleranceM = 3): LonLat[] {
  if (coords.length < 3) return coords;
  const kx = 111_320 * Math.cos((coords[0][1] * Math.PI) / 180);
  const ky = 110_540;
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack: [number, number][] = [[0, coords.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = coords[a][0] * kx;
    const ay = coords[a][1] * ky;
    const dx = coords[b][0] * kx - ax;
    const dy = coords[b][1] * ky - ay;
    const len2 = dx * dx + dy * dy;
    let worst = -1;
    let worstD = 0;
    for (let i = a + 1; i < b; i++) {
      const px = coords[i][0] * kx - ax;
      const py = coords[i][1] * ky - ay;
      const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst > 0 && worstD > toleranceM) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return coords.filter((_, i) => keep[i]);
}
