# publimaxxing

PubliBike leaderboards, a route map and personal stats for every PubliBike/velospot town, at
https://publi.potentialhedge.com.

**Unofficial. Not affiliated with PubliBike AG or Velospot.**

Riders log in with their PubliBike phone number and the SMS code PubliBike sends them.
After an explicit consent screen, we import their ride history (read-only) and then:

- `/`: leaderboards for time riding and number of rides, over a day, week, month or all time, for all of
  Switzerland or one city (a city gets a board once `MIN_RIDERS` public riders ride there; riders default
  to the city they ride in most)
- `/map`: a map of one city (picked with `?city=`, else where you ride most, else Zürich). Pick two stations to see the fastest riders between them and who rides that route most
- `/me`: personal stats (totals, streaks, monthly chart, weekday × hour heatmap, top routes with your rank on each), settings, export and delete
- `/u/<nickname>`: public profile (aggregates only)
- `/wrapped`: "your year on Publi", a 9:16 story of the rider's year (time, distance, rides, streak, rank,
  fastest route, longest ride, money saved, overdraft fees) that the browser renders to an MP4 to share.
  Logged out, it plays an example. English, German and Swiss German (the EN / DE / CH switch in the footer)

See [docs/velospot-api.md](docs/velospot-api.md) for the PubliBike API we call.

## Privacy and PubliBike's terms

- **Read-only.** We only read a rider's user id and ride history. No renting, unlocking,
  billing or account changes, ever.
- **The login never leaves the rider's device.** The phone number, SMS code and PubliBike
  token stay in the browser. Rides reach us as [TLSNotary](https://tlsnotary.org) proofs:
  the browser talks TLS to velospot.info through our verifier (`services/tlsn-verifier`),
  which only relays the encrypted bytes, then proves what PubliBike answered with the
  `AuthenticationToken` header hidden. The verifier checks that only the allowed read-only
  GETs went out and hands the user id and rides to the app (`/api/internal/tlsn`).
- **Daily sync is on by default.** The browser keeps the token (localStorage) and `AutoSync`
  proves new rides on the first visit of each day (days start at 04:00, at least 3 hours
  apart). Riders can untick it at login; logging
  out, deleting the account or switching sync off on `/me` logs the token out at PubliBike.
- **Opt-in, by nickname.** Public pages show nicknames and aggregates only, never names or
  phone numbers. Route records show the month, never the day or time; per-route ride counts are rough and
  only shown on routes at least three riders share. Riders can hide from
  route boards or from all boards, export their data and delete everything from `/me`.
- **Consent** is versioned and stored with a timestamp.
- **Brand:** the PubliBike name is used only to say which service this works with. No
  logo, font or other assets are copied, and the disclaimer is on every page.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · Radix primitives ·
Postgres 16 + Drizzle · MapLibre + OpenFreeMap tiles · Vitest · TLSNotary (Rust verifier,
patched `tlsn-wasm` in the browser). Deployed with Docker Compose behind a reverse proxy.

The site is cross-origin isolated (COOP/COEP in `next.config.ts`): the TLSNotary WASM needs
threads. Anything cross-origin it loads must come with CORS.

## Develop

```sh
cp .env.example .env            # then set APP_SECRET: openssl rand -base64 32
docker compose -f docker-compose.dev.yml up -d   # Postgres on 127.0.0.1:55452
npm install
npm run db:migrate
npm run stations:refresh        # GBFS station list
npm run db:seed-demo -- 25      # optional: fake public riders
docker compose -f docker-compose.dev.yml --profile sync up -d tlsn-verifier   # ride sync
npm run dev
```

`npm run dev`/`build` fetch the pinned `tlsn-wasm` build into `public/tlsn` first
(`scripts/tlsn-wasm-fetch.mjs`, checked against `src/lib/tlsn-wasm.json`). To change it:
edit the patch or tag, let the `tlsn-wasm` workflow publish a release, then pin its tag
and sha256. See `services/tlsn-verifier/README.md`.

`npm run import:file -- rides.json <nickname> --public` loads a saved
`getUserRideHistory` dump as a rider (dev only).

Checks: `npm run typecheck && npm run lint && npm test`.

After changing `src/db/schema.ts`: `npm run db:generate` and commit the new migration.

## Deploy

`docker-compose.prod.yml` runs Postgres, the app, a worker (daily station refresh) and a
`tools` image for migrations and scripts. It expects a Traefik reverse proxy on an
external `web` network; adjust the labels for your own setup.

```sh
scripts/init-env-production.sh   # first time: .env.production with generated secrets
export GIT_COMMIT=$(git rev-parse --short HEAD)
docker compose -f docker-compose.prod.yml --env-file .env.production --profile tools build
docker compose -f docker-compose.prod.yml --env-file .env.production up -d postgres
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm tools
docker compose -f docker-compose.prod.yml --env-file .env.production up -d app worker tlsn-verifier
```

The verifier is routed at `/tlsn-verifier` on the app's host (WebSocket; Cloudflare passes
those through). It needs outbound access to velospot.info:443.

Backups: `scripts/pg-backup.sh`, from cron (local dumps, optionally off site with restic).
