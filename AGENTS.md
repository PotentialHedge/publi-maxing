# Notes for agents

- The privacy and terms-of-use rules below (and in README, "Privacy and PubliBike's terms") are
  product requirements.
- **Read-only against PubliBike.** Only two modules talk to velospot: `src/lib/velospot-browser.ts`
  (the login, in the rider's browser) and `src/server/velospot.ts` (user id and ride history).
  Never add calls that rent, unlock, pay, or change an account. Keep only the user id from
  `getUserDetails`.
- **Never store a PubliBike token** on the server (DB, cookie, logs). The phone number and SMS
  code never reach the server. A token the browser hands over is used for one import and
  logged out, unless the rider opted in to daily sync: then their browser keeps it
  (`src/lib/velospot-browser.ts`, `src/components/AutoSync.tsx`) and `/api/sync` uses it at
  most once a day, still without storing it.
- **Privacy:** public views only show riders with `is_public`, and route boards also need
  `show_on_routes`. Other people only ever get aggregates: no individual rides, records show
  the month (not the day), per-route counts are rough, and place aggregates need at least
  `MIN_RIDERS` riders (`src/server/stats.ts`). Public profiles go through `publicView`. Never show the time of day of a ride, the weekday/hour heatmap, top stations, or
  a rider's top routes to anyone but the rider.
- Cities are GBFS regions, listed in `src/lib/cities.ts`; a ride belongs to the city of its start
  station. A city gets its own leaderboard only once `MIN_RIDERS` public riders ride there, and
  which cities a rider rides in is private (`publicView` drops the per-city ticket breakdown).
- The disclaimer banner (`src/components/Disclaimer.tsx`) stays on every page.
- Map road paths: `road_paths` holds the bike route for every ordered pair of stations within the
  same city (`src/lib/cities.ts`; ~420k rows, ~150 MB). Fill it with our own OSRM (`scripts/osrm-prepare.sh`, the `osrm` service
  in the dev compose, then `OSRM_URL=… npm run paths:precompute`), never the public router.
  Re-run after a station refresh; missing pairs are fetched once on demand.
- Migrations run as their own step (`npm run db:migrate`), never at app start.
- Design: the "evil twin" of the PubliBike app. Tokens are in `src/app/globals.css`, and
  primitives (Radix-based) are in `src/components/ui/`. Use them rather than one-off styles.
- Checks before committing: `npm run typecheck && npm run lint && npm test`.
- Git and GitHub: use `agent-git` / `agent-gh` with `AGENT_GH_OWNER=PotentialHedge`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
