import { chip, widthOf } from "../sim/chips";
import { G, ioLayout, partSize, pinOffset } from "../sim/layout";
import type { Circuit, End, Part, Wire } from "../sim/types";
import { bounds, circuitInputs, el, endPoint, label, wirePath, type Bounds } from "./render";

export interface ViewOptions {
  chipId: string;
  editable: boolean;
  /** Current value on a source end (circuit input or part output). */
  value?: (end: End) => number | undefined;
  /** Wave in which a source end last changed (for pulses), or -1. */
  wave?: (end: End) => number;
  onChange?: (c: Circuit) => void;
  onOpen?: (part: Part) => void;
  onToggleInput?: (pin: string) => void;
  onMessage?: (text: string) => void;
  /** Accessible name for the whole drawing. */
  title: string;
}

type Sel = { kind: "part"; id: string } | { kind: "wire"; index: number } | null;
interface PinRef {
  end: End;
  side: "from" | "to";
}

const key = (e: End) => `${e.part}:${e.pin}`;
const snap = (v: number) => Math.round(v);

/** SVG circuit editor and viewer. Re-renders fully on structural changes and only recolours wires on value changes. */
export class CircuitView {
  readonly svg: SVGSVGElement;
  private circuit: Circuit;
  private sel: Sel = null;
  private pending: PinRef | null = null;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private vb: Bounds = { x: 0, y: 0, w: 400, h: 300 };
  private drag:
    | { kind: "part"; id: string; dx: number; dy: number; moved: boolean; start: string }
    | { kind: "pan"; x: number; y: number; vb: Bounds; moved: boolean }
    | { kind: "wire"; from: PinRef; moved: boolean; x0: number; y0: number }
    | null = null;
  private draft?: SVGPathElement;
  private wireEls: { wire: Wire; path: SVGPathElement; text?: SVGTextElement }[] = [];
  private outEls: { pin: string; text: SVGTextElement; width: number }[] = [];
  private inEls: { pin: string; text: SVGTextElement; width: number }[] = [];
  private nextId = 1;

  constructor(
    host: HTMLElement,
    circuit: Circuit,
    private opts: ViewOptions,
  ) {
    this.circuit = structuredClone(circuit);
    this.bumpIds();
    this.svg = el("svg", { class: "cv", role: "group", "aria-label": opts.title, tabindex: -1 });
    host.replaceChildren(this.svg);
    this.fit();
    this.render();
    this.bind();
  }

  get value(): Circuit {
    return structuredClone(this.circuit);
  }

  /** Replace the circuit (load built-in, clear...). Undoable. */
  set(c: Circuit, undoable = true): void {
    if (undoable) this.remember();
    this.circuit = structuredClone(c);
    this.bumpIds();
    this.sel = null;
    this.pending = null;
    this.render();
    this.changed();
  }

  private bumpIds(): void {
    for (const p of this.circuit.parts) {
      const n = Number(/(\d+)$/.exec(p.id)?.[1] ?? 0);
      if (n >= this.nextId) this.nextId = n + 1;
    }
  }

  private remember(): void {
    this.undoStack.push(JSON.stringify(this.circuit));
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
  }

  undo(): void {
    const s = this.undoStack.pop();
    if (!s) return;
    this.redoStack.push(JSON.stringify(this.circuit));
    this.circuit = JSON.parse(s);
    this.sel = null;
    this.render();
    this.changed();
  }

  redo(): void {
    const s = this.redoStack.pop();
    if (!s) return;
    this.undoStack.push(JSON.stringify(this.circuit));
    this.circuit = JSON.parse(s);
    this.sel = null;
    this.render();
    this.changed();
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  get hasSelection(): boolean {
    return this.sel !== null;
  }

  private changed(): void {
    this.opts.onChange?.(this.value);
  }

  addPart(chipId: string): void {
    this.remember();
    const def = chip(chipId);
    const size = partSize(def);
    // First free spot near the middle of the view.
    const cx = Math.round((this.vb.x + this.vb.w / 2) / G - size.w / 2);
    const cy = Math.round((this.vb.y + this.vb.h / 2) / G - size.h / 2);
    const free = (x: number, y: number) =>
      this.circuit.parts.every((p) => {
        const s = partSize(chip(p.chip));
        return x + size.w + 1 <= p.x || p.x + s.w + 1 <= x || y + size.h <= p.y || p.y + s.h <= y;
      });
    let at = { x: cx, y: cy };
    search: for (let r = 0; r < 30; r++) {
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (free(cx + dx * 2, cy + dy * 2)) {
            at = { x: cx + dx * 2, y: cy + dy * 2 };
            break search;
          }
        }
    }
    const part: Part = { id: `p${this.nextId++}`, chip: chipId, ...at, ...(chipId === "const8" ? { param: 0 } : {}) };
    this.circuit.parts.push(part);
    this.sel = { kind: "part", id: part.id };
    this.render();
    this.changed();
    this.focusPart(part.id);
  }

  deleteSelection(): void {
    if (!this.sel) return;
    this.remember();
    if (this.sel.kind === "part") {
      const id = this.sel.id;
      this.circuit.parts = this.circuit.parts.filter((p) => p.id !== id);
      this.circuit.wires = this.circuit.wires.filter((w) => w.from.part !== id && w.to.part !== id);
    } else {
      this.circuit.wires.splice(this.sel.index, 1);
    }
    this.sel = null;
    this.render();
    this.changed();
    this.svg.focus();
  }

  setParam(id: string, value: number): void {
    const p = this.circuit.parts.find((x) => x.id === id);
    if (!p) return;
    this.remember();
    p.param = Math.max(0, Math.min(255, Math.round(value)));
    this.render();
    this.changed();
  }

  selectedPart(): Part | undefined {
    return this.sel?.kind === "part" ? this.circuit.parts.find((p) => p.id === (this.sel as { id: string }).id) : undefined;
  }

  /** Width of a pin on either side. */
  private pinWidth(r: PinRef): number {
    const def = chip(this.opts.chipId);
    if (!r.end.part) return widthOf(r.side === "from" ? def.inputs : def.outputs, r.end.pin);
    const p = this.circuit.parts.find((x) => x.id === r.end.part);
    if (!p) return 0;
    const pd = chip(p.chip);
    return widthOf(r.side === "from" ? pd.outputs : pd.inputs, r.end.pin);
  }

  private connect(a: PinRef, b: PinRef): void {
    if (a.side === b.side) {
      this.opts.onMessage?.(a.side === "from" ? "Wire an output to an input." : "Wire an input to an output.");
      return;
    }
    const from = a.side === "from" ? a : b;
    const to = a.side === "to" ? a : b;
    const wf = this.pinWidth(from);
    const wt = this.pinWidth(to);
    if (wf !== wt) {
      this.opts.onMessage?.(`Those pins carry ${wf} and ${wt} bits. Use Split or Join to change widths.`);
      return;
    }
    this.remember();
    this.circuit.wires = this.circuit.wires.filter((w) => key(w.to) !== key(to.end));
    this.circuit.wires.push({ from: { ...from.end }, to: { ...to.end } });
    this.opts.onMessage?.("Wired.");
    this.render();
    this.changed();
  }

  private pinClicked(r: PinRef): void {
    if (!this.opts.editable) {
      if (r.side === "from" && !r.end.part) this.opts.onToggleInput?.(r.end.pin);
      return;
    }
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      if (key(p.end) === key(r.end) && p.side === r.side) {
        this.render();
        return;
      }
      this.connect(p, r);
      return;
    }
    this.pending = r;
    this.opts.onMessage?.("Now pick the pin to wire it to. Escape cancels.");
    this.render();
  }

  // ---------- view box ----------
  fit(): void {
    const b = bounds(this.opts.chipId, this.circuit);
    this.vb = { ...b };
    this.applyViewBox();
  }

  zoom(f: number, cx = this.vb.x + this.vb.w / 2, cy = this.vb.y + this.vb.h / 2): void {
    const w = Math.min(6000, Math.max(120, this.vb.w * f));
    const h = (this.vb.h * w) / this.vb.w;
    this.vb = { x: cx - ((cx - this.vb.x) * w) / this.vb.w, y: cy - ((cy - this.vb.y) * h) / this.vb.h, w, h };
    this.applyViewBox();
  }

  private applyViewBox(): void {
    this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
  }

  private toSvg(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const m = this.svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }

  // ---------- rendering ----------
  render(): void {
    const { chipId, editable } = this.opts;
    const s = this.svg;
    s.replaceChildren();
    s.classList.toggle("cv--edit", editable);
    el("title", {}, s).textContent = this.opts.title;
    const grid = el("rect", { class: "cv-bg", x: -5000, y: -5000, width: 10000, height: 10000 }, s);
    grid.dataset.bg = "1";
    const io = ioLayout(chipId, this.circuit);
    const gWires = el("g", { class: "cv-wires" }, s);
    const gParts = el("g", { class: "cv-parts" }, s);
    const gIO = el("g", { class: "cv-io" }, s);
    this.wireEls = [];
    this.outEls = [];
    this.inEls = [];

    // Circuit inputs (left) and outputs (right).
    for (const p of circuitInputs(chipId)) {
      const y = io.inY(p.name) * G;
      const x = io.inX * G;
      const g = el("g", { class: "cv-term cv-term--in" }, gIO);
      el("rect", { x: x - G * 1.5, y: y - G * 0.7, width: G * 3.5, height: G * 1.4, class: "cv-term__box" }, g);
      const t = el("text", { x: x - G * 1.2, y: y + 4, class: "cv-term__name" }, g);
      t.textContent = p.name;
      const v = el("text", { x: x + G * 1.6, y: y + 4, class: "cv-term__val", "text-anchor": "end" }, g);
      this.inEls.push({ pin: p.name, text: v, width: p.width });
      this.pin(g, { end: { part: "", pin: p.name }, side: "from" }, x + 2 * G, y, `Input ${p.name}${p.width > 1 ? `, ${p.width} bits` : ""}`);
      if (p.width === 1 && this.opts.onToggleInput) {
        g.classList.add("cv-term--toggle");
        g.dataset.toggle = p.name;
      }
    }
    for (const p of chip(chipId).outputs) {
      const y = io.outY(p.name) * G;
      const x = io.outX * G;
      const g = el("g", { class: "cv-term cv-term--out" }, gIO);
      el("rect", { x: x - G * 2, y: y - G * 0.7, width: G * 3.5, height: G * 1.4, class: "cv-term__box" }, g);
      const v = el("text", { x: x - G * 1.7, y: y + 4, class: "cv-term__val" }, g);
      const t = el("text", { x: x + G * 1.2, y: y + 4, class: "cv-term__name", "text-anchor": "end" }, g);
      t.textContent = p.name;
      this.outEls.push({ pin: p.name, text: v, width: p.width });
      this.pin(g, { end: { part: "", pin: p.name }, side: "to" }, x - 2 * G, y, `Output ${p.name}${p.width > 1 ? `, ${p.width} bits` : ""}`);
    }

    // Parts.
    for (const part of this.circuit.parts) {
      const def = chip(part.chip);
      const size = partSize(def);
      const g = el("g", { class: "cv-part", transform: `translate(${part.x * G} ${part.y * G})` }, gParts);
      g.dataset.part = part.id;
      if (this.sel?.kind === "part" && this.sel.id === part.id) g.classList.add("is-selected");
      if (def.primitive === "nand") g.classList.add("cv-part--nand");
      if (!def.primitive && this.opts.onOpen) g.classList.add("cv-part--open");
      const body = el("rect", { class: "cv-part__body", width: size.w * G, height: size.h * G }, g);
      body.dataset.part = part.id;
      const name = el("text", { class: "cv-part__name", x: (size.w * G) / 2, y: (size.h * G) / 2 + 5, "text-anchor": "middle" }, g);
      name.textContent = label(def, part);
      name.dataset.part = part.id;
      const opens = !!this.opts.onOpen && !def.primitive;
      const name2 = `${def.name} part${part.chip === "const8" ? ` set to ${part.param ?? 0}` : ""}`;
      if (editable || opens) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", `${name2}${opens ? ", press Enter to look inside" : ""}`);
      } else {
        g.setAttribute("role", "img");
        g.setAttribute("aria-label", name2);
      }
      // Pins sit in a sibling group, so no button is nested inside the part's button.
      const pins = el("g", { class: "cv-part-pins", transform: `translate(${part.x * G} ${part.y * G})` }, gParts);
      for (const p of def.inputs.filter((x) => !x.clock)) {
        const o = pinOffset(def, p.name, "in");
        this.pin(pins, { end: { part: part.id, pin: p.name }, side: "to" }, o.x * G, o.y * G, `${def.name} input ${p.name}`, p.name, def.inputs.length > 1);
      }
      for (const p of def.outputs) {
        const o = pinOffset(def, p.name, "out");
        this.pin(pins, { end: { part: part.id, pin: p.name }, side: "from" }, o.x * G, o.y * G, `${def.name} output ${p.name}`, p.name, def.outputs.length > 1);
      }
    }

    // Wires.
    this.circuit.wires.forEach((w, i) => {
      const a = endPoint(chipId, this.circuit, w.from, "from");
      const b = endPoint(chipId, this.circuit, w.to, "to");
      if (!a || !b) return;
      const d = wirePath(a, b);
      const width = this.pinWidth({ end: w.from, side: "from" });
      const g = el("g", { class: `cv-wire${width > 1 ? " cv-wire--bus" : ""}` }, gWires);
      if (this.sel?.kind === "wire" && this.sel.index === i) g.classList.add("is-selected");
      const hit = el("path", { d, class: "cv-wire__hit" }, g);
      hit.dataset.wire = String(i);
      const path = el("path", { d, class: "cv-wire__line" }, g);
      let text: SVGTextElement | undefined;
      if (width > 1) {
        text = el("text", { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 5, class: "cv-wire__val", "text-anchor": "middle" }, g);
      }
      this.wireEls.push({ wire: w, path, text });
    });

    if (this.pending) {
      const p = this.svg.querySelector(`[data-pin="${CSS.escape(key(this.pending.end) + "|" + this.pending.side)}"]`);
      p?.classList.add("is-pending");
    }
    this.draft = el("path", { class: "cv-draft" }, s);
    this.paint();
  }

  private pin(g: SVGGElement, r: PinRef, x: number, y: number, name: string, text?: string, showName = false): void {
    const pg = el("g", this.opts.editable ? { class: `cv-pin cv-pin--${r.side}`, tabindex: 0, role: "button", "aria-label": name } : { class: `cv-pin cv-pin--${r.side}`, "aria-hidden": "true" }, g);
    pg.dataset.pin = `${key(r.end)}|${r.side}`;
    el("title", {}, pg).textContent = name;
    el("circle", { cx: x, cy: y, r: 9, class: "cv-pin__hit" }, pg);
    el("circle", { cx: x, cy: y, r: 4, class: "cv-pin__dot" }, pg);
    if (text && showName) {
      const t = el("text", { x: r.side === "to" ? x + 6 : x - 6, y: y + 3.5, class: "cv-pin__name", "text-anchor": r.side === "to" ? "start" : "end" }, g);
      t.textContent = text;
    }
  }

  /** Recolour wires and terminal values from the current simulation, and replay pulses. */
  paint(pulse = false): void {
    const value = this.opts.value;
    if (!value) return;
    for (const { wire, path, text } of this.wireEls) {
      const v = value(wire.from);
      const g = path.parentNode as SVGGElement;
      g.classList.toggle("is-on", !!v);
      g.classList.toggle("is-unknown", v === undefined);
      if (text) text.textContent = v === undefined ? "" : String(v);
      if (pulse && this.opts.wave) {
        const wv = this.opts.wave(wire.from);
        g.classList.remove("is-pulse");
        if (wv >= 0) {
          void g.getBoundingClientRect();
          g.style.setProperty("--wave", String(Math.min(wv, 40)));
          g.classList.add("is-pulse");
        }
      }
    }
    for (const t of this.inEls) {
      const v = value({ part: "", pin: t.pin });
      t.text.textContent = v === undefined ? "" : String(v);
      t.text.parentElement?.classList.toggle("is-on", !!v && t.width === 1);
    }
  }

  /** Outputs are sinks, so their values come from the page (it knows the compiled outputs). */
  paintOutputs(values: Record<string, number | undefined>): void {
    for (const t of this.outEls) {
      const v = values[t.pin];
      t.text.textContent = v === undefined ? "" : String(v);
      t.text.parentElement?.classList.toggle("is-on", !!v && t.width === 1);
    }
  }

  private focusPart(id: string): void {
    this.svg.querySelector<SVGGElement>(`.cv-part[data-part="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  // ---------- input ----------
  private pinAt(e: Event | PointerEvent): PinRef | null {
    let t = e.target as Element | null;
    if (e instanceof PointerEvent && e.type === "pointerup") t = document.elementFromPoint(e.clientX, e.clientY);
    const pg = t?.closest?.("[data-pin]") as SVGGElement | null;
    if (!pg || !this.svg.contains(pg)) return null;
    const [k, side] = pg.dataset.pin!.split("|");
    const i = k.indexOf(":");
    return { end: { part: k.slice(0, i), pin: k.slice(i + 1) }, side: side as "from" | "to" };
  }

  private lastPress?: { id: string; t: number };

  private bind(): void {
    const s = this.svg;
    s.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const pin = this.pinAt(e);
      const target = e.target as Element;
      const partEl = target.closest?.(".cv-part") as SVGGElement | null;
      const toggle = target.closest?.("[data-toggle]") as SVGGElement | null;
      if (pin && this.opts.editable) {
        const p = this.toSvg(e);
        this.drag = { kind: "wire", from: pin, moved: false, x0: p.x, y0: p.y };
      } else if (toggle && !pin) {
        this.opts.onToggleInput?.(toggle.dataset.toggle!);
        return;
      } else if (partEl && !pin) {
        const id = partEl.dataset.part!;
        const part = this.circuit.parts.find((x) => x.id === id)!;
        const p = this.toSvg(e);
        this.drag = { kind: "part", id, dx: p.x / G - part.x, dy: p.y / G - part.y, moved: false, start: JSON.stringify(this.circuit) };
      } else {
        this.drag = { kind: "pan", x: e.clientX, y: e.clientY, vb: { ...this.vb }, moved: false };
      }
      s.setPointerCapture(e.pointerId);
    });
    s.addEventListener("pointermove", (e) => {
      const d = this.drag;
      if (!d) return;
      if (d.kind === "pan") {
        const m = s.getScreenCTM();
        if (!m) return;
        const dx = (e.clientX - d.x) / m.a;
        const dy = (e.clientY - d.y) / m.d;
        if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 3) d.moved = true;
        this.vb = { ...d.vb, x: d.vb.x - dx, y: d.vb.y - dy };
        this.applyViewBox();
      } else if (d.kind === "part" && this.opts.editable) {
        const p = this.toSvg(e);
        const part = this.circuit.parts.find((x) => x.id === d.id);
        if (!part) return;
        const nx = snap(p.x / G - d.dx);
        const ny = snap(p.y / G - d.dy);
        if (nx !== part.x || ny !== part.y) {
          if (!d.moved) this.undoStack.push(d.start);
          d.moved = true;
          part.x = nx;
          part.y = ny;
          this.render();
        }
      } else if (d.kind === "wire") {
        const p = this.toSvg(e);
        if (Math.hypot(p.x - d.x0, p.y - d.y0) > 6) d.moved = true;
        if (d.moved && this.draft) {
          const a = endPoint(this.opts.chipId, this.circuit, d.from.end, d.from.side)!;
          this.draft.setAttribute("d", d.from.side === "from" ? wirePath(a, p) : wirePath(p, a));
        }
      }
    });
    s.addEventListener("pointerup", (e) => {
      const d = this.drag;
      this.drag = null;
      if (!d) return;
      if (d.kind === "wire") {
        this.draft?.setAttribute("d", "");
        const target = this.pinAt(e);
        if (d.moved && target) {
          this.pending = null;
          this.connect(d.from, target);
        } else if (!d.moved) this.pinClicked(d.from);
        return;
      }
      if (d.kind === "part") {
        if (d.moved) {
          this.redoStack = [];
          this.changed();
        } else {
          // A second press on the same part within 400 ms opens it. (A native dblclick never fires here:
          // the first press re-renders, so the pressed element is gone before the click completes.)
          const now = performance.now();
          const again = this.lastPress?.id === d.id && now - this.lastPress.t < 400;
          this.lastPress = again ? undefined : { id: d.id, t: now };
          const part = this.circuit.parts.find((x) => x.id === d.id);
          if (again && part && !chip(part.chip).primitive && this.opts.onOpen) {
            this.opts.onOpen(part);
            return;
          }
          this.sel = { kind: "part", id: d.id };
          this.render();
          this.focusPart(d.id);
          this.changed();
        }
        return;
      }
      if (!d.moved) {
        const w = (e.target as Element).closest?.("[data-wire]") as SVGElement | null;
        this.pending = null;
        this.sel = w && this.opts.editable ? { kind: "wire", index: Number(w.dataset.wire) } : null;
        this.render();
        this.changed();
      }
    });
    s.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const p = this.toSvg(e);
        this.zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
      },
      { passive: false },
    );
    s.addEventListener("keydown", (e) => {
      const t = e.target as Element;
      const pin = this.pinAt(e);
      if ((e.key === "Enter" || e.key === " ") && pin) {
        e.preventDefault();
        this.pinClicked(pin);
        return;
      }
      const partEl = t.closest?.(".cv-part") as SVGGElement | null;
      if (e.key === "Escape") {
        this.pending = null;
        this.sel = null;
        this.render();
        this.changed();
        return;
      }
      if (partEl && !pin) {
        const id = partEl.dataset.part!;
        const part = this.circuit.parts.find((x) => x.id === id)!;
        const move: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (!chip(part.chip).primitive && this.opts.onOpen) this.opts.onOpen(part);
          else {
            this.sel = { kind: "part", id };
            this.render();
            this.focusPart(id);
            this.changed();
          }
        } else if (move[e.key] && this.opts.editable) {
          e.preventDefault();
          this.remember();
          part.x += move[e.key][0];
          part.y += move[e.key][1];
          this.sel = { kind: "part", id };
          this.render();
          this.focusPart(id);
          this.changed();
        } else if ((e.key === "Delete" || e.key === "Backspace") && this.opts.editable) {
          e.preventDefault();
          this.sel = { kind: "part", id };
          this.deleteSelection();
        }
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && this.sel && this.opts.editable) {
        e.preventDefault();
        this.deleteSelection();
      }
    });
  }
}
