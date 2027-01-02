/**
 * 设置面板渲染器：支持多页签、扁平化与无分类单页，支持分组型条目与独立顶层行，支持不可用项灰显与汇总页。
 */
import {unavailableReasons} from "../core/availability";
import {resolveInlineField} from "../core/collapse-store";
import {
    isColorAlphaEnabled,
    normalizeColorForField,
    resolveColorAlphaStep,
} from "../core/color";
import {normalizeDateRangeValue} from "../core/date-range";
import {normalizeDurationValue} from "../core/duration";
import {isEntityMultiple, normalizeEntityValue, resolveEntityLimits} from "../core/entity";
import type {ErrorReporter} from "../core/error";
import {isFileMultiple, isFileObjectFormat, isFilePersisted, normalizeFileValue} from "../core/file";
import {isMobileFrontend} from "../core/frontend";
import {normalizeTextareaHighlight} from "../core/highlight";
import {
    formatHotkeyDisplay,
    isMacPlatform,
    normalizeHotkey,
} from "../core/hotkey";
import {normalizeIconValue, resolveIconDisplayLabel} from "../core/icon";
import {
    normalizeCheckboxGroupValue,
    normalizeObjectListValue,
} from "../core/list-controls";
import {
    normalizeRangeValue,
    resolveRangeBounds,
    resolveRangeTicks,
} from "../core/range";
import {normalizeScheduleValue} from "../core/schedule";
import {normalizeSpacingValue} from "../core/spacing";
import {isReadonlyHost} from "../core/storage-io";
import {
    defaultConfig,
    isCarouselSelectable,
    isColorClearable,
    isComboboxMultiple,
    normalizeChipsValue,
    normalizeComboboxValue,
    normalizeDateValue,
    normalizeKeyValueList,
    normalizeSliderValue,
    normalizeStepperValue,
    normalizeTagsValue,
    resolveChipsLimits,
    resolveRadioColumns,
    resolveSliderBounds,
    resolveStepperBounds,
} from "../core/store";
import type {
    ChipOption,
    ComboboxOption,
    CustomFieldHandle,
    CustomFieldRenderContext,
    EntityOption,
    ItemConfig,
    KeyValueEntry,
    NormalizedSettingsItem,
    PanelActionContext,
    PanelCategory,
    PanelFrontend,
    PanelLogger,
    RadioOption,
    SegmentedOption,
    SettingField,
    SettingOption,
    SettingsStoreAdapter,
    StatusSnapshot,
} from "../types";
import type {PanelClasses} from "./classes";
import type {PanelCollapse} from "./collapse-dom";
import {
    alertRowHtml,
    checkboxGroupRowHtml,
    dateRangeRowHtml,
    durationRowHtml,
    objectListRowHtml,
    renderAlertBodyHtml,
    scheduleRowHtml,
    sortableListRowHtml,
    spacingRowHtml,
    templateVariablesBarHtml,
} from "./issue6-html";
import type {PanelIssue6Controls} from "./issue6-controls";
import {
    actionButtonHtml,
    asyncOptionsStatusHtml,
    buttonRowHtml,
    carouselRowHtml,
    categoryEmptyHtml,
    chipsOptionsHtml,
    chipsRowHtml,
    colorRowHtml,
    comboboxRowHtml,
    customRowHtml,
    dateRowHtml,
    dividerRowHtml,
    entityRowHtml,
    escapeHtml,
    fileRowHtml,
    headingRowHtml,
    hotkeyRowHtml,
    iconGlyphHtml,
    iconRowHtml,
    kvListRowHtml,
    markLastChildRow,
    noteBodyHtml,
    noteRowHtml,
    numberRowHtml,
    radioOptionsHtml,
    radioRowHtml,
    rangeRowHtml,
    searchBoxHtml,
    searchGroupHtml,
    segmentedControlHtml,
    segmentedRowHtml,
    selectControlHtml,
    selectOptionsHtml,
    selectRowHtml,
    sliderControlHtml,
    sliderRowHtml,
    statusContentHtml,
    statusRowHtml,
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
    tagsRowHtml,
    textareaRowHtml,
    textRowHtml,
    unavailableReasonRowHtml,
    wheelOptionsHtml,
    wheelRowHtml,
    type AsyncOptionsState,
    type KvListLabels,
    type RenderedCarouselSlide,
    type RenderedChipOption,
    type RenderedComboboxOption,
    type RenderedRadioOption,
    type RenderedSegmentedOption,
    type RenderedSelectOption,
    type RenderedTab,
    type StatusRenderOptions,
} from "./html";
import {
    bindKey,
    escapeAttrValue,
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
    isSearchClearable?(): boolean;
    searchPlaceholder?(): string | undefined;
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
    resolvedEntityMap?(): ReadonlyMap<string, EntityOption>;
    onAsyncOptionsHydrated?(
        encodedKey: string,
        fieldKind: "select" | "segmented" | "chips" | "wheel" | "combobox" | "radio",
    ): void;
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

interface AsyncOptionCacheEntry {
    readonly state?: AsyncOptionsState;
    readonly rawOptions: readonly unknown[];
}

type AsyncOptionsField = Extract<
    SettingField,
    {kind: "select" | "segmented" | "chips" | "wheel" | "combobox" | "radio";}
>;

interface StatusCacheEntry {
    readonly state?: "loading" | "error";
    readonly snapshot?: StatusSnapshot;
}

const isThenable = <T>(value: unknown): value is PromiseLike<T> =>
    typeof value === "object" && value !== null && typeof (value as {then?: unknown;}).then === "function";

export class PanelRender {
    private mountedCustomFields: MountedCustomField[] = [];
    private asyncOptionsCache = new Map<string, AsyncOptionCacheEntry>();
    private statusCache = new Map<string, StatusCacheEntry>();
    private asyncRenderGeneration = 0;

    constructor(
        private readonly host: PanelRenderHost,
        private readonly collapse: PanelCollapse,
        private readonly issue6?: PanelIssue6Controls,
    ) {}

    disposeCustomFields(): void {
        this.asyncRenderGeneration += 1;
        this.asyncOptionsCache.clear();
        this.statusCache.clear();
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
            const disabled = readonly || isUnavailable || field.disabled === true;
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

        const customSearchPlaceholder = this.host.searchPlaceholder?.();
        const search = searchBoxHtml(
            c,
            customSearchPlaceholder ? this.host.t(customSearchPlaceholder) : this.host.t("panel.search.placeholder"),
            this.host.t("panel.search.clear"),
            this.host.isSearchClearable ? this.host.isSearchClearable() : true,
        );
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
        const inlineDisabled = disabled || inlineField?.disabled === true;
        const inline = inlineField?.kind === "switch" ?
            {
                key: bindKey(item.id, inlineField.key),
                html: switchControlHtml(
                    bindKey(item.id, inlineField.key),
                    this.host.t(inlineField.title),
                    Boolean(config[inlineField.key]),
                    inlineDisabled,
                ),
                toggles: true,
            } :
            inlineField?.kind === "select" ?
            (() => {
                const resolved = this.selectOptionsWithState(item.id, inlineField);
                return {
                    key: bindKey(item.id, inlineField.key),
                    html: selectControlHtml(
                        bindKey(item.id, inlineField.key),
                        resolved.options,
                        String(config[inlineField.key] ?? inlineField.default),
                        inlineDisabled,
                        resolved.asyncState ?
                            {
                                state: resolved.asyncState,
                                statusLabel: this.asyncStatusLabel(resolved.asyncState, inlineField),
                            } :
                            undefined,
                    ),
                };
            })() :
            inlineField?.kind === "segmented" ?
            {
                key: bindKey(item.id, inlineField.key),
                html: segmentedControlHtml(
                    c,
                    bindKey(item.id, inlineField.key),
                    this.host.t(inlineField.title),
                    this.segmentedOptionsOf(inlineField, item.id),
                    String(config[inlineField.key] ?? inlineField.default),
                    inlineDisabled,
                    inlineField.animated !== false,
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
                            disabled: inlineDisabled,
                            showValue: inlineField.showValue,
                            showTooltip: inlineField.showTooltip,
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
                            disabled: inlineDisabled,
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

    private asyncStatusLabel(
        state: AsyncOptionsState,
        field?: {loadingText?: string; errorText?: string;},
    ): string {
        if (state === "loading") {
            return field?.loadingText ? this.host.t(field.loadingText) : this.host.t("panel.options.loading");
        }
        return field?.errorText ? this.host.t(field.errorText) : this.host.t("panel.options.loadFailed");
    }

    private resolveRawOptions<T>(
        itemId: string | undefined,
        field: AsyncOptionsField,
        forceReload = false,
    ): {raw: readonly T[]; asyncState?: AsyncOptionsState;} {
        if (!field.optionsProvider) {
            return {raw: (field.options ?? []) as unknown as readonly T[]};
        }
        const cacheKey = itemId ? bindKey(itemId, field.key) : undefined;
        if (cacheKey && !forceReload) {
            const cached = this.asyncOptionsCache.get(cacheKey);
            if (cached) {
                return {raw: cached.rawOptions as readonly T[], asyncState: cached.state};
            }
        }
        const generation = this.asyncRenderGeneration;
        try {
            const provided = field.optionsProvider() as unknown as T[] | Promise<T[]>;
            if (Array.isArray(provided)) {
                if (cacheKey) {
                    this.asyncOptionsCache.set(cacheKey, {rawOptions: provided});
                }
                return {raw: provided};
            }
            if (isThenable<T[]>(provided)) {
                if (cacheKey) {
                    this.asyncOptionsCache.set(cacheKey, {state: "loading", rawOptions: []});
                    void Promise.resolve(provided).then(
                        (resolved) => {
                            if (generation !== this.asyncRenderGeneration) {
                                return;
                            }
                            const list = Array.isArray(resolved) ? resolved : [];
                            this.asyncOptionsCache.set(cacheKey, {rawOptions: list});
                            this.hydrateAsyncOptionsDom(cacheKey, itemId!, field);
                        },
                        (error) => {
                            if (generation !== this.asyncRenderGeneration) {
                                return;
                            }
                            this.host.reporter.report(
                                `${field.kind}.${cacheKey}.optionsProvider`,
                                error,
                                false,
                                this.host.root?.ownerDocument,
                            );
                            const fallback = (field.options ?? []) as unknown as readonly T[];
                            this.asyncOptionsCache.set(cacheKey, {state: "error", rawOptions: fallback});
                            this.hydrateAsyncOptionsDom(cacheKey, itemId!, field);
                        },
                    );
                }
                return {raw: [], asyncState: "loading"};
            }
        } catch (error) {
            this.host.reporter.report(
                `${field.kind}.${cacheKey ?? field.key}.optionsProvider`,
                error,
                false,
                this.host.root?.ownerDocument,
            );
            const fallback = (field.options ?? []) as unknown as readonly T[];
            if (cacheKey) {
                this.asyncOptionsCache.set(cacheKey, {state: "error", rawOptions: fallback});
            }
            return {raw: fallback, asyncState: "error"};
        }
        return {raw: (field.options ?? []) as unknown as readonly T[]};
    }

    retryAsyncOptions(encodedKey: string): void {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.host.visibleItemsAll().find((entry) => entry.id === itemId);
        const field = item?.settings.find(
            (entry): entry is AsyncOptionsField =>
                entry.key === key &&
                (entry.kind === "select" || entry.kind === "segmented" || entry.kind === "chips" ||
                    entry.kind === "wheel" || entry.kind === "combobox" || entry.kind === "radio"),
        );
        if (!item || !field || !field.optionsProvider) {
            return;
        }
        this.asyncOptionsCache.delete(encodedKey);
        this.resolveRawOptions(itemId, field, true);
        this.hydrateAsyncOptionsDom(encodedKey, itemId, field);
    }

    private hydrateAsyncOptionsDom(encodedKey: string, itemId: string, field: AsyncOptionsField): void {
        const root = this.host.root;
        if (!root || !root.isConnected) {
            return;
        }
        const c = this.host.classes;
        const escaped = escapeAttrValue(encodedKey);
        const config = this.host.store.get(itemId);
        const readonly = this.host.readonlyGuard && isReadonlyHost();

        if (field.kind === "select") {
            const {options, asyncState} = this.selectOptionsWithState(itemId, field);
            const current = String(config[field.key] ?? field.default);
            root.querySelectorAll<HTMLSelectElement>(`[data-psp-select="${escaped}"]`).forEach((select) => {
                const row = select.closest<HTMLElement>(".config-item");
                const disabled = readonly || field.disabled === true || Boolean(row?.hasAttribute(UNAVAILABLE_ATTR));
                const locked = disabled || asyncState === "loading" || (asyncState === "error" && options.length === 0);
                select.disabled = locked;
                if (asyncState) {
                    select.dataset.pspAsyncState = asyncState;
                } else {
                    delete select.dataset.pspAsyncState;
                }
                if (asyncState === "loading" || (asyncState === "error" && options.length === 0)) {
                    select.innerHTML = `<option value="">${escapeHtml(this.asyncStatusLabel(asyncState, field))}</option>`;
                } else {
                    select.innerHTML = selectOptionsHtml(options, current);
                    if (options.some((opt) => opt.value === current)) {
                        select.value = current;
                    }
                }
            });
        } else if (field.kind === "chips") {
            const {options, asyncState} = this.chipsOptionsWithState(itemId, field);
            const rawVal = config[field.key];
            const selected = Array.isArray(rawVal) ?
                normalizeChipsValue(rawVal.filter((v): v is string => typeof v === "string"), field) :
                normalizeChipsValue(field.default, field);
            root.querySelectorAll<HTMLElement>(`[data-psp-chips="${escaped}"]`).forEach((container) => {
                const disabled = readonly || field.disabled === true || container.getAttribute("aria-disabled") === "true";
                if (asyncState) {
                    container.dataset.pspAsyncState = asyncState;
                } else {
                    delete container.dataset.pspAsyncState;
                }
                if (asyncState === "loading" || (asyncState === "error" && options.length === 0)) {
                    container.innerHTML = asyncOptionsStatusHtml(
                        c,
                        encodedKey,
                        asyncState,
                        this.asyncStatusLabel(asyncState, field),
                        field.retryable === false ? undefined : this.host.t("panel.common.retry"),
                        disabled,
                    );
                } else {
                    const {min, max} = resolveChipsLimits(field);
                    container.innerHTML = chipsOptionsHtml(c, options, selected, {
                        disabled,
                        showCheckIcon: field.showCheckIcon,
                        min,
                        max,
                    });
                }
            });
        } else if (field.kind === "wheel") {
            const {options, asyncState} = this.wheelOptionsWithState(itemId, field);
            const current = String(config[field.key] ?? field.default);
            root.querySelectorAll<HTMLElement>(`[data-psp-wheel="${escaped}"]`).forEach((container) => {
                const disabled = readonly || field.disabled === true || container.getAttribute("aria-disabled") === "true";
                if (asyncState) {
                    container.dataset.pspAsyncState = asyncState;
                } else {
                    delete container.dataset.pspAsyncState;
                }
                const listEl = container.querySelector<HTMLElement>("[data-psp-wheel-list]");
                if (!listEl) {
                    return;
                }
                if (asyncState === "loading" || (asyncState === "error" && options.length === 0)) {
                    listEl.innerHTML = asyncOptionsStatusHtml(
                        c,
                        encodedKey,
                        asyncState,
                        this.asyncStatusLabel(asyncState, field),
                        field.retryable === false ? undefined : this.host.t("panel.common.retry"),
                        disabled,
                    );
                } else {
                    listEl.innerHTML = wheelOptionsHtml(c, options, current, disabled);
                }
            });
        } else if (field.kind === "segmented") {
            const options = this.segmentedOptionsOf(field, itemId);
            const current = String(config[field.key] ?? field.default);
            root.querySelectorAll<HTMLElement>(`[data-psp-segmented="${escaped}"]`).forEach((container) => {
                const disabled = readonly || field.disabled === true || container.getAttribute("aria-disabled") === "true";
                const replacement = segmentedControlHtml(
                    c,
                    encodedKey,
                    this.host.t(field.title),
                    options,
                    current,
                    disabled,
                    field.animated !== false,
                );
                const temp = container.ownerDocument.createElement("div");
                temp.innerHTML = replacement;
                const nextEl = temp.firstElementChild;
                if (nextEl) {
                    container.replaceWith(nextEl);
                }
            });
        } else if (field.kind === "radio") {
            const {options, asyncState} = this.radioOptionsWithState(itemId, field);
            const current = String(config[field.key] ?? field.default);
            const richText = field.richText !== undefined ? field.richText : this.host.isRichTextEnabled();
            root.querySelectorAll<HTMLElement>(`[data-psp-radio="${escaped}"]`).forEach((container) => {
                const disabled = readonly || field.disabled === true || container.getAttribute("aria-disabled") === "true";
                if (asyncState) {
                    container.dataset.pspAsyncState = asyncState;
                } else {
                    delete container.dataset.pspAsyncState;
                }
                if (asyncState === "loading" || (asyncState === "error" && options.length === 0)) {
                    container.innerHTML = asyncOptionsStatusHtml(
                        c,
                        encodedKey,
                        asyncState,
                        this.asyncStatusLabel(asyncState, field),
                        field.retryable === false ? undefined : this.host.t("panel.common.retry"),
                        disabled,
                    );
                } else {
                    container.innerHTML = radioOptionsHtml(c, options, current, {
                        disabled,
                        showIndicator: field.showIndicator,
                        showDescription: field.showDescription,
                        richText,
                    });
                }
            });
        }
        this.host.onAsyncOptionsHydrated?.(encodedKey, field.kind);
    }

    selectOptionsWithState(
        itemId: string | undefined,
        field: Extract<SettingField, {kind: "select";}>,
    ): {options: RenderedSelectOption[]; asyncState?: AsyncOptionsState;} {
        const {raw, asyncState} = this.resolveRawOptions<SettingOption>(itemId, field);
        return {
            options: raw.map((option) => ({
                value: option.value,
                label: this.host.t(option.label),
                group: option.group ? this.host.t(option.group) : undefined,
            })),
            asyncState,
        };
    }

    selectOptionsOf(field: Extract<SettingField, {kind: "select";}>, itemId?: string): RenderedSelectOption[] {
        return this.selectOptionsWithState(itemId, field).options;
    }

    segmentedOptionsOf(field: Extract<SettingField, {kind: "segmented";}>, itemId?: string): RenderedSegmentedOption[] {
        const {raw} = this.resolveRawOptions<SegmentedOption>(itemId, field);
        return raw.map((option) => ({
            value: option.value,
            label: this.host.t(option.label),
            icon: option.icon,
            iconSvg: option.iconSvg,
        }));
    }

    chipsOptionsWithState(
        itemId: string | undefined,
        field: Extract<SettingField, {kind: "chips";}>,
    ): {options: RenderedChipOption[]; asyncState?: AsyncOptionsState;} {
        const {raw, asyncState} = this.resolveRawOptions<ChipOption>(itemId, field);
        return {
            options: raw.map((option) => ({
                value: option.value,
                label: this.host.t(option.label),
                icon: option.icon,
                iconSvg: option.iconSvg,
            })),
            asyncState,
        };
    }

    chipsOptionsOf(field: Extract<SettingField, {kind: "chips";}>, itemId?: string): RenderedChipOption[] {
        return this.chipsOptionsWithState(itemId, field).options;
    }

    wheelOptionsWithState(
        itemId: string | undefined,
        field: Extract<SettingField, {kind: "wheel";}>,
    ): {options: {value: string; label: string;}[]; asyncState?: AsyncOptionsState;} {
        const {raw, asyncState} = this.resolveRawOptions<SettingOption>(itemId, field);
        return {
            options: raw.map((option) => ({value: option.value, label: this.host.t(option.label)})),
            asyncState,
        };
    }

    wheelOptionsOf(field: Extract<SettingField, {kind: "wheel";}>, itemId?: string): {value: string; label: string;}[] {
        return this.wheelOptionsWithState(itemId, field).options;
    }

    comboboxOptionsWithState(
        itemId: string | undefined,
        field: Extract<SettingField, {kind: "combobox";}>,
    ): {options: RenderedComboboxOption[]; asyncState?: AsyncOptionsState;} {
        const {raw, asyncState} = this.resolveRawOptions<ComboboxOption>(itemId, field);
        return {
            options: raw.map((option) => ({
                value: option.value,
                label: this.host.t(option.label),
                group: option.group ? this.host.t(option.group) : undefined,
                description: option.description ? this.host.t(option.description) : undefined,
                icon: option.icon,
                iconSvg: option.iconSvg,
            })),
            asyncState,
        };
    }

    radioOptionsWithState(
        itemId: string | undefined,
        field: Extract<SettingField, {kind: "radio";}>,
    ): {options: RenderedRadioOption[]; asyncState?: AsyncOptionsState;} {
        const {raw, asyncState} = this.resolveRawOptions<RadioOption>(itemId, field);
        return {
            options: raw.map((option) => ({
                value: option.value,
                label: this.host.t(option.label),
                description: option.description ? this.host.t(option.description) : undefined,
                badge: option.badge ? this.host.t(option.badge) : undefined,
                icon: option.icon,
                iconSvg: option.iconSvg,
                disabled: option.disabled,
            })),
            asyncState,
        };
    }

    radioOptionsOf(field: Extract<SettingField, {kind: "radio";}>, itemId?: string): RenderedRadioOption[] {
        return this.radioOptionsWithState(itemId, field).options;
    }

    formatRangeThumb(
        field: Extract<SettingField, {kind: "range";}>,
        value: number,
        thumb: "start" | "end",
    ): string {
        if (field.formatValue) {
            try {
                return String(field.formatValue(value, thumb));
            } catch (error) {
                this.host.reporter.report(
                    `range.${field.key}.formatValue`,
                    error,
                    false,
                    this.host.root?.ownerDocument,
                );
            }
        }
        return field.unit ? `${value}${this.host.t(field.unit)}` : String(value);
    }

    formatRangeSummary(
        field: Extract<SettingField, {kind: "range";}>,
        range: readonly [number, number],
    ): string {
        if (field.formatRange) {
            try {
                return String(field.formatRange([range[0], range[1]]));
            } catch (error) {
                this.host.reporter.report(
                    `range.${field.key}.formatRange`,
                    error,
                    false,
                    this.host.root?.ownerDocument,
                );
            }
        }
        const sep = field.separator ?? " – ";
        return `${this.formatRangeThumb(field, range[0], "start")}${sep}${this.formatRangeThumb(field, range[1], "end")}`;
    }

    private resolveStatusRenderOptions(
        itemId: string,
        field: Extract<SettingField, {kind: "status";}>,
        disabled: boolean,
        forceReload = false,
    ): StatusRenderOptions {
        const cacheKey = bindKey(itemId, field.key);
        const context = this.host.actionContext(itemId);
        let state: "loading" | "error" | undefined;
        let dynamicSnapshot: StatusSnapshot | undefined;

        if (field.statusProvider) {
            const cached = !forceReload ? this.statusCache.get(cacheKey) : undefined;
            if (cached) {
                state = cached.state;
                dynamicSnapshot = cached.snapshot;
            } else {
                const generation = this.asyncRenderGeneration;
                try {
                    const provided = field.statusProvider(context);
                    if (isThenable<StatusSnapshot>(provided)) {
                        state = "loading";
                        this.statusCache.set(cacheKey, {state: "loading"});
                        void Promise.resolve(provided).then(
                            (resolved) => {
                                if (generation !== this.asyncRenderGeneration) {
                                    return;
                                }
                                this.statusCache.set(cacheKey, {snapshot: resolved});
                                this.hydrateStatusDom(cacheKey, itemId, field);
                            },
                            (error) => {
                                if (generation !== this.asyncRenderGeneration) {
                                    return;
                                }
                                this.host.reporter.report(
                                    `status.${cacheKey}.statusProvider`,
                                    error,
                                    false,
                                    this.host.root?.ownerDocument,
                                );
                                this.statusCache.set(cacheKey, {state: "error"});
                                this.hydrateStatusDom(cacheKey, itemId, field);
                            },
                        );
                    } else {
                        dynamicSnapshot = provided;
                        this.statusCache.set(cacheKey, {snapshot: provided});
                    }
                } catch (error) {
                    this.host.reporter.report(
                        `status.${cacheKey}.statusProvider`,
                        error,
                        false,
                        this.host.root?.ownerDocument,
                    );
                    state = "error";
                    this.statusCache.set(cacheKey, {state: "error"});
                }
            }
        } else if (typeof field.value === "function") {
            try {
                const evaluated = field.value(context);
                dynamicSnapshot = typeof evaluated === "string" ? {value: evaluated} : evaluated;
            } catch (error) {
                this.host.reporter.report(
                    `status.${cacheKey}.value`,
                    error,
                    false,
                    this.host.root?.ownerDocument,
                );
                state = "error";
            }
        }

        const actionsHtml = (field.actions ?? [])
            .map((action) =>
                actionButtonHtml(
                    bindKey(itemId, action.key),
                    this.host.actionLabel(action.label, itemId),
                    {
                        disabled,
                        appearance: action.appearance,
                        tone: action.tone,
                        icon: action.icon,
                        iconSvg: action.iconSvg,
                    },
                )
            )
            .join("");

        const refreshable = field.refreshable ?? Boolean(field.statusProvider || typeof field.value === "function");
        const refreshLabel = field.refreshLabel ?
            this.host.t(field.refreshLabel) :
            this.host.t("panel.common.refresh");
        const copyLabel = this.host.t("panel.common.copy");

        if (state === "loading") {
            return {
                value: field.loadingText ? this.host.t(field.loadingText) : this.host.t("panel.status.loading"),
                tone: field.tone ?? "neutral",
                showDot: field.showDot,
                pulse: true,
                indeterminate: field.indeterminate ?? (field.progress !== undefined),
                progressMax: field.progressMax,
                showProgressText: field.showProgressText,
                monospace: field.monospace,
                copyable: false,
                refreshable,
                refreshLabel,
                copyLabel,
                actionsHtml,
                loading: true,
                disabled,
            };
        }
        if (state === "error") {
            return {
                value: field.errorText ? this.host.t(field.errorText) : this.host.t("panel.status.loadFailed"),
                tone: "danger",
                showDot: field.showDot,
                pulse: false,
                monospace: field.monospace,
                copyable: false,
                refreshable,
                refreshLabel,
                copyLabel,
                actionsHtml,
                disabled,
            };
        }

        const rawValue = dynamicSnapshot?.value ?? (typeof field.value === "string" ? field.value : "");
        const rawDetail = dynamicSnapshot?.detail ?? field.detail;
        const rawBadge = dynamicSnapshot?.badge ?? field.badge;
        const rawProgressText = dynamicSnapshot?.progressText ?? field.progressText;
        let resolvedCopyText = dynamicSnapshot?.copyText;
        if (resolvedCopyText === undefined && field.copyText !== undefined) {
            if (typeof field.copyText === "function") {
                try {
                    resolvedCopyText = String(field.copyText(context));
                } catch (error) {
                    this.host.reporter.report(
                        `status.${cacheKey}.copyText`,
                        error,
                        false,
                        this.host.root?.ownerDocument,
                    );
                }
            } else {
                resolvedCopyText = this.host.t(field.copyText);
            }
        }
        return {
            value: rawValue ? this.host.t(rawValue) : "",
            detail: rawDetail ? this.host.t(rawDetail) : undefined,
            tone: dynamicSnapshot?.tone ?? field.tone ?? "neutral",
            badge: rawBadge ? this.host.t(rawBadge) : undefined,
            showDot: field.showDot,
            pulse: field.pulse,
            progress: dynamicSnapshot?.progress ?? field.progress,
            progressMax: dynamicSnapshot?.progressMax ?? field.progressMax,
            progressText: rawProgressText ? this.host.t(rawProgressText) : undefined,
            showProgressText: field.showProgressText,
            indeterminate: dynamicSnapshot?.indeterminate ?? field.indeterminate,
            monospace: field.monospace,
            copyable: field.copyable === true,
            copyText: resolvedCopyText,
            copyLabel,
            refreshable,
            refreshLabel,
            actionsHtml,
            disabled,
        };
    }

    refreshStatus(encodedKey: string): void {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.host.visibleItemsAll().find((entry) => entry.id === itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "status";}> =>
                entry.kind === "status" && entry.key === key,
        );
        if (!item || !field) {
            return;
        }
        this.statusCache.delete(encodedKey);
        this.hydrateStatusDom(encodedKey, itemId, field, true);
    }

    private hydrateStatusDom(
        encodedKey: string,
        itemId: string,
        field: Extract<SettingField, {kind: "status";}>,
        forceReload = false,
    ): void {
        const root = this.host.root;
        if (!root || !root.isConnected) {
            return;
        }
        const c = this.host.classes;
        const escaped = escapeAttrValue(encodedKey);
        const readonly = this.host.readonlyGuard && isReadonlyHost();
        root.querySelectorAll<HTMLElement>(`[data-psp-status="${escaped}"]`).forEach((statusEl) => {
            const row = statusEl.closest<HTMLElement>(".config-item");
            const disabled = readonly || field.disabled === true || Boolean(row?.hasAttribute(UNAVAILABLE_ATTR));
            const opts = this.resolveStatusRenderOptions(itemId, field, disabled, forceReload);
            const html = statusContentHtml(c, encodedKey, opts);
            const temp = statusEl.ownerDocument.createElement("div");
            temp.innerHTML = html;
            const next = temp.firstElementChild;
            if (next) {
                statusEl.replaceWith(next);
            }
        });
    }

    kvListLabelsOf(field: Extract<SettingField, {kind: "kv-list";}>): KvListLabels {
        return {
            empty: field.emptyText ? this.host.t(field.emptyText) : this.host.t("panel.kvList.empty"),
            add: field.addLabel ? this.host.t(field.addLabel) : this.host.t("panel.common.add"),
            edit: this.host.t("panel.common.edit"),
            delete: this.host.t("panel.common.delete"),
            moveUp: this.host.t("panel.common.moveUp"),
            moveDown: this.host.t("panel.common.moveDown"),
        };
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
        rowDisabled: boolean,
        isChild: boolean,
    ): string {
        const c = this.host.classes;
        const panelRichText = this.host.isRichTextEnabled();
        const disabled = rowDisabled ||
            (field.kind !== "note" && field.kind !== "alert" && field.kind !== "heading" && field.kind !== "divider" && field.disabled === true);
        const richText = field.kind !== "note" && field.kind !== "divider" && field.richText !== undefined ?
            field.richText :
            panelRichText;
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
            case "select": {
                const resolved = this.selectOptionsWithState(item.id, field);
                return selectRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    resolved.options,
                    String(config[field.key] ?? field.default),
                    field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    field.className,
                    richText,
                    resolved.asyncState ?
                        {state: resolved.asyncState, statusLabel: this.asyncStatusLabel(resolved.asyncState, field)} :
                        undefined,
                );
            }
            case "segmented":
                return segmentedRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    this.segmentedOptionsOf(field, item.id),
                    String(config[field.key] ?? field.default),
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        animated: field.animated !== false,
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
                const resolved = this.chipsOptionsWithState(item.id, field);
                const {min, max} = resolveChipsLimits(field);
                return chipsRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    resolved.options,
                    selected,
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        layout: field.layout ?? "block",
                        showCheckIcon: field.showCheckIcon,
                        min,
                        max,
                        asyncState: resolved.asyncState,
                        statusLabel: resolved.asyncState ?
                            this.asyncStatusLabel(resolved.asyncState, field) :
                            undefined,
                        retryLabel: field.retryable === false ? undefined : this.host.t("panel.common.retry"),
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "wheel": {
                const resolved = this.wheelOptionsWithState(item.id, field);
                return wheelRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    resolved.options,
                    String(config[field.key] ?? field.default),
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        visibleItems: field.visibleItems,
                        itemHeight: field.itemHeight,
                        layout: field.layout ?? "row",
                        asyncState: resolved.asyncState,
                        statusLabel: resolved.asyncState ?
                            this.asyncStatusLabel(resolved.asyncState, field) :
                            undefined,
                        retryLabel: field.retryable === false ? undefined : this.host.t("panel.common.retry"),
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "tags": {
                const raw = config[field.key];
                const tags = Array.isArray(raw) ?
                    normalizeTagsValue(raw.filter((v): v is string => typeof v === "string"), field) :
                    normalizeTagsValue(field.default, field);
                return tagsRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    tags,
                    {
                        placeholder: field.placeholder ?
                            this.host.t(field.placeholder) :
                            this.host.t("panel.tags.placeholder"),
                        addLabel: this.host.t("panel.tags.add"),
                        clearLabel: this.host.t("panel.common.clear"),
                        clearable: field.clearable === true,
                        showAddButton: field.showAddButton !== false,
                        maxItems: field.maxItems,
                        removeLabelTemplate: this.host.t("panel.tags.remove"),
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        layout: field.layout ?? "block",
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "hotkey": {
                const value = normalizeHotkey(String(config[field.key] ?? field.default ?? ""));
                const defaultValue = normalizeHotkey(field.default);
                const clearable = (field.clearable ?? field.allowClear) === true;
                return hotkeyRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    value,
                    {
                        displayValue: formatHotkeyDisplay(value, isMacPlatform(this.host.root?.ownerDocument)),
                        placeholder: field.placeholder ?
                            this.host.t(field.placeholder) :
                            this.host.t("panel.hotkey.placeholder"),
                        defaultValue,
                        clearable,
                        allowReset: field.allowReset,
                        clearLabel: this.host.t("panel.common.clear"),
                        resetLabel: this.host.t("panel.common.reset"),
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "combobox": {
                const multiple = isComboboxMultiple(field);
                const clearable = (field.clearable ?? field.allowClear) === true;
                const val = normalizeComboboxValue(config[field.key], field).value;
                const resolved = this.comboboxOptionsWithState(item.id, field);
                return comboboxRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    resolved.options,
                    val,
                    {
                        multiple,
                        allowCustom: field.allowCustom,
                        clearable,
                        searchable: field.searchable !== false,
                        searchClearable: field.searchClearable === true,
                        maxMenuHeight: field.maxMenuHeight,
                        placeholder: field.placeholder ?
                            this.host.t(field.placeholder) :
                            this.host.t("panel.combobox.placeholder"),
                        searchPlaceholder: field.searchPlaceholder ?
                            this.host.t(field.searchPlaceholder) :
                            this.host.t("panel.combobox.searchPlaceholder"),
                        clearLabel: this.host.t("panel.common.clear"),
                        removeLabelTemplate: this.host.t("panel.tags.remove"),
                        asyncState: resolved.asyncState,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        layout: field.layout,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "kv-list": {
                const raw = config[field.key];
                const entries: KeyValueEntry[] = Array.isArray(raw) ?
                    normalizeKeyValueList(raw, field) :
                    normalizeKeyValueList(field.default, field);
                return kvListRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    entries,
                    {
                        enableToggle: field.enableToggle,
                        sortable: field.sortable,
                        addable: field.addable,
                        editable: field.editable,
                        deletable: field.deletable,
                        secretValue: field.secretValue,
                        maxItems: field.maxItems,
                        labels: this.kvListLabelsOf(field),
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "entity": {
                const multiple = isEntityMultiple(field);
                const val = normalizeEntityValue(config[field.key], field).value;
                const defaultPh = field.entityType === "notebook" ?
                    "panel.entity.placeholderNotebook" :
                    (field.entityType === "document" ?
                        "panel.entity.placeholderDocument" :
                        (field.entityType === "template" ?
                            "panel.entity.placeholderTemplate" :
                            (field.entityType === "workspace-file" ?
                                "panel.entity.placeholderWorkspaceFile" :
                                (field.entityType === "block" ?
                                    "panel.entity.placeholderBlock" :
                                    (field.entityType === "av" ?
                                        "panel.entity.placeholderAv" :
                                        "panel.entity.placeholderTag")))));
                return entityRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    val,
                    {
                        entityType: field.entityType,
                        multiple,
                        placeholder: field.placeholder ? this.host.t(field.placeholder) : this.host.t(defaultPh),
                        selectLabel: this.host.t("panel.common.select"),
                        clearLabel: this.host.t("panel.common.clear"),
                        removeLabelTemplate: this.host.t("panel.tags.remove"),
                        showIcon: field.showIcon,
                        resolvedMap: this.host.resolvedEntityMap?.(),
                        formatDisplay: field.formatDisplay,
                        minItems: multiple ? resolveEntityLimits(field).min : undefined,
                        ownerDocument: this.host.root?.ownerDocument,
                        clearable: field.clearable === true,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        layout: field.layout,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "icon": {
                const val = normalizeIconValue(config[field.key], field).value;
                const displayLabel = val ?
                    resolveIconDisplayLabel(val, {
                        symbolPrefix: field.symbolPrefix,
                        doc: this.host.root?.ownerDocument,
                    }) :
                    undefined;
                return iconRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    val,
                    {
                        placeholder: field.placeholder ?
                            this.host.t(field.placeholder) :
                            this.host.t("panel.icon.placeholder"),
                        clearLabel: this.host.t("panel.common.clear"),
                        clearable: field.clearable === true,
                        showCode: field.showCode !== false,
                        symbolPrefix: field.symbolPrefix,
                        displayLabel,
                        presets: field.presets,
                        showPresetsInline: field.showPresetsInline,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "file": {
                const multiple = isFileMultiple(field);
                const persisted = isFilePersisted(field);
                const objectFormat = isFileObjectFormat(field);
                const val = persisted ? normalizeFileValue(config[field.key], field).value : undefined;
                const dragDrop = field.dragDrop ?? (field.layout === "block" || multiple);
                const layout = field.layout ?? (multiple || dragDrop ? "block" : "row");
                return fileRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    val,
                    {
                        multiple,
                        objectFormat,
                        persisted,
                        accept: field.accept,
                        dragDrop,
                        showPreview: field.showPreview,
                        previewMaxLength: field.previewMaxLength,
                        showFileSize: field.showFileSize,
                        copyable: field.copyable === true,
                        downloadable: field.downloadable === true,
                        clearable: field.clearable === true,
                        layout,
                        labels: {
                            choose: field.buttonLabel ?
                                this.host.t(field.buttonLabel) :
                                this.host.t(multiple ? "panel.file.chooseMultiple" : "panel.file.choose"),
                            placeholder: field.placeholder ?
                                this.host.t(field.placeholder) :
                                this.host.t("panel.file.placeholder"),
                            dropHint: field.dropHint ?
                                this.host.t(field.dropHint) :
                                this.host.t("panel.file.dropHint"),
                            clear: this.host.t("panel.common.clear"),
                            copy: this.host.t("panel.common.copy"),
                            download: this.host.t("panel.common.download"),
                            removeTemplate: this.host.t("panel.file.remove"),
                        },
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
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
                        clearable: field.clearable === true,
                        showIcon: field.showIcon !== false,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "color": {
                const allowEmpty = isColorClearable(field);
                const clearable = (field.clearable ?? field.allowClear) === true;
                const alphaEnabled = isColorAlphaEnabled(field);
                const fallbackNormalized = normalizeColorForField(field.default, field, allowEmpty) ??
                    (allowEmpty ? "" : normalizeColorForField("#3575f0", field, false) ?? "#3575f0");
                const value = normalizeColorForField(config[field.key], field, allowEmpty) ?? fallbackNormalized;
                const presets = (field.presets ?? [])
                    .map((entry) => normalizeColorForField(entry, field, false))
                    .filter((entry): entry is string => Boolean(entry));
                return colorRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    value,
                    {
                        placeholder: this.colorPlaceholderOf(field),
                        clearLabel: this.host.t("panel.date.clear"),
                        clearable,
                        copyable: field.copyable === true,
                        copyLabel: field.copyable ? this.host.t("panel.common.copy") : undefined,
                        showCode: field.showCode !== false,
                        alpha: alphaEnabled,
                        alphaStep: alphaEnabled ? resolveColorAlphaStep(field) : undefined,
                        showAlphaSlider: field.showAlphaSlider,
                        showAlphaPercent: field.showAlphaPercent,
                        alphaLabel: alphaEnabled ? this.host.t("panel.color.alpha") : undefined,
                        fallbackColor: field.fallbackColor,
                        presets,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "radio": {
                const resolved = this.radioOptionsWithState(item.id, field);
                return radioRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    resolved.options,
                    String(config[field.key] ?? field.default),
                    {
                        appearance: field.appearance,
                        direction: field.direction,
                        columns: resolveRadioColumns(field.columns),
                        layout: field.layout ?? "block",
                        showIndicator: field.showIndicator,
                        showDescription: field.showDescription,
                        allowDeselect: field.allowDeselect,
                        asyncState: resolved.asyncState,
                        statusLabel: resolved.asyncState ?
                            this.asyncStatusLabel(resolved.asyncState, field) :
                            undefined,
                        retryLabel: field.retryable === false ? undefined : this.host.t("panel.common.retry"),
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "range": {
                const bounds = resolveRangeBounds(field);
                const pair = normalizeRangeValue(config[field.key], field).value;
                const ticks = resolveRangeTicks(field, (v) => this.formatRangeThumb(field, v, "start"))
                    .map((tick) => ({...tick, label: this.host.t(tick.label)}));
                const summaryText = this.formatRangeSummary(field, pair);
                const maxSummaryLen = Math.max(
                    summaryText.length,
                    this.formatRangeSummary(field, [bounds.min, bounds.min]).length,
                    this.formatRangeSummary(field, [bounds.min, bounds.max]).length,
                    this.formatRangeSummary(field, [bounds.max, bounds.max]).length,
                );
                return rangeRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    pair,
                    {
                        ...bounds,
                        pushable: field.pushable,
                        allowCross: field.allowCross,
                        draggableTrack: field.draggableTrack,
                        startText: this.formatRangeThumb(field, pair[0], "start"),
                        endText: this.formatRangeThumb(field, pair[1], "end"),
                        summaryText,
                        valueMinCh: Math.max(5, maxSummaryLen),
                        minLabel: this.host.t("panel.range.min"),
                        maxLabel: this.host.t("panel.range.max"),
                        separator: field.separator ?? " – ",
                        showValue: field.showValue,
                        showTooltip: field.showTooltip,
                        showInputs: field.showInputs,
                        ticks,
                        layout: field.layout,
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "heading": {
                const actionsHtml = (field.actions ?? [])
                    .map((action) =>
                        actionButtonHtml(
                            bindKey(item.id, action.key),
                            this.host.actionLabel(action.label, item.id),
                            {
                                disabled: rowDisabled,
                                appearance: action.appearance,
                                tone: action.tone,
                                icon: action.icon,
                                iconSvg: action.iconSvg,
                            },
                        )
                    )
                    .join("");
                return headingRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    {
                        description: field.description ? this.host.t(field.description) : "",
                        level: field.level,
                        icon: field.icon,
                        iconSvg: field.iconSvg,
                        badge: field.badge ? this.host.t(field.badge) : undefined,
                        badgeTone: field.badgeTone,
                        align: field.align,
                        divider: field.divider,
                        compact: field.compact,
                        actionsHtml,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "divider":
                return dividerRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    {
                        label: field.label ? this.host.t(field.label) : undefined,
                        labelAlign: field.labelAlign,
                        variant: field.variant,
                        spacing: field.spacing,
                        inset: field.inset,
                        isChild,
                        className: field.className,
                    },
                );
            case "status": {
                const statusOpts = this.resolveStatusRenderOptions(item.id, field, disabled);
                return statusRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    {
                        ...statusOpts,
                        description: field.description ? this.host.t(field.description) : "",
                        layout: field.layout,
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
                    swipeable: field.swipeable !== false,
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
                const noteFormat = field.format ?? (panelRichText ? "rich" : "plain");
                const toneIconHtml = field.tone && field.icon !== false ?
                    `<span class="${c.alertIcon}" aria-hidden="true">${
                        iconGlyphHtml(
                            typeof field.icon === "string" && field.icon ?
                                field.icon :
                                (field.tone === "success" ?
                                    "iconCheck" :
                                    (field.tone === "warning" ?
                                        "iconWarning" :
                                        (field.tone === "danger" ? "iconCloseRound" : "iconInfo"))),
                        )
                    }</span>` :
                    undefined;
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
                    field.actionsLayout ?? "column",
                    field.tone ?
                        {tone: field.tone, variant: field.variant, iconHtml: toneIconHtml} :
                        undefined,
                );
            }
            case "alert": {
                const rawText = field.text ?? field.description ?? "";
                const bodyHtml = renderAlertBodyHtml(
                    c,
                    rawText ? this.host.t(rawText) : "",
                    field.values,
                    field.labels,
                    richText,
                    this.host.root?.ownerDocument,
                );
                const actionsHtml = (field.actions ?? [])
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
                    .join("");
                return alertRowHtml(c, bindKey(item.id, field.key), {
                    title: field.title ? this.host.t(field.title) : undefined,
                    bodyHtml,
                    tone: field.tone,
                    variant: field.variant,
                    icon: field.icon,
                    iconSvg: field.iconSvg,
                    closable: field.closable,
                    closeLabel: this.host.t("panel.alert.close"),
                    actionsHtml,
                    actionsLayout: field.actionsLayout ?? "row",
                    compact: field.compact,
                    richText,
                    isChild,
                    className: field.className,
                });
            }
            case "checkbox-group": {
                const encoded = bindKey(item.id, field.key);
                const selected = normalizeCheckboxGroupValue(config[field.key], field).value;
                const issue6 = this.issue6;
                const resolved = issue6 ?
                    issue6.resolveCheckboxGroupOptions(encoded, field) :
                    {status: "ready" as const, options: field.options ?? []};
                let statusHtml = "";
                if (resolved.status === "loading") {
                    statusHtml = `<div class="${c.optionsStatus}">${
                        escapeHtml(field.loadingText ? this.host.t(field.loadingText) : this.host.t("panel.options.loading"))
                    }</div>`;
                } else if (resolved.status === "error" && resolved.options.length === 0) {
                    const retryBtn = field.retryable !== false ?
                        `<button class="b3-button b3-button--outline ${c.optionsRetry}" type="button" data-psp-issue6-retry="checkbox-group" data-psp-retry-key="${escapeHtml(encoded)}">${
                            escapeHtml(this.host.t("panel.common.retry"))
                        }</button>` :
                        "";
                    statusHtml = `<div class="${c.optionsStatus}"><span>${
                        escapeHtml(field.errorText ? this.host.t(field.errorText) : this.host.t("panel.options.loadFailed"))
                    }</span>${retryBtn}</div>`;
                }
                const labels = issue6 ?
                    issue6.checkboxGroupLabels() :
                    {
                        searchPlaceholder: this.host.t("panel.checkboxGroup.searchPlaceholder"),
                        selectAll: this.host.t("panel.checkboxGroup.selectAll"),
                        clearAll: this.host.t("panel.checkboxGroup.clearAll"),
                        invert: this.host.t("panel.checkboxGroup.invert"),
                        selectedOnly: this.host.t("panel.checkboxGroup.selectedOnly"),
                        selectedCountTemplate: this.host.t("panel.checkboxGroup.selectedCount"),
                        empty: this.host.t("panel.checkboxGroup.empty"),
                        noMatch: this.host.t("panel.checkboxGroup.noMatch"),
                        clear: this.host.t("panel.common.clear"),
                    };
                return checkboxGroupRowHtml(c, encoded, this.host.t(field.title), resolved.options, selected, field, labels, {
                    description: field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    richText,
                    statusHtml: statusHtml || undefined,
                    translate: (k) => this.host.t(k),
                });
            }
            case "sortable-list": {
                const encoded = bindKey(item.id, field.key);
                const issue6 = this.issue6;
                const resolved = issue6 ?
                    issue6.resolveSortableListOptions(encoded, field) :
                    {status: "ready" as const, options: field.options ?? []};
                let statusHtml = "";
                if (resolved.status === "loading") {
                    statusHtml = `<div class="${c.optionsStatus}">${
                        escapeHtml(field.loadingText ? this.host.t(field.loadingText) : this.host.t("panel.options.loading"))
                    }</div>`;
                } else if (resolved.status === "error" && resolved.options.length === 0) {
                    const retryBtn = field.retryable !== false ?
                        `<button class="b3-button b3-button--outline ${c.optionsRetry}" type="button" data-psp-issue6-retry="sortable-list" data-psp-retry-key="${escapeHtml(encoded)}">${
                            escapeHtml(this.host.t("panel.common.retry"))
                        }</button>` :
                        "";
                    statusHtml = `<div class="${c.optionsStatus}"><span>${
                        escapeHtml(field.errorText ? this.host.t(field.errorText) : this.host.t("panel.options.loadFailed"))
                    }</span>${retryBtn}</div>`;
                }
                const labels = issue6 ?
                    issue6.sortableListLabels() :
                    {
                        searchPlaceholder: this.host.t("panel.checkboxGroup.searchPlaceholder"),
                        selectAll: this.host.t("panel.checkboxGroup.selectAll"),
                        clearAll: this.host.t("panel.checkboxGroup.clearAll"),
                        invert: this.host.t("panel.checkboxGroup.invert"),
                        enabledCountTemplate: this.host.t("panel.sortableList.enabledCount"),
                        dragHandle: this.host.t("panel.sortableList.dragHandle"),
                        moveUp: this.host.t("panel.common.moveUp"),
                        moveDown: this.host.t("panel.common.moveDown"),
                        reset: this.host.t("panel.common.reset"),
                        locked: this.host.t("panel.sortableList.locked"),
                        empty: this.host.t("panel.sortableList.empty"),
                        clear: this.host.t("panel.common.clear"),
                    };
                return sortableListRowHtml(c, encoded, this.host.t(field.title), config[field.key], resolved.options, field, labels, {
                    description: field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    richText,
                    statusHtml: statusHtml || undefined,
                    translate: (k) => this.host.t(k),
                });
            }
            case "object-list": {
                const encoded = bindKey(item.id, field.key);
                const records = normalizeObjectListValue(config[field.key], field).value;
                const issue6 = this.issue6;
                const labels = issue6 ?
                    issue6.objectListLabels() :
                    {
                        add: this.host.t("panel.common.add"),
                        edit: this.host.t("panel.common.edit"),
                        delete: this.host.t("panel.common.delete"),
                        duplicate: this.host.t("panel.objectList.duplicate"),
                        moveUp: this.host.t("panel.common.moveUp"),
                        moveDown: this.host.t("panel.common.moveDown"),
                        dragHandle: this.host.t("panel.sortableList.dragHandle"),
                        empty: this.host.t("panel.objectList.empty"),
                        searchPlaceholder: this.host.t("panel.checkboxGroup.searchPlaceholder"),
                        countTemplate: this.host.t("panel.objectList.count"),
                        clear: this.host.t("panel.common.clear"),
                    };
                return objectListRowHtml(c, encoded, this.host.t(field.title), records, field, labels, {
                    description: field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    richText,
                    translate: (k) => this.host.t(k),
                });
            }
            case "duration": {
                const encoded = bindKey(item.id, field.key);
                const val = normalizeDurationValue(config[field.key], field).value;
                const labels = this.issue6 ?
                    this.issue6.durationLabels() :
                    {
                        unitLabel: (u: string) => this.host.t(`panel.duration.unit.${u}`),
                        clear: this.host.t("panel.common.clear"),
                    };
                return durationRowHtml(c, encoded, this.host.t(field.title), val, field, labels, {
                    description: field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    richText,
                    translate: (k) => this.host.t(k),
                });
            }
            case "date-range": {
                const encoded = bindKey(item.id, field.key);
                const val = normalizeDateRangeValue(config[field.key], field).value;
                const labels = this.issue6 ?
                    this.issue6.dateRangeLabels() :
                    {
                        startPlaceholder: this.host.t("panel.dateRange.startPlaceholder"),
                        endPlaceholder: this.host.t("panel.dateRange.endPlaceholder"),
                        clear: this.host.t("panel.common.clear"),
                    };
                return dateRangeRowHtml(c, encoded, this.host.t(field.title), val, field, labels, {
                    description: field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    richText,
                    translate: (k) => this.host.t(k),
                });
            }
            case "schedule": {
                const encoded = bindKey(item.id, field.key);
                const val = normalizeScheduleValue(config[field.key], field).value;
                const labels = this.issue6 ?
                    this.issue6.scheduleLabels() :
                    {
                        modeLabel: (m: string) => this.host.t(`panel.schedule.mode.${m}`),
                        every: this.host.t("panel.schedule.every"),
                        unitMinute: this.host.t("panel.schedule.unit.minute"),
                        unitHour: this.host.t("panel.schedule.unit.hour"),
                        atTime: this.host.t("panel.schedule.atTime"),
                        onDay: this.host.t("panel.schedule.onDay"),
                        daySuffix: this.host.t("panel.schedule.daySuffix"),
                        weekdays: this.host.t("panel.schedule.weekdays"),
                        weekdayShort: (d: number) => this.host.t(`panel.schedule.weekday.${d}`),
                        cronLabel: this.host.t("panel.schedule.cronLabel"),
                        nextRuns: this.host.t("panel.schedule.nextRuns"),
                        disabledText: this.host.t("panel.schedule.disabled"),
                    };
                return scheduleRowHtml(c, encoded, this.host.t(field.title), val, field, labels, {
                    description: field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    richText,
                    translate: (k) => this.host.t(k),
                });
            }
            case "spacing": {
                const encoded = bindKey(item.id, field.key);
                const val = normalizeSpacingValue(config[field.key], field).value;
                const labels = this.issue6 ?
                    this.issue6.spacingLabels() :
                    {
                        sideLabel: (s: string) => this.host.t(`panel.spacing.${s}`),
                        link: this.host.t("panel.spacing.link"),
                        unlink: this.host.t("panel.spacing.unlink"),
                        linkAxis: this.host.t("panel.spacing.linkAxis"),
                        reset: this.host.t("panel.common.reset"),
                    };
                return spacingRowHtml(c, encoded, this.host.t(field.title), val, field, labels, {
                    description: field.description ? this.host.t(field.description) : "",
                    disabled,
                    isChild,
                    richText,
                    translate: (k) => this.host.t(k),
                });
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
            case "number": {
                const numValue = Number(config[field.key] ?? field.default);
                return numberRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    numValue,
                    {
                        min: field.min,
                        max: field.max,
                        step: field.step,
                        unit: field.unit ? this.host.t(field.unit) : undefined,
                        placeholder: field.placeholder ? this.host.t(field.placeholder) : undefined,
                        clearable: field.clearable === true,
                        clearLabel: field.clearable ? this.host.t("panel.common.clear") : undefined,
                        monospace: field.monospace,
                        hasValidate: Boolean(field.validate),
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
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
                        showTooltip: field.showTooltip,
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
            case "text": {
                const encoded = bindKey(item.id, field.key);
                const value = String(config[field.key] ?? field.default);
                const hasEnhanced = Boolean(
                    field.secret || field.copyable || field.clearable || field.monospace || field.validate || (field.variables && field.variables.length > 0),
                );
                const varsHtml = field.variables && field.variables.length > 0 ?
                    templateVariablesBarHtml(c, encoded, field.variables, {
                        label: field.variablesLabel,
                        insertMode: field.variablesInsertMode,
                        maxVisible: field.variablesMaxVisible,
                        disabled,
                        insertLabelTemplate: this.host.t("panel.variables.insert"),
                        moreLabelTemplate: this.host.t("panel.variables.more"),
                        lessLabel: this.host.t("panel.variables.less"),
                        translate: (k) => this.host.t(k),
                    }) :
                    "";
                return textRowHtml(
                    c,
                    encoded,
                    this.host.t(field.title),
                    value,
                    {
                        placeholder: field.placeholder ? this.host.t(field.placeholder) : "",
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        inputType: field.inputType,
                        secret: field.secret,
                        revealable: field.secret ? field.revealable !== false : false,
                        copyable: field.copyable,
                        clearable: field.clearable === true,
                        monospace: field.monospace,
                        maxLength: field.maxLength,
                        autocomplete: field.autocomplete,
                        spellcheck: field.spellcheck,
                        hasValidate: Boolean(field.validate),
                        showLabel: hasEnhanced ? this.host.t("panel.password.show") : undefined,
                        hideLabel: hasEnhanced ? this.host.t("panel.password.hide") : undefined,
                        copyLabel: hasEnhanced ? this.host.t("panel.common.copy") : undefined,
                        clearLabel: hasEnhanced ? this.host.t("panel.common.clear") : undefined,
                        variablesBarHtml: varsHtml || undefined,
                        variablesPosition: field.variablesPosition,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "password": {
                const value = String(config[field.key] ?? field.default);
                return textRowHtml(
                    c,
                    bindKey(item.id, field.key),
                    this.host.t(field.title),
                    value,
                    {
                        placeholder: field.placeholder ? this.host.t(field.placeholder) : "",
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        secret: true,
                        revealable: field.revealable !== false,
                        copyable: field.copyable !== false,
                        clearable: field.clearable === true,
                        monospace: field.monospace !== false,
                        maxLength: field.maxLength,
                        autocomplete: field.autocomplete ?? "off",
                        hasValidate: Boolean(field.validate),
                        showLabel: this.host.t("panel.password.show"),
                        hideLabel: this.host.t("panel.password.hide"),
                        copyLabel: this.host.t("panel.common.copy"),
                        clearLabel: this.host.t("panel.common.clear"),
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
            case "textarea": {
                const encoded = bindKey(item.id, field.key);
                const value = String(config[field.key] ?? field.default);
                const varsHtml = field.variables && field.variables.length > 0 ?
                    templateVariablesBarHtml(c, encoded, field.variables, {
                        label: field.variablesLabel,
                        insertMode: field.variablesInsertMode,
                        maxVisible: field.variablesMaxVisible,
                        disabled,
                        insertLabelTemplate: this.host.t("panel.variables.insert"),
                        moreLabelTemplate: this.host.t("panel.variables.more"),
                        lessLabel: this.host.t("panel.variables.less"),
                        translate: (k) => this.host.t(k),
                    }) :
                    "";
                return textareaRowHtml(
                    c,
                    encoded,
                    this.host.t(field.title),
                    value,
                    {
                        placeholder: field.placeholder ? this.host.t(field.placeholder) : "",
                        description: field.description ? this.host.t(field.description) : "",
                        disabled,
                        rows: field.rows,
                        resize: field.resize,
                        maxLength: field.maxLength,
                        spellcheck: field.spellcheck,
                        copyable: field.copyable,
                        clearable: field.clearable === true,
                        monospace: field.monospace,
                        hasValidate: Boolean(field.validate),
                        copyLabel: field.copyable ? this.host.t("panel.common.copy") : undefined,
                        clearLabel: field.clearable ? this.host.t("panel.common.clear") : undefined,
                        variablesBarHtml: varsHtml || undefined,
                        variablesPosition: field.variablesPosition,
                        highlight: normalizeTextareaHighlight(field.highlight),
                        ownerDocument: this.host.root?.ownerDocument,
                        isChild,
                        className: field.className,
                        richText,
                    },
                );
            }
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
