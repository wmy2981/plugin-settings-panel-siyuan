/**
 * 思源插件设置面板主编排类。
 *
 * 完整支持：
 * - 思源原生 `Setting` 弹窗 / 移动端底部抽屉 / Electron 独立设置窗口（异步轮询 + `ownerDocument` 样式与快捷键隔离）
 * - 多页签 / 扁平化 / 无分类单页布局与实时热重排
 * - 全局搜索（快捷键、多语联合索引、安全 `<mark>` 高亮、滚动位置保持）
 * - 设置项折叠（动画、持久化、RTL 方向键、批量折叠/展开、开启自动展开）
 * - 移动端新版页签交互（自适应宽度、边缘渐隐、左右箭头与内容区左右滑动切页）
 * - 不可用设置灰显（按需只读回显磁盘旧配置 + 搜索末尾独立分组）
 * - 改完即落盘、防抖合并、在途输入保护、失败回滚与只读保护
 * - 所有面板自身能力均支持开发者初始化配置与运行时热更新，无全局单例
 */
import * as siyuanApi from "siyuan";
import type {
    Dialog,
    MobileSheetOptions,
    Plugin,
    Setting,
} from "siyuan";
import {unavailableReasons} from "../core/availability";
import {
    CollapseStateStore,
    hasCollapsibleSettings,
} from "../core/collapse-store";
import {
    confirmInDocument,
    openDialogInDocument,
    openInputDialogInDocument,
    openMobileSheetDialogInDocument,
    type ConfirmDialogOptions,
    type DialogOptions,
    type InputDialogOptions,
    type MobileSheetDialogOptions,
} from "../core/dialog";
import {ErrorReporter} from "../core/error";
import {
    isMobileFrontend,
    withoutMobileInputFocus,
} from "../core/frontend";
import {preheatDialogLayer} from "../core/layer";
import {createPanelLogger} from "../core/logger";
import {
    showMessageInDocument,
    type MessageType,
} from "../core/message";
import {isReadonlyHost} from "../core/storage-io";
import {normalizeConfig} from "../core/store";
import {TextResolver} from "../i18n/index";
import {
    normalizeItem,
    type CollapseMode,
    type EntityOption,
    type ItemConfig,
    type NormalizedSettingsItem,
    type PanelActionContext,
    type PanelCategory,
    type PanelDesktopLayoutOptions,
    type PanelLayoutMode,
    type PanelLifecycleContext,
    type PanelLogger,
    type ScheduleValue,
    type SettingField,
    type SettingsItemInput,
    type SettingsPanelConfig,
    type SettingsPanelOptions,
    type SettingsStoreAdapter,
    type SettingsWindowMode,
    type SpacingValue,
} from "../types";
import {PanelActions} from "./actions";
import {PanelCarousel} from "./carousel";
import {PanelCodeEditor} from "./code-editor";
import {
    createPanelClasses,
    DIALOG_SCOPE_ATTR,
    sanitizeScopeId,
    SCOPE_ATTR,
    type PanelClasses,
} from "./classes";
import {PanelCollapse} from "./collapse-dom";
import {PanelCombobox} from "./combobox";
import {ensurePanelCss} from "./css";
import {PanelEdits} from "./edits";
import {PanelHotkey} from "./hotkey";
import {PanelIssue6Controls} from "./issue6-controls";
import type {
    AsyncOptionsState,
    KvListLabels,
    RenderedComboboxOption,
    RenderedSelectOption,
} from "./html";
import {PanelLayout} from "./layout";
import {PanelP1Pickers} from "./p1-pickers";
import {PanelRender} from "./render";
import {
    parseBindKey,
    refreshChildMarks,
    refreshLastRow,
    rowsByItem,
    UNAVAILABLE_ATTR,
    UNAVAILABLE_PANE_ID,
} from "./rows";
import {
    PanelSearch,
    type SearchShortcutsConfig,
} from "./search-dom";
import {PanelSegmented} from "./segmented";
import {PanelSwipe} from "./swipe";
import {PanelTabs} from "./tabs";
import {PanelWheel} from "./wheel";

const ensureRegion = (parent: HTMLElement, className: string): HTMLElement => {
    const existing = parent.querySelector<HTMLElement>(`.${className}`);
    if (existing) {
        return existing;
    }
    const element = parent.ownerDocument.createElement("div");
    element.className = className;
    parent.append(element);
    return element;
};

const SAFE_CSS_VAR_PATTERN = /^--[a-zA-Z0-9_-]+$/;

const splitClassTokens = (raw?: string): string[] =>
    (raw ?? "").trim().split(/\s+/).filter(Boolean);

interface ResolvedConfig {
    title?: string;
    hideSingleTab: boolean;
    layout: PanelLayoutMode;
    windowMode: SettingsWindowMode;
    windowDialogTimeoutMs: number;
    windowDialogPollMs: number;
    desktopLayout: Required<PanelDesktopLayoutOptions>;
    mobileSheet: boolean | MobileSheetOptions;
    mobileNewTabBar: boolean;
    mobileSwipeToSwitch: boolean;
    mobilePreventInputAutoFocus: boolean;
    searchEnabled: boolean;
    searchPlaceholder?: string;
    searchClearable: boolean;
    searchBackdropBlur: boolean;
    searchShortcuts: SearchShortcutsConfig;
    searchLocales: readonly Record<string, string>[];
    collapseAnimate: boolean;
    collapseAutoExpandOnEnable: boolean;
    showUnavailable: boolean;
    unavailableLoadStoredConfig: boolean;
    rememberTabEnabled: boolean;
    rememberTabStorageName: string;
    rememberTabVerifyWrite: boolean;
    debounceMs: number;
    readonlyGuard: boolean;
    readonlyNotice: boolean;
    preheatLayer: boolean;
    injectCss: boolean;
    customCss: string;
    styleVars: Record<string, string>;
    styleClassName: string;
    dialogClassName: string;
    richText: boolean;
    disableTextSelection: boolean;
    onChange?: (itemId: string, config: ItemConfig) => void;
    onOpen?: (context: PanelLifecycleContext) => void;
    onClose?: () => void;
    onRender?: (context: PanelLifecycleContext) => void;
    onTabChange?: (tabId: string, previousTabId: string | undefined) => void;
}

const resolveSearchShortcuts = (
    raw: boolean | {find?: boolean; slash?: boolean; escape?: boolean;} | undefined,
): SearchShortcutsConfig => {
    if (raw === false) {
        return {find: false, slash: false, escape: false};
    }
    if (typeof raw === "object" && raw !== null) {
        return {
            find: raw.find !== false,
            slash: raw.slash !== false,
            escape: raw.escape !== false,
        };
    }
    return {find: true, slash: true, escape: true};
};

const resolveConfig = (options: SettingsPanelConfig): ResolvedConfig => {
    const searchObj = typeof options.search === "object" && options.search !== null ? options.search : undefined;
    const collapseObj = typeof options.collapse === "object" && options.collapse !== null ? options.collapse : undefined;
    const unavailableObj = typeof options.unavailable === "object" && options.unavailable !== null ?
        options.unavailable :
        undefined;
    const rememberObj = typeof options.rememberTab === "object" && options.rememberTab !== null ?
        options.rememberTab :
        undefined;

    return {
        title: options.title,
        hideSingleTab: options.hideSingleTab === true,
        layout: options.layout ?? "tabs",
        windowMode: options.windowMode ?? "follow",
        windowDialogTimeoutMs: options.windowDialogTimeoutMs ?? 30000,
        windowDialogPollMs: options.windowDialogPollMs ?? 50,
        desktopLayout: {
            maxWidth: options.desktopLayout?.maxWidth ?? 900,
            minWidth: options.desktopLayout?.minWidth ?? 280,
            narrowBreakpoint: options.desktopLayout?.narrowBreakpoint ?? 750,
            narrowGutter: options.desktopLayout?.narrowGutter ?? 24,
            wideGutter: options.desktopLayout?.wideGutter ?? 48,
            viewportPollMs: options.desktopLayout?.viewportPollMs ?? 250,
        },
        mobileSheet: options.mobile?.sheet ?? true,
        mobileNewTabBar: options.mobile?.newTabBar !== false,
        mobileSwipeToSwitch: options.mobile?.swipeToSwitch !== false,
        mobilePreventInputAutoFocus: options.mobile?.preventInputAutoFocus !== false,
        searchEnabled: options.search === false ? false : (searchObj?.enabled !== false),
        searchPlaceholder: searchObj?.placeholder,
        searchClearable: searchObj?.clearable !== false,
        searchBackdropBlur: searchObj?.backdropBlur === true,
        searchShortcuts: resolveSearchShortcuts(searchObj?.shortcuts),
        searchLocales: searchObj?.locales ?? [],
        collapseAnimate: collapseObj?.animate !== false,
        collapseAutoExpandOnEnable: collapseObj?.autoExpandOnEnable !== false,
        showUnavailable: options.unavailable === true ? true : (unavailableObj?.show === true),
        unavailableLoadStoredConfig: unavailableObj?.loadStoredConfig !== false,
        rememberTabEnabled: options.rememberTab === false ? false : (rememberObj?.enabled !== false),
        rememberTabStorageName: rememberObj?.storageName ?? "panel-state",
        rememberTabVerifyWrite: rememberObj?.verifyWrite !== false,
        debounceMs: options.editing?.debounceMs ?? 400,
        readonlyGuard: options.editing?.readonlyGuard !== false,
        readonlyNotice: options.editing?.readonlyNotice !== false,
        preheatLayer: options.preheatLayer !== false,
        injectCss: options.style?.injectCss !== false,
        customCss: options.style?.customCss ?? "",
        styleVars: options.style?.vars ? {...options.style.vars} : {},
        styleClassName: options.style?.className ?? "",
        dialogClassName: options.style?.dialogClassName ?? "",
        richText: options.richText !== false,
        disableTextSelection: options.disableTextSelection === true,
        onChange: options.onChange,
        onOpen: options.onOpen,
        onClose: options.onClose,
        onRender: options.onRender,
        onTabChange: options.onTabChange,
    };
};

export class SettingsPanel {
    readonly plugin: Plugin;
    readonly store: SettingsStoreAdapter;
    readonly classes: PanelClasses;
    readonly scopeId: string;
    readonly logger: PanelLogger;
    readonly reporter: ErrorReporter;
    readonly resolver: TextResolver;
    readonly collapseStore: CollapseStateStore;

    private config: ResolvedConfig;
    private categoryList: PanelCategory[];
    private allItemsList: NormalizedSettingsItem[];
    private itemsById = new Map<string, NormalizedSettingsItem>();
    private readonly collapseActionItems = new Set<string>();

    private setting?: Setting;
    private dialog?: Dialog;
    private windowDialogTimer?: number;
    private disposed = false;
    private unavailableConfigs = new Map<string, ItemConfig>();
    private unavailableConfigsLoaded = false;
    private collapseUnsubscribe?: () => void;
    private collapseModeUnsubscribe?: () => void;
    private showGeneration = 0;
    private pendingMessages: {text: string; timeout?: number; type?: MessageType;}[] = [];
    private appliedStyleVars: string[] = [];
    private appliedPanelClasses: string[] = [];
    private appliedDialogClasses: string[] = [];

    private readonly layoutManager: PanelLayout;
    private readonly edits: PanelEdits;
    private readonly tabs: PanelTabs;
    private readonly swipe: PanelSwipe;
    private readonly search: PanelSearch;
    private readonly collapse: PanelCollapse;
    private readonly segmented: PanelSegmented;
    private readonly wheel: PanelWheel;
    private readonly carousel: PanelCarousel;
    private readonly codeEditor: PanelCodeEditor;
    private readonly hotkey: PanelHotkey;
    private readonly combobox: PanelCombobox;
    private readonly p1Pickers: PanelP1Pickers;
    private readonly issue6: PanelIssue6Controls;
    private readonly renderer: PanelRender;
    private readonly actions: PanelActions;

    constructor(options: SettingsPanelOptions) {
        this.plugin = options.plugin;
        this.store = options.store;
        this.classes = createPanelClasses(options.style?.classPrefix);
        this.scopeId = sanitizeScopeId(options.style?.scopeId ?? options.plugin.name);
        this.logger = createPanelLogger(`${options.plugin.name}:settings-panel`, {
            logger: options.logger,
        });
        this.reporter = new ErrorReporter(options.plugin.name, this.logger, options.onError);
        this.resolver = new TextResolver(options.plugin, options.i18n);
        this.config = resolveConfig(options);
        this.categoryList = [...(options.categories ?? [])];
        this.allItemsList = options.items.map(normalizeItem);
        this.rebuildItemIndex();

        const collapseObj = typeof options.collapse === "object" && options.collapse !== null ?
            options.collapse :
            undefined;
        const initialCollapseMode: CollapseMode = options.collapse === false ?
            "disabled" :
            (collapseObj?.mode ?? "expanded");
        this.collapseStore = new CollapseStateStore(options.plugin, {
            mode: initialCollapseMode,
            persist: collapseObj?.persist !== false,
            storageName: collapseObj?.storageName ?? "collapse-state",
            verifyWrite: collapseObj?.verifyWrite !== false,
            logger: this.logger,
        });

        this.layoutManager = new PanelLayout(this);
        this.edits = new PanelEdits(this);
        this.tabs = new PanelTabs(this);
        this.swipe = new PanelSwipe(this);
        this.search = new PanelSearch(this);
        this.collapse = new PanelCollapse(this, this.collapseStore);
        this.segmented = new PanelSegmented(this);
        this.wheel = new PanelWheel(this);
        this.carousel = new PanelCarousel(this);
        this.codeEditor = new PanelCodeEditor(this);
        this.hotkey = new PanelHotkey(this);
        this.combobox = new PanelCombobox(this);
        this.p1Pickers = new PanelP1Pickers(this);
        this.issue6 = new PanelIssue6Controls(this);
        this.renderer = new PanelRender(this, this.collapse, this.issue6);
        this.actions = new PanelActions(
            this,
            this.edits,
            this.collapse,
            this.segmented,
            this.wheel,
            this.carousel,
            this.hotkey,
            this.combobox,
            this.p1Pickers,
        );
    }

    // ------------------------------------------------------------ 公开状态与宿主能力

    get isOpen(): boolean {
        return Boolean(this.setting || this.dialog);
    }

    get root(): HTMLElement | undefined {
        return this.dialog?.element;
    }

    /** 当前面板根元素（`.${classes.root}`），未打开时返回 `undefined`。 */
    get panelElement(): HTMLElement | undefined {
        return this.dialog?.element.querySelector<HTMLElement>(`.${this.classes.root}`) ?? undefined;
    }

    get currentTab(): string | undefined {
        return this.tabs.current;
    }

    get categories(): readonly PanelCategory[] {
        return this.categoryList;
    }

    get hasCategories(): boolean {
        return this.categoryList.length > 0;
    }

    get hideSingleTab(): boolean {
        return this.config.hideSingleTab;
    }

    get desktopLayout(): Required<PanelDesktopLayoutOptions> {
        return this.config.desktopLayout;
    }

    get debounceMs(): number {
        return this.config.debounceMs;
    }

    get autoExpandOnEnable(): boolean {
        return this.config.collapseAutoExpandOnEnable;
    }

    get collapseAnimate(): boolean {
        return this.config.collapseAnimate;
    }

    get readonlyGuard(): boolean {
        return this.config.readonlyGuard;
    }

    get rememberTabEnabled(): boolean {
        return this.config.rememberTabEnabled;
    }

    get rememberTabStorageName(): string {
        return this.config.rememberTabStorageName;
    }

    get rememberTabVerifyWrite(): boolean {
        return this.config.rememberTabVerifyWrite;
    }

    get searchShortcuts(): SearchShortcutsConfig {
        return this.config.searchShortcuts;
    }

    get searchLocales(): readonly Record<string, string>[] {
        return this.config.searchLocales;
    }

    get collapseActionItemIds(): readonly string[] {
        return [...this.collapseActionItems];
    }

    get items(): readonly NormalizedSettingsItem[] {
        return this.visibleItemsAll();
    }

    findItem(itemId: string): NormalizedSettingsItem | undefined {
        const item = this.itemsById.get(itemId);
        if (!item) {
            return undefined;
        }
        return unavailableReasons(item, this.logger).length === 0 ? item : undefined;
    }

    private rebuildItemIndex(): void {
        this.itemsById = new Map(this.allItemsList.map((item) => [item.id, item]));
    }

    t(key: string, fallback?: string): string {
        return this.resolver.t(key, fallback);
    }

    isDisposed(): boolean {
        return this.disposed;
    }

    isCurrentGeneration(generation: number): boolean {
        return generation === this.showGeneration;
    }

    isSearchEnabled(): boolean {
        return this.config.searchEnabled;
    }

    isSearchActive(): boolean {
        return this.search.isActive;
    }

    isShowUnavailable(): boolean {
        return this.config.showUnavailable;
    }

    isCollapseEnabled(): boolean {
        return this.collapseStore.isEnabled();
    }

    isFlatEffective(): boolean {
        if (!this.hasCategories) {
            return true;
        }
        return this.config.layout === "flat";
    }

    isMobileNewTabBarEnabled(): boolean {
        return this.config.mobileNewTabBar;
    }

    isSwipeEnabled(): boolean {
        return this.config.mobileNewTabBar && this.config.mobileSwipeToSwitch;
    }

    isRichTextEnabled(): boolean {
        return this.config.richText;
    }

    isSearchClearable(): boolean {
        return this.config.searchClearable;
    }

    isSearchBackdropBlurEnabled(): boolean {
        return this.config.searchBackdropBlur;
    }

    searchPlaceholder(): string | undefined {
        return this.config.searchPlaceholder;
    }

    isTextSelectionDisabled(): boolean {
        return this.config.disableTextSelection;
    }

    isFrozen(): boolean {
        return this.edits.isFrozen;
    }

    visibleItemsAll(): NormalizedSettingsItem[] {
        return this.allItemsList.filter((item) => unavailableReasons(item, this.logger).length === 0);
    }

    visibleItems(category: string): NormalizedSettingsItem[] {
        return this.visibleItemsAll().filter((item) => item.category.includes(category));
    }

    unavailableItemsAll(): NormalizedSettingsItem[] {
        return this.allItemsList.filter((item) => unavailableReasons(item, this.logger).length > 0);
    }

    unavailableItems(category: string): NormalizedSettingsItem[] {
        return this.unavailableItemsAll().filter((item) => item.category.includes(category));
    }

    unavailableConfigOf(item: NormalizedSettingsItem): ItemConfig | undefined {
        return this.unavailableConfigs.get(item.id);
    }

    selectOptionsOf(field: Extract<SettingField, {kind: "select";}>, itemId?: string): RenderedSelectOption[] {
        return this.renderer.selectOptionsOf(field, itemId);
    }

    segmentedOptionsOf(field: Extract<SettingField, {kind: "segmented";}>, itemId?: string): {value: string; label: string;}[] {
        return this.renderer.segmentedOptionsOf(field, itemId);
    }

    chipsOptionsOf(field: Extract<SettingField, {kind: "chips";}>, itemId?: string): {value: string; label: string;}[] {
        return this.renderer.chipsOptionsOf(field, itemId);
    }

    wheelOptionsOf(field: Extract<SettingField, {kind: "wheel";}>, itemId?: string): {value: string; label: string;}[] {
        return this.renderer.wheelOptionsOf(field, itemId);
    }

    comboboxOptionsOf(
        itemId: string,
        field: Extract<SettingField, {kind: "combobox";}>,
    ): {options: RenderedComboboxOption[]; asyncState?: AsyncOptionsState;} {
        return this.renderer.comboboxOptionsWithState(itemId, field);
    }

    kvListLabelsOf(field: Extract<SettingField, {kind: "kv-list";}>): KvListLabels {
        return this.renderer.kvListLabelsOf(field);
    }

    isHotkeyRecording(): boolean {
        return this.hotkey.isRecording();
    }

    isComboboxOpen(): boolean {
        return this.combobox.isOpen();
    }

    syncHotkeyValue(wrap: HTMLElement, encodedKey: string, value: string): void {
        this.hotkey.syncDisplay(wrap, encodedKey, value);
    }

    syncComboboxValue(container: HTMLElement, encodedKey: string, value: string | readonly string[]): void {
        this.combobox.syncDisplay(container, encodedKey, value);
    }

    commitHotkeyValue(encodedKey: string, value: string): void {
        this.edits.commitControl(encodedKey, value);
    }

    commitComboboxValue(encodedKey: string, value: string | string[]): void {
        this.edits.commitControl(encodedKey, value);
    }

    commitControl(encodedKey: string, value: unknown): void {
        this.edits.commitControl(encodedKey, value);
    }

    resolvedEntityMap(): ReadonlyMap<string, EntityOption> {
        return this.p1Pickers.resolvedEntityMap;
    }

    syncEntityValue(container: HTMLElement, encodedKey: string, value: string | readonly string[]): void {
        this.p1Pickers.syncEntityDisplay(container, encodedKey, value);
    }

    syncIconValue(wrap: HTMLElement, encodedKey: string, value: string): void {
        this.p1Pickers.syncIconDisplay(wrap, encodedKey, value);
    }

    syncFileValue(container: HTMLElement, encodedKey: string, value: unknown): void {
        this.p1Pickers.syncFileDisplay(container, encodedKey, value);
    }

    syncDurationValue(wrap: HTMLElement, encodedKey: string, value: number): void {
        this.issue6.syncDurationDisplay(wrap, encodedKey, value);
    }

    syncDateRangeValue(wrap: HTMLElement, encodedKey: string, value: {start: string; end: string;}): void {
        this.issue6.syncDateRangeDisplay(wrap, encodedKey, value);
    }

    syncScheduleValue(wrap: HTMLElement, encodedKey: string, value: unknown): void {
        this.issue6.syncScheduleDisplay(wrap, encodedKey, value as ScheduleValue | string);
    }

    syncSpacingValue(wrap: HTMLElement, encodedKey: string, value: unknown): void {
        this.issue6.syncSpacingDisplay(wrap, encodedKey, value as SpacingValue);
    }

    syncCheckboxGroupValue(container: HTMLElement, encodedKey: string, value: readonly string[]): void {
        this.issue6.syncCheckboxGroupDisplay(container, encodedKey, value);
    }

    syncSortableListValue(encodedKey: string, value: unknown): void {
        this.issue6.syncSortableListDisplay(encodedKey, value);
    }

    syncObjectListValue(encodedKey: string, value: readonly Record<string, unknown>[]): void {
        this.issue6.syncObjectListDisplay(encodedKey, value);
    }

    confirmDialog(options: ConfirmDialogOptions): Dialog {
        return this.confirm(options);
    }

    invalidateSearchIndex(): void {
        this.search.invalidateIndex();
    }

    buildActionContext(itemId: string): PanelActionContext {
        return this.actionContext(itemId);
    }

    retryAsyncOptions(encodedKey: string): void {
        this.renderer.retryAsyncOptions(encodedKey);
    }

    refreshStatus(encodedKey: string): void {
        this.renderer.refreshStatus(encodedKey);
    }

    radioOptionsOf(
        field: Extract<SettingField, {kind: "radio";}>,
        itemId?: string,
    ): {value: string; label: string; description?: string; badge?: string;}[] {
        return this.renderer.radioOptionsOf(field, itemId);
    }

    onAsyncOptionsHydrated(
        encodedKey: string,
        fieldKind: "select" | "segmented" | "chips" | "wheel" | "combobox" | "radio",
    ): void {
        this.edits.invalidateControlIndex();
        this.search.invalidateIndex();
        if (fieldKind === "wheel") {
            this.wheel.syncAll(false);
        } else if (fieldKind === "segmented") {
            const panel = this.panelElement;
            if (panel) {
                this.segmented.bind(panel);
            }
        } else if (fieldKind === "combobox") {
            this.combobox.refreshAsyncOptions(encodedKey);
        }
        if (this.search.isActive) {
            this.search.refilter();
        }
    }

    carouselSlidesOf(
        item: NormalizedSettingsItem,
        field: Extract<SettingField, {kind: "carousel";}>,
    ): {value: string; title?: string; description?: string; badge?: string;}[] {
        return this.renderer.carouselSlidesOf(item, field);
    }

    syncSegmentedValue(container: HTMLElement, value: string, animate: boolean): void {
        this.segmented.selectValue(container, value, animate);
    }

    syncSegmentedTrack(track: HTMLElement, animate: boolean): void {
        this.segmented.syncTrack(track, animate);
    }

    syncWheelValue(container: HTMLElement, value: string, animate: boolean): void {
        this.wheel.selectValue(container, value, animate);
    }

    syncCarouselValue(container: HTMLElement, value: string): void {
        this.carousel.selectValue(container, value, false);
    }

    commitWheelValue(encodedKey: string, value: string): void {
        this.edits.commitControl(encodedKey, value);
    }

    commitCarouselValue(encodedKey: string, value: string): void {
        this.edits.commitControl(encodedKey, value);
    }

    notifyCarouselSlideChange(encodedKey: string, value: string, index: number): void {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.itemsById.get(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "carousel";}> =>
                entry.kind === "carousel" && entry.key === key,
        );
        const handler = field?.onSlideChange;
        if (!handler) {
            return;
        }
        this.reporter.guardSilent(`carousel.${itemId}.${key}.onSlideChange`, () =>
            handler(value, index, this.actions.actionContext(itemId))
        );
    }

    syncSegmentedLayout(): void {
        this.segmented.syncAll(false);
        this.wheel.syncAll(false);
        this.codeEditor.syncAll();
    }

    syncCodeEditor(textarea: HTMLTextAreaElement): void {
        this.codeEditor.syncTextarea(textarea);
    }

    formatSliderValue(itemId: string, key: string, value: number): string {
        const item = this.itemsById.get(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "slider";}> =>
                entry.kind === "slider" && entry.key === key,
        );
        return field ? this.renderer.formatSliderValue(field, value) : String(value);
    }

    formatRangeThumb(itemId: string, key: string, value: number, thumb: "start" | "end"): string {
        const item = this.itemsById.get(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "range";}> =>
                entry.kind === "range" && entry.key === key,
        );
        return field ? this.renderer.formatRangeThumb(field, value, thumb) : String(value);
    }

    formatRangeSummary(itemId: string, key: string, range: readonly [number, number]): string {
        const item = this.itemsById.get(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "range";}> =>
                entry.kind === "range" && entry.key === key,
        );
        return field ? this.renderer.formatRangeSummary(field, range) : `${range[0]} – ${range[1]}`;
    }

    formatStepperValue(itemId: string, key: string, value: number): string {
        const item = this.itemsById.get(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "stepper";}> =>
                entry.kind === "stepper" && entry.key === key,
        );
        return field ? this.renderer.formatStepperValue(field, value) : String(value);
    }

    formatDateValue(itemId: string, key: string, value: string): string {
        const item = this.itemsById.get(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "date";}> =>
                entry.kind === "date" && entry.key === key,
        );
        return field ? this.renderer.formatDateValue(field, value) : value;
    }

    colorPlaceholderOf(itemId: string, key: string): string {
        const item = this.itemsById.get(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "color";}> =>
                entry.kind === "color" && entry.key === key,
        );
        return field ? this.renderer.colorPlaceholderOf(field) : this.t("panel.color.default");
    }

    actionContext(itemId: string): PanelActionContext {
        return this.actions.actionContext(itemId);
    }

    actionLabel(label: string | ((context: PanelActionContext) => string), itemId: string): string {
        return this.actions.actionLabel(label, itemId);
    }

    async updateItemConfig(itemId: string, patch: ItemConfig): Promise<void> {
        await this.edits.commitPatch(itemId, patch);
    }

    syncCustomFields(itemId: string, config: ItemConfig): void {
        this.renderer.syncCustomFields(itemId, config);
    }

    isItemCollapsedInDom(itemId: string): boolean {
        return this.collapse.isItemCollapsedInDom(itemId);
    }

    setItemCollapse(itemId: string, collapsed: boolean): void {
        this.collapse.setItemCollapse(itemId, collapsed);
    }

    setItemDomCollapsed(
        pane: HTMLElement,
        itemId: string,
        rows: HTMLElement[],
        collapsed: boolean,
        animate: boolean,
    ): void {
        this.collapse.setItemDomCollapsed(pane, itemId, rows, collapsed, animate);
    }

    syncAllCollapseStates(): void {
        this.collapse.syncAllCollapseStates();
    }

    refilterSearch(): void {
        this.search.refilter();
    }

    cancelSwipe(): void {
        this.swipe.cancel();
    }

    activateTab(id: string): void {
        this.tabs.activateTab(id);
    }

    commitSwipeTab(id: string): void {
        this.tabs.commitSwipeTab(id);
    }

    notifyChange(itemId: string, config: ItemConfig): void {
        this.config.onChange?.(itemId, config);
    }

    notifyTabChange(tabId: string, previousTabId: string | undefined): void {
        const handler = this.config.onTabChange;
        if (handler) {
            this.reporter.guardSilent("panel.onTabChange", () => handler(tabId, previousTabId));
        }
    }

    /** 立即冲刷待写输入并重绘已打开的面板（便于扩展或自定义控件主动刷新）。 */
    refresh(): void {
        this.applyPanelLayout();
    }

    /** 登记包含「全部折叠 / 全部展开」按钮的条目 id（供内置设置项工厂调用）。 */
    registerCollapseActionItem(itemId: string): void {
        this.collapseActionItems.add(itemId);
        this.collapse.syncCollapseActionButtons();
    }

    /** 在面板所属窗口中显示一条 toast（自动兼容 Electron 独立设置窗口）。 */
    showMessage(text: string, timeout?: number, type?: MessageType): void {
        if (this.dialog) {
            showMessageInDocument(this.dialog.element.ownerDocument, text, timeout, type);
            return;
        }
        if (this.setting) {
            this.pendingMessages.push({text, timeout, type});
            return;
        }
        showMessageInDocument(undefined, text, timeout, type);
    }

    /** 在面板所属窗口中打开自定义对话框（自动兼容 Electron 独立设置窗口）。 */
    openDialog(options: DialogOptions): Dialog {
        return openDialogInDocument(this.dialog, options);
    }

    /** 在面板所属窗口中打开自适应移动端抽屉/桌面端对话框（自动兼容 Electron 独立设置窗口）。 */
    openMobileSheetDialog(options: MobileSheetDialogOptions): Dialog {
        return openMobileSheetDialogInDocument(this.dialog, options);
    }

    /** 在面板所属窗口中打开单输入框对话框（自动兼容 Electron 独立设置窗口）。 */
    openInputDialog(options: InputDialogOptions): Dialog {
        return openInputDialogInDocument(this.dialog, options);
    }

    /** 在面板所属窗口中打开确认框（自动兼容 Electron 独立设置窗口）。 */
    confirm(options: ConfirmDialogOptions): Dialog;
    confirm(
        title: string,
        text: string,
        confirmCallback?: (dialog?: Dialog) => void,
        cancelCallback?: (dialog: Dialog) => void,
        isDelete?: boolean,
        extraAction?: {label: string; callback: () => void;},
        confirmLabel?: string,
    ): void;
    confirm(
        optionsOrTitle: ConfirmDialogOptions | string,
        text?: string,
        confirmCallback?: (dialog?: Dialog) => void,
        cancelCallback?: (dialog: Dialog) => void,
        isDelete?: boolean,
        extraAction?: {label: string; callback: () => void;},
        confirmLabel?: string,
    ): Dialog | void {
        if (typeof optionsOrTitle === "string") {
            confirmInDocument(
                this.dialog,
                optionsOrTitle,
                text ?? "",
                confirmCallback,
                cancelCallback,
                isDelete,
                extraAction,
                confirmLabel,
            );
            return;
        }
        return confirmInDocument(this.dialog, optionsOrTitle);
    }

    // ------------------------------------------------------------ 运行时开发者配置热更新 API

    /** 切换面板布局（多页签 / 扁平化），打开状态下立即重排并保留静默期输入。 */
    setLayout(mode: PanelLayoutMode): void {
        if (this.config.layout === mode) {
            return;
        }
        this.config.layout = mode;
        this.applyPanelLayout();
    }

    /** 设置打开方式（下次打开面板时生效）。 */
    setWindowMode(mode: SettingsWindowMode): void {
        this.config.windowMode = mode;
    }

    /** 启用或禁用面板全局搜索，打开状态下立即显隐搜索框与快捷键。 */
    setSearchEnabled(enabled: boolean): void {
        if (this.config.searchEnabled === enabled) {
            return;
        }
        this.config.searchEnabled = enabled;
        this.applySearchAvailability();
    }

    /** 切换设置项折叠模式（禁用 / 默认展开 / 默认折叠），打开状态下立即同步。 */
    setCollapseMode(mode: CollapseMode): void {
        this.collapseStore.setMode(mode);
    }

    /** 启用或禁用移动端新版页签交互（含自适应宽度、渐隐箭头与左右滑动切页）。 */
    setMobileNewTabBar(enabled: boolean): void {
        if (this.config.mobileNewTabBar === enabled) {
            return;
        }
        this.config.mobileNewTabBar = enabled;
        this.applyMobileTabBarStyle();
    }

    /** 启用或禁用面板内文字选择（输入框、多行文本框与可编辑区域仍允许选中）。 */
    setDisableTextSelection(disabled: boolean): void {
        if (this.config.disableTextSelection === disabled) {
            return;
        }
        this.config.disableTextSelection = disabled;
        this.root?.querySelector<HTMLElement>(`.${this.classes.root}`)?.classList.toggle(
            this.classes.noSelect,
            disabled,
        );
    }

    /** 启用或禁用不可用条目灰显，打开状态下立即显隐并按需读取磁盘旧值。 */
    setShowUnavailable(show: boolean): void {
        if (this.config.showUnavailable === show) {
            return;
        }
        this.config.showUnavailable = show;
        if (show && this.dialog) {
            void this.loadUnavailableConfigs(this.showGeneration);
        }
        this.applyUnavailableVisibility();
    }

    /** 批量折叠或展开全部包含子项的条目，返回实际处理的条目数量。 */
    async setAllCollapsed(collapsed: boolean, excludeIds?: readonly string[]): Promise<number> {
        const excluded = new Set(excludeIds ?? []);
        const ids = this.allItemsList
            .filter((item) =>
                !excluded.has(item.id) &&
                (hasCollapsibleSettings(item) || (item.kind === "group" && unavailableReasons(item, this.logger).length > 0))
            )
            .map((item) => item.id);
        const count = await this.collapseStore.setAllCollapsed(ids, collapsed);
        if (this.search.isActive) {
            this.collapse.syncAllCollapseStates(true);
        }
        return count;
    }

    /** 动态替换面板条目清单（打开状态下冲刷待写输入并重绘）。 */
    setItems(items: readonly SettingsItemInput[]): void {
        this.allItemsList = items.map(normalizeItem);
        this.rebuildItemIndex();
        this.search.invalidateIndex();
        this.unavailableConfigs = new Map();
        this.unavailableConfigsLoaded = false;
        if (this.dialog) {
            this.applyPanelLayout();
            if (this.config.showUnavailable) {
                void this.loadUnavailableConfigs(this.showGeneration);
            }
        }
    }

    /** 动态替换分类页签清单（打开状态下冲刷待写输入并重绘）。 */
    setCategories(categories: readonly PanelCategory[]): void {
        this.categoryList = [...categories];
        this.search.invalidateIndex();
        if (this.dialog) {
            this.applyPanelLayout();
        }
    }

    /** 批量热更新面板开发者配置。 */
    updateConfig(patch: Partial<SettingsPanelConfig>): void {
        let needRerender = false;
        let needCssRefresh = false;

        if (patch.title !== undefined) {
            this.config.title = patch.title;
        }
        if (patch.categories !== undefined) {
            this.categoryList = [...patch.categories];
            needRerender = true;
        }
        if (patch.hideSingleTab !== undefined && patch.hideSingleTab !== this.config.hideSingleTab) {
            this.config.hideSingleTab = patch.hideSingleTab;
            needRerender = true;
        }
        if (patch.layout !== undefined && patch.layout !== this.config.layout) {
            this.config.layout = patch.layout;
            needRerender = true;
        }
        if (patch.windowMode !== undefined) {
            this.config.windowMode = patch.windowMode;
        }
        if (patch.windowDialogTimeoutMs !== undefined) {
            this.config.windowDialogTimeoutMs = patch.windowDialogTimeoutMs;
        }
        if (patch.windowDialogPollMs !== undefined) {
            this.config.windowDialogPollMs = patch.windowDialogPollMs;
        }
        if (patch.desktopLayout !== undefined) {
            this.config.desktopLayout = {
                ...this.config.desktopLayout,
                ...patch.desktopLayout,
            };
            needCssRefresh = true;
            if (this.dialog && !isMobileFrontend()) {
                this.layoutManager.applyPanelWidth();
            }
        }
        if (patch.mobile !== undefined) {
            if (patch.mobile.sheet !== undefined) {
                this.config.mobileSheet = patch.mobile.sheet;
            }
            if (patch.mobile.newTabBar !== undefined) {
                this.config.mobileNewTabBar = patch.mobile.newTabBar;
                this.applyMobileTabBarStyle();
            }
            if (patch.mobile.swipeToSwitch !== undefined) {
                this.config.mobileSwipeToSwitch = patch.mobile.swipeToSwitch;
                if (!this.isSwipeEnabled()) {
                    this.swipe.cancel();
                }
            }
            if (patch.mobile.preventInputAutoFocus !== undefined) {
                this.config.mobilePreventInputAutoFocus = patch.mobile.preventInputAutoFocus;
            }
        }
        if (patch.search !== undefined) {
            const searchObj = typeof patch.search === "object" && patch.search !== null ? patch.search : undefined;
            if (patch.search === false) {
                this.config.searchEnabled = false;
            } else if (patch.search === true) {
                this.config.searchEnabled = true;
            } else if (searchObj?.enabled !== undefined) {
                this.config.searchEnabled = searchObj.enabled !== false;
            }
            if (searchObj?.placeholder !== undefined && searchObj.placeholder !== this.config.searchPlaceholder) {
                this.config.searchPlaceholder = searchObj.placeholder;
                needRerender = true;
            }
            if (searchObj?.clearable !== undefined && searchObj.clearable !== this.config.searchClearable) {
                this.config.searchClearable = searchObj.clearable;
                needRerender = true;
            }
            if (searchObj?.backdropBlur !== undefined) {
                this.config.searchBackdropBlur = searchObj.backdropBlur === true;
            }
            if (searchObj?.shortcuts !== undefined) {
                this.config.searchShortcuts = resolveSearchShortcuts(searchObj.shortcuts);
            }
            if (searchObj?.locales !== undefined) {
                this.config.searchLocales = searchObj.locales;
            }
            this.applySearchAvailability();
        }
        if (patch.collapse !== undefined) {
            if (patch.collapse === false) {
                this.collapseStore.setMode("disabled");
            } else if (patch.collapse === true) {
                if (!this.collapseStore.isEnabled()) {
                    this.collapseStore.setMode("expanded");
                }
            } else {
                if (patch.collapse.mode !== undefined) {
                    this.collapseStore.setMode(patch.collapse.mode);
                }
                if (patch.collapse.animate !== undefined) {
                    this.config.collapseAnimate = patch.collapse.animate;
                }
                if (patch.collapse.autoExpandOnEnable !== undefined) {
                    this.config.collapseAutoExpandOnEnable = patch.collapse.autoExpandOnEnable;
                }
                if (patch.collapse.persist !== undefined) {
                    this.collapseStore.setPersist(patch.collapse.persist);
                }
            }
        }
        if (patch.unavailable !== undefined) {
            const unavailableObj = typeof patch.unavailable === "object" && patch.unavailable !== null ?
                patch.unavailable :
                undefined;
            if (unavailableObj?.loadStoredConfig !== undefined) {
                this.config.unavailableLoadStoredConfig = unavailableObj.loadStoredConfig;
            }
            const nextShow = patch.unavailable === true ? true : (unavailableObj?.show ?? false);
            this.setShowUnavailable(nextShow);
        }
        if (patch.rememberTab !== undefined) {
            const rememberObj = typeof patch.rememberTab === "object" && patch.rememberTab !== null ?
                patch.rememberTab :
                undefined;
            this.config.rememberTabEnabled = patch.rememberTab === false ? false : (rememberObj?.enabled !== false);
            if (rememberObj?.storageName !== undefined) {
                this.config.rememberTabStorageName = rememberObj.storageName;
            }
            if (rememberObj?.verifyWrite !== undefined) {
                this.config.rememberTabVerifyWrite = rememberObj.verifyWrite;
            }
        }
        if (patch.editing !== undefined) {
            if (patch.editing.debounceMs !== undefined) {
                this.config.debounceMs = patch.editing.debounceMs;
            }
            if (patch.editing.readonlyGuard !== undefined) {
                this.config.readonlyGuard = patch.editing.readonlyGuard;
                needRerender = true;
            }
            if (patch.editing.readonlyNotice !== undefined) {
                this.config.readonlyNotice = patch.editing.readonlyNotice;
            }
        }
        if (patch.preheatLayer !== undefined) {
            this.config.preheatLayer = patch.preheatLayer;
        }
        if (patch.i18n !== undefined) {
            this.resolver.updateOptions(patch.i18n);
            needRerender = true;
        }
        if (patch.style !== undefined) {
            if (patch.style.injectCss !== undefined) {
                this.config.injectCss = patch.style.injectCss;
            }
            if (patch.style.customCss !== undefined) {
                this.config.customCss = patch.style.customCss;
                needCssRefresh = true;
            }
            if (patch.style.vars !== undefined) {
                this.config.styleVars = {...patch.style.vars};
            }
            if (patch.style.className !== undefined) {
                this.config.styleClassName = patch.style.className;
            }
            if (patch.style.dialogClassName !== undefined) {
                this.config.dialogClassName = patch.style.dialogClassName;
            }
            if (this.dialog) {
                this.applyCustomStyles();
            }
        }
        if (patch.richText !== undefined && patch.richText !== this.config.richText) {
            this.config.richText = patch.richText;
            needRerender = true;
        }
        if (patch.disableTextSelection !== undefined) {
            this.setDisableTextSelection(patch.disableTextSelection);
        }
        if (patch.onError !== undefined) {
            this.reporter.setOnError(patch.onError);
        }
        if (patch.onChange !== undefined) {
            this.config.onChange = patch.onChange;
        }
        if (patch.onOpen !== undefined) {
            this.config.onOpen = patch.onOpen;
        }
        if (patch.onClose !== undefined) {
            this.config.onClose = patch.onClose;
        }
        if (patch.onRender !== undefined) {
            this.config.onRender = patch.onRender;
        }
        if (patch.onTabChange !== undefined) {
            this.config.onTabChange = patch.onTabChange;
        }
        if (needCssRefresh && this.dialog && this.config.injectCss) {
            ensurePanelCss(
                this.dialog.element.ownerDocument,
                this.classes,
                this.scopeId,
                this.config.desktopLayout.narrowBreakpoint,
                this.config.customCss,
            );
        }
        if (needRerender && this.dialog) {
            this.applyPanelLayout();
        }
    }

    // ------------------------------------------------------------ 生命周期

    /** 打开设置面板（`show()` 的别名）。 */
    open(): void {
        this.show();
    }

    show(): void {
        if (this.setting || this.dialog) {
            return;
        }
        const openInWindow = this.shouldOpenInWindow();
        const mobile = isMobileFrontend();
        this.logger.info("opening settings panel", {
            frontend: mobile ? "mobile" : "desktop",
            items: this.allItemsList.length,
            settingsWindow: openInWindow,
            windowMode: this.config.windowMode,
        });

        const generation = ++this.showGeneration;
        this.tabs.resetForShow();
        this.unavailableConfigs = new Map();
        this.unavailableConfigsLoaded = false;
        this.swipe.dispose();
        this.search.dispose();
        this.segmented.dispose();
        this.wheel.dispose();
        this.carousel.dispose();
        this.codeEditor.dispose();
        this.hotkey.dispose();
        this.combobox.dispose();
        this.p1Pickers.dispose();
        this.issue6.dispose();
        this.pendingMessages = [];

        const handleDestroy = (): void => {
            void this.edits.flushPending();
            void this.tabs.saveTab(generation);
            this.renderer.disposeCustomFields();
            this.setting = undefined;
            this.dialog = undefined;
            this.pendingMessages = [];
            this.appliedStyleVars = [];
            this.appliedPanelClasses = [];
            this.appliedDialogClasses = [];
            this.edits.reset();
            this.layoutManager.stopViewportWatch();
            this.swipe.dispose();
            this.tabs.cancelRevealFrame();
            this.tabs.unwatchTabBarEdges();
            this.search.dispose();
            this.segmented.dispose();
            this.wheel.dispose();
            this.carousel.dispose();
            this.codeEditor.dispose();
            this.hotkey.dispose();
            this.combobox.dispose();
            this.p1Pickers.dispose();
            this.issue6.dispose();
            this.collapseUnsubscribe?.();
            this.collapseUnsubscribe = undefined;
            this.collapseModeUnsubscribe?.();
            this.collapseModeUnsubscribe = undefined;
            this.collapse.clearAllCollapseAnimations();
            const onClose = this.config.onClose;
            if (onClose) {
                this.reporter.guardSilent("panel.onClose", () => onClose());
            }
        };

        const title = this.config.title ?
            this.t(this.config.title) :
            (this.plugin.displayName || this.plugin.name);

        // 移动端优先调用思源官方原生底部抽屉 API（openMobileSheetDialog），旧版不支持或关闭时自动回退 Setting/Dialog
        const nativeMobileSheet = mobile && this.config.mobileSheet !== false ?
            (siyuanApi as {openMobileSheetDialog?: typeof siyuanApi.openMobileSheetDialog;}).openMobileSheetDialog :
            undefined;
        if (typeof nativeMobileSheet === "function") {
            let sheetDialog: Dialog | undefined;
            const sheetOptions: MobileSheetOptions = typeof this.config.mobileSheet === "object" ?
                this.config.mobileSheet :
                {initiallyExpanded: true};
            const openSheet = () => {
                sheetDialog = nativeMobileSheet({
                    title,
                    content: '<div class="b3-dialog__content"></div>',
                    mobileSheet: sheetOptions,
                    destroyCallback: handleDestroy,
                });
            };
            try {
                if (this.config.mobilePreventInputAutoFocus) {
                    withoutMobileInputFocus(openSheet);
                } else {
                    openSheet();
                }
            } catch {
                sheetDialog = undefined;
            }
            if (sheetDialog) {
                this.attachDialog(sheetDialog, generation);
                return;
            }
        }

        const setting = new siyuanApi.Setting({
            openInWindow,
            destroyCallback: handleDestroy,
        });
        this.setting = setting;

        const openDialog = () => {
            setting.open(title);
        };

        try {
            if (this.config.mobilePreventInputAutoFocus) {
                withoutMobileInputFocus(openDialog);
            } else {
                openDialog();
            }
        } catch (error) {
            this.setting = undefined;
            this.reporter.report("settings.open", error);
            return;
        }

        const dialog = setting.dialog;
        if (dialog) {
            this.attachDialog(dialog, generation);
            return;
        }
        if (openInWindow) {
            this.waitForWindowDialog(setting, generation);
            return;
        }
        this.setting = undefined;
        this.reporter.report("settings.open", new Error("the host did not create a settings dialog"));
    }

    private shouldOpenInWindow(): boolean {
        if (this.config.windowMode === "window") {
            return true;
        }
        if (this.config.windowMode === "dialog") {
            return false;
        }
        return window.siyuan?.config?.system?.settingsWindow === true;
    }

    private waitForWindowDialog(setting: Setting, generation: number): void {
        const started = Date.now();
        this.clearWindowDialogTimer();
        this.windowDialogTimer = window.setInterval(() => {
            if (this.disposed || generation !== this.showGeneration || this.setting !== setting) {
                this.clearWindowDialogTimer();
                return;
            }
            const dialog = setting.dialog;
            if (!dialog) {
                if (Date.now() - started < this.config.windowDialogTimeoutMs) {
                    return;
                }
                this.clearWindowDialogTimer();
                this.reporter.report("settings.open", new Error("the settings window did not create a dialog"));
                this.close();
                return;
            }
            this.clearWindowDialogTimer();
            this.logger.info("settings window created dialog", {elapsedMs: Date.now() - started});
            this.attachDialog(dialog, generation);
        }, this.config.windowDialogPollMs);
    }

    private clearWindowDialogTimer(): void {
        if (this.windowDialogTimer === undefined) {
            return;
        }
        window.clearInterval(this.windowDialogTimer);
        this.windowDialogTimer = undefined;
    }

    private attachDialog(dialog: Dialog, generation: number): void {
        this.dialog = dialog;
        const mobile = isMobileFrontend();
        const ownerDoc = dialog.element.ownerDocument;

        if (this.config.injectCss) {
            ensurePanelCss(
                ownerDoc,
                this.classes,
                this.scopeId,
                this.config.desktopLayout.narrowBreakpoint,
                this.config.customCss,
            );
        }
        if (this.config.preheatLayer) {
            preheatDialogLayer(dialog, this.classes.root);
        }
        dialog.element.querySelector<HTMLElement>(".b3-dialog__container")
            ?.setAttribute(DIALOG_SCOPE_ATTR, this.scopeId);

        const body = dialog.element.querySelector<HTMLElement>(".b3-dialog__body");
        if (!body) {
            this.reporter.report("settings.open", new Error("the settings dialog has no body"));
            this.close();
            return;
        }
        const content = ensureRegion(body, "b3-dialog__content");
        content.innerHTML = `<div class="config ${this.classes.root}${
            mobile ? ` ${this.classes.mobile}` : ""
        }" ${SCOPE_ATTR}="${this.scopeId}"></div>`;

        if (mobile) {
            this.layoutManager.applySheetLayout();
        } else {
            this.layoutManager.applyDesktopLayout();
        }

        this.applyCustomStyles();
        this.render();
        this.hideActionBar();

        this.collapseUnsubscribe?.();
        this.collapseUnsubscribe = this.collapseStore.subscribe(() => {
            this.collapse.syncAllCollapseStates();
        });
        this.collapseModeUnsubscribe?.();
        this.collapseModeUnsubscribe = this.collapseStore.subscribeMode(() => {
            this.collapse.applyCollapseAvailability();
        });
        if (!this.collapseStore.isLoaded) {
            void this.collapse.loadCollapseStates(generation);
        }
        if (this.config.showUnavailable) {
            void this.loadUnavailableConfigs(generation);
        }
        void this.tabs.restoreTab(generation);

        if (this.config.readonlyGuard && this.config.readonlyNotice && isReadonlyHost()) {
            this.showMessage(this.t("panel.readonlyTip"), 5000);
        }
        const queued = this.pendingMessages.splice(0);
        queued.forEach((item) => {
            showMessageInDocument(ownerDoc, item.text, item.timeout, item.type);
        });
        const onOpen = this.config.onOpen;
        if (onOpen) {
            const context = this.buildLifecycleContext();
            if (context) {
                this.reporter.guardSilent("panel.onOpen", () => onOpen(context));
            }
        }
    }

    close(): void {
        if (this.setting || this.dialog) {
            this.logger.info("closing settings panel");
        }
        this.clearWindowDialogTimer();
        this.pendingMessages = [];
        if (this.setting) {
            this.setting.close();
        } else {
            this.dialog?.destroy();
        }
    }

    dispose(): void {
        this.disposed = true;
        this.renderer.disposeCustomFields();
        this.close();
        this.swipe.dispose();
        this.segmented.dispose();
        this.wheel.dispose();
        this.carousel.dispose();
        this.codeEditor.dispose();
        this.hotkey.dispose();
        this.combobox.dispose();
        this.p1Pickers.dispose();
        this.issue6.dispose();
        this.collapse.clearAllCollapseAnimations();
        this.collapseUnsubscribe?.();
        this.collapseUnsubscribe = undefined;
        this.collapseModeUnsubscribe?.();
        this.collapseModeUnsubscribe = undefined;
        this.collapseStore.dispose();
        this.actions.dispose();
    }

    // ------------------------------------------------------------ 渲染与同步

    private buildLifecycleContext(): PanelLifecycleContext | undefined {
        const dialogElement = this.dialog?.element;
        const panel = this.panelElement;
        if (!dialogElement || !panel) {
            return undefined;
        }
        return {
            panel,
            dialogElement,
            ownerDocument: dialogElement.ownerDocument,
            classes: this.classes,
            scopeId: this.scopeId,
            isMobile: isMobileFrontend(),
            isFlat: this.isFlatEffective(),
            currentTab: this.tabs.current,
        };
    }

    private applyCustomStyles(): void {
        const dialogElement = this.dialog?.element;
        const panel = this.panelElement;
        if (!dialogElement || !panel) {
            return;
        }
        for (const name of this.appliedStyleVars) {
            panel.style.removeProperty(name);
        }
        const nextVars: string[] = [];
        for (const [name, value] of Object.entries(this.config.styleVars)) {
            if (!SAFE_CSS_VAR_PATTERN.test(name) || typeof value !== "string") {
                continue;
            }
            panel.style.setProperty(name, value);
            nextVars.push(name);
        }
        this.appliedStyleVars = nextVars;

        for (const cls of this.appliedPanelClasses) {
            panel.classList.remove(cls);
        }
        const nextPanelClasses = splitClassTokens(this.config.styleClassName);
        if (nextPanelClasses.length > 0) {
            panel.classList.add(...nextPanelClasses);
        }
        this.appliedPanelClasses = nextPanelClasses;

        const container = dialogElement.querySelector<HTMLElement>(".b3-dialog__container");
        if (container) {
            for (const cls of this.appliedDialogClasses) {
                container.classList.remove(cls);
            }
            const nextDialogClasses = splitClassTokens(this.config.dialogClassName);
            if (nextDialogClasses.length > 0) {
                container.classList.add(...nextDialogClasses);
            }
            this.appliedDialogClasses = nextDialogClasses;
        }
        this.segmented.syncAll(false);
        this.wheel.syncAll(false);
        this.codeEditor.syncAll();
    }

    private render(): void {
        this.tabs.setCurrent(this.renderer.render());
        this.applyCustomStyles();
        const onRender = this.config.onRender;
        if (onRender) {
            const context = this.buildLifecycleContext();
            if (context) {
                this.reporter.guardSilent("panel.onRender", () => onRender(context));
            }
        }
    }

    bindPanel(panel: HTMLElement, full: boolean): void {
        this.edits.invalidateControlIndex();
        this.search.invalidateIndex();
        this.actions.bindControls(panel);
        this.issue6.bind(panel);
        this.codeEditor.bind(panel);
        this.p1Pickers.hydrateEntities(panel);
        if (!full) {
            return;
        }
        this.tabs.bindTabs(panel);
        this.swipe.bind(panel);
        this.search.bind(panel);
        this.segmented.bind(panel);
        this.wheel.bind(panel);
        this.carousel.bind(panel);
        this.applySearchAvailability();
        this.collapse.syncCollapseActionButtons();
        if (isMobileFrontend()) {
            this.layoutManager.refreshMobileLayout();
        }
    }

    private applySearchAvailability(): void {
        const root = this.root;
        if (!root) {
            return;
        }
        const enabled = this.config.searchEnabled;
        root.querySelector<HTMLElement>(`.${this.classes.search}`)?.classList.toggle("fn__none", !enabled);
        if (!enabled) {
            const input = root.querySelector<HTMLInputElement>("[data-psp-search]");
            if (input) {
                input.value = "";
            }
            this.search.updateSearch("");
        }
        const mobile = isMobileFrontend();
        const panel = root.querySelector<HTMLElement>(`.${this.classes.root}`);
        const blur = Boolean(panel) && !mobile && enabled && this.config.searchBackdropBlur;
        panel?.classList.toggle(this.classes.searchBlur, blur);
        if (mobile) {
            this.layoutManager.syncSearchOverlay();
            this.layoutManager.syncMobileSearchCollapseSpace();
        } else if (blur) {
            this.layoutManager.refreshSearchOverlay();
        } else {
            this.layoutManager.syncSearchOverlay();
        }
    }

    private applyMobileTabBarStyle(): void {
        const panel = this.root?.querySelector<HTMLElement>(`.${this.classes.root}`);
        if (!panel) {
            return;
        }
        const enabled = isMobileFrontend() && this.config.mobileNewTabBar;
        if (!enabled) {
            this.swipe.cancel();
        }
        panel.classList.toggle(this.classes.mobileNewTabBar, enabled);
        this.tabs.refreshTabBarEdges();
        if (isMobileFrontend()) {
            this.layoutManager.syncMobileSearchCollapseSpace();
        }
    }

    private applyPanelLayout(): void {
        if (!this.root) {
            return;
        }
        void this.edits.flushPending().then(() => {
            if (!this.dialog) {
                return;
            }
            this.swipe.dispose();
            this.search.dispose();
            this.segmented.dispose();
            this.wheel.dispose();
            this.carousel.dispose();
            this.codeEditor.dispose();
            this.hotkey.dispose();
            this.combobox.dispose();
            this.p1Pickers.dispose();
            this.issue6.dispose();
            this.render();
            if (!this.isFlatEffective()) {
                this.tabs.restoreLastTab();
            }
        });
    }

    applyUnavailableVisibility(): void {
        const root = this.root;
        if (!root) {
            return;
        }
        const c = this.classes;
        const show = this.config.showUnavailable;
        root.querySelector<HTMLElement>(`.${c.root}`)?.classList.toggle(c.showUnavailable, show);
        if (this.search.isActive) {
            this.search.refilter();
            return;
        }
        root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
            const dedicated = pane.dataset.pspTabPanel === UNAVAILABLE_PANE_ID;
            pane.querySelectorAll<HTMLElement>(`[${UNAVAILABLE_ATTR}]`).forEach((row) => {
                row.classList.toggle("fn__none", !show);
            });
            pane.querySelector<HTMLElement>(`.${c.categoryEmpty}`)?.classList.toggle("fn__none", show);
            refreshLastRow(pane, c);
            refreshChildMarks(rowsByItem(pane), c);
            if (dedicated) {
                pane.classList.add("fn__none");
            }
        });
        this.segmented.syncAll(false);
        this.wheel.syncAll(false);
        this.codeEditor.syncAll();
    }

    private async loadUnavailableConfigs(generation: number): Promise<void> {
        const items = this.unavailableItemsAll();
        if (
            !this.dialog ||
            !this.config.unavailableLoadStoredConfig ||
            !this.store.readRaw ||
            items.length === 0 ||
            this.unavailableConfigsLoaded
        ) {
            return;
        }
        this.unavailableConfigsLoaded = true;
        const reads = await Promise.all(items.map(async (item) => ({
            item,
            stored: await this.store.readRaw?.(item.id),
        })));
        if (generation !== this.showGeneration || !this.dialog) {
            return;
        }
        reads.forEach(({item, stored}) => {
            const config = normalizeConfig(
                item.settings,
                stored,
                (message) => this.logger.warn(`${item.id}: ${message}`),
            );
            this.unavailableConfigs.set(item.id, config);
            this.edits.applyConfig(item.id, config);
        });
    }

    private hideActionBar(): void {
        this.dialog?.element.querySelector<HTMLElement>(".b3-dialog__action")?.classList.add("fn__none");
    }
}
