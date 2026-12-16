import type { ChipDef, PinDef } from "./types";

const p = (name: string, width = 1): PinDef => ({ name, width });
const bits = (n: number, prefix = "b"): PinDef[] => Array.from({ length: n }, (_, i) => p(`${prefix}${i}`));
const M8 = 0xff;

/** Signed view of a byte, for conditions. */
export const signed8 = (v: number): number => ((v & M8) ^ 0x80) - 0x80;

/** ALU operations, by op code. Shared by the gate-level ALU spec and the instruction-set emulator. */
export const ALU_OPS: { code: number; name: string; fn: (a: number, b: number) => number }[] = [
  { code: 0, name: "B", fn: (_a, b) => b },
  { code: 1, name: "A+B", fn: (a, b) => (a + b) & M8 },
  { code: 2, name: "A−B", fn: (a, b) => (a - b) & M8 },
  { code: 3, name: "A AND B", fn: (a, b) => a & b },
  { code: 4, name: "A OR B", fn: (a, b) => a | b },
  { code: 5, name: "A XOR B", fn: (a, b) => a ^ b },
  { code: 6, name: "A", fn: (a) => a },
  { code: 7, name: "NOT A", fn: (a) => ~a & M8 },
];

export const condJump = (a: number, lt: number, eq: number, gt: number): number => {
  const s = signed8(a);
  return (lt && s < 0) || (eq && s === 0) || (gt && s > 0) ? 1 : 0;
};

const CHIPS: ChipDef[] = [
  // Given parts.
  { id: "nand", name: "NAND", blurb: "Out is 0 only when both inputs are 1. Every other chip is built from this.", primitive: "nand", inputs: [p("a"), p("b")], outputs: [p("out")], spec: ({ a, b }) => ({ out: a & b ? 0 : 1 }) },
  { id: "const0", name: "0", blurb: "Always 0.", primitive: "const0", inputs: [], outputs: [p("out")] },
  { id: "const1", name: "1", blurb: "Always 1.", primitive: "const1", inputs: [], outputs: [p("out")] },
  { id: "const8", name: "Byte", blurb: "A fixed 8-bit number you choose.", primitive: "const8", inputs: [], outputs: [p("out", 8)] },
  { id: "split8", name: "Split 8", blurb: "Splits an 8-bit bus into 8 wires, b0 is the lowest bit.", primitive: "split", groups: [1, 1, 1, 1, 1, 1, 1, 1], inputs: [p("in", 8)], outputs: bits(8) },
  { id: "join8", name: "Join 8", blurb: "Joins 8 wires into an 8-bit bus, b0 is the lowest bit.", primitive: "join", groups: [1, 1, 1, 1, 1, 1, 1, 1], inputs: bits(8), outputs: [p("out", 8)] },
  { id: "split3", name: "Split 3", blurb: "Splits a 3-bit bus into 3 wires.", primitive: "split", groups: [1, 1, 1], inputs: [p("in", 3)], outputs: bits(3) },
  { id: "join3", name: "Join 3", blurb: "Joins 3 wires into a 3-bit bus.", primitive: "join", groups: [1, 1, 1], inputs: bits(3), outputs: [p("out", 3)] },
  { id: "split16", name: "Split 16", blurb: "Splits a 16-bit bus into its low and high bytes.", primitive: "split", groups: [8, 8], inputs: [p("in", 16)], outputs: [p("lo", 8), p("hi", 8)] },
  { id: "rom", name: "ROM", blurb: "Program memory: 256 instructions of 16 bits. Read only.", primitive: "rom", inputs: [p("addr", 8)], outputs: [p("data", 16)] },
  { id: "ram", name: "RAM", blurb: "256 bytes of data memory. Writes d to addr on the clock tick when st is 1.", primitive: "ram", inputs: [p("addr", 8), p("d", 8), p("st"), { name: "clk", width: 1, clock: true }], outputs: [p("q", 8)] },

  // Chips the player builds.
  { id: "not", name: "NOT", blurb: "Flips its input.", inputs: [p("in")], outputs: [p("out")], spec: ({ in: x }) => ({ out: x ? 0 : 1 }) },
  { id: "and", name: "AND", blurb: "1 when both inputs are 1.", inputs: [p("a"), p("b")], outputs: [p("out")], spec: ({ a, b }) => ({ out: a & b }) },
  { id: "or", name: "OR", blurb: "1 when either input is 1.", inputs: [p("a"), p("b")], outputs: [p("out")], spec: ({ a, b }) => ({ out: a | b }) },
  { id: "xor", name: "XOR", blurb: "1 when the inputs differ.", inputs: [p("a"), p("b")], outputs: [p("out")], spec: ({ a, b }) => ({ out: a ^ b }) },
  { id: "half", name: "Half adder", blurb: "Adds two bits: sum and carry.", inputs: [p("a"), p("b")], outputs: [p("sum"), p("carry")], spec: ({ a, b }) => ({ sum: a ^ b, carry: a & b }) },
  { id: "full", name: "Full adder", blurb: "Adds three bits: sum and carry.", inputs: [p("a"), p("b"), p("c")], outputs: [p("sum"), p("carry")], spec: ({ a, b, c }) => ({ sum: (a + b + c) & 1, carry: (a + b + c) >> 1 }) },
  { id: "add8", name: "Add 8", blurb: "Adds two bytes and a carry in.", inputs: [p("a", 8), p("b", 8), p("c")], outputs: [p("sum", 8), p("carry")], spec: ({ a, b, c }) => ({ sum: (a + b + c) & M8, carry: (a + b + c) >> 8 }) },
  { id: "sub8", name: "Subtract 8", blurb: "a − b, wrapping around at 256.", inputs: [p("a", 8), p("b", 8)], outputs: [p("out", 8)], spec: ({ a, b }) => ({ out: (a - b) & M8 }) },
  { id: "inc8", name: "Increment 8", blurb: "in + 1, wrapping around at 256.", inputs: [p("in", 8)], outputs: [p("out", 8)], spec: ({ in: x }) => ({ out: (x + 1) & M8 }) },
  { id: "mux", name: "Mux", blurb: "Picks a when sel is 0 and b when sel is 1.", inputs: [p("a"), p("b"), p("sel")], outputs: [p("out")], spec: ({ a, b, sel }) => ({ out: sel ? b : a }) },
  { id: "alu", name: "ALU", blurb: "Does one of 8 operations on two bytes, chosen by op.", inputs: [p("a", 8), p("b", 8), p("op", 3)], outputs: [p("out", 8)], spec: ({ a, b, op }) => ({ out: ALU_OPS[op].fn(a, b) }) },
  { id: "cond", name: "Condition", blurb: "Says whether to jump: a below zero, at zero or above zero.", inputs: [p("a", 8), p("lt"), p("eq"), p("gt")], outputs: [p("jump")], spec: ({ a, lt, eq, gt }) => ({ jump: condJump(a, lt, eq, gt) }) },
  { id: "latch", name: "Latch", blurb: "Remembers one bit: q follows d while st is 1 and holds when st is 0.", inputs: [p("d"), p("st")], outputs: [p("q")] },
  { id: "dff", name: "Flip-flop", blurb: "Remembers one bit and only changes on the clock's rising edge.", inputs: [p("d"), { name: "clk", width: 1, clock: true }], outputs: [p("q")] },
  { id: "reg1", name: "Register bit", blurb: "Stores d on the next tick when ld is 1, else keeps its bit.", inputs: [p("d"), p("ld")], outputs: [p("q")] },
  { id: "counter", name: "Counter", blurb: "Counts up each tick; jumps to d when jmp is 1; goes to 0 when rst is 1.", inputs: [p("d", 8), p("jmp"), p("rst")], outputs: [p("out", 8)] },
  { id: "decoder", name: "Decoder", blurb: "Splits an instruction into the control lines.", inputs: [p("instr", 16)], outputs: [p("op", 3), p("src"), p("ldA"), p("wrM"), p("ldOut"), p("lt"), p("eq"), p("gt"), p("operand", 8)], spec: ({ instr }) => decode(instr) },
  { id: "computer", name: "Computer", blurb: "The whole CPU: counter, ROM, decoder, ALU, registers and RAM.", inputs: [p("rst")], outputs: [p("out", 8)] },

  // Bit-sliced chips made automatically from one-bit chips.
  { id: "not8", name: "NOT 8", auto: true, blurb: "8 NOT chips side by side.", inputs: [p("in", 8)], outputs: [p("out", 8)], spec: ({ in: x }) => ({ out: ~x & M8 }) },
  { id: "and8", name: "AND 8", auto: true, blurb: "8 AND chips side by side.", inputs: [p("a", 8), p("b", 8)], outputs: [p("out", 8)], spec: ({ a, b }) => ({ out: a & b }) },
  { id: "or8", name: "OR 8", auto: true, blurb: "8 OR chips side by side.", inputs: [p("a", 8), p("b", 8)], outputs: [p("out", 8)], spec: ({ a, b }) => ({ out: a | b }) },
  { id: "xor8", name: "XOR 8", auto: true, blurb: "8 XOR chips side by side.", inputs: [p("a", 8), p("b", 8)], outputs: [p("out", 8)], spec: ({ a, b }) => ({ out: a ^ b }) },
  { id: "mux8", name: "Mux 8", auto: true, blurb: "Picks byte a when sel is 0 and byte b when sel is 1.", inputs: [p("a", 8), p("b", 8), p("sel")], outputs: [p("out", 8)], spec: ({ a, b, sel }) => ({ out: sel ? b : a }) },
  { id: "reg8", name: "Register 8", auto: true, blurb: "8 register bits: stores a byte on the tick when ld is 1.", inputs: [p("d", 8), p("ld")], outputs: [p("q", 8)] },
];

export function decode(instr: number): Record<string, number> {
  const j = (instr >> 15) & 1;
  const bit = (n: number) => (instr >> n) & 1;
  return {
    op: (instr >> 12) & 7,
    src: bit(11),
    ldA: bit(10) & (j ^ 1),
    wrM: bit(9) & (j ^ 1),
    ldOut: bit(8) & (j ^ 1),
    lt: bit(14) & j,
    eq: bit(13) & j,
    gt: bit(12) & j,
    operand: instr & M8,
  };
}

export const chips: Record<string, ChipDef> = Object.fromEntries(CHIPS.map((c) => [c.id, c]));

export function chip(id: string): ChipDef {
  const c = chips[id];
  if (!c) throw new Error(`Unknown chip: ${id}`);
  return c;
}

export const widthOf = (pins: PinDef[], name: string): number => pins.find((x) => x.name === name)?.width ?? 0;
