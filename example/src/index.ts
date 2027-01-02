import {Plugin, getFrontend} from "siyuan";
import {
    createPanelSettingsItems,
    defineFieldItem,
    defineGroupItem,
    escapeHtml,
    openExternalLink,
    registerSettingsWindowBridge,
    SettingsPanel,
    SingleFileConfigStore,
    unregisterSettingsWindowBridge,
    type ItemConfig,
    type PanelCategory,
    type SettingOption,
    type SettingsItemInput,
} from "@wmy2981/plugin-settings-panel-siyuan";
import zhCN from "@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN";
import enLocale from "./i18n/en.json";
import zhCNLocale from "./i18n/zh-CN.json";

const PLUGIN_VERSION = __PLUGIN_VERSION__;
const REPO_URL = "https://github.com/wmy2981/plugin-settings-panel-siyuan";

const DEMO_PANEL_CUSTOM_CSS = `
.demo-psp-custom-counter {
    display: inline-flex;
    align-items: center;
    gap: 8px;
}
.demo-psp-custom-counter > .b3-button {
    min-width: 28px;
    height: 28px;
    padding: 0 8px;
    box-sizing: border-box;
}
.demo-psp-custom-count {
    display: inline-block;
    min-width: 32px;
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
}
`;

const CATEGORIES: PanelCategory[] = [
    {id: "basic", label: "catBasic", icon: "iconSettings"},
    {id: "controls", label: "catControls", icon: "iconTheme"},
    {id: "pickers", label: "catPickers", icon: "iconCalendar"},
    {id: "advanced", label: "catAdvanced", icon: "iconDatabase"},
    {id: "issue6", label: "catIssue6", icon: "iconSparkles"},
    {id: "panel", label: "catPanel", icon: "iconPlugin"},
];

interface SiYuanNotebookLike {
    id?: string;
    name?: string;
    closed?: boolean;
}

export default class SettingsPanelDemoPlugin extends Plugin {
    declare i18n: Record<string, string>;

    private store?: SingleFileConfigStore;
    private panel?: SettingsPanel;
    private unbindBuiltin?: () => void;
    private unbindSearchBlur?: () => void;
    private statusBarEl?: HTMLElement;
    private isSettingsWindow = false;
    private isReadonly = false;
    private previewAccentColor: string | null = null;

    async onload(): Promise<void> {
        registerSettingsWindowBridge();

        this.isSettingsWindow = document.body.classList.contains("body--settings");
        const siyuanGlobal = (window as unknown as {
            siyuan?: {config?: {readonly?: boolean}; isPublish?: boolean};
        }).siyuan;
        this.isReadonly = Boolean(siyuanGlobal?.config?.readonly || siyuanGlobal?.isPublish);

        const builtin = createPanelSettingsItems({
            category: "panel",
            include: [
                "search",
                "collapse",
                "layout",
                "windowMode",
                "mobileNewTabBar",
                "showUnavailable",
                "disableTextSelection",
            ],
            defaults: {
                search: true,
                collapse: "expanded",
                layout: "tabs",
                windowMode: "follow",
                mobileNewTabBar: true,
                showUnavailable: true,
                disableTextSelection: false,
            },
        });

        const items: SettingsItemInput[] = [
            ...this.createDemoItems(),
            ...builtin.items,
        ];

        this.store = new SingleFileConfigStore(this, {
            storageName: "settings",
            verifyWrite: true,
        });
        await this.store.load(items);
        const searchBackdropBlur = this.store.get("search-backdrop-blur").enabled === true;

        this.panel = new SettingsPanel({
            plugin: this,
            store: this.store,
            title: "pluginTitle",
            categories: CATEGORIES,
            items,
            layout: "tabs",
            windowMode: "follow",
            style: {
                customCss: DEMO_PANEL_CUSTOM_CSS,
            },
            i18n: {
                locales: {
                    "zh-CN": zhCN,
                },
            },
            search: {
                enabled: true,
                backdropBlur: searchBackdropBlur,
                locales: [enLocale, zhCNLocale],
            },
            collapse: {
                mode: "expanded",
                animate: true,
                autoExpandOnEnable: true,
                persist: true,
            },
            rememberTab: true,
            editing: {
                debounceMs: 350,
                readonlyGuard: true,
                readonlyNotice: true,
            },
            onChange: (itemId, config) => {
                this.handleConfigChange(itemId, config);
            },
        });

        this.unbindBuiltin = builtin.bind(this.panel, this.store);
        this.unbindSearchBlur = this.store.subscribe("search-backdrop-blur", () => {
            this.panel?.updateConfig({
                search: {backdropBlur: this.store?.get("search-backdrop-blur").enabled === true},
            });
        });

        if (!this.isSettingsWindow && !this.isReadonly) {
            this.initMainWindowUI();
            this.syncLivePreview();
        }
    }

    openSetting(): void {
        this.panel?.open();
    }

    onunload(): void {
        unregisterSettingsWindowBridge();
        this.unbindBuiltin?.();
        this.unbindBuiltin = undefined;
        this.unbindSearchBlur?.();
        this.unbindSearchBlur = undefined;
        this.panel?.dispose();
        this.panel = undefined;
        this.store?.dispose();
        this.store = undefined;
        this.statusBarEl?.remove();
        this.statusBarEl = undefined;
        document.documentElement.style.removeProperty("--demo-psp-accent");
    }

    private t(key: string, vars?: Record<string, string | number>): string {
        let text = this.i18n?.[key]
            ?? enLocale[key as keyof typeof enLocale]
            ?? zhCNLocale[key as keyof typeof zhCNLocale]
            ?? key;
        if (vars) {
            for (const [k, v] of Object.entries(vars)) {
                text = text.replaceAll(`{${k}}`, String(v));
            }
        }
        return text;
    }

    private getNotebookOptions(): SettingOption[] {
        const base: SettingOption[] = [{value: "", label: "notebookNone"}];
        const notebooks = (window as unknown as {
            siyuan?: {notebooks?: SiYuanNotebookLike[]};
        }).siyuan?.notebooks;
        if (Array.isArray(notebooks)) {
            for (const nb of notebooks) {
                if (nb?.id && nb?.name && !nb.closed) {
                    base.push({value: nb.id, label: nb.name, group: "groupNotebooksWorkspace"});
                }
            }
        }
        return base;
    }

    private getAsyncModelOptions(): Promise<Array<{value: string; label: string; group?: string; description?: string;}>> {
        return new Promise((resolve) => {
            window.setTimeout(() => {
                resolve([
                    {value: "gpt-4o", label: "GPT-4o", group: "OpenAI", description: "modelDescFast"},
                    {value: "o3-mini", label: "o3-mini", group: "OpenAI", description: "modelDescReason"},
                    {value: "claude-3.7-sonnet", label: "Claude 3.7 Sonnet", group: "Anthropic", description: "modelDescCoding"},
                    {value: "gemini-2.5-pro", label: "Gemini 2.5 Pro", group: "Google", description: "modelDescLong"},
                ]);
            }, 180);
        });
    }

    private createDemoItems(): SettingsItemInput[] {
        return [
            // 9. Rich text note with Callout, placeholders, and external link action
            defineFieldItem({
                id: "about-demo",
                category: "basic",
                field: {
                    kind: "note",
                    key: "about",
                    text: "aboutNoteText",
                    values: {
                        version: PLUGIN_VERSION,
                        repo: REPO_URL,
                    },
                    labels: {
                        repo: "wmy2981/plugin-settings-panel-siyuan",
                    },
                    actions: [
                        {
                            key: "openRepo",
                            label: "aboutOpenRepo",
                            appearance: "block",
                            tone: "primary",
                            icon: "iconGithub",
                            onClick: () => {
                                openExternalLink(REPO_URL);
                            },
                        },
                    ],
                },
            }),
            // 1. Basic controls (group item: switch hoisted to main row + text, number, textarea, select)
            defineGroupItem({
                id: "status-banner",
                category: "basic",
                title: "groupBannerTitle",
                description: "groupBannerDesc",
                settings: [
                    {
                        kind: "switch",
                        key: "enabled",
                        title: "fieldEnabled",
                        description: "fieldEnabledDesc",
                        default: true,
                    },
                    {
                        kind: "text",
                        key: "label",
                        title: "fieldLabel",
                        description: "fieldLabelDesc",
                        placeholder: "fieldLabelPlaceholder",
                        default: "Sample",
                    },
                    {
                        kind: "number",
                        key: "intervalSec",
                        title: "fieldRefreshSec",
                        description: "fieldRefreshSecDesc",
                        default: 30,
                        min: 5,
                        max: 3600,
                        step: 5,
                        unit: "s",
                    },
                    {
                        kind: "textarea",
                        key: "template",
                        title: "fieldNoteTemplate",
                        description: "fieldNoteTemplateDesc",
                        placeholder: "fieldNoteTemplatePlaceholder",
                        rows: 3,
                        default: "",
                    },
                    {
                        kind: "select",
                        key: "notebookId",
                        title: "fieldTargetNotebook",
                        description: "fieldTargetNotebookDesc",
                        default: "",
                        optionsProvider: () => this.getNotebookOptions(),
                    },
                ],
            }),

            // 1.5 Code syntax highlight showcase (host window.hljs: horizontal scroll + soft wrap + readonly fenced block)
            defineGroupItem({
                id: "code-highlight-demo",
                category: "basic",
                title: "groupCodeHighlightTitle",
                description: "groupCodeHighlightDesc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "textarea",
                        key: "cssSnippet",
                        title: "fieldCodeCss",
                        description: "fieldCodeCssDesc",
                        placeholder: "fieldCodeCssPlaceholder",
                        rows: 6,
                        highlight: {
                            language: "css",
                            wrap: false,
                            tabSize: 2,
                        },
                        default: "/* Zero-dependency SiYuan host window.hljs highlight (wrap: false) */\n.demo-banner {\n  color: var(--b3-theme-primary);\n  background: var(--b3-theme-surface);\n  border: 1px solid var(--b3-border-color);\n  border-radius: var(--b3-border-radius, 6px);\n}\n",
                    },
                    {
                        kind: "textarea",
                        key: "jsonSnippet",
                        title: "fieldCodeJson",
                        description: "fieldCodeJsonDesc",
                        placeholder: "fieldCodeJsonPlaceholder",
                        rows: 6,
                        copyable: true,
                        clearable: true,
                        validate: (raw) => {
                            if (!raw.trim()) {
                                return null;
                            }
                            try {
                                JSON.parse(raw);
                                return null;
                            } catch {
                                return "validateInvalidJson";
                            }
                        },
                        highlight: {
                            language: "json",
                            wrap: true,
                            tabSize: 2,
                        },
                        default: "{\n  \"theme\": \"follow-siyuan\",\n  \"description\": \"Supports soft-wrap alignment, CJK IME composition, and automatic plain-text fallback above maxLength.\",\n  \"features\": [\"window.hljs\", \"detached-window\", \"reduced-motion\"]\n}\n",
                    },
                    {
                        kind: "note",
                        key: "codeBlockPreview",
                        text: "noteCodeBlockPreview",
                    },
                ],
            }),

            // 2. Standalone field item (defineFieldItem) with inline URL validation, copy & clear
            defineFieldItem({
                id: "service-endpoint",
                category: "basic",
                field: {
                    kind: "text",
                    key: "url",
                    title: "fieldEndpointTitle",
                    description: "fieldEndpointDesc",
                    placeholder: "fieldEndpointPlaceholder",
                    copyable: true,
                    clearable: true,
                    monospace: true,
                    validate: (val) => (!val.trim() || /^https?:\/\/.+/.test(val.trim()) ? null : "validateInvalidUrl"),
                    default: "https://api.example.com/v1",
                },
            }),

            // 2.5 High-frequency P0 controls: password, tags, hotkey, grouped/async select, combobox, kv-list
            defineGroupItem({
                id: "p0-controls-demo",
                category: "basic",
                title: "groupP0Title",
                description: "groupP0Desc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "password",
                        key: "apiKey",
                        title: "fieldApiKey",
                        description: "fieldApiKeyDesc",
                        placeholder: "fieldApiKeyPlaceholder",
                        default: "sk-demo-000000",
                        clearable: true,
                        validate: (val) => (!val || val.startsWith("sk-") ? null : "validateApiKeyPrefix"),
                    },
                    {
                        kind: "hotkey",
                        key: "quickHotkey",
                        title: "fieldQuickHotkey",
                        description: "fieldQuickHotkeyDesc",
                        default: "⌥⇧P",
                        clearable: true,
                    },
                    {
                        kind: "tags",
                        key: "ignoreDomains",
                        title: "fieldIgnoreTags",
                        description: "fieldIgnoreTagsDesc",
                        placeholder: "fieldIgnoreTagsPlaceholder",
                        default: ["localhost", "example.com"],
                        clearable: true,
                        addOnBlur: true,
                        maxItems: 10,
                    },
                    {
                        kind: "select",
                        key: "groupedSelect",
                        title: "fieldGroupedSelect",
                        description: "fieldGroupedSelectDesc",
                        default: "gpt-4o",
                        optionsProvider: () => this.getAsyncModelOptions(),
                    },
                    {
                        kind: "combobox",
                        key: "primaryModel",
                        title: "fieldPrimaryModel",
                        description: "fieldPrimaryModelDesc",
                        placeholder: "fieldPrimaryModelPlaceholder",
                        default: "gpt-4o",
                        allowCustom: true,
                        clearable: true,
                        searchClearable: true,
                        optionsProvider: () => this.getAsyncModelOptions(),
                    },
                    {
                        kind: "combobox",
                        key: "fallbackModels",
                        title: "fieldFallbackModels",
                        description: "fieldFallbackModelsDesc",
                        multiple: true,
                        allowCustom: true,
                        clearable: true,
                        maxMenuHeight: 220,
                        maxItems: 3,
                        default: ["claude-3.7-sonnet", "gemini-2.5-pro"],
                        optionsProvider: () => this.getAsyncModelOptions(),
                    },
                    {
                        kind: "kv-list",
                        key: "customHeaders",
                        title: "fieldCustomHeaders",
                        description: "fieldCustomHeadersDesc",
                        keyLabel: "kvHeaderName",
                        valueLabel: "kvHeaderValue",
                        keyPlaceholder: "X-Custom-Header",
                        valuePlaceholder: "value",
                        enableToggle: true,
                        sortable: true,
                        confirmDelete: true,
                        default: [
                            {key: "X-Client", value: "SiYuan-Settings-Demo", enabled: true},
                            {key: "Accept-Language", value: "zh-CN", enabled: true},
                        ],
                    },
                ],
            }),

            // 3. Interactive controls: slider, stepper, segmented, chips, wheel
            defineGroupItem({
                id: "appearance-controls",
                category: "controls",
                title: "groupVisualTitle",
                description: "groupVisualDesc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "slider",
                        key: "opacity",
                        title: "fieldOpacity",
                        description: "fieldOpacityDesc",
                        default: 95,
                        min: 40,
                        max: 100,
                        step: 5,
                        unit: "%",
                        showValue: true,
                    },
                    {
                        kind: "slider",
                        key: "nativeOpacity",
                        title: "fieldNativeOpacity",
                        description: "fieldNativeOpacityDesc",
                        default: 80,
                        min: 40,
                        max: 100,
                        step: 5,
                        unit: "%",
                        appearance: "native",
                        showValue: true,
                    },
                    {
                        kind: "stepper",
                        key: "edgeOffset",
                        title: "fieldOffset",
                        description: "fieldOffsetDesc",
                        default: 16,
                        min: 8,
                        max: 48,
                        step: 4,
                        unit: "px",
                    },
                    {
                        kind: "segmented",
                        key: "renderMode",
                        title: "fieldRenderMode",
                        description: "fieldRenderModeDesc",
                        default: "native",
                        layout: "block",
                        options: [
                            {value: "native", label: "modeNative", icon: "iconLayout"},
                            {value: "compact", label: "modeCompact", icon: "iconCode"},
                            {value: "focus", label: "modeFocus", icon: "iconSparkles"},
                        ],
                    },
                    {
                        kind: "chips",
                        key: "scenes",
                        title: "fieldScenes",
                        description: "fieldScenesDesc",
                        default: ["desktop", "dock"],
                        min: 0,
                        max: 3,
                        options: [
                            {value: "desktop", label: "sceneDesktop", icon: "iconLayout"},
                            {value: "mobile", label: "sceneMobile", icon: "iconPhone"},
                            {value: "dock", label: "sceneDock", icon: "iconDock"},
                            {value: "window", label: "sceneFloating", icon: "iconOpenWindow"},
                        ],
                    },
                    {
                        kind: "wheel",
                        key: "cadence",
                        title: "fieldCadence",
                        description: "fieldCadenceDesc",
                        default: "15m",
                        visibleItems: 3,
                        itemHeight: 28,
                        options: [
                            {value: "5m", label: "cadence5m"},
                            {value: "15m", label: "cadence15m"},
                            {value: "30m", label: "cadence30m"},
                            {value: "60m", label: "cadence60m"},
                            {value: "manual", label: "cadenceManual"},
                        ],
                    },
                ],
            }),

            // 4. Date & Color pickers
            defineGroupItem({
                id: "pickers-group",
                category: "pickers",
                title: "groupPickerTitle",
                description: "groupPickerDesc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "date",
                        key: "startDate",
                        title: "fieldStartDate",
                        description: "fieldStartDateDesc",
                        mode: "date",
                        clearable: true,
                        default: "",
                    },
                    {
                        kind: "date",
                        key: "reminderTime",
                        title: "fieldReminderTime",
                        description: "fieldReminderTimeDesc",
                        mode: "time",
                        default: "09:00",
                    },
                    {
                        kind: "color",
                        key: "accentColor",
                        title: "fieldAccentColor",
                        description: "fieldAccentColorDesc",
                        default: "#3575f0",
                        clearable: true,
                        presets: ["#3575f0", "#2e9e5b", "#e05252", "#d97706", "#7c3aed"],
                        onPreview: (hex) => {
                            this.previewAccentColor = hex || null;
                            this.syncLivePreview();
                        },
                        onPreviewEnd: () => {
                            this.previewAccentColor = null;
                            this.syncLivePreview();
                        },
                    },
                    {
                        kind: "color",
                        key: "overlayColor",
                        title: "fieldAlphaColor",
                        description: "fieldAlphaColorDesc",
                        default: "rgba(53, 117, 240, 0.45)",
                        alpha: true,
                        format: "rgba",
                        alphaStep: 0.05,
                        showAlphaSlider: true,
                        showAlphaPercent: true,
                        clearable: true,
                        presets: [
                            "rgba(53, 117, 240, 0.45)",
                            "rgba(46, 158, 91, 0.55)",
                            "rgba(224, 82, 82, 0.65)",
                            "rgba(217, 119, 6, 0.35)",
                            "rgba(124, 58, 237, 0.8)",
                        ],
                    },
                ],
            }),

            // 5.2. P2 controls demo (radio with descriptions, dual-thumb range, heading, divider, status)
            defineGroupItem({
                id: "p2-controls-demo",
                category: "controls",
                title: "groupP2Title",
                description: "groupP2Desc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "heading",
                        key: "p2Heading",
                        title: "fieldP2HeadingTitle",
                        description: "fieldP2HeadingDesc",
                        level: 2,
                        icon: "iconSparkles",
                        badge: "fieldP2HeadingBadge",
                        badgeTone: "info",
                        divider: true,
                        actions: [
                            {
                                key: "p2HeadingPing",
                                label: "fieldP2HeadingAction",
                                appearance: "outline",
                                onClick: (ctx) => {
                                    ctx.showMessage(ctx.i18n("msgP2HeadingClicked"));
                                },
                            },
                        ],
                    },
                    {
                        kind: "radio",
                        key: "sampleRadio",
                        title: "fieldRadioDemo",
                        description: "fieldRadioDemoDesc",
                        default: "option-a",
                        appearance: "card",
                        direction: "grid",
                        columns: 2,
                        showIndicator: true,
                        showDescription: true,
                        allowDeselect: false,
                        options: [
                            {
                                value: "option-a",
                                label: "radioOptA",
                                description: "radioOptADesc",
                                badge: "radioBadgeExample",
                                icon: "iconSparkles",
                            },
                            {
                                value: "option-b",
                                label: "radioOptB",
                                description: "radioOptBDesc",
                                icon: "iconRefresh",
                            },
                            {
                                value: "option-c",
                                label: "radioOptC",
                                description: "radioOptCDesc",
                                icon: "iconEdit",
                            },
                            {
                                value: "option-disabled",
                                label: "radioOptDisabled",
                                description: "radioOptDisabledDesc",
                                disabled: true,
                            },
                        ],
                    },
                    {
                        kind: "range",
                        key: "sampleRange",
                        title: "fieldRangeDemo",
                        description: "fieldRangeDemoDesc",
                        default: [20, 80],
                        min: 0,
                        max: 100,
                        step: 5,
                        minGap: 10,
                        pushable: true,
                        draggableTrack: true,
                        showValue: true,
                        showInputs: true,
                        showTicks: true,
                        tickCount: 5,
                        unit: "%",
                    },
                    {
                        kind: "divider",
                        key: "p2Divider",
                        label: "fieldP2DividerLabel",
                        labelAlign: "center",
                        variant: "dashed",
                        spacing: "normal",
                    },
                    {
                        kind: "status",
                        key: "sampleAsyncStatus",
                        title: "fieldStatusAsyncDemo",
                        description: "fieldStatusAsyncDemoDesc",
                        tone: "success",
                        pulse: true,
                        copyable: true,
                        refreshable: true,
                        statusProvider: async () => {
                            const sampleNo = 10 + Math.floor(Math.random() * 90);
                            const progress = 35 + Math.floor(Math.random() * 60);
                            return {
                                value: this.t("statusDemoValue", {n: sampleNo}),
                                detail: this.t("statusDemoDetail", {pct: progress}),
                                tone: "success",
                                badge: "statusBadgeDemo",
                                progress,
                                progressMax: 100,
                                copyText: `demo-status sample=${sampleNo} progress=${progress}%`,
                            };
                        },
                        actions: [
                            {
                                key: "statusSampleAction",
                                label: "fieldStatusAction",
                                appearance: "outline",
                                onClick: (ctx) => {
                                    ctx.showMessage(ctx.i18n("msgP2StatusAction"));
                                },
                            },
                        ],
                    },
                    {
                        kind: "status",
                        key: "sampleStaticStatus",
                        title: "fieldStatusStaticDemo",
                        description: "fieldStatusStaticDemoDesc",
                        value: "sample-value-01",
                        tone: "info",
                        badge: "statusBadgeStatic",
                        monospace: true,
                        copyable: true,
                        layout: "row",
                    },
                ],
            }),

            // 5.5. P1 SiYuan ecosystem controls (entity: notebook/document/tag, icon/emoji, local file)
            defineGroupItem({
                id: "p1-ecosystem",
                category: "pickers",
                title: "groupP1Title",
                description: "groupP1Desc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "entity",
                        key: "archiveNotebook",
                        title: "fieldEntityNotebook",
                        description: "fieldEntityNotebookDesc",
                        entityType: "notebook",
                        default: "",
                        includeClosed: true,
                        showIcon: true,
                        showId: true,
                        showRefresh: true,
                        clearable: true,
                    },
                    {
                        kind: "entity",
                        key: "templateDoc",
                        title: "fieldEntityDocument",
                        description: "fieldEntityDocumentDesc",
                        entityType: "document",
                        default: "",
                        browseMode: "both",
                        maxDepth: 4,
                        maxListCount: 64,
                        searchLimit: 25,
                        searchDebounceMs: 200,
                        showPath: true,
                        clearable: true,
                    },
                    {
                        kind: "entity",
                        key: "filterTags",
                        title: "fieldEntityTags",
                        description: "fieldEntityTagsDesc",
                        entityType: "tag",
                        default: [],
                        multiple: true,
                        maxItems: 5,
                        showTagCount: true,
                        allowManualInput: true,
                        clearable: true,
                    },
                    {
                        kind: "icon",
                        key: "badgeIcon",
                        title: "fieldIconPicker",
                        description: "fieldIconPickerDesc",
                        default: "iconSparkles",
                        mode: "both",
                        presets: ["iconSparkles", "iconSettings", "🚀", "📚", "✨"],
                        allowCustom: true,
                        clearable: true,
                        columns: 8,
                        previewSize: 18,
                    },
                    {
                        kind: "file",
                        key: "styleFile",
                        title: "fieldFileText",
                        description: "fieldFileTextDesc",
                        default: "",
                        accept: ".css,.txt,text/css",
                        readAs: "text",
                        maxSizeBytes: 65536,
                        copyable: true,
                        downloadable: true,
                        clearable: true,
                    },
                    {
                        kind: "file",
                        key: "brandImage",
                        title: "fieldFileImage",
                        description: "fieldFileImageDesc",
                        default: null,
                        valueFormat: "object",
                        readAs: "dataURL",
                        accept: "image/png,image/jpeg,image/webp,image/gif",
                        maxSizeBytes: 512 * 1024,
                        dragDrop: true,
                        showPreview: true,
                        clearable: true,
                        layout: "block",
                    },
                    {
                        kind: "file",
                        key: "importConfigFile",
                        title: "fieldFileImportJson",
                        description: "fieldFileImportJsonDesc",
                        persist: false,
                        readAs: "json",
                        accept: ".json,application/json",
                        buttonLabel: "btnImportLabel",
                        onSelect: async (files, ctx) => {
                            const first = files[0];
                            if (!first || !first.content || typeof first.content !== "object" || Array.isArray(first.content)) {
                                ctx.showMessage(ctx.i18n("msgInvalidJson"), 4000, "error");
                                return;
                            }
                            const result = await ctx.importConfigs(first.content as Record<string, unknown>);
                            ctx.showMessage(this.t("msgImported", {
                                applied: result.applied.length,
                                skipped: result.skipped.length,
                            }));
                        },
                    },
                ],
            }),

            // 5. Carousel (selectable + display autoplay)
            defineGroupItem({
                id: "carousel-group",
                category: "pickers",
                title: "groupCarouselTitle",
                description: "groupCarouselDesc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "carousel",
                        key: "themePreset",
                        title: "fieldPresetCarousel",
                        description: "fieldPresetCarouselDesc",
                        default: "native",
                        loop: true,
                        slides: [
                            {
                                value: "native",
                                title: "slideNativeTitle",
                                badge: "slideNativeBadge",
                                icon: "iconTheme",
                                description: "slideNativeDesc",
                            },
                            {
                                value: "warm",
                                title: "slideWarmTitle",
                                badge: "slideWarmBadge",
                                icon: "iconSparkles",
                                description: "slideWarmDesc",
                            },
                            {
                                value: "contrast",
                                title: "slideContrastTitle",
                                icon: "iconEye",
                                description: "slideContrastDesc",
                            },
                        ],
                        onSlideChange: (value, _index, ctx) => {
                            ctx.showMessage(this.t("msgPresetChanged", {value}));
                        },
                    },
                    {
                        kind: "carousel",
                        key: "highlights",
                        title: "fieldTipsCarousel",
                        description: "fieldTipsCarouselDesc",
                        loop: true,
                        autoplay: true,
                        autoplayMs: 4500,
                        slides: [
                            {
                                value: "tip-search",
                                title: "tip1Title",
                                icon: "iconSearch",
                                description: "tip1Desc",
                            },
                            {
                                value: "tip-window",
                                title: "tip2Title",
                                icon: "iconOpenWindow",
                                description: "tip2Desc",
                                action: {
                                    label: "tipActionLabel",
                                    appearance: "outline",
                                    icon: "iconInfo",
                                    onClick: (ctx) => {
                                        ctx.showMessage(ctx.i18n("tipActionToast"));
                                    },
                                },
                            },
                            {
                                value: "tip-verify",
                                title: "tip3Title",
                                iconSvg: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.2 8.4L6.5 11.6L12.8 4.8"/></svg>',
                                description: "tip3Desc",
                            },
                        ],
                    },
                ],
            }),

            // 6. Custom control with normalize + render/update/destroy lifecycle
            defineFieldItem({
                id: "custom-counter",
                category: "pickers",
                field: {
                    kind: "custom",
                    key: "count",
                    title: "fieldCustomTitle",
                    description: "fieldCustomDesc",
                    default: 0,
                    searchText: "custom lifecycle counter 自定义 生命周期 计数器",
                    normalize: (raw) => {
                        const n = Number(raw);
                        return Number.isFinite(n) ? Math.max(0, Math.min(999, Math.trunc(n))) : 0;
                    },
                    render: (ctx) => {
                        const doc = ctx.ownerDocument;
                        const wrap = doc.createElement("div");
                        wrap.className = "demo-psp-custom-counter";

                        const decBtn = doc.createElement("button");
                        decBtn.type = "button";
                        decBtn.className = "b3-button b3-button--outline";
                        decBtn.textContent = "−";

                        const valueEl = doc.createElement("span");
                        valueEl.className = "demo-psp-custom-count";

                        const incBtn = doc.createElement("button");
                        incBtn.type = "button";
                        incBtn.className = "b3-button b3-button--outline";
                        incBtn.textContent = "+";

                        const resetBtn = doc.createElement("button");
                        resetBtn.type = "button";
                        resetBtn.className = "b3-button b3-button--outline";
                        resetBtn.textContent = ctx.actionContext.i18n("customReset");

                        let current = Number(ctx.value) || 0;
                        let isDisabled = ctx.disabled;
                        const sync = (nextVal: unknown, disabled: boolean) => {
                            current = Number(nextVal) || 0;
                            isDisabled = disabled;
                            valueEl.textContent = String(current);
                            decBtn.disabled = disabled || current <= 0;
                            incBtn.disabled = disabled || current >= 999;
                            resetBtn.disabled = disabled || current === 0;
                        };
                        sync(ctx.value, ctx.disabled);

                        const applyNext = (next: number) => {
                            if (isDisabled || next === current) {
                                return;
                            }
                            sync(next, isDisabled);
                            void ctx.setValue(next);
                        };
                        const preventFocusJump = (event: MouseEvent) => {
                            event.preventDefault();
                        };
                        const onDec = () => applyNext(Math.max(0, current - 1));
                        const onInc = () => applyNext(Math.min(999, current + 1));
                        const onReset = () => applyNext(0);

                        decBtn.addEventListener("mousedown", preventFocusJump);
                        incBtn.addEventListener("mousedown", preventFocusJump);
                        resetBtn.addEventListener("mousedown", preventFocusJump);
                        decBtn.addEventListener("click", onDec);
                        incBtn.addEventListener("click", onInc);
                        resetBtn.addEventListener("click", onReset);

                        wrap.append(decBtn, valueEl, incBtn, resetBtn);
                        ctx.container.append(wrap);

                        return {
                            update: (next) => sync(next.value, next.disabled),
                            destroy: () => {
                                decBtn.removeEventListener("mousedown", preventFocusJump);
                                incBtn.removeEventListener("mousedown", preventFocusJump);
                                resetBtn.removeEventListener("mousedown", preventFocusJump);
                                decBtn.removeEventListener("click", onDec);
                                incBtn.removeEventListener("click", onInc);
                                resetBtn.removeEventListener("click", onReset);
                            },
                        };
                    },
                },
            }),

            // 7. Action buttons (export, import, collapse/expand all, reset)
            defineGroupItem({
                id: "config-actions",
                category: "advanced",
                title: "groupActionsTitle",
                description: "groupActionsDesc",
                inlineControl: "none",
                settings: [
                    {
                        kind: "button",
                        key: "export",
                        title: "btnExportTitle",
                        description: "btnExportDesc",
                        label: "btnExportLabel",
                        appearance: "outline",
                        icon: "iconUpload",
                        onClick: async (ctx) => {
                            const exported = await ctx.exportConfigs();
                            const json = JSON.stringify(exported, null, 2);
                            const dialog = ctx.openMobileSheetDialog({
                                title: ctx.i18n("btnExportTitle"),
                                width: "560px",
                                content: `<div class="b3-dialog__content"><textarea class="b3-text-field fn__block" rows="12" readonly style="font-family:var(--b3-font-family-code);resize:vertical;">${escapeHtml(json)}</textarea></div>`,
                            });
                            ctx.onUnload(() => dialog.destroy());
                            ctx.showMessage(this.t("msgExported", {count: Object.keys(exported).length}));
                        },
                    },
                    {
                        kind: "button",
                        key: "import",
                        title: "btnImportTitle",
                        description: "btnImportDesc",
                        label: "btnImportLabel",
                        appearance: "outline",
                        icon: "iconDownload",
                        onClick: (ctx) => {
                            const dialog = ctx.openInputDialog({
                                title: ctx.i18n("btnImportTitle"),
                                value: "",
                                placeholder: '{"status-banner": {"enabled": true}}',
                                mobileSheet: true,
                                awaitConfirm: true,
                                onConfirm: async (raw: string) => {
                                    try {
                                        const parsed = JSON.parse(raw) as unknown;
                                        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                                            throw new Error("Expected JSON object");
                                        }
                                        const result = await ctx.importConfigs(parsed as Record<string, unknown>);
                                        ctx.showMessage(this.t("msgImported", {
                                            applied: result.applied.length,
                                            skipped: result.skipped.length,
                                        }));
                                        return true;
                                    } catch {
                                        ctx.showMessage(ctx.i18n("msgInvalidJson"), 4000, "error");
                                        return false;
                                    }
                                },
                            });
                            ctx.onUnload(() => dialog.destroy());
                        },
                    },
                    {
                        kind: "button",
                        key: "collapseAll",
                        title: "btnCollapseAllTitle",
                        description: "btnCollapseAllDesc",
                        label: "btnCollapseAllLabel",
                        appearance: "outline",
                        onClick: async (ctx) => {
                            const count = await ctx.setAllCollapsed(true);
                            ctx.showMessage(this.t("msgCollapsed", {count}));
                        },
                    },
                    {
                        kind: "button",
                        key: "expandAll",
                        title: "btnExpandAllTitle",
                        description: "btnExpandAllDesc",
                        label: "btnExpandAllLabel",
                        appearance: "outline",
                        onClick: async (ctx) => {
                            const count = await ctx.setAllCollapsed(false);
                            ctx.showMessage(this.t("msgExpanded", {count}));
                        },
                    },
                    {
                        kind: "button",
                        key: "resetAll",
                        title: "btnResetTitle",
                        description: "btnResetDesc",
                        label: "btnResetLabel",
                        appearance: "outline",
                        tone: "danger",
                        icon: "iconTrashcan",
                        onClick: (ctx) => {
                            const dialog = ctx.confirm({
                                title: ctx.i18n("msgResetConfirmTitle"),
                                text: ctx.i18n("msgResetConfirmText"),
                                isDelete: true,
                                mobileSheet: true,
                                confirm: async () => {
                                    await ctx.clearAllConfigs();
                                    this.syncLivePreview();
                                    ctx.showMessage(ctx.i18n("msgResetDone"));
                                },
                            });
                            ctx.onUnload(() => dialog.destroy());
                        },
                    },
                ],
            }),

            // 8. Unavailable items showcase (visible when "Show Unavailable" is toggled on)
            defineGroupItem({
                id: "unavailable-electron-only",
                category: "advanced",
                title: "unavailDesktopTitle",
                description: "unavailDesktopDesc",
                frontends: ["electron-desktop"],
                settings: [
                    {kind: "switch", key: "enabled", title: "fieldEnabled", default: false},
                ],
            }),
            defineGroupItem({
                id: "unavailable-future-version",
                category: "advanced",
                title: "unavailVersionTitle",
                description: "unavailVersionDesc",
                minAppVersion: "99.0.0",
                unavailableReason: () => this.t("unavailCustomReason"),
                settings: [
                    {kind: "switch", key: "enabled", title: "fieldEnabled", default: false},
                ],
            }),
            defineGroupItem({
                id: "unavailable-disabled",
                category: "advanced",
                title: "unavailDisabledTitle",
                description: "unavailDisabledDesc",
                enabled: false,
                settings: [
                    {kind: "switch", key: "enabled", title: "fieldEnabled", default: false},
                ],
            }),

            // 10. Desktop search bar backdrop blur (example-only switch; library exposes search.backdropBlur)
            defineGroupItem({
                id: "search-backdrop-blur",
                category: "panel",
                title: "groupSearchBlurTitle",
                description: "groupSearchBlurDesc",
                frontends: ["desktop"],
                settings: [
                    {
                        kind: "switch",
                        key: "enabled",
                        title: "fieldSearchBlurEnabled",
                        description: "fieldSearchBlurEnabledDesc",
                        default: false,
                    },
                ],
            }),

            // 11. Issue #6 dedicated showcase category: all new controls & enhancements
            defineFieldItem({
                id: "i6-alert-overview",
                category: "issue6",
                field: {
                    kind: "alert",
                    key: "overview",
                    title: "i6AlertOverviewTitle",
                    text: "i6AlertOverviewText",
                    tone: "info",
                    variant: "left-accent",
                    closable: true,
                    actions: [
                        {
                            key: "toast",
                            label: "i6AlertActionLabel",
                            appearance: "outline",
                            icon: "iconSparkles",
                            onClick: (ctx) => {
                                ctx.showMessage(this.t("i6AlertActionToast"));
                            },
                        },
                    ],
                },
            }),
            defineFieldItem({
                id: "i6-note-toned",
                category: "issue6",
                field: {
                    kind: "note",
                    key: "tonedNote",
                    text: "i6NoteTonedText",
                    tone: "warning",
                    variant: "subtle",
                },
            }),
            defineGroupItem({
                id: "i6-object-list-group",
                category: "issue6",
                title: "i6GroupObjectListTitle",
                description: "i6GroupObjectListDesc",
                settings: [
                    {
                        kind: "object-list",
                        key: "providers",
                        title: "i6FieldProvidersTitle",
                        description: "i6FieldProvidersDesc",
                        default: [
                            {
                                name: "Demo Item A",
                                endpoint: "https://example.invalid/item-a",
                                apiKey: "demo-secret-token-a",
                                model: "opt-a",
                                timeout: 30_000,
                                reviewDate: "2027-01-15",
                                tags: ["demo-1", "demo-2"],
                                enabled: true,
                            },
                            {
                                name: "Demo Item B",
                                endpoint: "https://example.invalid/item-b",
                                apiKey: "demo-secret-token-b",
                                model: "opt-b",
                                timeout: 45_000,
                                reviewDate: "2027-02-01",
                                tags: ["demo-3"],
                                enabled: true,
                            },
                        ],
                        titleField: "name",
                        subtitleField: "endpoint",
                        badgeField: "model",
                        enabledField: "enabled",
                        uniqueBy: "name",
                        duplicatable: true,
                        searchable: true,
                        showCount: true,
                        confirmDelete: true,
                        maxItems: 10,
                        fields: [
                            {kind: "text", key: "name", label: "i6SubName", required: true, trim: true, width: "half"},
                            {
                                kind: "select",
                                key: "model",
                                label: "i6SubModel",
                                width: "half",
                                default: "opt-a",
                                options: [
                                    {value: "opt-a", label: "i6SubOptionA"},
                                    {value: "opt-b", label: "i6SubOptionB"},
                                    {value: "opt-c", label: "i6SubOptionC"},
                                ],
                            },
                            {kind: "text", key: "endpoint", label: "i6SubEndpoint", inputType: "url", placeholder: "https://example.invalid/demo"},
                            {kind: "password", key: "apiKey", label: "i6SubApiKey"},
                            {kind: "duration", key: "timeout", label: "i6SubTimeout", storageUnit: "ms", units: ["ms", "s", "min"], default: 30_000, width: "half"},
                            {kind: "date", key: "reviewDate", label: "i6SubDate", mode: "date", width: "half"},
                            {kind: "switch", key: "enabled", label: "fieldEnabled", default: true, width: "half"},
                            {kind: "tags", key: "tags", label: "i6SubTags", default: []},
                        ],
                    },
                ],
            }),
            defineGroupItem({
                id: "i6-sortable-group",
                category: "issue6",
                title: "i6GroupSortableTitle",
                description: "i6GroupSortableDesc",
                settings: [
                    {
                        kind: "sortable-list",
                        key: "toolbarOrder",
                        title: "i6FieldToolbarTitle",
                        description: "i6FieldToolbarDesc",
                        indicator: "switch",
                        searchable: true,
                        batchActions: true,
                        showEnabledCount: true,
                        showReset: true,
                        minEnabled: 1,
                        default: [
                            {id: "search", enabled: true},
                            {id: "outline", enabled: true},
                            {id: "backlinks", enabled: true},
                            {id: "graph", enabled: false},
                            {id: "bookmarks", enabled: true},
                        ],
                        options: [
                            {id: "search", label: "i6SortSearch", description: "i6SortSearchDesc", icon: "iconSearch", locked: true},
                            {id: "outline", label: "i6SortOutline", description: "i6SortOutlineDesc", icon: "iconAlignCenter", badge: "Demo"},
                            {id: "backlinks", label: "i6SortBacklinks", description: "i6SortBacklinksDesc", icon: "iconLink"},
                            {id: "graph", label: "i6SortGraph", description: "i6SortGraphDesc", icon: "iconGraph", code: "demo"},
                            {id: "bookmarks", label: "i6SortBookmarks", description: "i6SortBookmarksDesc", icon: "iconBookmark"},
                        ],
                    },
                ],
            }),
            defineGroupItem({
                id: "i6-checkbox-group",
                category: "issue6",
                title: "i6GroupCheckboxTitle",
                description: "i6GroupCheckboxDesc",
                settings: [
                    {
                        kind: "checkbox-group",
                        key: "syncScope",
                        title: "i6FieldSyncScopeTitle",
                        description: "i6FieldSyncScopeDesc",
                        appearance: "card",
                        direction: "grid",
                        columns: 2,
                        min: 1,
                        default: ["docs", "assets"],
                        options: [
                            {value: "docs", label: "i6CbDocs", description: "i6CbDocsDesc", icon: "iconFile", badge: "i6DemoBadge"},
                            {value: "assets", label: "i6CbAssets", description: "i6CbAssetsDesc", icon: "iconImage"},
                            {value: "templates", label: "i6CbTemplates", description: "i6CbTemplatesDesc", icon: "iconMarkdown"},
                            {value: "snippets", label: "i6CbSnippets", description: "i6CbSnippetsDesc", icon: "iconCode", disabled: true},
                        ],
                    },
                    {
                        kind: "checkbox-group",
                        key: "iconSets",
                        title: "i6FieldIconSetsTitle",
                        description: "i6FieldIconSetsDesc",
                        appearance: "list",
                        indicator: "switch",
                        searchable: true,
                        batchActions: true,
                        showSelectedCount: true,
                        showSelectedOnlyToggle: true,
                        maxHeight: 240,
                        default: ["demo-set-1", "demo-set-2", "demo-set-3"],
                        options: Array.from({length: 16}, (_, idx) => ({
                            value: `demo-set-${idx + 1}`,
                            label: `Demo Option ${idx + 1}`,
                            code: `demo-${idx + 1}`,
                            count: (idx + 1) * 100,
                            description: idx === 0 ? "i6IconSetClean" : (idx === 1 ? "i6IconSetStroke" : (idx === 2 ? "i6IconSetRich" : undefined)),
                        })),
                    },
                ],
            }),
            defineGroupItem({
                id: "i6-entity-extensions",
                category: "issue6",
                title: "i6GroupEntityExtTitle",
                description: "i6GroupEntityExtDesc",
                settings: [
                    {
                        kind: "entity",
                        key: "templatePath",
                        title: "i6FieldTemplateTitle",
                        description: "i6FieldTemplateDesc",
                        entityType: "template",
                        default: "",
                        clearable: true,
                    },
                    {
                        kind: "entity",
                        key: "workspaceFile",
                        title: "i6FieldWorkspaceFileTitle",
                        description: "i6FieldWorkspaceFileDesc",
                        entityType: "workspace-file",
                        rootPath: "/data",
                        allowDirectory: false,
                        default: "",
                        clearable: true,
                    },
                    {
                        kind: "entity",
                        key: "targetBlock",
                        title: "i6FieldBlockTitle",
                        description: "i6FieldBlockDesc",
                        entityType: "block",
                        showBlockType: true,
                        default: "",
                        clearable: true,
                    },
                    {
                        kind: "entity",
                        key: "targetAv",
                        title: "i6FieldAvTitle",
                        description: "i6FieldAvDesc",
                        entityType: "av",
                        default: "",
                        clearable: true,
                    },
                ],
            }),
            defineGroupItem({
                id: "i6-variables-group",
                category: "issue6",
                title: "i6GroupVariablesTitle",
                description: "i6GroupVariablesDesc",
                settings: [
                    {
                        kind: "text",
                        key: "docNaming",
                        title: "i6FieldDocNamingTitle",
                        description: "i6FieldDocNamingDesc",
                        default: "{{var_b}} - {{var_a}}",
                        clearable: true,
                        variablesLabel: "i6VariablesLabel",
                        variables: [
                            {token: "{{var_a}}", description: "i6VarTitleDesc"},
                            {token: "{{var_b}}", description: "i6VarDateDesc"},
                            {token: "{{var_c}}", description: "i6VarTimeDesc"},
                            {token: "{{var_d}}", description: "i6VarNotebookDesc"},
                            {token: "{{var_e}}", description: "i6VarIdDesc"},
                        ],
                        variablesMaxVisible: 3,
                    },
                    {
                        kind: "textarea",
                        key: "promptTemplate",
                        title: "i6FieldPromptTitle",
                        description: "i6FieldPromptDesc",
                        rows: 4,
                        default: "Demo template {{var_a}}:\n\n{{var_b}}",
                        highlight: {language: "markdown", wrap: true},
                        variablesLabel: "i6VariablesLabel",
                        variables: [
                            "{{var_a}}",
                            "{{var_b}}",
                            "{{var_c}}",
                            "{{var_d}}",
                            "{{var_e}}",
                        ],
                    },
                ],
            }),
            defineGroupItem({
                id: "i6-time-layout-group",
                category: "issue6",
                title: "i6GroupTimeLayoutTitle",
                description: "i6GroupTimeLayoutDesc",
                settings: [
                    {
                        kind: "duration",
                        key: "cacheTtl",
                        title: "i6FieldDurationTitle",
                        description: "i6FieldDurationDesc",
                        default: 300_000,
                        storageUnit: "ms",
                        units: ["ms", "s", "min", "h", "d"],
                        min: 500,
                        max: 86_400_000,
                        clearable: true,
                        presets: [
                            {value: 5, unit: "s", label: "5 s"},
                            {value: 30, unit: "s", label: "30 s"},
                            {value: 5, unit: "min", label: "5 min"},
                            {value: 1, unit: "h", label: "1 h"},
                        ],
                    },
                    {
                        kind: "date-range",
                        key: "statsRange",
                        title: "i6FieldDateRangeTitle",
                        description: "i6FieldDateRangeDesc",
                        mode: "date",
                        default: {start: "2027-01-01", end: "2027-01-07"},
                        presets: [
                            {label: "i6PresetWeek", start: "2027-01-01", end: "2027-01-07"},
                            {label: "i6PresetMonth", start: "2027-01-01", end: "2027-01-31"},
                        ],
                    },
                    {
                        kind: "date-range",
                        key: "quietHours",
                        title: "i6FieldQuietHoursTitle",
                        description: "i6FieldQuietHoursDesc",
                        mode: "time",
                        allowCrossMidnight: true,
                        default: {start: "23:00", end: "07:00"},
                        presets: [
                            {label: "23:00–07:00", start: "23:00", end: "07:00"},
                            {label: "22:30–08:00", start: "22:30", end: "08:00"},
                        ],
                    },
                    {
                        kind: "schedule",
                        key: "syncSchedule",
                        title: "i6FieldScheduleTitle",
                        description: "i6FieldScheduleDesc",
                        default: {enabled: true, mode: "weekly", time: "09:00", weekdays: [1, 3, 5]},
                        allowDisable: true,
                        showCronPreview: true,
                        showNextRuns: 3,
                        presets: [
                            {label: "i6SchedEvery15m", value: "*/15 * * * *"},
                            {label: "i6SchedDaily9", value: "0 9 * * *"},
                            {label: "i6SchedWorkdays", value: "0 18 * * 1,2,3,4,5"},
                        ],
                    },
                    {
                        kind: "spacing",
                        key: "cardPadding",
                        title: "i6FieldSpacingTitle",
                        description: "i6FieldSpacingDesc",
                        default: {top: 12, right: 16, bottom: 12, left: 16, unit: "px"},
                        units: ["px", "rem", "em", "%"],
                        min: 0,
                        max: 120,
                        linkMode: "axis",
                        layout: "box",
                        showReset: true,
                        presets: [
                            {label: "i6SpacingCompact", value: 8},
                            {label: "i6SpacingDefault", value: {top: 12, right: 16, bottom: 12, left: 16}},
                            {label: "i6SpacingRelaxed", value: 24},
                        ],
                    },
                ],
            }),

        ];
    }

    private initMainWindowUI(): void {
        this.addTopBar({
            icon: "iconSettings",
            title: this.t("openSettingsTip"),
            position: "right",
            callback: () => {
                this.openSetting();
            },
        });

        this.addCommand({
            langKey: "openSettingsCmd",
            hotkey: "⌥⇧P",
            callback: () => {
                this.openSetting();
            },
        });

        const frontEnd = getFrontend();
        const isMobile = frontEnd === "mobile" || frontEnd === "browser-mobile";
        if (!isMobile) {
            const badge = document.createElement("div");
            badge.className = "demo-psp-status-badge";
            badge.title = this.t("openSettingsTip");
            badge.addEventListener("click", () => this.openSetting());
            this.statusBarEl = this.addStatusBar({
                element: badge,
                position: "right",
            });
        }
    }

    private handleConfigChange(_itemId: string, _config: ItemConfig): void {
        if (!this.isSettingsWindow && !this.isReadonly) {
            this.syncLivePreview();
        }
    }

    private syncLivePreview(): void {
        if (!this.store) {
            return;
        }
        const bannerCfg = this.store.get("status-banner");
        const appearanceCfg = this.store.get("appearance-controls");
        const pickerCfg = this.store.get("pickers-group");

        const accent = this.previewAccentColor
            ?? (typeof pickerCfg.accentColor === "string" && pickerCfg.accentColor ? pickerCfg.accentColor : "");
        if (accent) {
            document.documentElement.style.setProperty("--demo-psp-accent", accent);
        } else {
            document.documentElement.style.removeProperty("--demo-psp-accent");
        }

        if (!this.statusBarEl) {
            return;
        }
        const enabled = bannerCfg.enabled !== false;
        this.statusBarEl.style.display = enabled ? "" : "none";
        if (!enabled) {
            return;
        }

        const opacity = typeof appearanceCfg.opacity === "number" ? appearanceCfg.opacity : 95;
        const label = typeof bannerCfg.label === "string" && bannerCfg.label.trim()
            ? bannerCfg.label.trim()
            : this.t("statusPrefix");
        const mode = typeof appearanceCfg.renderMode === "string" ? appearanceCfg.renderMode : "native";

        this.statusBarEl.style.opacity = String(Math.max(0.4, Math.min(1, opacity / 100)));
        this.statusBarEl.innerHTML = `<span class="demo-psp-status-dot"></span><span>${escapeHtml(label)} · ${escapeHtml(mode)}</span>`;
    }
}
