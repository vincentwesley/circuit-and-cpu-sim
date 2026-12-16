# CLAUDE.md (Vincent Wesley, cloud sessions)

## First run (only while `vite-ts/`, `vite-react/`, `astro-static/`, `mv3-extension/` and `worker-proxy/` still exist at the repo root)
This repo is a template of five starters. When I give you a project name and description, do this before anything else, without asking:
1. Pick the starter that fits (vite-ts = plain web app, vite-react = React web app or anything wanting Kokonut UI / bklit-ui / Watermelon UI / shadcn components, astro-static = content/static site, mv3-extension = Chrome extension, worker-proxy = API proxy Worker). Default to vite-ts.
2. Move that starter's contents to the repo root, delete the other starter folders and the monorepo README, and keep `.claude/`, `.github/workflows/ci.yml` and `.github/workflows/automerge.yml` (automerge merges `claude/*` PRs once CI passes; never delete either or rename the CI workflow, which must stay named `CI`).
3. Merge the starter's CLAUDE.md into this file, then delete this whole "First run" section.
4. Replace `{{PROJECT}}` and the `package.json` name/repository with the project name. In `.github/workflows/ci.yml` change the matrix to `dir: ['.']` (keep it self-contained: a public repo cannot call workflows in the private `vincentwesley/house`). In `.github/dependabot.yml` keep one `npm` entry with `directory: /` plus the `github-actions` entry. Add `.claude` to the ESLint ignores.
5. Build the MVP from my description. If I gave no must-haves, keep it to the smallest useful version.
6. Run typecheck + lint + test + build, update `docs/next-session.md`, commit, open a PR, and report in 2 lines.

## Who
Vincent Wesley (GitHub: vincentwesley).

## How to work
- Orchestrate: split the work and run subagents in parallel (`scout` for search/reading, `builder` for implementation, both in `.claude/agents/`). Review their output yourself before calling anything done.
- Caveman mode (save tokens): do the task, report outcome in 1-3 short lines, fragments OK. No preamble, recap, reasoning or option tours unless I ask. Ask only when blocked; flag only failures and decisions I must make.
- Invoke skills yourself: simplify + code-review after non-trivial changes, security-review before committing auth/secrets/network/CSP changes.
- Verification scales to the change (tiers: root `CLAUDE.md` section 4). Milestone checks only when I call one.
- Only touch what I ask for. List other findings, don't act on them.
- Prefer free, licensed assets over from-scratch builds for complex visuals. Never AI-generated art, never stock figures.
- Titles only, no descriptive captions on personal content. Never replace PLACEHOLDER content with invented facts; flag it.
- Never blanket-revert (`git checkout --` / `reset --hard`) without checking for my uncommitted work.
- Keep `docs/next-session.md` (Before anything / How to work here / Current state / Known gaps). Read it first, update it before the session ends, keep it lean.

## Keep GitHub Actions lean
Public repos get free minutes, but keep CI quiet anyway:
- Verify locally (typecheck, lint, unit tests, build) before pushing. Never use CI as your test runner.
- Don't push small things. Batch the work and push once per session or at a real milestone: one branch, one PR, not a push per fix or per docs edit.
- Don't push work in progress, don't re-run or watch CI, and don't add workflows or cron schedules unless I ask. The `automerge.yml` workflow already in the template is the only exception.
- If a docs-only commit must go out on its own, put `[skip ci]` in the message.

## Git
- Commits only as `vincentwesley <221810966+vincentwesley@users.noreply.github.com>`. Never a real email or any other account.
- Work on a `claude/...` branch and open a PR. Repos made from this template are public by default; never change a repo's visibility. Because they are public, never commit secrets or personal data (see Safety).

## House style (every UI)
- This is a reference, not a rule: use what serves the project and adapt or drop fonts, colours and layout when another choice serves it better (see "Safety and quality" below).
- Dark by default, even with no JS and the OS set to light (bg `#11150e`, accent `#4fe0a0`). Mint light theme only via toggle (`data-theme="light"`). Secondary accents: peach `#e9a07f`, lavender `#a996e0`.
- Fonts, self-hosted (no runtime Google Fonts): Space Grotesk (headings), Inter (body), Silkscreen (pixel labels), JetBrains Mono (code/stats). Ship their `OFL.txt`.
- Glowing pixel-frame cards, square corners, offset-shadow buttons, firefly accents, springy motion, all respecting `prefers-reduced-motion`. Reuse `hs-` classes from `tokens.css`.
- Every UI ends with the starter's credits card; replace `{{PROJECT}}` with the project name.
- Animation: use Motion (`motion` package, motion.dev, already in vite-ts) for springs and transitions; anime.js only if Motion can't do it. Gate every animation on `prefers-reduced-motion`.
- React UI kits (Kokonut UI, bklit-ui charts, Watermelon UI; shadcn registries, MIT) only in the `vite-react` starter, which has Tailwind and the shadcn setup. Restyle anything used to the house tokens; never in plain vite-ts.

## Stack
npm, Node 24 (`.nvmrc`), install with `npm ci --ignore-scripts`. Vitest, Playwright, @axe-core/playwright. Cloudflare Workers static assets (`wrangler.jsonc`; Pages is legacy) with a strict CSP in `public/_headers`; keep it. Never a GitHub Actions deploy workflow. Every deployed file stays under 25 MiB. GitHub Actions only for CI and automerge. Free tiers only, no third-party runtime hosts.

## Verification tiers
Defined only in the root `CLAUDE.md` section 4 (per change / end of batch / milestone). Not restated here.

## Done means
Typecheck, lint, unit and e2e pass; axe clean; works at 375px and desktop in dark and light; credits card present.

## Safety (every repo)
- MIT LICENSE `Copyright (c) 2026 Vincent Wesley`; `package.json` has license/author/repository; SECURITY.md present.
- No secrets, tokens or personal data in tracked files; `.env.example` has names only. Gitignore `.env*`, `.dev.vars`, `*.db`, `data/`, `test-results/`.
- No `preinstall`/`install`/`postinstall`/`prepare` scripts, no `curl | sh`. Actions pinned to commit SHAs with least-privilege `permissions:`, no `pull_request_target`.
- Credit third-party assets in `THIRD_PARTY_NOTICES.md`. Fan projects carry a non-affiliation disclaimer.
- README says "provided as is, no warranty" and lists the secrets and network calls the project needs.

## Progress notes (every session)

Before a session ends, update `docs/next-session.md`. Both of Vin's Claude accounts start from it, and his project tracker is synced from it each day. Keep a `## Status` section at the top of that file with these five lines, current and short:

- Status: one of Next, Planning, Building, In review, Shipped, Paused
- Updated: the date (YYYY-MM-DD)
- This session: what changed
- Next step: the single next thing to do
- Waiting on Vin: anything only Vin can do, or "nothing"

Commit it with the session's work. Skip this only when the session changed nothing.

## Done when

Each starter (vite-ts, mv3-extension, worker-proxy) creates a working repo with passing CI from the template; change starters only when a new project hits a real gap.

Once this is met, the project is finished: don't add features or polish, only fix real bugs.

## Safety and quality (every session)

Vin's first priority is that this project never gets him into security or legal trouble. Quality comes next. Take the time and add the free tools you need; ask before anything that costs money.

- **Secrets:** never commit keys, tokens, passwords or personal data. Use environment variables or Worker secrets, keep `.env*` and `.dev.vars` in `.gitignore`, and give `.env.example` names only. If a secret was ever committed, treat it as leaked: flag it for rotation, don't just delete the line.
- **Licences:** before adding any dependency, font, image, icon, sound, model, dataset or API, check its licence allows this use (including commercial use and redistribution in a public repo). Record what you add and its licence in `THIRD_PARTY_NOTICES.md`. Never copy code from somewhere without a compatible licence.
- **API and data terms:** read and follow each service's terms of use: rate limits, caching limits, required attribution, and whether public or commercial use is allowed. No scraping a site whose terms or robots.txt forbid it. Keep API keys server-side, and put rate limits and an origin allow-list on any proxy or Worker so it can't be abused or run up costs.
- **Personal data:** collect none unless the feature needs it, keep it on the user's device where possible, and add a short privacy note (what is collected, where it goes, how to delete it) to any app or extension that handles user data. Keep Singapore's PDPA in mind; browser extensions also need a privacy policy for store listings.
- **Trademarks and copyright:** don't use other companies' logos, names, characters, art or music unless clearly allowed. Fan projects carry a "not affiliated with or endorsed by" disclaimer and use no official assets.
- **Dependencies and CI:** prefer small, well-maintained, widely used packages; keep them patched (`npm audit`, `cargo audit`, Dependabot). Pin GitHub Actions to commit SHAs with least-privilege `permissions:` and never use `pull_request_target`. Extensions request the narrowest permissions that work.
- **Git identity:** commit and push only as `vincentwesley <221810966+vincentwesley@users.noreply.github.com>`, never as Claude or any other name. In a fresh environment, pass it on each commit (`git -c user.name=vincentwesley -c user.email=221810966+vincentwesley@users.noreply.github.com commit ...`) or set it in the repo before the first commit, and check `git log -1 --format="%an <%ae>"` before pushing. CI rejects any other identity.
- **When unsure:** don't guess on anything risky. Add it to `docs/next-session.md` under "Waiting on Vin" with what could go wrong and what you recommend, and carry on with the safe parts.
- **Design:** the shared palette, fonts and starter styles (`vincentwesley/house`) are a reference, not a rule. Adapt or drop fonts, colours and layout when another choice serves this project better; keep accessibility (contrast, reduced motion, keyboard use) either way.
