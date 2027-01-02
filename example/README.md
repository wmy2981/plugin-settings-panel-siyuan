# Settings Panel Developer Reference

A developer reference SiYuan Note plugin built with [`@wmy2981/plugin-settings-panel-siyuan`](https://github.com/wmy2981/plugin-settings-panel-siyuan). All controls in this plugin are API and interaction references rather than real end-user features.

## What It Demonstrates

- **All 16 native-style controls**: `switch`, `text`, `textarea` (both plain text and zero-dependency `highlight` code editors with horizontal-scroll CSS & soft-wrap JSON demos), `number`, `slider` (both default `"smooth"` and `"native"` appearances), `stepper`, `select` (with dynamic `optionsProvider`), `segmented`, `chips`, `wheel`, `date` (`date` & `time`), `color` (with presets and live preview), `carousel` (selectable & autoplay display modes), `button`, `note` (rich text + Callout + highlighted fenced code block + action button), and `custom` (`normalize`, `render`, `update`, `destroy`).
- **Panel self-configuration**: Uses `createPanelSettingsItems()` to demonstrate hot-switching layout (`tabs` / `flat`), search, collapse mode, window mode, mobile tab bar, unavailable items display, and text selection behavior.
- **Standalone Settings Window**: Declares `"settingsWindow": true` in `plugin.json` and registers `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`.
- **Cross-Language Search**: Indexes both `en.json` and `zh-CN.json` via `search.locales`.
- **Persistence & Actions**: Uses `SingleFileConfigStore` with `verifyWrite: true`, plus window-safe JSON export, import, batch collapse/expand, and reset confirmation.

## Installation

Extract `package.zip` into `<workspace>/data/plugins/plugin-settings-panel-example/`, restart or reload SiYuan, and enable **Settings Panel Developer Reference** in **Settings → Marketplace → Downloaded → Plugins**.
