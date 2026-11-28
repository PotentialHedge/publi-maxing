import 'dotenv/config';
import { pool } from '@/db';
import { refreshStations } from '@/server/stations';

refreshStations()
  .then((n) => console.log(`${n} stations`))
  .finally(() => pool().end());
