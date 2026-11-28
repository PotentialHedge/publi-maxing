/**
 * The PubliBike login, run in the rider's browser (velospot sends CORS `*`), so the phone
 * number and the SMS code never reach our server. Only the resulting session token is
 * handed to our server, once per import, and the server logs it out straight after.
 * Like `src/server/velospot.ts`: login and logout only, nothing that rents, unlocks,
 * pays or changes an account.
 */
const BASE = 'https://velospot.info/customer/public/api/pbvsng';

/** Between the SMS code and the consent screen the token waits here, in this tab only. */
const TOKEN_KEY = 'pm_pb_token';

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

export function holdToken(token: string) {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {}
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
  } catch {}
}

/** Forgets the held token and logs it out at PubliBike, so a half-finished login is useless. */
export async function dropHeldToken() {
  const t = heldToken();
  forgetHeldToken();
  if (t) await logout(t);
}
