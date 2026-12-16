import { chip } from "../sim/chips";
import { G, ioLayout, partSize, pinOffset } from "../sim/layout";
import type { ChipDef, Circuit, End, Part } from "../sim/types";

const NS = "http://www.w3.org/2000/svg";

export function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

export interface Point {
  x: number;
  y: number;
}

/** Visible (non-clock) inputs of the circuit itself; the flip-flop level shows its clock as a real input. */
export const circuitInputs = (chipId: string) => chip(chipId).inputs.filter((p) => !(p.clock && chipId !== "dff"));

/** Position of a wire end in SVG units. */
export function endPoint(chipId: string, circuit: Circuit, end: End, side: "from" | "to"): Point | undefined {
  if (!end.part) {
    const io = ioLayout(chipId, circuit);
    return side === "from" ? { x: io.inX * G + 2 * G, y: io.inY(end.pin) * G } : { x: io.outX * G - 2 * G, y: io.outY(end.pin) * G };
  }
  const part = circuit.parts.find((p) => p.id === end.part);
  if (!part) return undefined;
  const def = chip(part.chip);
  const o = pinOffset(def, end.pin, side === "from" ? "out" : "in");
  return { x: (part.x + o.x) * G, y: (part.y + o.y) * G };
}

export function wirePath(a: Point, b: Point): string {
  const dx = Math.max(30, Math.abs(b.x - a.x) / 2);
  return `M${a.x} ${a.y} C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`;
}

export const label = (def: ChipDef, part?: Part): string => (def.id === "const8" ? String(part?.param ?? 0) : def.name);

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bounding box of a circuit including its own pins, in SVG units. */
export function bounds(chipId: string, circuit: Circuit): Bounds {
  const io = ioLayout(chipId, circuit);
  let x0 = io.inX * G - G;
  let x1 = io.outX * G + G;
  let y0 = 0;
  let y1 = G * 3;
  for (const p of circuit.parts) {
    const s = partSize(chip(p.chip));
    x0 = Math.min(x0, p.x * G - G);
    x1 = Math.max(x1, (p.x + s.w) * G + G);
    y0 = Math.min(y0, p.y * G - G);
    y1 = Math.max(y1, (p.y + s.h) * G + G);
  }
  const ins = circuitInputs(chipId);
  const outs = chip(chipId).outputs;
  for (const p of ins) y1 = Math.max(y1, io.inY(p.name) * G + 2 * G);
  for (const p of outs) y1 = Math.max(y1, io.outY(p.name) * G + 2 * G);
  return { x: x0 - G, y: y0 - G, w: x1 - x0 + 2 * G, h: y1 - y0 + G };
}

