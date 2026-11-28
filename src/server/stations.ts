import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema, type Db } from '@/db';
import { indexStations, type StationIndex } from './parse';

export const ZURICH_REGION = '36';
const GBFS = 'https://sharedmobility.ch/v2/gbfs/velospot/station_information';

const Gbfs = z.object({
  data: z.object({
    stations: z.array(
      z.object({
        station_id: z.string(),
        name: z.union([z.string(), z.array(z.object({ text: z.string() }))]),
        lat: z.number(),
        lon: z.number(),
        region_id: z.string().nullish(),
      }),
    ),
  }),
});

/** Upserts every velospot station from GBFS. Returns how many. */
export async function refreshStations(d: Db = db()): Promise<number> {
  const contact = process.env.GBFS_CONTACT_EMAIL;
  if (!contact) throw new Error('Set GBFS_CONTACT_EMAIL: sharedmobility.ch requires a contact address.');
  const res = await fetch(GBFS, {
    headers: { Authorization: contact },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GBFS ${res.status}`);
  const list = Gbfs.parse(await res.json()).data.stations.map((s) => ({
    id: s.station_id,
    name: typeof s.name === 'string' ? s.name : (s.name[0]?.text ?? s.station_id),
    lat: s.lat,
    lon: s.lon,
    regionId: s.region_id ?? null,
  }));
  for (let i = 0; i < list.length; i += 500) {
    await d
      .insert(schema.stations)
      .values(list.slice(i, i + 500))
      .onConflictDoUpdate({
        target: schema.stations.id,
        set: {
          name: sql`excluded.name`,
          lat: sql`excluded.lat`,
          lon: sql`excluded.lon`,
          regionId: sql`excluded.region_id`,
          updatedAt: sql`now()`,
        },
      });
  }
  return list.length;
}

export async function stationIndex(d: Db = db()): Promise<StationIndex> {
  let rows = await d.select().from(schema.stations);
  if (rows.length === 0) {
    await refreshStations(d);
    rows = await d.select().from(schema.stations);
  }
  return indexStations(rows);
}
