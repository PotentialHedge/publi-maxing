import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

function secret(): Buffer {
  const s = process.env.APP_SECRET;
  if (!s) throw new Error('APP_SECRET is not set');
  const key = Buffer.from(s, 'base64');
  if (key.length < 32) throw new Error('APP_SECRET must be at least 32 bytes, base64');
  return key;
}

function subkey(purpose: string): Buffer {
  return createHmac('sha256', secret()).update(purpose).digest();
}

/** AES-256-GCM, output `iv.tag.ciphertext` in base64url. */
export function seal(plain: string, purpose = 'seal'): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', subkey(purpose), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.');
}

export function unseal(sealed: string, purpose = 'seal'): string | null {
  try {
    const [iv, tag, ct] = sealed.split('.').map((p) => Buffer.from(p, 'base64url'));
    const d = createDecipheriv('aes-256-gcm', subkey(purpose), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function sha256(s: string): string {
  return createHash('sha256').update(s).digest('base64url');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Short-lived, tamper-proof `payload.expiry.mac` (base64url), for `purpose` only. */
export function signTicket(payload: string, ttlMs: number, purpose: string): string {
  const body = `${Buffer.from(payload).toString('base64url')}.${Date.now() + ttlMs}`;
  return `${body}.${createHmac('sha256', subkey(purpose)).update(body).digest('base64url')}`;
}

/** The payload of a valid, unexpired ticket, else null. */
export function openTicket(ticket: string, purpose: string): string | null {
  const parts = ticket.split('.');
  if (parts.length !== 3) return null;
  const [p, exp, mac] = parts;
  const want = createHmac('sha256', subkey(purpose)).update(`${p}.${exp}`).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  if (!(Number(exp) > Date.now())) return null;
  return Buffer.from(p, 'base64url').toString('utf8');
}
