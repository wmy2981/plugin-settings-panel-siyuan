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

const REPO_URL = "https://github.com/wmy2981/plugin-settings-panel-siyuan";
const PACKAGE_NAME = "@wmy2981/plugin-settings-panel-siyuan";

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

/** 使用思源原生 Dialog 预览并复制导出的 JSON 配置。 */
async function openExportDialog(ctx: PanelActionContext): Promise<void> {
    const exported = await ctx.exportConfigs();
    const json = JSON.stringify(exported, null, 2);

    let unregisterUnload: (() => void) | undefined;
    const dialog = ctx.openDialog({
        title: ctx.i18n("dialogExportTitle"),
        content: "<div class=\"psp-example-json-dialog\"></div><div class=\"b3-dialog__action\"></div>",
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

    footer.append(closeBtn, doc.createElement("div"), copyBtn);
    const spacer = footer.children[1] as HTMLElement;
    spacer.className = "fn__space";

    ctx.showMessage(formatText(ctx.i18n("msgExportCount"), {count: Object.keys(exported).length}));
}

/** 使用思源原生 Dialog 粘贴 JSON 并批量导入配置。 */
function openImportDialog(ctx: PanelActionContext): void {
    let unregisterUnload: (() => void) | undefined;
    const dialog = ctx.openDialog({
        title: ctx.i18n("dialogImportTitle"),
        content: "<div class=\"psp-example-json-dialog\"></div><div class=\"b3-dialog__action\"></div>",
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

    footer.append(closeBtn, doc.createElement("div"), applyBtn);
    const spacer = footer.children[1] as HTMLElement;
    spacer.className = "fn__space";
}

/** 示例面板的 4 个分类页签。 */
export const EXAMPLE_CATEGORIES: readonly PanelCategory[] = [
    {id: "general", label: "categoryGeneral", icon: "iconSettings"},
    {id: "advanced", label: "categoryAdvanced", icon: "iconSparkles"},
    {id: "panel", label: "categoryPanel", icon: "iconPlugin"},
    {id: "about", label: "categoryAbout", icon: "iconInfo"},
];

export interface ExampleSettingsBundle {
    items: SettingsItemInput[];
    builtin: BuiltinPanelItemsBundle;
}

/** 构建示例插件的全部设置项（含 7 种字段、可用性限制与面板自身内置开关）。 */
export function createExampleSettings(resolveDynamicScopes: () => SettingOption[]): ExampleSettingsBundle {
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
        // 1. 分组条目（默认 inlineControl: "auto"，自动将 enabled 开关提升至主行）
        defineGroupItem({
            id: "quick-badge",
            category: "general",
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
                    kind: "number",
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
                    kind: "select",
                    key: "position",
                    title: "badgePositionTitle",
                    default: "bottom-right",
                    options: [
                        {value: "top-right", label: "badgePositionTopRight"},
                        {value: "bottom-right", label: "badgePositionBottomRight"},
                        {value: "bottom-left", label: "badgePositionBottomLeft"},
                    ],
                },
            ],
        }),

        // 2. 分组条目（将 select 提升至主行，并搭配 textarea 子项）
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

        // 3. 独立顶层行（通过 optionsProvider 动态生成选项）
        defineFieldItem({
            id: "preferred-scope",
            category: "general",
            field: {
                kind: "select",
                key: "scope",
                title: "preferredScopeTitle",
                description: "preferredScopeDesc",
                default: "workspace",
                optionsProvider: resolveDynamicScopes,
            },
        }),

        // 4. 可用性约束示例：仅 Electron 桌面端 + 最低思源版本
        defineGroupItem({
            id: "desktop-integration",
            category: "advanced",
            title: "desktopOnlyTitle",
            description: "desktopOnlyDesc",
            frontends: ["electron-desktop"],
            minAppVersion: "3.8.7",
            settings: [
                {kind: "switch", key: "enabled", title: "desktopOnlyEnabledTitle", default: false},
            ],
        }),

        // 5. 可用性约束示例：开发者显式禁用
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

        // 6. 可用性约束示例：自定义 unavailableReason 动态原因钩子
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

        // 7. 分组动作行示例（inlineControl: "none"，演示导出/导入/批量折叠/重置）
        defineGroupItem({
            id: "data-tools",
            category: "advanced",
            title: "toolsTitle",
            description: "toolsDesc",
            inlineControl: "none",
            settings: [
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
                    key: "collapse-all",
                    title: "collapseAllTitle",
                    description: "collapseAllDesc",
                    label: "collapseAllButton",
                    appearance: "outline",
                    icon: "iconContract",
                    onClick: async (ctx) => {
                        const count = await ctx.setAllCollapsed(true);
                        ctx.showMessage(formatText(ctx.i18n("msgCollapsedCount"), {count}));
                    },
                },
                {
                    kind: "button",
                    key: "expand-all",
                    title: "expandAllTitle",
                    description: "expandAllDesc",
                    label: "expandAllButton",
                    appearance: "outline",
                    icon: "iconExpand",
                    onClick: async (ctx) => {
                        const count = await ctx.setAllCollapsed(false);
                        ctx.showMessage(formatText(ctx.i18n("msgCollapsedCount"), {count}));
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
                            confirm: async () => {
                                await ctx.clearAllConfigs();
                                ctx.showMessage(ctx.i18n("msgResetDone"));
                            },
                        });
                    },
                },
            ],
        }),

        // 8. 独立顶层行：调试日志开关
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

        // 9. 面板自身内置设置项（搜索、折叠、布局、窗口模式、移动端页签、不可用条目灰显）
        ...builtin.items,

        // 10. 独立顶层行：说明块（note）+ 占位符 + 短链接 + 配套动作按钮
        defineFieldItem({
            id: "about-info",
            category: "about",
            field: {
                kind: "note",
                key: "summary",
                text: "aboutNote",
                values: {
                    package: PACKAGE_NAME,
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
    ];

    return {items, builtin};
}
