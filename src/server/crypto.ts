import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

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

export function phoneHash(e164: string): string {
  return createHmac('sha256', subkey('phone')).update(e164).digest('base64url');
}

export function sha256(s: string): string {
  return createHash('sha256').update(s).digest('base64url');
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}
