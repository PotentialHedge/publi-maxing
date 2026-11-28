# publimaxing

PubliBike leaderboards, route duels and personal stats for Zürich, at
https://publi.potentialhedge.com.

**Unofficial. Not affiliated with PubliBike AG or Velospot.**

Riders log in with their PubliBike phone number and the SMS code PubliBike sends them.
After an explicit consent screen, we import their ride history (read-only) and then:

- `/`: leaderboards for time riding and number of rides, over a day, week, month or all time
- `/routes`: a map of Zürich. Pick two stations to see the fastest riders between them and who rides that route most
- `/me`: personal stats (totals, streaks, monthly chart, weekday × hour heatmap, top routes with your rank on each), settings, export and delete
- `/u/<nickname>`: public profile (aggregates only)

See [PLAN.md](PLAN.md) for the reasoning, including the terms-of-use and privacy notes, and
[docs/velospot-api.md](docs/velospot-api.md) for the PubliBike API we call.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · Radix primitives ·
Postgres 16 + Drizzle · MapLibre + OpenFreeMap tiles · Vitest. Deployed with Docker
Compose on ben-docker-1 behind the shared Traefik and Cloudflare, like acceptodds.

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

On ben-docker-1, in `~/projects/publi-maxing` (a clone of this repo):

```sh
git pull
scripts/init-env-production.sh   # first time only
export GIT_COMMIT=$(git rev-parse --short HEAD)
docker compose -f docker-compose.prod.yml --env-file .env.production --profile tools build
docker compose -f docker-compose.prod.yml --env-file .env.production up -d postgres
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm tools
docker compose -f docker-compose.prod.yml --env-file .env.production up -d app worker
```

DNS: `publi.potentialhedge.com` is a proxied A record to the server in Cloudflare. The
zone's SSL mode is "Full".

Backups: `scripts/pg-backup.sh` (hourly from cron, same as acceptodds).
