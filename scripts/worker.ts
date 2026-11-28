/**
 * Long-running worker (the `worker` service in docker-compose.prod.yml): refreshes
 * stations from GBFS once a day. There is no ride re-sync: we keep no PubliBike tokens.
 */
import 'dotenv/config';
import { refreshStations } from '@/server/stations';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let lastStations = 0;
  for (;;) {
    try {
      if (Date.now() - lastStations > 24 * 3600_000) {
        console.log(`stations: ${await refreshStations()}`);
        lastStations = Date.now();
      }
    } catch (e) {
      console.error('worker', e);
    }
    await sleep(5 * 60_000);
  }
}

main();
