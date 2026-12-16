# mv3-extension

Chrome Manifest V3 side-panel starter: esbuild + TypeScript, house styling (dark default, light toggle), credits card, Vitest.

```bash
npm install --ignore-scripts
npm run typecheck && npm run lint && npm test
npm run build   # dist/ (load unpacked at chrome://extensions)
npm run zip     # extension.zip for the Web Store
```

## Chrome Web Store permission justification
`sidePanel`: required to show the extension UI in Chrome's side panel when the toolbar icon is clicked. No host permissions, no content scripts, no remote code, no data collected.

Add icons (`icons` in `static/manifest.json`, 16/48/128 px) before publishing; none are included.

## Logo
The draggable Vin's Atelier logo is in the credits sign-off of `static/sidepanel.html`: `src/brand/` (CSS, drag logic, `notch.ts` unit-tested in `tests/notch.test.ts`); the saved form is applied pre-paint by the external `static/logo-init.js`. No Playwright here, so the drag behaviour itself is not e2e tested.

## Secrets and network
None. The extension makes no network calls and stores only the theme choice in the panel's `localStorage`.

## Credits card
`{{PROJECT}}` in `static/sidepanel.html` is left as a placeholder; replace it with the project name. The character art is all rights reserved (see root `NOTICE.md`).

Provided as is, without warranty.

## Credits
Designed and built by Vin, Vin's Atelier (https://vwesley.dev). Logo by @portus_workstation / @wason25_pz (Instagram); the logo is all rights reserved (see NOTICE.md), not covered by the MIT licence.
