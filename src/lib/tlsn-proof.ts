/**
 * One TLSNotary proof of the rider's PubliBike rides. Runs in a Web Worker
 * (`tlsn-worker.ts`): the WASM blocks on Atomics.wait, which the main thread forbids.
 *
 * The browser talks TLS to velospot.info itself, through our verifier service, which
 * only relays the encrypted bytes (proxy mode). Afterwards it proves what PubliBike
 * answered and reveals everything except the `AuthenticationToken` header, so our
 * server can trust the rides without ever seeing the token. It also commits to a blinded
 * hash of each hidden token, one blinder for all, so the verifier can tell that every
 * request used the same login (and the rides belong to the user id) without learning it. The verifier hands the
 * proven user id and rides to the app and sends the app's answer back on the same socket.
 *
 * Read-only: only `getUserDetails` and `getUserRideHistory` (the verifier refuses
 * anything else). The WASM (~2.5 MB compressed) loads only when a proof runs.
 */
import type { ProofResult } from '@/server/tlsn';
import pin from './tlsn-wasm.json';

export type ProofError =
  'unsupported' | 'expired' | 'busy' | 'rejected' | 'upstream' | 'failed' | 'timeout' | 'network';
export type Answer = { ok: true; result: ProofResult } | { ok: false; error: ProofError };

const HOST = 'velospot.info';
const BASE = '/customer/public/api/pbvsng';
export const PAGE = 100;

/** What we use of the tlsn-wasm module (public/tlsn/<tag>, from scripts/tlsn-wasm-fetch.mjs). */
type TlsnModule = {
  default: (opts?: unknown) => Promise<unknown>;
  initialize: (logging: unknown, threads: number) => Promise<void>;
  Prover: new (config: unknown) => TlsnProver;
};
type TlsnProver = {
  setup(io: IoChannel): Promise<void>;
  send_requests(r: { requests: unknown[] }): Promise<{ responses: { status: number }[] }>;
  transcript(): { sent: number[]; recv: number[] };
  reveal(
    r: {
      sent: { start: number; end: number }[];
      recv: { start: number; end: number }[];
      server_identity: boolean;
    },
    commit?: { sent: CommitRange[]; recv: CommitRange[] },
  ): Promise<unknown>;
  finish(): Promise<void>;
  free(): void;
};
type CommitRange = { start: number; end: number; algorithm: 'SHA256' };
type IoChannel = {
  read(): Promise<Uint8Array | null>;
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  unread(data: Uint8Array): void;
};

let loading: Promise<TlsnModule> | null = null;

function load(): Promise<TlsnModule> {
  loading ??= (async () => {
    const mod = (await import(
      /* webpackIgnore: true */ `${self.location.origin}/tlsn/${pin.tag}/tlsn_wasm.js`
    )) as TlsnModule;
    await mod.default();
    const threads = Math.max(2, Math.min(navigator.hardwareConcurrency || 4, 8));
    await mod.initialize({ level: 'Warn', crate_filters: undefined, span_events: undefined }, threads);
    return mod;
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

/**
 * The verifier socket as the IoChannel tlsn-wasm wants. Binary frames carry the
 * protocol; the one text frame at the end is the verifier's answer.
 */
class SocketIo implements IoChannel {
  private queue: Uint8Array[] = [];
  private waiting: ((v: Uint8Array | null) => void)[] = [];
  private ended = false;
  readonly answer: Promise<string>;

  constructor(private ws: WebSocket) {
    ws.binaryType = 'arraybuffer';
    let gotAnswer: (s: string) => void;
    let noAnswer: (e: Error) => void;
    this.answer = new Promise((res, rej) => ((gotAnswer = res), (noAnswer = rej)));
    this.answer.catch(() => {});
    ws.onmessage = (e) => {
      if (typeof e.data === 'string') return gotAnswer(e.data);
      const chunk = new Uint8Array(e.data as ArrayBuffer);
      const w = this.waiting.shift();
      if (w) w(chunk);
      else this.queue.push(chunk);
    };
    ws.onclose = () => {
      this.ended = true;
      for (const w of this.waiting.splice(0)) w(null);
      noAnswer(new Error('verifier closed'));
    };
  }

  read(): Promise<Uint8Array | null> {
    const next = this.queue.shift();
    if (next) return Promise.resolve(next);
    if (this.ended) return Promise.resolve(null);
    return new Promise((res) => this.waiting.push(res));
  }

  async write(data: Uint8Array): Promise<void> {
    if (this.ws.readyState !== WebSocket.OPEN) throw new Error('verifier socket closed');
    // The data may live in shared WASM memory, which WebSocket.send refuses: copy it.
    const copy = new Uint8Array(data.length);
    copy.set(data);
    this.ws.send(copy);
    while (this.ws.bufferedAmount > 4 << 20) await new Promise((r) => setTimeout(r, 10));
  }

  // The socket stays open for the answer; `finish()` hands it back to us.
  async close(): Promise<void> {}

  unread(data: Uint8Array): void {
    if (data.length) this.queue.unshift(data);
  }
}

function open(url: string): Promise<WebSocket> {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url);
    ws.onopen = () => res(ws);
    ws.onerror = () => rej(new Error('cannot reach the verifier'));
  });
}

const enc = new TextEncoder();
const bytes = (s: string) => Array.from(enc.encode(s));

function request(path: string, token: string, last: boolean) {
  return {
    uri: `${BASE}${path}`,
    method: 'GET',
    headers: new Map([
      ['Host', bytes(HOST)],
      ['Accept', bytes('application/json')],
      // Plain bytes, so the verifier can read the proven responses.
      ['Accept-Encoding', bytes('identity')],
      ['AuthenticationToken', bytes(token)],
      ['Connection', bytes(last ? 'close' : 'keep-alive')],
    ]),
    body: undefined,
  };
}

type Range = { start: number; end: number };

/** Every occurrence of `needle` in `hay`, not overlapping. */
export function findAll(hay: number[], needle: number[]): Range[] {
  if (needle.length === 0) throw new Error('empty needle');
  const out: Range[] = [];
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    out.push({ start: i, end: i + needle.length });
    i += needle.length - 1;
  }
  return out;
}

/** `0..len` minus the (sorted, disjoint) `hidden` ranges. */
export function complement(len: number, hidden: Range[]): Range[] {
  const out: Range[] = [];
  let at = 0;
  for (const h of hidden) {
    if (h.start > at) out.push({ start: at, end: h.start });
    at = h.end;
  }
  if (at < len) out.push({ start: at, end: len });
  return out;
}

/** `0..len` minus every occurrence of `needle`. */
export function revealAllBut(hay: number[], needle: number[]): Range[] {
  return complement(hay.length, findAll(hay, needle));
}

/** What a velospot token looks like (40 characters today); the verifier allows 20 to 60. */
export function plausibleToken(token: string): boolean {
  return /^[A-Za-z0-9._~+/=-]{20,60}$/.test(token);
}

/**
 * One proof: getUserDetails, then `pages` pages of ride history from `offset`, all on
 * one TLS connection. Never throws; errors come back as `{ ok: false }`.
 */
export async function runProof(token: string, offset: number, pages: number, url: string): Promise<Answer> {
  if (!self.crossOriginIsolated) return { ok: false, error: 'unsupported' };
  // Anything else could not be a header value we may hide; PubliBike would refuse it anyway.
  if (!plausibleToken(token)) return { ok: false, error: 'expired' };
  let ws: WebSocket | null = null;
  let prover: TlsnProver | null = null;
  try {
    const tlsn = await load();
    ws = await open(url);
    const io = new SocketIo(ws);
    prover = new tlsn.Prover({
      server_name: HOST,
      mode: 'Proxy',
      max_sent_data: 16 * 1024,
      max_sent_records: undefined,
      max_recv_data_online: undefined,
      max_recv_data: 2 * 1024 * 1024,
      max_recv_records_online: undefined,
      defer_decryption_from_start: undefined,
      network: 'Bandwidth',
      client_auth: undefined,
      root_certs: undefined,
    });
    // Busy or refused: the verifier answers straight away and closes.
    const early = io.answer.then((a) => JSON.parse(a) as Answer);
    const setup = prover.setup(io);
    const first = await Promise.race([setup.then(() => null), early]);
    if (first) return first;

    const requests = [request('/getUserDetails', token, pages === 0)];
    for (let i = 0; i < pages; i++)
      requests.push(
        request(
          `/getUserRideHistory?paginationOffset=${offset + i * PAGE}&paginationLimit=${PAGE}`,
          token,
          i === pages - 1,
        ),
      );
    await prover.send_requests({ requests });
    const t = prover.transcript();
    const hidden = findAll(t.sent, bytes(token));
    await prover.reveal(
      { sent: complement(t.sent.length, hidden), recv: [{ start: 0, end: t.recv.length }], server_identity: true },
      { sent: hidden.map((h) => ({ ...h, algorithm: 'SHA256' as const })), recv: [] },
    );
    await prover.finish();
    return JSON.parse(await io.answer) as Answer;
  } catch (e) {
    console.warn('tlsn proof failed', e);
    return { ok: false, error: ws ? 'failed' : 'network' };
  } finally {
    try {
      prover?.free();
    } catch {}
    ws?.close();
  }
}
