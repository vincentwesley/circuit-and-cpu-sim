import { chip } from "./chips";
import type { ChipDef, Circuit } from "./types";

/** Net 0 is always 0, net 1 always 1, net 2 is the global clock. */
export const NET0 = 0;
export const NET1 = 1;
export const CLK = 2;

export interface Rom {
  addr: number[];
  data: number[];
}
export interface Ram {
  addr: number[];
  d: number[];
  st: number;
  q: number[];
}

/** Pin nets of one placed part, by pin name (LSB first). */
export type PinNets = Record<string, number[]>;

export interface Netlist {
  nets: number;
  /** NAND gates: a, b, out net per gate. */
  ga: Int32Array;
  gb: Int32Array;
  go: Int32Array;
  roms: Rom[];
  rams: Ram[];
  inputs: PinNets;
  outputs: PinNets;
  /** Every placed part at every depth, keyed by path like "p3/p1", with its pin nets. "" is the top circuit's own pins. */
  probes: Map<string, PinNets>;
  /** Which chip each path is, for drill-down. */
  kinds: Map<string, string>;
}

/** Returns the circuit to use for a chip: the player's own when solved, otherwise the built-in one. */
export type Resolver = (chipId: string) => Circuit;

export class CircuitError extends Error {}

const MAX_DEPTH = 40;

/** Flatten a chip and everything inside it into one list of NAND gates over numbered bit nets. */
export function compile(topId: string, resolve: Resolver, top?: Circuit): Netlist {
  const parent: number[] = [0, 1, 2];
  let count = 3;
  const fresh = (n: number): number[] => Array.from({ length: n }, () => (parent.push(count), count++));
  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  const union = (keep: number, other: number) => {
    // `keep` is a placeholder net nobody drives; point it at the real net. Constants and the clock stay roots.
    const a = find(keep);
    const b = find(other);
    if (a !== b) parent[a] = b;
  };
  const ga: number[] = [];
  const gb: number[] = [];
  const go: number[] = [];
  const roms: Rom[] = [];
  const rams: Ram[] = [];
  const probes = new Map<string, PinNets>();
  const kinds = new Map<string, string>();

  const inst = (def: ChipDef, ins: PinNets, path: string, depth: number, param: number | undefined, circuit?: Circuit): PinNets => {
    if (depth > MAX_DEPTH) throw new CircuitError("Chips are nested too deeply.");
    switch (def.primitive) {
      case "nand": {
        const out = fresh(1);
        ga.push(ins.a[0]);
        gb.push(ins.b[0]);
        go.push(out[0]);
        return { out };
      }
      case "const0":
        return { out: [NET0] };
      case "const1":
        return { out: [NET1] };
      case "const8":
        return { out: Array.from({ length: 8 }, (_, i) => (((param ?? 0) >> i) & 1 ? NET1 : NET0)) };
      case "split": {
        const all = ins.in;
        let at = 0;
        return Object.fromEntries(def.outputs.map((o) => [o.name, all.slice(at, (at += o.width))]));
      }
      case "join":
        return { [def.outputs[0].name]: def.inputs.flatMap((i) => ins[i.name]) };
      case "rom": {
        const data = fresh(16);
        roms.push({ addr: ins.addr, data });
        return { data };
      }
      case "ram": {
        const q = fresh(8);
        rams.push({ addr: ins.addr, d: ins.d, st: ins.st[0], q });
        return { q };
      }
    }
    const c = circuit ?? resolve(def.id);
    const src = new Map<string, number[]>();
    for (const pin of def.inputs) src.set(`:${pin.name}`, ins[pin.name]);
    const pre = new Map<string, PinNets>();
    for (const part of c.parts) {
      const pd = chip(part.chip);
      pre.set(part.id, Object.fromEntries(pd.outputs.map((o) => [o.name, fresh(o.width)])));
      for (const o of pd.outputs) src.set(`${part.id}:${o.name}`, pre.get(part.id)![o.name]);
    }
    const driver = new Map<string, string>();
    for (const w of c.wires) driver.set(`${w.to.part}:${w.to.pin}`, `${w.from.part}:${w.from.pin}`);
    const source = (to: string, width: number): number[] => {
      const from = driver.get(to);
      const nets = from === undefined ? undefined : src.get(from);
      return nets && nets.length === width ? nets : fresh(width);
    };
    for (const part of c.parts) {
      const pd = chip(part.chip);
      const pIns: PinNets = {};
      for (const pin of pd.inputs) pIns[pin.name] = pin.clock ? [CLK] : source(`${part.id}:${pin.name}`, pin.width);
      const sub = path ? `${path}/${part.id}` : part.id;
      kinds.set(sub, part.chip);
      const outs = inst(pd, pIns, sub, depth + 1, part.param);
      const mine = pre.get(part.id)!;
      for (const o of pd.outputs) outs[o.name].forEach((n, i) => union(mine[o.name][i], n));
      probes.set(sub, { ...pIns, ...mine });
    }
    const outs: PinNets = {};
    for (const pin of def.outputs) outs[pin.name] = source(`:${pin.name}`, pin.width);
    return outs;
  };

  const def = chip(topId);
  // The top circuit's clock pin is a real input in the flip-flop level; everywhere else clocks are global.
  const topIns: PinNets = Object.fromEntries(def.inputs.map((p) => [p.name, p.clock && topId !== "dff" ? [CLK] : fresh(p.width)]));
  kinds.set("", topId);
  const topOuts = inst(def, topIns, "", 0, undefined, top ?? resolve(topId));
  probes.set("", { ...topIns, ...topOuts });

  // Renumber nets to their roots, compactly, keeping 0, 1 and 2.
  const id = new Int32Array(count).fill(-1);
  id[0] = 0;
  id[1] = 1;
  id[2] = 2;
  let next = 3;
  const map = (n: number) => {
    const r = find(n);
    if (id[r] < 0) id[r] = next++;
    return id[r];
  };
  const mapAll = (pn: PinNets): PinNets => Object.fromEntries(Object.entries(pn).map(([k, v]) => [k, v.map(map)]));
  for (const [k, v] of probes) probes.set(k, mapAll(v));
  return {
    nets: Math.max(next, 3),
    ga: Int32Array.from(ga, map),
    gb: Int32Array.from(gb, map),
    go: Int32Array.from(go, map),
    roms: roms.map((r) => ({ addr: r.addr.map(map), data: r.data.map(map) })),
    rams: rams.map((r) => ({ addr: r.addr.map(map), d: r.d.map(map), st: map(r.st), q: r.q.map(map) })),
    inputs: mapAll(topIns),
    outputs: mapAll(topOuts),
    probes,
    kinds,
  };
}
