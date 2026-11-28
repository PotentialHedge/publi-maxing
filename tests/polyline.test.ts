import { describe, expect, it } from 'vitest';
import { decodePolyline, encodePolyline, simplify, type LonLat } from '@/lib/polyline';

describe('polyline', () => {
  it('round-trips at 1e-5 precision', () => {
    const c: LonLat[] = [
      [8.50762, 47.40829],
      [8.5076, 47.40828],
      [8.54801, 47.37641],
      [-0.12345, -51.5],
    ];
    expect(decodePolyline(encodePolyline(c))).toEqual(c);
  });
  it('matches the reference encoding', () => {
    // Example from Google's polyline docs (lat, lng order inside the encoding).
    const c: LonLat[] = [
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ];
    expect(encodePolyline(c)).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  });
  it('simplify drops collinear points and keeps corners', () => {
    const c: LonLat[] = [
      [8.5, 47.3],
      [8.501, 47.3],
      [8.502, 47.3],
      [8.502, 47.301],
    ];
    expect(simplify(c)).toEqual([
      [8.5, 47.3],
      [8.502, 47.3],
      [8.502, 47.301],
    ]);
  });
});
