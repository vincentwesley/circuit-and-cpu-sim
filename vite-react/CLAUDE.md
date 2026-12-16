# vite-react (starter)

Vite + React 19 + Tailwind v4 app, shadcn-ready (house style kit, Motion, credits card). Part of the `starters` monorepo.

## Rules
- Read `docs/next-session.md` first; update it when state changes.
- Node 24, npm only, commit `package-lock.json`, install with `npm ci --ignore-scripts`. No install-time scripts.
- Checks that must stay green: `npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e`
- House rules from the root CLAUDE.md apply (MIT, no secrets or personal data in tracked files, one git identity).
- Dark is the default; light only via the toggle (`data-theme`). Tailwind's `dark:` variant follows `data-theme`, never the OS.
- shadcn variables in `src/index.css` map to house tokens; keep that mapping, square corners (`--radius: 0`).
- Registry components: `npx shadcn@latest add @kokonutui/<name>`, `@bklit/<name>` or `@watermelon/<name>` (registries in `components.json`).
- Watermelon demos load images from assets.watermelon.sh, unsplash, pravatar and similar: self-host or drop them (CSP allows no third-party hosts). Swap any `framer-motion` import for `motion/react`. They are copied into `src/components/`; review the code, restyle to house tokens, credit them in `THIRD_PARTY_NOTICES.md`, and never let them add third-party runtime hosts.
- Animation via `motion/react`; respect `useReducedMotion()`.
- Keep public/_headers strict: no inline scripts, no third-party hosts.
