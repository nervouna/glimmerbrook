# Glimmerbrook (TheFarmGame) — Repository Guide

This repository builds **Glimmerbrook (微光溪谷)**, a browser-playable 45-degree orthographic 3D pixel-art farming RPG built to an App Store Game of the Year craft standard.

## Ownership & Decision Authority

- **Agent-owned repository**: The agent owns this repository end-to-end, including technical decisions, product and game design decisions, implementation quality, and ongoing upgrades and maintenance.
- **Role of the human**: The human acts solely as the stakeholder/requester. Make technical and product calls autonomously and keep the specs, codebase, and polish up to date without deferring design or engineering choices back to the human, pausing to ask only when a request is genuinely ambiguous at the goal level or involves an irreversible external action.

## Authoritative Specifications

Read both documents before making product, visual, or architectural decisions:

- `docs/PRD.md` — Vision, 3D pixel art bible, master 32-color albedo palette, 4 interconnected valley zones, 14-day 4-season calendar, 14 balanced crops, fishing, 4 townsfolk with studio-grade pixel portraits, livestock, Windmill milling, 12 craftables, 4-stage Restoration arc, Day 14 festivals, Web Audio soundscape, and acceptance criteria.
- `docs/ARCHITECTURE.md` — Tech stack (`TypeScript`, `Vite`, `Three.js`, `React 19`, `Zustand`, `Vitest`, `IndexedDB`), strict module boundaries (`src/sim/`, `src/render/`, `src/audio/`, `src/ui/`), 5-pass 320p WebGL2 pixel pipeline, deterministic QA harness, and 7-phase delivery roadmap.

## Non-Negotiable Engineering Rules

1. **Keep `src/sim/` 100% pure**: Zero Three.js, React, DOM, or Web Audio imports inside `src/sim/`. Enforce mechanically via ESLint `no-restricted-imports`. All state changes emit structured `SimEvent[]` records and use monotonic `totalMinutes` counters across days and seasons.
2. **Protect visual craft first**: Maintain unified 16x16 surface texels per tile, 320p + overscan texel snapping, `fwidth`-clamped pixel filtering (no 45° ground Moire), selective normal/ID outlines (no noisy outlines on grass or water), and crisp high-DPI React UI overlays.
3. **Zero external runtime dependencies**: All world textures, build-time palette-quantized PNG portraits (`public/assets/portraits/`), and Web Audio synthesis ship self-contained inside the static build.
4. **Verify invariants mechanically**: Maintain automated Vitest checks for simulation rules, i18n key parity (`zh-CN` and `en`), economy/item obtainability, and mid-day + sleep save round-trips.
5. **Mandatory visual & build gates**: Before completing any phase, pass `npm test`, ESLint, `npm run build`, and live browser visual + interactive inspection using the deterministic QA harness.

## Orchestrate Workflow & Standing Grants

- This repository is developed with the `orchestrate` skill (`nervouna/glimmerbrook` on GitHub).
- **Standing grants**: Autonomous creation of milestones, issues, PRs, comments, branch pushes, worker dispatches without per-spec approval, reviews, squash merges into `main`, and milestone tags/releases.
- **Branch & PR rules**: One issue per branch `<N>-<slug>` branched from `origin/main`, one PR with `Closes #<N>` following `.github/pull_request_template.md`, Conventional Commits in English, never rebase or force-push.
- **Merge method**: `squash` (updates `main` cleanly per delivered issue).

## Environment & Commands

- **Toolchain**: `Node v24.22.3`, `npm 11.19.1`, `Python 3.14.10`, `uv` (macOS arm64). Always prefix `gh` commands with `GH_PAGER=cat` or use `--json` to avoid interactive pagers.
- **Verification commands** (available from Phase 1 scaffold onward):
  - `npm test` — Vitest unit & invariant suite
  - `npm run lint` — ESLint including pure `src/sim/` import restrictions
  - `npm run build` — Strict `tsc --noEmit` + `vite build`
- **Code style**: Keep code readable, modular, and free of redundant comments. Express intent through clear naming and structure; only retain toolchain directives or external-constraint notes.
