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

See [docs/velospot-api.md](docs/velospot-api.md) for the PubliBike API we call.

## Privacy and PubliBike's terms

- **Read-only.** We only read a rider's user id and ride history. No renting, unlocking,
  billing or account changes, ever.
- **The login runs in the rider's browser.** The phone number and SMS code go straight to
  PubliBike and never reach our server. The browser hands the server the session token for
  one import; the server reads the history and logs the token out. No PubliBike token is
  ever stored on the server.
- **Daily sync is opt-in.** A rider who ticks "Keep me synced" has their browser keep the
  token (localStorage) instead of logging it out; `AutoSync` hands it to `/api/sync` at most
  once a day on a visit (the server enforces the gap too). Logging out, deleting the account
  or switching sync off on `/me` logs it out at PubliBike.
- **Opt-in, by nickname.** Public pages show nicknames and aggregates only, never names or
  phone numbers. Route records show the month, never the day or time; per-route ride counts are rough and
  only shown on routes at least three riders share. Riders can hide from
  route boards or from all boards, export their data and delete everything from `/me`.
- **Consent** is versioned and stored with a timestamp.
- **Brand:** the PubliBike name is used only to say which service this works with. No
  logo, font or other assets are copied, and the disclaimer is on every page.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · Radix primitives ·
Postgres 16 + Drizzle · MapLibre + OpenFreeMap tiles · Vitest. Deployed with Docker
Compose behind a reverse proxy.

## Develop

```sh
cp .env.example .env            # then set APP_SECRET: openssl rand -base64 32
docker compose -f docker-compose.dev.yml up -d   # Postgres on 127.0.0.1:55452
npm install
npm run db:migrate
npm run stations:refresh        # GBFS station list
npm run db:seed-demo -- 25      # optional: fake public riders
npm run dev
```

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
docker compose -f docker-compose.prod.yml --env-file .env.production up -d app worker
```

Backups: `scripts/pg-backup.sh`, from cron (local dumps, optionally off site with restic).
