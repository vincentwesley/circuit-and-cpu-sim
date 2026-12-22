# Decisions

- **Starter:** vite-ts (plain TypeScript, no framework): the app is an SVG editor plus a simulator, and the house kit lives there.
- **One primitive:** NAND. ROM, RAM, constants and bit splitters/joiners are given at the levels that need them, so nobody wires 256 bytes of memory by hand.
- **Zero-delay, event-driven simulation in waves.** Gates in one wave update in order, which breaks the symmetry of a NAND latch so it settles instead of oscillating forever. A loop that never settles stops with a clear error instead of hanging.
- **Clock is implicit.** Parts with a clock pin are wired to one global clock; only the flip-flop level shows its clock input, because that is the level that teaches it.
- **Instruction set:** one accumulator (A), 16-bit words, 8 ALU operations, jumps on the sign of A. Small enough to build in one level from the earlier chips, big enough for loops, multiplication and Fibonacci.
- **Tests:** exhaustive up to 11 input bits; above that 48 edge cases plus 80 seeded random cases (the same every run). Clocked chips use fixed sequences. The CPU level runs 4 programs against a reference emulator.
- **Progress** stays in this browser (localStorage). Bad or unknown saved data is skipped piece by piece; nothing is ever wiped.
- **Double-click** to open a chip is detected by hand: the first press re-renders the SVG, so the browser's own dblclick never fires.
- **No new dependencies** beyond the starter (motion for springs).
- **Licence** MIT for code, as in the starter.
- **JS budget raised from 120 KB to 160 KB** (`budgets.json`): the bundle holds the whole game (simulator, 18 levels with built-in circuits, editor, assembler) at about 138 KB raw, 50 KB gzipped. Everything runs offline after one load.
