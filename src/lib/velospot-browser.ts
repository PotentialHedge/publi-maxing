/**
 * The PubliBike login, run in the rider's browser (velospot sends CORS `*`), so the phone
 * number, the SMS code and the resulting login token never reach our server. Rides reach
 * us as TLSNotary proofs made in this browser (`src/lib/tlsn-browser.ts`), with the token
 * hidden. This browser keeps the token (localStorage) so `AutoSync` can prove new rides
 * once a day. It is logged out at PubliBike only when the rider logs out, switches sync
 * off or deletes their account.
 * Login and logout only here: nothing that rents, unlocks, pays or changes an account.
 */
const BASE = 'https://velospot.info/customer/public/api/pbvsng';

/** Between the SMS code and the consent screen the token waits here, in this tab only. */
const TOKEN_KEY = 'pm_pb_token';
/** Daily sync: `{ token, last }`, in this browser only. */
const SYNC_KEY = 'pm_pb_sync';
/** A sync is always due this long after the last one (and `markSynced` retries count back from it). */
export const SYNC_EVERY_MS = 24 * 3600_000;
/** Sync days start at 04:00 local time, so a late ride home still belongs to the evening before. */
const DAY_STARTS_H = 4;
/** But never sooner than this after the last sync, so a visit just either side of 04:00 syncs once. */
const SYNC_MIN_GAP_MS = 3 * 3600_000;

/**
 * Whether a visit at `now` should sync, after the last at `last`: on the first visit of
 * each new (local) day, so a ride yesterday evening shows up this morning, not 24 hours
 * after the last sync.
 */
export function syncDue(last: number, now = Date.now()): boolean {
  if (now - last >= SYNC_EVERY_MS) return true;
  if (now - last < SYNC_MIN_GAP_MS) return false;
  const day = (t: number) => new Date(t - DAY_STARTS_H * 3600_000).toDateString();
  return day(now) !== day(last);
}

export class VelospotError extends Error {
  /** `status` is the HTTP status, 0 when PubliBike could not be reached at all. */
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call(path: string, init: { body?: unknown; token?: string } = {}): Promise<unknown> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  if (init.token) headers.AuthenticationToken = init.token;
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers,
    body: init.body ? JSON.stringify(init.body) : undefined,
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  }).catch((e: unknown) => {
    throw new VelospotError(`velospot ${path}: ${(e as Error).name}`, 0);
  });
  const text = await res.text();
  if (!res.ok) throw new VelospotError(`velospot ${path}: ${res.status}`, res.status);
  return text ? JSON.parse(text) : null;
}

function str(v: unknown, key: string): string {
  const s = (v as Record<string, unknown> | null)?.[key];
  if (typeof s !== 'string' || !s) throw new VelospotError(`velospot: no ${key}`, 502);
  return s;
}

/** Texts the login code. `phoneNumber` is E.164. */
export async function startLogin(phoneNumber: string): Promise<string> {
  return str(await call('/loginProcess', { body: { phoneNumber } }), 'loginToken');
}

export async function verifyOtp(loginToken: string, otpCode: number): Promise<string> {
  return str(await call('/verifyOtpCode', { body: { otpCode, loginToken } }), 'authenticationToken');
}

export async function logout(token: string): Promise<void> {
  await call('/logoutProcess', { token }).catch(() => {});
}

type Pending = { token: string; ticket: string };

/** Between the SMS code and the consent screen the login waits here, in this tab only. */
export function holdLogin(p: Pending) {
  try {
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify(p));
  } catch {}
}

export function heldLogin(): Pending | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as Partial<Pending> | null;
    return typeof v?.token === 'string' && typeof v.ticket === 'string' ? { token: v.token, ticket: v.ticket } : null;
  } catch {
    return null;
  }
}

/** Forgets the held login (it is kept for sync now, or not wanted). */
export function forgetHeldLogin() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {}
}

type Sync = { token: string; last: number };
export function syncState(): Sync | null {
  try {
    const v = JSON.parse(localStorage.getItem(SYNC_KEY) ?? 'null') as Partial<Sync> | null;
    return typeof v?.token === 'string' && typeof v.last === 'number' ? { token: v.token, last: v.last } : null;
  } catch {
    return null;
  }
}

/**
 * Keeps the token for daily sync. PubliBike logins last a long time, so riders stay
 * logged in until they log out here (or switch sync off) themselves.
 */
export function keepForSync(token: string) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ token, last: Date.now() } satisfies Sync));
  } catch {}
}

/** `retryIn`: sync again on a visit after this long instead of tomorrow (still catching up). */
export function markSynced(retryIn = SYNC_EVERY_MS) {
  const s = syncState();
  if (!s) return;
  try {
    const last = Date.now() - SYNC_EVERY_MS + retryIn;
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...s, last } satisfies Sync));
  } catch {}
}

/** Forgets the kept token, for when PubliBike no longer accepts it. */
export function forgetSync() {
  try {
    localStorage.removeItem(SYNC_KEY);
  } catch {}
}

/** Stops daily sync: forgets the kept token and logs it out at PubliBike. */
export async function stopSync() {
  const s = syncState();
  forgetSync();
  if (s) await logout(s.token);
}
