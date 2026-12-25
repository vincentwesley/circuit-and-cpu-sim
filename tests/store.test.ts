import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { check } from "../src/sim/checks";
import { CircuitError } from "../src/sim/netlist";
import { UnstableError } from "../src/sim/engine";
import { reference } from "../src/sim/reference";
import type { Circuit } from "../src/sim/types";
import { BACKUP_KEY, KEY, load, markSkipped, markSolved, parse, progress, read, resolver, saveDraft, saveProgram, statusOf } from "../src/app/store";

/** A working NOT: one NAND with both inputs on the circuit's input. */
const NOT: Circuit = {
  parts: [{ id: "p1", chip: "nand", x: 100, y: 60 }],
  wires: [
    { from: { part: "", pin: "in" }, to: { part: "p1", pin: "a" } },
    { from: { part: "", pin: "in" }, to: { part: "p1", pin: "b" } },
    { from: { part: "p1", pin: "out" }, to: { part: "", pin: "out" } },
  ],
};

/** The shape the first public version wrote (and still writes). */
const V1_SAVE = JSON.stringify({ v: 1, solved: { not: NOT }, skipped: { and: true }, drafts: { or: NOT }, program: "ldi 1\nout\nhlt" });

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, String(v));
  removeItem = (k: string) => void this.data.delete(k);
}

let ls: MemoryStorage;
beforeEach(() => {
  ls = new MemoryStorage();
  vi.stubGlobal("localStorage", ls);
});
afterEach(() => vi.unstubAllGlobals());

describe("saved progress: reading", () => {
  it("reads a save from the first version as it is", () => {
    const r = read(V1_SAVE);
    expect(r.lost).toBe(false);
    expect(r.progress).toEqual(JSON.parse(V1_SAVE));
    expect(check("not", (id) => r.progress.solved[id] ?? reference(id)).passed).toBe(true);
  });

  it("never throws on broken text and keeps every part that can still be used", () => {
    const broken = [
      "",
      "{",
      "null",
      "42",
      '"text"',
      "[]",
      JSON.stringify({ v: 1, solved: "x", drafts: [], skipped: null }),
      JSON.stringify({ v: 1, solved: { not: { parts: [{ id: "p1", chip: "nand", x: "a", y: 0 }], wires: [] } } }),
      JSON.stringify({ v: 1, solved: { not: { parts: [{ id: "p1", chip: "warp-core", x: 0, y: 0 }], wires: [] } } }),
      JSON.stringify({ v: 1, solved: { "no-such-level": NOT }, program: 12 }),
      JSON.stringify({ v: 1, solved: { not: { ...NOT, wires: [...NOT.wires, { from: null, to: { part: "", pin: "out" } }] } } }),
    ];
    for (const raw of broken) {
      const r = read(raw);
      expect(r.progress.v).toBe(1);
      if (raw) expect(r.lost, raw).toBe(true);
    }
  });

  it("keeps a draft's whole wires when one wire is broken, and the draft still compiles", () => {
    const raw = JSON.stringify({ v: 1, drafts: { not: { ...NOT, wires: [...NOT.wires, { from: { part: "p1" }, to: 7 }, "x"] } } });
    const r = read(raw);
    expect(r.lost).toBe(true);
    expect(r.progress.drafts.not.wires).toEqual(NOT.wires);
    expect(check("not", reference, r.progress.drafts.not).passed).toBe(true);
  });

  it("anything it keeps compiles or fails with a message, never a crash", () => {
    const odd = JSON.stringify({
      v: 1,
      drafts: {
        not: { parts: [{ id: "p1", chip: "nand", x: 0, y: 0 }, { id: "p1", chip: "nand", x: 9, y: 9 }], wires: [{ from: { part: "ghost", pin: "q" }, to: { part: "p1", pin: "zzz" } }] },
        and: { parts: [{ id: "p1", chip: "and", x: 0, y: 0, param: "x" }], wires: [{ from: { part: "", pin: "a" }, to: { part: "p1", pin: "a" } }] },
      },
    });
    const p = parse(odd);
    for (const [id, c] of Object.entries(p.drafts)) {
      try {
        check(id, (x) => p.solved[x] ?? reference(x), c);
      } catch (e) {
        expect(e instanceof CircuitError || e instanceof UnstableError).toBe(true);
      }
    }
  });
});

describe("saved progress: writing", () => {
  it("keeps a copy of text it couldn't fully read before the first save writes over it", () => {
    const raw = '{"v":1,"solved":{"not":' + JSON.stringify(NOT) + "},"; // cut off mid-write
    ls.setItem(KEY, raw);
    load();
    saveDraft("and", NOT);
    expect(ls.getItem(BACKUP_KEY)).toBe(raw);
    expect(parse(ls.getItem(KEY)).drafts.and).toEqual(NOT);
  });

  it("makes no copy when everything was read", () => {
    ls.setItem(KEY, V1_SAVE);
    load();
    saveDraft("and", NOT);
    expect(ls.getItem(BACKUP_KEY)).toBeNull();
    const p = parse(ls.getItem(KEY));
    expect(p.solved.not).toEqual(NOT);
    expect(p.skipped.and).toBe(true);
    expect(p.program).toBe("ldi 1\nout\nhlt");
  });

  it("never writes over a save from a newer version", () => {
    const newer = JSON.stringify({ v: 2, solved: { not: NOT }, somethingNew: [1, 2, 3] });
    ls.setItem(KEY, newer);
    load();
    expect(statusOf("not")).toBe("solved");
    saveDraft("and", NOT);
    markSolved("and", NOT);
    expect(ls.getItem(KEY)).toBe(newer);
  });

  it("two open tabs don't undo each other's progress", () => {
    ls.setItem(KEY, V1_SAVE);
    load(); // tab B opened earlier
    // Tab A (another copy of the page) solves "or" and writes it.
    const a = parse(ls.getItem(KEY));
    a.solved.or = NOT;
    ls.setItem(KEY, JSON.stringify(a));
    // Tab B, still holding the old state, saves a draft and skips a level.
    saveDraft("xor", NOT);
    markSkipped("half");
    const p = parse(ls.getItem(KEY));
    expect(p.solved.or).toEqual(NOT);
    expect(p.drafts.xor).toEqual(NOT);
    expect(p.skipped.half).toBe(true);
    expect(progress().solved.or).toEqual(NOT);
  });

  it("solving clears a skip, and solved chips are used inside later ones", () => {
    load();
    markSkipped("not");
    markSolved("not", NOT);
    expect(statusOf("not")).toBe("solved");
    expect(parse(ls.getItem(KEY)).skipped.not).toBeUndefined();
    expect(resolver("not")).toEqual(NOT);
  });

  it("saves the program text", () => {
    load();
    saveProgram("ldi 5\nout");
    expect(parse(ls.getItem(KEY)).program).toBe("ldi 5\nout");
  });

  it("works for this visit when storage is blocked", () => {
    vi.stubGlobal("localStorage", {
      getItem() {
        throw new DOMException("blocked", "SecurityError");
      },
      setItem() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    load();
    expect(() => saveDraft("not", NOT)).not.toThrow();
    expect(progress().drafts.not).toEqual(NOT);
  });
});
