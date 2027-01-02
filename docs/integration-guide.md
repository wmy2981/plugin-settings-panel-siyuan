# SiYuan Plugin Integration Guide

[简体中文](./integration-guide.zh-CN.md) | English

This handbook is for SiYuan Note plugin developers integrating `@wmy2981/plugin-settings-panel-siyuan`, covering everything from installation and storage setup to advanced customization.

## 1. Installation & Prerequisites

### Install Package

```bash
pnpm add @wmy2981/plugin-settings-panel-siyuan
```

- Peer dependency: `siyuan >= 1.3.1` (keep `siyuan` configured as external in your plugin bundler so it is provided by the SiYuan host at runtime).
- Module formats: Ships ESM (`dist/index.js`), CJS (`dist/index.cjs`), and TypeScript declarations (`dist/index.d.ts` / `dist/index.d.cts`), ready to bundle into your plugin's `index.js` with Vite, esbuild, or Rollup.

### Enable Independent Settings Window Support (Optional, Recommended)

To support SiYuan 3.8.7+'s "Open settings in a separate window" feature:

1. Declare in your plugin's `plugin.json`:
   ```json
   {
     "settingsWindow": true
   }
   ```
2. Register and unregister the cross-window bridge (toasts + modals) in your plugin's `onload()` / `onunload()`:
   ```ts
   import {
       registerSettingsWindowBridge,
       unregisterSettingsWindowBridge,
   } from "@wmy2981/plugin-settings-panel-siyuan";
   ```
   (Existing `registerWindowShowMessage()` / `unregisterWindowShowMessage()` remain fully supported and automatically register the modal bridge as well.)

## 2. Minimal End-to-End Example

```ts
import {Plugin} from "siyuan";
import {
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
    {id: "appearance", label: "Appearance", icon: "iconTheme"},
];

const items: SettingsItemInput[] = [
    // Grouped item: header row with inline switch + indented child rows (tree guide lines & collapse)
    defineGroupItem({
        id: "modal-blur",
        category: "appearance",
        title: "Modal Backdrop Blur",
        description: "Add a Gaussian blur effect behind dialog backdrops",
        settings: [
            {kind: "switch", key: "enabled", title: "Enabled", default: false},
            {kind: "number", key: "radius", title: "Blur Radius", default: 8, min: 0, max: 40, unit: "px"},
        ],
    }),
    // Standalone top-level row: no parent header row or child indentation
    defineFieldItem({
        id: "api-endpoint",
        category: "general",
        field: {
            kind: "text",
            key: "url",
            title: "Service Endpoint",
            description: "Custom backend API URL",
            placeholder: "https://example.com/api",
            default: "",
        },
    }),
];

export default class MySiYuanPlugin extends Plugin {
    private store!: SingleFileConfigStore;
    private panel!: SettingsPanel;

    async onload(): Promise<void> {
        registerSettingsWindowBridge();
        this.store = new SingleFileConfigStore(this, {storageName: "settings"});
        await this.store.load(items);

        this.panel = new SettingsPanel({
            plugin: this,
            store: this.store,
            categories,
            items,
            onChange: (itemId, config) => {
                // React immediately whenever a setting is persisted via the panel
                this.applySetting(itemId, config);
            },
        });
    }

    openSetting(): void {
        this.panel.open();
    }

    onunload(): void {
        unregisterSettingsWindowBridge();
        this.panel?.dispose();
        this.store?.dispose();
    }

    private applySetting(_itemId: string, _config: Record<string, unknown>): void {
        // Apply updated configuration to your plugin features
    }
}
```

## 3. Choosing a Storage Strategy

The library ships with two built-in persistence engines and supports any custom adapter:

### 3.1 Single-File Storage (`SingleFileConfigStore`)

Stores all item configurations in a single JSON object `{ [itemId]: ItemConfig }` inside one file (default `data/storage/petal/<pluginName>/settings`). Recommended for most SiYuan plugins.

```ts
const store = new SingleFileConfigStore(plugin, {
    storageName: "settings", // default "settings"
    verifyWrite: true,       // default true: read back after write and rollback on mismatch
});
await store.load(items);
```

### 3.2 Per-Item Multi-File Storage (`MultiFileConfigStore`)

Persists each item in its own file `${filePrefix}${itemId}` (default `feature-<id>`). Ideal for large plugins with many independent features or per-file sync needs:

```ts
const store = new MultiFileConfigStore(plugin, {
    filePrefix: "feature-",
    verifyWrite: true,
    allItems: items, // Used by importMany to validate schemas for items not loaded on this platform
});
await store.load(items); // Prefetches concurrently (limit 4), then registers & normalizes in order
```

### 3.3 Custom Adapter (`SettingsStoreAdapter`)

If your plugin already manages its own configuration store, encrypted storage, or in-memory state, implement the minimal adapter interface:

```ts
import type {SettingsStoreAdapter} from "@wmy2981/plugin-settings-panel-siyuan";

const customStore: SettingsStoreAdapter = {
    get: (itemId) => myConfigMap.get(itemId) ?? {},
    patch: async (itemId, patch) => {
        await mySave(itemId, patch);
    },
    subscribe: (itemId, listener) => mySubscribe(itemId, listener),
    readRaw: async (itemId) => myReadDiskRaw(itemId), // Optional: readonly preview of stored values for unavailable items
    exportAll: async () => myExport(),                // Optional: powers ActionContext.exportConfigs
    importMany: async (data) => myImport(data),       // Optional: powers ActionContext.importConfigs
    clearAll: async () => myClearAll(),               // Optional: powers ActionContext.clearAllConfigs
};
```

## 4. Item Models & All 37 Field Kinds

### 4.1 Grouped Items vs. Standalone Top-Level Rows

1. **Grouped Item (`defineGroupItem` / `kind: "group"`)**:
   - `inlineControl: "auto"` (default): Automatically promotes a `switch` with `key === "enabled"` to the right side of the header row; if absent and `isEnabled` is provided, promotes the first `select` or inline `segmented` (`layout: "row"`) instead; all remaining fields render as collapsible indented child rows with tree guide lines.
   - `inlineControl: "none"`: Renders all fields as child rows; the header row shows only title and description.
   - `inlineControl: "<fieldKey>"`: Promotes the specified `switch`, `select`, `segmented`, `slider`, or `stepper` field onto the header row.
   - `category` accepts an array (e.g. `category: ["appearance", "editor"]`) to render the same item across multiple tabs while sharing state and duplicate-click guards.
2. **Standalone Top-Level Row (`defineFieldItem` / `kind: "field"`)**:
   - Renders without a parent header row, child indentation, or tree guide lines—ideal for flat settings, single action buttons, or standalone note blocks.

### 4.2 Examples for All 37 Field Kinds

```ts
const allFields: SettingField[] = [
    // 1. Switch
    {kind: "switch", key: "enabled", title: "Enabled", description: "Master feature toggle", default: false},
    // 2. Single-line text (optional secret, copyable, clearable, monospace & blur-triggered validate with zero-shift error below input)
    {
        kind: "text",
        key: "endpoint",
        title: "Endpoint",
        placeholder: "https://api.example.com",
        default: "",
        copyable: true,
        clearable: true,
        monospace: true,
        validate: (v) => (!v || /^https?:\/\//.test(v) ? null : "Invalid URL"),
    },
    // 3. Password / Secret (masked by default, autocomplete="off", reveal toggle, copy, monospace & validate; inside-input clearable defaults to false)
    {
        kind: "password",
        key: "apiKey",
        title: "API Key",
        placeholder: "sk-...",
        clearable: true,
        default: "",
        validate: (v) => (!v || v.startsWith("sk-") ? null : "Must start with sk-"),
    },
    // 4. Multi-line textarea (full-width block; optional copyable/clearable/monospace/validate + zero-dependency host `window.hljs` syntax highlight)
    {
        kind: "textarea",
        key: "rules",
        title: "Rules",
        rows: 5,
        placeholder: "One rule per line",
        default: "",
        copyable: true,
        clearable: true,
        // Optional: pass a language string (e.g. "css" / "json") or { language, wrap?, maxLength?, tabSize? }
        // Reuses SiYuan host window.hljs on demand and follows SiYuan's active light/dark code block theme;
        // omit for a bare native <textarea> with zero extra overhead. Override background via CSS var `--psp-code-bg`.
        highlight: {language: "css", wrap: false, maxLength: 32768, tabSize: 4},
    },
    // 5. Number (with min/max/step and unit suffix)
    {kind: "number", key: "timeout", title: "Timeout", default: 3000, min: 500, max: 30000, step: 100, unit: "ms"},
    // 6. Numeric slider (default appearance: "smooth" GPU-composited silky track/thumb with continuous drag & snap settle; set appearance: "native" for SiYuan native .b3-slider; both enforce scroll-safe slide-only gestures)
    {
        kind: "slider",
        key: "opacity",
        title: "Opacity",
        description: "Adjust transparency with silky slide-only numeric slider",
        default: 90,
        min: 20,
        max: 100,
        step: 5,
        unit: "%",
        appearance: "smooth", // optional; defaults to "smooth", or "native" for SiYuan .b3-slider
    },
    // 7. Stepper (native − / value / + stepper with min/max/step, unit, editable, formatValue, long-press & keyboard support)
    {
        kind: "stepper",
        key: "edgeOffset",
        title: "Corner Offset",
        description: "Adjust offset in 4px increments",
        default: 16,
        min: 8,
        max: 48,
        step: 4,
        unit: "px",
    },
    // 8. Select (static options or sync/async optionsProvider with loading/error fallback; option.group renders native <optgroup>)
    {
        kind: "select",
        key: "notebook",
        title: "Target Notebook",
        default: "",
        optionsProvider: async () => (await fetchNotebooks()).map((nb) => ({
            value: nb.id,
            label: nb.name,
            group: nb.closed ? "Closed" : "Open",
        })),
    },
    // 9. Segmented slider (SiYuan Bazaar/Snippets tab-bar style, 28px outer height matching .b3-select, layout: "block" default or "row", optional icons, sync/async optionsProvider)
    {
        kind: "segmented",
        key: "snippetType",
        title: "Snippet Type",
        description: "Smooth sliding indicator with keyboard navigation",
        default: "css",
        options: [
            {value: "css", label: "CSS", icon: "iconCode"},
            {value: "js", label: "JS"},
        ],
    },
    // 10. Filter chips (multi-select reusing native SiYuan .b3-chips / .b3-chip, 28px height matching .b3-select; min defaults to 0, omit max / pass undefined or Infinity for unlimited; supports async optionsProvider with retry)
    {
        kind: "chips",
        key: "visibleOn",
        title: "Display Contexts",
        description: "Select any number of active contexts",
        default: ["desktop"],
        min: 0,
        options: [
            {value: "desktop", label: "Desktop", icon: "iconLayout"},
            {value: "mobile", label: "Mobile", icon: "iconPhone"},
            {value: "dock", label: "Side Dock", icon: "iconDock"},
        ],
    },
    // 11. Wheel drum picker (scroll-snap drum with visibleItems, itemHeight defaulting to 28px matching .b3-select, sync/async optionsProvider, mouse wheel & keyboard support)
    {
        kind: "wheel",
        key: "cadence",
        title: "Refresh Cadence",
        default: "15m",
        visibleItems: 3,
        options: [
            {value: "5m", label: "Every 5 min"},
            {value: "15m", label: "Every 15 min"},
            {value: "60m", label: "Every hour"},
        ],
    },
    // 12. Free tag list (free-form input, batch paste split by newline/comma/semicolon or custom separators, dedupe, maxItems & validate)
    {
        kind: "tags",
        key: "ignoreDomains",
        title: "Ignore Domains",
        placeholder: "Type domain and press Enter...",
        default: ["localhost"],
        maxItems: 20,
    },
    // 13. Hotkey recorder (normalizes to SiYuan canonical ⌃⌥⇧⌘ format, ownerDocument isolated, yields to no search conflict, clear & reset)
    {
        kind: "hotkey",
        key: "triggerHotkey",
        title: "Trigger Shortcut",
        default: "⌥⇧P",
    },
    // 14. Searchable combobox (portaled to ownerDocument.body on desktop, SiYuan native half-screen bottom sheet on mobile; filterable dropdown with groups, subtitles, sync/async optionsProvider, single or multiple with maxItems disabled state, optional allowCustom & inside-input clearable)
    {
        kind: "combobox",
        key: "model",
        title: "AI Model",
        default: "gpt-4o",
        allowCustom: true,
        clearable: true,
        searchClearable: true,
        options: [
            {value: "gpt-4o", label: "GPT-4o", group: "OpenAI", description: "Fast multimodal"},
            {value: "claude-3.7", label: "Claude 3.7", group: "Anthropic", description: "Reasoning"},
        ],
    },
    // 15. Dynamic key-value list (structured entries edited via cross-window openMobileSheetDialog, in-place switch animation preservation, optional enableToggle, sortable, secretValue, addable/editable/deletable & confirmDelete/confirmDeleteTitle/confirmDeleteText)
    {
        kind: "kv-list",
        key: "headers",
        title: "HTTP Headers",
        enableToggle: true,
        sortable: true,
        default: [{key: "Accept", value: "application/json", enabled: true}],
    },
    // 16. SiYuan entity picker (notebook / hierarchical & searchable document / workspace tag; follows SiYuan useSVGDefaultIcon default icons, non-collapsing refresh, single or multiple with minItems/maxItems disabled states, includeClosed, notebookIds/excludeNotebooks, browseMode, maxDepth/maxListCount/searchLimit/searchDebounceMs, allowManualInput, custom loader/filter/resolveLabel/formatDisplay, clearable & validate)
    {
        kind: "entity",
        key: "targetDoc",
        title: "Template Document",
        entityType: "document",
        default: "",
        browseMode: "both",
        maxDepth: 4,
        searchLimit: 25,
        searchDebounceMs: 200,
        showPath: true,
        clearable: true,
    },
    // 17. SiYuan Icon / Emoji picker (scans ownerDocument <symbol id="icon..."> + loads full SiYuan host window.siyuan.emojis & custom image emojis with built-in fallback; deduplicated label display, strict custom input validation, mode, defaultTab, symbolPrefix, symbols/excludeSymbols, custom emojis, square inline presets, allowCustom, confirmOnSelect, columns/previewSize/maxGridHeight, showCode/showLabelInGrid, clearable & validate)
    {
        kind: "icon",
        key: "dockIcon",
        title: "Dock Icon",
        default: "iconSparkles",
        mode: "both",
        presets: ["iconSparkles", "iconSettings", "🚀", "📚"],
        allowCustom: true,
        clearable: true,
        columns: 8,
        previewSize: 18,
    },
    // 18. Pure-browser local file reader / importer (uses native <input type="file"> & drag-and-drop without Node/Electron FS APIs; supports readAs: "text"|"dataURL"|"base64"|"json"|"none", valueFormat: "content"|"object", persist: false action mode, accept, multiple, maxSizeBytes/maxTotalSizeBytes/maxFiles, showPreview, copyable, downloadable, clearable, sync/async validate & onSelect)
    {
        kind: "file",
        key: "brandImage",
        title: "Brand Image",
        default: null,
        valueFormat: "object",
        readAs: "dataURL",
        accept: "image/png,image/jpeg,image/webp",
        maxSizeBytes: 512 * 1024,
        dragDrop: true,
        showPreview: true,
        clearable: true,
        layout: "block",
    },
    // 19. Date / Time picker (native .b3-text-field styling; calls native SiYuan openDatePicker API with automatic fallback on legacy versions; clearable defaults to false)
    {
        kind: "date",
        key: "startDate",
        title: "Start Date",
        default: "",
        mode: "date",
        clearable: true,
    },
    // 20. Color picker (native .b3-text-field styling; supports presets, live preview, opt-in clearable/copyable, Alpha opacity slider & HEX8/RGBA/HSLA formats, native openColorPicker & fallback dialog)
    {
        kind: "color",
        key: "accent",
        title: "Accent Color",
        default: "rgba(53, 117, 240, 0.5)",
        alpha: true,
        format: "rgba",
        alphaStep: 0.05,
        showAlphaSlider: true,
        showAlphaPercent: true,
        copyable: true,
        clearable: true,
        presets: ["rgba(53, 117, 240, 0.5)", "rgba(46, 158, 91, 0.8)", "rgba(224, 82, 82, 0.7)"],
    },
    // 21. Radio group with per-option descriptions (card/list appearances, vertical/horizontal/grid directions, columns, badges, icons, per-option disabled, allowDeselect & async optionsProvider)
    {
        kind: "radio",
        key: "syncStrategy",
        title: "Sync Strategy",
        default: "balanced",
        appearance: "card",
        direction: "grid",
        columns: 2,
        allowDeselect: false,
        options: [
            {value: "balanced", label: "Balanced", description: "Periodic background sync.", badge: "Recommended", icon: "iconSparkles"},
            {value: "manual", label: "Manual", description: "Only sync when requested."},
            {value: "legacy", label: "Legacy", description: "Disabled option example.", disabled: true},
        ],
    },
    // 22. Dual-thumb range slider (matches single-slider smooth slide-only gestures, GPU compositing & edge bounce; min/max/step, minGap/maxGap, pushable, allowCross, draggableTrack, ticks, dual numeric inputs & formatValue/formatRange)
    {
        kind: "range",
        key: "wordRange",
        title: "Target Word Range",
        default: [200, 800],
        min: 0,
        max: 1000,
        step: 50,
        minGap: 100,
        pushable: true,
        draggableTrack: true,
        showValue: true,
        showInputs: true,
        showTicks: true,
        tickCount: 5,
        unit: " words",
    },
    // 23. Section heading (non-persisted layout element: level 1/2/3, icon, badge/badgeTone, align, divider, compact & quick actions)
    {
        kind: "heading",
        key: "sectionDiag",
        title: "Diagnostics",
        description: "Runtime health and telemetry.",
        level: 2,
        icon: "iconSparkles",
        badge: "Live",
        badgeTone: "info",
        divider: true,
    },
    // 24. Divider (non-persisted separator: optional label, labelAlign, solid/dashed/dotted variant, compact/normal/relaxed spacing & inset)
    {
        kind: "divider",
        key: "sepRuntime",
        label: "Runtime Metrics",
        labelAlign: "center",
        variant: "dashed",
        spacing: "normal",
    },
    // 25. Read-only status row (non-persisted: static value, sync function, or async statusProvider with tone, pulsing dot, badge, detail, progress bar, copyable, refreshable & actions)
    {
        kind: "status",
        key: "serviceHealth",
        title: "Service Connection",
        tone: "success",
        pulse: true,
        copyable: true,
        refreshable: true,
        statusProvider: async () => ({
            value: "Connected (18 ms)",
            detail: "Index cache ready",
            tone: "success",
            badge: "Online",
            progress: 82,
            progressMax: 100,
        }),
    },
    // 26. Carousel (display-only when default/selectable omitted, or selectable card picker when default/selectable set; loop defaults to true, set loop: false to disable wrapping and boundary arrows; touch swipe is mobile-only with desktop drag disabled; display mode supports autoplay: true / autoplayMs (default 5000ms); optional onSlideChange callback)
    {
        kind: "carousel",
        key: "preset",
        title: "Style Preset",
        default: "native",
        loop: true,
        slides: [
            {value: "native", title: "Native", badge: "Default", description: "Matches SiYuan `--b3-*` tokens."},
            {value: "minimal", title: "Minimal", description: "Low-chrome **focused** layout."},
        ],
        onSlideChange: (value, _index, ctx) => ctx.showMessage(`Selected: ${value}`),
    },
    // Display-only carousel with autoplay enabled (pauses on hover/focus/touch and respects prefers-reduced-motion)
    {
        kind: "carousel",
        key: "highlights",
        title: "Feature Highlights",
        loop: true,
        autoplay: true,
        autoplayMs: 4000,
        slides: [
            {value: "tip-1", title: "Quick Tip", description: "Supports **rich text** and slide action buttons."},
            {value: "tip-2", title: "Auto-Pause", description: "Autoplay pauses on hover/focus and never runs in selectable mode."},
        ],
    },
    // 27. Action button (outline default / block + primary, pink, or danger + icon + dynamic label)
    {
        kind: "button",
        key: "export",
        title: "Export Settings",
        description: "Export all current settings as JSON",
        label: (ctx) => ctx.i18n("Export"),
        appearance: "outline",
        onClick: async (ctx) => {
            const data = await ctx.exportConfigs();
            ctx.showMessage(`Exported ${Object.keys(data).length} item(s)`);
        },
    },
    // 28. Read-only note block (safe rich text: headings, callouts, lists, tables, code blocks, {var} placeholders, auto links, format: "rich" | "plain", and paired actions)
    {
        kind: "note",
        key: "about",
        text: "Version: **{version}**\nRepository: {repo}\n\n> [!TIP] Tip\n> Press <kbd>Ctrl</kbd>+<kbd>F</kbd> to search settings.",
        values: {version: "1.0.0", repo: "https://github.com/wmy2981/demo"},
        labels: {repo: "wmy2981/demo"},
        actions: [
            {
                key: "star",
                label: "Star on GitHub",
                appearance: "block",
                tone: "primary",
                icon: "iconGithub",
                onClick: () => openExternalLink("https://github.com/wmy2981/demo"),
            },
        ],
    },
    // 29. Custom field (developer-drawn control slot or full-row block with update/destroy lifecycle)
    {
        kind: "custom",
        key: "accentColor",
        title: "Accent Color",
        description: "Pick a custom accent color",
        default: "#3575f0",
        normalize: (raw) => (typeof raw === "string" && /^#[0-9a-f]{6}$/i.test(raw) ? raw : "#3575f0"),
        searchText: "theme color palette",
        render: (ctx) => {
            const input = ctx.ownerDocument.createElement("input");
            input.type = "color";
            input.value = String(ctx.value ?? "#3575f0");
            input.disabled = ctx.disabled;
            const onInput = () => void ctx.setValue(input.value);
            input.addEventListener("input", onInput);
            ctx.container.append(input);
            return {
                update: (next) => {
                    input.value = String(next.value ?? "#3575f0");
                },
                destroy: () => input.removeEventListener("input", onInput),
            };
        },
    },
    // 30. Structured object list (schema-driven cross-window modal/sheet CRUD, inline switch, drag reorder, duplicate & uniqueBy)
    {
        kind: "object-list",
        key: "providers",
        title: "AI Providers",
        default: [{name: "OpenAI", endpoint: "https://api.openai.com/v1", enabled: true, timeout: 30_000}],
        titleField: "name",
        subtitleField: "endpoint",
        enabledField: "enabled",
        uniqueBy: "name",
        duplicatable: true,
        searchable: true,
        confirmDelete: true,
        fields: [
            {kind: "text", key: "name", label: "Name", required: true, width: "half"},
            {kind: "switch", key: "enabled", label: "Enabled", default: true, width: "half"},
            {kind: "text", key: "endpoint", label: "Endpoint", inputType: "url"},
            {kind: "password", key: "apiKey", label: "API Key"},
            {kind: "duration", key: "timeout", label: "Timeout", storageUnit: "ms", default: 30_000},
        ],
    },
    // 31. Sortable checkable list (persists { id, enabled }[] or ordered string[], drag handles, locked items, batch actions & reset)
    {
        kind: "sortable-list",
        key: "toolbarOrder",
        title: "Toolbar Modules",
        indicator: "switch",
        showEnabledCount: true,
        showReset: true,
        default: [{id: "search", enabled: true}, {id: "outline", enabled: true}, {id: "graph", enabled: false}],
        options: [
            {id: "search", label: "Search", icon: "iconSearch", locked: true},
            {id: "outline", label: "Outline", icon: "iconAlignCenter"},
            {id: "graph", label: "Graph", icon: "iconGraph", code: "beta"},
        ],
    },
    // 32. Checkbox group & large-list switch filter (card/list/grid, search, all/clear/invert, selected-only, maxHeight, trailing code/count & in-place diff updates)
    {
        kind: "checkbox-group",
        key: "iconSets",
        title: "Icon Sets",
        appearance: "list",
        indicator: "switch",
        searchable: true,
        batchActions: true,
        showSelectedCount: true,
        showSelectedOnlyToggle: true,
        maxHeight: 240,
        default: ["lucide"],
        options: [
            {value: "lucide", label: "Lucide", code: "lucide", count: 1520},
            {value: "tabler", label: "Tabler Icons", code: "tabler", count: 5640},
        ],
    },
    // 33. Duration with unit conversion (ms / s / min / h / d, normalized to storageUnit, with presets & converted hint)
    {
        kind: "duration",
        key: "cacheTtl",
        title: "Cache TTL",
        default: 300_000,
        storageUnit: "ms",
        units: ["ms", "s", "min", "h", "d"],
        min: 500,
        showConvertedHint: true,
        presets: [{value: 30, unit: "s"}, {value: 5, unit: "min"}],
    },
    // 34. Date / time range (built-in order validation & cross-midnight time window support)
    {
        kind: "date-range",
        key: "quietHours",
        title: "Quiet Hours",
        mode: "time",
        allowCrossMidnight: true,
        default: {start: "23:00", end: "07:00"},
    },
    // 35. Visual schedule / Cron picker (interval / daily / weekly / monthly / cron, object or 5-field cron persistence & next-runs preview)
    {
        kind: "schedule",
        key: "autoBackup",
        title: "Auto Backup",
        default: {enabled: true, mode: "weekly", time: "09:00", weekdays: [1, 3, 5]},
        allowDisable: true,
        showCronPreview: true,
        showNextRuns: 3,
    },
    // 36. Standalone semantic alert banner (tones, subtle/outlined/left-accent variants, closable & inline actions; `note` also accepts optional `tone`/`variant`)
    {
        kind: "alert",
        key: "syncTip",
        title: "Heads up",
        text: "Changes apply immediately after saving.",
        tone: "info",
        variant: "left-accent",
        closable: true,
    },
    // 37. 4-side spacing box (inline/box layout, all/axis link toggle, multi-unit switcher, presets & reset)
    {
        kind: "spacing",
        key: "cardPadding",
        title: "Card Padding",
        default: {top: 12, right: 16, bottom: 12, left: 16, unit: "px"},
        units: ["px", "rem", "em", "%"],
        linkMode: "axis",
        layout: "box",
        showReset: true,
    },
];
```

> **Note on existing control enhancements**:
> - `entity`: `entityType` now supports `"notebook"`, `"document"`, `"tag"`, `"template"` (`/api/search/searchTemplate`), `"workspace-file"` (`/api/file/readDir` directory tree), `"block"` (`/api/search/fullTextSearchBlock`), and `"av"` (`/api/av/searchAttributeView`).
> - `text` & `textarea`: accept optional `variables`, `variablesLabel`, `variablesPosition`, `variablesInsertMode`, and `variablesMaxVisible` to render clickable placeholder chips that insert at the cursor (compatible with `textarea` syntax-highlight overlays).
> - `note`: accepts optional `tone`, `variant`, and `icon` to render as a semantic callout banner.

### 4.3 Item Availability Constraints & Custom Reasons

Any item can declare availability constraints. Unmet items are hidden by default; when `unavailable.show` is enabled, they appear grayed out at the bottom of the tab with every matching reason listed:

```ts
defineGroupItem({
    id: "desktop-only-feature",
    category: "general",
    title: "Desktop-Only Feature",
    enabled: true,                         // false -> "Disabled by developer"
    frontends: ["electron-desktop"],       // desktop / electron-desktop / mobile / []
    minAppVersion: "3.8.7-alpha.2",        // Minimum SiYuan version (inclusive)
    maxAppVersion: "3.9.9",                // Maximum SiYuan version (inclusive)
    unavailableReason: () => (!isSyncOn() ? "Enable SiYuan sync first" : null), // Custom hook
    settings: [{kind: "switch", key: "enabled", title: "Enabled", default: false}],
});
```

## 5. Full Developer Configuration & Live Hot-Update APIs

### 5.1 Initialization Options (`SettingsPanelOptions`)

| Option | Default | Description |
| --- | --- | --- |
| `title` | `plugin.displayName \|\| plugin.name` | Dialog title (plain text or i18n key) |
| `categories` | `[]` | Category tab list; omit or pass empty array for no-category single-page mode |
| `hideSingleTab` | `false` | Hide tab navigation when only 1 non-empty category remains |
| `layout` | `"tabs"` | Layout mode: `"tabs"` or `"flat"` |
| `windowMode` | `"follow"` | Open mode: `"follow"` (follow SiYuan setting) / `"window"` / `"dialog"` |
| `windowDialogTimeoutMs` / `windowDialogPollMs` | `30000` / `50` | Timeout and polling interval (ms) while waiting for a detached window dialog |
| `desktopLayout` | `{ maxWidth: 900, minWidth: 280, narrowBreakpoint: 750, narrowGutter: 24, wideGutter: 48, viewportPollMs: 250 }` | Desktop dialog width sizing and viewport polling interval (`0` disables polling) |
| `mobile.newTabBar` | `true` | Enable the new mobile tab bar (content-sized tabs, wider edge fade, quick-scroll arrows) |
| `mobile.swipeToSwitch` | `true` | Enable horizontal swipe-to-switch panes when `mobile.newTabBar` is active |
| `mobile.preventInputAutoFocus` | `true` | Suppress programmatic input focus during mobile open to avoid popping the soft keyboard |
| `search` | `true` | `boolean` or `{ enabled, placeholder, clearable, backdropBlur, shortcuts: { find, slash, escape }, locales }` |
| `collapse` | `{ mode: "expanded", animate: true, autoExpandOnEnable: true, persist: true, storageName: "collapse-state", verifyWrite: true }` | Collapse mode, animation, auto-expand on enable, and persistence config |
| `unavailable` | `{ show: false, loadStoredConfig: true }` | Show unavailable items grayed out and lazily preview stored disk values |
| `rememberTab` | `{ enabled: true, storageName: "panel-state", verifyWrite: true }` | Persist and restore the last active category tab |
| `editing` | `{ debounceMs: 400, readonlyGuard: true, readonlyNotice: true }` | Input debounce delay and readonly/publish mode protection |
| `preheatLayer` | `true` | Preheat GPU layer before dialog entry to prevent mobile flicker |
| `i18n` | Auto-matched from `window.siyuan.config.lang` (fallback `en`) | `{ locale, locales, resolver, messages }` locale override, on-demand locale dictionaries, custom resolver, and partial message overrides |
| `style` | `{ classPrefix: "siyuan-settings-panel", scopeId: plugin.name, injectCss: true, customCss: "", vars: {}, className: "", dialogClassName: "" }` | Class prefix, multi-plugin scope ID, auto CSS injection, `--psp-*` CSS variable overrides, extra CSS, and custom root/dialog classes |
| `richText` | `true` | Enable safe display rich-text rendering for `description`s and `note` blocks (unless a `note` sets `format: "plain"`) |
| `disableTextSelection` | `false` | Disable accidental text selection inside the panel (inputs, textareas, and editable fields stay selectable) |
| `logger` / `onError` / `onChange` | — | Custom instance-scoped logger (plugins manage verbose logging themselves; errors still log by default), error callback, and persisted change hook |
| `onOpen` / `onClose` / `onRender` / `onTabChange` | — | Lifecycle & extension hooks invoked when the panel opens, closes, finishes rendering, or switches tabs |

### 5.2 Live Runtime Hot-Update Methods

All methods below take effect immediately while the panel is open (flushing pending debounced edits before any relayout):

- `panel.setLayout("tabs" | "flat")`
- `panel.setWindowMode("follow" | "window" | "dialog")` (takes effect on next open)
- `panel.setSearchEnabled(boolean)`
- `panel.setCollapseMode("disabled" | "expanded" | "collapsed")`
- `panel.setMobileNewTabBar(boolean)`
- `panel.setDisableTextSelection(boolean)`
- `panel.setShowUnavailable(boolean)`
- `panel.setAllCollapsed(collapsed, excludeIds?)`
- `panel.setItems(items)` / `panel.setCategories(categories)`
- `panel.refresh()` (flushes pending edits and re-renders the open panel)
- `panel.updateConfig(partialConfig)` (batch hot-update)
- `panel.activateTab(categoryId)` / `panel.showMessage(text, timeout?, type?)`
- `panel.openDialog(options)` / `panel.openMobileSheetDialog(options)` / `panel.openInputDialog(options)` / `panel.confirm(...)` (automatically open in the panel's window, including detached settings windows)

> `search.backdropBlur` is hot-updatable via `panel.updateConfig({ search: { backdropBlur: true } })`; patching `search` without `enabled` preserves the current search toggle state.

## 6. Exposing Panel-Self Settings to End Users

To expose any subset of panel-self controls (search, collapse, layout, window mode, mobile new tab bar, show unavailable settings, disable text selection) to end users, use the built-in preset factory (note that the preset's default `collapse` mode is `"collapsed"`):

```ts
import {createPanelSettingsItems} from "@wmy2981/plugin-settings-panel-siyuan";

const builtin = createPanelSettingsItems({
    category: "plugin",
    include: ["search", "collapse", "layout", "windowMode", "mobileNewTabBar", "showUnavailable", "disableTextSelection"],
    defaults: {
        search: true,
        collapse: "collapsed",
        layout: "tabs",
        windowMode: "follow",
    },
});

const allItems = [...myItems, ...builtin.items];
await store.load(allItems);

const panel = new SettingsPanel({plugin: this, store, categories, items: allItems});
const unbind = builtin.bind(panel, store); // Syncs initial values and hot-updates the panel on change
```

> All built-in preset copy is covered across the 23 on-demand locale subpaths (main entry bundles `en` only); pass the needed locales via `i18n.locales` and use `i18n.messages` to override individual strings if needed.

> `search.backdropBlur` is intentionally not exposed by `createPanelSettingsItems()` because it is a developer-side visual option. To offer an end-user switch, add your own field and forward changes through `panel.updateConfig({ search: { backdropBlur } })` (the example plugin does this).

## 7. Internationalization & Cross-Language Search

1. **Resolution priority**: `i18n.messages` overrides -> `i18n.resolver(key)` -> `plugin.i18n[key]` -> on-demand `i18n.locales[locale][key]` -> built-in `en` fallback -> raw string fallback. Developers can freely mix plain text and i18n keys.
2. **On-demand built-in locales**: The main entry bundles only `en` to keep plugin bundles small. Import other locales on demand from `@wmy2981/plugin-settings-panel-siyuan/locales/<code>` and pass them via `i18n.locales` (or import all 23 as `BUILTIN_LOCALES` from `@wmy2981/plugin-settings-panel-siyuan/locales`):
   ```ts
   import zhCN from "@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN";

   new SettingsPanel({
       plugin: this,
       store,
       items,
       i18n: {
           locales: {"zh-CN": zhCN},
       },
   });
   ```
3. **Cross-language search**: Pass static locale dictionaries (e.g., `en.json`, `zh-CN.json`) via `search.locales` so users can search English keywords while viewing the Chinese UI (and vice versa):
   ```ts
   import enLocale from "./i18n/en.json";
   import zhCNLocale from "./i18n/zh-CN.json";

   new SettingsPanel({
       plugin: this,
       store,
       categories,
       items,
       search: {
           enabled: true,
           placeholder: "Search...", // Optional custom placeholder (supports i18n key or plain text)
           locales: [enLocale, zhCNLocale],
       },
   });
   ```
4. **Desktop search bar backdrop blur (opt-in)**: Set `search.backdropBlur: true` to float the search bar above scrolling content with a single-layer `backdrop-filter` + `mask-image` fade. It defaults to `false` and is ignored on mobile; desktop dialogs and Electron detached settings windows are both supported. Toggle it live with `panel.updateConfig({ search: { backdropBlur: true } })`. The tint color defaults to `var(--b3-theme-surface, Canvas)`, matching the SiYuan dialog/settings-window background dynamically across themes. Override the visual tokens via `style.vars`:
   ```ts
   new SettingsPanel({
       plugin: this,
       store,
       items,
       search: {
           backdropBlur: true,
       },
       style: {
           vars: {
               "--psp-search-blur-radius": "8px",
               "--psp-search-blur-bg": "var(--b3-theme-surface)",
               "--psp-search-blur-fade-height": "14px",
           },
       },
   });
   ```
   When `prefers-reduced-transparency: reduce` is active or `backdrop-filter` is unsupported, the backdrop automatically falls back to a plain background gradient.

## 8. Auxiliary Utilities

Beyond the panel itself, this package exports host helpers commonly used in action rows (inside action `onClick(ctx)` callbacks, prefer `ctx.openDialog` / `ctx.confirm` / `ctx.openMobileSheetDialog` / `ctx.openInputDialog` so modals always open inside an independent settings window rather than the main window):

- `preheatDialogLayer(dialog, classPrefix?)`: Call synchronously right after creating a custom `Dialog` to prevent mobile layer-teardown flicker.
- `openExternalLink(href, event?)`: Emits `open-link` across loaded plugins before opening an external URL.
- `showMessageInDocument(doc, text, timeout?, type?)`: Displays a toast inside the specified document's window.
- `openDialogInDocument(target, options)` / `openMobileSheetDialogInDocument(target, options)` / `openInputDialogInDocument(target, options)` / `confirmInDocument(target, ...)`: Opens SiYuan modals inside the target dialog/document's window. On mobile, all of these (as well as `SettingsPanel.show()`, controlled via `mobile.sheet`) automatically prefer SiYuan's official mobile bottom sheet API (`openMobileSheetDialog`, `openInputDialog({mobileSheet: true})`, `confirm({mobileSheet: true})`) and fall back to `Dialog` / `Setting` on older SiYuan hosts.
- `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`: Registers/unregisters both toast and modal bridges for independent settings windows (backward-compatible with `registerWindowShowMessage()` / `unregisterWindowShowMessage()`).
- `renderRichBlock(text, options?)` / `renderRichInline(text, options?)` / `stripRichText(text, options?)` / `escapeHtml(value)` / `isSafeLinkHref(raw)` / `isSafeImageSrc(raw)`: Safe display rich-text rendering and URL/image protocol validation helpers.
- `fetchSiYuanNotebooks` / `fetchSiYuanDocsByPath` / `searchSiYuanDocs` / `fetchSiYuanTags` / `resolveSiYuanDocHPath` / `scanDocumentIconSymbols` / `BUILTIN_EMOJI_GROUPS` / `readBrowserFile` / `matchesFileAccept` / `formatFileSize` / `downloadStoredFile`: Pure-browser helpers for SiYuan entity querying, SVG symbol / Emoji scanning, and local file reading/exporting.
- `parseColor` / `formatColor` / `normalizeColorForField` / `withColorAlpha` / `colorToAlpha` / `colorToCss` / `normalizeRangeValue` / `updateRangeThumb` / `shiftRangeTrack` / `resolveRangeTicks`: Pure-logic helpers for multi-format alpha color conversion (`hex`/`hexa`/`rgba`/`hsla`) and dual-thumb range constraints.

## 9. Troubleshooting

1. **Independent settings window opens unstyled, or toasts / modals appear in the main window**:
   - Check that `style.injectCss` was not set to `false`.
   - Ensure `plugin.json` declares `"settingsWindow": true` and `registerSettingsWindowBridge()` (or `registerWindowShowMessage()`) is called in `onload()`.
   - Inside action button callbacks, use `ctx.openDialog` / `ctx.confirm` / `ctx.openInputDialog` / `ctx.openMobileSheetDialog` (or `panel.*` / `*InDocument` helpers) instead of calling `new Dialog` / `confirm` directly from the main window's `siyuan` module.
2. **Two plugins using this package interfere with each other's styles**:
   - Isolation is enabled automatically via `[data-psp-scope]` derived from `plugin.name`. If you create multiple differently styled `SettingsPanel` instances inside the same plugin, pass distinct `style.scopeId` values.
3. **Editing a control immediately reports an error and reverts**:
   - `verifyWrite: true` is enabled by default. A revert means `saveData` returned a non-zero code or the read-back value differed from what was written (e.g., readonly/publish workspace, permission error, or a custom adapter that did not persist).
4. **Custom dialogs opened from action rows stay open after plugin reload**:
   - Register a cleanup callback via `ctx.onUnload(() => dialog.destroy())` inside the button's `onClick(ctx)` so `panel.dispose()` cleans them up on `onunload()`.
