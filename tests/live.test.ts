import { describe, expect, it } from 'vitest';
import { liveGeojson, ringOffsets } from '@/app/map/liveBikes';
import { parseStatus } from '@/server/live';

const type = (vehicle_type_id: string, count: number) => ({ vehicle_type_id, count });

describe('live bikes', () => {
  it('counts bikes and e-bikes, without scooters', () => {
    const body = {
      data: {
        stations: [
          {
            station_id: '1',
            vehicle_types_available: [
              type('mbike', 2),
              type('hbike', 1),
              type('cargo', 1),
              type('ebike', 5),
              type('escooter', 9),
            ],
          },
        ],
      },
    };
    expect(parseStatus(body)).toEqual({ '1': [4, 5] });
  });
  it('places exactly n bikes, none on top of each other', () => {
    for (const n of [0, 1, 7, 8, 46]) {
      const p = ringOffsets(n);
      expect(p).toHaveLength(n);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < i; j++) expect(Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1])).toBeGreaterThan(10.9);
    }
  });
  it('draws one feature per bike, and none for unknown stations', () => {
    const st = ['1', '2'].map((id) => ({ id, name: id, lat: 47.37, lon: 8.54, rides: 0 }));
    const f = liveGeojson(st, { at: 0, stale: false, stations: { '1': [1, 2] } }).features;
    expect(f.map((x) => x.properties.icon)).toEqual(['pm-ebike', 'pm-ebike', 'pm-bike']);
  });
});
