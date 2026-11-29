# tlsn-verifier

The TLSNotary verifier for ride sync. It lets the rider's browser prove its PubliBike
ride history to us without our server ever seeing the PubliBike login token.

## How a proof goes

1. The browser (`src/lib/tlsn-proof.ts`, in a Web Worker) opens a WebSocket to
   `/tlsn-verifier` and starts a TLSNotary prover in **proxy mode**.
2. We open a TCP connection to `velospot.info:443` ourselves and relay the browser's TLS
   bytes. We only ever see ciphertext, so not the token.
3. Over that one TLS connection the browser sends `GET getUserDetails` and up to five
   `GET getUserRideHistory` pages. One connection means one login: the rides belong to
   the user id.
4. The browser proves what was sent and received, revealing everything except the
   `AuthenticationToken` header values. `src/check.rs` then requires that:
   - hidden bytes are only ever a token header's value (≤ 128 bytes),
   - the requests are exactly `getUserDetails` and then ride pages (`GET`, `Host:
     velospot.info`, no body, page size ≤ 100),
   - every received byte is revealed, with one response per request.
5. We take the top-level `id` from `getUserDetails` (the rest of the profile is dropped,
   never logged) and the ride pages, and POST them to the app's `/api/internal/tlsn` with
   the shared secret. The app stores rides for a known rider and returns a short-lived
   login ticket.
6. We send the app's answer back as one text frame on the same WebSocket.

The browser package is tlsn-wasm built from the same tlsn tag with
`patches/tlsn-send-requests.patch`, which adds `Prover.send_requests` (several requests on
one connection; the stock build sends one). `.github/workflows/tlsn-wasm.yml` builds and
releases it; `src/lib/tlsn-wasm.json` pins the release by sha256.

## Limits

- 180 s per proof, 16 KB relayed to velospot and 2 MB back, 30 proofs per IP per hour,
  `MAX_SESSIONS` (default 4) at once. Over the limit, the browser gets `busy` and tries
  again on its next visit.

## Run

```sh
ALLOWED_ORIGINS=http://localhost:3000 \
APP_INTERNAL_URL=http://localhost:3000 \
TLSN_SHARED_SECRET=… \
cargo run --release        # listens on 0.0.0.0:7047 (LISTEN to change)
cargo test --release       # the proof checks
```

In production it runs from `docker-compose.prod.yml` (`tlsn-verifier`), with Traefik
routing `/tlsn-verifier` on the app's host to it.

## Upgrading tlsn

Change the tag in `Cargo.toml` and `TLSN_REF` in the workflow together, check the patch
still applies (`git apply --check` in a tlsn checkout), push, and pin the new release in
`src/lib/tlsn-wasm.json`. Browser and verifier must run the same tlsn version.
