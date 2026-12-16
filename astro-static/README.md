# astro-static

Astro static site starter with the house style kit: dark by default (light via toggle), self-hosted fonts, glowing pixel-frame cards, credits card at the bottom. Fill the `{{ }}` placeholders.

```bash
npm install --ignore-scripts
npm run dev             # local dev server
npm run check           # typecheck (astro check) + lint + unit
npm run build           # dist/
npm run check:budgets   # after build
npm run e2e             # Playwright (headless chromium) + axe, both themes, 375px, reduced motion
```

First e2e run needs `npx playwright install chromium`.

## Layout
- `src/layouts/Base.astro`: head (external `/theme-init.js`, mandatory), skip link, theme toggle, credits.
- `src/styles/`: kit copies (`tokens.css`, `components.css`, `pixel/`, `icons/`, `fonts/` + `OFL.txt`) and your `site.css`. `src/scripts/`: kit JS modules. `src/components/credits/`: credits card (art is all rights reserved, see `PROVENANCE.md`). Never patch kit copies; re-copy from `_house` (see its `UPGRADING.md`).
- Logo: `src/components/brand/BrandLogo.astro` + `src/styles/logo.css` + `src/scripts/logo-resize.ts` (draggable, in the Base footer sign-off; radios there too). Saved form applied pre-paint in `public/theme-init.js`. `e2e/logo.spec.ts` tests it.
- `astro.config.mjs` sets `build.assetsInlineLimit: 0` so no script is inlined (CSP `script-src 'self'`).
- `public/_headers` strict CSP + HSTS; `public/_redirects` (read the loop warning); `wrangler.jsonc` Workers static assets (default deploy: `npx wrangler deploy`).
- `public/sw.js` optional offline fallback. To enable, add an external script that calls `navigator.serviceWorker.register("/sw.js")` (never inline) and fill `{{CACHE_NAME}}`.

## Secrets and network calls
None. No analytics, no third-party hosts; the only stored data is the theme choice in `localStorage`.

Licence: MIT (`LICENSE`); credits art is not MIT (`NOTICE.md`); third-party material in `THIRD_PARTY_NOTICES.md`. Provided as is, no warranty.

## Credits
Designed and built by Vin, Vin's Atelier (https://vwesley.dev). Logo by @portus_workstation / @wason25_pz (Instagram); the logo is all rights reserved (see NOTICE.md), not covered by the MIT licence.
