# TLSNotary prototype: sync without our server seeing the token

Question: can the rider's browser prove its velospot ride history to our server, so the
server can trust the rides but never sees the PubliBike token?

This crate runs a TLSNotary prover (the browser's job) and verifier (our server's job) in
one process, against the real `velospot.info`, and prints what the verifier saw, how long
it took and how much traffic went between the two. Read-only calls only. Pinned to
`tlsn` `v0.1.0-beta.1` (2026-11-14); first written against `v0.1.0-alpha.15` (May 2026).

```sh
cargo run --release -- --mode proxy                     # GET /session, no token
cargo run --release -- --mode proxy --path /stations    # a 440 KB public response
PB_TOKEN=… cargo run --release -- --mode proxy --page 100   # your own getUserDetails + rides
cargo test --release                                    # the hiding logic
```

With `PB_TOKEN`, the verifier sees the requests with every copy of the token blanked out,
only `"id":…` from `getUserDetails` (name, email, phone hidden) and the ride page in full.
Both requests go over one TLS connection, so the rides are tied to that user id.

## Two modes

- **MPC:** browser and server run the TLS client jointly; the server never touches the
  connection. Sizes must be fixed up front.
- **Proxy:** our server relays the encrypted traffic to velospot.info (it opens that
  connection itself) and the browser proves in zero knowledge what it decrypted. The
  server only ever sees ciphertext of the request, so not the token, and can't be fooled
  about the response because it saw velospot's bytes arrive itself.

## Results (Apple M1, native, prover and verifier on the same machine)

Each run twice, back to back; the numbers matched. "Up" is prover → verifier, the
direction that would be a phone's upload.

| run                                | alpha.15: time, up / down | beta.1: time, up / down |
| ---------------------------------- | ------------------------- | ----------------------- |
| proxy, `/session` (55 B)           | 0.2 s, 0.5 / 1.0 MB       | 0.2 s, 1.3 / 0.1 MB     |
| proxy, `/stations` (440 KB)        | 2.4 s, 1.0 / 1.5 MB       | 2.3 s, 1.7 / 0.7 MB     |
| MPC, `/session`, 1 KB sent         | 0.3 s, 30 / 3.3 MB        | 0.3 s, 29 / 0.5 MB      |
| MPC, `/session`, 4 KB sent         | 0.5 s, 62 / 3.4 MB        | 0.3 s, 61 / 0.7 MB      |
| MPC, `/session`, 16 KB sent        | fails (mux stream limit)  | 0.7 s, 188 / 1.6 MB     |
| MPC, `/stations`, 1 KB sent        | 2.4 s, 31 / 3.3 MB        | 2.3 s, 30 / 0.5 MB      |
| proxy, `/stations`: peak memory    | 220 MB                    | 140 MB                  |

- velospot.info speaks TLS 1.2 with `ECDHE-RSA-AES128-GCM-SHA256`, which tlsn supports.
- MPC costs ~30 MB of upload per KB of request, almost all of it fixed, whatever the
  response size. Too much for a phone on mobile data, every day. The beta mostly cuts
  the verifier → prover side and no longer fails at 16 KB sent.
- Proxy is ~1.5–2.5 MB in total and grows gently with the response: 440 KB (≈ ten pages
  of 100 rides) in 2.3 s. The beta shifts a bit more of it to upload (1.3–1.7 MB) but
  needs a third less memory, which matters more in a phone browser.
  **Proxy mode on beta.1 is the one to use.**
- Not measured yet: a real token (needs a PubliBike login), real network latency between
  a phone and our server, and the WASM build in a phone browser (expect several times
  slower than native).

## What the browser version needs

- `crates/wasm` from the tlsn repo. npm has `tlsn-wasm` up to alpha.15, not the beta yet,
  so we build beta.1 ourselves in CI (`.github/workflows/tlsn-wasm.yml`, pinned nightly and
  wasm-pack; the package is a workflow artifact). Result: `tlsn_wasm_bg.wasm` is 12.6 MB,
  3.4 MB gzipped, 2.4 MB brotli, so load it only for riders who opted in. It needs nightly Rust,
  `wasm-pack` ≥ 0.14, threads via `SharedArrayBuffer`. That means the page running it must
  be **cross-origin isolated** (`Cross-Origin-Opener-Policy: same-origin`,
  `Cross-Origin-Embedder-Policy: require-corp`). Doing that site-wide could break map
  tiles and other cross-origin loads, so the sync would run on its own isolated page
  (e.g. `/sync`, opened in the background or as a worker host).
- A verifier service next to the Next.js app (this crate's `verifier()` behind a
  WebSocket), which also opens the TCP connection to velospot.info. It hands the revealed
  rides to the existing importer (`storeRides`).
- The browser keeps the token (as with today's opt-in sync) and never sends it to us.

## Security notes

- Proxy mode relies on our server's own connection to velospot.info being honest (our
  DNS, our network). The rider can't tamper with it.
- The verifier must check the server name (`velospot.info`), that the revealed requests
  are exactly the allowed read-only `GET`s, and parse rides only from the revealed bytes.
- tlsn is pre-1.0; pin it and expect API changes (alpha.15 → beta.1 was small: transcript
  accessors now take the expected length, and sessions take a `SessionConfig`).
