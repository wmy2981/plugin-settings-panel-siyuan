/**
 * 设置面板渲染器：支持多页签、扁平化与无分类单页，支持分组型条目与独立顶层行，支持不可用项灰显与汇总页。
 */
import {unavailableReasons} from "../core/availability";
import {resolveInlineField} from "../core/collapse-store";
import {isMobileFrontend} from "../core/frontend";
import {isReadonlyHost} from "../core/storage-io";
import {defaultConfig} from "../core/store";
import type {
    ItemConfig,
    NormalizedSettingsItem,
    PanelActionContext,
    PanelCategory,
    PanelFrontend,
    PanelLogger,
    SettingField,
    SettingsStoreAdapter,
} from "../types";
import type {PanelClasses} from "./classes";
import type {PanelCollapse} from "./collapse-dom";
import {
    actionButtonHtml,
    buttonRowHtml,
    categoryEmptyHtml,
    escapeHtml,
    markLastChildRow,
    noteBodyHtml,
    noteRowHtml,
    numberRowHtml,
    searchBoxHtml,
    searchGroupHtml,
    selectControlHtml,
    selectRowHtml,
    subtitleRowHtml,
    switchControlHtml,
    switchRowHtml,
    tabBarHtml,
    tabItemHtml,
    tabPaneHtml,
    tabSideHtml,
    tabViewsHtml,
    textareaRowHtml,
    textRowHtml,
    unavailableReasonRowHtml,
    type RenderedTab,
} from "./html";
import {
    bindKey,
    markCollapsedChildRows,
    markLastRow,
    markUnavailableRows,
    SINGLE_PAGE_PANE_ID,
    tagRows,
    UNAVAILABLE_PANE_ID,
} from "./rows";

const FRONTEND_LABEL_KEYS: Record<PanelFrontend, string> = {
    "desktop": "common.scope.desktop",
    "mobile": "common.scope.mobile",
    "electron-desktop": "common.scope.electronDesktop",
};

export interface PanelRenderHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly logger: PanelLogger;
    readonly store: SettingsStoreAdapter;
    readonly categories: readonly PanelCategory[];
    readonly hasCategories: boolean;
    readonly hideSingleTab: boolean;
    readonly readonlyGuard: boolean;
    t(key: string, fallback?: string): string;
    isShowUnavailable(): boolean;
    isFlatEffective(): boolean;
    isMobileNewTabBarEnabled(): boolean;
    isTextSelectionDisabled(): boolean;
    visibleItemsAll(): NormalizedSettingsItem[];
    visibleItems(category: string): NormalizedSettingsItem[];
    unavailableItemsAll(): NormalizedSettingsItem[];
    unavailableItems(category: string): NormalizedSettingsItem[];
    unavailableConfigOf(item: NormalizedSettingsItem): ItemConfig | undefined;
    actionLabel(label: string | ((context: PanelActionContext) => string), itemId: string): string;
    bindPanel(panel: HTMLElement, full: boolean): void;
}

export class PanelRender {
    constructor(
        private readonly host: PanelRenderHost,
        private readonly collapse: PanelCollapse,
    ) {}

    render(): string | undefined {
        const c = this.host.classes;
        const panel = this.host.root?.querySelector<HTMLElement>(`.${c.root}`);
        if (!panel) {
            return undefined;
        }
        const readonly = this.host.readonlyGuard && isReadonlyHost();
        const mobile = isMobileFrontend();
        const showUnavailable = this.host.isShowUnavailable();
        const flat = this.host.isFlatEffective();

        panel.classList.toggle(c.flatLayout, flat);
        panel.classList.toggle(c.tabsLayout, !flat);
        panel.classList.toggle(c.showUnavailable, showUnavailable);
        panel.classList.toggle(c.collapseDisabled, !this.collapse.store.isEnabled());
        panel.classList.toggle(c.mobileNewTabBar, mobile && this.host.isMobileNewTabBarEnabled());
        panel.classList.toggle(c.noSelect, this.host.isTextSelectionDisabled());

        const tabs: RenderedTab[] = [];
        const panes: string[] = [];

        if (!this.host.hasCategories) {
            const visible = this.host.visibleItemsAll();
            const unavailable = this.host.unavailableItemsAll();
            if (visible.length === 0 && unavailable.length === 0) {
                panel.innerHTML = `<div class="${c.empty}">${escapeHtml(this.host.t("panel.empty"))}</div>`;
                this.host.bindPanel(panel, false);
                return undefined;
            }
            const rows: string[] = [];
            visible.forEach((item) => {
                rows.push(tagRows(this.itemBlockHtml(item, this.host.store.get(item.id), readonly, []), item.id));
            });
            if (visible.length === 0) {
                rows.push(categoryEmptyHtml(c, this.host.t("panel.categoryEmpty"), showUnavailable));
            }
            const unavailableRows = unavailable.map((item) =>
                markUnavailableRows(
                    tagRows(this.unavailableBlockHtml(item, this.unavailableConfigOf(item)), item.id),
                    c,
                    !showUnavailable,
                )
            ).join("");
            const body = showUnavailable ?
                markLastRow(rows.join("") + unavailableRows, c) :
                markLastRow(rows.join(""), c) + unavailableRows;
            panes.push(tabPaneHtml(c, SINGLE_PAGE_PANE_ID, body, true));
        } else {
            this.host.categories.forEach((category) => {
                const visible = this.host.visibleItems(category.id);
                const unavailable = this.host.unavailableItems(category.id);
                if (visible.length === 0 && unavailable.length === 0) {
                    return;
                }
                const rows: string[] = [];
                visible.forEach((item) => {
                    rows.push(tagRows(this.itemBlockHtml(item, this.host.store.get(item.id), readonly, []), item.id));
                });
                if (visible.length === 0) {
                    rows.push(categoryEmptyHtml(c, this.host.t("panel.categoryEmpty"), showUnavailable));
                }
                const unavailableRows = unavailable.map((item) =>
                    markUnavailableRows(
                        tagRows(this.unavailableBlockHtml(item, this.unavailableConfigOf(item)), item.id),
                        c,
                        !showUnavailable,
                    )
                ).join("");
                const body = showUnavailable ?
                    markLastRow(rows.join("") + unavailableRows, c) :
                    markLastRow(rows.join(""), c) + unavailableRows;
                const label = this.host.t(category.label, category.id);
                tabs.push({
                    id: category.id,
                    label,
                    icon: category.icon,
                    iconSvg: category.iconSvg,
                });
                panes.push(tabPaneHtml(
                    c,
                    category.id,
                    searchGroupHtml(c, category.id, label, !flat) + body,
                    flat || tabs.length === 1,
                ));
            });
            if (tabs.length === 0) {
                panel.innerHTML = `<div class="${c.empty}">${escapeHtml(this.host.t("panel.empty"))}</div>`;
                this.host.bindPanel(panel, false);
                return undefined;
            }
        }

        const unavailableAll = this.host.unavailableItemsAll();
        if (unavailableAll.length > 0) {
            const rows = unavailableAll.map((item) =>
                markUnavailableRows(
                    tagRows(this.unavailableBlockHtml(item, this.unavailableConfigOf(item)), item.id),
                    c,
                    !showUnavailable,
                )
            ).join("");
            panes.push(tabPaneHtml(
                c,
                UNAVAILABLE_PANE_ID,
                searchGroupHtml(c, UNAVAILABLE_PANE_ID, this.host.t("panel.unavailable.group")) +
                    (showUnavailable ? markLastRow(rows, c) : rows),
                false,
            ));
        }

        const search = searchBoxHtml(c, this.host.t("panel.search.placeholder"), this.host.t("panel.search.clear"));
        const empty = `<div class="${c.empty} ${c.searchEmpty} fn__none">${
            escapeHtml(this.host.t("panel.search.empty"))
        }</div>`;

        const hideTabs = flat || !this.host.hasCategories || (this.host.hideSingleTab && tabs.length <= 1);
        if (hideTabs) {
            panel.classList.add(c.flatLayout);
            panel.classList.remove(c.tabsLayout);
            panel.innerHTML = mobile ?
                search + tabViewsHtml(c, "", panes.join(""), empty) :
                tabViewsHtml(c, search, panes.join(""), empty);
        } else {
            const itemsHtml = tabs.map((tab, index) => tabItemHtml(c, tab, index === 0, mobile)).join("");
            panel.innerHTML = mobile ?
                search + tabBarHtml(c, itemsHtml, {
                    start: this.host.t("panel.tabBar.scrollLeft"),
                    end: this.host.t("panel.tabBar.scrollRight"),
                }) + tabViewsHtml(c, "", panes.join(""), empty) :
                tabSideHtml(c, itemsHtml) + tabViewsHtml(c, search, panes.join(""), empty);
        }

        this.host.bindPanel(panel, true);
        this.host.logger.info(`panel rendered`, {
            layout: hideTabs ? "flat" : "tabs",
            tabs: tabs.map((tab) => tab.id),
        });
        return hideTabs ? undefined : tabs[0]?.id;
    }

    itemBlockHtml(
        item: NormalizedSettingsItem,
        config: ItemConfig,
        disabled: boolean,
        reasons: string[] = [],
    ): string {
        const c = this.host.classes;
        // 独立顶层行条目：直接输出单行（无主行、无子行缩进），不可用时下方补原因子行
        if (item.kind === "field") {
            const field = item.settings[0];
            if (!field) {
                return "";
            }
            const topRow = this.fieldHtml(item, field, config, disabled, false);
            if (reasons.length === 0) {
                return topRow;
            }
            return topRow + markLastChildRow(unavailableReasonRowHtml(c, reasons), c);
        }

        // 分组型条目：主行 + 可选内联开关/下拉 + 缩进子行（含树形引导线与折叠）
        const inlineField = resolveInlineField(item);
        const inline = inlineField?.kind === "switch" ?
            {
                key: bindKey(item.id, inlineField.key),
                html: switchControlHtml(
                    bindKey(item.id, inlineField.key),
                    this.host.t(inlineField.title),
                    Boolean(config[inlineField.key]),
                    disabled,
                ),
                toggles: true,
            } :
            inlineField?.kind === "select" ?
            {
                key: bindKey(item.id, inlineField.key),
                html: selectControlHtml(
                    bindKey(item.id, inlineField.key),
                    this.selectOptionsOf(inlineField),
                    String(config[inlineField.key] ?? inlineField.default),
                    disabled,
                ),
            } :
            undefined;

        const childRows: string[] = [];
        item.settings
            .filter((field) => field !== inlineField)
            .forEach((field) => childRows.push(this.fieldHtml(item, field, config, disabled, true)));
        if (reasons.length > 0) {
            childRows.push(unavailableReasonRowHtml(c, reasons));
        }

        const collapsible = childRows.length > 0;
        const collapsed = collapsible && this.collapse.store.isCollapsed(item.id);
        const childrenHtml = markLastChildRow(childRows.join(""), c);
        return subtitleRowHtml(
            c,
            this.host.t(item.title, item.id),
            item.description ? this.host.t(item.description) : "",
            inline,
            collapsible ?
                {
                    itemId: item.id,
                    collapsed,
                    label: this.collapse.collapseLabel(collapsed),
                } :
                undefined,
        ) + (collapsed ? markCollapsedChildRows(childrenHtml, c) : childrenHtml);
    }

    unavailableBlockHtml(item: NormalizedSettingsItem, config: ItemConfig): string {
        return this.itemBlockHtml(item, config, true, this.reasonTextsOf(item));
    }

    private unavailableConfigOf(item: NormalizedSettingsItem): ItemConfig {
        return this.host.unavailableConfigOf(item) ?? defaultConfig(item.settings);
    }

    reasonTextsOf(item: NormalizedSettingsItem): string[] {
        return unavailableReasons(item, this.host.logger).map((reason) => {
            switch (reason.kind) {
                case "disabled":
                    return this.host.t("panel.unavailable.disabled");
                case "frontend": {
                    const platforms = (item.frontends ?? [])
                        .map((frontend) => this.host.t(FRONTEND_LABEL_KEYS[frontend]))
                        .join(" / ");
                    if (!platforms) {
                        return this.host.t("panel.unavailable.frontendNone");
                    }
                    return this.host.t("panel.unavailable.frontend").replace("{platform}", platforms);
                }
                case "minAppVersion": {
                    const template = this.host.t("panel.unavailable.minVersion");
                    return item.minAppVersion ? template.replace("{version}", item.minAppVersion) : template;
                }
                case "maxAppVersion": {
                    const template = this.host.t("panel.unavailable.maxVersion");
                    return item.maxAppVersion ? template.replace("{version}", item.maxAppVersion) : template;
                }
                case "custom":
                    return this.host.t(reason.message);
            }
        });
    }

    selectOptionsOf(field: Extract<SettingField, {kind: "select";}>): {value: string; label: string;}[] {
        const raw = field.optionsProvider ? field.optionsProvider() : (field.options ?? []);
        return raw.map((option) => ({value: option.value, label: this.host.t(option.label)}));
    }

    private fieldHtml(
        item: NormalizedSettingsItem,
        field: SettingField,
        config: ItemConfig,
        disabled: boolean,
        isChild: boolean,
    ): string {
        const c = this.host.classes;
        switch (field.kind) {
            case "switch":
                return switchRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    Boolean(config[field.key]),
                    field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                );
            case "select":
                return selectRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    this.selectOptionsOf(field),
                    String(config[field.key] ?? field.default),
                    field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                );
            case "note":
                return noteRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    noteBodyHtml(this.host.t(field.text), field.values, field.labels),
                    (field.actions ?? [])
                        .map((action) =>
                            actionButtonHtml(
                                bindKey(item.id, action.key),
                                this.host.actionLabel(action.label, item.id),
                                {
                                    disabled,
                                    appearance: action.appearance,
                                    tone: action.tone,
                                    icon: action.icon,
                                    iconSvg: action.iconSvg,
                                },
                            )
                        )
                        .join(""),
                    isChild,
                );
            case "button":
                return buttonRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    this.host.actionLabel(field.label, item.id),
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        appearance: field.appearance,
                        tone: field.tone,
                        icon: field.icon,
                        iconSvg: field.iconSvg,
                        isChild,
                    },
                );
            case "number":
                return numberRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    Number(config[field.key] ?? field.default),
                    {
                        min: field.min,
                        max: field.max,
                        step: field.step,
                        unit: field.unit ? this.host.t(field.unit) : undefined,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                    },
                );
            case "text":
                return textRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    String(config[field.key] ?? field.default),
                    {
                        placeholder: field.placeholder ? this.host.t(field.placeholder) : "",
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                    },
                );
            case "textarea":
                return textareaRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    String(config[field.key] ?? field.default),
                    {
                        placeholder: field.placeholder ? this.host.t(field.placeholder) : "",
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        rows: field.rows,
                        isChild,
                    },
                );
        }
    }
}
