import { chip } from "./chips";
import type { ChipDef, Circuit, Part } from "./types";

/** Grid size in SVG units. Parts and pins sit on this grid. */
export const G = 20;
export const PART_W = 5; // grid units

export function partSize(def: ChipDef): { w: number; h: number } {
  const vis = def.inputs.filter((x) => !x.clock).length;
  const rows = Math.max(vis, def.outputs.length, 1);
  return { w: PART_W, h: rows + 1 };
}

/** Pin position in grid units, relative to the part's top-left corner. */
export function pinOffset(def: ChipDef, pin: string, side: "in" | "out"): { x: number; y: number } {
  const list = side === "in" ? def.inputs.filter((x) => !x.clock) : def.outputs;
  const i = list.findIndex((x) => x.name === pin);
  const { h } = partSize(def);
  const top = (h - list.length) / 2 + 0.5;
  return { x: side === "in" ? 0 : PART_W, y: Math.round((top + i) * 2) / 2 };
}

/** Where the circuit's own pins sit, in grid units: inputs down the left edge, outputs down the right. */
export function ioLayout(chipId: string, circuit: Circuit): { inX: number; outX: number; inY: (pin: string) => number; outY: (pin: string) => number } {
  const def = chip(chipId);
  const ins = def.inputs.filter((x) => !(x.clock && chipId !== "dff"));
  const maxX = circuit.parts.reduce((m, p) => Math.max(m, p.x + PART_W), 6);
  const maxY = circuit.parts.reduce((m, p) => Math.max(m, p.y + partSize(chip(p.chip)).h), 4);
  const yOf = (list: { name: string }[], name: string) => {
    const i = list.findIndex((x) => x.name === name);
    const start = Math.max(1, Math.round((maxY - (list.length - 1) * 2) / 2));
    return start + i * 2;
  };
  return {
    inX: -4,
    outX: maxX + 4,
    inY: (n) => yOf(ins, n),
    outY: (n) => yOf(def.outputs, n),
  };
}

/** Layered layout for generated circuits: each part goes one column right of the parts that feed it. */
export function autoLayout(chipId: string, circuit: Circuit): Circuit {
  const byId = new Map(circuit.parts.map((p) => [p.id, p]));
  const feeds = new Map<string, string[]>();
  for (const w of circuit.wires) {
    if (!w.to.part || !w.from.part) continue;
    const list = feeds.get(w.to.part) ?? [];
    list.push(w.from.part);
    feeds.set(w.to.part, list);
  }
  const col = new Map<string, number>();
  const visiting = new Set<string>();
  const colOf = (id: string): number => {
    if (col.has(id)) return col.get(id)!;
    if (visiting.has(id)) return 0; // feedback loop (latches): break it here
    visiting.add(id);
    const c = Math.max(-1, ...(feeds.get(id) ?? []).map(colOf)) + 1;
    visiting.delete(id);
    col.set(id, c);
    return c;
  };
  circuit.parts.forEach((p) => colOf(p.id));
  const columns: Part[][] = [];
  for (const p of circuit.parts) (columns[col.get(p.id)!] ??= []).push(p);
  const parts: Part[] = [];
  columns.forEach((list, c) => {
    let y = 0;
    for (const p of list ?? []) {
      const h = partSize(chip(p.chip)).h;
      parts.push({ ...byId.get(p.id)!, x: c * (PART_W + 4), y });
      y += h + 1;
    }
  });
  void chipId;
  return { parts, wires: circuit.wires };
}
