# publimaxxing — project plan

Status: **M0–M6 done and live at https://publi.potentialhedge.com (2026-11-28).** Left from M7: an end-to-end test of the real login with a fresh OTP on prod, and polish.

## 1. What it is

A website at **https://publi.potentialhedge.com** where PubliBike riders log in with their
PubliBike phone number + SMS code, agree to an import, and get their ride history pulled
into our database. Everyone (logged in or not) can then see:

- **Leaderboards**: time spent riding (and ride count) for the last day / week / month.
- **Personal stats** (`/me`): your totals, streaks, favourite stations, time-of-day /
  weekday heatmap, longest ride, e-bike vs. bike split, ranks.
- **Route duels** (`/routes`): a map of Zürich. Pick any two stations → leaderboard of the
  fastest ride between them, and of who has ridden that route most often.

It is not affiliated with PubliBike AG / Velospot. A disclaimer banner is on every page.

## 2. What I found

### Stack to copy: `PotentialHedge/acceptodds`

- Next.js 16 (App Router, standalone output), React 19, TypeScript
- Postgres 16 + Drizzle ORM / drizzle-kit migrations, Zod, SWR
- Tailwind 4, Radix primitives (`@radix-ui/react-*`), `input-otp`
- Vitest, ESLint, Prettier
- One multi-stage Dockerfile with an `app` target (standalone server) and a `tools` target
  (migrations and scripts); `docker-compose.dev.yml` and `docker-compose.prod.yml`
- Prod runs on **ben-docker-1** behind the shared Traefik (`~/proxy`, `web` network,
  Cloudflare-only origin, Origin CA cert), routed by labels; Postgres has no published port.

We'll use the same, minus Better Auth (identity comes from PubliBike's OTP, see §4) and
plus MapLibre for the map.

### PubliBike web app (`web.publibike.ch`)

- It's a Flutter web build. Its API is `https://velospot.info/customer/public/api`, and the
  endpoints we need are in the bundle:
  - `pbvsng/loginProcess`: send phone number, triggers the SMS
  - `pbvsng/resendSMSProcess`
  - `pbvsng/verifyOtpCode`: OTP → session token
  - `pbvsng/getUserRideHistory`: rides with `startStation`, `endStation`,
    `startTimestamp`, `endTimestamp` (and more, to be confirmed)
  - `pbvsng/userRidesOngoing`, `pbvsng/getUserBillingHistory` (we won't touch billing)
- The API is undocumented and unofficial. Request and response shapes, pagination, token
  lifetime and refresh still need a real login. **I'll need one OTP from you for that**
  (milestone M1).
- Fonts: **Frutiger** (Bold 700 / Roman 400) and SF Pro. Frutiger is a commercial font
  (Linotype). We can't take their font file, so we use a free font that looks like
  Frutiger (candidates: _Hind_, _Mukta_, _Istok Web_; I'll pick one next to screenshots).
- The station list and live counts are public (GBFS via sharedmobility.ch, plus the
  `pbvsng/stations` endpoint `publibike-bar` already uses).

### Terms and law (my reading, not legal advice)

The [PubliBike AGB](https://www.publibike.ch/de/agb) say:

- **Nothing about scraping, bots or automated access.** Nothing about third-party API use
  either, beyond "interfaces with selected business customers" (§3.1).
- **§3.1:** the customer account and access media are "persönlich und nicht übertragbar",
  and the customer is liable for any use of them by third parties. **This is the main
  risk.** A service that logs in for you comes close to that line. What we do about it:
  - The user logs in themselves, on our page, with their own phone. We never ask for
    anything else.
  - We **only read ride history**. No unlocking, renting, billing or account changes, ever.
    The code only contains the calls listed above.
  - **The login runs in the rider's browser** (velospot sends CORS `*`): the phone number
    and SMS code go straight to PubliBike and never reach our server. The browser hands
    our server the session token once per import; the server reads the history and logs
    the token out. **We never store a PubliBike token** (decided 2026-11-28, replacing
    the opt-in nightly re-sync). To fetch new rides, the rider logs in again.
- **§8.4:** users can see their data and withdraw consent at any time. We mirror that:
  export and full delete in `/me`.
- **Swiss data protection law (revDSG/nDSG):** publishing ride data is personal data
  processing that needs informed consent and data minimisation. Ride start/end stations
  with times can give away where someone lives or works. So:
  - Public by **opt-in nickname**, never phone numbers or real names. Phone numbers are
    never seen by our server; returning riders are recognised by PubliBike user id.
  - Public pages show only aggregates, and the date of a route record, never the time of
    day. Users can hide themselves from route boards and from all boards.
  - Consent is versioned and stored with a timestamp. We have a privacy page, and
    deleting your account deletes all your rows.
- **Brand:** we use the name only to describe what we do ("for PubliBike riders"). No
  logo, no font file, no copied assets. The brand is our own, and the disclaimer is
  always shown.
- **Remaining risk:** PubliBike can block us or ask us to stop at any time. The API may
  change without notice. If they object, we stop the importer and keep or delete the data
  as they ask. _Optional:_ a friendly heads-up email to PubliBike before launch (your call).

## 3. Design: the "evil twin"

1. **Study (M1):** screenshots of web.publibike.ch logged out and logged in (with your OTP).
   Note the layout, spacing, corner radii, iconography, the colours behind the Flutter
   theme, and the components (bottom sheet, station cards, ride list).
2. **Twin rules:** the same structure and type feel (Frutiger-like font, rounded cards,
   bold numbers), with the mood flipped:
   - **Dark first** (light theme also supported), with their brand colour pushed toward a
     more saturated, "competitive" accent.
   - Copy is cheeky and stats-obsessed ("maxxing", ranks, PRs, streaks).
   - Small visual winks (the same card shapes, the station pin silhouette), but nothing
     confusable with the real app.
3. **Components:** a small design system in `src/components/ui/` on Radix primitives
   (Tabs, ToggleGroup for the day/week/month switch, Dialog, Popover, Tooltip, Select,
   ScrollArea, Avatar), styled with Tailwind tokens (CSS variables for both themes). We
   follow web standards: semantic HTML, keyboard and screen-reader access via Radix,
   `prefers-color-scheme` and `prefers-reduced-motion`, good Core Web Vitals (server
   components, leaderboards rendered on the server, map loaded lazily).

## 4. Architecture

```
browser ──> Next.js (app)  ──> Postgres
browser ──> velospot.info (login: loginProcess, verifyOtpCode, logoutProcess)
              │  route handlers: /api/auth/verify, /api/consent, /api/me/*
              └──> velospot.info (getUserDetails, getUserRideHistory, logoutProcess with
                   the token the browser hands over; never stored)
worker (tools image) ──> GBFS station refresh
```

- **Login:** `/login` asks for a phone number, then the SMS code. The browser calls
  `loginProcess` and `verifyOtpCode` itself (`src/lib/velospot-browser.ts`). It then posts
  the token to `/api/auth/verify`, which reads the user id with `getUserDetails` (so the
  identity can't be forged). A returning rider gets new rides imported, the token logged
  out and our own session (an httpOnly cookie and a `sessions` table). A new rider goes to
  `/login/consent` (what we fetch, what becomes public) while the token waits in that
  tab's `sessionStorage`; agreeing posts it to `/api/consent`, which creates the rider,
  imports and logs it out. Cancel logs it out from the browser.
- **Import:** page through `getUserRideHistory`, upsert by PubliBike ride id (so it's
  idempotent), keep the raw JSON in `rides.raw` for re-parsing later. Rate-limited and
  serialised per user.
- **Stations:** GBFS `station_information`, refreshed daily. Ride stations are matched by
  id, with a name fallback.

### Data model (Drizzle)

| table         | key columns                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `riders`      | id, pb_user_id (unique), nickname (unique), visibility (`public`/`boards_only`/`private`), hide_from_routes, created_at  |
| `sessions`    | id, rider_id, expires_at                                                                                                 |
| `consents`    | rider_id, version, resync, granted_at, revoked_at                                                                        |
| `stations`    | id, name, lat, lon, region, raw                                                                                          |
| `rides`       | id, rider_id, pb_ride_id (unique), start_station_id, end_station_id, started_at, ended_at, duration_s, vehicle_type, raw |
| `import_runs` | rider_id, started_at, finished_at, rides_new, error                                                                      |

Indexes: `rides(started_at)`, `rides(start_station_id, end_station_id, duration_s)`,
`rides(rider_id, started_at)`. Leaderboards are plain SQL over a time window. If they
get slow we add materialised views, refreshed after imports.

**Plausibility filter** for route records: same start and end station excluded; rides
faster than about 40 km/h in a straight line or under 60 s are flagged and left off the
boards.

### Pages

| route                      | content                                                                                                                                                  | auth   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `/`                        | leaderboards: time and ride count, day/week/month toggle, your rank if logged in                                                                         | public |
| `/routes`                  | Zürich map (MapLibre plus a free vector basemap, e.g. swisstopo light or OpenFreeMap), click station A then B → fastest and most-ridden boards, swap A/B | public |
| `/u/[nickname]`            | public profile: aggregates only                                                                                                                          | public |
| `/me`                      | personal stats dashboard, fetch new rides (log in again), visibility settings, export JSON, delete account                                               | rider  |
| `/login`, `/login/consent` | OTP flow and consent                                                                                                                                     | —      |
| `/about`, `/privacy`       | disclaimer, how it works, data handling                                                                                                                  | public |
| `/healthz`                 | health check for Docker/Traefik                                                                                                                          | —      |

## 5. Deployment

- `docker-compose.prod.yml` modelled on acceptodds: `postgres`, `app` (Traefik labels
  `Host(publi.potentialhedge.com)`, security headers, Cloudflare-IP rate limit), `tools`
  (migrations and scripts), and `worker` (station refresh).
- On ben-docker-1 in `~/projects/publi-maxing`, deployed with the same commit-tagged image
  flow. A Postgres backup script copied from acceptodds' `pg-backup.sh`.
- DNS: a proxied `publi` record in the potentialhedge.com Cloudflare zone, pointing at
  ben-docker-1 (via the API token, the same way the other subdomains are set up).
- Repo: `PotentialHedge/publi-maxing` (private for now).

## 6. Milestones

| #   | deliverable                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0  | Scaffold: Next.js, Tailwind, Radix, Drizzle, dev compose, CI lint/test, disclaimer banner, empty pages                                                             |
| M1  | **Needs you:** one OTP. Document the velospot API (`docs/velospot-api.md`) and save anonymised fixtures. Design study screenshots, then the token and font choice. |
| M2  | Login → consent → import, sessions, rides in the DB, delete and export                                                                                             |
| M3  | Leaderboards (`/`), public profiles                                                                                                                                |
| M4  | `/me` stats dashboard                                                                                                                                              |
| M5  | `/routes` map and route duels                                                                                                                                      |
| M6  | Prod compose, Traefik, DNS, backups, deployed at publi.potentialhedge.com                                                                                          |
| M7  | Polish: empty states, seeded demo data for dev, accessibility pass, unit tests for parsing, plausibility and leaderboard SQL                                       |

## 7. Decisions (agreed 2026-11-28)

1. **Name:** publimaxxing.
2. **Visibility:** opt-in, with the box ticked by default on the consent screen.
3. **Re-sync:** none. One import per login; we never store a PubliBike token (changed
   2026-11-28 from "nightly re-sync opt-in").
4. **No** heads-up email to PubliBike.
5. **Region:** Zürich only for now.
