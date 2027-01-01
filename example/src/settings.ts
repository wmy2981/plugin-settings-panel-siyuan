import {
    createPanelSettingsItems,
    defineFieldItem,
    defineGroupItem,
    openExternalLink,
    preheatDialogLayer,
    type BuiltinPanelItemsBundle,
    type PanelActionContext,
    type PanelCategory,
    type SettingOption,
    type SettingsItemInput,
} from "@wmy2981/plugin-settings-panel-siyuan";
import examplePkg from "../package.json";
import {
    normalizeAccentColor,
    renderAccentColorPicker,
    renderLiveBadgePreview,
} from "./custom-controls";

const REPO_URL = "https://github.com/wmy2981/plugin-settings-panel-siyuan";

interface SiYuanSyncWindow {
    siyuan?: {
        config?: {
            sync?: {
                enabled?: boolean;
            };
        };
    };
}

/** 替换文案中的 `{key}` 占位符。 */
function formatText(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
        Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : `{${key}}`,
    );
}

/** 检查当前工作空间是否启用了思源云端同步。 */
function isSiYuanSyncEnabled(): boolean {
    if (typeof window === "undefined") {
        return false;
    }
    return Boolean((window as unknown as SiYuanSyncWindow).siyuan?.config?.sync?.enabled);
}

/** 使用思源原生自适应抽屉 / 对话框预览并复制导出的 JSON 配置（兼容独立设置窗口）。 */
async function openExportDialog(ctx: PanelActionContext): Promise<void> {
    const exported = await ctx.exportConfigs();
    const json = JSON.stringify(exported, null, 2);

    let unregisterUnload: (() => void) | undefined;
    const dialog = ctx.openMobileSheetDialog({
        title: ctx.i18n("dialogExportTitle"),
        content: "<div class=\"b3-dialog__content psp-example-json-dialog\"></div><div class=\"b3-dialog__action\"></div>",
        width: "520px",
        destroyCallback: () => {
            unregisterUnload?.();
        },
    });
    preheatDialogLayer(dialog);
    unregisterUnload = ctx.onUnload(() => dialog.destroy());

    const doc = dialog.element.ownerDocument;
    const body = dialog.element.querySelector(".psp-example-json-dialog");
    const footer = dialog.element.querySelector(".b3-dialog__action");
    if (!body || !footer) {
        return;
    }

    const hint = doc.createElement("p");
    hint.className = "psp-example-json-dialog__hint";
    hint.textContent = ctx.i18n("dialogExportHint");

    const textarea = doc.createElement("textarea");
    textarea.className = "b3-text-field psp-example-json-dialog__textarea";
    textarea.readOnly = true;
    textarea.value = json;
    body.append(hint, textarea);

    const closeBtn = doc.createElement("button");
    closeBtn.className = "b3-button b3-button--cancel";
    closeBtn.textContent = ctx.i18n("dialogClose");
    closeBtn.addEventListener("click", () => dialog.destroy());

    const copyBtn = doc.createElement("button");
    copyBtn.className = "b3-button b3-button--text";
    copyBtn.textContent = ctx.i18n("dialogCopy");
    copyBtn.addEventListener("click", async () => {
        try {
            await doc.defaultView?.navigator.clipboard.writeText(json);
            ctx.showMessage(ctx.i18n("msgCopied"));
        } catch {
            ctx.showMessage(ctx.i18n("msgCopyFailed"), 4000, "error");
        }
    });

    const spacer = doc.createElement("div");
    spacer.className = "fn__space";
    footer.append(closeBtn, spacer, copyBtn);

    ctx.showMessage(formatText(ctx.i18n("msgExportCount"), {count: Object.keys(exported).length}));
}

/** 使用思源原生自适应抽屉 / 对话框粘贴 JSON 并批量导入配置（兼容独立设置窗口）。 */
function openImportDialog(ctx: PanelActionContext): void {
    let unregisterUnload: (() => void) | undefined;
    const dialog = ctx.openMobileSheetDialog({
        title: ctx.i18n("dialogImportTitle"),
        content: "<div class=\"b3-dialog__content psp-example-json-dialog\"></div><div class=\"b3-dialog__action\"></div>",
        width: "520px",
        destroyCallback: () => {
            unregisterUnload?.();
        },
    });
    preheatDialogLayer(dialog);
    unregisterUnload = ctx.onUnload(() => dialog.destroy());

    const doc = dialog.element.ownerDocument;
    const body = dialog.element.querySelector(".psp-example-json-dialog");
    const footer = dialog.element.querySelector(".b3-dialog__action");
    if (!body || !footer) {
        return;
    }

    const hint = doc.createElement("p");
    hint.className = "psp-example-json-dialog__hint";
    hint.textContent = ctx.i18n("dialogImportHint");

    const textarea = doc.createElement("textarea");
    textarea.className = "b3-text-field psp-example-json-dialog__textarea";
    textarea.placeholder = ctx.i18n("dialogImportPlaceholder");
    body.append(hint, textarea);

    const closeBtn = doc.createElement("button");
    closeBtn.className = "b3-button b3-button--cancel";
    closeBtn.textContent = ctx.i18n("dialogClose");
    closeBtn.addEventListener("click", () => dialog.destroy());

    const applyBtn = doc.createElement("button");
    applyBtn.className = "b3-button b3-button--text";
    applyBtn.textContent = ctx.i18n("dialogApplyImport");
    applyBtn.addEventListener("click", async () => {
        const raw = textarea.value.trim();
        if (!raw) {
            ctx.showMessage(ctx.i18n("msgImportEmpty"), 4000, "error");
            return;
        }
        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch {
            ctx.showMessage(ctx.i18n("msgImportInvalid"), 4000, "error");
            return;
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            ctx.showMessage(ctx.i18n("msgImportInvalid"), 4000, "error");
            return;
        }
        const result = await ctx.importConfigs(parsed as Record<string, unknown>);
        ctx.showMessage(
            formatText(ctx.i18n("msgImportSuccess"), {
                applied: result.applied.length,
                skipped: result.skipped.length,
            }),
        );
        dialog.destroy();
    });

    const spacer = doc.createElement("div");
    spacer.className = "fn__space";
    footer.append(closeBtn, spacer, applyBtn);
}

/** 使用自适应移动端抽屉 / 桌面端对话框展示当前生效的配置摘要。 */
function openSummarySheet(ctx: PanelActionContext): void {
    const badge = ctx.configOf("quick-badge");
    const rules = ctx.configOf("custom-rules");
    const scope = ctx.configOf("preferred-scope");
    const appearance = ctx.configOf("panel-appearance");
    const debug = ctx.configOf("debug-logging");

    let unregisterUnload: (() => void) | undefined;
    const dialog = ctx.openMobileSheetDialog({
        title: ctx.i18n("dialogSummaryTitle"),
        content: "<div class=\"b3-dialog__content psp-example-summary\"></div><div class=\"b3-dialog__action\"></div>",
        width: "460px",
        destroyCallback: () => {
            unregisterUnload?.();
        },
    });
    preheatDialogLayer(dialog);
    unregisterUnload = ctx.onUnload(() => dialog.destroy());

    const doc = dialog.element.ownerDocument;
    const body = dialog.element.querySelector(".psp-example-summary");
    const footer = dialog.element.querySelector(".b3-dialog__action");
    if (!body || !footer) {
        return;
    }

    const accent = normalizeAccentColor(badge.accentColor) || ctx.i18n("badgeAccentThemeShort");
    const opacity = typeof badge.opacity === "number" ? badge.opacity : 90;
    const fontSize = typeof badge.fontSize === "number" ? badge.fontSize : 12;
    const modeLabels: Record<string, string> = {
        off: ctx.i18n("rulesModeOff"),
        prefix: ctx.i18n("rulesModePrefix"),
        template: ctx.i18n("rulesModeTemplate"),
    };
    const scopeLabels: Record<string, string> = {
        workspace: ctx.i18n("scopeDefault"),
        daily: ctx.i18n("scopeDaily"),
        archive: ctx.i18n("scopeArchive"),
    };
    const densityLabels: Record<string, string> = {
        comfortable: ctx.i18n("panelDensityComfortable"),
        compact: ctx.i18n("panelDensityCompact"),
        spacious: ctx.i18n("panelDensitySpacious"),
    };
    const modeKey = String(rules.mode ?? "off");
    const scopeKey = String(scope.scope ?? "workspace");
    const densityKey = String(appearance.density ?? "comfortable");
    const rows: [string, string][] = [
        [ctx.i18n("badgeTitle"), ctx.i18n(badge.enabled ? "previewStatusOn" : "previewStatusOff")],
        [ctx.i18n("badgeLabelTitle"), String(badge.label ?? "")],
        [ctx.i18n("badgeOpacityTitle"), `${opacity}%`],
        [ctx.i18n("badgeFontSizeTitle"), `${fontSize}px`],
        [ctx.i18n("badgeAccentTitle"), accent],
        [ctx.i18n("rulesModeTitle"), modeLabels[modeKey] ?? modeKey],
        [ctx.i18n("preferredScopeTitle"), scopeLabels[scopeKey] ?? scopeKey],
        [ctx.i18n("panelDensityTitle"), densityLabels[densityKey] ?? densityKey],
        [ctx.i18n("debugTitle"), ctx.i18n(debug.enabled ? "previewStatusOn" : "previewStatusOff")],
    ];

    for (const [label, value] of rows) {
        const row = doc.createElement("div");
        row.className = "psp-example-summary__row";
        const labelEl = doc.createElement("span");
        labelEl.className = "psp-example-summary__label";
        labelEl.textContent = label;
        const valueEl = doc.createElement("span");
        valueEl.className = "psp-example-summary__value";
        valueEl.textContent = value;
        row.append(labelEl, valueEl);
        body.append(row);
    }

    const closeBtn = doc.createElement("button");
    closeBtn.className = "b3-button b3-button--text";
    closeBtn.textContent = ctx.i18n("dialogClose");
    closeBtn.addEventListener("click", () => dialog.destroy());
    footer.append(closeBtn);
}

/** 示例面板的 4 个分类页签（含自定义 className 钩子）。 */
export const EXAMPLE_CATEGORIES: readonly PanelCategory[] = [
    {id: "general", label: "categoryGeneral", icon: "iconSettings", className: "psp-example-tab--general"},
    {id: "advanced", label: "categoryAdvanced", icon: "iconSparkles", className: "psp-example-tab--advanced"},
    {id: "panel", label: "categoryPanel", icon: "iconPlugin", className: "psp-example-tab--panel"},
    {id: "about", label: "categoryAbout", icon: "iconInfo", className: "psp-example-tab--about"},
];

export interface ExampleSettingsDeps {
    resolveDynamicScopes: () => SettingOption[];
    addDynamicScope: (label: string) => SettingOption;
    subscribeBadge: (listener: () => void) => () => void;
    refreshPanel: () => void;
}

export interface ExampleSettingsBundle {
    items: SettingsItemInput[];
    builtin: BuiltinPanelItemsBundle;
}

/** 构建示例插件的全部设置项（覆盖全部 10 种字段、数值滑块、分段滑块、自绘控件、样式变量定制、可用性约束与面板内置开关）。 */
export function createExampleSettings(deps: ExampleSettingsDeps): ExampleSettingsBundle {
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
            showUnavailable: false,
            disableTextSelection: false,
        },
    });

    const items: SettingsItemInput[] = [
        // 1. 分组条目（默认 inlineControl: "auto"，含 text / slider / number / segmented(block) / 自绘 custom 色板控件）
        defineGroupItem({
            id: "quick-badge",
            category: "general",
            className: "psp-example-item--badge",
            title: "badgeTitle",
            description: "badgeDesc",
            settings: [
                {kind: "switch", key: "enabled", title: "badgeEnabledTitle", default: false},
                {
                    kind: "text",
                    key: "label",
                    title: "badgeLabelTitle",
                    description: "badgeLabelDesc",
                    placeholder: "badgeLabelPlaceholder",
                    default: "Settings Panel Example",
                },
                {
                    kind: "slider",
                    key: "opacity",
                    title: "badgeOpacityTitle",
                    description: "badgeOpacityDesc",
                    default: 90,
                    min: 20,
                    max: 100,
                    step: 5,
                    unit: "%",
                },
                {
                    kind: "number",
                    key: "fontSize",
                    title: "badgeFontSizeTitle",
                    description: "badgeFontSizeDesc",
                    default: 12,
                    min: 10,
                    max: 20,
                    step: 1,
                    unit: "px",
                },
                {
                    kind: "stepper",
                    key: "edgeOffset",
                    title: "badgeOffsetTitle",
                    description: "badgeOffsetDesc",
                    default: 16,
                    min: 8,
                    max: 48,
                    step: 4,
                    unit: "px",
                },
                {
                    kind: "segmented",
                    key: "position",
                    title: "badgePositionTitle",
                    description: "badgePositionDesc",
                    default: "bottom-right",
                    options: [
                        {value: "top-left", label: "badgePositionTopLeft"},
                        {value: "top-right", label: "badgePositionTopRight"},
                        {value: "bottom-left", label: "badgePositionBottomLeft"},
                        {value: "bottom-right", label: "badgePositionBottomRight"},
                    ],
                },
                {
                    kind: "chips",
                    key: "visibleOn",
                    title: "badgeChannelsTitle",
                    description: "badgeChannelsDesc",
                    default: ["desktop", "dock"],
                    min: 0,
                    // 省略 max 表示不限最多选择数量；min: 0 允许全部取消选中
                    options: [
                        {value: "desktop", label: "badgeChannelDesktop", icon: "iconLayout"},
                        {value: "mobile", label: "badgeChannelMobile", icon: "iconPhone"},
                        {value: "dock", label: "badgeChannelDock", icon: "iconDock"},
                        {value: "fullscreen", label: "badgeChannelFullscreen", icon: "iconFullscreen"},
                    ],
                },
                {
                    kind: "custom",
                    key: "accentColor",
                    title: "badgeAccentTitle",
                    description: "badgeAccentDesc",
                    default: "",
                    normalize: normalizeAccentColor,
                    searchText: "color palette accent swatch 颜色 配色 强调色",
                    className: "psp-example-accent-row",
                    render: renderAccentColorPicker,
                },
            ],
        }),

        // 2. 独立顶层自绘整行块（layout: "block"）：实时预览角标 + openInputDialog + openMobileSheetDialog
        defineFieldItem({
            id: "quick-badge-preview",
            category: "general",
            field: {
                kind: "custom",
                key: "preview",
                title: "previewCardTitle",
                layout: "block",
                searchText: "preview rename sheet summary 预览 改名 摘要",
                className: "psp-example-preview-row",
                render: (ctx) => renderLiveBadgePreview(ctx, {
                    subscribeBadge: deps.subscribeBadge,
                    openSummarySheet,
                }),
            },
        }),

        // 3. 分组条目（将 select 提升至主行，并搭配 textarea 子项）
        defineGroupItem({
            id: "custom-rules",
            category: "general",
            title: "rulesTitle",
            description: "rulesDesc",
            inlineControl: "mode",
            isEnabled: (config) => config.mode !== "off",
            settings: [
                {
                    kind: "select",
                    key: "mode",
                    title: "rulesModeTitle",
                    default: "off",
                    options: [
                        {value: "off", label: "rulesModeOff"},
                        {value: "prefix", label: "rulesModePrefix"},
                        {value: "template", label: "rulesModeTemplate"},
                    ],
                },
                {
                    kind: "textarea",
                    key: "rules",
                    title: "rulesContentTitle",
                    description: "rulesContentDesc",
                    placeholder: "rulesContentPlaceholder",
                    rows: 4,
                    default: "",
                },
            ],
        }),

        // 4. 独立顶层行（通过 optionsProvider 动态生成选项，支持运行时追加后 panel.refresh() 即时刷新）
        defineFieldItem({
            id: "preferred-scope",
            category: "general",
            field: {
                kind: "select",
                key: "scope",
                title: "preferredScopeTitle",
                description: "preferredScopeDesc",
                default: "workspace",
                optionsProvider: deps.resolveDynamicScopes,
            },
        }),

        // 4b. 独立顶层行：原生滚筒选择器（kind: "wheel"）
        defineFieldItem({
            id: "refresh-cadence",
            category: "general",
            field: {
                kind: "wheel",
                key: "cadence",
                title: "refreshCadenceTitle",
                description: "refreshCadenceDesc",
                default: "15m",
                visibleItems: 3,
                options: [
                    {value: "manual", label: "cadenceManual"},
                    {value: "5m", label: "cadence5m"},
                    {value: "15m", label: "cadence15m"},
                    {value: "30m", label: "cadence30m"},
                    {value: "60m", label: "cadence60m"},
                ],
            },
        }),

        // 4c. 独立顶层行：日历/时间选择器（优先调用思源 openDatePicker API，旧版自动降级）
        defineFieldItem({
            id: "reminder-date",
            category: "general",
            field: {
                kind: "date",
                key: "date",
                title: "reminderDateTitle",
                description: "reminderDateDesc",
                default: "",
                mode: "date",
            },
        }),

        // 4d. 独立顶层行：颜色选择器（优先调用思源 openColorPicker API，含预设色板与旧版自动降级）
        defineFieldItem({
            id: "highlight-color",
            category: "general",
            field: {
                kind: "color",
                key: "color",
                title: "highlightColorTitle",
                description: "highlightColorDesc",
                default: "",
                allowClear: true,
                fallbackColor: "#3575f0",
                presets: ["#3575f0", "#2e9e5b", "#e05252", "#d97706", "#8b5cf6"],
            },
        }),

        // 4e. 独立顶层行：选择型卡片轮播（kind: "carousel"，开启首尾循环 loop: true，切换即持久化预设风格并弹出 toast 提示当前选中）
        defineFieldItem({
            id: "badge-style-preset",
            category: "general",
            field: {
                kind: "carousel",
                key: "preset",
                title: "carouselPresetTitle",
                description: "carouselPresetDesc",
                default: "native",
                loop: true,
                slides: [
                    {
                        value: "native",
                        title: "carouselPresetNativeTitle",
                        badge: "carouselPresetNativeBadge",
                        icon: "iconTheme",
                        description: "carouselPresetNativeDesc",
                    },
                    {
                        value: "minimal",
                        title: "carouselPresetMinimalTitle",
                        badge: "carouselPresetMinimalBadge",
                        icon: "iconSparkles",
                        description: "carouselPresetMinimalDesc",
                    },
                    {
                        value: "vivid",
                        title: "carouselPresetVividTitle",
                        badge: "carouselPresetVividBadge",
                        icon: "iconHeart",
                        description: "carouselPresetVividDesc",
                    },
                ],
                onSlideChange: (value, _index, ctx) => {
                    const labelKey = value === "minimal" ?
                        "carouselPresetMinimalTitle" :
                        (value === "vivid" ? "carouselPresetVividTitle" : "carouselPresetNativeTitle");
                    ctx.showMessage(formatText(ctx.i18n("msgCarouselSelected"), {label: ctx.i18n(labelKey)}));
                },
            },
        }),

        // 5. 可用性约束示例：仅 Electron 桌面端 + 最低思源版本
        defineGroupItem({
            id: "desktop-integration",
            category: "advanced",
            title: "desktopOnlyTitle",
            description: "desktopOnlyDesc",
            frontends: ["electron-desktop"],
            minAppVersion: "3.9.1",
            settings: [
                {kind: "switch", key: "enabled", title: "desktopOnlyEnabledTitle", default: false},
            ],
        }),

        // 6. 可用性约束示例：开发者显式禁用
        defineGroupItem({
            id: "experimental-preview",
            category: "advanced",
            title: "disabledByDevTitle",
            description: "disabledByDevDesc",
            enabled: false,
            settings: [
                {kind: "switch", key: "enabled", title: "disabledByDevEnabledTitle", default: false},
            ],
        }),

        // 7. 可用性约束示例：自定义 unavailableReason 动态原因钩子
        defineGroupItem({
            id: "sync-hook",
            category: "advanced",
            title: "syncFeatureTitle",
            description: "syncFeatureDesc",
            unavailableReason: () => (isSiYuanSyncEnabled() ? null : "syncFeatureReason"),
            settings: [
                {kind: "switch", key: "enabled", title: "syncFeatureEnabledTitle", default: false},
            ],
        }),

        // 8. 分组动作行示例（inlineControl: "none"，演示自适应抽屉 / 输入框 / 确认框桥接、动态刷新、导出/导入与重置）
        defineGroupItem({
            id: "data-tools",
            category: "advanced",
            title: "toolsTitle",
            description: "toolsDesc",
            inlineControl: "none",
            settings: [
                {
                    kind: "button",
                    key: "add-scope",
                    title: "addScopeTitle",
                    description: "addScopeDesc",
                    label: "addScopeButton",
                    appearance: "outline",
                    icon: "iconAdd",
                    onClick: (ctx) => {
                        let unregisterUnload: (() => void) | undefined;
                        const dialog = ctx.openInputDialog({
                            title: ctx.i18n("dialogAddScopeTitle"),
                            label: ctx.i18n("dialogAddScopeLabel"),
                            value: "",
                            placeholder: ctx.i18n("dialogAddScopePlaceholder"),
                            confirmText: ctx.i18n("dialogSave"),
                            mobileSheet: true,
                            onConfirm: (value, dlg) => {
                                const name = value.trim();
                                if (!name) {
                                    ctx.showMessage(ctx.i18n("msgInputEmpty"), 3000, "error");
                                    return;
                                }
                                const created = deps.addDynamicScope(name);
                                void ctx.updateConfig("preferred-scope", {scope: created.value}).then(() => {
                                    deps.refreshPanel();
                                    ctx.showMessage(formatText(ctx.i18n("msgScopeAdded"), {name: created.label}));
                                });
                                dlg.destroy();
                            },
                            destroyCallback: () => {
                                unregisterUnload?.();
                            },
                        });
                        preheatDialogLayer(dialog);
                        unregisterUnload = ctx.onUnload(() => dialog.destroy());
                    },
                },
                {
                    kind: "button",
                    key: "summary-sheet",
                    title: "summarySheetTitle",
                    description: "summarySheetDesc",
                    label: "summarySheetButton",
                    appearance: "outline",
                    icon: "iconList",
                    onClick: (ctx) => {
                        openSummarySheet(ctx);
                    },
                },
                {
                    kind: "button",
                    key: "export",
                    title: "exportTitle",
                    description: "exportDesc",
                    label: "exportButton",
                    appearance: "outline",
                    icon: "iconUpload",
                    onClick: async (ctx) => {
                        await openExportDialog(ctx);
                    },
                },
                {
                    kind: "button",
                    key: "import",
                    title: "importTitle",
                    description: "importDesc",
                    label: "importButton",
                    appearance: "outline",
                    icon: "iconDownload",
                    onClick: (ctx) => {
                        openImportDialog(ctx);
                    },
                },
                {
                    kind: "button",
                    key: "reset",
                    title: "resetTitle",
                    description: "resetDesc",
                    label: "resetButton",
                    appearance: "block",
                    tone: "pink",
                    icon: "iconTrashcan",
                    onClick: (ctx) => {
                        ctx.confirm({
                            title: ctx.i18n("resetConfirmTitle"),
                            text: ctx.i18n("resetConfirmText"),
                            isDelete: true,
                            mobileSheet: true,
                            confirm: async () => {
                                await ctx.clearAllConfigs();
                                ctx.showMessage(ctx.i18n("msgResetDone"));
                            },
                        });
                    },
                },
            ],
        }),

        // 9. 面板样式定制演示（热更新 style.vars 与 style.className，主行内联 segmented 滑块）
        defineGroupItem({
            id: "panel-appearance",
            category: "panel",
            className: "psp-example-style-group",
            title: "panelAppearanceTitle",
            description: "panelAppearanceDesc",
            inlineControl: "density",
            isEnabled: (config) => config.density !== "comfortable" || Boolean(config.highlightAccent),
            settings: [
                {
                    kind: "segmented",
                    key: "density",
                    title: "panelDensityTitle",
                    description: "panelDensityDesc",
                    layout: "row",
                    default: "comfortable",
                    options: [
                        {value: "comfortable", label: "panelDensityComfortable"},
                        {value: "compact", label: "panelDensityCompact"},
                        {value: "spacious", label: "panelDensitySpacious"},
                    ],
                },
                {
                    kind: "switch",
                    key: "highlightAccent",
                    title: "panelTintedTitle",
                    description: "panelTintedDesc",
                    default: false,
                },
            ],
        }),

        // 10. 独立顶层行：插件自行实现的详细日志输出开关（通过 PanelLogger 注入）
        defineFieldItem({
            id: "debug-logging",
            category: "panel",
            field: {
                kind: "switch",
                key: "enabled",
                title: "debugTitle",
                description: "debugDesc",
                default: false,
            },
        }),

        // 11. 面板自身内置设置项（搜索、折叠、布局、窗口模式、移动端页签、不可用条目灰显、禁用文字选择）
        ...builtin.items,

        // 12. 独立顶层行：说明块（note）+ 占位符 + 短链接 + 配套动作按钮（短页签亦便于验证移动端短页收起搜索框）
        defineFieldItem({
            id: "about-info",
            category: "about",
            field: {
                kind: "note",
                key: "summary",
                text: "aboutNote",
                values: {
                    version: examplePkg.version,
                    repo: REPO_URL,
                },
                labels: {
                    repo: "wmy2981/plugin-settings-panel-siyuan",
                },
                actions: [
                    {
                        key: "open-repo",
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

        // 13. 独立顶层行：展示型轮播（无 default/selectable，开启 loop 与 autoplay 自动播放，纯展示功能卡片并带富文本与动作按钮）
        defineFieldItem({
            id: "about-highlights",
            category: "about",
            field: {
                kind: "carousel",
                key: "highlights",
                title: "aboutCarouselTitle",
                loop: true,
                autoplay: true,
                autoplayMs: 4000,
                slides: [
                    {
                        value: "native-ui",
                        title: "aboutSlideNativeTitle",
                        badge: "aboutSlideNativeBadge",
                        icon: "iconSettings",
                        description: "aboutSlideNativeDesc",
                    },
                    {
                        value: "apis",
                        title: "aboutSlideApiTitle",
                        badge: "aboutSlideApiBadge",
                        icon: "iconCalendar",
                        description: "aboutSlideApiDesc",
                    },
                    {
                        value: "rich-text",
                        title: "aboutSlideRichTitle",
                        badge: "aboutSlideRichBadge",
                        icon: "iconEdit",
                        description: "aboutSlideRichDesc",
                        action: {
                            label: "aboutOpenRepo",
                            appearance: "outline",
                            icon: "iconGithub",
                            onClick: () => {
                                openExternalLink(REPO_URL);
                            },
                        },
                    },
                ],
                onSlideChange: (value, _index, ctx) => {
                    const labelKey = value === "apis" ?
                        "aboutSlideApiTitle" :
                        (value === "rich-text" ? "aboutSlideRichTitle" : "aboutSlideNativeTitle");
                    ctx.showMessage(formatText(ctx.i18n("msgCarouselSelected"), {label: ctx.i18n(labelKey)}));
                },
            },
        }),
    ];

    return {items, builtin};
}
