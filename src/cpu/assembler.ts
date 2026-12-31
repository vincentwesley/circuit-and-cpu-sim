/**
 * Assembler for the 8-bit CPU. One instruction per line, 16 bits each:
 *   bit 15 = jump. No jump: bits 14-12 ALU op, 11 src (1 = RAM[operand]), 10 write A, 9 write RAM[operand], 8 write Out.
 *   Jump: bits 14-12 = jump if A < 0, A = 0, A > 0. Low byte = operand (number, address or jump target).
 */
export interface AsmError {
  line: number;
  message: string;
}
export interface AsmResult {
  words: number[];
  /** Source line (1-based) of each word, for highlighting the running instruction. */
  lines: number[];
  errors: AsmError[];
  symbols: Record<string, number>;
}

const OP = { B: 0, ADD: 1, SUB: 2, AND: 3, OR: 4, XOR: 5, A: 6, NOT: 7 } as const;
const SRC = 1 << 11;
const DA = 1 << 10;
const DM = 1 << 9;
const DOUT = 1 << 8;
const J = 1 << 15;
const alu = (op: number, flags: number) => (op << 12) | flags;

type Arg = "none" | "value" | "addr" | "label";
const TABLE: Record<string, { base: number; arg: Arg; doc: string }> = {
  ldi: { base: alu(OP.B, DA), arg: "value", doc: "A = n" },
  ld: { base: alu(OP.B, SRC | DA), arg: "addr", doc: "A = RAM[addr]" },
  st: { base: alu(OP.A, DM), arg: "addr", doc: "RAM[addr] = A" },
  add: { base: alu(OP.ADD, SRC | DA), arg: "addr", doc: "A = A + RAM[addr]" },
  sub: { base: alu(OP.SUB, SRC | DA), arg: "addr", doc: "A = A − RAM[addr]" },
  and: { base: alu(OP.AND, SRC | DA), arg: "addr", doc: "A = A AND RAM[addr]" },
  or: { base: alu(OP.OR, SRC | DA), arg: "addr", doc: "A = A OR RAM[addr]" },
  xor: { base: alu(OP.XOR, SRC | DA), arg: "addr", doc: "A = A XOR RAM[addr]" },
  addi: { base: alu(OP.ADD, DA), arg: "value", doc: "A = A + n" },
  subi: { base: alu(OP.SUB, DA), arg: "value", doc: "A = A − n" },
  andi: { base: alu(OP.AND, DA), arg: "value", doc: "A = A AND n" },
  ori: { base: alu(OP.OR, DA), arg: "value", doc: "A = A OR n" },
  xori: { base: alu(OP.XOR, DA), arg: "value", doc: "A = A XOR n" },
  not: { base: alu(OP.NOT, DA), arg: "none", doc: "A = NOT A" },
  out: { base: alu(OP.A, DOUT), arg: "none", doc: "Out = A" },
  outi: { base: alu(OP.B, DOUT), arg: "value", doc: "Out = n" },
  nop: { base: 0, arg: "none", doc: "do nothing" },
  jmp: { base: J | (7 << 12), arg: "label", doc: "jump" },
  jlt: { base: J | (4 << 12), arg: "label", doc: "jump if A < 0" },
  jz: { base: J | (2 << 12), arg: "label", doc: "jump if A = 0" },
  jgt: { base: J | (1 << 12), arg: "label", doc: "jump if A > 0" },
  jle: { base: J | (6 << 12), arg: "label", doc: "jump if A ≤ 0" },
  jge: { base: J | (3 << 12), arg: "label", doc: "jump if A ≥ 0" },
  jnz: { base: J | (5 << 12), arg: "label", doc: "jump if A ≠ 0" },
  hlt: { base: J | (7 << 12), arg: "none", doc: "stop (jump to itself)" },
};

/** Instruction reference for the help panel. */
export const MNEMONICS = Object.entries(TABLE).map(([name, t]) => ({ name, arg: t.arg, doc: t.doc }));

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

function parseNumber(s: string): number | undefined {
  const t = s.trim();
  if (/^-?\d+$/.test(t)) return parseInt(t, 10);
  if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t.slice(2), 16);
  if (/^0b[01]+$/i.test(t)) return parseInt(t.slice(2), 2);
  return undefined;
}

export function assemble(source: string): AsmResult {
  const errors: AsmError[] = [];
  // No prototype: names like "constructor" or "__proto__" are ordinary labels, not Object's own properties.
  const symbols: Record<string, number> = Object.create(null) as Record<string, number>;
  interface Ins {
    line: number;
    op: string;
    arg?: string;
    addr: number;
  }
  const items: Ins[] = [];
  const raw = source.split(/\r?\n/);
  raw.forEach((text, i) => {
    const line = i + 1;
    let s = text.replace(/;.*$/, "").trim();
    if (!s) return;
    const label = /^([A-Za-z_][A-Za-z0-9_]*)\s*:/.exec(s);
    if (label) {
      const name = label[1].toLowerCase();
      if (name in symbols) errors.push({ line, message: `“${label[1]}” is already defined.` });
      symbols[name] = items.length;
      s = s.slice(label[0].length).trim();
      if (!s) return;
    }
    const [op, ...rest] = s.split(/\s+/);
    const lower = op.toLowerCase();
    if (lower === ".equ") {
      const [name, value] = rest;
      const n = value === undefined ? undefined : parseNumber(value);
      if (!name || !NAME.test(name) || n === undefined) errors.push({ line, message: "Write .equ like this: .equ count 3" });
      else if (name.toLowerCase() in symbols) errors.push({ line, message: `“${name}” is already defined.` });
      else symbols[name.toLowerCase()] = n;
      return;
    }
    if (lower === ".word") {
      items.push({ line, op: ".word", arg: rest.join(" "), addr: items.length });
      return;
    }
    if (!(lower in TABLE)) {
      errors.push({ line, message: `Unknown instruction “${op}”.` });
      return;
    }
    if (rest.length > 1) errors.push({ line, message: `“${op}” takes at most one operand.` });
    items.push({ line, op: lower, arg: rest[0], addr: items.length });
  });
  if (items.length > 256) errors.push({ line: items[256].line, message: "Programs can hold at most 256 instructions." });

  const value = (arg: string | undefined, line: number, kind: Arg): number => {
    if (arg === undefined) {
      errors.push({ line, message: "This instruction needs an operand." });
      return 0;
    }
    let n = parseNumber(arg);
    if (n === undefined) {
      const sym = symbols[arg.toLowerCase()];
      if (sym === undefined) {
        errors.push({ line, message: `Unknown name “${arg}”.` });
        return 0;
      }
      n = sym;
    }
    const min = kind === "value" ? -128 : 0;
    if (n < min || n > 255) {
      errors.push({ line, message: kind === "value" ? `${n} does not fit in a byte (−128 to 255).` : `${n} is not an address (0 to 255).` });
      return 0;
    }
    return n & 0xff;
  };

  const words: number[] = [];
  const lines: number[] = [];
  for (const it of items) {
    let w = 0;
    if (it.op === ".word") {
      const n = parseNumber(it.arg ?? "");
      if (n === undefined || n < 0 || n > 0xffff) errors.push({ line: it.line, message: ".word needs a number from 0 to 65535." });
      else w = n;
    } else {
      const t = TABLE[it.op];
      if (t.arg === "none") {
        if (it.arg !== undefined) errors.push({ line: it.line, message: `“${it.op}” takes no operand.` });
        w = t.base | (it.op === "hlt" ? it.addr & 0xff : 0);
      } else w = t.base | value(it.arg, it.line, t.arg);
    }
    words.push(w);
    lines.push(it.line);
  }
  errors.sort((a, b) => a.line - b.line);
  return { words, lines, errors, symbols };
}

/** Turn a word back into assembly, for the ROM view. */
export function disassemble(w: number): string {
  const n = w & 0xff;
  if (w & J) {
    const c = (w >> 12) & 7;
    const name = ["jnever", "jgt", "jz", "jge", "jlt", "jnz", "jle", "jmp"][c];
    return `${name} ${n}`;
  }
  for (const [name, t] of Object.entries(TABLE)) {
    if (t.base & J || name === "hlt") continue;
    if ((w & 0xff00) === t.base) return t.arg === "none" ? (n ? `${name} (${n})` : name) : `${name} ${n}`;
  }
  return `.word 0x${w.toString(16).padStart(4, "0")}`;
}
