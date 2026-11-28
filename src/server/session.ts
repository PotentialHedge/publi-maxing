import { and, eq, gt, sql } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { db, schema } from '@/db';
import { randomToken, sha256 } from './crypto';

const SESSION_COOKIE = 'pm_session';
const SESSION_DAYS = 90;
const secure = process.env.NODE_ENV === 'production';

export async function createSession(riderId: string) {
  const raw = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db()
    .insert(schema.sessions)
    .values({ idHash: sha256(raw), riderId, expiresAt });
  (await cookies()).set(SESSION_COOKIE, raw, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw)
    await db()
      .delete(schema.sessions)
      .where(eq(schema.sessions.idHash, sha256(raw)));
  jar.delete(SESSION_COOKIE);
}

export type Rider = typeof schema.riders.$inferSelect;

/** The logged-in rider, or null. Cached per request. */
export const currentRider = cache(async (): Promise<Rider | null> => {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const rows = await db()
    .select({ rider: schema.riders })
    .from(schema.sessions)
    .innerJoin(schema.riders, eq(schema.riders.id, schema.sessions.riderId))
    .where(and(eq(schema.sessions.idHash, sha256(raw)), gt(schema.sessions.expiresAt, sql`now()`)))
    .limit(1);
  return rows[0]?.rider ?? null;
});
