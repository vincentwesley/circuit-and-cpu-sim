# Plan

Goal (tracker row 2D-12, Done when): live at a public URL where you build up from a NAND gate to an 8-bit CPU through levels and run assembly on it with signals shown, with a README and a demo GIF.

## Milestones
1. Simulator core: NAND-only netlist compiler, event-driven engine, clocked parts, ROM/RAM. Done.
2. Levels and test bench: 18 levels, exhaustive or edge-case tests, built-in circuit for every chip. Done.
3. CPU: instruction set, assembler, reference emulator, sample programs; gate-level CPU matches the emulator. Done.
4. UI: home and level map, circuit editor (wire, move, undo, keyboard), Try it panel, Run page with step / run / speed, ROM, RAM, and drill-down into any chip with signal pulses. Done.
5. Quality: axe clean in both themes, 375 px, reduced motion, e2e flows. Done.
6. Ship: Cloudflare Pages (Vin), demo GIF (done Dec 18), tick Done when. Open.

Out of scope (stop at Done when): sharing circuits, more chips or levels, a compiler, sound, accounts.
