# starters

Self-contained project starters. Each folder has its own `package.json`, lockfile, tests, CI entry and docs. Node 24, npm, MIT.

| Folder | What it is |
|---|---|
| `vite-ts/` | Vite + TypeScript app. House style kit (dark default, light toggle, self-hosted fonts), credits card, Vitest, Playwright + axe, strict CSP in `public/_headers`, `wrangler.jsonc` for Workers static assets. |
| `vite-react/` | Vite + React 19 + Tailwind v4, shadcn-ready (Kokonut UI, bklit-ui and Watermelon UI registries in `components.json`, shadcn variables mapped to house tokens), Motion, same tests and CSP as `vite-ts`. |
| `astro-static/` | Astro static site (content/marketing). Same house kit imported from `src/` (no `public/_house` copy), external `theme-init.js`, `assetsInlineLimit: 0`, strict CSP + HSTS in `public/_headers`, `wrangler.jsonc` for Workers static assets, Vitest, Playwright + axe, size budgets. |
| `mv3-extension/` | Chrome Manifest V3 side-panel extension. esbuild + TypeScript, house styling and credits card, Vitest, `npm run zip` for the Web Store. Only the `sidePanel` permission. |
| `worker-proxy/` | Cloudflare Worker that proxies one upstream API. Key hidden as the `API_KEY` secret, Cache API caching, per-IP rate limit, CORS allow-list. No UI. |

## Pick one
- Content or marketing site, no client state: `astro-static`.
- Interactive web app: `vite-ts` (React or shadcn UI kits: `vite-react`).
- Chrome extension: `mv3-extension`. API proxy or secret-hiding backend: `worker-proxy`.

Deploy default is Cloudflare Workers static assets (`wrangler.jsonc`); Pages is legacy. Tiers for checks: root `CLAUDE.md` section 4.

## Keep the kit in sync
Kit files (`tokens.css`, `components.css`, `pixel/`, `icons/`, `js/`, `credits/`, `fonts/`) are copies of `_house`. Never patch a copy: diff it (`git diff --no-index --stat <_house path> <copy path>`) and re-copy, following `_house/UPGRADING.md` (sections 4 and 5).

## Use one

GitHub "Use this template" → new **public** repo, then give Claude a project name and description: the First run steps in `CLAUDE.md` keep one starter at the root and delete the rest. Web apps deploy to Cloudflare Workers static assets (`wrangler.jsonc`, every file under 25 MiB); there is no Actions deploy workflow.

From a local clone instead: `new-project` copies a single folder (not the whole repo) into the new project, then renames it (`package.json` name, `repository`, the `{{PROJECT}}` placeholder in the credits card, `docs/`), runs `git init` with the one project identity, and installs with `npm ci --ignore-scripts` semantics.

By hand:

```bash
cp -r vite-ts ../my-app && cd ../my-app
npm install --ignore-scripts
npm run typecheck && npm run lint && npm test && npm run build
```

Every folder passes `typecheck`, `lint`, `test` and `build`. `vite-ts`, `vite-react` and `astro-static` also pass their e2e (Playwright, axe). CI (`.github/workflows/ci.yml`) is self-contained (repos made from this template are public and cannot call workflows in a private repo) and runs one matrix job per folder.

## Provided as is

No warranty. Nothing here runs install-time scripts. See each folder's README for the secrets and network calls it needs. Licence: MIT (`LICENSE`); the credits card art is not MIT (`NOTICE.md`); third-party material is in `THIRD_PARTY_NOTICES.md`.

## Credits
Designed and built by Vin, Vin's Atelier (https://vwesley.dev). Logo by @portus_workstation / @wason25_pz (Instagram); the logo is all rights reserved (see NOTICE.md), not covered by the MIT licence.
