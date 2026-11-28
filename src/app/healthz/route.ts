import { sql } from 'drizzle-orm';
import { db } from '@/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db().execute(sql`select 1`);
    return new Response('ok');
  } catch {
    return new Response('db down', { status: 503 });
  }
}
