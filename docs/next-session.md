# Next session

## Status
- Status: In review
- Updated: 2026-12-16
- This session: built the whole MVP from the starters template: 18 levels from NAND to an 8-bit CPU, test bench, assembler and Run page with live signals; 36 unit and 68 e2e tests pass. Draft PR open.
- Next step: Vin merges the draft PR and connects Cloudflare Pages; then record the demo GIF and add it to the README (the last Done when item).
- Waiting on Vin: merge the PR, Cloudflare Pages setup (steps in the Duet Mailbox).

## Before anything
1. Read this file, then `docs/PLAN.md`, `docs/DECISIONS.md` and `docs/HANDOVER.md`.
2. `npm ci --ignore-scripts`, then the checks below.

## How to work here
- Checks: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`. In a cloud session set `PW_CHROMIUM=<path to chromium>` for e2e.
- Commit only as `vincentwesley <221810966+vincentwesley@users.noreply.github.com>`. Keep PRs in draft (automerge merges `claude/*` PRs once CI passes and they leave draft).
- Saved progress is localStorage `circuit-cpu-sim.v1`. Never wipe it; reshape only through `parse()` in `src/app/store.ts` with a test.

## Current state
- Done when: "live at a public URL where you build up from a NAND gate to an 8-bit CPU through levels and run assembly on it with signals shown, with a README and a demo GIF."
  - Levels NAND to CPU: done. Run assembly with signals shown: done. README with screenshots: done.
  - Public URL: waits on Vin (Cloudflare Pages). Demo GIF: not made yet (needs the live site or a local screen recording; see HANDOVER).

## Known gaps
- The whole-computer diagram is small on a phone (pinch is not wired; use + / − and drag to pan).
- Registers power on with junk until the first reset tick, as real ones do; the Run page always resets first.
- Parts are laid out by an automatic layered layout when a built-in circuit loads; big circuits (ALU, computer) look busy.
