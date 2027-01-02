# @wmy2981/plugin-settings-panel-siyuan

[简体中文](./README.zh-CN.md) | English

A reusable, SiYuan native-style settings panel engine and pluggable storage layer for SiYuan Note plugins.

## Features

- **Native SiYuan UI & Mobile Bottom Sheet**: Built on SiYuan's `--b3-*` theme variables and native controls (`b3-switch`, `b3-select`, `b3-slider`, `b3-text-field`, `b3-button`, `b3-label`). All input-like controls share consistent native `.b3-text-field` borders and opt-in inside-input clear buttons (`clearable`, default `false`). Automatically adapts to desktop dialogs, official SiYuan mobile bottom sheets (`openMobileSheetDialog`, with automatic `Dialog` / `Setting` fallback on older hosts), and Electron independent settings windows (`openInWindow`).
- **Flexible Data Model & 37 Native-Style Field Kinds**: Supports both **grouped items** (header row + inline `switch`/`select`/`segmented`/`slider`/`stepper` + indented child rows with tree guide lines & collapsible sections) and **standalone top-level rows**. Every control supports per-field `disabled`, `richText`, and fine-grained options (see the [Integration Guide](./docs/integration-guide.md) for full option details):
  - **Switches & Text Inputs**: `switch`, `text` (`secret`, `copyable`, `clearable`, `monospace`, `trim`, inline `validate` & clickable template `variables`), `password` (revealable, copyable & validated), `textarea` (multi-line input, zero-dependency `highlight` syntax highlighting via host `window.hljs` & template `variables`)
  - **Numeric, Duration & Spacing**: `number` (range/step, unit & validation), `slider` (`"smooth"` / `"native"` appearances, value formatting & tooltip), `range` (dual-thumb range slider with `minGap`/`maxGap`, `pushable`, `allowCross`, `draggableTrack`, ticks & dual numeric inputs), `stepper` (editable, repeat-on-hold & page step), `duration` (unit-converting duration picker across `ms`/`s`/`min`/`h`/`d` with normalized storage & presets), `spacing` (4-side inline/box spacing editor with all/axis link toggle, multi-unit switcher & presets)
  - **Selection, Lists & Tags**: `select` (sync/async `optionsProvider` & `<optgroup>` grouping), `radio` (card/list radio group with per-option descriptions, badges, icons, grid columns, `allowDeselect` & async loading), `checkbox-group` (card/grid multi-select & large searchable `.b3-switch` list with batch actions, selected-only filter, selected count, `maxHeight` scroll, in-place diff updates & trailing `code`/`count`), `sortable-list` (checkable reorderable list with drag handles, move buttons, locked items, batch actions & reset), `object-list` (multi-field schema modal/sheet CRUD list with inline switch, drag reorder, duplicate, `uniqueBy` & `confirmDelete`), `segmented`, `chips`, `wheel`, `tags` (free tag input, batch paste split, dedupe & validation), `combobox` (portaled to `ownerDocument.body` to prevent clipping, supporting search, multi-select, custom input & async options)
  - **Hotkeys & Key-Value Lists**: `hotkey` (cross-platform recorder with detached-window isolation and zero search-shortcut conflict), `kv-list` (in-place DOM sync preserving native `.b3-switch` animations, cross-window modal CRUD, reordering, optional `confirmDelete` & secret values)
  - **SiYuan Entities, Icons & Files**: `entity` (SiYuan `notebook` / `document` / `tag` / `template` / `workspace-file` / `block` / `av` pickers via kernel HTTP APIs with tree expand & debounced full-text search), `icon` (`ownerDocument` `<symbol id="icon...">` scanning + grouped Unicode Emojis with presets & custom input), `file` (pure-browser file picker & drag-and-drop reader supporting multiple formats, preview, copy & download)
  - **Date, Schedule, Color & Carousel**: `date` (date/time picker using native `openDatePicker` with legacy fallback), `date-range` (date/time range picker with start/end & cross-midnight validation and presets), `schedule` (visual interval/daily/weekly/monthly/Cron scheduler with live Cron & next-runs preview), `color` (presets, live preview, Alpha opacity slider & HEX8/RGBA/HSLA formats, copy & native `openColorPicker` with fallback), `carousel` (display & selectable modes with loop, swipe & autoplay)
  - **Structure, Alerts, Status & Extensibility**: `heading` (section headings with levels, icons, badges, dividers & quick actions), `divider` (solid/dashed/dotted separators with optional labels), `status` (static/async read-only telemetry rows with pulsing dot, progress bar, copy, refresh & actions), `alert` (standalone semantic banner with `StatusTone`, `subtle`/`outlined`/`left-accent` variants, dismiss & inline actions), `button` (appearance/tone, icons, built-in `confirm` dialog & duplicate-click guard), `note` (safe display rich text, optional semantic `tone`/`variant` & action buttons), `custom` (`normalize`, `render`, `update`, `destroy` lifecycle)
- **Dual Built-in Storage + Custom Adapter**: Ships with `SingleFileConfigStore` (single JSON file) and `MultiFileConfigStore` (one file per item), both with write-then-readback verification (configurable), failure rollback, export/import, and clear-all, plus a clean `SettingsStoreAdapter` interface.
- **Developer-Configurable & Hot-Updatable**: Every panel feature is instance-scoped and configurable at initialization or updated live via methods (`setLayout`, `setWindowMode`, `setSearchEnabled`, `setCollapseMode`, `setMobileNewTabBar`, `setDisableTextSelection`, `setShowUnavailable`, `refresh`, `updateConfig`, etc.):
  - Tabs / Flat / No-category single-page layouts (`hideSingleTab`)
  - Global search with `Ctrl/Cmd+F`, `/`, `Esc` shortcuts, multi-locale indexing, safe DOM `<mark>` highlighting, scroll restoration, and an opt-in desktop-only gradient blur backdrop (`search.backdropBlur`, off by default)
  - Collapsible child sections with smooth height/opacity animation, RTL arrow keys, auto-expand on enable, persistence, and batch collapse/expand
  - Mobile horizontal tab bar with overflow fade, scroll arrows, and content-area swipe-to-switch
  - Unavailable item gray-out (`enabled`, `frontends`, `minAppVersion`, `maxAppVersion`, custom `unavailableReason`), lazy read-only display of stored disk config, and dedicated search group
  - Instant save with configurable debounce, in-flight input protection, write-failure rollback, and readonly/publish mode guard
  - Optional `createPanelSettingsItems()` factory to expose any subset of panel-self controls to end users
- **On-Demand 23 Locales**: The main entry bundles only `en` as fallback; import any of the 23 locales on demand via `@wmy2981/plugin-settings-panel-siyuan/locales/<code>` and pass them to `i18n.locales` (or import all via `/locales`). Supports plain text or i18n keys seamlessly, and allows partial message overrides.
- **Multi-Plugin CSS Isolation & Deep Customization**: Automatically injects scoped `<style>` into `dialog.element.ownerDocument` (works in Electron independent settings windows and hot plugin reloads) isolated per plugin name, with `--psp-*` CSS design tokens (`style.vars`), `classPrefix`, `customCss`, per-panel/category/item/field `className` hooks, and lifecycle callbacks (`onOpen`, `onRender`, `onTabChange`, `onClose`).

## Installation

```bash
pnpm add @wmy2981/plugin-settings-panel-siyuan
```

Peer dependency: `siyuan >= 1.3.1`.

For quick-start guides, full integration examples, and development workflows, see the [Documentation Index](./docs/README.md) ([Integration Guide](./docs/integration-guide.md) / [Development Workflow](./docs/development.md)).

## Auxiliary Exports

- `openExternalLink(href, event?)`: Dispatches `open-link` across loaded plugins before `window.open`.
- `preheatDialogLayer(dialog, classPrefix?)`: Preheats GPU layer before dialog entry transition.
- `showMessageInDocument(doc, text, timeout?, type?)`, `openDialogInDocument(target, options)`, `openMobileSheetDialogInDocument(target, options)`, `openInputDialogInDocument(target, options)`, `confirmInDocument(target, ...)`, and `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()` (plus backward-compatible `registerWindowShowMessage()` / `unregisterWindowShowMessage()`): Cross-window toast and modal routing for independent settings windows.
- `renderRichBlock(text, options?)`, `renderRichInline(text, options?)`, `stripRichText(text, options?)`, `escapeHtml(value)`, `isSafeLinkHref(raw)`, and `isSafeImageSrc(raw)`: Safe display rich-text rendering and URL/image validation helpers.
- `normalizeHotkey(raw)`, `eventToHotkey(event, isMac?)`, `formatHotkeyDisplay(hotkey, isMac?)`, `hasHotkeyModifier(hotkey)`, `isMacPlatform(doc?)`, and `copyTextToClipboard(text, ownerDocument?)`: Cross-platform SiYuan hotkey normalization/formatting and detached-window-safe clipboard utilities.
- `fetchSiYuanNotebooks`, `fetchSiYuanDocsByPath`, `searchSiYuanDocs`, `fetchSiYuanTags`, `resolveSiYuanDocHPath`, `scanDocumentIconSymbols`, `BUILTIN_EMOJI_GROUPS`, `readBrowserFile`, `matchesFileAccept`, `formatFileSize`, and `downloadStoredFile`: Pure-browser helpers for SiYuan entity querying, SVG symbol / Emoji scanning, and local file reading/exporting.
- `parseColor`, `formatColor`, `normalizeColorForField`, `withColorAlpha`, `colorToAlpha`, `colorToCss`, `normalizeRangeValue`, `updateRangeThumb`, `shiftRangeTrack`, and `resolveRangeTicks`: Pure-logic helpers for multi-format alpha color conversion (`hex`/`hexa`/`rgba`/`hsla`) and dual-thumb range constraints.

## Documentation

- [Documentation Index](./docs/README.md)
- [Integration Guide](./docs/integration-guide.md)
- [Development Workflow](./docs/development.md)
- [Architecture & Internals](./docs/architecture.md)
- [Example SiYuan Plugin](./example/README.md)
- [Changelog](./CHANGELOG.md)

## License

[MIT](./LICENSE)
