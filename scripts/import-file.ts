/**
 * Dev helper: import a saved getUserRideHistory dump (a JSON array) as a rider.
 *   npm run import:file -- <rides.json> <nickname> [--public]
 * Refuses to run against production (NODE_ENV=production).
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { pool } from '@/db';
import { phoneHash } from '@/server/crypto';
import { storeRides } from '@/server/importer';
import { createRider, riderByPbId } from '@/server/riders';
import { stationIndex } from '@/server/stations';
import { RideSchema } from '@/server/velospot';

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('dev only');
  const [file, nickname] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (!file || !nickname) throw new Error('usage: import:file <rides.json> <nickname> [--public]');
  const rides = (JSON.parse(readFileSync(file, 'utf8')) as unknown[]).map((r) => RideSchema.parse(r));
  const pbUserId = `file:${nickname}`;
  const existing = await riderByPbId(pbUserId);
  const id =
    existing?.id ??
    (await createRider({
      pbUserId,
      phoneHash: phoneHash(pbUserId),
      nickname,
      isPublic: process.argv.includes('--public'),
      resync: false,
    }));
  const added = await storeRides(id, rides, await stationIndex());
  console.log(`${nickname}: ${added} new of ${rides.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool().end());
