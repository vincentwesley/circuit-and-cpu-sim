import { expect, test } from "@playwright/test";

// A phone's text at 200% (Android's largest: 32px instead of 16) on a 360px screen. Before the fix the header links, the
// level tiles, the chapter cards and the run page's table and picker ran past the edge. Nothing may now.
test.use({
  viewport: { width: 360, height: 780 },
  launchOptions: { ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), args: ["--blink-settings=defaultFontSize=32"] },
});

for (const path of ["/", "/#/levels", "/#/level/nand", "/#/run"])
  test(`200% text stays on a phone's screen: ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await page.locator("main h1").first().waitFor();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("32px");
    const cut = await page.evaluate(() => {
      const edge = document.documentElement.clientWidth + 1;
      const clipped = (el: Element) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true;
        return false;
      };
      return [...document.querySelectorAll("body *")]
        .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(el).position !== "fixed" && el.getBoundingClientRect().width > 1)
        .filter((el) => el.getBoundingClientRect().right > edge && !clipped(el))
        .map((el) => `${el.tagName}.${el.getAttribute("class") ?? ""} in ${el.closest("svg")?.getAttribute("class") ?? el.parentElement?.className}: ${(el.textContent ?? "").trim().slice(0, 40)}`);
    });
    expect(cut).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
