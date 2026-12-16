import { build, type Builder, type Sig } from "./build";
import type { Circuit } from "./types";

/** Split a byte into its 8 bit signals, b0 first. */
const split8 = (b: Builder, s: Sig): Sig[] => {
  const o = b.use("split8", { in: s });
  return Array.from({ length: 8 }, (_, i) => o[`b${i}`]);
};
const join8 = (b: Builder, bits: Sig[]): Sig => b.use("join8", Object.fromEntries(bits.map((x, i) => [`b${i}`, x]))).out;

/** Bit-sliced 8-bit version of a one-bit chip with inputs named the same. */
function slice8(id: string, one: string, ins: string[], outName: string, extra: Record<string, string> = {}): Circuit {
  return build(id, (b) => {
    const split = Object.fromEntries(ins.map((n) => [n, split8(b, b.input(n))]));
    const shared = Object.fromEntries(Object.entries(extra).map(([inner, outer]) => [inner, b.input(outer)]));
    const outs = Array.from({ length: 8 }, (_, i) =>
      b.use(one, { ...Object.fromEntries(ins.map((n) => [n, split[n][i]])), ...shared })[outName === "q" ? "q" : "out"],
    );
    b.output(outName, join8(b, outs));
  });
}

const REFS: Record<string, () => Circuit> = {
  not: () => build("not", (b) => b.output("out", b.use("nand", { a: b.input("in"), b: b.input("in") }).out)),
  and: () => build("and", (b) => b.output("out", b.use("not", { in: b.use("nand", { a: b.input("a"), b: b.input("b") }).out }).out)),
  or: () =>
    build("or", (b) => {
      const na = b.use("not", { in: b.input("a") }).out;
      const nb = b.use("not", { in: b.input("b") }).out;
      b.output("out", b.use("nand", { a: na, b: nb }).out);
    }),
  xor: () =>
    build("xor", (b) => {
      const a = b.input("a");
      const c = b.input("b");
      const n = b.use("nand", { a, b: c }).out;
      const l = b.use("nand", { a, b: n }).out;
      const r = b.use("nand", { a: n, b: c }).out;
      b.output("out", b.use("nand", { a: l, b: r }).out);
    }),
  half: () =>
    build("half", (b) => {
      const a = b.input("a");
      const c = b.input("b");
      b.output("sum", b.use("xor", { a, b: c }).out);
      b.output("carry", b.use("and", { a, b: c }).out);
    }),
  full: () =>
    build("full", (b) => {
      const h1 = b.use("half", { a: b.input("a"), b: b.input("b") });
      const h2 = b.use("half", { a: h1.sum, b: b.input("c") });
      b.output("sum", h2.sum);
      b.output("carry", b.use("or", { a: h1.carry, b: h2.carry }).out);
    }),
  add8: () =>
    build("add8", (b) => {
      const a = split8(b, b.input("a"));
      const c = split8(b, b.input("b"));
      let carry = b.input("c");
      const sum: Sig[] = [];
      for (let i = 0; i < 8; i++) {
        const f = b.use("full", { a: a[i], b: c[i], c: carry });
        sum.push(f.sum);
        carry = f.carry;
      }
      b.output("sum", join8(b, sum));
      b.output("carry", carry);
    }),
  sub8: () =>
    build("sub8", (b) => {
      const nb = b.use("not8", { in: b.input("b") }).out;
      const one = b.use("const1", {}).out;
      b.output("out", b.use("add8", { a: b.input("a"), b: nb, c: one }).sum);
    }),
  inc8: () =>
    build("inc8", (b) => {
      const zero = b.use("const8", {}, 0).out;
      const one = b.use("const1", {}).out;
      b.output("out", b.use("add8", { a: b.input("in"), b: zero, c: one }).sum);
    }),
  mux: () =>
    build("mux", (b) => {
      const sel = b.input("sel");
      const ns = b.use("not", { in: sel }).out;
      const l = b.use("nand", { a: b.input("a"), b: ns }).out;
      const r = b.use("nand", { a: b.input("b"), b: sel }).out;
      b.output("out", b.use("nand", { a: l, b: r }).out);
    }),
  alu: () =>
    build("alu", (b) => {
      const a = b.input("a");
      const c = b.input("b");
      const s = b.use("split3", { in: b.input("op") });
      const res = [
        c,
        b.use("add8", { a, b: c, c: b.use("const0", {}).out }).sum,
        b.use("sub8", { a, b: c }).out,
        b.use("and8", { a, b: c }).out,
        b.use("or8", { a, b: c }).out,
        b.use("xor8", { a, b: c }).out,
        a,
        b.use("not8", { in: a }).out,
      ];
      const pick = (x: Sig, y: Sig, sel: Sig) => b.use("mux8", { a: x, b: y, sel }).out;
      const l1 = [0, 2, 4, 6].map((i) => pick(res[i], res[i + 1], s.b0));
      const l2 = [pick(l1[0], l1[1], s.b1), pick(l1[2], l1[3], s.b1)];
      b.output("out", pick(l2[0], l2[1], s.b2));
    }),
  cond: () =>
    build("cond", (b) => {
      const bits = split8(b, b.input("a"));
      const or = (x: Sig, y: Sig) => b.use("or", { a: x, b: y }).out;
      const and = (x: Sig, y: Sig) => b.use("and", { a: x, b: y }).out;
      const not = (x: Sig) => b.use("not", { in: x }).out;
      const any = or(or(or(bits[0], bits[1]), or(bits[2], bits[3])), or(or(bits[4], bits[5]), or(bits[6], bits[7])));
      const neg = bits[7];
      const zero = not(any);
      const pos = and(any, not(neg));
      b.output("jump", or(or(and(b.input("lt"), neg), and(b.input("eq"), zero)), and(b.input("gt"), pos)));
    }),
  latch: () =>
    build("latch", (b) => {
      const d = b.input("d");
      const st = b.input("st");
      const s = b.use("nand", { a: d, b: st }).out;
      const r = b.use("nand", { a: b.use("not", { in: d }).out, b: st }).out;
      // Cross-coupled pair: q = NAND(s, qb), qb = NAND(r, q). The builder needs the loop closed by hand.
      const q = b.use("nand", { a: s, b: s }); // placeholder input b, rewired below
      const qb = b.use("nand", { a: r, b: q.out });
      b.rewire(q.out.part, "b", qb.out);
      b.output("q", q.out);
    }),
  dff: () =>
    build("dff", (b) => {
      const clk = b.input("clk");
      const master = b.use("latch", { d: b.input("d"), st: b.use("not", { in: clk }).out });
      b.output("q", b.use("latch", { d: master.q, st: clk }).q);
    }),
  reg1: () =>
    build("reg1", (b) => {
      const d = b.input("d");
      // The flip-flop's output feeds back through the mux: keep the old bit unless ld is 1.
      const ff = b.use("dff", { d }); // placeholder, rewired below
      const m = b.use("mux", { a: ff.q, b: d, sel: b.input("ld") });
      b.rewire(ff.q.part, "d", m.out);
      b.output("q", ff.q);
    }),
  counter: () =>
    build("counter", (b) => {
      const r = b.use("reg8", { d: b.input("d"), ld: b.use("const1", {}).out }); // d rewired below
      const next = b.use("inc8", { in: r.q }).out;
      const jumped = b.use("mux8", { a: next, b: b.input("d"), sel: b.input("jmp") }).out;
      const reset = b.use("mux8", { a: jumped, b: b.use("const8", {}, 0).out, sel: b.input("rst") }).out;
      b.rewire(r.q.part, "d", reset);
      b.output("out", r.q);
    }),
  decoder: () =>
    build("decoder", (b) => {
      const halves = b.use("split16", { in: b.input("instr") });
      const hi = split8(b, halves.hi);
      const j = hi[7];
      const nj = b.use("not", { in: j }).out;
      const and = (x: Sig, y: Sig) => b.use("and", { a: x, b: y }).out;
      b.output("op", b.use("join3", { b0: hi[4], b1: hi[5], b2: hi[6] }).out);
      b.output("src", hi[3]);
      b.output("ldA", and(hi[2], nj));
      b.output("wrM", and(hi[1], nj));
      b.output("ldOut", and(hi[0], nj));
      b.output("lt", and(hi[6], j));
      b.output("eq", and(hi[5], j));
      b.output("gt", and(hi[4], j));
      b.output("operand", halves.lo);
    }),
  computer: () =>
    build("computer", (b) => {
      // Placeholders that the loop closes later: the PC's jump inputs, and the A register's input.
      const pc = b.use("counter", { d: b.use("const8", {}, 0).out, jmp: b.use("const0", {}).out, rst: b.input("rst") });
      const rom = b.use("rom", { addr: pc.out });
      const dec = b.use("decoder", { instr: rom.data });
      const regA = b.use("reg8", { d: dec.operand, ld: dec.ldA });
      const ram = b.use("ram", { addr: dec.operand, d: dec.operand, st: dec.wrM });
      const y = b.use("mux8", { a: dec.operand, b: ram.q, sel: dec.src }).out;
      const result = b.use("alu", { a: regA.q, b: y, op: dec.op }).out;
      const regOut = b.use("reg8", { d: result, ld: dec.ldOut });
      const jump = b.use("cond", { a: regA.q, lt: dec.lt, eq: dec.eq, gt: dec.gt }).jump;
      b.rewire(regA.q.part, "d", result);
      b.rewire(ram.q.part, "d", result);
      b.rewire(pc.out.part, "d", dec.operand);
      b.rewire(pc.out.part, "jmp", jump);
      b.output("out", regOut.q);
    }),
  not8: () => slice8("not8", "not", ["in"], "out"),
  and8: () => slice8("and8", "and", ["a", "b"], "out"),
  or8: () => slice8("or8", "or", ["a", "b"], "out"),
  xor8: () => slice8("xor8", "xor", ["a", "b"], "out"),
  mux8: () => slice8("mux8", "mux", ["a", "b"], "out", { sel: "sel" }),
  reg8: () => slice8("reg8", "reg1", ["d"], "q", { ld: "ld" }),
};

const cache = new Map<string, Circuit>();

/** The built-in circuit for a chip (what the game uses when the player has not built it). */
export function reference(id: string): Circuit {
  if (!cache.has(id)) {
    const make = REFS[id];
    if (!make) throw new Error(`No built-in circuit for ${id}`);
    cache.set(id, make());
  }
  return structuredClone(cache.get(id)!);
}

export const hasReference = (id: string): boolean => id in REFS;
