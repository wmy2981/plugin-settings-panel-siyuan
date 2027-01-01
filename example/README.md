# Settings Panel Example Plugin

[简体中文](./README.zh-CN.md) | English

An example SiYuan Note plugin demonstrating how to build a real plugin using [`@wmy2981/plugin-settings-panel-siyuan`](https://www.npmjs.com/package/@wmy2981/plugin-settings-panel-siyuan) (linked from the local workspace for live verification) while reusing the root repository's toolchain dependencies (`vite`, `typescript`, `siyuan`, `@types/node`).

## What This Example Demonstrates

- **Workspace Package Integration**: Links `@wmy2981/plugin-settings-panel-siyuan` via `workspace:*` (after building the root package) and bundles it into a CommonJS `index.js` while keeping `siyuan` external.
- **All 16 Field Kinds, Display Rich Text & Both Item Models**:
  - Grouped items (`defineGroupItem`) with `inlineControl: "auto"` (switch on header), `inlineControl: "mode"` (select on header + `isEnabled`), `inlineControl: "density"` (inline `segmented` row slider on header), native numeric `slider`, `stepper` (long-press & keyboard increments), `chips` (Filter Chip multi-select reusing `.b3-chips` / `.b3-chip`, showcasing `min: 0` and unlimited `max`), full-width child `segmented`, and `inlineControl: "none"` (action rows).
  - Standalone top-level rows (`defineFieldItem`) demonstrating `wheel` (scroll-snap drum picker), `date` (`openDatePicker` API + legacy fallback), `color` (`openColorPicker` API + presets & legacy fallback), `carousel` (both selectable looping `loop: true` preset cards and display-mode non-looping `loop: false` showcase cards), dynamic `optionsProvider` (`panel.refresh()`), plugin-owned verbose logging toggle (`PanelLogger`), and a display rich-text `note` block with callouts, task lists, placeholders, and `openExternalLink`.
  - Custom controls (`kind: "custom"`): both an inline row accent swatch control (`layout: "row"`) and a full-row live badge preview card (`layout: "block"`).
- **Deep Style Customization & Lifecycle Hooks**:
  - Live hot-updating of `--psp-*` CSS variables (`style.vars`), root/dialog/category/item/field `className` hooks, and independent-window-safe `style.customCss`.
  - Lifecycle callbacks (`onOpen`, `onRender`, `onTabChange`, `onClose`) and wildcard store sync (`store.subscribe("*")`).
- **All 7 Built-in Panel Self-Settings**: Exposes search, collapse, layout, window mode, mobile new tab bar (enabled by default), unavailable item display, and disable text selection via `createPanelSettingsItems()` + `builtin.bind(panel, store)`.
- **Availability Constraints**: Demonstrates `frontends`, `minAppVersion`, `enabled: false`, and dynamic `unavailableReason()`.
- **Independent Settings Window & Native Mobile Sheets / Dialogs**: Registers `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`, handles `onDataChanged()`, and demonstrates `ctx.openMobileSheetDialog()` (JSON export/import & adaptive summary sheet), `ctx.openInputDialog({ mobileSheet: true })` (quick rename & dynamic scope creation), and `ctx.confirm({ mobileSheet: true })` (reset confirmation) with `preheatDialogLayer()` + `ctx.onUnload()`.
- **Zero Extra Build Dependencies**: Reuses the root workspace's `vite`, `typescript`, `siyuan`, and `@types/node`, and packs `package.zip` with Node 24's built-in `node:zlib`.

## Commands

Run from the repository root:

```bash
pnpm install
pnpm run build
pnpm --filter plugin-settings-panel-example run typecheck
pnpm --filter plugin-settings-panel-example run build
pnpm --filter plugin-settings-panel-example run verify:package
```

Or run inside `example/`:

```bash
cd example
pnpm run dev             # Watch build to example/ (index.js, index.css, i18n/)
pnpm run typecheck       # Strict TypeScript check
pnpm run build           # Production build to dist/ and package.zip
pnpm run verify:package  # Verify package.zip manifest and layout
```

## License

[MIT](./LICENSE)
