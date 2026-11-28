# Notes for agents

- Read PLAN.md first: the privacy and terms-of-use rules there are product requirements.
- **Read-only against PubliBike.** `src/server/velospot.ts` is the only module that talks
  to velospot. Never add calls that rent, unlock, pay, or change an account. Keep only
  the user id from `getUserDetails`.
- **Privacy:** public views only show riders with `is_public`, and route boards also need
  `show_on_routes`. Never show the time of day of a ride, the weekday/hour heatmap, top stations, or
  a rider's top routes to anyone but the rider.
- The disclaimer banner (`src/components/Disclaimer.tsx`) stays on every page.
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
