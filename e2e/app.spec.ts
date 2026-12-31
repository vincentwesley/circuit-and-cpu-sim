import { expect, test } from "@playwright/test";

test("dark by default, toggles to light, credits present", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("From one NAND gate to a working CPU");
  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByText("Made by")).toBeAttached();
});

test("build NOT from one NAND by wiring, then pass the tests", async ({ page }) => {
  await page.goto("/#/level/not");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("NOT");
  await page.getByRole("button", { name: /^NAND/ }).click();
  const pin = (name: string) => page.locator(`.cv-pin[aria-label="${name}"]`).first();
  // Click one dot, then another: in -> a, in -> b, out -> circuit output.
  await pin("Input in").click();
  await pin("NAND input a").click();
  await pin("Input in").click();
  await pin("NAND input b").click();
  await pin("NAND output out").click();
  await pin("Output out").click();
  await expect(page.locator(".cv-wire")).toHaveCount(3);
  await page.getByRole("button", { name: "Run the tests" }).click();
  await expect(page.locator(".lv-verdict")).toHaveText("Passed all 2 checks.");
  await page.goto("/#/levels");
  await expect(page.locator('a.tile[href="#/level/not"]')).toContainText("Built");
  // Progress survives a reload.
  await page.reload();
  await expect(page.locator('a.tile[href="#/level/not"]')).toContainText("Built");
});

test("a wrong circuit lists the failing rows", async ({ page }) => {
  await page.goto("/#/level/not");
  const pin = (name: string) => page.locator(`.cv-pin[aria-label="${name}"]`).first();
  await pin("Input in").click();
  await pin("Output out").click();
  await page.getByRole("button", { name: "Run the tests" }).click();
  await expect(page.locator(".lv-verdict")).toHaveText("2 of 2 checks failed. Wrong rows are listed first.");
  await expect(page.locator("tr.is-bad")).toHaveCount(2);
});

test("run the Fibonacci sample on the gate-level CPU", async ({ page }) => {
  await page.goto("/#/run");
  await page.getByRole("combobox", { name: "Sample program" }).selectOption({ label: "Fibonacci" });
  await page.getByRole("slider", { name: "Speed" }).fill("6");
  await page.getByRole("button", { name: "Run" }).click();
  await expect(page.locator(".run-state")).toHaveText(/Stopped after \d+ ticks\./, { timeout: 20_000 });
  await expect(page.locator(".out-list li")).toHaveText(["1", "1", "2", "3", "5", "8", "13", "21", "34", "55", "89", "144", "233"]);
});

test("a program that starts by changing A counts from its first step (the reset runs no instruction)", async ({ page }) => {
  await page.goto("/#/run");
  await page.getByRole("textbox", { name: /Assembly program/ }).fill("loop: addi 1\nout\njmp loop\n");
  await page.getByRole("button", { name: "Assemble" }).click();
  for (let i = 0; i < 9; i++) await page.getByRole("button", { name: "Step" }).click();
  await expect(page.locator(".out-list li")).toHaveText(["1", "2", "3"]);
});

test("assembler errors name the line", async ({ page }) => {
  await page.goto("/#/run");
  await page.getByRole("textbox", { name: /Assembly program/ }).fill("ldi 1\nfoo 2\n");
  await page.getByRole("button", { name: "Assemble" }).click();
  await expect(page.locator(".asm-errors li")).toHaveCount(1);
  await expect(page.locator(".asm-errors li").first()).toContainText("Line 2");
});

test("look inside a chip while the CPU runs", async ({ page }) => {
  await page.goto("/#/run");
  await page.locator('.cv-part[aria-label^="ALU"]').first().dblclick();
  await expect(page.locator(".crumbs [aria-current]")).toHaveText("ALU");
  await page.getByRole("button", { name: "Computer" }).click();
  await expect(page.locator(".crumbs [aria-current]")).toHaveText("Computer");
});
