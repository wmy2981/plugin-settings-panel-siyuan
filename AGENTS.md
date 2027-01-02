# AGENTS.md

Repository guidance for AI coding agents working in `@wmy2981/plugin-settings-panel-siyuan`.

## Project Overview

Reusable SiYuan Note native-style settings panel engine and pluggable storage layer for SiYuan plugins.

- **Stack**: TypeScript 6 (strict, ESM), Vite 8 (dual ESM + CJS library build + bundled `.d.ts`/`.d.cts`), Vitest 5 (`vmThreads` + `jsdom`), `publint` + `attw`.
- **Toolchain**: Node.js `>= 24.0.0`, `pnpm@12.18.0`.
- **Peer dependency**: `siyuan >= 1.3.1` (always external; never bundled).

## Commands

```bash
pnpm install                       # Install dependencies
pnpm run typecheck                 # Strict TS check on src/ and Vite/Vitest configs
pnpm run typecheck:test            # Strict TS check on tests/
pnpm test                          # Run full Vitest suite once
pnpm run test:watch                # Run Vitest in watch mode
pnpm exec vitest run tests/store.test.ts  # Run a single test file
pnpm run build                     # Build dist/index.{js,cjs,d.ts,d.cts}
pnpm run check:changelog           # Validate bilingual CHANGELOG.md format & language jump links
pnpm run check:pkg                 # publint --strict && attw --pack .
pnpm pack --dry-run                # Preview published npm tarball contents
pnpm run prepublishOnly            # Full CI & release verification gate
```

> Note: pnpm 12 blocks dependency lifecycle build scripts by default. If a new dependency legitimately needs build scripts, allowlist it explicitly under `allowBuilds` in `pnpm-workspace.yaml`.

## Repository Layout & Layering

```text
src/
├── index.ts          # Single public entry point (keep sideEffects: false / tree-shakeable)
├── types.ts          # Public types & item normalization helpers
├── i18n/             # 23 on-demand locale files (locales/<code>.ts), codes.ts & TextResolver (index.ts, en fallback only)
├── core/             # DOM-free or lightweight host primitives (store, search, rich-text, pickers, availability, version, frontend, message, etc.)
└── panel/            # SettingsPanel orchestrator & UI submodules (settings-panel, render, actions, edits, tabs, swipe, collapse-dom, search-dom, layout, segmented, wheel, carousel, css, html, rows, classes, builtin-items)
tests/
├── mocks/siyuan.ts   # SiYuan host mock & createMemoryPlugin()
├── setup.ts          # Per-test DOM / window.siyuan / open-panel cleanup
└── *.test.ts         # Unit & DOM interaction test suites
docs/                 # Bilingual docs (*.md & *.zh-CN.md): development, architecture, integration-guide
```

### Layering Rules

1. `src/core/` **must never import** from `src/panel/`.
2. Submodules in `src/panel/` must stay decoupled and communicate with `SettingsPanel` only through narrow `Panel*Host` interfaces (no circular imports).
3. All public exports go through `src/index.ts`. Export changes require checking generated `.d.ts`/`.d.cts` via `pnpm run build && pnpm run check:pkg`.

## Critical Guardrails

1. **Zero global singletons**: Multiple plugins (potentially pinning different versions of this package) may run in the same SiYuan workspace. Keep all runtime state instance-scoped on `SettingsPanel` / store / helper instances. The only intentional cross-window bridge is `src/core/window-bridge.ts` (coordinated via `Symbol.for`).
2. **Browser-only runtime in `src/`**: Never import Node (`node:*`) or Electron APIs in `src/`. All storage I/O must go through `plugin.loadData` / `saveData` / `removeData` and SiYuan kernel `/api/file/*` endpoints.
3. **Keep `siyuan` external & never augment it**: `vite.config.ts` keeps `"siyuan"` external. Never add `declare module "siyuan"` inside this package (causes type conflicts in downstream plugins); use native `siyuan >= 1.3.1` exports directly.
4. **Independent settings window (`ownerDocument`) safety**: In Electron detached settings windows, the dialog lives in another `BrowserWindow`. Style injection (`ensurePanelCss`, `preheatDialogLayer`), DOM creation, capture `keydown` listeners, `requestAnimationFrame`, and toasts (`showMessageInDocument`) must target `dialog.element.ownerDocument`, never global `document`. Guard cross-realm `instanceof Element` checks.
5. **CSS, DOM & XSS safety**:
   - Pure TypeScript + native DOM only (no UI frameworks).
   - Never reuse SiYuan kernel structural classes (`.config__tab-container`, `.config__side`, `.config__tab-wrap`).
   - Maintain all panel CSS in `buildPanelCss()` (`src/panel/css.ts`), scoped under `${R}` (`.${c.root}[data-psp-scope="${scopeId}"]`), using `${narrowBreakpoint}px` (never hardcode `750px`), and disabling transitions/animations under `@media (prefers-reduced-motion: reduce)`.
   - Escape all user-supplied text with `escapeHtml` before HTML interpolation. Build search highlights exclusively with `createTextNode` and `<mark>.textContent`.
6. **23-locale parity**: Any new built-in i18n key in `src/i18n/locales/<code>.ts` must be added to **all 23 locales** with no missing keys.
7. **Bilingual docs sync**: Public API, config option, or behavior changes must update both English (`README.md`, `docs/*.md`) and Simplified Chinese (`README.zh-CN.md`, `docs/*.zh-CN.md`) documentation.

## Code Style & Testing Conventions

- **Formatting & TS**: 4-space indentation, double quotes, semicolons. Must satisfy strict `tsconfig.json` (`strict`, `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`).
- **Tests**: Vitest aliases `"siyuan"` to `tests/mocks/siyuan.ts` and runs `tests/setup.ts` before/after each test. Prefer `createMemoryPlugin()` for store/rollback tests to exercise real write-then-readback verification.
- **Common task checklists** (adding config options, new field kinds, i18n keys, or styles): follow `docs/development.md` §5.

## Git, CI & Release Rules

- **Branches**: Develop on `dev`; `main` is the release branch.
- **Commits**: Imperative lowercase English Conventional Commits (e.g. `feat(panel): ...`, `fix(store): ...`, `docs: ...`). Never commit `dist/`, `node_modules/`, or `coverage/`.
- **CI (`.github/workflows/ci.yml`)**: Runs `typecheck`, `typecheck:test`, `test`, `build`, and `check:pkg` on pushes/PRs to `main` and `dev`. Ensure all pass locally before finishing work.
- **Release (`.github/workflows/release.yml`)**: Automated npm OIDC Trusted Publishing triggered by pushing a `v<version>` tag matching `package.json`. Validates the matching bilingual section in `CHANGELOG.md` and automatically generates GitHub Release notes with in-notes language jump links (`scripts/release-notes.mjs`). **Never** bump versions, create/push tags, or publish without explicit user approval.
- **Live SiYuan verification**: If end-to-end testing against a live SiYuan kernel is ever required, always use an isolated temporary workspace directory and dedicated port—never touch a personal workspace.

## Further Reading

- [Development Workflow Guide](./docs/development.md)
- [Architecture & Internals](./docs/architecture.md)
- [Integration Guide](./docs/integration-guide.md)
