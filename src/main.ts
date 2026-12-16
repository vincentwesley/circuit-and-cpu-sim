import "./style.css";
import "./credits/credits.js";
import "./brand/logo-resize";
import { applyTheme, nextTheme, type Theme } from "./theme";
import { load } from "./app/store";
import { home, levelsPage } from "./app/pages/home";
import { level } from "./app/pages/level";
import { run } from "./app/pages/run";

const KEY = "theme";
const themeStore = {
  get: (): Theme => {
    try {
      return localStorage.getItem(KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  },
  set: (t: Theme) => {
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* storage blocked: theme just won't persist */
    }
  },
};

const btn = document.querySelector<HTMLButtonElement>("#theme")!;
function sync(t: Theme): void {
  applyTheme(t);
  btn.setAttribute("aria-pressed", String(t === "light"));
  btn.textContent = t === "light" ? "Dark theme" : "Light theme";
}
sync(themeStore.get());
btn.addEventListener("click", () => {
  const t = nextTheme(themeStore.get());
  themeStore.set(t);
  sync(t);
});

load();
const app = document.querySelector<HTMLElement>("#app")!;
let cleanup: (() => void) | void;
let first = true;

function route(): void {
  if (cleanup) cleanup();
  cleanup = undefined;
  const hash = location.hash.replace(/^#\/?/, "");
  const [page, arg] = hash.split("/");
  let nav = "";
  if (page === "levels") {
    levelsPage(app);
    nav = "levels";
    document.title = "Levels · Circuit & CPU Sim";
  } else if (page === "level" && arg) {
    level(app, decodeURIComponent(arg));
    nav = "levels";
  } else if (page === "run") {
    cleanup = run(app);
    nav = "run";
    document.title = "Run programs · Circuit & CPU Sim";
  } else {
    home(app);
    document.title = "Circuit & CPU Sim";
  }
  for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-nav]")) {
    if (a.dataset.nav === nav) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  // Move focus to the new page (not on first load, so the skip link stays first).
  if (!first) {
    app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  first = false;
}

addEventListener("hashchange", route);
route();
