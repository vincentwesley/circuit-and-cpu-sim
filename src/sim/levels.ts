import { chip } from "./chips";

export interface Chapter {
  id: string;
  title: string;
  levels: string[];
}

export interface LevelInfo {
  /** Chip built in this level. */
  id: string;
  brief: string;
  hint: string;
  /** Extra chips this level hands out, built automatically from the one you just made. */
  unlocks?: string[];
  /** Given parts available in this level besides NAND, constants and earlier chips. */
  given?: string[];
}

export const CHAPTERS: Chapter[] = [
  { id: "logic", title: "Logic", levels: ["not", "and", "or", "xor"] },
  { id: "arith", title: "Arithmetic", levels: ["half", "full", "add8", "sub8", "inc8"] },
  { id: "choose", title: "Choosing", levels: ["mux", "alu", "cond"] },
  { id: "memory", title: "Memory", levels: ["latch", "dff", "reg1", "counter"] },
  { id: "computer", title: "Computer", levels: ["decoder", "computer"] },
];

export const LEVELS: Record<string, LevelInfo> = {
  not: { id: "not", brief: "Make out the opposite of in, using only NAND.", hint: "Wire in to both inputs of one NAND." },
  and: { id: "and", brief: "Out is 1 only when a and b are both 1.", hint: "AND is NAND followed by NOT." },
  or: { id: "or", brief: "Out is 1 when a or b (or both) is 1.", hint: "Flip both inputs, then NAND them (De Morgan's law)." },
  xor: { id: "xor", brief: "Out is 1 when a and b differ.", hint: "Four NANDs: n = NAND(a,b), then NAND(NAND(a,n), NAND(n,b)).", unlocks: ["not8", "and8", "or8", "xor8"] },
  half: { id: "half", brief: "Add two bits. sum is the ones digit, carry is the twos digit.", hint: "sum is XOR, carry is AND." },
  full: { id: "full", brief: "Add three bits, so adders can be chained.", hint: "Two half adders, then OR the two carries." },
  add8: { id: "add8", brief: "Add two bytes. Each bit's carry goes into the next bit.", hint: "Split both bytes, chain eight full adders from b0 up, join the sums.", given: ["split8", "join8"] },
  sub8: { id: "sub8", brief: "Work out a − b. Negative answers wrap around: 3 − 5 = 254.", hint: "a − b = a + NOT b + 1: flip b and set the adder's carry in to 1." },
  inc8: { id: "inc8", brief: "Add one to a byte. The program counter will use this.", hint: "Add 0 with carry in 1. The Byte part gives you a fixed 0." },
  mux: { id: "mux", brief: "A switch: out is a when sel is 0, and b when sel is 1.", hint: "(a AND NOT sel) OR (b AND sel).", unlocks: ["mux8"] },
  alu: { id: "alu", brief: "Compute all eight operations and let op pick one. 000 B, 001 A+B, 010 A−B, 011 AND, 100 OR, 101 XOR, 110 A, 111 NOT A.", hint: "A tree of seven Mux 8s: op b0 picks between neighbours, b1 between pairs, b2 between halves.", given: ["split3", "join3"] },
  cond: { id: "cond", brief: "Jump when the byte is below zero and lt is on, at zero and eq is on, or above zero and gt is on. Bytes count as signed: 128 to 255 are negative.", hint: "Negative is bit 7. Zero means no bit is 1: OR all eight bits and flip." },
  latch: { id: "latch", brief: "Your first memory. While st is 1, q follows d. When st goes to 0, q keeps its last value.", hint: "Two NANDs wired into each other hold a bit. Gate d and NOT d with st in front of them." },
  dff: { id: "dff", brief: "Only change on the clock's rising edge (0 to 1), so a whole computer moves in step.", hint: "Two latches in a row: the first is open while clk is 0, the second while clk is 1." },
  reg1: { id: "reg1", brief: "Keep a bit across ticks. Load d on the tick when ld is 1, otherwise keep the old bit. The clock is wired for you from now on.", hint: "A Mux picks the old q or the new d and feeds the flip-flop.", unlocks: ["reg8"] },
  counter: { id: "counter", brief: "Count up by one each tick. When jmp is 1, load d instead. When rst is 1, go to 0.", hint: "Register 8 holding the count, Increment 8, then two Mux 8s: jump, then reset." },
  decoder: { id: "decoder", brief: "Pull the control lines out of a 16-bit instruction. Bit 15 says jump. Without a jump: bits 14-12 op, 11 src, 10 ldA, 9 wrM, 8 ldOut. With a jump: bits 14-12 are lt, eq, gt. The low byte is the operand.", hint: "Split 16, then split the high byte. ldA, wrM and ldOut need NOT jump; lt, eq and gt need jump.", given: ["split16"] },
  computer: { id: "computer", brief: "Wire the CPU together. The counter picks an instruction from ROM, the decoder drives the ALU, A, Out and RAM, and the condition decides jumps.", hint: "ALU a = A, b = Mux 8 of the operand or RAM (src). The result feeds A, Out and RAM's d. The counter jumps to the operand.", given: ["rom", "ram"] },
};

export const ORDER: string[] = CHAPTERS.flatMap((c) => c.levels);

/** Chips that become available once `id` is solved (or skipped). */
export const unlocksOf = (id: string): string[] => [id, ...(LEVELS[id].unlocks ?? [])];

const ALWAYS = ["nand", "const0", "const1"];

/** Parts available while building `id`: the basics, every chip from earlier levels, and the level's given parts. */
export function partsFor(id: string): string[] {
  const idx = ORDER.indexOf(id);
  const earlier = ORDER.slice(0, idx).flatMap(unlocksOf);
  const given = ORDER.slice(0, idx + 1).flatMap((l) => LEVELS[l].given ?? []);
  const byte = idx >= ORDER.indexOf("inc8") ? ["const8"] : [];
  return [...new Set([...ALWAYS, ...byte, ...given, ...earlier])].filter((c) => chip(c));
}
