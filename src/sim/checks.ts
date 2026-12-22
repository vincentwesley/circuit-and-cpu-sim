import { assemble } from "../cpu/assembler";
import { Emulator } from "../cpu/emulator";
import { SAMPLES } from "../cpu/programs";
import { chip } from "./chips";
import { Sim, UnstableError } from "./engine";
import { CircuitError, compile, type Resolver } from "./netlist";
import type { Circuit } from "./types";

/** One test step: set inputs, optionally tick the clock, then compare outputs (undefined = don't care). */
export interface Step {
  set: Record<string, number>;
  tick?: boolean;
  expect: Record<string, number | undefined>;
}

export interface Row {
  set: Record<string, number>;
  tick: boolean;
  expect: Record<string, number | undefined>;
  got: Record<string, number>;
  ok: boolean;
}

export interface Result {
  passed: boolean;
  rows: Row[];
  /** Total checks and how many passed (rows can be many more than the table shows). */
  total: number;
  failed: number;
  error?: string;
  /** For the computer level: which sample program failed. */
  program?: string;
  gates: number;
}

/** Deterministic pseudo-random numbers so tests are the same every run. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0);
}

const EDGE8 = [0, 1, 2, 127, 128, 129, 254, 255, 0x55, 0xaa, 0x0f, 0xf0];

/** All input combinations for small chips, edge cases plus random samples for wide ones. */
function vectors(id: string): Record<string, number>[] {
  const ins = chip(id).inputs.filter((p) => !p.clock);
  const totalBits = ins.reduce((n, p) => n + p.width, 0);
  if (totalBits <= 11) {
    return Array.from({ length: 1 << totalBits }, (_, k) => {
      let at = 0;
      return Object.fromEntries(ins.map((p) => [p.name, (k >> (at += p.width) - p.width) & ((1 << p.width) - 1)]));
    }).map((v) => Object.fromEntries(Object.entries(v)));
  }
  const rnd = lcg(id.length * 7919 + totalBits);
  const out: Record<string, number>[] = [];
  const pick = (w: number, k: number) => (w === 8 ? EDGE8[k % EDGE8.length] : w === 16 ? rnd() & 0xffff : k % (1 << w));
  for (let k = 0; k < 48; k++) out.push(Object.fromEntries(ins.map((p, j) => [p.name, pick(p.width, k + j * 5)])));
  for (let k = 0; k < 80; k++) out.push(Object.fromEntries(ins.map((p) => [p.name, rnd() & ((1 << p.width) - 1)])));
  return out;
}

function seqSteps(id: string): Step[] | undefined {
  switch (id) {
    case "latch":
      return [
        { set: { d: 1, st: 1 }, expect: { q: 1 } },
        { set: { d: 1, st: 0 }, expect: { q: 1 } },
        { set: { d: 0, st: 0 }, expect: { q: 1 } },
        { set: { d: 0, st: 1 }, expect: { q: 0 } },
        { set: { d: 0, st: 0 }, expect: { q: 0 } },
        { set: { d: 1, st: 0 }, expect: { q: 0 } },
        { set: { d: 1, st: 1 }, expect: { q: 1 } },
        { set: { d: 0, st: 1 }, expect: { q: 0 } },
      ];
    case "dff":
      return [
        { set: { d: 1, clk: 0 }, expect: { q: undefined } },
        { set: { d: 1, clk: 1 }, expect: { q: 1 } },
        { set: { d: 0, clk: 1 }, expect: { q: 1 } },
        { set: { d: 0, clk: 0 }, expect: { q: 1 } },
        { set: { d: 0, clk: 1 }, expect: { q: 0 } },
        { set: { d: 1, clk: 1 }, expect: { q: 0 } },
        { set: { d: 1, clk: 0 }, expect: { q: 0 } },
        { set: { d: 1, clk: 1 }, expect: { q: 1 } },
        { set: { d: 0, clk: 0 }, expect: { q: 1 } },
      ];
    case "reg1":
    case "reg8": {
      const max = id === "reg1" ? 1 : 255;
      const rnd = lcg(42);
      const steps: Step[] = [];
      let q = 0;
      steps.push({ set: { d: 0, ld: 1 }, tick: true, expect: { q: 0 } });
      for (let k = 0; k < 24; k++) {
        const d = id === "reg1" ? k & 1 ^ ((k >> 2) & 1) : rnd() & max;
        const ld = (k % 3 === 0 || k % 5 === 1) ? 1 : 0;
        steps.push({ set: { d, ld }, expect: { q } });
        if (ld) q = d;
        steps.push({ set: { d, ld }, tick: true, expect: { q } });
      }
      return steps;
    }
    case "counter": {
      const steps: Step[] = [{ set: { d: 0, jmp: 0, rst: 1 }, tick: true, expect: { out: 0 } }];
      let out = 0;
      const plan: [number, number, number][] = [
        [0, 0, 0], [0, 0, 0], [0, 0, 0], [9, 0, 0], [200, 1, 0], [0, 0, 0], [0, 0, 0], [254, 1, 0], [0, 0, 0],
        [0, 0, 0], [0, 0, 0], [17, 0, 1], [0, 0, 0], [77, 1, 1], [5, 1, 0], [0, 0, 0],
      ];
      for (const [d, jmp, rst] of plan) {
        steps.push({ set: { d, jmp, rst }, expect: { out } });
        out = rst ? 0 : jmp ? d : (out + 1) & 0xff;
        steps.push({ set: { d, jmp, rst }, tick: true, expect: { out } });
      }
      return steps;
    }
  }
  return undefined;
}

/** Test steps for a chip: sequences for memory chips, input sweeps for the rest. */
export function stepsFor(id: string): Step[] {
  const seq = seqSteps(id);
  if (seq) return seq;
  const spec = chip(id).spec;
  if (!spec) return [];
  return vectors(id).map((set) => ({ set, expect: spec(set) }));
}

const fmt = (e: unknown) => (e instanceof UnstableError || e instanceof CircuitError ? e.message : String(e));

/** Run a chip's tests against `circuit` (or the resolver's circuit). */
export function check(id: string, resolve: Resolver, circuit?: Circuit): Result {
  if (id === "computer") return checkComputer(resolve, circuit);
  let sim: Sim;
  try {
    sim = new Sim(compile(id, resolve, circuit));
  } catch (e) {
    return { passed: false, rows: [], total: 0, failed: 0, error: fmt(e), gates: 0 };
  }
  const rows: Row[] = [];
  let failed = 0;
  try {
    for (const s of stepsFor(id)) {
      sim.set(s.set);
      if (s.tick) sim.tick();
      const got = sim.outputs();
      const ok = Object.entries(s.expect).every(([k, v]) => v === undefined || got[k] === v);
      if (!ok) failed++;
      rows.push({ set: s.set, tick: !!s.tick, expect: s.expect, got, ok });
    }
  } catch (e) {
    return { passed: false, rows, total: rows.length, failed: failed + 1, error: fmt(e), gates: sim.gateCount };
  }
  return { passed: failed === 0 && rows.length > 0, rows, total: rows.length, failed, gates: sim.gateCount };
}

/** Run every sample program on the gate-level computer and compare it with the instruction-level emulator. */
function checkComputer(resolve: Resolver, circuit?: Circuit): Result {
  let net;
  try {
    net = compile("computer", resolve, circuit);
  } catch (e) {
    return { passed: false, rows: [], total: 0, failed: 0, error: fmt(e), gates: 0 };
  }
  const rows: Row[] = [];
  let failed = 0;
  let gates = 0;
  for (const sample of SAMPLES) {
    const { words } = assemble(sample.source);
    const emu = new Emulator(words);
    try {
      const sim = new Sim(net);
      gates = sim.gateCount;
      sim.loadRom(words);
      sim.set({ rst: 1 });
      sim.tick();
      sim.set({ rst: 0 });
      let wrote = false;
      let bad = false;
      for (let t = 0; t < 600 && !emu.halted; t++) {
        const before = emu.outs.length;
        emu.step();
        sim.tick();
        if (emu.outs.length > before) wrote = true;
        const got = sim.outputs().out;
        const ok = !wrote || got === emu.out;
        if (!ok && !bad) {
          bad = true;
          failed++;
          rows.push({ set: { tick: t + 1 }, tick: true, expect: { out: emu.out }, got: { out: got }, ok: false });
        }
      }
      if (!bad) rows.push({ set: { tick: emu.steps }, tick: true, expect: { out: emu.out }, got: { out: sim.outputs().out }, ok: true });
      if (bad) return { passed: false, rows, total: SAMPLES.length, failed, program: sample.name, gates };
    } catch (e) {
      return { passed: false, rows, total: SAMPLES.length, failed: failed + 1, error: fmt(e), program: sample.name, gates };
    }
  }
  return { passed: failed === 0, rows, total: SAMPLES.length, failed, gates };
}
