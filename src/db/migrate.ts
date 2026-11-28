import 'dotenv/config';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb, createPool } from './index';

/** Migrations run as their own step (the `tools` image), never at app start. */
async function main() {
  const pool = createPool();
  await migrate(createDb(pool), { migrationsFolder: 'drizzle' });
  await pool.end();
  console.log('migrations applied');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
