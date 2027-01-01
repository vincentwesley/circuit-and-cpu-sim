# Next session

## Status
- Status: Shipped
- Updated: 2027-01-02
- 2 Jan (builder, Inbox 667): the new-year run of every suite found one slow test: the 300 random programs check took 5.5 s in a 4-core cloud box, over vitest's 5 s limit (3.3 s on GitHub). It now compares cheaply and calls expect only on a mismatch (1.2 s), with a 30 s limit. Draft claude/circuit-test-time-2 on #13's head; tests only. Everything else passes with today's date in Singapore time: 51 unit, 88 e2e.
- 31 Dec (builder, Inbox 652): the gate-level computer ran the program's first instruction once during the reset tick, so on the Run page a program starting with `addi 1` counted 2, 3, 4 (the emulator, and the level check's samples, start from nothing done; the samples all begin with ldi, so it never showed). Live today too. `Sim.resetComputer(words)` (src/sim/engine.ts) now resets with an empty ROM (all nops) and then loads the program; the Run page and the computer level's check use it. Tests: tests/sim.test.ts (addi 1 counts from 1; 300 random programs, out and RAM tick for tick against the emulator) and e2e/app.spec.ts. 20,000 random sources through the assembler: no crash. 51 unit, 86 e2e.
- 29 Dec (builder, Inbox 548): with a phone's text at 200% (Android's largest) on a 360px screen, the header links, level tiles, chapter cards, the Run page's table and register list and the logo picker ran past the edge. They now wrap (a block for very large text at the end of src/style.css, plus minmax(min(100%, ...)) in the grids). Test: e2e/text-200.spec.ts. Reading-help spacing at 320px and a Tab / Shift+Tab walk found nothing. 49 unit, 84 e2e.
- 27 Dec (builder, Inbox 399): with a Windows contrast theme on, the pressed buttons, bits that are on and the chosen logo size looked like the rest; redrawn with the theme's own colours at the end of src/style.css and src/brand/logo.css (test in e2e/logo.spec.ts). Anything new that is only a background or a shadow needs a line there.
- 25 Dec (builder, Inbox 359): Status says Shipped: circuit-and-cpu-sim.pages.dev has been live in production since 22 Dec (the manager read it in Cloudflare). What waits on Vin stays on its line.
- 23 Dec (builder, same draft): labels named `constructor` or `__proto__` were refused ("already defined") and `jmp constructor` with no such label assembled to address 0 with no error; the symbol table has no prototype now (unit test). New test: every instruction the ROM view disassembles assembles back to the same word. 49 unit, 74 e2e.
- 22 Dec (builder): bug hunt and saved-progress tests (draft PR off main). Saved progress could be lost three ways, now fixed: two open tabs wrote over each other (a level solved in one tab came back unsolved after the other saved); text this version couldn't read was written over by the next save (now kept once under `circuit-cpu-sim.v1.backup`, and a save from a newer version is never written over); code typed on the Run page was kept only after pressing Assemble. Saved wires are now checked too (a broken wire used to crash the level page).
- Next step: Vin merges the bug-hunt draft, then connects Cloudflare Pages (the last Done when item).
- Waiting on Vin: merge the PR, Cloudflare Pages setup (steps in the Duet Mailbox).

## Before anything
1. Read this file, then `docs/PLAN.md`, `docs/DECISIONS.md` and `docs/HANDOVER.md`.
2. `npm ci --ignore-scripts`, then the checks below.

## How to work here
- Checks: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`. In a cloud session set `PW_CHROMIUM=<path to chromium>` for e2e.
- Commit only as `vincentwesley <221810966+vincentwesley@users.noreply.github.com>`. Keep PRs in draft (automerge merges `claude/*` PRs once CI passes and they leave draft).
- Saved progress is localStorage `circuit-cpu-sim.v1`. Never wipe it; reshape only through `read()`/`parse()` in `src/app/store.ts` with a test (`tests/store.test.ts`). Every save reads the latest stored copy first (`update()`), so tabs can't undo each other; text that couldn't be read is kept once in `circuit-cpu-sim.v1.backup`.

## Current state
- Done when: "live at a public URL where you build up from a NAND gate to an 8-bit CPU through levels and run assembly on it with signals shown, with a README and a demo GIF."
  - Levels NAND to CPU: done. Run assembly with signals shown: done. README with screenshots: done.
  - Public URL: waits on Vin (Cloudflare Pages). Demo GIF: done (`docs/screenshots/demo.gif`, recorded from the built site; re-record the same way if the UI changes).

## Known gaps
- The whole-computer diagram is small on a phone (pinch is not wired; use + / − and drag to pan).
- Registers power on with junk until the first reset tick, as real ones do; the Run page always resets first.
- Parts are laid out by an automatic layered layout when a built-in circuit loads; big circuits (ALU, computer) look busy.
