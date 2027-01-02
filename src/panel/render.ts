/**
 * 设置面板渲染器：支持多页签、扁平化与无分类单页，支持分组型条目与独立顶层行，支持不可用项灰显与汇总页。
 */
import {unavailableReasons} from "../core/availability";
import {resolveInlineField} from "../core/collapse-store";
import type {ErrorReporter} from "../core/error";
import {isMobileFrontend} from "../core/frontend";
import {normalizeTextareaHighlight} from "../core/highlight";
import {isReadonlyHost} from "../core/storage-io";
import {
    defaultConfig,
    isCarouselSelectable,
    isColorClearable,
    normalizeChipsValue,
    normalizeColorValue,
    normalizeDateValue,
    normalizeSliderValue,
    normalizeStepperValue,
    resolveSliderBounds,
    resolveStepperBounds,
} from "../core/store";
import type {
    CustomFieldHandle,
    CustomFieldRenderContext,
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
    carouselRowHtml,
    categoryEmptyHtml,
    chipsRowHtml,
    colorRowHtml,
    customRowHtml,
    dateRowHtml,
    escapeHtml,
    markLastChildRow,
    noteBodyHtml,
    noteRowHtml,
    numberRowHtml,
    searchBoxHtml,
    searchGroupHtml,
    segmentedControlHtml,
    segmentedRowHtml,
    selectControlHtml,
    selectRowHtml,
    sliderControlHtml,
    sliderRowHtml,
    stepperControlHtml,
    stepperRowHtml,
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
    wheelRowHtml,
    type RenderedCarouselSlide,
    type RenderedChipOption,
    type RenderedSegmentedOption,
    type RenderedTab,
} from "./html";
import {
    bindKey,
    markCollapsedChildRows,
    markLastRow,
    markUnavailableRows,
    parseBindKey,
    SINGLE_PAGE_PANE_ID,
    tagRows,
    UNAVAILABLE_ATTR,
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
    readonly reporter: ErrorReporter;
    readonly store: SettingsStoreAdapter;
    readonly categories: readonly PanelCategory[];
    readonly hasCategories: boolean;
    readonly hideSingleTab: boolean;
    readonly readonlyGuard: boolean;
    t(key: string, fallback?: string): string;
    isShowUnavailable(): boolean;
    isFlatEffective(): boolean;
    isMobileNewTabBarEnabled(): boolean;
    isRichTextEnabled(): boolean;
    isTextSelectionDisabled(): boolean;
    isFrozen(): boolean;
    visibleItemsAll(): NormalizedSettingsItem[];
    visibleItems(category: string): NormalizedSettingsItem[];
    unavailableItemsAll(): NormalizedSettingsItem[];
    unavailableItems(category: string): NormalizedSettingsItem[];
    unavailableConfigOf(item: NormalizedSettingsItem): ItemConfig | undefined;
    actionContext(itemId: string): PanelActionContext;
    actionLabel(label: string | ((context: PanelActionContext) => string), itemId: string): string;
    updateItemConfig(itemId: string, patch: ItemConfig): Promise<void>;
    bindPanel(panel: HTMLElement, full: boolean): void;
}

interface MountedCustomField {
    item: NormalizedSettingsItem;
    field: Extract<SettingField, {kind: "custom";}>;
    container: HTMLElement;
    row: HTMLElement;
    disabled: boolean;
    isChild: boolean;
    handle?: CustomFieldHandle;
}

const isDomNode = (value: unknown): value is Node =>
    typeof value === "object" && value !== null && "nodeType" in value &&
    typeof (value as {nodeType: unknown;}).nodeType === "number";

export class PanelRender {
    private mountedCustomFields: MountedCustomField[] = [];

    constructor(
        private readonly host: PanelRenderHost,
        private readonly collapse: PanelCollapse,
    ) {}

    disposeCustomFields(): void {
        const mounted = this.mountedCustomFields.splice(0);
        mounted.forEach((entry) => {
            const destroy = entry.handle?.destroy;
            if (destroy) {
                this.host.reporter.guardSilent(`custom.${entry.item.id}.${entry.field.key}.destroy`, destroy);
            }
        });
    }

    syncCustomFields(itemId: string, config: ItemConfig): void {
        for (const entry of this.mountedCustomFields) {
            if (entry.item.id !== itemId || !entry.handle?.update || !entry.container.isConnected) {
                continue;
            }
            const context = this.buildCustomContext(entry, config);
            this.host.reporter.guardSilent(
                `custom.${entry.item.id}.${entry.field.key}.update`,
                () => entry.handle?.update?.(context),
            );
        }
    }

    private buildCustomContext(
        entry: Omit<MountedCustomField, "handle">,
        config: ItemConfig,
    ): CustomFieldRenderContext {
        const snapshot = {...config};
        const {item, field, container, row, disabled, isChild} = entry;
        return {
            container,
            row,
            itemId: item.id,
            key: field.key,
            value: snapshot[field.key],
            config: snapshot,
            disabled,
            isChild,
            ownerDocument: container.ownerDocument,
            actionContext: this.host.actionContext(item.id),
            setValue: async (value: unknown) => {
                if (disabled || this.host.isFrozen()) {
                    return;
                }
                await this.host.updateItemConfig(item.id, {[field.key]: value});
            },
            patchConfig: async (patch: ItemConfig) => {
                if (disabled || this.host.isFrozen()) {
                    return;
                }
                await this.host.updateItemConfig(item.id, patch);
            },
        };
    }

    private mountCustomFields(panel: HTMLElement, readonly: boolean): void {
        const slots = panel.querySelectorAll<HTMLElement>("[data-psp-custom-slot]");
        if (slots.length === 0) {
            return;
        }
        const visibleMap = new Map(this.host.visibleItemsAll().map((item) => [item.id, item]));
        const unavailableMap = new Map(this.host.unavailableItemsAll().map((item) => [item.id, item]));
        const c = this.host.classes;

        slots.forEach((slot) => {
            const encoded = slot.dataset.pspCustomSlot;
            if (!encoded) {
                return;
            }
            const row = slot.closest<HTMLElement>(".config-item");
            if (!row) {
                return;
            }
            const [itemId, key] = parseBindKey(encoded);
            const isUnavailable = row.hasAttribute(UNAVAILABLE_ATTR);
            const item = isUnavailable ? unavailableMap.get(itemId) : visibleMap.get(itemId);
            const field = item?.settings.find(
                (entry): entry is Extract<SettingField, {kind: "custom";}> =>
                    entry.kind === "custom" && entry.key === key,
            );
            if (!item || !field) {
                return;
            }
            const disabled = readonly || isUnavailable;
            const isChild = row.classList.contains(c.child);
            const config = isUnavailable ? this.unavailableConfigOf(item) : this.host.store.get(item.id);
            const entry: MountedCustomField = {
                item,
                field,
                container: slot,
                row,
                disabled,
                isChild,
            };
            const context = this.buildCustomContext(entry, config);
            try {
                const result = field.render(context);
                if (typeof result === "function") {
                    entry.handle = {destroy: result};
                } else if (isDomNode(result)) {
                    slot.append(result);
                } else if (typeof result === "object" && result !== null) {
                    entry.handle = result;
                }
            } catch (error) {
                this.host.reporter.report(
                    `custom.${item.id}.${field.key}.render`,
                    error,
                    false,
                    panel.ownerDocument,
                );
            }
            this.mountedCustomFields.push(entry);
        });
    }

    render(): string | undefined {
        const c = this.host.classes;
        const panel = this.host.root?.querySelector<HTMLElement>(`.${c.root}`);
        if (!panel) {
            return undefined;
        }
        this.disposeCustomFields();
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
                rows.push(
                    tagRows(this.itemBlockHtml(item, this.host.store.get(item.id), readonly, []), item.id, item.className),
                );
            });
            if (visible.length === 0) {
                rows.push(categoryEmptyHtml(c, this.host.t("panel.categoryEmpty"), showUnavailable));
            }
            const unavailableRows = unavailable.map((item) =>
                markUnavailableRows(
                    tagRows(this.unavailableBlockHtml(item, this.unavailableConfigOf(item)), item.id, item.className),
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
                    rows.push(
                        tagRows(
                            this.itemBlockHtml(item, this.host.store.get(item.id), readonly, []),
                            item.id,
                            item.className,
                        ),
                    );
                });
                if (visible.length === 0) {
                    rows.push(categoryEmptyHtml(c, this.host.t("panel.categoryEmpty"), showUnavailable));
                }
                const unavailableRows = unavailable.map((item) =>
                    markUnavailableRows(
                        tagRows(
                            this.unavailableBlockHtml(item, this.unavailableConfigOf(item)),
                            item.id,
                            item.className,
                        ),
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
                    className: category.className,
                });
                panes.push(tabPaneHtml(
                    c,
                    category.id,
                    searchGroupHtml(c, category.id, label, !flat) + body,
                    flat || tabs.length === 1,
                    category.className,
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
                    tagRows(this.unavailableBlockHtml(item, this.unavailableConfigOf(item)), item.id, item.className),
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

        this.mountCustomFields(panel, readonly);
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
            inlineField?.kind === "segmented" ?
            {
                key: bindKey(item.id, inlineField.key),
                html: segmentedControlHtml(
                    c,
                    bindKey(item.id, inlineField.key),
                    this.host.t(inlineField.title),
                    this.segmentedOptionsOf(inlineField),
                    String(config[inlineField.key] ?? inlineField.default),
                    disabled,
                ),
            } :
            inlineField?.kind === "slider" ?
            (() => {
                const bounds = resolveSliderBounds(inlineField);
                const raw = Number(config[inlineField.key] ?? inlineField.default);
                const value = Number.isFinite(raw) ? normalizeSliderValue(raw, inlineField) : inlineField.default;
                return {
                    key: bindKey(item.id, inlineField.key),
                    html: sliderControlHtml(
                        c,
                        bindKey(item.id, inlineField.key),
                        this.host.t(inlineField.title),
                        value,
                        {
                            ...bounds,
                            valueText: this.formatSliderValue(inlineField, value),
                            disabled,
                            showValue: inlineField.showValue,
                            appearance: inlineField.appearance,
                        },
                    ),
                };
            })() :
            inlineField?.kind === "stepper" ?
            (() => {
                const bounds = resolveStepperBounds(inlineField);
                const raw = Number(config[inlineField.key] ?? inlineField.default);
                const value = Number.isFinite(raw) ?
                    normalizeStepperValue(raw, inlineField) :
                    normalizeStepperValue(inlineField.default, inlineField);
                return {
                    key: bindKey(item.id, inlineField.key),
                    html: stepperControlHtml(
                        c,
                        bindKey(item.id, inlineField.key),
                        this.host.t(inlineField.title),
                        value,
                        {
                            ...bounds,
                            unit: inlineField.unit ? this.host.t(inlineField.unit) : undefined,
                            editable: inlineField.editable,
                            valueText: this.formatStepperValue(inlineField, value),
                            decreaseLabel: this.host.t("panel.stepper.decrease"),
                            increaseLabel: this.host.t("panel.stepper.increase"),
                            disabled,
                        },
                    ),
                };
            })() :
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
            this.host.isRichTextEnabled(),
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

    segmentedOptionsOf(field: Extract<SettingField, {kind: "segmented";}>): RenderedSegmentedOption[] {
        const raw = field.optionsProvider ? field.optionsProvider() : (field.options ?? []);
        return raw.map((option) => ({
            value: option.value,
            label: this.host.t(option.label),
            icon: option.icon,
            iconSvg: option.iconSvg,
        }));
    }

    chipsOptionsOf(field: Extract<SettingField, {kind: "chips";}>): RenderedChipOption[] {
        const raw = field.optionsProvider ? field.optionsProvider() : (field.options ?? []);
        return raw.map((option) => ({
            value: option.value,
            label: this.host.t(option.label),
            icon: option.icon,
            iconSvg: option.iconSvg,
        }));
    }

    wheelOptionsOf(field: Extract<SettingField, {kind: "wheel";}>): {value: string; label: string;}[] {
        const raw = field.optionsProvider ? field.optionsProvider() : (field.options ?? []);
        return raw.map((option) => ({value: option.value, label: this.host.t(option.label)}));
    }

    carouselSlidesOf(
        item: NormalizedSettingsItem,
        field: Extract<SettingField, {kind: "carousel";}>,
        disabled = false,
    ): RenderedCarouselSlide[] {
        const raw = field.slidesProvider ? field.slidesProvider() : (field.slides ?? []);
        return raw.map((slide) => ({
            value: slide.value,
            title: slide.title ? this.host.t(slide.title) : undefined,
            description: slide.description ? this.host.t(slide.description) : undefined,
            badge: slide.badge ? this.host.t(slide.badge) : undefined,
            icon: slide.icon,
            iconSvg: slide.iconSvg,
            image: slide.image,
            imageAlt: slide.imageAlt ? this.host.t(slide.imageAlt) : undefined,
            actionHtml: slide.action ?
                actionButtonHtml(
                    bindKey(item.id, `${field.key}::${slide.value}`),
                    this.host.actionLabel(slide.action.label, item.id),
                    {
                        disabled,
                        appearance: slide.action.appearance,
                        tone: slide.action.tone,
                        icon: slide.action.icon,
                        iconSvg: slide.action.iconSvg,
                    },
                ) :
                undefined,
        }));
    }

    formatSliderValue(field: Extract<SettingField, {kind: "slider";}>, value: number): string {
        if (field.formatValue) {
            try {
                return String(field.formatValue(value));
            } catch (error) {
                this.host.reporter.report(
                    `slider.${field.key}.formatValue`,
                    error,
                    false,
                    this.host.root?.ownerDocument,
                );
            }
        }
        const unit = field.unit ? this.host.t(field.unit) : "";
        return unit ? `${value}${unit}` : String(value);
    }

    formatStepperValue(field: Extract<SettingField, {kind: "stepper";}>, value: number): string {
        if (field.formatValue) {
            try {
                return String(field.formatValue(value));
            } catch (error) {
                this.host.reporter.report(
                    `stepper.${field.key}.formatValue`,
                    error,
                    false,
                    this.host.root?.ownerDocument,
                );
            }
        }
        const unit = field.unit ? this.host.t(field.unit) : "";
        return unit ? `${value}${unit}` : String(value);
    }

    datePlaceholderOf(field: Extract<SettingField, {kind: "date";}>): string {
        if (field.placeholder) {
            return this.host.t(field.placeholder);
        }
        const mode = field.mode ?? "date";
        if (mode === "time") {
            return this.host.t("panel.date.placeholderTime");
        }
        if (mode === "datetime-local") {
            return this.host.t("panel.date.placeholderDateTime");
        }
        return this.host.t("panel.date.placeholder");
    }

    colorPlaceholderOf(field: Extract<SettingField, {kind: "color";}>): string {
        return field.placeholder ? this.host.t(field.placeholder) : this.host.t("panel.color.default");
    }

    formatDateValue(field: Extract<SettingField, {kind: "date";}>, value: string): string {
        if (!value) {
            return this.datePlaceholderOf(field);
        }
        if (field.formatValue) {
            try {
                return String(field.formatValue(value));
            } catch (error) {
                this.host.reporter.report(
                    `date.${field.key}.formatValue`,
                    error,
                    false,
                    this.host.root?.ownerDocument,
                );
            }
        }
        return field.mode === "datetime-local" ? value.replace("T", " ") : value;
    }

    private fieldHtml(
        item: NormalizedSettingsItem,
        field: SettingField,
        config: ItemConfig,
        disabled: boolean,
        isChild: boolean,
    ): string {
        const c = this.host.classes;
        const richText = this.host.isRichTextEnabled();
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
                    field.className,
                    richText,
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
                    field.className,
                    richText,
                );
            case "segmented":
                return segmentedRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    this.segmentedOptionsOf(field),
                    String(config[field.key] ?? field.default),
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        layout: field.layout ?? "block",
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            case "chips": {
                const raw = config[field.key];
                const selected = Array.isArray(raw) ?
                    normalizeChipsValue(raw.filter((v): v is string => typeof v === "string"), field) :
                    normalizeChipsValue(field.default, field);
                return chipsRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    this.chipsOptionsOf(field),
                    selected,
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        layout: field.layout ?? "block",
                        showCheckIcon: field.showCheckIcon,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "wheel":
                return wheelRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    this.wheelOptionsOf(field),
                    String(config[field.key] ?? field.default),
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        visibleItems: field.visibleItems,
                        itemHeight: field.itemHeight,
                        layout: field.layout ?? "row",
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            case "date": {
                const mode = field.mode ?? "date";
                const value = normalizeDateValue(config[field.key], mode) ??
                    normalizeDateValue(field.default, mode) ??
                    "";
                return dateRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    value,
                    {
                        mode,
                        displayText: this.formatDateValue(field, value),
                        placeholder: this.datePlaceholderOf(field),
                        clearLabel: this.host.t("panel.date.clear"),
                        required: field.required,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "color": {
                const allowClear = isColorClearable(field);
                const value = normalizeColorValue(config[field.key], allowClear) ??
                    normalizeColorValue(field.default, allowClear) ??
                    (allowClear ? "" : "#3575f0");
                const presets = (field.presets ?? [])
                    .map((entry) => normalizeColorValue(entry, false))
                    .filter((entry): entry is string => Boolean(entry));
                return colorRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    value,
                    {
                        placeholder: this.colorPlaceholderOf(field),
                        clearLabel: this.host.t("panel.date.clear"),
                        allowClear,
                        presets,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "carousel": {
                const selectable = isCarouselSelectable(field);
                const slides = this.carouselSlidesOf(item, field, disabled);
                const activeValue = selectable ?
                    String(config[field.key] ?? field.default ?? slides[0]?.value ?? "") :
                    (slides[0]?.value ?? "");
                return carouselRowHtml(c, bindKey(item.id, field.key), slides, {
                    title: field.title ? this.host.t(field.title) : "",
                    description: field.description ? this.host.t(field.description) : "",
                    selectable,
                    activeValue,
                    loop: field.loop !== false,
                    showArrows: field.showArrows !== false,
                    showIndicators: field.showIndicators !== false,
                    autoplay: field.autoplay,
                    autoplayMs: field.autoplayMs,
                    prevLabel: this.host.t("panel.carousel.prev"),
                    nextLabel: this.host.t("panel.carousel.next"),
                    disabled,
                    isChild,
                    className: field.className,
                    richText,
                    ownerDocument: this.host.root?.ownerDocument,
                });
            }
            case "note": {
                const noteFormat = field.format ?? (richText ? "rich" : "plain");
                return noteRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    noteBodyHtml(
                        c,
                        this.host.t(field.text),
                        field.values,
                        field.labels,
                        noteFormat,
                        this.host.root?.ownerDocument,
                    ),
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
                    field.className,
                    noteFormat === "rich",
                );
            }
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
                        rowClassName: field.className,
                        richText,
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
                        className: field.className,
                        richText,
                    },
                );
            case "slider": {
                const bounds = resolveSliderBounds(field);
                const raw = Number(config[field.key] ?? field.default);
                const value = Number.isFinite(raw) ? normalizeSliderValue(raw, field) : field.default;
                return sliderRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    value,
                    {
                        ...bounds,
                        valueText: this.formatSliderValue(field, value),
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        showValue: field.showValue,
                        appearance: field.appearance,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "stepper": {
                const bounds = resolveStepperBounds(field);
                const raw = Number(config[field.key] ?? field.default);
                const value = Number.isFinite(raw) ?
                    normalizeStepperValue(raw, field) :
                    normalizeStepperValue(field.default, field);
                return stepperRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    value,
                    {
                        ...bounds,
                        unit: field.unit ? this.host.t(field.unit) : undefined,
                        editable: field.editable,
                        valueText: this.formatStepperValue(field, value),
                        decreaseLabel: this.host.t("panel.stepper.decrease"),
                        increaseLabel: this.host.t("panel.stepper.increase"),
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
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
                        className: field.className,
                        richText,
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
                        highlight: normalizeTextareaHighlight(field.highlight),
                        ownerDocument: this.host.root?.ownerDocument,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            case "custom":
                return customRowHtml(c, bindKey(item.id, field.key), {
                    title: field.title ? this.host.t(field.title) : "",
                    description: field.description ? this.host.t(field.description) : "",
                    layout: field.layout ?? "row",
                    isChild,
                    className: field.className,
                    richText,
                });
        }
    }
}
