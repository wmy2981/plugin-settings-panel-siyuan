# Development Workflow Guide

[简体中文](./development.zh-CN.md) | English

This guide is for maintainers and contributors of `@wmy2981/plugin-settings-panel-siyuan`. It covers the full engineering workflow from environment setup, daily coding, unit testing, and cross-repo local integration to packaging and publishing on npm.

## 1. Environment & Toolchain Requirements

| Tool | Version Requirement | Notes |
| --- | --- | --- |
| Node.js | `>= 24.0.0` | Matches `engines.node` in `package.json` |
| pnpm | `12.x` (specified by `packageManager`) | Unified package manager; commit `pnpm-lock.yaml` |
| TypeScript | `6.x` | Strict mode with `strict`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax` |
| Vite | `8.x` | Library mode building dual outputs (ESM `dist/index.js` + CJS `dist/index.cjs`) |
| Vitest | `5.x` + `jsdom` | Unit testing and DOM interaction verification |

### Initial Clone & Install

```bash
git clone https://github.com/wmy2981/plugin-settings-panel-siyuan.git
cd plugin-settings-panel-siyuan
pnpm install
```

> Note: pnpm 12 blocks dependency lifecycle build scripts by default. If you add a dependency that requires an install script, allowlist it explicitly by package name under `allowBuilds` in [pnpm-workspace.yaml](../pnpm-workspace.yaml) instead of enabling scripts globally.

### Common Commands

| Command | Purpose |
| --- | --- |
| `pnpm run typecheck` | Run strict TypeScript checking on source (`src/`) and build configs |
| `pnpm run typecheck:test` | Run strict TypeScript checking on tests (`tests/`) |
| `pnpm test` | Run the full Vitest test suite once |
| `pnpm run test:watch` | Run Vitest in watch mode for active development |
| `pnpm run build` | Run `vite build` (ESM + CJS + sourcemaps) and `vite build --mode dts` (bundled `.d.ts` + `.d.cts`) |
| `pnpm run check:changelog` | Validate bilingual `CHANGELOG.md` structure, anchors, and language jump links |
| `pnpm run release:notes` | Extract bilingual GitHub Release notes for a version (`--version <x.y.z>`) |
| `pnpm run check:pkg` | Validate package exports and multi-resolution TypeScript types via `publint --strict` and `attw` |
| `pnpm pack --dry-run` | Preview the exact file list included in the published npm tarball |

## 2. Git Branching Model & Commit Conventions

1. **Two-branch workflow**:
   - `dev`: Daily development branch for all feature work, bug fixes, and refactors.
   - `main`: Stable release branch receiving only changes that pass full static checks, tests, and build verification.
2. **Commit granularity & format**:
   - Keep each commit focused on a single, cohesive change.
   - Use imperative lowercase English Conventional Commits, for example:
     - `feat(panel): add custom unavailable reason hook`
     - `fix(store): rollback memory snapshot on read-back mismatch`
     - `docs: add full development workflow documentation`
     - `test(swipe): cover rtl rubber-band edge cases`
3. **Never commit build artifacts**: `dist/`, `node_modules/`, and `coverage/` are listed in `.gitignore` and must never be committed manually.

## 3. Repository Structure & Layering

```text
plugin-settings-panel-siyuan/
├── docs/                         # End-to-end development, architecture, and integration docs
├── example/                      # Example SiYuan plugin workspace linked via workspace:*
├── src/
│   ├── index.ts                  # Single public entry point (tree-shakeable)
│   ├── types.ts                  # Public types and item normalization helpers
│   ├── i18n/
│   │   ├── codes.ts              # 23 built-in locale code list and type
│   │   ├── locales/              # On-demand per-locale dictionaries (`<code>.ts`) + `index.ts` aggregator
│   │   └── index.ts              # Locale code resolution (incl. zh_CN/zh_CHT) and TextResolver (bundles `en` fallback only)
│   ├── core/                     # DOM-free or lightweight host-adapter primitives
│   │   ├── availability.ts       # Availability checks (enabled/frontends/version/custom)
│   │   ├── click.ts              # Instance-scoped PendingClickGuard (multi-category dedupe)
│   │   ├── clipboard.ts          # Detached-window-safe clipboard copy helper (Async API + execCommand fallback)
│   │   ├── collapse-store.ts     # Instance-scoped collapse state store & persistence
│   │   ├── color.ts              # Multi-format color parser, alpha conversion & HEX/HEXA/RGBA/HSLA formatter
│   │   ├── date-range.ts         # Date/time range bounds, cross-midnight validation & normalization
│   │   ├── dialog.ts             # Cross-window modal routing (Dialog / confirm / input / mobile sheet)
│   │   ├── duration.ts           # Duration unit conversion (ms/s/min/h/d), auto-unit picker & normalization
│   │   ├── entity.ts             # SiYuan notebook / document / tag / template / workspace-file / block / av HTTP API client
│   │   ├── error.ts              # Instance-scoped ErrorReporter
│   │   ├── file.ts               # Pure-browser local file reading, accept/size validation & Blob download helpers
│   │   ├── frontend.ts           # Frontend detection & mobile anti-autofocus guard
│   │   ├── highlight.ts          # On-demand SiYuan host window.hljs loader, highlighting & theme stylesheet fallback
│   │   ├── hotkey.ts             # SiYuan canonical hotkey normalization, KeyboardEvent conversion & display formatter
│   │   ├── icon.ts               # OwnerDocument <symbol id="icon..."> scanner & built-in grouped Emoji catalog
│   │   ├── layer.ts              # Dialog entry GPU layer preheating
│   │   ├── link.ts               # Safe external link opener (emits open-link first)
│   │   ├── list-controls.ts      # Pure normalization & query helpers for checkbox-group, sortable-list & object-list
│   │   ├── logger.ts             # Instance-scoped leveled logger
│   │   ├── message.ts            # Cross-window toast routing & bridge
│   │   ├── pickers.ts            # Native openDatePicker / openColorPicker bridge with alpha & legacy dialog fallback
│   │   ├── range.ts              # Dual-thumb range bounds, minGap/maxGap, pushable/allowCross, track shift & tick resolution
│   │   ├── rich-text.ts          # Safe display rich-text renderer, URL/image validators & escapeHtml
│   │   ├── schedule.ts           # Schedule <-> 5-field Cron conversion, validation & next-runs computation
│   │   ├── search.ts             # Pure global search engine (parsing, multi-locale match, safe highlight segments)
│   │   ├── spacing.ts            # 4-side spacing normalization, all/axis linking & preset helpers
│   │   ├── storage-io.ts         # Low-level petal storage I/O & bounded concurrency mapLimit
│   │   ├── store.ts              # normalizeConfig + SingleFileConfigStore + MultiFileConfigStore
│   │   ├── version.ts            # SemVer parsing, comparison, and range checks
│   │   └── window-bridge.ts      # Cross-window toast & dialog bridge registration (Symbol.for)
│   └── panel/                    # Settings panel UI orchestrator & interactive submodules
│       ├── classes.ts            # Parameterized class-name factory & scope attribute constants
│       ├── css.ts                # Plugin-scoped CSS generator & ownerDocument injection
│       ├── html.ts               # SiYuan native-style HTML builders (escaping & 37 field kinds)
│       ├── issue6-css.ts         # Scoped CSS rules for Issue #6 controls (composed inside buildPanelCss)
│       ├── issue6-html.ts        # HTML builders for object-list, sortable-list, checkbox-group, duration, date-range, schedule, spacing, alert & variables
│       ├── issue6-controls.ts    # Interactive controller for Issue #6 controls (in-place switch diffing, DnD, modal CRUD, pickers & variable insertion)
│       ├── rows.ts               # Row markers, cached grouping, last-row & └ tree guide updates
│       ├── layout.ts             # Desktop width sizing/viewport polling, detached window, mobile layouts & search overlay height sync
│       ├── edits.ts              # Save-on-edit, debounced batching, in-flight input protection & rollback
│       ├── tabs.ts               # Tab switching, scroll-into-view, edge fade arrows & tab persistence
│       ├── swipe.ts              # Mobile horizontal swipe dual-pane stage & rubber-band edge damping
│       ├── collapse-dom.ts       # Collapse height/opacity transitions, RTL arrow keys & state sync
│       ├── search-dom.ts         # Search DOM visibility, safe <mark> highlights, shortcuts & scroll restore
│       ├── segmented.ts          # Segmented slider DOM controller, smooth thumb positioning & ResizeObserver
│       ├── wheel.ts              # Scroll-snap wheel drum picker controller, mouse wheel & keyboard navigation
│       ├── carousel.ts           # Carousel card controller, mobile touch swipe, indicators & display-mode reduced-motion-safe autoplay
│       ├── code-editor.ts        # Textarea syntax-highlight overlay controller (rAF, IME, ResizeObserver, detached window & rich-text backfill)
│       ├── hotkey.ts             # Hotkey recorder DOM controller (ownerDocument capture, search conflict guard & reset)
│       ├── combobox.ts           # Searchable combobox dropdown controller (filtering, single/multi-select, custom input & viewport positioning)
│       ├── p1-pickers.ts         # P1 SiYuan ecosystem controls controller (entity modal/hydration, icon/emoji grid modal, local file reader/dropzone)
│       ├── actions.ts            # Control event delegation, kv-list modal CRUD & PanelActionContext assembly
│       ├── render.ts             # Tabs / flat / single-page layout and grouped / top-level row rendering
│       ├── settings-panel.ts     # Main SettingsPanel orchestrator & live hot-update APIs
│       └── builtin-items.ts      # Optional factory exposing panel-self settings to end users
└── tests/
    ├── mocks/siyuan.ts           # SiYuan host test double & in-memory storage plugin factory
    ├── setup.ts                  # Per-test reset (DOM, window.siyuan, open-panel cleanup)
    ├── store.test.ts             # Normalization, dual built-in stores, and collapse store tests
    ├── core-utils.test.ts        # Version, frontend, availability, search engine, 23 locales & utilities tests
    ├── rich-text.test.ts         # Safe display rich-text rendering & XSS protection tests
    ├── p0-controls.test.ts       # P0 controls (async options, optgroup, password, tags, hotkey, combobox, kv-list, inline validation) tests
    ├── p1-controls.test.ts       # P1 SiYuan ecosystem controls (entity notebook/document/tag, icon/emoji, local file) tests
    ├── p2-controls.test.ts       # P2 controls (radio, range, color alpha, heading, divider, status) tests
    ├── issue6-controls.test.ts   # Issue #6 controls (object-list, sortable-list, checkbox-group, entity extensions, variables, duration, date-range, schedule, alert, spacing) tests
    └── settings-panel.test.ts    # Full panel interaction, isolation, detached window & preset items tests
```

### Layering Rules

1. `src/core/` **must never import** from `src/panel/`.
2. Submodules under `src/panel/` (`layout.ts`, `edits.ts`, `tabs.ts`, `swipe.ts`, `collapse-dom.ts`, `search-dom.ts`, `segmented.ts`, `wheel.ts`, `carousel.ts`, `actions.ts`, `render.ts`) should remain loosely coupled and interact with `SettingsPanel` only through narrow `Host` interfaces.
3. All public exports are consolidated in `src/index.ts`. Whenever exports change, verify the generated `.d.ts` output and update `README*` and `docs/integration-guide*.md`.

## 4. Coding & Runtime Guardrails

1. **Zero global singletons**: Multiple plugins (potentially pinning different versions of this package) may coexist in the same SiYuan workspace. All runtime state (layout mode, search state, collapse state, unavailable visibility, click guards, logger, error reporter) must live on instances. Never introduce mutable module-level singletons (the only intentional cross-window bridge is `window-bridge.ts`, coordinated via `Symbol.for`).
2. **No Node / Electron APIs**: Never import `node:fs`, `require("electron")`, or other non-browser runtime APIs. All persistence must go through `plugin.loadData` / `saveData` / `removeData` and kernel `/api/file/*` endpoints.
3. **Keep `siyuan` external and avoid global module augmentation**:
   - `vite.config.ts` declares `rolldownOptions.external: ["siyuan"]`; `siyuan` must never be bundled into `dist/`.
   - Never use `declare module "siyuan"` inside this package, as it can conflict with host types in downstream plugins; directly use native types and APIs exported by `siyuan >= 1.3.1` (such as `Setting({openInWindow})`, `window.siyuan.config.system.settingsWindow`, `openMobileSheetDialog`, and `confirm`).
4. **Independent settings window (`ownerDocument`) awareness**:
   - In Electron's detached settings window mode, the dialog lives inside a separate `BrowserWindow` document.
   - Style injection (`ensurePanelCss`, `preheatDialogLayer`), node creation (`createElement` / `createTextNode`), event listeners (`keydown` capture), and animation frames (`defaultView.requestAnimationFrame`) must all target `dialog.element.ownerDocument`, never assuming the main window `document`.
   - Avoid brittle cross-realm `target instanceof Element` checks without safe fallbacks.
5. **Style & DOM safety**:
   - Pure TypeScript + native DOM only; no React, Vue, or third-party UI libraries.
   - Never reuse structural classes queried by the SiYuan kernel (such as `.config__tab-container`, `.config__side`, `.config__tab-wrap`), which can trigger unintended teardown.
   - Escape all user-supplied text and copy via `escapeHtml` before interpolating into HTML; build search highlights exclusively via `createTextNode` and `mark.textContent`, never HTML string concatenation.
   - Verify and rewrite `<style>` `textContent` when needed on every panel open so plugin reload takes effect without refreshing the page.
6. **Code style**: 4-space indentation, double quotes, semicolons, strictly passing `tsconfig.json` (`verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`).

## 5. Standard Workflows for Common Tasks

### 5.1 Adding a Developer Configuration Option

1. **Define types**: Add the option field with JSDoc to the matching `Panel*Options` interface and `SettingsPanelConfig` in `src/types.ts`.
2. **Resolve defaults**: Provide an explicit default value in `ResolvedConfig` and `resolveConfig()` inside `src/panel/settings-panel.ts`.
3. **Wire live hot-updates**: Handle in-place application or safe re-render inside `SettingsPanel.updateConfig()` and any dedicated setter (e.g., `setXxx()`).
4. **Expose to submodules**: Add read-only getters on the relevant `src/panel/*.ts` Host interfaces and consume them.
5. **Add tests & docs**: Cover both initial configuration and runtime hot-updates in `tests/settings-panel.test.ts`, and update both `docs/integration-guide.md` and `docs/integration-guide.zh-CN.md`.

### 5.2 Adding a New Field Kind

1. Add a new union branch to `SettingField` in `src/types.ts`.
2. If the field stores a value, add type validation and default fallback in `normalizeConfig()` (`src/core/store.ts`); otherwise explicitly skip it.
3. Add an HTML row builder in `src/panel/html.ts` (accepting `isChild: boolean` so it works for both grouped child rows and standalone top-level rows), and add desktop + `<= narrowBreakpoint` styles in `src/panel/css.ts` if needed.
4. Dispatch rendering in `fieldHtml()` (`src/panel/render.ts`), and hook up event delegation, commits, and `applyConfig()` sync in `src/panel/actions.ts` and `src/panel/edits.ts`.
5. Update `searchRecordOf()` in `src/panel/search-dom.ts` to index any visible text contributed by the new field.
6. Add normalization, rendering, editing, rollback, and search tests in `tests/store.test.ts` and `tests/settings-panel.test.ts`.

### 5.3 Adding or Updating Built-in Copy

1. All built-in keys live across the 23 locale files in `src/i18n/locales/<code>.ts`. Every new key must be added to all 23 locales (ensuring `en`, `zh-CN`, and `zh-TW` are accurate and all remaining locales stay complete with no missing keys).
2. Verify locale count and resolution behavior in `tests/core-utils.test.ts`.

### 5.4 Updating Styles

1. All panel CSS is maintained centrally in `buildPanelCss()` inside `src/panel/css.ts`.
2. Every panel rule must be anchored under `${R}` (`.${c.root}[data-psp-scope="${scopeId}"]`) to preserve multi-plugin isolation; always use the `${narrowBreakpoint}px` parameter instead of hardcoding `750px`.
3. Follow the unified SiYuan-aligned control tokens: `28px` single-row height and `var(--psp-control-width, 200px)` default width; `var(--b3-border-radius, 6px)` for primary containers and `var(--b3-border-radius-s, 4px)` for compact buttons/highlights; `14px` / `20px` line-height for primary control text (`12px` for secondary/unit copy and monospace color hex values); `var(--b3-border-color)` borders with SiYuan focus ring on primary input/picker containers and `2px solid var(--b3-theme-primary)` focus outlines on compact buttons/chips; `opacity: .6` and `cursor: default` for disabled states; `var(--psp-transition-fast)` for micro-interactions and `var(--psp-transition-motion)` for motion transitions.
4. Disable any newly introduced motion or transition under `@media (prefers-reduced-motion: reduce)`.

## 6. Testing Guidelines

### 6.1 Test Environment

- Tests run on Vitest `vmThreads` + `jsdom`, with `vitest.config.mts` aliasing `"siyuan"` to `tests/mocks/siyuan.ts`.
- `tests/setup.ts` resets `document`, `window.siyuan`, and `mockState` before each test, and calls `closeOpenSettings()` after each test to reclaim open dialogs and timers.
- For persistence tests, prefer `createMemoryPlugin()`, which faithfully emulates `loadData` / `saveData` / `removeData` and `/api/file/readDir`, exercising real write-then-readback verification and rollback paths.

### 6.2 Recommended Coverage Matrix

Every change should verify all affected areas:

1. **Pure logic**: SemVer comparison, frontend detection, deterministic multi-reason availability ordering, search matching, and safe highlight segmentation.
2. **Storage reliability**: Single-file and multi-file I/O, readback mismatch rollback, serialized/exclusive locking, and atomic snapshot rollback on failed imports.
3. **Panel interactions**: All 24 field kinds rendering & committing, async `optionsProvider` loading/fallback/retry, inline validation, standalone top-level rows vs. grouped rows, debouncing & flush-on-close, and readonly guard + notice.
4. **Configurability & hot-updates**: Layout switching, search toggle/shortcuts & desktop search backdrop blur, collapse modes & batch collapse, unavailable item display & lazy raw-disk reads, and tab persistence.
5. **Boundaries & isolation**: Electron detached settings window async polling, `ownerDocument` CSS/toast routing, and multi-plugin CSS scope isolation in the same document.

## 7. Local Integration & Delivery Acceptance

### 7.1 Local Quality Gate (All Required)

```bash
pnpm run typecheck
pnpm run typecheck:test
pnpm test
pnpm run build
pnpm run check:pkg
pnpm pack --dry-run
```

Verification checklist:

1. `dist/index.js` (ESM), `dist/index.cjs` (CJS), `dist/index.d.ts`, and `dist/index.d.cts` are all generated, and `pnpm run check:pkg` (`publint --strict` + `attw`) passes with zero warnings or errors.
2. Both `dist/index.js` and `dist/index.cjs` retain external imports/requires to `"siyuan"` rather than bundling it.
3. `pnpm pack --dry-run` contains only `dist/`, `docs/integration-guide.md`, `docs/integration-guide.zh-CN.md` (plus `docs/README.md` and `docs/README.zh-CN.md`, which npm includes automatically), `LICENSE`, `package.json`, `README.md`, and `README.zh-CN.md`, with no test files, stray sources, or temporary artifacts.

### 7.2 Local Cross-Repo Verification in a SiYuan Plugin

1. Run `pnpm run build && pnpm pack` in this repo to generate `wmy2981-plugin-settings-panel-siyuan-<version>.tgz` (or use `pnpm link`).
2. Install the tarball in the target SiYuan plugin repository:
   ```bash
   pnpm add file:../plugin-settings-panel-siyuan/wmy2981-plugin-settings-panel-siyuan-<version>.tgz
   ```
3. Run `pnpm run typecheck && pnpm run build` in the target plugin to verify its CJS bundle compiles cleanly while keeping `siyuan` external.
4. If end-to-end runtime verification against a live SiYuan kernel is needed, always launch an **isolated kernel instance with a fresh temporary workspace directory and dedicated port**—never touch a personal/daily workspace.

## 8. Release Workflow (npm & GitHub Actions OIDC)

> Never bump versions, push tags, or publish packages without explicit authorization.

Automated publishing is handled by [`.github/workflows/release.yml`](../.github/workflows/release.yml) using **npm Trusted Publishing (OIDC)** with automatic Sigstore provenance attestations (no long-lived `NPM_TOKEN` secret required).

1. Complete all changes on `dev`, pass every check in Section 7.1, and verify a clean `git status`.
2. Update `CHANGELOG.md` (move changes from `[Unreleased]` into a new bilingual `## [<version>] - YYYY-MM-DD` section with both `### English` and `### 简体中文` subsections, version-scoped `<a id="v..."></a>` anchors, language jump links, and bottom comparison links), and update `README.md`, `README.zh-CN.md`, and relevant documents under `docs/`.
3. Bump `version` in `package.json` following SemVer (major for breaking changes, minor for backward-compatible features, patch for bug fixes).
4. Merge `dev` into `main` and push `main`.
5. Tag the release commit on `main` as `v<version>` and push the tag:
   ```bash
   git tag v<version>
   git push origin v<version>
   ```
6. GitHub Actions automatically verifies that the tag matches `package.json`, validates the matching bilingual entry in `CHANGELOG.md` via `scripts/release-notes.mjs`, runs typecheck, unit tests, build, `publint --strict`, and `attw`, publishes to npm via OIDC (`--provenance --access public`, mapping prerelease versions to matching dist-tags), and creates the GitHub Release with bilingual release notes and in-notes language jump links.
