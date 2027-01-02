# @wmy2981/plugin-settings-panel-siyuan

[简体中文](./README.zh-CN.md) | English

A reusable, SiYuan native-style settings panel engine and pluggable storage layer for SiYuan Note plugins.

## Features

- **Native SiYuan UI**: Built on SiYuan's `Setting` dialog, `--b3-*` theme variables, and native controls (`b3-switch`, `b3-select`, `b3-slider`, `b3-text-field`, `b3-button`, `b3-label`). Automatically adapts to desktop dialogs, mobile bottom sheets (`AdaptiveDialog`), and Electron independent settings windows (`openInWindow`).
- **Flexible Data Model & 16 Field Kinds**: Supports both **grouped items** (header row + inline `switch`/`select`/`segmented`/`slider`/`stepper` + indented child rows with tree guide lines & collapsible sections) and **standalone top-level rows**, across `switch`, `text`, `textarea` (with optional zero-dependency `highlight` reusing SiYuan host `window.hljs` and active light/dark code theme, configurable `wrap`/`maxLength`/`tabSize`, IME & detached-window safe), `number` (with unit), `slider` (numeric range slider with `min`/`max`/`step`, `unit`, `formatValue`, optional `showValue`, scroll-safe slide-only gesture handling that disables track tap-to-jump, and configurable `appearance`: default `"smooth"` GPU-composited continuous track/thumb with smooth snap-to-step settle & edge rubber-band animation, or `"native"` SiYuan `.b3-slider` style), `stepper` (native SiYuan `−` / value / `+` numeric stepper with `min`/`max`/`step`, `unit`, `editable`, `formatValue`, long-press repeat & keyboard navigation), `select` (static & dynamic `optionsProvider`), `segmented` (native SiYuan Bazaar/Snippets tab-bar style sliding pill selector, `block`/`row` layouts, optional icons, smooth sliding indicator & keyboard navigation), `chips` (Filter Chip multi-selector reusing native SiYuan `.b3-chips` / `.b3-chip` with configurable `min` down to `0` and optional unlimited `max`, optional icons, check indicators & keyboard navigation), `wheel` (scroll-snap drum picker with center highlight slot, `28px` default item height matching `.b3-select`, fade mask, mouse wheel stepping & keyboard navigation), `date` (calendar/date/time picker styled to match `.b3-select`, calling native SiYuan `openDatePicker` API with automatic fallback dialog on legacy SiYuan), `color` (sRGB HEX color picker styled to match `.b3-select`, calling native SiYuan `openColorPicker` API with live preview, optional presets, clear support & automatic fallback dialog on legacy SiYuan), `carousel` (dual display & selectable card carousel with rich-text slides, configurable `loop` wrapping, arrows, dot indicators, mobile touch swipe gestures with desktop drag disabled, keyboard navigation, and configurable `autoplay` / `autoplayMs` reduced-motion-safe autoplay for display mode), `button` (`outline`/`block`, `primary`/`pink`/`danger`, `icon`/`iconSvg`, dynamic label, duplicate-click guard), `note` (safe display rich text with headings, lists, task lists, callouts, code blocks, tables, placeholders, auto links & labels, and paired action buttons; opt-out via `format: "plain"`), and `custom` (developer-drawn controls or full-row blocks with `render`/`update`/`destroy` lifecycle). Item and field `description`s also render safe inline rich text (`**bold**`, `*italic*`, `==highlight==`, `` `code` ``, `<kbd>`, safe links, etc.).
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

## Documentation

- [Documentation Index](./docs/README.md)
- [Integration Guide](./docs/integration-guide.md)
- [Development Workflow](./docs/development.md)
- [Architecture & Internals](./docs/architecture.md)
- [Example SiYuan Plugin](./example/README.md)

## License

[MIT](./LICENSE)
