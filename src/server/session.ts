import { and, eq, gt, sql } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { db, schema } from '@/db';
import { randomToken, seal, sha256, unseal } from './crypto';

const SESSION_COOKIE = 'pm_session';
const PENDING_COOKIE = 'pm_pending';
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

/**
 * Between the SMS code and the consent screen: who logged in and their velospot token,
 * sealed in a short-lived cookie so nothing is stored before the rider agrees.
 */
export type Pending =
  | { step: 'otp'; loginToken: string; phoneHash: string; exp: number }
  | { step: 'consent'; token: string; pbUserId: string; phoneHash: string; exp: number };

export async function setPending(p: Pending) {
  (await cookies()).set(PENDING_COOKIE, seal(JSON.stringify(p), 'pending'), {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.max(0, Math.floor((p.exp - Date.now()) / 1000)),
  });
}

export async function getPending(): Promise<Pending | null> {
  const v = (await cookies()).get(PENDING_COOKIE)?.value;
  const s = v ? unseal(v, 'pending') : null;
  if (!s) return null;
  const p = JSON.parse(s) as Pending;
  return p.exp > Date.now() ? p : null;
}

export async function clearPending() {
  (await cookies()).delete(PENDING_COOKIE);
}
