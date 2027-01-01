/**
 * 可选的面板自身设置项预设工厂：开发者可按需把任意几项面板内置能力
 * （搜索开关、设置项折叠与批量展开/收起、布局切换、打开方式、移动端新版页签交互、显示不可用设置）
 * 暴露到指定分类中给终端用户切换，并自动双向同步到 `SettingsPanel` 实例。
 */
import type {
    CollapseMode,
    PanelFrontend,
    PanelLayoutMode,
    SettingsGroupItem,
    SettingsStoreAdapter,
    SettingsWindowMode,
} from "../types";
import type {SettingsPanel} from "./settings-panel";

export type BuiltinPanelSettingKind =
    | "search"
    | "collapse"
    | "layout"
    | "windowMode"
    | "mobileNewTabBar"
    | "showUnavailable"
    | "disableTextSelection";

export interface BuiltinPanelItemsOptions {
    /** 这些内置设置项要挂载到哪个（或哪些）分类页签下；无分类模式可省略。 */
    category?: string | readonly string[];
    /** 选择需要暴露给终端用户的项（默认全部包含）。 */
    include?: readonly BuiltinPanelSettingKind[];
    /** 自定义条目 id（默认与原版一致）。 */
    ids?: Partial<Record<BuiltinPanelSettingKind, string>>;
    /** 自定义各项默认值。 */
    defaults?: {
        search?: boolean;
        collapse?: CollapseMode;
        layout?: PanelLayoutMode;
        windowMode?: SettingsWindowMode;
        mobileNewTabBar?: boolean;
        showUnavailable?: boolean;
        disableTextSelection?: boolean;
    };
    /** 自定义「面板布局」项的适用前端（默认 `["electron-desktop"]`；传 `undefined` 或 `[]` 覆盖）。 */
    layoutFrontends?: PanelFrontend[] | null;
    /** 自定义「打开方式」项的最低版本限制（默认 `"3.8.7-alpha.2"`；传 `null` 解除）。 */
    windowModeMinAppVersion?: string | null;
}

export interface BuiltinPanelItemsBundle {
    /** 生成的条目声明数组，可直接拼进 `items` 传给存储与面板。 */
    readonly items: SettingsGroupItem[];
    /** 各项对应的实际条目 id 映射。 */
    readonly ids: Record<BuiltinPanelSettingKind, string>;
    /**
     * 将存储中的值同步到 `panel` 并持续监听变更，实现面板内修改即刻生效。
     * 返回取消监听的清理函数。
     */
    bind(panel: SettingsPanel, store: SettingsStoreAdapter): () => void;
}

const DEFAULT_IDS: Record<BuiltinPanelSettingKind, string> = {
    search: "settings-search",
    collapse: "settings-collapse",
    layout: "settings-panel-layout",
    windowMode: "settings-window",
    mobileNewTabBar: "mobile-new-tab-bar",
    showUnavailable: "show-unavailable-settings",
    disableTextSelection: "disable-text-selection",
};

const ALL_KINDS: readonly BuiltinPanelSettingKind[] = [
    "search",
    "collapse",
    "layout",
    "windowMode",
    "mobileNewTabBar",
    "showUnavailable",
    "disableTextSelection",
];

export const createPanelSettingsItems = (
    options: BuiltinPanelItemsOptions = {},
): BuiltinPanelItemsBundle => {
    const include = new Set<BuiltinPanelSettingKind>(options.include ?? ALL_KINDS);
    const ids: Record<BuiltinPanelSettingKind, string> = {
        ...DEFAULT_IDS,
        ...(options.ids ?? {}),
    };
    const defaults = options.defaults ?? {};
    const items: SettingsGroupItem[] = [];

    if (include.has("search")) {
        items.push({
            kind: "group",
            id: ids.search,
            category: options.category,
            enabled: true,
            title: "feature.settingsSearch.title",
            description: "feature.settingsSearch.description",
            settings: [
                {
                    kind: "switch",
                    key: "enabled",
                    title: "common.enabled",
                    description: "feature.settingsSearch.enabledTip",
                    default: defaults.search ?? true,
                },
            ],
        });
    }

    if (include.has("collapse")) {
        const collapseId = ids.collapse;
        items.push({
            kind: "group",
            id: collapseId,
            category: options.category,
            enabled: true,
            title: "feature.settingsCollapse.title",
            description: "feature.settingsCollapse.description",
            isEnabled: (config) => config.defaultState !== "disabled",
            settings: [
                {
                    kind: "select",
                    key: "defaultState",
                    title: "feature.settingsCollapse.defaultState",
                    description: "feature.settingsCollapse.defaultStateTip",
                    default: defaults.collapse ?? "collapsed",
                    options: [
                        {value: "disabled", label: "feature.settingsCollapse.defaultState.disabled"},
                        {value: "expanded", label: "feature.settingsCollapse.defaultState.expanded"},
                        {value: "collapsed", label: "feature.settingsCollapse.defaultState.collapsed"},
                    ],
                },
                {
                    kind: "button",
                    key: "collapseAll",
                    title: "feature.settingsCollapse.collapseAll",
                    description: "feature.settingsCollapse.collapseAllTip",
                    label: "feature.settingsCollapse.collapseAllAction",
                    onClick: async (context) => {
                        const count = await context.setAllCollapsed(true, [collapseId]);
                        context.showMessage(
                            context.i18n("feature.settingsCollapse.collapsedNotice").replace("{count}", String(count)),
                            3000,
                        );
                    },
                },
                {
                    kind: "button",
                    key: "expandAll",
                    title: "feature.settingsCollapse.expandAll",
                    description: "feature.settingsCollapse.expandAllTip",
                    label: "feature.settingsCollapse.expandAllAction",
                    onClick: async (context) => {
                        const count = await context.setAllCollapsed(false);
                        context.showMessage(
                            context.i18n("feature.settingsCollapse.expandedNotice").replace("{count}", String(count)),
                            3000,
                        );
                    },
                },
            ],
        });
    }

    if (include.has("layout")) {
        const frontends = options.layoutFrontends === null ?
            undefined :
            (options.layoutFrontends ?? ["electron-desktop"]);
        items.push({
            kind: "group",
            id: ids.layout,
            category: options.category,
            enabled: true,
            frontends,
            title: "feature.settingsPanelLayout.title",
            description: "feature.settingsPanelLayout.description",
            isEnabled: (config) => config.layout === "flat",
            settings: [
                {
                    kind: "select",
                    key: "layout",
                    title: "feature.settingsPanelLayout.layout",
                    description: "feature.settingsPanelLayout.layoutTip",
                    default: defaults.layout ?? "tabs",
                    options: [
                        {value: "tabs", label: "feature.settingsPanelLayout.layout.tabs"},
                        {value: "flat", label: "feature.settingsPanelLayout.layout.flat"},
                    ],
                },
            ],
        });
    }

    if (include.has("windowMode")) {
        const minAppVersion = options.windowModeMinAppVersion === null ?
            undefined :
            (options.windowModeMinAppVersion ?? "3.8.7-alpha.2");
        items.push({
            kind: "group",
            id: ids.windowMode,
            category: options.category,
            enabled: true,
            minAppVersion,
            title: "feature.settingsWindow.title",
            description: "feature.settingsWindow.description",
            isEnabled: (config) => config.mode === "window" || config.mode === "dialog",
            settings: [
                {
                    kind: "select",
                    key: "mode",
                    title: "feature.settingsWindow.mode",
                    description: "feature.settingsWindow.modeTip",
                    default: defaults.windowMode ?? "follow",
                    options: [
                        {value: "follow", label: "feature.settingsWindow.mode.follow"},
                        {value: "window", label: "feature.settingsWindow.mode.window"},
                        {value: "dialog", label: "feature.settingsWindow.mode.dialog"},
                    ],
                },
            ],
        });
    }

    if (include.has("mobileNewTabBar")) {
        items.push({
            kind: "group",
            id: ids.mobileNewTabBar,
            category: options.category,
            enabled: true,
            frontends: ["mobile"],
            title: "feature.mobileNewTabBar.title",
            description: "feature.mobileNewTabBar.description",
            settings: [
                {
                    kind: "switch",
                    key: "enabled",
                    title: "common.enabled",
                    description: "feature.mobileNewTabBar.enabledTip",
                    default: defaults.mobileNewTabBar ?? true,
                },
            ],
        });
    }

    if (include.has("showUnavailable")) {
        items.push({
            kind: "group",
            id: ids.showUnavailable,
            category: options.category,
            enabled: true,
            title: "feature.showUnavailableSettings.title",
            description: "feature.showUnavailableSettings.description",
            settings: [
                {
                    kind: "switch",
                    key: "enabled",
                    title: "common.enabled",
                    description: "feature.showUnavailableSettings.enabledTip",
                    default: defaults.showUnavailable ?? false,
                },
            ],
        });
    }

    if (include.has("disableTextSelection")) {
        items.push({
            kind: "group",
            id: ids.disableTextSelection,
            category: options.category,
            enabled: true,
            title: "feature.disableTextSelection.title",
            description: "feature.disableTextSelection.description",
            settings: [
                {
                    kind: "switch",
                    key: "enabled",
                    title: "common.enabled",
                    description: "feature.disableTextSelection.enabledTip",
                    default: defaults.disableTextSelection ?? false,
                },
            ],
        });
    }

    const bind = (panel: SettingsPanel, store: SettingsStoreAdapter): () => void => {
        const unsubscribers: (() => void)[] = [];
        const watch = (id: string, apply: () => void): void => {
            apply();
            if (store.subscribe) {
                unsubscribers.push(store.subscribe(id, apply));
            }
        };

        if (include.has("search")) {
            watch(ids.search, () => {
                const cfg = store.get(ids.search);
                panel.setSearchEnabled(cfg.enabled !== false);
            });
        }
        if (include.has("collapse")) {
            panel.registerCollapseActionItem(ids.collapse);
            watch(ids.collapse, () => {
                const state = store.get(ids.collapse).defaultState;
                const mode: CollapseMode = state === "disabled" || state === "expanded" || state === "collapsed" ?
                    state :
                    (defaults.collapse ?? "collapsed");
                panel.setCollapseMode(mode);
            });
        }
        if (include.has("layout")) {
            watch(ids.layout, () => {
                const layout: PanelLayoutMode = store.get(ids.layout).layout === "flat" ? "flat" : "tabs";
                panel.setLayout(layout);
            });
        }
        if (include.has("windowMode")) {
            watch(ids.windowMode, () => {
                const raw = store.get(ids.windowMode).mode;
                const mode: SettingsWindowMode = raw === "window" || raw === "dialog" ? raw : "follow";
                panel.setWindowMode(mode);
            });
        }
        if (include.has("mobileNewTabBar")) {
            watch(ids.mobileNewTabBar, () => {
                panel.setMobileNewTabBar(store.get(ids.mobileNewTabBar).enabled !== false);
            });
        }
        if (include.has("showUnavailable")) {
            watch(ids.showUnavailable, () => {
                panel.setShowUnavailable(store.get(ids.showUnavailable).enabled === true);
            });
        }
        if (include.has("disableTextSelection")) {
            watch(ids.disableTextSelection, () => {
                panel.setDisableTextSelection(store.get(ids.disableTextSelection).enabled === true);
            });
        }

        return () => {
            unsubscribers.splice(0).forEach((unsub) => unsub());
        };
    };

    return {items, ids, bind};
};
