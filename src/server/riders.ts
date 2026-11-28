import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { randomToken, seal } from './crypto';
import { importHistory } from './importer';
import { logout } from './velospot';

export const CONSENT_VERSION = 1;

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

export async function latestConsent(riderId: string) {
  const [c] = await db()
    .select()
    .from(schema.consents)
    .where(eq(schema.consents.riderId, riderId))
    .orderBy(desc(schema.consents.grantedAt))
    .limit(1);
  return c ?? null;
}

export async function hasResyncToken(riderId: string) {
  const [t] = await db()
    .select({ r: schema.pbTokens.riderId })
    .from(schema.pbTokens)
    .where(eq(schema.pbTokens.riderId, riderId));
  return Boolean(t);
}

/**
 * After an import: keep the token (sealed) when the rider opted into re-sync,
 * otherwise log it out at velospot so it is useless.
 */
export async function keepOrDropToken(riderId: string, token: string, resync: boolean) {
  if (resync) {
    await db()
      .insert(schema.pbTokens)
      .values({ riderId, tokenEnc: seal(token, 'pb-token') })
      .onConflictDoUpdate({
        target: schema.pbTokens.riderId,
        set: { tokenEnc: seal(token, 'pb-token'), updatedAt: sql`now()`, invalidAt: null },
      });
  } else {
    await db().delete(schema.pbTokens).where(eq(schema.pbTokens.riderId, riderId));
    await logout(token);
  }
}

export async function createRider(input: {
  pbUserId: string;
  phoneHash: string;
  nickname: string;
  isPublic: boolean;
  resync: boolean;
}) {
  const id = randomToken(12);
  await db().transaction(async (tx) => {
    await tx.insert(schema.riders).values({
      id,
      pbUserId: input.pbUserId,
      phoneHash: input.phoneHash,
      nickname: input.nickname,
      isPublic: input.isPublic,
    });
    await tx
      .insert(schema.consents)
      .values({ riderId: id, version: CONSENT_VERSION, isPublic: input.isPublic, resync: input.resync });
  });
  return id;
}

export async function importAndSettle(riderId: string, token: string, resync: boolean, full: boolean) {
  try {
    return await importHistory(riderId, token, { stopWhenKnown: !full });
  } finally {
    await keepOrDropToken(riderId, token, resync);
  }
}

export async function riderByPbId(pbUserId: string) {
  const [r] = await db().select().from(schema.riders).where(eq(schema.riders.pbUserId, pbUserId));
  return r ?? null;
}
