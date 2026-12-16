# astro-static (starter)

Astro static site (house style kit, credits card). Part of the `starters` monorepo; copied into new projects by `new-project`.

## Rules
- Read `docs/next-session.md` first; update it when state changes.
- Node 24, npm only, commit `package-lock.json`, install with `npm ci --ignore-scripts`. No install-time scripts.
- Verification tiers: root `CLAUDE.md` section 4 only. Commands: `npm run check` (typecheck + lint + unit), `npm run build`, `npm run check:budgets`, `npm run e2e`.
- Dark is the default; light only via the toggle. Reuse `hs-` classes. Kit copies (`src/styles`, `src/scripts`, `public/theme-init.js`) are re-copied from `_house`, never edited.
- `/theme-init.js` stays an external classic script in `<head>`. Keep `assetsInlineLimit: 0` and `public/_headers` strict (no inline scripts, no third-party hosts).
- In `.astro` files write placeholders as `{"{{NAME}}"}` (a bare `{{ }}` is a JS expression).
