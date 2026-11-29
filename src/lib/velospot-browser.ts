/**
 * The PubliBike login, run in the rider's browser (velospot sends CORS `*`), so the phone
 * number and the SMS code never reach our server. Only the resulting session token is
 * handed to our server, once per import, and the server logs it out straight after,
 * unless the rider opted in to daily sync: then this browser keeps the token (localStorage,
 * never our server) and hands it over again at most once a day (`AutoSync`).
 * Like `src/server/velospot.ts`: login and logout only, nothing that rents, unlocks,
 * pays or changes an account.
 */
const BASE = 'https://velospot.info/customer/public/api/pbvsng';

/** Between the SMS code and the consent screen the token waits here, in this tab only. */
const TOKEN_KEY = 'pm_pb_token';
/** Set with the held token when the rider ticked "keep me synced" on the login screen. */
const KEEP_KEY = 'pm_pb_keep';
/** Daily sync, opted in: `{ token, last }` in this browser only. */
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

export function holdToken(token: string, keep: boolean) {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    if (keep) sessionStorage.setItem(KEEP_KEY, '1');
    else sessionStorage.removeItem(KEEP_KEY);
  } catch {}
}

/** Whether the held token should be kept for daily sync. */
export function heldKeep(): boolean {
  try {
    return sessionStorage.getItem(KEEP_KEY) === '1';
  } catch {
    return false;
  }
}

export function heldToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Forgets the held token, for when the server has already logged it out. */
export function forgetHeldToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(KEEP_KEY);
  } catch {}
}

/** Forgets the held token and logs it out at PubliBike, so a half-finished login is useless. */
export async function dropHeldToken() {
  const t = heldToken();
  forgetHeldToken();
  if (t) await logout(t);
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

export function markSynced() {
  const s = syncState();
  if (!s) return;
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...s, last: Date.now() } satisfies Sync));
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
