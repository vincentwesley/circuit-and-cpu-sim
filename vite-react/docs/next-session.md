> Update at the end of any session that changed state. Keep it lean.

Continue work on **vite-react** (repo `vincentwesley/starters`, folder `vite-react/`; not deployed, it is a template).
Initial scaffold, all checks green. Only do what the owner asks.

## Before anything
1. Work in `starters/vite-react`; read this file and `docs/PLAN.md`.
2. Run `npm ci --ignore-scripts` and the checks below to confirm green.

## How to work here
- Local commits only unless the owner says push. Identity: `vincentwesley` noreply.
- Checks: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`

## Current state
- Scaffold complete per `docs/PLAN.md`; the root `.github/workflows/ci.yml` runs this folder as one self-contained matrix job.

## Known gaps / ideas
1. Not yet run through the `new-project` skill end to end.
2. Report outcomes in a line or two.
- 2026-11-18: Vin's Atelier logo sign-off (`src/brand/`), current kit and credits per the logo rollout spec; e2e `logo.spec.ts` + `house.spec.ts`.
