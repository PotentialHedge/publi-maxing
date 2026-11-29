/// <reference lib="webworker" />
/**
 * Web Worker that runs TLSNotary proofs (`tlsn-proof.ts`). The WASM needs to block on
 * Atomics.wait, which only workers may do. One proof at a time, in message order.
 */
import { runProof } from './tlsn-proof';

type Job = { id: number; token: string; offset: number; pages: number; url: string };

let queue: Promise<unknown> = Promise.resolve();

self.onmessage = (e: MessageEvent<Job>) => {
  const { id, token, offset, pages, url } = e.data;
  queue = queue.then(async () => {
    const answer = await runProof(token, offset, pages, url);
    self.postMessage({ id, answer });
  });
};
