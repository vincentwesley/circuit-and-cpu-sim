import { animate } from "motion";
import { assemble } from "../../cpu/assembler";
import { SAMPLES } from "../../cpu/programs";
import { chip } from "../../sim/chips";
import { check, type Result } from "../../sim/checks";
import { Sim, UnstableError } from "../../sim/engine";
import { CHAPTERS, LEVELS, ORDER, partsFor } from "../../sim/levels";
import { compile, CircuitError } from "../../sim/netlist";
import { reference } from "../../sim/reference";
import type { Circuit } from "../../sim/types";
import { CircuitView } from "../circuit-view";
import { h, reducedMotion } from "../dom";
import { circuitInputs } from "../render";
import { probeReader } from "../sim-view";
import { markSkipped, markSolved, progress, resolver, saveDraft, statusOf } from "../store";

const SEQUENTIAL = new Set(["reg1", "counter", "computer"]);

export function level(root: HTMLElement, id: string): void {
  if (!LEVELS[id]) {
    root.replaceChildren(h("section", { class: "hs-card" }, h("h1", {}, "No such level"), h("p", {}, h("a", { href: "#/levels" }, "See all levels"))));
    return;
  }
  if (statusOf(id) === "locked") {
    const prev = ORDER[ORDER.indexOf(id) - 1];
    root.replaceChildren(
      h(
        "section",
        { class: "hs-card locked" },
        h("h1", {}, `${chip(id).name} is locked`),
        h("p", {}, `Build or skip ${chip(prev).name} first.`),
        h("a", { class: "hs-btn", href: `#/level/${prev}` }, `Go to ${chip(prev).name}`),
      ),
    );
    return;
  }
  const def = chip(id);
  document.title = `${def.name} · Circuit & CPU Sim`;
  const info = LEVELS[id];
  const n = ORDER.indexOf(id);
  const chapter = CHAPTERS.find((c) => c.levels.includes(id))!;
  const p = progress();
  const start: Circuit = p.drafts[id] ?? p.solved[id] ?? { parts: [], wires: [] };
  const inputs: Record<string, number> = Object.fromEntries(circuitInputs(id).map((x) => [x.name, 0]));

  const msg = h("p", { class: "lv-msg", role: "status", "aria-live": "polite" });
  const say = (t: string) => (msg.textContent = t);
  const canvas = h("div", { class: "lv-canvas" });
  const results = h("div", { class: "lv-results", "aria-live": "polite" });
  const gates = h("p", { class: "lv-gates" });
  const inputsBox = h("div", { class: "lv-inputs", role: "group", "aria-label": "Inputs" });
  const outputsBox = h("dl", { class: "lv-outputs", "aria-label": "Outputs" });
  const paramBox = h("div", { class: "lv-param" });

  let sim: Sim | null = null;
  let reader: ReturnType<typeof probeReader> | null = null;

  const rebuild = (c: Circuit) => {
    try {
      sim = new Sim(compile(id, resolver, c));
      if (id === "computer") sim.loadRom(assemble(SAMPLES.find((s) => s.id === "fib")!.source).words);
      sim.set(inputs);
      reader = probeReader(sim, "");
      gates.textContent = `${sim.gateCount.toLocaleString()} NAND gate${sim.gateCount === 1 ? "" : "s"} inside.`;
    } catch (e) {
      sim = null;
      reader = null;
      gates.textContent = "";
      if (e instanceof UnstableError || e instanceof CircuitError) say(e.message);
      else throw e;
    }
    repaint(false);
  };

  const repaint = (pulse: boolean) => {
    view.paint(pulse);
    const outs = reader?.outputs() ?? {};
    view.paintOutputs(outs);
    outputsBox.replaceChildren(...def.outputs.flatMap((o) => [h("dt", {}, o.name), h("dd", { class: o.width === 1 && outs[o.name] ? "is-on" : "" }, reader ? String(outs[o.name] ?? "") : "–")]));
  };

  const setInput = (name: string, v: number) => {
    inputs[name] = v;
    try {
      sim?.set({ [name]: v });
    } catch (e) {
      if (e instanceof UnstableError) say(e.message);
    }
    drawInputs();
    repaint(false);
  };

  const view = new CircuitView(canvas, start, {
    chipId: id,
    editable: true,
    title: `Circuit for ${def.name}`,
    value: (e) => reader?.value(e),
    wave: (e) => reader?.wave(e) ?? -1,
    onToggleInput: (pin) => setInput(pin, inputs[pin] ? 0 : 1),
    onMessage: say,
    onChange: (c) => {
      saveDraft(id, c);
      rebuild(c);
      drawParam();
      syncTools();
    },
  });

  const drawInputs = () => {
    inputsBox.replaceChildren(
      ...circuitInputs(id).map((pin) =>
        pin.width === 1
          ? h("button", { class: `bit${inputs[pin.name] ? " is-on" : ""}`, type: "button", "aria-pressed": String(!!inputs[pin.name]), onclick: () => setInput(pin.name, inputs[pin.name] ? 0 : 1) }, `${pin.name} = ${inputs[pin.name]}`)
          : h(
              "label",
              { class: "num" },
              h("span", {}, `${pin.name} (${pin.width} bits)`),
              h("input", { type: "number", min: 0, max: 2 ** pin.width - 1, value: inputs[pin.name], oninput: (e: Event) => setInput(pin.name, Math.max(0, Math.min(2 ** pin.width - 1, Number((e.target as HTMLInputElement).value) || 0))) }),
            ),
      ),
    );
  };

  const drawParam = () => {
    const part = view.selectedPart();
    if (part?.chip === "const8") {
      paramBox.replaceChildren(
        h(
          "label",
          { class: "num" },
          h("span", {}, "Selected byte value"),
          h("input", { type: "number", min: 0, max: 255, value: part.param ?? 0, onchange: (e: Event) => view.setParam(part.id, Number((e.target as HTMLInputElement).value) || 0) }),
        ),
      );
    } else paramBox.replaceChildren();
  };

  const tools = {
    undo: h("button", { class: "tool", type: "button", onclick: () => view.undo() }, "Undo"),
    redo: h("button", { class: "tool", type: "button", onclick: () => view.redo() }, "Redo"),
    del: h("button", { class: "tool", type: "button", onclick: () => view.deleteSelection() }, "Delete"),
  };
  const syncTools = () => {
    tools.undo.disabled = !view.canUndo;
    tools.redo.disabled = !view.canRedo;
    tools.del.disabled = !view.hasSelection;
  };

  const showResult = (r: Result) => {
    const shown = [...r.rows.filter((x) => !x.ok), ...r.rows.filter((x) => x.ok)].slice(0, 12);
    const keys = shown[0] ? Object.keys(shown[0].set) : [];
    const outKeys = shown[0] ? Object.keys(shown[0].expect) : [];
    const summary = r.error
      ? r.error
      : r.passed
        ? id === "computer"
          ? `Passed: all ${r.total} sample programs run correctly on your computer.`
          : `Passed all ${r.total} checks.`
        : r.total === 0
          ? "Nothing to test yet: wire the outputs first."
          : id === "computer"
            ? `${r.program ?? "A sample program"} gave a wrong output.`
            : `${r.failed} of ${r.total} checks failed. Wrong rows are listed first.`;
    results.replaceChildren(
      h("p", { class: `lv-verdict ${r.passed ? "is-pass" : "is-fail"}` }, summary),
      shown.length
        ? h(
            "div",
            { class: "table-wrap", tabindex: 0, role: "region", "aria-label": "Test results" },
            h(
              "table",
              { class: "tt" },
              h("thead", {}, h("tr", {}, ...keys.map((k) => h("th", { scope: "col" }, k)), ...(SEQUENTIAL.has(id) && id !== "computer" ? [h("th", { scope: "col" }, "tick")] : []), ...outKeys.map((k) => h("th", { scope: "col" }, `${k} wanted`)), ...outKeys.map((k) => h("th", { scope: "col" }, `${k} got`)), h("th", { scope: "col" }, "ok"))),
              h(
                "tbody",
                {},
                ...shown.map((row) =>
                  h(
                    "tr",
                    { class: row.ok ? "" : "is-bad" },
                    ...keys.map((k) => h("td", {}, String(row.set[k]))),
                    ...(SEQUENTIAL.has(id) && id !== "computer" ? [h("td", {}, row.tick ? "yes" : "")] : []),
                    ...outKeys.map((k) => h("td", {}, row.expect[k] === undefined ? "any" : String(row.expect[k]))),
                    ...outKeys.map((k) => h("td", {}, String(row.got[k] ?? ""))),
                    h("td", {}, row.ok ? "yes" : "no"),
                  ),
                ),
              ),
            ),
          )
        : "",
      r.passed && n < ORDER.length - 1 ? h("a", { class: "hs-btn", href: `#/level/${ORDER[n + 1]}` }, `Next: ${chip(ORDER[n + 1]).name}`) : "",
      r.passed && n === ORDER.length - 1 ? h("a", { class: "hs-btn", href: "#/run" }, "Run programs on it") : "",
    );
    if (r.passed && !reducedMotion()) animate(results.querySelector(".lv-verdict")!, { scale: [0.9, 1] }, { type: "spring", stiffness: 400, damping: 14 });
  };

  const runTests = () => {
    const c = view.value;
    const r = check(id, resolver, c);
    if (r.passed) {
      markSolved(id, c);
      say(`${def.name} is built. ${n < ORDER.length - 1 ? `${chip(ORDER[n + 1]).name} is open.` : "Your computer works."}`);
      status.textContent = "Built";
      status.className = "hs-chip lv-status is-solved";
    }
    showResult(r);
  };

  const bin = h(
    "div",
    { class: "bin", role: "group", "aria-label": "Parts" },
    ...partsFor(id).map((c) => h("button", { class: `part-btn${chip(c).primitive === "nand" ? " is-nand" : ""}`, type: "button", title: chip(c).blurb, onclick: () => view.addPart(c) }, chip(c).name)),
  );

  const st = statusOf(id);
  const status = h("span", { class: `hs-chip lv-status is-${st}` }, st === "solved" ? "Built" : st === "skipped" ? "Skipped" : "Open");

  const side = h(
    "aside",
    { class: "lv-side hs-card" },
    h("p", { class: "hs-eyebrow" }, `${chapter.title} · level ${n + 1} of ${ORDER.length}`),
    h("div", { class: "lv-title" }, h("h1", {}, def.name), status),
    h("p", { class: "lv-brief" }, info.brief),
    h(
      "dl",
      { class: "lv-pins" },
      h("dt", {}, "In"),
      h("dd", {}, circuitInputs(id).map((x) => (x.width > 1 ? `${x.name}[${x.width}]` : x.name)).join(", ") || "none"),
      h("dt", {}, "Out"),
      h("dd", {}, def.outputs.map((x) => (x.width > 1 ? `${x.name}[${x.width}]` : x.name)).join(", ")),
    ),
    h("details", { class: "lv-hint" }, h("summary", {}, "Hint"), h("p", {}, info.hint)),
    h("h2", { class: "lv-h" }, "Parts"),
    h("p", { class: "lv-small" }, "Add a part, then drag from an output dot to an input dot (or click one dot, then the other). Double-click a chip to see inside it."),
    bin,
    paramBox,
    h(
      "div",
      { class: "lv-skip" },
      h(
        "button",
        {
          class: "tool",
          type: "button",
          onclick: () => {
            view.set(reference(id));
            view.fit();
            say("Loaded the built-in circuit. Test it, or change it.");
          },
        },
        "Show built-in circuit",
      ),
      n < ORDER.length - 1
        ? h(
            "button",
            {
              class: "tool",
              type: "button",
              onclick: () => {
                markSkipped(id);
                location.hash = `#/level/${ORDER[n + 1]}`;
              },
            },
            "Skip this level",
          )
        : null,
    ),
  );

  const main = h(
    "div",
    { class: "lv-main" },
    h(
      "div",
      { class: "lv-toolbar", role: "toolbar", "aria-label": "Editing" },
      tools.undo,
      tools.redo,
      tools.del,
      h("button", { class: "tool", type: "button", "aria-label": "Zoom out", onclick: () => view.zoom(1.25) }, "−"),
      h("button", { class: "tool", type: "button", "aria-label": "Zoom in", onclick: () => view.zoom(0.8) }, "+"),
      h("button", { class: "tool", type: "button", onclick: () => view.fit() }, "Fit"),
      h(
        "button",
        {
          class: "tool",
          type: "button",
          onclick: () => {
            if (view.value.parts.length && !confirm("Remove every part from this circuit?")) return;
            view.set({ parts: [], wires: [] });
            say("Cleared. Undo brings it back.");
          },
        },
        "Clear",
      ),
    ),
    canvas,
    msg,
    h(
      "div",
      { class: "lv-panel" },
      h(
        "section",
        { class: "lv-live hs-card", "aria-labelledby": "live-h" },
        h("h2", { id: "live-h", class: "lv-h" }, "Try it"),
        inputsBox,
        SEQUENTIAL.has(id)
          ? h(
              "button",
              {
                class: "hs-btn hs-btn--ghost",
                type: "button",
                onclick: () => {
                  try {
                    sim?.tick();
                  } catch (e) {
                    if (e instanceof UnstableError) say(e.message);
                  }
                  repaint(true);
                },
              },
              "Tick the clock",
            )
          : null,
        outputsBox,
        gates,
      ),
      h("section", { class: "lv-test hs-card", "aria-labelledby": "test-h" }, h("h2", { id: "test-h", class: "lv-h" }, "Test"), h("button", { class: "hs-btn", type: "button", onclick: runTests }, "Run the tests"), results),
    ),
  );

  root.replaceChildren(h("div", { class: "lv" }, side, main));
  drawInputs();
  syncTools();
  rebuild(view.value);
}
