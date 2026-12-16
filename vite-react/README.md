# vite-react starter

Vite + React 19 + Tailwind v4 starter, ready for shadcn registries (Kokonut UI, bklit-ui charts), with Motion and the house style kit: dark by default (light via toggle), self-hosted fonts, glowing pixel-frame cards, credits card at the bottom.

```bash
npm install --ignore-scripts
npm run dev          # local dev server
npm run typecheck && npm run lint && npm test
npm run build        # dist/
npm run test:e2e     # Playwright (headless) + axe, desktop and 375px
```

First e2e run needs `npx playwright install chromium`.

## Deploy
Cloudflare Workers static assets (default; `wrangler.jsonc`, `npx wrangler deploy` after `npm run build`). Pages is legacy. Output `dist/`; keep every file under 25 MiB. No GitHub Actions deploy workflow. `public/_headers` ships a strict CSP (no external hosts, no inline scripts). Widen `connect-src` / `img-src` one host at a time when the app needs an API.

## Secrets and network
None. The app makes no network calls, uses no analytics, and stores only the theme choice in `localStorage`. Fonts are self-hosted.

## Credits card
`{{PROJECT}}` in the card text (`index.html`) is left as a placeholder; replace it with the project name. The character art is all rights reserved (see root `NOTICE.md`).

Provided as is, without warranty.

## Credits
Designed and built by Vin, Vin's Atelier (https://vwesley.dev). Logo by @portus_workstation / @wason25_pz (Instagram); the logo is all rights reserved (see NOTICE.md), not covered by the MIT licence.
