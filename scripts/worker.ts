/**
 * Long-running worker (the `worker` service in docker-compose.prod.yml):
 * - refreshes stations from GBFS once a day;
 * - nightly at ~03:00 Zürich, fetches new rides for riders who opted into re-sync,
 *   one at a time with a pause between them, so we stay a polite client.
 */
import 'dotenv/config';
import { eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { unseal } from '@/server/crypto';
import { importHistory } from '@/server/importer';
import { refreshStations } from '@/server/stations';
import { VelospotError } from '@/server/velospot';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function zurichHour() {
  return Number(
    new Intl.DateTimeFormat('en', { timeZone: 'Europe/Zurich', hour: 'numeric', hourCycle: 'h23' }).format(new Date()),
  );
}

async function resyncAll() {
  const tokens = await db().select().from(schema.pbTokens).where(isNull(schema.pbTokens.invalidAt));
  console.log(`resync: ${tokens.length} riders`);
  for (const t of tokens) {
    const token = unseal(t.tokenEnc, 'pb-token');
    if (!token) continue;
    try {
      const r = await importHistory(t.riderId, token, { stopWhenKnown: true });
      console.log(`resync ${t.riderId}: +${r.added}`);
    } catch (e) {
      if (e instanceof VelospotError && e.status === 401) {
        await db()
          .update(schema.pbTokens)
          .set({ invalidAt: sql`now()` })
          .where(eq(schema.pbTokens.riderId, t.riderId));
        console.log(`resync ${t.riderId}: token expired`);
      } else console.error(`resync ${t.riderId}`, e);
    }
    await sleep(5_000);
  }
}

async function main() {
  let lastStations = 0;
  let lastResyncDay = '';
  for (;;) {
    try {
      if (Date.now() - lastStations > 24 * 3600_000) {
        console.log(`stations: ${await refreshStations()}`);
        lastStations = Date.now();
      }
      const day = new Date().toISOString().slice(0, 10);
      if (zurichHour() === 3 && lastResyncDay !== day) {
        lastResyncDay = day;
        await resyncAll();
      }
    } catch (e) {
      console.error('worker', e);
    }
    await sleep(5 * 60_000);
  }
}

main();
