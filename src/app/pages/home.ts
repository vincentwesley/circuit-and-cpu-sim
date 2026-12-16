import { animate, stagger } from "motion";
import { chip } from "../../sim/chips";
import { CHAPTERS, ORDER } from "../../sim/levels";
import { h, reducedMotion } from "../dom";
import { nextLevel, progress, statusOf } from "../store";

const STATUS_TEXT = { solved: "Built", skipped: "Skipped", open: "Open", locked: "Locked" } as const;

export function levelMap(): HTMLElement {
  return h(
    "div",
    { class: "chapters" },
    ...CHAPTERS.map((c, ci) =>
      h(
        "section",
        { class: "chapter hs-card", "aria-labelledby": `ch-${c.id}` },
        h("p", { class: "hs-eyebrow" }, `Chapter ${ci + 1}`),
        h("h3", { id: `ch-${c.id}` }, c.title),
        h(
          "ol",
          { class: "tiles" },
          ...c.levels.map((id) => {
            const st = statusOf(id);
            const n = ORDER.indexOf(id) + 1;
            const inner = [h("span", { class: "tile__n" }, String(n).padStart(2, "0")), h("span", { class: "tile__name" }, chip(id).name), h("span", { class: `tile__st tile__st--${st}` }, STATUS_TEXT[st])];
            return h("li", {}, st === "locked" ? h("span", { class: "tile is-locked", "aria-disabled": "true" }, ...inner) : h("a", { class: `tile is-${st}`, href: `#/level/${id}` }, ...inner));
          }),
        ),
      ),
    ),
  );
}

export function home(root: HTMLElement): void {
  const p = progress();
  const done = ORDER.filter((id) => p.solved[id]).length;
  const started = done > 0 || Object.keys(p.skipped).length > 0;
  const next = nextLevel();
  const hero = h(
    "section",
    { class: "hero", "aria-labelledby": "hero-h" },
    h("p", { class: "hs-eyebrow" }, "A game about how computers work"),
    h("h1", { id: "hero-h" }, "From one NAND gate to a working CPU"),
    h("p", { class: "hero__lede" }, "Wire up logic gates, adders, an ALU and memory, one level at a time. Then run assembly on the computer you built and watch the signals move through every wire."),
    h(
      "div",
      { class: "hero__cta" },
      h("a", { class: "hs-btn", href: `#/level/${next}` }, started ? `Continue: ${chip(next).name}` : "Start at level 1"),
      h("a", { class: "hs-btn hs-btn--ghost", href: "#/run" }, "Run programs"),
    ),
    h("ul", { class: "hero__facts", "aria-label": "At a glance" }, h("li", { class: "hs-chip" }, "18 levels"), h("li", { class: "hs-chip" }, "1 starting part"), h("li", { class: "hs-chip" }, `${done} of 18 built`)),
  );
  const how = h(
    "section",
    { class: "how", "aria-labelledby": "how-h" },
    h("h2", { id: "how-h" }, "How it works"),
    h(
      "ol",
      { class: "how__list" },
      h("li", {}, h("strong", {}, "Build. "), "Each level asks for one chip. Use NAND and the chips you made before."),
      h("li", {}, h("strong", {}, "Test. "), "The test bench tries every input it can and shows you any row that is wrong."),
      h("li", {}, h("strong", {}, "Stack. "), "Your chip becomes a part in the next levels, all the way up to the computer."),
      h("li", {}, h("strong", {}, "Run. "), "Write assembly, run it on the CPU, and look inside any chip while it works."),
    ),
  );
  const map = h("section", { class: "levels", "aria-labelledby": "levels-h" }, h("h2", { id: "levels-h" }, "Levels"), levelMap());
  root.replaceChildren(hero, how, map);
  if (!reducedMotion()) animate(hero.querySelectorAll(".hs-chip"), { opacity: [0, 1], y: [8, 0] }, { delay: stagger(0.08), type: "spring", stiffness: 300, damping: 20 });
}

export function levelsPage(root: HTMLElement): void {
  root.replaceChildren(h("section", { class: "levels", "aria-labelledby": "levels-h" }, h("p", { class: "hs-eyebrow" }, "18 levels in 5 chapters"), h("h1", { id: "levels-h" }, "Levels"), levelMap()));
}
