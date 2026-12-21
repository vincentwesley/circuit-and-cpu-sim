# Next session

## Status
- Status: In review
- Updated: 2026-12-21
- This session (21 Dec, manager): added `.devpulse.json` so the DevPulse hub shows a one-line description and a cover picture for this project (the repo has no GitHub description). Earlier (Dec 18): recorded the demo GIF (`docs/screenshots/demo.gif`, 800 px, about 11 s, 250 KB: wiring NOT from one NAND and passing its tests, then Fibonacci on the gate-level CPU) in a headless Chromium against the built site, and put it at the top of the README. Draft PR into #9's branch. Dec 16: built the whole MVP (18 levels, test bench, assembler, Run page with live signals).
- Next step: Vin merges the GIF draft PR into #9's branch, then #9, and connects Cloudflare Pages (the last Done when item).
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
  - Public URL: waits on Vin (Cloudflare Pages). Demo GIF: done (`docs/screenshots/demo.gif`, recorded from the built site; re-record the same way if the UI changes).

## Known gaps
- The whole-computer diagram is small on a phone (pinch is not wired; use + / − and drag to pan).
- Registers power on with junk until the first reset tick, as real ones do; the Run page always resets first.
- Parts are laid out by an automatic layered layout when a built-in circuit loads; big circuits (ALU, computer) look busy.
