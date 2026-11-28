# Notes for agents

- Read PLAN.md first: the privacy and terms-of-use rules there are product requirements.
- **Read-only against PubliBike.** `src/server/velospot.ts` is the only module that talks
  to velospot. Never add calls that rent, unlock, pay, or change an account. Keep only
  the user id from `getUserDetails`.
- **Privacy:** public views only show riders with `is_public`, and route boards also need
  `show_on_routes`. Never show the time of day of a ride, the weekday/hour heatmap, or
  top stations to anyone but the rider.
- The disclaimer banner (`src/components/Disclaimer.tsx`) stays on every page.
- Migrations run as their own step (`npm run db:migrate`), never at app start.
- Design: the "evil twin" of the PubliBike app. Tokens are in `src/app/globals.css`, and
  primitives (Radix-based) are in `src/components/ui/`. Use them rather than one-off styles.
- Checks before committing: `npm run typecheck && npm run lint && npm test`.
- Git and GitHub: use `agent-git` / `agent-gh` with `AGENT_GH_OWNER=PotentialHedge`.
