# @wmy2981/plugin-settings-panel-siyuan

[简体中文](./README.zh-CN.md) | English

A reusable, SiYuan native-style settings panel engine and pluggable storage layer for SiYuan Note plugins.

## Features

- **Native SiYuan UI & Mobile Bottom Sheet**: Built on SiYuan's `--b3-*` theme variables and native controls (`b3-switch`, `b3-select`, `b3-slider`, `b3-text-field`, `b3-button`, `b3-label`). All input-like controls share consistent native `.b3-text-field` borders and opt-in inside-input clear buttons (`clearable`, default `false`). Automatically adapts to desktop dialogs, official SiYuan mobile bottom sheets (`openMobileSheetDialog`, with automatic `Dialog` / `Setting` fallback on older hosts), and Electron independent settings windows (`openInWindow`).
- **Flexible Data Model & 24 Highly Configurable Field Kinds**: Supports both **grouped items** (header row + inline `switch`/`select`/`segmented`/`slider`/`stepper` + indented child rows with tree guide lines & collapsible sections) and **standalone top-level rows**. Every control supports per-field `disabled`, `richText`, and fine-grained feature/parameter toggles across `switch`, `text` (`inputType`, `secret`, `revealable`, `copyable`, `clearable`, `monospace`, `maxLength`, `autocomplete`, `spellcheck`, `trim`, `validate`), `password` (`revealable`, `copyable`, `clearable` default `false`, `monospace`, `maxLength`, `trim`, `validate`), `textarea` (`rows`, `resize`, `maxLength`, `spellcheck`, `copyable`, `clearable`, `monospace`, `validate`, zero-dependency `highlight` reusing host `window.hljs`), `number` (`min`/`max`/`step`, `unit`, `placeholder`, `clearable`, `monospace`, `validate`), `slider` (`min`/`max`/`step`, `unit`, `formatValue`, `showValue`, `showTooltip`, `appearance`: `"smooth"` or `"native"`), `stepper` (`min`/`max`/`step`, `unit`, `editable`, `repeatOnHold`, `pageStep`, `formatValue`), `select` (static & sync/async `optionsProvider`, `loadingText`/`errorText`, `group` -> `<optgroup>`), `segmented` (`layout`, `animated`, icons, sync/async `optionsProvider`), `chips` (`min`/`max`, `layout`, `showCheckIcon`, sync/async `optionsProvider`, `retryable`), `wheel` (`visibleItems`, `itemHeight`, `layout`, sync/async `optionsProvider`, `retryable`), `tags` (`placeholder`, `separators`, `trim`, `allowDuplicates`, `maxItems`, `clearable`, `showAddButton`, `addOnBlur`, `backspaceToRemove`, `pasteSplit`, `validate`, `layout`), `hotkey` (`placeholder`, `recordingPlaceholder`, `allowSingleKey`, `clearable` default `false`, `allowReset`, `validate`, `ownerDocument` isolated, zero search-shortcut conflict), `combobox` (portaled to `ownerDocument.body` so it never clips inside scroll/contain views; `optionsProvider`, `multiple`, `allowCustom`, `clearable` default `false`, `searchable`, `searchPlaceholder`, `searchClearable`, `closeOnSelect`, `maxMenuHeight`, `emptyText`, `maxItems`, `layout`), `kv-list` (in-place DOM sync preserving native `.b3-switch` animations, cross-window modal CRUD, `enableToggle`, `sortable`, `secretValue`, `addable`/`editable`/`deletable`, `confirmDelete`, `emptyText`, `modalTitleAdd`/`modalTitleEdit`, `maxItems`, `validate`), `entity` (SiYuan `notebook` / `document` / `tag` pickers via kernel HTTP APIs with hierarchical tree expand, debounced full-text doc search, automatic title hydration, single/multi-select `minItems`/`maxItems`, `includeClosed`, `notebookIds`/`excludeNotebooks`, `browseMode`, `maxDepth`/`maxListCount`/`searchLimit`, `allowManualInput`, custom `loader`/`filter`/`resolveLabel`/`formatDisplay`, `clearable` & `validate`), `icon` (scans `ownerDocument` `<symbol id="icon...">` with detached-window fallback + grouped Unicode Emojis, `mode`, `defaultTab`, `symbolPrefix`, `symbols`/`excludeSymbols`, custom `emojis`, inline `presets`, `allowCustom`, `confirmOnSelect`, `columns`/`previewSize`/`maxGridHeight`, `showCode`/`showLabelInGrid`, `clearable` & `validate`), `file` (pure-browser `<input type="file">` & drag-and-drop reader/importer supporting `readAs`: `"text"`/`"dataURL"`/`"base64"`/`"json"`/`"none"`, `valueFormat`: `"content"`/`"object"`, `persist: false` action mode, `accept`, `multiple`, `maxSizeBytes`/`maxTotalSizeBytes`/`maxFiles`, `encoding`, `showPreview`/`previewMaxLength`, `copyable`/`downloadable`/`clearable`, async `validate` & `onSelect`), `date` (`mode`, `min`/`max`/`step`, `required`, `clearable` default `false`, `showIcon`, `pickerTitle`, `locale`, `placeholder`, `formatValue`, native `openDatePicker` + legacy fallback), `color` (`clearable` default `false`, `showCode`, `fallbackColor`, `presets`, `pickerTitle`, `placeholder`, `onPreview`/`onPreviewEnd`, native `openColorPicker` + legacy fallback), `carousel` (display & selectable modes, `loop`, `showArrows`, `showIndicators`, `swipeable`, `autoplay`/`autoplayMs`, `onSlideChange`), `button` (`appearance`, `tone`, `icon`/`iconSvg`, dynamic `label`, built-in `confirm` dialog, duplicate-click guard), `note` (safe display rich text, `format`, `actions`, `actionsLayout`), and `custom` (`normalize`, `layout`, `searchText`, `render`/`update`/`destroy`).
- **Dual Built-in Storage + Custom Adapter**: Ships with `SingleFileConfigStore` (single JSON file) and `MultiFileConfigStore` (one file per item), both with write-then-readback verification (configurable), failure rollback, export/import, and clear-all, plus a clean `SettingsStoreAdapter` interface.
- **Developer-Configurable & Hot-Updatable**: Every panel feature is instance-scoped and configurable at initialization or updated live via methods (`setLayout`, `setWindowMode`, `setSearchEnabled`, `setCollapseMode`, `setMobileNewTabBar`, `setDisableTextSelection`, `setShowUnavailable`, `refresh`, `updateConfig`, etc.):
  - Tabs / Flat / No-category single-page layouts (`hideSingleTab`)
  - Global search with `Ctrl/Cmd+F`, `/`, `Esc` shortcuts, multi-locale indexing, safe DOM `<mark>` highlighting, and scroll restoration
  - Collapsible child sections with smooth height/opacity animation, RTL arrow keys, auto-expand on enable, persistence, and batch collapse/expand
  - Mobile horizontal tab bar with overflow fade, scroll arrows, and content-area swipe-to-switch
  - Unavailable item gray-out (`enabled`, `frontends`, `minAppVersion`, `maxAppVersion`, custom `unavailableReason`), lazy read-only display of stored disk config, and dedicated search group
  - Instant save with configurable debounce, in-flight input protection, write-failure rollback, and readonly/publish mode guard
  - Optional `createPanelSettingsItems()` factory to expose any subset of panel-self controls to end users
- **23 Built-in Locales**: Bundles 23 languages for all built-in panel texts, supports plain text or i18n keys seamlessly, and allows partial message overrides.
- **Multi-Plugin CSS Isolation & Deep Customization**: Automatically injects scoped `<style>` into `dialog.element.ownerDocument` (works in Electron independent settings windows and hot plugin reloads) isolated per plugin name, with `--psp-*` CSS design tokens (`style.vars`), `classPrefix`, `customCss`, per-panel/category/item/field `className` hooks, and lifecycle callbacks (`onOpen`, `onRender`, `onTabChange`, `onClose`).

## Installation

```bash
pnpm add @wmy2981/plugin-settings-panel-siyuan
```

Peer dependency: `siyuan >= 1.3.1`.

## Quick Start

```ts
import {Plugin} from "siyuan";
import {
    createPanelSettingsItems,
    defineFieldItem,
    defineGroupItem,
    registerSettingsWindowBridge,
    SettingsPanel,
    SingleFileConfigStore,
    unregisterSettingsWindowBridge,
    type PanelCategory,
    type SettingsItemInput,
} from "@wmy2981/plugin-settings-panel-siyuan";

const categories: PanelCategory[] = [
    {id: "general", label: "General", icon: "iconSettings"},
    {id: "panel", label: "Panel", icon: "iconPlugin"},
];

export default class MyPlugin extends Plugin {
    private store!: SingleFileConfigStore;
    private panel!: SettingsPanel;
    private unbindBuiltin?: () => void;

    async onload(): Promise<void> {
        registerSettingsWindowBridge();

        const builtin = createPanelSettingsItems({
            category: "panel",
            include: ["search", "collapse", "layout", "windowMode", "mobileNewTabBar", "showUnavailable", "disableTextSelection"],
        });

        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "blur",
                category: "general",
                title: "Modal Blur",
                description: "Add backdrop blur to modal masks",
                settings: [
                    {kind: "switch", key: "enabled", title: "Enable", default: false},
                    {kind: "number", key: "radius", title: "Radius", default: 8, min: 0, max: 40, unit: "px"},
                ],
            }),
            defineFieldItem({
                id: "endpoint",
                category: "general",
                field: {
                    kind: "text",
                    key: "url",
                    title: "API Endpoint",
                    default: "https://example.com",
                },
            }),
            ...builtin.items,
        ];

        this.store = new SingleFileConfigStore(this, {storageName: "settings"});
        await this.store.load(items);

        this.panel = new SettingsPanel({
            plugin: this,
            store: this.store,
            categories,
            items,
            layout: "tabs",
            search: {enabled: true},
            collapse: {mode: "collapsed"},
            rememberTab: true,
        });
        this.unbindBuiltin = builtin.bind(this.panel, this.store);
    }

    openSetting(): void {
        this.panel.open();
    }

    onunload(): void {
        unregisterSettingsWindowBridge();
        this.unbindBuiltin?.();
        this.panel?.dispose();
        this.store?.dispose();
    }
}
```

## Auxiliary Exports

- `openExternalLink(href, event?)`: Dispatches `open-link` across loaded plugins before `window.open`.
- `preheatDialogLayer(dialog, classPrefix?)`: Preheats GPU layer before dialog entry transition.
- `showMessageInDocument(doc, text, timeout?, type?)`, `openDialogInDocument(target, options)`, `openMobileSheetDialogInDocument(target, options)`, `openInputDialogInDocument(target, options)`, `confirmInDocument(target, ...)`, and `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()` (plus backward-compatible `registerWindowShowMessage()` / `unregisterWindowShowMessage()`): Cross-window toast and modal routing for independent settings windows.
- `renderRichBlock(text, options?)`, `renderRichInline(text, options?)`, `stripRichText(text, options?)`, `escapeHtml(value)`, `isSafeLinkHref(raw)`, and `isSafeImageSrc(raw)`: Safe display rich-text rendering and URL/image validation helpers.
- `normalizeHotkey(raw)`, `eventToHotkey(event, isMac?)`, `formatHotkeyDisplay(hotkey, isMac?)`, `hasHotkeyModifier(hotkey)`, `isMacPlatform(doc?)`, and `copyTextToClipboard(text, ownerDocument?)`: Cross-platform SiYuan hotkey normalization/formatting and detached-window-safe clipboard utilities.
- `fetchSiYuanNotebooks`, `fetchSiYuanDocsByPath`, `searchSiYuanDocs`, `fetchSiYuanTags`, `resolveSiYuanDocHPath`, `scanDocumentIconSymbols`, `BUILTIN_EMOJI_GROUPS`, `readBrowserFile`, `matchesFileAccept`, `formatFileSize`, and `downloadStoredFile`: Pure-browser helpers for SiYuan entity querying, SVG symbol / Emoji scanning, and local file reading/exporting.

## Documentation

- [Documentation Index](./docs/README.md)
- [Integration Guide](./docs/integration-guide.md)
- [Development Workflow](./docs/development.md)
- [Architecture & Internals](./docs/architecture.md)
- [Example SiYuan Plugin](./example/README.md)

## License

[MIT](./LICENSE)
