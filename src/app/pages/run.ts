import { animate } from "motion";
import { assemble, disassemble, MNEMONICS } from "../../cpu/assembler";
import { SAMPLES } from "../../cpu/programs";
import { chip, signed8 } from "../../sim/chips";
import { Sim, UnstableError } from "../../sim/engine";
import { ORDER } from "../../sim/levels";
import { compile, CircuitError } from "../../sim/netlist";
import type { Circuit } from "../../sim/types";
import { CircuitView } from "../circuit-view";
import { h, reducedMotion } from "../dom";
import { probeReader } from "../sim-view";
import { progress, resolver, saveProgram } from "../store";

/** Find the top-level part that plays a role in the computer, by what it is wired to. */
function roles(c: Circuit) {
  const into = (part: string, pin: string) => c.wires.find((w) => w.to.part === part && w.to.pin === pin)?.from;
  const pc = c.parts.find((p) => p.chip === "counter")?.id;
  const outWire = c.wires.find((w) => w.to.part === "" && w.to.pin === "out")?.from.part;
  const regA = c.parts.find((p) => p.chip === "reg8" && p.id !== outWire && into(p.id, "ld")?.pin === "ldA")?.id ?? c.parts.find((p) => p.chip === "reg8" && p.id !== outWire)?.id;
  return { pc, regA };
}

export function run(root: HTMLElement): () => void {
  const p = progress();
  const own = ORDER.filter((id) => p.solved[id]).length;
  const top = resolver("computer");
  const r = roles(top);
  let sim: Sim | null = null;
  let error = "";
  try {
    sim = new Sim(compile("computer", resolver));
  } catch (e) {
    error = e instanceof UnstableError || e instanceof CircuitError ? e.message : String(e);
  }

  let words: number[] = [];
  let lines: number[] = [];
  let outs: number[] = [];
  let halted = false;
  let ticks = 0;
  let timer = 0;
  let path = "";

  const source = h("textarea", { class: "asm", spellcheck: false, rows: 18, "aria-label": "Assembly program", "aria-describedby": "asm-help" }) as HTMLTextAreaElement;
  source.value = p.program ?? SAMPLES[1].source;
  // Typed code is saved as you go (it used to be saved only by Assemble, so leaving the page lost it).
  let saveTimer = 0;
  const saveSource = () => {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (source.value !== (progress().program ?? SAMPLES[1].source)) saveProgram(source.value);
  };
  source.addEventListener("input", () => {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveSource, 400);
  });
  addEventListener("pagehide", saveSource);
  const errors = h("ul", { class: "asm-errors", "aria-live": "polite" });
  const outBig = h("output", { class: "out-big", "aria-live": "off" }, "–");
  const outSigned = h("p", { class: "out-signed" });
  const outList = h("ol", { class: "out-list", "aria-label": "Output so far" });
  const regs = h("dl", { class: "regs" });
  const rom = h("ol", { class: "rom", start: 0, tabindex: 0, "aria-label": "Program in ROM" });
  const ram = h("div", { class: "ram", role: "img", "aria-label": "RAM contents" });
  const state = h("p", { class: "run-state", role: "status" });
  const crumbs = h("nav", { class: "crumbs", "aria-label": "Inside the computer" });
  const diagram = h("div", { class: "cpu-canvas" });
  const speed = h("input", { type: "range", min: 0, max: 6, value: 2, step: 1, "aria-label": "Speed" }) as HTMLInputElement;
  const speedText = h("span", { class: "speed-text" });
  const SPEEDS = [1, 2, 5, 20, 60, 250, 1000];
  const runBtn = h("button", { class: "hs-btn", type: "button" }, "Run");

  let view: CircuitView | null = null;

  const word = () => (sim ? sim.rom[pcValue()] : 0);
  const pcValue = () => (sim && r.pc ? sim.get(sim.net.probes.get(r.pc)!.out) : 0);
  const reg = (id?: string) => (sim && id ? sim.get(sim.net.probes.get(id)!.q) : undefined);

  const drawRom = () => {
    rom.replaceChildren(...words.map((w, i) => h("li", { dataset: { i: String(i) } }, h("span", { class: "rom__addr" }, String(i).padStart(3, "0")), h("code", {}, disassemble(w)))));
  };

  const paint = (pulse: boolean) => {
    if (!sim) return;
    const pc = pcValue();
    const a = reg(r.regA);
    const out = sim.outputs().out;
    outBig.textContent = outs.length ? String(out) : "–";
    outSigned.textContent = outs.length && out > 127 ? `${signed8(out)} as a signed byte` : "";
    regs.replaceChildren(
      h("dt", {}, "PC"),
      h("dd", {}, String(pc)),
      h("dt", {}, "A"),
      h("dd", {}, a === undefined ? "–" : String(a)),
      h("dt", {}, "Instruction"),
      h("dd", {}, h("code", {}, disassemble(sim.rom[pc]))),
      h("dt", {}, "Ticks"),
      h("dd", {}, String(ticks)),
    );
    rom.querySelector(".is-current")?.classList.remove("is-current");
    const cur = rom.querySelector(`[data-i="${pc}"]`);
    cur?.classList.add("is-current");
    if (cur && timer && SPEEDS[Number(speed.value)] <= 20) cur.scrollIntoView({ block: "nearest" });
    const cells = ram.children;
    for (let i = 0; i < 256; i++) {
      const v = sim.ram[i];
      const c = cells[i] as HTMLElement;
      c.textContent = v.toString(16).padStart(2, "0");
      c.classList.toggle("is-set", v !== 0);
    }
    state.textContent = error || (halted ? `Stopped after ${ticks} ticks.` : timer ? "Running…" : ticks ? "Paused." : "Ready.");
    const li = source.value.split("\n");
    source.setAttribute("aria-label", `Assembly program${lines[pc] ? `, running line ${lines[pc]}: ${li[lines[pc] - 1]?.trim()}` : ""}`);
    view?.paint(pulse && !reducedMotion());
    if (view) view.paintOutputs(probeReader(sim, path).outputs());
  };

  const reset = () => {
    stop();
    outs = [];
    outList.replaceChildren();
    halted = false;
    ticks = 0;
    if (!sim) return paint(false);
    try {
      sim.ram.fill(0);
      sim.loadRom(words);
      sim.set({ rst: 1 });
      sim.tick();
      sim.set({ rst: 0 });
    } catch (e) {
      error = e instanceof UnstableError ? e.message : String(e);
    }
    paint(false);
  };

  const assembleNow = () => {
    saveProgram(source.value);
    const res = assemble(source.value);
    errors.replaceChildren(...res.errors.map((e) => h("li", {}, `Line ${e.line}: ${e.message}`)));
    if (res.errors.length) {
      state.textContent = `${res.errors.length} error${res.errors.length === 1 ? "" : "s"}: fix them to run.`;
      return false;
    }
    words = res.words;
    lines = res.lines;
    drawRom();
    reset();
    return true;
  };

  const step = (pulse: boolean) => {
    if (!sim || halted) return;
    const w = word();
    const pc = pcValue();
    try {
      sim.tick();
    } catch (e) {
      error = e instanceof UnstableError ? e.message : String(e);
      stop();
      return;
    }
    ticks++;
    if (!(w & 0x8000) && w & 0x100) {
      const v = sim.outputs().out;
      outs.push(v);
      outList.append(h("li", {}, String(v)));
      if (pulse && !reducedMotion()) animate(outBig, { scale: [1.18, 1] }, { type: "spring", stiffness: 500, damping: 15 });
    }
    // An unconditional jump to itself (hlt), or 5,000 ticks, stops the run.
    if ((w & 0xf000) === 0xf000 && (w & 0xff) === pc) halted = true;
    if (ticks >= 5000) halted = true;
    if (halted) stop();
  };

  function stop() {
    if (timer) clearInterval(timer);
    timer = 0;
    runBtn.textContent = "Run";
    runBtn.setAttribute("aria-pressed", "false");
  }

  const start = () => {
    if (halted) reset();
    const per = SPEEDS[Number(speed.value)];
    const interval = Math.max(16, 1000 / per);
    const batch = Math.max(1, Math.round(per / (1000 / interval)));
    timer = window.setInterval(() => {
      for (let i = 0; i < batch && !halted; i++) step(batch === 1);
      paint(batch === 1);
    }, interval);
    runBtn.textContent = "Pause";
    runBtn.setAttribute("aria-pressed", "true");
    paint(false);
  };

  runBtn.addEventListener("click", () => (timer ? (stop(), paint(false)) : start()));
  const syncSpeed = () => {
    speedText.textContent = `${SPEEDS[Number(speed.value)]} ticks a second`;
    if (timer) {
      stop();
      start();
    }
  };
  speed.addEventListener("input", syncSpeed);

  for (let i = 0; i < 256; i++) ram.append(h("span", { class: "ram__cell", title: `RAM[${i}]` }));

  const showPath = (next: string) => {
    path = next;
    const kind = sim?.net.kinds.get(path) ?? "computer";
    const circuit = resolver(kind);
    const parts = path ? path.split("/") : [];
    const trail = [{ label: "Computer", path: "" }];
    parts.forEach((_, i) => {
      const sub = parts.slice(0, i + 1).join("/");
      trail.push({ label: chip(sim!.net.kinds.get(sub)!).name, path: sub });
    });
    crumbs.replaceChildren(
      h(
        "ol",
        {},
        ...trail.map((t, i) =>
          h("li", {}, i === trail.length - 1 ? h("span", { "aria-current": "page" }, t.label) : h("button", { class: "crumb", type: "button", onclick: () => showPath(t.path) }, t.label)),
        ),
      ),
    );
    const read = sim ? probeReader(sim, path) : null;
    view = new CircuitView(diagram, circuit, {
      chipId: kind,
      editable: false,
      title: `Inside ${chip(kind).name}${p.solved[kind] ? " (your circuit)" : " (built-in circuit)"}`,
      value: (e) => read?.value(e),
      wave: (e) => read?.wave(e) ?? -1,
      onOpen: (part) => showPath(path ? `${path}/${part.id}` : part.id),
    });
    paint(false);
  };

  const sampleSel = h(
    "select",
    {
      "aria-label": "Sample program",
      onchange: (e: Event) => {
        const s = SAMPLES.find((x) => x.id === (e.target as HTMLSelectElement).value);
        if (s) {
          source.value = s.source;
          assembleNow();
        }
      },
    },
    h("option", { value: "" }, "Load a sample…"),
    ...SAMPLES.map((s) => h("option", { value: s.id }, s.name)),
  );

  const help = h(
    "details",
    { class: "asm-help", id: "asm-help" },
    h("summary", {}, "Instructions"),
    h("p", {}, "One instruction a line. A is the only register. Numbers can be decimal, 0x hex or 0b binary. Labels end with a colon; .equ names a number; ; starts a comment."),
    h("table", { class: "tt" }, h("tbody", {}, ...MNEMONICS.map((m) => h("tr", {}, h("th", { scope: "row" }, h("code", {}, `${m.name}${m.arg === "none" ? "" : m.arg === "label" ? " label" : m.arg === "addr" ? " addr" : " n"}`)), h("td", {}, m.doc))))),
  );

  root.replaceChildren(
    h(
      "div",
      { class: "run" },
      h(
        "section",
        { class: "run-code hs-card", "aria-labelledby": "code-h" },
        h("p", { class: "hs-eyebrow" }, own ? `Running on your chips: ${own} of ${ORDER.length} built` : "Running on the built-in chips"),
        h("h1", { id: "code-h" }, "Run programs"),
        h("div", { class: "run-row" }, sampleSel, h("button", { class: "hs-btn hs-btn--ghost", type: "button", onclick: () => assembleNow() }, "Assemble")),
        source,
        errors,
        help,
      ),
      h(
        "section",
        { class: "run-machine hs-card", "aria-labelledby": "machine-h" },
        h("h2", { id: "machine-h" }, "Machine"),
        h(
          "div",
          { class: "run-row" },
          runBtn,
          h("button", { class: "hs-btn hs-btn--ghost", type: "button", onclick: () => (stop(), step(true), paint(true)) }, "Step"),
          h("button", { class: "hs-btn hs-btn--ghost", type: "button", onclick: () => reset() }, "Reset"),
        ),
        h("label", { class: "speed" }, h("span", {}, "Speed"), speed, speedText),
        state,
        h("div", { class: "out" }, h("p", { class: "out-label" }, "Out"), outBig, outSigned),
        outList,
        regs,
        h("h3", {}, "ROM"),
        rom,
        h("h3", {}, "RAM"),
        ram,
      ),
      h(
        "section",
        { class: "run-cpu hs-card", "aria-labelledby": "cpu-h" },
        h("h2", { id: "cpu-h" }, "Inside the computer"),
        h("p", { class: "lv-small" }, "Lit wires carry a 1. Step slowly to see each tick ripple through. Double-click a chip, or focus it and press Enter, to look inside."),
        crumbs,
        diagram,
      ),
    ),
  );
  syncSpeed();
  if (top.parts.length === 0) error = "Your computer has no parts yet.";
  assembleNow();
  showPath("");
  return () => {
    stop();
    saveSource();
    removeEventListener("pagehide", saveSource);
  };
}
