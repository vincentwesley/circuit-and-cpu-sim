# Third-party notices

List every third-party asset (code, fonts, images, icons, datasets) with author, licence and source.

Bundled fonts (`fonts/`), all under the SIL Open Font License 1.1, full text in `fonts/OFL.txt`:
- Space Grotesk
- Inter
- Silkscreen
- JetBrains Mono

| Item | Author | Licence | Source |
|------|--------|---------|--------|
| motion (animation library) | Motion B.V. (Matt Perry) | MIT | https://motion.dev |

The circuits, levels, instruction set and assembler are original to this project. The level progression (NAND up to a CPU) follows the classic teaching idea from courses such as Nand2Tetris, but no code, text, chip names list or test data was copied from any of them.

## Vendored Claude skills (`.claude/`)
Copied from `vincentwesley/vin-claude` (MIT) so cloud sessions can use them. Reference material under `.claude/skills/design-review/references/` and `.claude/skills/ship-batch/references/` keeps its upstream licence text next to it; repos and pinned SHAs are in `.claude/SOURCES.md`.
- `design-review/references/redesign-existing-projects`: Copyright (c) 2026 Leonxlnx, MIT (Leonxlnx/taste-skill).
- `design-review/references/ui-ux-pro-max`: Copyright (c) 2024 Next Level Builder, MIT (nextlevelbuilder/ui-ux-pro-max-skill).
- `design-review/references/web-design-guidelines`: Copyright (c) 2025 Vercel Labs, MIT (vercel-labs/web-interface-guidelines).
- `ship-batch/references/`: Copyright (c) 2025 Addy Osmani, MIT (addyosmani/agent-skills).
- `visual-check` uses `@playwright/test` (Apache-2.0) and `@axe-core/playwright` (MPL-2.0) from the target project at run time; not bundled.
