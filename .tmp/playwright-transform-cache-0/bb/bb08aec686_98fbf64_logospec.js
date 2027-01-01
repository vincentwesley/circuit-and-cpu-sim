// 43d291a774e4c63bf7e741e4378eda87e5932f34
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The draggable Vin's Atelier logo in the credits sign-off morphs between three forms (short </>, middle </in>, long </Atelier>),
// driven by one CSS variable, --logo-x. Locators are scoped to the sign-off.
const X = {
  short: 540,
  middle: 734,
  long: 1491.4
};
const SIGN = ".studio-signoff";
// Slow (software-rendered) machines need room for the --logo-x morph to finish.
const POLL = {
  timeout: 15000
};
const html = page => page.locator("html");
const link = page => page.locator(`${SIGN} .brand`);
const logo = page => page.locator(`${SIGN} svg.brand-logo`);
const radio = (page, form) => page.locator(`${SIGN} input[name="logo-form"][value="${form}"]`);
/** The right chevron's start in viewBox units, measured from the rendered geometry (minus the hover/first-visit hint tug). */
const chevronX = page => page.evaluate(() => {
  const s = document.querySelector(".studio-signoff .brand-logo").getBoundingClientRect();
  const el = document.querySelector(".studio-signoff .bl-right");
  const r = el.getBoundingClientRect();
  const tug = parseFloat(getComputedStyle(el).translate) || 0;
  return (r.left - s.left) / (s.height / 432) - tug;
});
const width = async page => (await logo(page).boundingBox()).width;
async function open(page) {
  await page.route("https://vwesley.dev/**", r => r.fulfill({
    status: 200,
    contentType: "text/html",
    body: "ok"
  }));
  await page.goto("/");
  await link(page).scrollIntoViewIfNeeded();
}
async function pick(page, form) {
  await radio(page, form).check({
    force: true
  });
  // Target = the --logo-x the page resolved for this form and viewport (html does not transition), after the morph has settled.
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => 0))));
  const shown = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--logo-x")));
  await expect.poll(() => chevronX(page), POLL).toBeCloseTo(shown, 0);
}
async function drag(page, dx, from = 10) {
  const b = await link(page).boundingBox();
  const y = b.y + b.height / 2;
  const x = b.x + from;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y, {
    steps: 6
  });
  await page.mouse.move(x + dx, y, {
    steps: 6
  });
  await page.mouse.up();
}
test.describe("desktop", () => {
  test.use({
    viewport: {
      width: 1280,
      height: 800
    }
  });
  test("default form is middle", async ({
    page
  }) => {
    await open(page);
    const attr = await html(page).getAttribute("data-logo");
    expect(attr === null || attr === "middle").toBe(true);
    await expect.poll(() => chevronX(page), POLL).toBeCloseTo(X.middle, 0);
    await expect(radio(page, "middle")).toBeChecked();
  });
  test("radios switch the form and it persists across a reload", async ({
    page
  }) => {
    await open(page);
    const widths = {
      short: 0,
      middle: 0,
      long: 0
    };
    for (const f of ["short", "long", "middle"]) {
      await pick(page, f);
      await expect(html(page)).toHaveAttribute("data-logo", f);
      widths[f] = await width(page);
    }
    expect(widths.short).toBeLessThan(widths.middle);
    expect(widths.middle).toBeLessThan(widths.long);
    await pick(page, "long");
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-logo", "long");
    await expect.poll(() => chevronX(page), POLL).toBeCloseTo(X.long, 0);
    await expect(radio(page, "long")).toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem("logo-form"))).toBe("long");
  });
  test("the radios work with arrow keys", async ({
    page
  }) => {
    await open(page);
    await radio(page, "middle").focus();
    await page.keyboard.press("ArrowRight");
    await expect(radio(page, "long")).toBeChecked();
    await expect(html(page)).toHaveAttribute("data-logo", "long");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(radio(page, "short")).toBeChecked();
    await expect(html(page)).toHaveAttribute("data-logo", "short");
  });
  test("the logo never starts the browser's own link drag (Firefox did, and the logo stayed put)", async ({
    page
  }) => {
    await open(page);
    await expect(link(page)).toHaveAttribute("draggable", "false");
    const stopped = await link(page).evaluate(el => !el.dispatchEvent(new DragEvent("dragstart", {
      bubbles: true,
      cancelable: true
    })));
    expect(stopped).toBe(true);
  });
  test("dragging the logo right snaps to long, left to short, and never navigates", async ({
    page
  }) => {
    await open(page);
    const url = page.url();
    await drag(page, 120);
    await expect(html(page)).toHaveAttribute("data-logo", "long");
    await expect.poll(() => chevronX(page), POLL).toBeCloseTo(X.long, 0);
    expect(page.url()).toBe(url);
    await page.waitForTimeout(200);
    await drag(page, -100, 120);
    await expect(html(page)).toHaveAttribute("data-logo", "short");
    await expect.poll(() => chevronX(page), POLL).toBeCloseTo(X.short, 0);
    expect(page.url()).toBe(url);
    expect(await page.evaluate(() => localStorage.getItem("logo-form"))).toBe("short");
  });
  test("while dragging the logo holds each form for a stretch (a notch), then follows the pointer, with no transition", async ({
    page
  }) => {
    await open(page);
    const b = await link(page).boundingBox();
    const y = b.y + b.height / 2;
    await page.mouse.move(b.x + 10, y);
    await page.mouse.down();
    // 18px right of the start: still inside the middle form's notch, </in> fully shown.
    await page.mouse.move(b.x + 28, y, {
      steps: 4
    });
    await expect.poll(() => chevronX(page), POLL).toBeCloseTo(X.middle, 0);
    expect(await page.locator(`${SIGN} .bl-in`).evaluate(el => getComputedStyle(el).opacity)).toBe("1");
    // 40px: past the notch, on the way to the long form.
    await page.mouse.move(b.x + 50, y, {
      steps: 4
    });
    const mid = await chevronX(page);
    expect(mid).toBeGreaterThan(X.middle + 100);
    expect(mid).toBeLessThan(X.long);
    expect(await logo(page).evaluate(el => getComputedStyle(el).transitionDuration)).toBe("0s");
    await page.mouse.up();
  });
  test("a short drag either way lets go on the middle form", async ({
    page
  }) => {
    await open(page);
    await drag(page, 25);
    await expect(html(page)).toHaveAttribute("data-logo", "middle");
    await page.waitForTimeout(200);
    await drag(page, -18, 40);
    await expect(html(page)).toHaveAttribute("data-logo", "middle");
  });
  test("a plain click on the logo goes to vwesley.dev", async ({
    page
  }) => {
    await open(page);
    await expect(link(page)).toHaveAttribute("href", "https://vwesley.dev");
    const req = page.waitForRequest(r => r.url().startsWith("https://vwesley.dev"));
    await link(page).click({
      position: {
        x: 10,
        y: 10
      }
    });
    await req;
  });
  test("sign-off text and both Logo by links are visible, and axe is clean", async ({
    page
  }) => {
    await open(page);
    await expect(page.locator(SIGN)).toContainText("Copyright 2026 Vin's Atelier.");
    await expect(page.locator(SIGN)).toContainText("Designed and built by Vin.");
    await expect(page.locator(SIGN).getByRole("link", {
      name: "@portus_workstation"
    })).toBeVisible();
    await expect(page.locator(SIGN).getByRole("link", {
      name: "@wason25_pz"
    })).toBeVisible();
    await page.waitForTimeout(800); // let entrance animations settle before axe
    const r = await new AxeBuilder({
      page
    }).include(SIGN).analyze();
    expect(r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(" ")}`)).toEqual([]);
  });
  test("the header is unchanged: own brand present, no logo inside it", async ({
    page
  }) => {
    await page.goto("/");
    await expect(page.locator("header.top .top__brand")).toBeVisible();
    await expect(page.locator("header.top .brand-logo")).toHaveCount(0);
    await expect(page.locator("header.top [data-logo-link]")).toHaveCount(0);
  });
});
test.describe("narrow screens", () => {
  test.use({
    viewport: {
      width: 375,
      height: 800
    }
  });
  test("the Long option shows the middle form below 30rem, and dragging right stops there", async ({
    page
  }) => {
    await open(page);
    const middle = await width(page);
    await radio(page, "long").check({
      force: true
    });
    await expect(html(page)).toHaveAttribute("data-logo", "long");
    await expect.poll(() => chevronX(page), POLL).toBeCloseTo(X.middle, 0);
    expect(await width(page)).toBeCloseTo(middle, 0);
    await expect(radio(page, "long")).toBeChecked();
    await pick(page, "short");
    await drag(page, 120);
    await expect.poll(() => chevronX(page), POLL).toBeCloseTo(X.middle, 0);
  });
});
test.describe("drag hint", () => {
  test.use({
    viewport: {
      width: 1280,
      height: 800
    },
    reducedMotion: "no-preference"
  });
  test("tooltip, resize cursor, and a tug on the first three visits only", async ({
    page
  }) => {
    await open(page);
    await expect(link(page)).toHaveAttribute("title", "Drag sideways to resize");
    expect(await link(page).evaluate(el => getComputedStyle(el).cursor)).toBe("ew-resize");
    await expect(logo(page)).toHaveAttribute("data-hint", "");
    expect(await page.locator(`${SIGN} .bl-right`).evaluate(el => getComputedStyle(el).animationName)).toBe("logo-hint");
    await page.reload();
    await page.reload();
    await expect(logo(page)).toHaveAttribute("data-hint", "");
    await page.reload();
    await expect(logo(page)).not.toHaveAttribute("data-hint");
  });
  test("no tug once a form is picked, and the hover tug points the way the logo can still grow", async ({
    page
  }) => {
    await open(page);
    await pick(page, "long");
    await page.reload();
    await link(page).scrollIntoViewIfNeeded();
    await expect(logo(page)).not.toHaveAttribute("data-hint");
    await link(page).hover();
    await expect.poll(() => page.locator(`${SIGN} .bl-right`).evaluate(el => parseFloat(getComputedStyle(el).translate))).toBeLessThan(0);
  });
  test("reduced motion: no tug at all, the tooltip stays", async ({
    page
  }) => {
    await page.emulateMedia({
      reducedMotion: "reduce"
    });
    await open(page);
    await link(page).hover();
    const right = page.locator(`${SIGN} .bl-right`);
    expect(await right.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
    expect(await right.evaluate(el => getComputedStyle(el).translate)).toBe("none");
    await expect(link(page)).toHaveAttribute("title", "Drag sideways to resize");
  });
});

// Windows contrast themes replace every background and drop shadows, so a choice that is only a background would vanish.
test("in a contrast theme every chosen button, tab and the logo size look different from the rest", async ({
  page
}) => {
  await page.emulateMedia({
    forcedColors: "active"
  });
  await open(page);
  const same = await page.evaluate(() => {
    const look = e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).outlineStyle].join();
    const out = [];
    const kinds = [["[aria-pressed]", e => e.getAttribute("aria-pressed") === "true"], ["[role=tab]", e => e.getAttribute("aria-selected") === "true"], [".logo-pick label", e => !!e.querySelector("input:checked")]];
    for (const [sel, chosen] of kinds) for (const on of [...document.querySelectorAll(sel)].filter(e => chosen(e) && e.checkVisibility())) {
      var _on$closest$querySele, _on$closest;
      const off = [...((_on$closest$querySele = (_on$closest = on.closest("ul, ol, [role=tablist], .logo-pick, div")) === null || _on$closest === void 0 ? void 0 : _on$closest.querySelectorAll(sel)) !== null && _on$closest$querySele !== void 0 ? _on$closest$querySele : [])].find(e => !chosen(e));
      if (off && look(off) === look(on)) out.push(`${sel}: ${on.textContent.trim().slice(0, 30)}`);
    }
    return {
      out,
      logo: document.querySelectorAll(".logo-pick input:checked").length
    };
  });
  expect(same).toEqual({
    out: [],
    logo: 1
  });
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJ0ZXN0IiwiZXhwZWN0IiwiQXhlQnVpbGRlciIsIlgiLCJzaG9ydCIsIm1pZGRsZSIsImxvbmciLCJTSUdOIiwiUE9MTCIsInRpbWVvdXQiLCJodG1sIiwicGFnZSIsImxvY2F0b3IiLCJsaW5rIiwibG9nbyIsInJhZGlvIiwiZm9ybSIsImNoZXZyb25YIiwiZXZhbHVhdGUiLCJzIiwiZG9jdW1lbnQiLCJxdWVyeVNlbGVjdG9yIiwiZ2V0Qm91bmRpbmdDbGllbnRSZWN0IiwiZWwiLCJyIiwidHVnIiwicGFyc2VGbG9hdCIsImdldENvbXB1dGVkU3R5bGUiLCJ0cmFuc2xhdGUiLCJsZWZ0IiwiaGVpZ2h0Iiwid2lkdGgiLCJib3VuZGluZ0JveCIsIm9wZW4iLCJyb3V0ZSIsImZ1bGZpbGwiLCJzdGF0dXMiLCJjb250ZW50VHlwZSIsImJvZHkiLCJnb3RvIiwic2Nyb2xsSW50b1ZpZXdJZk5lZWRlZCIsInBpY2siLCJjaGVjayIsImZvcmNlIiwiUHJvbWlzZSIsImFsbCIsImdldEFuaW1hdGlvbnMiLCJmaWx0ZXIiLCJhIiwiQ1NTVHJhbnNpdGlvbiIsIm1hcCIsImZpbmlzaGVkIiwiY2F0Y2giLCJzaG93biIsImRvY3VtZW50RWxlbWVudCIsImdldFByb3BlcnR5VmFsdWUiLCJwb2xsIiwidG9CZUNsb3NlVG8iLCJkcmFnIiwiZHgiLCJmcm9tIiwiYiIsInkiLCJ4IiwibW91c2UiLCJtb3ZlIiwiZG93biIsInN0ZXBzIiwidXAiLCJkZXNjcmliZSIsInVzZSIsInZpZXdwb3J0IiwiYXR0ciIsImdldEF0dHJpYnV0ZSIsInRvQmUiLCJ0b0JlQ2hlY2tlZCIsIndpZHRocyIsImYiLCJ0b0hhdmVBdHRyaWJ1dGUiLCJ0b0JlTGVzc1RoYW4iLCJyZWxvYWQiLCJsb2NhbFN0b3JhZ2UiLCJnZXRJdGVtIiwiZm9jdXMiLCJrZXlib2FyZCIsInByZXNzIiwic3RvcHBlZCIsImRpc3BhdGNoRXZlbnQiLCJEcmFnRXZlbnQiLCJidWJibGVzIiwiY2FuY2VsYWJsZSIsInVybCIsIndhaXRGb3JUaW1lb3V0Iiwib3BhY2l0eSIsIm1pZCIsInRvQmVHcmVhdGVyVGhhbiIsInRyYW5zaXRpb25EdXJhdGlvbiIsInJlcSIsIndhaXRGb3JSZXF1ZXN0Iiwic3RhcnRzV2l0aCIsImNsaWNrIiwicG9zaXRpb24iLCJ0b0NvbnRhaW5UZXh0IiwiZ2V0QnlSb2xlIiwibmFtZSIsInRvQmVWaXNpYmxlIiwiaW5jbHVkZSIsImFuYWx5emUiLCJ2aW9sYXRpb25zIiwidiIsImlkIiwibm9kZXMiLCJuIiwidGFyZ2V0Iiwiam9pbiIsInRvRXF1YWwiLCJ0b0hhdmVDb3VudCIsInJlZHVjZWRNb3Rpb24iLCJjdXJzb3IiLCJhbmltYXRpb25OYW1lIiwibm90IiwiaG92ZXIiLCJlbXVsYXRlTWVkaWEiLCJyaWdodCIsImZvcmNlZENvbG9ycyIsInNhbWUiLCJsb29rIiwiZSIsImJhY2tncm91bmRDb2xvciIsIm91dGxpbmVTdHlsZSIsIm91dCIsImtpbmRzIiwic2VsIiwiY2hvc2VuIiwib24iLCJxdWVyeVNlbGVjdG9yQWxsIiwiY2hlY2tWaXNpYmlsaXR5IiwiX29uJGNsb3Nlc3QkcXVlcnlTZWxlIiwiX29uJGNsb3Nlc3QiLCJvZmYiLCJjbG9zZXN0IiwiZmluZCIsInB1c2giLCJ0ZXh0Q29udGVudCIsInRyaW0iLCJzbGljZSIsImxlbmd0aCJdLCJzb3VyY2VzIjpbImxvZ28uc3BlYy50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyB0ZXN0LCBleHBlY3QsIHR5cGUgUGFnZSB9IGZyb20gXCJAcGxheXdyaWdodC90ZXN0XCI7XG5pbXBvcnQgQXhlQnVpbGRlciBmcm9tIFwiQGF4ZS1jb3JlL3BsYXl3cmlnaHRcIjtcblxuLy8gVGhlIGRyYWdnYWJsZSBWaW4ncyBBdGVsaWVyIGxvZ28gaW4gdGhlIGNyZWRpdHMgc2lnbi1vZmYgbW9ycGhzIGJldHdlZW4gdGhyZWUgZm9ybXMgKHNob3J0IDwvPiwgbWlkZGxlIDwvaW4+LCBsb25nIDwvQXRlbGllcj4pLFxuLy8gZHJpdmVuIGJ5IG9uZSBDU1MgdmFyaWFibGUsIC0tbG9nby14LiBMb2NhdG9ycyBhcmUgc2NvcGVkIHRvIHRoZSBzaWduLW9mZi5cbmNvbnN0IFggPSB7IHNob3J0OiA1NDAsIG1pZGRsZTogNzM0LCBsb25nOiAxNDkxLjQgfTtcbmNvbnN0IFNJR04gPSBcIi5zdHVkaW8tc2lnbm9mZlwiO1xuLy8gU2xvdyAoc29mdHdhcmUtcmVuZGVyZWQpIG1hY2hpbmVzIG5lZWQgcm9vbSBmb3IgdGhlIC0tbG9nby14IG1vcnBoIHRvIGZpbmlzaC5cbmNvbnN0IFBPTEwgPSB7IHRpbWVvdXQ6IDE1XzAwMCB9O1xuY29uc3QgaHRtbCA9IChwYWdlOiBQYWdlKSA9PiBwYWdlLmxvY2F0b3IoXCJodG1sXCIpO1xuY29uc3QgbGluayA9IChwYWdlOiBQYWdlKSA9PiBwYWdlLmxvY2F0b3IoYCR7U0lHTn0gLmJyYW5kYCk7XG5jb25zdCBsb2dvID0gKHBhZ2U6IFBhZ2UpID0+IHBhZ2UubG9jYXRvcihgJHtTSUdOfSBzdmcuYnJhbmQtbG9nb2ApO1xuY29uc3QgcmFkaW8gPSAocGFnZTogUGFnZSwgZm9ybTogc3RyaW5nKSA9PiBwYWdlLmxvY2F0b3IoYCR7U0lHTn0gaW5wdXRbbmFtZT1cImxvZ28tZm9ybVwiXVt2YWx1ZT1cIiR7Zm9ybX1cIl1gKTtcbi8qKiBUaGUgcmlnaHQgY2hldnJvbidzIHN0YXJ0IGluIHZpZXdCb3ggdW5pdHMsIG1lYXN1cmVkIGZyb20gdGhlIHJlbmRlcmVkIGdlb21ldHJ5IChtaW51cyB0aGUgaG92ZXIvZmlyc3QtdmlzaXQgaGludCB0dWcpLiAqL1xuY29uc3QgY2hldnJvblggPSAocGFnZTogUGFnZSkgPT5cbiAgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7XG4gICAgY29uc3QgcyA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoXCIuc3R1ZGlvLXNpZ25vZmYgLmJyYW5kLWxvZ29cIikhLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IGVsID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcihcIi5zdHVkaW8tc2lnbm9mZiAuYmwtcmlnaHRcIikhO1xuICAgIGNvbnN0IHIgPSBlbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCB0dWcgPSBwYXJzZUZsb2F0KGdldENvbXB1dGVkU3R5bGUoZWwpLnRyYW5zbGF0ZSkgfHwgMDtcbiAgICByZXR1cm4gKHIubGVmdCAtIHMubGVmdCkgLyAocy5oZWlnaHQgLyA0MzIpIC0gdHVnO1xuICB9KTtcbmNvbnN0IHdpZHRoID0gYXN5bmMgKHBhZ2U6IFBhZ2UpID0+IChhd2FpdCBsb2dvKHBhZ2UpLmJvdW5kaW5nQm94KCkpIS53aWR0aDtcbmFzeW5jIGZ1bmN0aW9uIG9wZW4ocGFnZTogUGFnZSkge1xuICBhd2FpdCBwYWdlLnJvdXRlKFwiaHR0cHM6Ly92d2VzbGV5LmRldi8qKlwiLCAocikgPT4gci5mdWxmaWxsKHsgc3RhdHVzOiAyMDAsIGNvbnRlbnRUeXBlOiBcInRleHQvaHRtbFwiLCBib2R5OiBcIm9rXCIgfSkpO1xuICBhd2FpdCBwYWdlLmdvdG8oXCIvXCIpO1xuICBhd2FpdCBsaW5rKHBhZ2UpLnNjcm9sbEludG9WaWV3SWZOZWVkZWQoKTtcbn1cbmFzeW5jIGZ1bmN0aW9uIHBpY2socGFnZTogUGFnZSwgZm9ybToga2V5b2YgdHlwZW9mIFgpIHtcbiAgYXdhaXQgcmFkaW8ocGFnZSwgZm9ybSkuY2hlY2soeyBmb3JjZTogdHJ1ZSB9KTtcbiAgLy8gVGFyZ2V0ID0gdGhlIC0tbG9nby14IHRoZSBwYWdlIHJlc29sdmVkIGZvciB0aGlzIGZvcm0gYW5kIHZpZXdwb3J0IChodG1sIGRvZXMgbm90IHRyYW5zaXRpb24pLCBhZnRlciB0aGUgbW9ycGggaGFzIHNldHRsZWQuXG4gIGF3YWl0IHBhZ2UuZXZhbHVhdGUoKCkgPT4gUHJvbWlzZS5hbGwoZG9jdW1lbnQuZ2V0QW5pbWF0aW9ucygpLmZpbHRlcigoYSkgPT4gYSBpbnN0YW5jZW9mIENTU1RyYW5zaXRpb24pLm1hcCgoYSkgPT4gYS5maW5pc2hlZC5jYXRjaCgoKSA9PiAwKSkpKTtcbiAgY29uc3Qgc2hvd24gPSBhd2FpdCBwYWdlLmV2YWx1YXRlKCgpID0+IHBhcnNlRmxvYXQoZ2V0Q29tcHV0ZWRTdHlsZShkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQpLmdldFByb3BlcnR5VmFsdWUoXCItLWxvZ28teFwiKSkpO1xuICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBjaGV2cm9uWChwYWdlKSwgUE9MTCkudG9CZUNsb3NlVG8oc2hvd24sIDApO1xufVxuYXN5bmMgZnVuY3Rpb24gZHJhZyhwYWdlOiBQYWdlLCBkeDogbnVtYmVyLCBmcm9tID0gMTApIHtcbiAgY29uc3QgYiA9IChhd2FpdCBsaW5rKHBhZ2UpLmJvdW5kaW5nQm94KCkpITtcbiAgY29uc3QgeSA9IGIueSArIGIuaGVpZ2h0IC8gMjtcbiAgY29uc3QgeCA9IGIueCArIGZyb207XG4gIGF3YWl0IHBhZ2UubW91c2UubW92ZSh4LCB5KTtcbiAgYXdhaXQgcGFnZS5tb3VzZS5kb3duKCk7XG4gIGF3YWl0IHBhZ2UubW91c2UubW92ZSh4ICsgZHggLyAyLCB5LCB7IHN0ZXBzOiA2IH0pO1xuICBhd2FpdCBwYWdlLm1vdXNlLm1vdmUoeCArIGR4LCB5LCB7IHN0ZXBzOiA2IH0pO1xuICBhd2FpdCBwYWdlLm1vdXNlLnVwKCk7XG59XG5cbnRlc3QuZGVzY3JpYmUoXCJkZXNrdG9wXCIsICgpID0+IHtcbiAgdGVzdC51c2UoeyB2aWV3cG9ydDogeyB3aWR0aDogMTI4MCwgaGVpZ2h0OiA4MDAgfSB9KTtcblxuICB0ZXN0KFwiZGVmYXVsdCBmb3JtIGlzIG1pZGRsZVwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBvcGVuKHBhZ2UpO1xuICAgIGNvbnN0IGF0dHIgPSBhd2FpdCBodG1sKHBhZ2UpLmdldEF0dHJpYnV0ZShcImRhdGEtbG9nb1wiKTtcbiAgICBleHBlY3QoYXR0ciA9PT0gbnVsbCB8fCBhdHRyID09PSBcIm1pZGRsZVwiKS50b0JlKHRydWUpO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IGNoZXZyb25YKHBhZ2UpLCBQT0xMKS50b0JlQ2xvc2VUbyhYLm1pZGRsZSwgMCk7XG4gICAgYXdhaXQgZXhwZWN0KHJhZGlvKHBhZ2UsIFwibWlkZGxlXCIpKS50b0JlQ2hlY2tlZCgpO1xuICB9KTtcblxuICB0ZXN0KFwicmFkaW9zIHN3aXRjaCB0aGUgZm9ybSBhbmQgaXQgcGVyc2lzdHMgYWNyb3NzIGEgcmVsb2FkXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IG9wZW4ocGFnZSk7XG4gICAgY29uc3Qgd2lkdGhzID0geyBzaG9ydDogMCwgbWlkZGxlOiAwLCBsb25nOiAwIH07XG4gICAgZm9yIChjb25zdCBmIG9mIFtcInNob3J0XCIsIFwibG9uZ1wiLCBcIm1pZGRsZVwiXSBhcyBjb25zdCkge1xuICAgICAgYXdhaXQgcGljayhwYWdlLCBmKTtcbiAgICAgIGF3YWl0IGV4cGVjdChodG1sKHBhZ2UpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWxvZ29cIiwgZik7XG4gICAgICB3aWR0aHNbZl0gPSBhd2FpdCB3aWR0aChwYWdlKTtcbiAgICB9XG4gICAgZXhwZWN0KHdpZHRocy5zaG9ydCkudG9CZUxlc3NUaGFuKHdpZHRocy5taWRkbGUpO1xuICAgIGV4cGVjdCh3aWR0aHMubWlkZGxlKS50b0JlTGVzc1RoYW4od2lkdGhzLmxvbmcpO1xuICAgIGF3YWl0IHBpY2socGFnZSwgXCJsb25nXCIpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgYXdhaXQgZXhwZWN0KGh0bWwocGFnZSkpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbG9nb1wiLCBcImxvbmdcIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gY2hldnJvblgocGFnZSksIFBPTEwpLnRvQmVDbG9zZVRvKFgubG9uZywgMCk7XG4gICAgYXdhaXQgZXhwZWN0KHJhZGlvKHBhZ2UsIFwibG9uZ1wiKSkudG9CZUNoZWNrZWQoKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcImxvZ28tZm9ybVwiKSkpLnRvQmUoXCJsb25nXCIpO1xuICB9KTtcblxuICB0ZXN0KFwidGhlIHJhZGlvcyB3b3JrIHdpdGggYXJyb3cga2V5c1wiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBvcGVuKHBhZ2UpO1xuICAgIGF3YWl0IHJhZGlvKHBhZ2UsIFwibWlkZGxlXCIpLmZvY3VzKCk7XG4gICAgYXdhaXQgcGFnZS5rZXlib2FyZC5wcmVzcyhcIkFycm93UmlnaHRcIik7XG4gICAgYXdhaXQgZXhwZWN0KHJhZGlvKHBhZ2UsIFwibG9uZ1wiKSkudG9CZUNoZWNrZWQoKTtcbiAgICBhd2FpdCBleHBlY3QoaHRtbChwYWdlKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1sb2dvXCIsIFwibG9uZ1wiKTtcbiAgICBhd2FpdCBwYWdlLmtleWJvYXJkLnByZXNzKFwiQXJyb3dMZWZ0XCIpO1xuICAgIGF3YWl0IHBhZ2Uua2V5Ym9hcmQucHJlc3MoXCJBcnJvd0xlZnRcIik7XG4gICAgYXdhaXQgZXhwZWN0KHJhZGlvKHBhZ2UsIFwic2hvcnRcIikpLnRvQmVDaGVja2VkKCk7XG4gICAgYXdhaXQgZXhwZWN0KGh0bWwocGFnZSkpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbG9nb1wiLCBcInNob3J0XCIpO1xuICB9KTtcblxuICB0ZXN0KFwidGhlIGxvZ28gbmV2ZXIgc3RhcnRzIHRoZSBicm93c2VyJ3Mgb3duIGxpbmsgZHJhZyAoRmlyZWZveCBkaWQsIGFuZCB0aGUgbG9nbyBzdGF5ZWQgcHV0KVwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBvcGVuKHBhZ2UpO1xuICAgIGF3YWl0IGV4cGVjdChsaW5rKHBhZ2UpKS50b0hhdmVBdHRyaWJ1dGUoXCJkcmFnZ2FibGVcIiwgXCJmYWxzZVwiKTtcbiAgICBjb25zdCBzdG9wcGVkID0gYXdhaXQgbGluayhwYWdlKS5ldmFsdWF0ZSgoZWwpID0+ICFlbC5kaXNwYXRjaEV2ZW50KG5ldyBEcmFnRXZlbnQoXCJkcmFnc3RhcnRcIiwgeyBidWJibGVzOiB0cnVlLCBjYW5jZWxhYmxlOiB0cnVlIH0pKSk7XG4gICAgZXhwZWN0KHN0b3BwZWQpLnRvQmUodHJ1ZSk7XG4gIH0pO1xuXG4gIHRlc3QoXCJkcmFnZ2luZyB0aGUgbG9nbyByaWdodCBzbmFwcyB0byBsb25nLCBsZWZ0IHRvIHNob3J0LCBhbmQgbmV2ZXIgbmF2aWdhdGVzXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IG9wZW4ocGFnZSk7XG4gICAgY29uc3QgdXJsID0gcGFnZS51cmwoKTtcbiAgICBhd2FpdCBkcmFnKHBhZ2UsIDEyMCk7XG4gICAgYXdhaXQgZXhwZWN0KGh0bWwocGFnZSkpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbG9nb1wiLCBcImxvbmdcIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gY2hldnJvblgocGFnZSksIFBPTEwpLnRvQmVDbG9zZVRvKFgubG9uZywgMCk7XG4gICAgZXhwZWN0KHBhZ2UudXJsKCkpLnRvQmUodXJsKTtcbiAgICBhd2FpdCBwYWdlLndhaXRGb3JUaW1lb3V0KDIwMCk7XG4gICAgYXdhaXQgZHJhZyhwYWdlLCAtMTAwLCAxMjApO1xuICAgIGF3YWl0IGV4cGVjdChodG1sKHBhZ2UpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWxvZ29cIiwgXCJzaG9ydFwiKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBjaGV2cm9uWChwYWdlKSwgUE9MTCkudG9CZUNsb3NlVG8oWC5zaG9ydCwgMCk7XG4gICAgZXhwZWN0KHBhZ2UudXJsKCkpLnRvQmUodXJsKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiBsb2NhbFN0b3JhZ2UuZ2V0SXRlbShcImxvZ28tZm9ybVwiKSkpLnRvQmUoXCJzaG9ydFwiKTtcbiAgfSk7XG5cbiAgdGVzdChcIndoaWxlIGRyYWdnaW5nIHRoZSBsb2dvIGhvbGRzIGVhY2ggZm9ybSBmb3IgYSBzdHJldGNoIChhIG5vdGNoKSwgdGhlbiBmb2xsb3dzIHRoZSBwb2ludGVyLCB3aXRoIG5vIHRyYW5zaXRpb25cIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgb3BlbihwYWdlKTtcbiAgICBjb25zdCBiID0gKGF3YWl0IGxpbmsocGFnZSkuYm91bmRpbmdCb3goKSkhO1xuICAgIGNvbnN0IHkgPSBiLnkgKyBiLmhlaWdodCAvIDI7XG4gICAgYXdhaXQgcGFnZS5tb3VzZS5tb3ZlKGIueCArIDEwLCB5KTtcbiAgICBhd2FpdCBwYWdlLm1vdXNlLmRvd24oKTtcbiAgICAvLyAxOHB4IHJpZ2h0IG9mIHRoZSBzdGFydDogc3RpbGwgaW5zaWRlIHRoZSBtaWRkbGUgZm9ybSdzIG5vdGNoLCA8L2luPiBmdWxseSBzaG93bi5cbiAgICBhd2FpdCBwYWdlLm1vdXNlLm1vdmUoYi54ICsgMjgsIHksIHsgc3RlcHM6IDQgfSk7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gY2hldnJvblgocGFnZSksIFBPTEwpLnRvQmVDbG9zZVRvKFgubWlkZGxlLCAwKTtcbiAgICBleHBlY3QoYXdhaXQgcGFnZS5sb2NhdG9yKGAke1NJR059IC5ibC1pbmApLmV2YWx1YXRlKChlbCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShlbCkub3BhY2l0eSkpLnRvQmUoXCIxXCIpO1xuICAgIC8vIDQwcHg6IHBhc3QgdGhlIG5vdGNoLCBvbiB0aGUgd2F5IHRvIHRoZSBsb25nIGZvcm0uXG4gICAgYXdhaXQgcGFnZS5tb3VzZS5tb3ZlKGIueCArIDUwLCB5LCB7IHN0ZXBzOiA0IH0pO1xuICAgIGNvbnN0IG1pZCA9IGF3YWl0IGNoZXZyb25YKHBhZ2UpO1xuICAgIGV4cGVjdChtaWQpLnRvQmVHcmVhdGVyVGhhbihYLm1pZGRsZSArIDEwMCk7XG4gICAgZXhwZWN0KG1pZCkudG9CZUxlc3NUaGFuKFgubG9uZyk7XG4gICAgZXhwZWN0KGF3YWl0IGxvZ28ocGFnZSkuZXZhbHVhdGUoKGVsKSA9PiBnZXRDb21wdXRlZFN0eWxlKGVsKS50cmFuc2l0aW9uRHVyYXRpb24pKS50b0JlKFwiMHNcIik7XG4gICAgYXdhaXQgcGFnZS5tb3VzZS51cCgpO1xuICB9KTtcblxuICB0ZXN0KFwiYSBzaG9ydCBkcmFnIGVpdGhlciB3YXkgbGV0cyBnbyBvbiB0aGUgbWlkZGxlIGZvcm1cIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgb3BlbihwYWdlKTtcbiAgICBhd2FpdCBkcmFnKHBhZ2UsIDI1KTtcbiAgICBhd2FpdCBleHBlY3QoaHRtbChwYWdlKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1sb2dvXCIsIFwibWlkZGxlXCIpO1xuICAgIGF3YWl0IHBhZ2Uud2FpdEZvclRpbWVvdXQoMjAwKTtcbiAgICBhd2FpdCBkcmFnKHBhZ2UsIC0xOCwgNDApO1xuICAgIGF3YWl0IGV4cGVjdChodG1sKHBhZ2UpKS50b0hhdmVBdHRyaWJ1dGUoXCJkYXRhLWxvZ29cIiwgXCJtaWRkbGVcIik7XG4gIH0pO1xuXG4gIHRlc3QoXCJhIHBsYWluIGNsaWNrIG9uIHRoZSBsb2dvIGdvZXMgdG8gdndlc2xleS5kZXZcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgb3BlbihwYWdlKTtcbiAgICBhd2FpdCBleHBlY3QobGluayhwYWdlKSkudG9IYXZlQXR0cmlidXRlKFwiaHJlZlwiLCBcImh0dHBzOi8vdndlc2xleS5kZXZcIik7XG4gICAgY29uc3QgcmVxID0gcGFnZS53YWl0Rm9yUmVxdWVzdCgocikgPT4gci51cmwoKS5zdGFydHNXaXRoKFwiaHR0cHM6Ly92d2VzbGV5LmRldlwiKSk7XG4gICAgYXdhaXQgbGluayhwYWdlKS5jbGljayh7IHBvc2l0aW9uOiB7IHg6IDEwLCB5OiAxMCB9IH0pO1xuICAgIGF3YWl0IHJlcTtcbiAgfSk7XG5cbiAgdGVzdChcInNpZ24tb2ZmIHRleHQgYW5kIGJvdGggTG9nbyBieSBsaW5rcyBhcmUgdmlzaWJsZSwgYW5kIGF4ZSBpcyBjbGVhblwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBvcGVuKHBhZ2UpO1xuICAgIGF3YWl0IGV4cGVjdChwYWdlLmxvY2F0b3IoU0lHTikpLnRvQ29udGFpblRleHQoXCJDb3B5cmlnaHQgMjAyNiBWaW4ncyBBdGVsaWVyLlwiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFNJR04pKS50b0NvbnRhaW5UZXh0KFwiRGVzaWduZWQgYW5kIGJ1aWx0IGJ5IFZpbi5cIik7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihTSUdOKS5nZXRCeVJvbGUoXCJsaW5rXCIsIHsgbmFtZTogXCJAcG9ydHVzX3dvcmtzdGF0aW9uXCIgfSkpLnRvQmVWaXNpYmxlKCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihTSUdOKS5nZXRCeVJvbGUoXCJsaW5rXCIsIHsgbmFtZTogXCJAd2Fzb24yNV9welwiIH0pKS50b0JlVmlzaWJsZSgpO1xuICAgIGF3YWl0IHBhZ2Uud2FpdEZvclRpbWVvdXQoODAwKTsgLy8gbGV0IGVudHJhbmNlIGFuaW1hdGlvbnMgc2V0dGxlIGJlZm9yZSBheGVcbiAgICBjb25zdCByID0gYXdhaXQgbmV3IEF4ZUJ1aWxkZXIoeyBwYWdlIH0pLmluY2x1ZGUoU0lHTikuYW5hbHl6ZSgpO1xuICAgIGV4cGVjdChyLnZpb2xhdGlvbnMubWFwKCh2KSA9PiBgJHt2LmlkfTogJHt2Lm5vZGVzLm1hcCgobikgPT4gbi50YXJnZXQpLmpvaW4oXCIgXCIpfWApKS50b0VxdWFsKFtdKTtcbiAgfSk7XG5cbiAgdGVzdChcInRoZSBoZWFkZXIgaXMgdW5jaGFuZ2VkOiBvd24gYnJhbmQgcHJlc2VudCwgbm8gbG9nbyBpbnNpZGUgaXRcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgcGFnZS5nb3RvKFwiL1wiKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaGVhZGVyLnRvcCAudG9wX19icmFuZFwiKSkudG9CZVZpc2libGUoKTtcbiAgICBhd2FpdCBleHBlY3QocGFnZS5sb2NhdG9yKFwiaGVhZGVyLnRvcCAuYnJhbmQtbG9nb1wiKSkudG9IYXZlQ291bnQoMCk7XG4gICAgYXdhaXQgZXhwZWN0KHBhZ2UubG9jYXRvcihcImhlYWRlci50b3AgW2RhdGEtbG9nby1saW5rXVwiKSkudG9IYXZlQ291bnQoMCk7XG4gIH0pO1xufSk7XG5cbnRlc3QuZGVzY3JpYmUoXCJuYXJyb3cgc2NyZWVuc1wiLCAoKSA9PiB7XG4gIHRlc3QudXNlKHsgdmlld3BvcnQ6IHsgd2lkdGg6IDM3NSwgaGVpZ2h0OiA4MDAgfSB9KTtcblxuICB0ZXN0KFwidGhlIExvbmcgb3B0aW9uIHNob3dzIHRoZSBtaWRkbGUgZm9ybSBiZWxvdyAzMHJlbSwgYW5kIGRyYWdnaW5nIHJpZ2h0IHN0b3BzIHRoZXJlXCIsIGFzeW5jICh7IHBhZ2UgfSkgPT4ge1xuICAgIGF3YWl0IG9wZW4ocGFnZSk7XG4gICAgY29uc3QgbWlkZGxlID0gYXdhaXQgd2lkdGgocGFnZSk7XG4gICAgYXdhaXQgcmFkaW8ocGFnZSwgXCJsb25nXCIpLmNoZWNrKHsgZm9yY2U6IHRydWUgfSk7XG4gICAgYXdhaXQgZXhwZWN0KGh0bWwocGFnZSkpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtbG9nb1wiLCBcImxvbmdcIik7XG4gICAgYXdhaXQgZXhwZWN0LnBvbGwoKCkgPT4gY2hldnJvblgocGFnZSksIFBPTEwpLnRvQmVDbG9zZVRvKFgubWlkZGxlLCAwKTtcbiAgICBleHBlY3QoYXdhaXQgd2lkdGgocGFnZSkpLnRvQmVDbG9zZVRvKG1pZGRsZSwgMCk7XG4gICAgYXdhaXQgZXhwZWN0KHJhZGlvKHBhZ2UsIFwibG9uZ1wiKSkudG9CZUNoZWNrZWQoKTtcbiAgICBhd2FpdCBwaWNrKHBhZ2UsIFwic2hvcnRcIik7XG4gICAgYXdhaXQgZHJhZyhwYWdlLCAxMjApO1xuICAgIGF3YWl0IGV4cGVjdC5wb2xsKCgpID0+IGNoZXZyb25YKHBhZ2UpLCBQT0xMKS50b0JlQ2xvc2VUbyhYLm1pZGRsZSwgMCk7XG4gIH0pO1xufSk7XG5cbnRlc3QuZGVzY3JpYmUoXCJkcmFnIGhpbnRcIiwgKCkgPT4ge1xuICB0ZXN0LnVzZSh7IHZpZXdwb3J0OiB7IHdpZHRoOiAxMjgwLCBoZWlnaHQ6IDgwMCB9LCByZWR1Y2VkTW90aW9uOiBcIm5vLXByZWZlcmVuY2VcIiB9KTtcblxuICB0ZXN0KFwidG9vbHRpcCwgcmVzaXplIGN1cnNvciwgYW5kIGEgdHVnIG9uIHRoZSBmaXJzdCB0aHJlZSB2aXNpdHMgb25seVwiLCBhc3luYyAoeyBwYWdlIH0pID0+IHtcbiAgICBhd2FpdCBvcGVuKHBhZ2UpO1xuICAgIGF3YWl0IGV4cGVjdChsaW5rKHBhZ2UpKS50b0hhdmVBdHRyaWJ1dGUoXCJ0aXRsZVwiLCBcIkRyYWcgc2lkZXdheXMgdG8gcmVzaXplXCIpO1xuICAgIGV4cGVjdChhd2FpdCBsaW5rKHBhZ2UpLmV2YWx1YXRlKChlbCkgPT4gZ2V0Q29tcHV0ZWRTdHlsZShlbCkuY3Vyc29yKSkudG9CZShcImV3LXJlc2l6ZVwiKTtcbiAgICBhd2FpdCBleHBlY3QobG9nbyhwYWdlKSkudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1oaW50XCIsIFwiXCIpO1xuICAgIGV4cGVjdChhd2FpdCBwYWdlLmxvY2F0b3IoYCR7U0lHTn0gLmJsLXJpZ2h0YCkuZXZhbHVhdGUoKGVsKSA9PiBnZXRDb21wdXRlZFN0eWxlKGVsKS5hbmltYXRpb25OYW1lKSkudG9CZShcImxvZ28taGludFwiKTtcbiAgICBhd2FpdCBwYWdlLnJlbG9hZCgpO1xuICAgIGF3YWl0IHBhZ2UucmVsb2FkKCk7XG4gICAgYXdhaXQgZXhwZWN0KGxvZ28ocGFnZSkpLnRvSGF2ZUF0dHJpYnV0ZShcImRhdGEtaGludFwiLCBcIlwiKTtcbiAgICBhd2FpdCBwYWdlLnJlbG9hZCgpO1xuICAgIGF3YWl0IGV4cGVjdChsb2dvKHBhZ2UpKS5ub3QudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1oaW50XCIpO1xuICB9KTtcblxuICB0ZXN0KFwibm8gdHVnIG9uY2UgYSBmb3JtIGlzIHBpY2tlZCwgYW5kIHRoZSBob3ZlciB0dWcgcG9pbnRzIHRoZSB3YXkgdGhlIGxvZ28gY2FuIHN0aWxsIGdyb3dcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgb3BlbihwYWdlKTtcbiAgICBhd2FpdCBwaWNrKHBhZ2UsIFwibG9uZ1wiKTtcbiAgICBhd2FpdCBwYWdlLnJlbG9hZCgpO1xuICAgIGF3YWl0IGxpbmsocGFnZSkuc2Nyb2xsSW50b1ZpZXdJZk5lZWRlZCgpO1xuICAgIGF3YWl0IGV4cGVjdChsb2dvKHBhZ2UpKS5ub3QudG9IYXZlQXR0cmlidXRlKFwiZGF0YS1oaW50XCIpO1xuICAgIGF3YWl0IGxpbmsocGFnZSkuaG92ZXIoKTtcbiAgICBhd2FpdCBleHBlY3QucG9sbCgoKSA9PiBwYWdlLmxvY2F0b3IoYCR7U0lHTn0gLmJsLXJpZ2h0YCkuZXZhbHVhdGUoKGVsKSA9PiBwYXJzZUZsb2F0KGdldENvbXB1dGVkU3R5bGUoZWwpLnRyYW5zbGF0ZSkpKS50b0JlTGVzc1RoYW4oMCk7XG4gIH0pO1xuXG4gIHRlc3QoXCJyZWR1Y2VkIG1vdGlvbjogbm8gdHVnIGF0IGFsbCwgdGhlIHRvb2x0aXAgc3RheXNcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gICAgYXdhaXQgcGFnZS5lbXVsYXRlTWVkaWEoeyByZWR1Y2VkTW90aW9uOiBcInJlZHVjZVwiIH0pO1xuICAgIGF3YWl0IG9wZW4ocGFnZSk7XG4gICAgYXdhaXQgbGluayhwYWdlKS5ob3ZlcigpO1xuICAgIGNvbnN0IHJpZ2h0ID0gcGFnZS5sb2NhdG9yKGAke1NJR059IC5ibC1yaWdodGApO1xuICAgIGV4cGVjdChhd2FpdCByaWdodC5ldmFsdWF0ZSgoZWwpID0+IGdldENvbXB1dGVkU3R5bGUoZWwpLmFuaW1hdGlvbk5hbWUpKS50b0JlKFwibm9uZVwiKTtcbiAgICBleHBlY3QoYXdhaXQgcmlnaHQuZXZhbHVhdGUoKGVsKSA9PiBnZXRDb21wdXRlZFN0eWxlKGVsKS50cmFuc2xhdGUpKS50b0JlKFwibm9uZVwiKTtcbiAgICBhd2FpdCBleHBlY3QobGluayhwYWdlKSkudG9IYXZlQXR0cmlidXRlKFwidGl0bGVcIiwgXCJEcmFnIHNpZGV3YXlzIHRvIHJlc2l6ZVwiKTtcbiAgfSk7XG59KTtcblxuLy8gV2luZG93cyBjb250cmFzdCB0aGVtZXMgcmVwbGFjZSBldmVyeSBiYWNrZ3JvdW5kIGFuZCBkcm9wIHNoYWRvd3MsIHNvIGEgY2hvaWNlIHRoYXQgaXMgb25seSBhIGJhY2tncm91bmQgd291bGQgdmFuaXNoLlxudGVzdChcImluIGEgY29udHJhc3QgdGhlbWUgZXZlcnkgY2hvc2VuIGJ1dHRvbiwgdGFiIGFuZCB0aGUgbG9nbyBzaXplIGxvb2sgZGlmZmVyZW50IGZyb20gdGhlIHJlc3RcIiwgYXN5bmMgKHsgcGFnZSB9KSA9PiB7XG4gIGF3YWl0IHBhZ2UuZW11bGF0ZU1lZGlhKHsgZm9yY2VkQ29sb3JzOiBcImFjdGl2ZVwiIH0pO1xuICBhd2FpdCBvcGVuKHBhZ2UpO1xuICBjb25zdCBzYW1lID0gYXdhaXQgcGFnZS5ldmFsdWF0ZSgoKSA9PiB7XG4gICAgY29uc3QgbG9vayA9IChlOiBFbGVtZW50KSA9PiBbZ2V0Q29tcHV0ZWRTdHlsZShlKS5iYWNrZ3JvdW5kQ29sb3IsIGdldENvbXB1dGVkU3R5bGUoZSkub3V0bGluZVN0eWxlXS5qb2luKCk7XG4gICAgY29uc3Qgb3V0OiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IGtpbmRzOiBbc3RyaW5nLCAoZTogRWxlbWVudCkgPT4gYm9vbGVhbl1bXSA9IFtcbiAgICAgIFtcIlthcmlhLXByZXNzZWRdXCIsIChlKSA9PiBlLmdldEF0dHJpYnV0ZShcImFyaWEtcHJlc3NlZFwiKSA9PT0gXCJ0cnVlXCJdLFxuICAgICAgW1wiW3JvbGU9dGFiXVwiLCAoZSkgPT4gZS5nZXRBdHRyaWJ1dGUoXCJhcmlhLXNlbGVjdGVkXCIpID09PSBcInRydWVcIl0sXG4gICAgICBbXCIubG9nby1waWNrIGxhYmVsXCIsIChlKSA9PiAhIWUucXVlcnlTZWxlY3RvcihcImlucHV0OmNoZWNrZWRcIildLFxuICAgIF07XG4gICAgZm9yIChjb25zdCBbc2VsLCBjaG9zZW5dIG9mIGtpbmRzKVxuICAgICAgZm9yIChjb25zdCBvbiBvZiBbLi4uZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbChzZWwpXS5maWx0ZXIoKGUpID0+IGNob3NlbihlKSAmJiBlLmNoZWNrVmlzaWJpbGl0eSgpKSkge1xuICAgICAgICBjb25zdCBvZmYgPSBbLi4uKG9uLmNsb3Nlc3QoXCJ1bCwgb2wsIFtyb2xlPXRhYmxpc3RdLCAubG9nby1waWNrLCBkaXZcIik/LnF1ZXJ5U2VsZWN0b3JBbGwoc2VsKSA/PyBbXSldLmZpbmQoKGUpID0+ICFjaG9zZW4oZSkpO1xuICAgICAgICBpZiAob2ZmICYmIGxvb2sob2ZmKSA9PT0gbG9vayhvbikpIG91dC5wdXNoKGAke3NlbH06ICR7b24udGV4dENvbnRlbnQhLnRyaW0oKS5zbGljZSgwLCAzMCl9YCk7XG4gICAgICB9XG4gICAgcmV0dXJuIHsgb3V0LCBsb2dvOiBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKFwiLmxvZ28tcGljayBpbnB1dDpjaGVja2VkXCIpLmxlbmd0aCB9O1xuICB9KTtcbiAgZXhwZWN0KHNhbWUpLnRvRXF1YWwoeyBvdXQ6IFtdLCBsb2dvOiAxIH0pO1xufSk7XG4iXSwibWFwcGluZ3MiOiJBQUFBLFNBQVNBLElBQUksRUFBRUMsTUFBTSxRQUFtQixrQkFBa0I7QUFDMUQsT0FBT0MsVUFBVSxNQUFNLHNCQUFzQjs7QUFFN0M7QUFDQTtBQUNBLE1BQU1DLENBQUMsR0FBRztFQUFFQyxLQUFLLEVBQUUsR0FBRztFQUFFQyxNQUFNLEVBQUUsR0FBRztFQUFFQyxJQUFJLEVBQUU7QUFBTyxDQUFDO0FBQ25ELE1BQU1DLElBQUksR0FBRyxpQkFBaUI7QUFDOUI7QUFDQSxNQUFNQyxJQUFJLEdBQUc7RUFBRUMsT0FBTyxFQUFFO0FBQU8sQ0FBQztBQUNoQyxNQUFNQyxJQUFJLEdBQUlDLElBQVUsSUFBS0EsSUFBSSxDQUFDQyxPQUFPLENBQUMsTUFBTSxDQUFDO0FBQ2pELE1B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