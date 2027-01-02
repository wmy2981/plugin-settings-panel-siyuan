# Settings Panel Developer Reference

A developer reference SiYuan Note plugin built with [`@wmy2981/plugin-settings-panel-siyuan`](https://github.com/wmy2981/plugin-settings-panel-siyuan). All controls in this plugin are API and interaction references rather than real end-user features.

## What It Demonstrates

- **All 24 native-style controls**: `switch`, `text` (with optional `secret`, `copyable`, `clearable`, `monospace`, `trim`, `maxLength` & inline `validate`), `password`, `textarea` (both plain text and zero-dependency `highlight` code editors with horizontal-scroll CSS, soft-wrap JSON & inline validation), `number` (with optional `clearable` & `validate`), `slider` (both default `"smooth"` and `"native"` appearances), `stepper`, `select` (with async `optionsProvider` & `<optgroup>` grouping), `segmented`, `chips`, `wheel`, `tags` (free tag list with square centered `+` button, batch paste split, `addOnBlur` & dedupe), `hotkey` (SiYuan hotkey recorder), `combobox` (searchable single/multi-select with portaled dropdown menu, custom input & async loading), `kv-list` (modal-backed dynamic key-value pairs with native switch animation preservation & reorder), `entity` (SiYuan notebook, hierarchical/searchable document & workspace tag pickers), `icon` (SiYuan `<symbol id="icon...">` & grouped Unicode Emoji picker with inline presets and custom input), `file` (pure-browser local file reader/importer supporting `text`/`dataURL`/`base64`/`json`/`none`, drag-and-drop, image preview, copy & download), `date` (`date` & `time`), `color` (with presets and live preview), `carousel` (selectable & autoplay display modes), `button` (with optional `confirm` prompt), `note` (rich text + Callout + highlighted fenced code block + action button), and `custom` (`normalize`, `render`, `update`, `destroy`). All input controls share native `.b3-text-field` borders and opt-in inside-input clear buttons (`clearable`, default `false`).
- **Mobile Native Bottom Sheet & Fallback**: All windows (main settings panel, `kv-list` modal, confirm/input/custom dialogs) automatically call SiYuan's official mobile bottom sheet API on mobile and fall back to `Dialog` / `Setting` on older SiYuan hosts.
- **Panel self-configuration**: Uses `createPanelSettingsItems()` to demonstrate hot-switching layout (`tabs` / `flat`), search, collapse mode, window mode, mobile tab bar, unavailable items display, and text selection behavior.
- **Standalone Settings Window**: Declares `"settingsWindow": true` in `plugin.json` and registers `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`.
- **Cross-Language Search**: Indexes both `en.json` and `zh-CN.json` via `search.locales`.
- **Persistence & Actions**: Uses `SingleFileConfigStore` with `verifyWrite: true`, plus window-safe JSON export, import, batch collapse/expand, and reset confirmation.

## Installation

Extract `package.zip` into `<workspace>/data/plugins/plugin-settings-panel-example/`, restart or reload SiYuan, and enable **Settings Panel Developer Reference** in **Settings → Marketplace → Downloaded → Plugins**.
