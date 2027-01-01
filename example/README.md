# Settings Panel Example Plugin

[简体中文](./README.zh-CN.md) | English

An example SiYuan Note plugin demonstrating how to build a real plugin using [`@wmy2981/plugin-settings-panel-siyuan`](https://www.npmjs.com/package/@wmy2981/plugin-settings-panel-siyuan) (linked from the local workspace for live verification) while reusing the root repository's toolchain dependencies (`vite`, `typescript`, `siyuan`, `@types/node`).

## What This Example Demonstrates

- **Workspace Package Integration**: Links `@wmy2981/plugin-settings-panel-siyuan` via `workspace:*` (after building the root package) and bundles it into a CommonJS `index.js` while keeping `siyuan` external.
- **All 7 Field Kinds & Both Item Models**:
  - Grouped items (`defineGroupItem`) with `inlineControl: "auto"` (switch on header), `inlineControl: "mode"` (select on header + `isEnabled`), and `inlineControl: "none"` (action rows).
  - Standalone top-level rows (`defineFieldItem`) with dynamic `optionsProvider`, debug switch, and rich `note` block with placeholders, short link labels, and `openExternalLink`.
- **Panel Self-Settings**: Exposes search, collapse, layout, window mode, mobile tab bar, and unavailable item display via `createPanelSettingsItems()` + `builtin.bind(panel, store)`.
- **Availability Constraints**: Demonstrates `frontends`, `minAppVersion`, `enabled: false`, and dynamic `unavailableReason()`.
- **Independent Settings Window & Native Dialogs**: Registers `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`, handles `onDataChanged()`, uses `ctx.openDialog()` + `preheatDialogLayer()` + `ctx.onUnload()` for JSON export/import, and uses `ctx.confirm()` for reset so every modal opens inside the independent settings window.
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
