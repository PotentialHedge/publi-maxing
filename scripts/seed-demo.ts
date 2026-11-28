/**
 * Dev only: fake public riders so the boards and maps have something to show.
 * Rides are random trips between real Zürich stations at plausible speeds.
 *   npm run db:seed-demo -- [riders=25]
 */
import 'dotenv/config';
import { eq, like } from 'drizzle-orm';
import { db, pool, schema } from '@/db';
import { phoneHash } from '@/server/crypto';
import { storeRides } from '@/server/importer';
import { createRider } from '@/server/riders';
import { stationIndex } from '@/server/stations';
import { randomNickname } from '@/lib/nickname';
import type { VelospotRide } from '@/server/velospot';
import { haversineM } from '@/lib/geo';

function zurichLocal(d: Date) {
  const p = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Zurich',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(d);
  return p.replace('T', ' ');
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('dev only');
  const n = Number(process.argv[2] ?? 25);
  await db().delete(schema.riders).where(like(schema.riders.pbUserId, 'demo:%'));
  const st = await stationIndex();
  const zh = [...st.byId.values()].filter((s) => s.name.endsWith('- Zürich'));
  // A handful of hubs make routes overlap, so route duels have competition.
  const hubs = zh
    .filter((s) => /Bahnhof|Central|ETH|Bellevue|Stauffacher|Paradeplatz|Hardbrücke|Oerlikon/.test(s.name))
    .slice(0, 14);
  const pickNear = (from: { lat: number; lon: number }) => {
    const near = zh.filter((s) => {
      const d = haversineM(from.lat, from.lon, s.lat, s.lon);
      return d > 400 && d < 4000;
    });
    return near[Math.floor(Math.random() * near.length)];
  };
  for (let i = 0; i < n; i++) {
    const nickname = `${randomNickname()}`;
    const id = await createRider({
      pbUserId: `demo:${i}`,
      phoneHash: phoneHash(`demo:${i}`),
      nickname,
      isPublic: Math.random() > 0.15,
      resync: false,
    });
    const rides: VelospotRide[] = [];
    const count = Math.floor(Math.random() ** 2 * 300) + 5;
    const speed = 13 + Math.random() * 9; // km/h, straight line
    for (let k = 0; k < count; k++) {
      const a =
        Math.random() < 0.5 ? hubs[Math.floor(Math.random() * hubs.length)] : zh[Math.floor(Math.random() * zh.length)];
      const b = Math.random() < 0.4 ? hubs[Math.floor(Math.random() * hubs.length)] : pickNear(a);
      if (!a || !b || a.id === b.id) continue;
      const dist = haversineM(a.lat, a.lon, b.lat, b.lon);
      const dur = Math.round((dist / 1000 / (speed * (0.8 + Math.random() * 0.4))) * 3600) + 30;
      const start = new Date(Date.now() - Math.random() ** 1.5 * 200 * 86400_000);
      start.setHours(6 + Math.floor(Math.random() * 16));
      rides.push({
        id: `demo-${i}-${k}`,
        startDate: zurichLocal(start),
        endDate: zurichLocal(new Date(start.getTime() + dur * 1000)),
        startStation: a.name,
        endStation: b.name,
        endStationId: b.id,
        status: 'completed',
        vehicleType: Math.random() < 0.85 ? 2 : 1,
      });
    }
    const added = await storeRides(id, rides, st);
    await db().update(schema.riders).set({ lastImportAt: new Date() }).where(eq(schema.riders.id, id));
    console.log(`${nickname}: ${added} rides`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool().end());
