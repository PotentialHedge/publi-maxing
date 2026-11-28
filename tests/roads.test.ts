import { afterEach, describe, expect, it, vi } from 'vitest';
import { osrmRoute, roadPathRow } from '@/server/roads';

const a = { lat: 47.37, lon: 8.54 };
const b = { lat: 47.38, lon: 8.55 };

function answer(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('osrmRoute', () => {
  it('returns the route', async () => {
    answer(200, {
      code: 'Ok',
      routes: [
        {
          distance: 1234.4,
          duration: 300.6,
          geometry: {
            coordinates: [
              [8.54, 47.37],
              [8.55, 47.38],
            ],
          },
        },
      ],
    });
    expect(await osrmRoute('http://osrm', a, b)).toMatchObject({ distanceM: 1234, durationS: 301 });
  });

  it('returns null when there is no route, so it gets cached', async () => {
    answer(400, { code: 'NoRoute' });
    expect(await osrmRoute('http://osrm', a, b)).toBeNull();
  });

  it('throws on transient failures, so nothing is cached', async () => {
    answer(429, { code: 'TooBig' });
    await expect(osrmRoute('http://osrm', a, b)).rejects.toThrow();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Bad gateway', { status: 502 })),
    );
    await expect(osrmRoute('http://osrm', a, b)).rejects.toThrow();
  });
});

describe('roadPathRow', () => {
  it('stores "no route" as a row with null columns', () => {
    expect(roadPathRow('1', '2', null)).toEqual({
      fromId: '1',
      toId: '2',
      polyline: null,
      distanceM: null,
      durationS: null,
    });
  });
});
