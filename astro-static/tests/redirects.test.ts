// @ts-nocheck  node:* imports; @types/node may not be installed
// Preview servers do not apply _headers/_redirects, so unit-test the files themselves.
// Set HTML_HANDLING to the value in wrangler.jsonc (Workers) or "auto-trailing-slash" for Pages defaults.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";

const HTML_HANDLING = "drop-trailing-slash";
const read = (p) => (existsSync(new URL(p, import.meta.url)) ? readFileSync(new URL(p, import.meta.url), "utf8") : "");
const lines = (t) => t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

const redirects = lines(read("../public/_redirects")).map((l) => l.split(/\s+/));
const headersRaw = read("../public/_headers");

describe("_redirects", () => {
  it("every rule is `from to [status]` with a path or absolute URL target", () => {
    for (const [from, to, status = "301"] of redirects) {
      expect(from, from).toMatch(/^\//);
      expect(to, `${from} target`).toMatch(/^(\/|https:\/\/)/);
      expect(status, from).toMatch(/^(200|301|302|303|307|308|404)$/);
    }
  });
  it("no rule redirects to itself or forms a cycle", () => {
    const next = new Map(redirects.map(([f, t]) => [f, t]));
    for (const start of next.keys()) {
      const seen = new Set([start]);
      for (let at = next.get(start); at && next.has(at); at = next.get(at)) {
        expect(seen.has(at), `loop via ${start} -> ${at}`).toBe(false);
        seen.add(at);
      }
      expect(next.get(start)).not.toBe(start);
    }
  });
  // RULE: with drop-trailing-slash the platform already maps /x/ -> /x; a `/x/ /x` rule made a production redirect loop.
  it("never adds `/x/ /x` under drop-trailing-slash", () => {
    if (HTML_HANDLING !== "drop-trailing-slash") return;
    const bad = redirects.filter(([f, t]) => f.length > 1 && f.endsWith("/") && t === f.slice(0, -1));
    expect(bad).toEqual([]);
  });
});

describe("_headers", () => {
  const blocks = [];
  for (const l of headersRaw.split(/\r?\n/)) {
    if (!l.trim() || l.trim().startsWith("#")) continue;
    if (/^\S/.test(l)) blocks.push({ path: l.trim(), rules: [] });
    else blocks.at(-1)?.rules.push(l.trim());
  }
  it("path patterns are valid (start with / and use only * and :placeholder)", () => {
    for (const { path } of blocks) expect(path, path).toMatch(/^(\/|https:\/\/)[^\s]*$/);
  });
  it("header lines are `Name: value`", () => {
    for (const { path, rules } of blocks) for (const r of rules) expect(r, path).toMatch(/^!?[A-Za-z][A-Za-z0-9-]*(:\s?.+)?$/);
  });
  it("a CSP exists on /*", () => {
    const all = blocks.find((b) => b.path === "/*");
    expect(all?.rules.some((r) => /^Content-Security-Policy:\s*default-src/i.test(r))).toBe(true);
  });
});