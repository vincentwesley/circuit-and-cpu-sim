import { describe, expect, it } from "vitest";
import { chip, chips } from "../src/sim/chips";
import { check } from "../src/sim/checks";
import { Sim } from "../src/sim/engine";
import { ORDER, partsFor } from "../src/sim/levels";
import { compile } from "../src/sim/netlist";
import { hasReference, reference } from "../src/sim/reference";
import { MNEMONICS, assemble, disassemble } from "../src/cpu/assembler";
import { Emulator } from "../src/cpu/emulator";
import { SAMPLES } from "../src/cpu/programs";

const builtin = (id: string) => reference(id);

describe("built-in circuits", () => {
  const ids = Object.values(chips).filter((c) => !c.primitive).map((c) => c.id);
  it.each(ids)("%s passes its own tests", (id) => {
    const r = check(id, builtin);
    expect(r.error).toBeUndefined();
    expect(r.failed).toBe(0);
    expect(r.passed).toBe(true);
  });

  it("every level only uses parts it is allowed to", () => {
    for (const id of ORDER) {
      const allowed = new Set(partsFor(id));
      for (const p of reference(id).parts) expect(allowed.has(p.chip), `${id} uses ${p.chip}`).toBe(true);
    }
  });

  it("every non-primitive chip has a built-in circuit", () => {
    for (const c of Object.values(chips)) if (!c.primitive) expect(hasReference(c.id)).toBe(true);
  });
});

describe("simulator", () => {
  it("a NOT wired into itself is reported as unstable", () => {
    const r = check("not", builtin, {
      parts: [{ id: "x", chip: "nand", x: 0, y: 0 }],
      wires: [
        { from: { part: "x", pin: "out" }, to: { part: "x", pin: "a" } },
        { from: { part: "x", pin: "out" }, to: { part: "x", pin: "b" } },
        { from: { part: "x", pin: "out" }, to: { part: "", pin: "out" } },
      ],
    });
    expect(r.passed).toBe(false);
    expect(r.error).toMatch(/never settles/);
  });

  it("an empty circuit fails cleanly", () => {
    const r = check("and", builtin, { parts: [], wires: [] });
    expect(r.passed).toBe(false);
    expect(r.error).toBeUndefined();
  });

  it("the CPU is built from NAND gates only", () => {
    const sim = new Sim(compile("computer", builtin));
    expect(sim.gateCount).toBeGreaterThan(500);
    expect(sim.gateCount).toBeLessThan(5000);
  });
});

describe("assembler and emulator", () => {
  it("assembles every sample without errors", () => {
    for (const s of SAMPLES) expect(assemble(s.source).errors, s.name).toEqual([]);
  });

  it("runs Fibonacci", () => {
    const e = new Emulator(assemble(SAMPLES.find((s) => s.id === "fib")!.source).words);
    e.run();
    expect(e.halted).toBe(true);
    expect(e.outs).toEqual([1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233]);
  });

  it("counts, multiplies and counts down", () => {
    const run = (id: string) => {
      const e = new Emulator(assemble(SAMPLES.find((s) => s.id === id)!.source).words);
      e.run();
      return e.outs;
    };
    expect(run("count")).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(run("mul")).toEqual([42]);
    expect(run("countdown")).toEqual([5, 4, 3, 2, 1, 0, 255]);
  });

  it("reports errors with line numbers", () => {
    const r = assemble("ldi 1\nfoo 3\nld nowhere\naddi 300\n");
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4]);
  });

  it("the ROM view's disassembly assembles back to the same word", () => {
    for (const m of MNEMONICS) {
      const operands = m.arg === "none" ? [""] : m.arg === "value" ? ["-128", "-1", "0", "7", "255"] : ["0", "9", "255"];
      for (const o of operands) {
        const w = assemble(`${m.name} ${o}`).words[0];
        expect(assemble(disassemble(w)).words[0], `${m.name} ${o}`).toBe(w);
      }
    }
  });

  it("names that match Object's built-in properties are ordinary labels", () => {
    const ok = assemble("constructor:\n  ldi 1\n__proto__:\n  out\n  jmp constructor\n  jmp __proto__\n");
    expect(ok.errors).toEqual([]);
    expect(ok.symbols.constructor).toBe(0);
    expect(ok.symbols.__proto__).toBe(1);
    expect(ok.words.slice(2)).toEqual([assemble("jmp 0").words[0], assemble("jmp 1").words[0]]);
    // an undefined name is an error, even one that Object.prototype has
    expect(assemble("ld constructor\nld tostring\n").errors.map((e) => e.line)).toEqual([1, 2]);
  });

  it("the gate-level CPU matches the emulator on Fibonacci", () => {
    const words = assemble(SAMPLES.find((s) => s.id === "fib")!.source).words;
    const sim = new Sim(compile("computer", builtin));
    sim.loadRom(words);
    sim.set({ rst: 1 });
    sim.tick();
    sim.set({ rst: 0 });
    const outs: number[] = [];
    const ldOut = sim.net.probes.get(findPath(sim, "decoder"))!.ldOut;
    for (let t = 0; t < 400; t++) {
      const writing = sim.get(ldOut);
      sim.tick();
      if (writing) outs.push(sim.outputs().out);
    }
    expect(outs.slice(0, 13)).toEqual([1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233]);
  });
});

describe("the gate-level CPU and the emulator agree", () => {
  // Found 31 Dec 2026: the reset tick ran the program's first instruction once, so a program starting with
  // "addi 1" counted from 2 on the gate-level CPU and from 1 in the emulator.
  it("a program that starts with addi 1 counts from 1", () => {
    const words = assemble("loop: addi 1\nout\njmp loop").words;
    const sim = new Sim(compile("computer", builtin));
    sim.resetComputer(words);
    expect(sim.outputs().out).toBe(0);
    const outs: number[] = [];
    for (let t = 0; t < 9; t++) {
      const writes = !!(words[t % 3] & 0x100);
      sim.tick();
      if (writes) outs.push(sim.outputs().out);
    }
    expect(outs).toEqual([1, 2, 3]);
  });

  it("on 300 random programs, tick for tick (every instruction word, jumps inside the program)", () => {
    const net = compile("computer", builtin);
    let seed = 7;
    const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32);
    for (let p = 0; p < 300; p++) {
      const n = 1 + Math.floor(rand() * 40);
      const words = Array.from({ length: n }, () =>
        rand() < 0.15 ? 0x8000 | (Math.floor(rand() * 8) << 12) | Math.floor(rand() * n) : Math.floor(rand() * 0x8000),
      );
      const emu = new Emulator(words);
      const sim = new Sim(net);
      sim.resetComputer(words);
      for (let t = 0; t < 200; t++) {
        emu.step();
        sim.tick();
        // 60,000 comparisons: call expect only on a mismatch, so it reports the first one without the cost of 120,000 matchers.
        if (sim.outputs().out !== emu.out || sim.ram.some((v, i) => v !== emu.ram[i])) {
          expect(sim.outputs().out, `program ${p}, tick ${t + 1}`).toBe(emu.out);
          expect([...sim.ram], `program ${p}, tick ${t + 1}`).toEqual([...emu.ram]);
        }
      }
    }
    // A slow or busy machine takes several seconds here (3.3 s on GitHub, 5.5 s in a 4-core cloud box): more room than vitest's 5 s default.
  }, 30_000);
});

function findPath(sim: Sim, kind: string): string {
  for (const [path, k] of sim.net.kinds) if (k === kind && !path.includes("/")) return path;
  throw new Error(`no ${kind}`);
}

it("chip lookup throws on unknown ids", () => {
  expect(() => chip("nope")).toThrow();
});
