# vite-ts

Vite + TypeScript starter with the house style kit: dark by default (light via toggle), self-hosted fonts, glowing pixel-frame cards, credits card at the bottom.

```bash
npm install --ignore-scripts
npm run dev          # local dev server
npm run check          # typecheck + lint + unit
npm run check:budgets  # after build
npm run build        # dist/
npm run test:e2e     # Playwright (headless): app spec + house spec (axe both themes, same-origin only, no overflow at 375px, reduced motion)
```

First e2e run needs `npx playwright install chromium`.

## Logo
The draggable Vin's Atelier logo lives in the footer sign-off (`index.html`): `src/brand/logo.css`, `src/brand/logo-resize.ts` (imported by `main.ts`), saved form applied pre-paint in `public/theme-init.js`. `e2e/logo.spec.ts` tests it.

## Deploy
Cloudflare Workers static assets (default; `wrangler.jsonc`, `npx wrangler deploy` after `npm run build`). Pages is legacy. Output `dist/`. `public/_headers` ships a strict CSP (no external hosts, no inline scripts). Widen `connect-src` / `img-src` one host at a time when the app needs an API.

## Secrets and network
None. The app makes no network calls, uses no analytics, and stores only the theme choice in `localStorage`. Fonts are self-hosted.

## Credits card
`{{PROJECT}}` in the card text (`index.html`) is left as a placeholder; replace it with the project name. The character art is all rights reserved (see root `NOTICE.md`).

Provided as is, without warranty.

## Credits
Designed and built by Vin, Vin's Atelier (https://vwesley.dev). Logo by @portus_workstation / @wason25_pz (Instagram); the logo is all rights reserved (see NOTICE.md), not covered by the MIT licence.
