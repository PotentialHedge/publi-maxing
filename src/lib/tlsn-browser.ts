/**
 * The rider's side of TLSNotary sync, on the main thread: runs proofs in a Web Worker
 * (`tlsn-worker.ts`, see `tlsn-proof.ts` for what a proof is) and walks the ride history
 * page by page until the server has caught up. The PubliBike login never leaves the device.
 */
import type { Answer, ProofError } from './tlsn-proof';

export type { Answer, ProofError } from './tlsn-proof';
export const PAGE = 100;

/** The WASM needs threads (SharedArrayBuffer), so the page must be cross-origin isolated. */
export function tlsnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.crossOriginIsolated === true &&
    typeof WebAssembly === 'object' &&
    typeof Worker === 'function'
  );
}

function verifierUrl(): string {
  const custom = document.querySelector<HTMLMetaElement>('meta[name="tlsn-verifier"]')?.content;
  if (custom) return custom;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/tlsn-verifier`;
}

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, (a: Answer) => void>();

function getWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL('./tlsn-worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<{ id: number; answer: Answer }>) => {
    pending.get(e.data.id)?.(e.data.answer);
    pending.delete(e.data.id);
  };
  w.onerror = () => {
    for (const done of pending.values()) done({ ok: false, error: 'failed' });
    pending.clear();
    worker = null;
  };
  worker = w;
  return w;
}

/**
 * One proof: getUserDetails, then `pages` pages of ride history from `offset`, all on
 * one TLS connection. Never throws; errors come back as `{ ok: false }`.
 */
export function proveRides(token: string, offset: number, pages: number): Promise<Answer> {
  if (!tlsnSupported()) return Promise.resolve({ ok: false, error: 'unsupported' });
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage({ id, token, offset, pages, url: verifierUrl() });
  });
}

export type HistoryResult =
  | {
      ok: true;
      ticket: string;
      known: boolean;
      added: number;
      /** Not caught up yet: prove again from `nextOffset` (a later proof failed, or `maxProofs`). */
      more: boolean;
      nextOffset: number;
      /** Their whole history is on our side. */
      complete: boolean;
    }
  | { ok: false; error: ProofError };

/**
 * Proves pages until the server says it has caught up (or `maxProofs`). The first proof
 * (`firstPages` pages, default `pagesPerProof`) also logs the browser in: its ticket
 * comes back in `ticket`.
 */
export async function proveHistory(
  token: string,
  opts: {
    pagesPerProof: number;
    maxProofs: number;
    firstPages?: number;
    startOffset?: number;
    onProgress?: (added: number) => void;
  },
): Promise<HistoryResult> {
  let offset = opts.startOffset ?? 0;
  let added = 0;
  let ticket = '';
  let known = false;
  let more = false;
  let complete = false;
  for (let i = 0; i < opts.maxProofs; i++) {
    const a = await proveRides(token, offset, i === 0 ? (opts.firstPages ?? opts.pagesPerProof) : opts.pagesPerProof);
    if (!a.ok) {
      if (i === 0) return a;
      more = true;
      break;
    }
    ticket ||= a.result.ticket;
    known = a.result.known;
    added += a.result.added;
    complete = a.result.complete;
    more = a.result.known && a.result.more;
    opts.onProgress?.(added);
    if (!more) break;
    offset = a.result.nextOffset;
  }
  return { ok: true, ticket, known, added, more, nextOffset: offset, complete };
}

export function proofErrorText(e: ProofError): string {
  switch (e) {
    case 'unsupported':
      return 'This browser can’t run the proof. Use a recent Chrome, Firefox, Safari or Edge.';
    case 'expired':
      return 'PubliBike no longer accepts this login. Log in again.';
    case 'busy':
      return 'Lots of people are syncing right now. Try again in a minute.';
    case 'network':
      return 'Could not reach our server. Check your connection and try again.';
    default:
      return 'The proof did not work out. Try again in a moment.';
  }
}

// Dev only: lets a test drive a proof from the console (`await __tlsn.proveRides(token, 0, 1)`).
if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined')
  (window as unknown as { __tlsn: unknown }).__tlsn = { proveRides, tlsnSupported };
