import { and, eq, ne, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { randomToken } from './crypto';

/**
 * 2: the login runs in the browser and we never keep a PubliBike token (no re-sync).
 * 3: rides come in TLSNotary proofs from the browser, which keeps the login for daily sync;
 *    our server never sees the token.
 */
export const CONSENT_VERSION = 3;

export async function nicknameTaken(nickname: string, exceptRider?: string) {
  const rows = await db()
    .select({ id: schema.riders.id })
    .from(schema.riders)
    .where(
      and(
        sql`lower(${schema.riders.nickname}) = lower(${nickname})`,
        exceptRider ? ne(schema.riders.id, exceptRider) : undefined,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function createRider(input: { pbUserId: string; nickname: string; isPublic: boolean }) {
  const id = randomToken(12);
  await db().transaction(async (tx) => {
    await tx.insert(schema.riders).values({
      id,
      pbUserId: input.pbUserId,
      nickname: input.nickname,
      isPublic: input.isPublic,
    });
    await tx.insert(schema.consents).values({ riderId: id, version: CONSENT_VERSION, isPublic: input.isPublic });
  });
  return id;
}

export async function riderByPbId(pbUserId: string) {
  const [r] = await db().select().from(schema.riders).where(eq(schema.riders.pbUserId, pbUserId));
  return r ?? null;
}
