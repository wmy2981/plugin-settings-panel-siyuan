# Settings Panel Developer Reference

A developer reference SiYuan Note plugin built with [`@wmy2981/plugin-settings-panel-siyuan`](https://github.com/wmy2981/plugin-settings-panel-siyuan). All controls in this plugin are API and interaction references rather than real end-user features.

## What It Demonstrates

- **All 29 native-style controls** (all input controls share native `.b3-text-field` borders and opt-in inside-input clear buttons via `clearable`, default `false`):
  - **Switches & Text Inputs**: `switch`, `text` (optional `secret`, `copyable`, `clearable`, `monospace`, `trim`, `maxLength` & inline `validate`), `password`, `textarea` (both plain text and zero-dependency `highlight` code editors with horizontal-scroll CSS, soft-wrap JSON & inline validation)
  - **Numeric & Sliders**: `number` (optional `clearable` & `validate`), `slider` (both default `"smooth"` and `"native"` appearances), `range` (dual-thumb range slider with `minGap`/`maxGap`, `pushable`, `draggableTrack`, ticks & dual numeric inputs), `stepper`
  - **Selection & Tags**: `select` (async `optionsProvider` & `<optgroup>` grouping), `radio` (card/list radio group with option descriptions, badges, icons, grid columns & async loading), `segmented`, `chips`, `wheel`, `tags` (free tag list with square centered `+` button, batch paste split, `addOnBlur` & dedupe), `combobox` (searchable single/multi-select with portaled dropdown menu, custom input & async loading)
  - **Hotkeys & Key-Value Lists**: `hotkey` (SiYuan hotkey recorder), `kv-list` (modal-backed dynamic key-value pairs with native switch animation preservation & reorder)
  - **SiYuan Entities, Icons & Files**: `entity` (SiYuan notebook, hierarchical/searchable document & workspace tag pickers), `icon` (SiYuan `<symbol id="icon...">` & grouped Unicode Emoji picker with inline presets and custom input), `file` (pure-browser local file reader/importer supporting `text`/`dataURL`/`base64`/`json`/`none`, drag-and-drop, image preview, copy & download)
  - **Date, Color & Carousel**: `date` (`date` & `time`), `color` (presets, live preview & Alpha opacity with inline opacity slider, HEX8/RGBA/HSLA formats & copy), `carousel` (selectable & autoplay display modes)
  - **Structure, Status & Extensibility**: `heading` (section headings with levels, icons, badges & actions), `divider` (solid/dashed/dotted separators with optional labels), `status` (static/async read-only status rows with pulsing dot, progress bar, copy & refresh), `button` (optional `confirm` prompt), `note` (rich text, Callout, highlighted fenced code block & action button), `custom` (`normalize`, `render`, `update`, `destroy` lifecycle)
- **Mobile Native Bottom Sheet & Fallback**: All windows (main settings panel, `kv-list` modal, confirm/input/custom dialogs) automatically call SiYuan's official mobile bottom sheet API on mobile and fall back to `Dialog` / `Setting` on older SiYuan hosts.
- **Panel self-configuration**: Uses `createPanelSettingsItems()` to demonstrate hot-switching layout (`tabs` / `flat`), search, collapse mode, window mode, mobile tab bar, unavailable items display, and text selection behavior.
- **Search Bar Backdrop Blur Switch**: Adds a desktop-only switch under **Panel Settings** (example plugin only; the library exposes `search.backdropBlur` and live `updateConfig` hot-updates) to demonstrate the floating blurred search bar and its automatic mobile fallback.
- **Standalone Settings Window**: Declares `"settingsWindow": true` in `plugin.json` and registers `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`.
- **On-Demand Built-In Locales & Cross-Language Search**: Loads the built-in `zh-CN` dictionary on demand via `@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN` and `i18n.locales` (alongside the default bundled `en`), and indexes both `en.json` and `zh-CN.json` via `search.locales`.
- **Persistence & Actions**: Uses `SingleFileConfigStore` with `verifyWrite: true`, plus window-safe JSON export, import, batch collapse/expand, and reset confirmation.

## Installation

Extract `package.zip` into `<workspace>/data/plugins/plugin-settings-panel-example/`, restart or reload SiYuan, and enable **Settings Panel Developer Reference** in **Settings → Marketplace → Downloaded → Plugins**.
