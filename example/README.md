# Settings Panel Developer Reference

A developer reference SiYuan Note plugin built with [`@wmy2981/plugin-settings-panel-siyuan`](https://github.com/wmy2981/plugin-settings-panel-siyuan). All controls in this plugin are API and interaction references rather than real end-user features.

## What It Demonstrates

- **All 37 native-style controls** (all input controls share native `.b3-text-field` borders and opt-in inside-input clear buttons via `clearable`, default `false`):
  - **Switches & Text Inputs**: `switch`, `text` (optional `secret`, `copyable`, `clearable`, `monospace`, `trim`, `maxLength`, inline `validate` & clickable template `variables`), `password`, `textarea` (plain text & zero-dependency `highlight` code editor with template `variables`)
  - **Numeric, Duration & Spacing**: `number`, `slider`, `range`, `stepper`, `duration` (unit-converting duration input with presets & normalized storage), `spacing` (4-side box/inline spacing input with all/axis link & unit switching)
  - **Selection, Lists & Tags**: `select`, `radio`, `checkbox-group` (card/grid multi-select & large searchable `.b3-switch` list with batch actions, selected-only filter, selected count, `maxHeight` scroll, in-place diff updates & trailing `code`/`count`), `sortable-list` (checkable reorderable list with drag handles, move buttons, locked items, batch actions & reset), `object-list` (multi-field schema modal/sheet list with inline switch, reorder, duplicate, unique validation & delete confirmation), `segmented`, `chips`, `wheel`, `tags`, `combobox`
  - **Hotkeys & Key-Value Lists**: `hotkey`, `kv-list`
  - **SiYuan Entities, Icons & Files**: `entity` (notebooks, documents, tags, workspace `template`, `workspace-file` directory tree, `block` search & `av` databases), `icon`, `file`
  - **Date, Schedule, Color & Carousel**: `date`, `date-range` (date/time range with cross-midnight support & presets), `schedule` (visual interval/daily/weekly/monthly/Cron picker with live next-runs preview), `color`, `carousel`
  - **Structure, Alerts, Status & Extensibility**: `heading`, `divider`, `status`, `alert` (standalone semantic banner with tones, variants, dismiss & inline actions), `button`, `note` (rich text, Callout, optional semantic `tone` & actions), `custom`
- **Dedicated "New & Enhanced (#6)" Category**: Showcases every Issue #6 addition and enhancement in its own tab.
- **Mobile Native Bottom Sheet & Fallback**: All windows (main settings panel, `kv-list` modal, confirm/input/custom dialogs) automatically call SiYuan's official mobile bottom sheet API on mobile and fall back to `Dialog` / `Setting` on older SiYuan hosts.
- **Panel self-configuration**: Uses `createPanelSettingsItems()` to demonstrate hot-switching layout (`tabs` / `flat`), search, collapse mode, window mode, mobile tab bar, unavailable items display, and text selection behavior.
- **Search Bar Backdrop Blur Switch**: Adds a desktop-only switch under **Panel Settings** (example plugin only; the library exposes `search.backdropBlur` and live `updateConfig` hot-updates) to demonstrate the floating blurred search bar and its automatic mobile fallback.
- **Standalone Settings Window**: Declares `"settingsWindow": true` in `plugin.json` and registers `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`.
- **On-Demand Built-In Locales & Cross-Language Search**: Loads the built-in `zh-CN` dictionary on demand via `@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN` and `i18n.locales` (alongside the default bundled `en`), and indexes both `en.json` and `zh-CN.json` via `search.locales`.
- **Persistence & Actions**: Uses `SingleFileConfigStore` with `verifyWrite: true`, plus window-safe JSON export, import, batch collapse/expand, and reset confirmation.

## Installation

Extract `package.zip` into `<workspace>/data/plugins/plugin-settings-panel-example/`, restart or reload SiYuan, and enable **Settings Panel Developer Reference** in **Settings → Marketplace → Downloaded → Plugins**.
