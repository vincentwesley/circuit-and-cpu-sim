# Handover

## Done and verified (2026-12-16)
- 18 levels, each with a built-in circuit that passes its own tests (unit tests).
- Gate-level CPU (about 1,200 NAND gates) runs all 4 sample programs and matches the emulator (unit tests and the CPU level's own test).
- Editor: add, move, wire by drag or click-click, delete, undo / redo, zoom, fit, keyboard (Tab to a dot, Enter, then Enter on another dot).
- Run page: assemble with line-numbered errors, step, run at 1 to 1,000 ticks a second, Out history, PC, A, ROM, RAM, drill into any chip with live values and pulses.
- typecheck, lint, 36 unit tests, build, 68 Playwright tests (desktop and 375 px; axe in dark and light on every page; reduced motion; no off-site requests).
- Screenshots: `docs/screenshots/` and the project folder `screenshots/circuit-and-cpu-sim/`.

## Not done, and why
- Public URL: deploying is Vin's call (Cloudflare Pages through Git).
- Demo GIF: `docs/screenshots/demo.gif`, recorded Dec 18 with playwright-core in a headless Chromium against `vite preview` of the built site (NOT level wiring + tests, then Fibonacci at 60 ticks a second), 8 fps frames turned into a 64-colour GIF with ffmpeg.

## Needs Vin
See `docs/NEEDS-VIN.md`.
