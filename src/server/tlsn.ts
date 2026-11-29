/**
 * The app's side of TLSNotary sync. The verifier service (services/tlsn-verifier) has
 * checked a proof from the rider's browser and hands us what it proved: the PubliBike
 * user id and some pages of ride history. Our server never sees the PubliBike token.
 *
 * Every proof also gets a short-lived login ticket back, which the browser trades for a
 * session (`/api/auth/ticket`) or, for a new rider, for an account (`/api/consent`).
 */
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { openTicket, signTicket } from './crypto';
import { rateLimited } from './http';
import { importPages } from './importer';
import { riderByPbId } from './riders';

const TICKET_PURPOSE = 'tlsn-login';
const TICKET_TTL_MS = 15 * 60_000;

export const ProvenSchema = z.object({
  pbUserId: z.string().min(1).max(64),
  pages: z
    .array(
      z.object({
        offset: z.number().int().min(0),
        limit: z.number().int().min(1).max(100),
        rides: z.array(z.unknown()).max(100),
      }),
    )
    .max(5),
});
export type Proven = z.infer<typeof ProvenSchema>;

export type ProofResult = {
  ticket: string;
  /** Whether this PubliBike account already has a rider here (and so got its rides stored). */
  known: boolean;
  added: number;
  seen: number;
  more: boolean;
  nextOffset: number;
  /** Their whole history is here (false while the first import is still going). */
  complete: boolean;
};

/** Only the verifier service knows this secret. */
export function fromVerifier(req: Request): boolean {
  const want = process.env.TLSN_SHARED_SECRET;
  const got = req.headers.get('x-tlsn-secret');
  if (!want || want.length < 32 || !got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * A rider who agreed gets the proven rides stored. Someone new gets nothing stored, only
 * a ticket for the consent screen: nothing is imported before they agree.
 */
export async function acceptProof(p: Proven): Promise<ProofResult> {
  const ticket = signTicket(p.pbUserId, TICKET_TTL_MS, TICKET_PURPOSE);
  const rider = await riderByPbId(p.pbUserId);
  const none = { added: 0, seen: 0, more: false, nextOffset: 0, complete: false };
  if (!rider) return { ticket, known: false, ...none };
  // A full first import is ~10 proofs; more than this in an hour is someone looping.
  if (rateLimited(`tlsn:${rider.id}`, 60, 60 * 60_000)) return { ticket, known: true, ...none };
  return { ticket, known: true, ...(await importPages(rider.id, p.pages)) };
}

/** The PubliBike user id a ticket was issued for, if it is valid. */
export function ticketUser(ticket: unknown): string | null {
  return typeof ticket === 'string' && ticket.length < 300 ? openTicket(ticket, TICKET_PURPOSE) : null;
}
