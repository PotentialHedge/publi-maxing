import { Pool } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;

export function createPool(url = process.env.DATABASE_URL): Pool {
  if (!url) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');
  return new Pool({ connectionString: url, max: Number(process.env.PGPOOL_MAX ?? 10) });
}

export function createDb(pool: Pool): Db {
  return drizzle(pool, { schema });
}

// One pool per server process. In dev, Next reloads modules, so keep it on globalThis.
const g = globalThis as unknown as { __pmPool?: Pool; __pmDb?: Db };

export function db(): Db {
  if (!g.__pmDb) {
    g.__pmPool = createPool();
    g.__pmDb = createDb(g.__pmPool);
  }
  return g.__pmDb;
}

export function pool(): Pool {
  db();
  return g.__pmPool!;
}

export { schema };
