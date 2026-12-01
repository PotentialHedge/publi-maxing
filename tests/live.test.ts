import { describe, expect, it } from 'vitest';
import { liveGeojson } from '@/app/map/liveBikes';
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
  it('one bubble per station with counts, none for unknown stations', () => {
    const st = ['1', '2'].map((id) => ({ id, name: id, lat: 47.37, lon: 8.54, rides: 0 }));
    const f = liveGeojson(st, { at: 0, stale: false, stations: { '1': [1, 2] } }).features;
    expect(f.map((x) => x.properties)).toEqual([{ bikes: 1, ebikes: 2 }]);
  });
});
