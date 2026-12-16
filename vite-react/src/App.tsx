import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { StudioSignoff } from "./brand/StudioSignoff";
import { applyTheme, nextTheme, type Theme } from "./theme";

const KEY = "theme";
function load(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}
function save(t: Theme): void {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* storage blocked: theme just won't persist */
  }
}

export function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const t = load();
    applyTheme(t);
    return t;
  });
  const [count, setCount] = useState(0);
  const reduce = useReducedMotion();

  const toggle = () => {
    const t = nextTheme(theme);
    save(t);
    applyTheme(t);
    setTheme(t);
  };

  return (
    <>
      <header className="top">
        <p className="hs-eyebrow">Starter</p>
        <h1>Vite React Starter</h1>
        <button className="hs-btn" type="button" aria-pressed={theme === "light"} onClick={toggle}>
          {theme === "light" ? "Dark theme" : "Light theme"}
        </button>
      </header>
      <main>
        <section className="hs-card" aria-labelledby="h-count">
          <h2 id="h-count">Counter</h2>
          <p>
            Count:{" "}
            <motion.output
              key={count}
              id="count"
              className="mono inline-block"
              initial={reduce ? false : { scale: 1.25 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 15 }}
            >
              {count}
            </motion.output>
          </p>
          <button className="hs-btn" type="button" onClick={() => setCount((c) => c + 1)}>
            Add one
          </button>
        </section>
      </main>
      <StudioSignoff />
    </>
  );
}
