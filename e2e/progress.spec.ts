import { expect, test } from "@playwright/test";

const KEY = "circuit-cpu-sim.v1";
const NOT = {
  parts: [{ id: "p1", chip: "nand", x: 100, y: 60 }],
  wires: [
    { from: { part: "", pin: "in" }, to: { part: "p1", pin: "a" } },
    { from: { part: "", pin: "in" }, to: { part: "p1", pin: "b" } },
    { from: { part: "p1", pin: "out" }, to: { part: "", pin: "out" } },
  ],
};

test("code typed on the Run page is kept without pressing Assemble", async ({ page }) => {
  await page.goto("/#/run");
  const box = page.getByRole("textbox", { name: /Assembly program/ });
  await box.fill("; my own program\nldi 7\nout\nhlt\n");
  await page.getByRole("link", { name: "Levels" }).first().click();
  await expect(page).toHaveURL(/#\/levels/);
  await page.reload();
  await page.goto("/#/run");
  await expect(box).toHaveValue("; my own program\nldi 7\nout\nhlt\n");
});

test("a level solved in another tab stays solved when this tab saves", async ({ page, context }) => {
  await page.goto("/#/level/and"); // opened before the other tab solves NOT (skip NOT so AND is open)
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ v: 1, solved: {}, skipped: { not: true }, drafts: {} })), KEY);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("AND");

  const other = await context.newPage();
  await other.goto("/");
  await other.evaluate(
    ([k, not]) => {
      const p = JSON.parse(localStorage.getItem(k)!);
      p.solved.not = not;
      delete p.skipped.not;
      localStorage.setItem(k, JSON.stringify(p));
    },
    [KEY, NOT] as const,
  );

  // This tab edits its draft, which saves.
  await page.getByRole("button", { name: /^NAND/ }).click();
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).drafts.and?.parts.length ?? 0, KEY)).toBe(1);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);
  expect(saved.solved.not).toEqual(NOT);
});

test("saved text this version can't read is kept as a copy, and the page still works", async ({ page }) => {
  const raw = '{"v":1,"solved":{"not":{"parts":[';
  await page.addInitScript(
    ([k, r]) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(k, r);
        sessionStorage.setItem("seeded", "1");
      }
    },
    [KEY, raw] as const,
  );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/#/level/not");
  await page.getByRole("button", { name: /^NAND/ }).click();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k + ".backup"), KEY)).toBe(raw);
  expect(errors).toEqual([]);
});
