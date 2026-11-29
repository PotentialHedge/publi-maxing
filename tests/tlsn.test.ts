import { beforeAll, describe, expect, it } from 'vitest';
import { findAll, plausibleToken, revealAllBut } from '@/lib/tlsn-proof';
import { openTicket, signTicket } from '@/server/crypto';
import { nextStep } from '@/server/importer';
import { ProvenSchema } from '@/server/tlsn';

beforeAll(() => {
  process.env.APP_SECRET ??= Buffer.alloc(32, 7).toString('base64');
});

const b = (s: string) => Array.from(new TextEncoder().encode(s));

describe('revealAllBut', () => {
  it('hides every copy of the token and nothing else', () => {
    const sent = b('GET /a\r\nAuthenticationToken: TOK\r\n\r\nGET /b\r\nAuthenticationToken: TOK\r\n\r\n');
    const ranges = revealAllBut(sent, b('TOK'));
    const shown = sent.map((c, i) => (ranges.some((r) => i >= r.start && i < r.end) ? c : 0));
    const text = String.fromCharCode(...shown);
    expect(text).not.toContain('TOK');
    expect(text.replaceAll('\0', '')).toBe(String.fromCharCode(...sent).replaceAll('TOK', ''));
  });
  it('reveals everything when the token is absent', () => {
    expect(revealAllBut(b('abc'), b('x'))).toEqual([{ start: 0, end: 3 }]);
  });
  it('finds each copy once, for the commitments', () => {
    expect(findAll(b('aTOKbTOKTOK'), b('TOK'))).toEqual([
      { start: 1, end: 4 },
      { start: 5, end: 8 },
      { start: 8, end: 11 },
    ]);
    expect(() => findAll(b('abc'), [])).toThrow();
  });
});

describe('plausibleToken', () => {
  it('accepts a velospot-like token and refuses what could hide a header', () => {
    expect(plausibleToken('0123456789abcdef0123456789abcdef01234567')).toBe(true);
    expect(plausibleToken('')).toBe(false);
    expect(plausibleToken('short')).toBe(false);
    expect(plausibleToken('0123456789abcdef0123\r\nX-Evil: 1')).toBe(false);
    expect(plausibleToken('a'.repeat(61))).toBe(false);
  });
});

describe('login tickets', () => {
  it('round-trips and is bound to its purpose', () => {
    const t = signTicket('4711', 60_000, 'tlsn-login');
    expect(openTicket(t, 'tlsn-login')).toBe('4711');
    expect(openTicket(t, 'other')).toBeNull();
  });
  it('rejects tampering and expiry', () => {
    const t = signTicket('4711', 60_000, 'tlsn-login');
    const [p, exp, mac] = t.split('.');
    const forged = `${Buffer.from('9999').toString('base64url')}.${exp}.${mac}`;
    expect(openTicket(forged, 'tlsn-login')).toBeNull();
    expect(openTicket(`${p}.${Number(exp) + 1}.${mac}`, 'tlsn-login')).toBeNull();
    expect(openTicket(signTicket('4711', -1, 'tlsn-login'), 'tlsn-login')).toBeNull();
    expect(openTicket('garbage', 'tlsn-login')).toBeNull();
  });
});

describe('ProvenSchema', () => {
  it('caps what the verifier may hand over', () => {
    const page = { offset: 0, limit: 100, rides: [] };
    expect(ProvenSchema.safeParse({ pbUserId: '1', pages: [page] }).success).toBe(true);
    expect(ProvenSchema.safeParse({ pbUserId: '1', pages: Array(6).fill(page) }).success).toBe(false);
    expect(ProvenSchema.safeParse({ pbUserId: '1', pages: [{ ...page, limit: 500 }] }).success).toBe(false);
    expect(ProvenSchema.safeParse({ pbUserId: '', pages: [] }).success).toBe(false);
  });
});

describe('nextStep (resuming a first import)', () => {
  const page = (offset: number, count: number, added: number) => ({ offset, limit: 100, count, added });
  it('stops at the first page with nothing new once the history is complete', () => {
    expect(nextStep(page(0, 100, 3), null)).toEqual({ more: true, nextOffset: 100, resumeAt: null });
    expect(nextStep(page(100, 100, 0), null)).toEqual({ more: false, nextOffset: 200, resumeAt: null });
  });
  it('skips ahead to where a cut-short import got to', () => {
    expect(nextStep(page(0, 100, 0), 600)).toEqual({ more: true, nextOffset: 600, resumeAt: 600 });
    expect(nextStep(page(0, 100, 5), 600)).toEqual({ more: true, nextOffset: 100, resumeAt: 600 });
  });
  it('keeps going past it, and is complete at a short page', () => {
    expect(nextStep(page(600, 100, 0), 600)).toEqual({ more: true, nextOffset: 700, resumeAt: 700 });
    expect(nextStep(page(700, 40, 40), 700)).toEqual({ more: false, nextOffset: 800, resumeAt: null });
  });
});
