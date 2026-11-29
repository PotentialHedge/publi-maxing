/**
 * The PubliBike login, run in the rider's browser (velospot sends CORS `*`), so the phone
 * number, the SMS code and the resulting login token never reach our server. Rides reach
 * us as TLSNotary proofs made in this browser (`src/lib/tlsn-browser.ts`), with the token
 * hidden. With daily sync (on by default) this browser keeps the token (localStorage) so
 * `AutoSync` can prove new rides once a day; otherwise it logs it out after the import.
 * Login and logout only here: nothing that rents, unlocks, pays or changes an account.
 */
const BASE = 'https://velospot.info/customer/public/api/pbvsng';

/** Between the SMS code and the consent screen the token waits here, in this tab only. */
const TOKEN_KEY = 'pm_pb_token';
/** Daily sync: `{ token, last }`, in this browser only. */
const SYNC_KEY = 'pm_pb_sync';
/** At most one sync a day. */
export const SYNC_EVERY_MS = 24 * 3600_000;

export class VelospotError extends Error {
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

type Pending = { token: string; keep: boolean; ticket: string };

/** Between the SMS code and the consent screen the login waits here, in this tab only. */
export function holdLogin(p: Pending) {
  try {
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify(p));
  } catch {}
}

export function heldLogin(): Pending | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as Partial<Pending> | null;
    return typeof v?.token === 'string' && typeof v.ticket === 'string'
      ? { token: v.token, keep: v.keep !== false, ticket: v.ticket }
      : null;
  } catch {
    return null;
  }
}

/** Forgets the held login (it is now kept for sync, or already logged out). */
export function forgetHeldLogin() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {}
}

/** Forgets the held login and logs it out at PubliBike, so a half-finished login is useless. */
export async function dropHeldLogin() {
  const p = heldLogin();
  forgetHeldLogin();
  if (p) await logout(p.token);
}

/**
 * After an import: keep the token for daily sync, or log it out at PubliBike (and with it
 * any login this browser kept before: unticking "Keep me synced" means no sync here).
 */
export async function settle(token: string, keep: boolean) {
  if (keep) return keepForSync(token);
  await logout(token);
  await stopSync();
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

/** Keeps the token for daily sync, just after an import with it. An older kept token is logged out. */
export async function keepForSync(token: string) {
  const old = syncState();
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ token, last: Date.now() } satisfies Sync));
  } catch {
    // No storage (private window): nothing kept, so nothing may stay logged in.
    await logout(token);
    return;
  }
  if (old && old.token !== token) await logout(old.token);
}

/** `retryIn`: sync again on a visit after this long instead of a day (still catching up). */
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
