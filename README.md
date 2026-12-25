# Circuit & CPU Sim

Build a computer from one NAND gate up to an 8-bit CPU, one level at a time, then write assembly and run it on the CPU you built while every wire lights up.

**Live:** not yet; it will be at https://circuit-and-cpu-sim.pages.dev (until then: `npm ci --ignore-scripts && npm run dev`) · **Stage:** finished; only real bugs get fixed

![Demo: wiring NOT from one NAND gate and passing its tests, then running Fibonacci on the gate-level CPU](docs/screenshots/demo.gif)

## How it plays
- **18 levels in 5 chapters:** Logic (NOT, AND, OR, XOR), Arithmetic (half adder, full adder, 8-bit adder, subtractor, incrementer), Choosing (mux, ALU, jump condition), Memory (latch, flip-flop, register, counter) and Computer (instruction decoder, the whole CPU).
- **Build:** each level starts with NAND plus the chips you made before. Drag from an output dot to an input dot (or click one dot, then the other). Double-click a chip, or focus it and press Enter, to look inside.
- **Test:** the test bench tries every input it can (or a fixed set of edge cases and seeded random ones for wide chips) and lists the wrong rows first. The CPU level runs four sample programs on your gates and compares them with a reference emulator.
- **Stuck?** Each level has a hint, a built-in circuit you can load, and a Skip button. Skipped levels use the built-in chip in later levels.
- **Run programs:** write assembly (or load Count to 10, Fibonacci, Multiply 6 × 7, Countdown), then Step or Run at 1 to 1,000 ticks a second. You see Out, PC, A, the ROM and all 256 bytes of RAM, and you can open any chip inside the running computer to watch its signals.

![Fibonacci running on the gate-level CPU](docs/screenshots/run-dark.png)

### The CPU
8-bit data, 16-bit instructions, 256 words of ROM, 256 bytes of RAM, one register (A) and an output register. About 1,200 NAND gates in the built-in version.

| Bits | Meaning |
|---|---|
| 15 | 1 = jump |
| 14-12 | ALU op (B, A+B, A−B, AND, OR, XOR, A, NOT A), or for a jump: jump if A < 0, A = 0, A > 0 |
| 11 | B comes from RAM[operand] instead of the operand itself |
| 10, 9, 8 | load A, write A to RAM[operand], load Out |
| 7-0 | operand: a number, a RAM address or a jump target |

Assembly: `ldi n`, `ld addr`, `st addr`, `add/sub/and/or/xor addr`, `addi/subi/andi/ori/xori n`, `not`, `out`, `outi n`, `nop`, `jmp/jz/jnz/jlt/jle/jgt/jge label`, `hlt`, labels (`loop:`), `.equ name n`, `.word n`, `;` comments; numbers in decimal, `0x` hex or `0b` binary. The full table is under Instructions on the Run page.

## Screenshots
| | |
|---|---|
| ![Home](docs/screenshots/home-dark.png) | ![Inside the running computer (light theme)](docs/screenshots/run-cpu-light.png) |
| ![The NOT level at 375 px](docs/screenshots/level-not-375-dark.png) | ![The NOT level, built from one NAND gate and passing its tests](docs/screenshots/level-not-dark.png) |

## Develop
Node 24 (`.nvmrc`), npm only.

```bash
npm ci --ignore-scripts
npm run dev          # local dev server
npm run check        # typecheck + lint + unit tests
npm run build        # dist/
npm run test:e2e     # Playwright: game flows, axe in both themes, 375 px, reduced motion
```

First e2e run needs `npx playwright install chromium` (or set `PW_CHROMIUM` to a Chromium you already have).

Code map: `src/sim/` is the simulator (chips, levels, netlist compiler, event-driven engine, test bench), `src/cpu/` the assembler, reference emulator and sample programs, `src/app/` the UI. The simulator and CPU code is pure TypeScript with unit tests in `tests/`.

## Deploy
Static site. Cloudflare Pages through its Git integration (build command `npm run build`, output `dist`) or Workers static assets (`wrangler.jsonc`). `public/_headers` ships a strict CSP: no external hosts, no inline scripts. There is no deploy workflow in GitHub Actions.

## Secrets, data and network
None. The app makes no network calls and has no analytics or accounts. It keeps your progress (built circuits, skipped levels, drafts, your program) and the theme choice in this browser's `localStorage` only. To delete it, clear this site's data in your browser.

## Licence and credits
Code under the MIT licence (`LICENSE`). The credits art and the Vin's Atelier logo are all rights reserved (see `NOTICE.md`). Third-party code and fonts: `THIRD_PARTY_NOTICES.md`.

Designed and built by Vin, Vin's Atelier (https://vwesley.dev).

Provided as is, with no warranty.
