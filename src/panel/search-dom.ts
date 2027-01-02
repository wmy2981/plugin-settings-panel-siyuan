/**
 * 设置面板全局搜索的 DOM 侧控制：过滤显隐、多语联合索引、安全 `<mark>` 高亮、快捷键与滚动位置恢复。
 */
import {stripRichText} from "../core/rich-text";
import {
    fieldOf,
    highlightSegments,
    matchIndex,
    parseQuery,
    type SearchField,
    type SearchIndex,
    type SearchRecord,
} from "../core/search";
import type {TextResolver} from "../i18n/index";
import type {
    NormalizedSettingsItem,
    PanelActionContext,
    PanelCategory,
    PanelLogger,
    SettingField,
} from "../types";
import {
    TABBAR_HEIGHT_VAR,
    type PanelClasses,
} from "./classes";
import {
    refreshChildMarks,
    refreshLastRow,
    rowsByItem,
    SINGLE_PAGE_PANE_ID,
    UNAVAILABLE_PANE_ID,
} from "./rows";

const SHOW_TEXT = 4;
const TABBAR_ANIM_MS = 200;

const isEditingControl = (element: Element | null): boolean => {
    if (!element) {
        return false;
    }
    const tag = element.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (element as HTMLElement).isContentEditable;
};

interface SearchSnapshot {
    content: number;
    views: number;
    panes: Map<string, number>;
}

export interface SearchShortcutsConfig {
    find: boolean;
    slash: boolean;
    escape: boolean;
}

export interface PanelSearchHost {
    readonly root: HTMLElement | undefined;
    readonly isOpen: boolean;
    readonly classes: PanelClasses;
    readonly logger: PanelLogger;
    readonly resolver: TextResolver;
    readonly categories: readonly PanelCategory[];
    readonly searchShortcuts: SearchShortcutsConfig;
    readonly searchLocales: readonly Record<string, string>[];
    readonly hasCategories: boolean;
    isSearchEnabled(): boolean;
    isShowUnavailable(): boolean;
    isFlatEffective(): boolean;
    visibleItems(category: string): NormalizedSettingsItem[];
    visibleItemsAll(): NormalizedSettingsItem[];
    unavailableItemsAll(): NormalizedSettingsItem[];
    unavailableItems(category: string): NormalizedSettingsItem[];
    selectOptionsOf(field: Extract<SettingField, {kind: "select";}>, itemId?: string): {value: string; label: string; group?: string;}[];
    segmentedOptionsOf(field: Extract<SettingField, {kind: "segmented";}>, itemId?: string): {value: string; label: string;}[];
    chipsOptionsOf(field: Extract<SettingField, {kind: "chips";}>, itemId?: string): {value: string; label: string;}[];
    wheelOptionsOf(field: Extract<SettingField, {kind: "wheel";}>, itemId?: string): {value: string; label: string;}[];
    comboboxOptionsOf?(
        itemId: string,
        field: Extract<SettingField, {kind: "combobox";}>,
    ): {options: {value: string; label: string; group?: string; description?: string;}[];};
    radioOptionsOf?(
        field: Extract<SettingField, {kind: "radio";}>,
        itemId?: string,
    ): {value: string; label: string; description?: string; badge?: string;}[];
    carouselSlidesOf(
        item: NormalizedSettingsItem,
        field: Extract<SettingField, {kind: "carousel";}>,
    ): {value: string; title?: string; description?: string; badge?: string;}[];
    isHotkeyRecording?(): boolean;
    isComboboxOpen?(): boolean;
    actionLabel(label: string | ((context: PanelActionContext) => string), itemId: string): string;
    setItemDomCollapsed(
        pane: HTMLElement,
        itemId: string,
        rows: HTMLElement[],
        collapsed: boolean,
        animate: boolean,
    ): void;
    activateTab(id: string): void;
    readonly currentTab: string | undefined;
    applyUnavailableVisibility(): void;
    syncAllCollapseStates(): void;
    syncSegmentedLayout?(): void;
    cancelSwipe?(): void;
}

export class PanelSearch {
    private active = false;
    private searchText = "";
    private searchSnapshot?: SearchSnapshot;
    private searchKeys?: (event: KeyboardEvent) => void;
    private searchKeysDocument?: Document;
    private scrollFrame?: number;
    private scrollFrameView?: Window;
    private tabBarTimer?: number;
    private tabBarTimerView?: Window;
    private cachedIndex?: SearchIndex;
    private hasHighlights = false;

    constructor(private readonly host: PanelSearchHost) {}

    get isActive(): boolean {
        return this.active;
    }

    invalidateIndex(): void {
        this.cachedIndex = undefined;
    }

    bind(panel: HTMLElement): void {
        const input = panel.querySelector<HTMLInputElement>("[data-psp-search]");
        if (!input) {
            return;
        }
        input.addEventListener("input", (event) => {
            if ((event as InputEvent).isComposing) {
                return;
            }
            this.updateSearch(input.value);
        });
        input.addEventListener("compositionend", () => this.updateSearch(input.value));

        panel.querySelector<HTMLButtonElement>("[data-psp-search-clear]")?.addEventListener("click", () => {
            input.value = "";
            this.updateSearch("");
            this.focusSearch(input);
        });
        this.syncSearchClear();

        this.releaseSearchKeys();
        const onKeyDown = (event: KeyboardEvent): void => this.handleSearchKey(event);
        this.searchKeys = onKeyDown;
        this.searchKeysDocument = panel.ownerDocument;
        panel.ownerDocument.addEventListener("keydown", onKeyDown, true);
    }

    private releaseSearchKeys(): void {
        if (!this.searchKeys) {
            return;
        }
        this.searchKeysDocument?.removeEventListener("keydown", this.searchKeys, true);
        this.searchKeys = undefined;
        this.searchKeysDocument = undefined;
    }

    private handleSearchKey(event: KeyboardEvent): void {
        const root = this.host.root;
        if (!this.host.isOpen || !root || !this.host.isSearchEnabled()) {
            return;
        }
        if (this.host.isHotkeyRecording?.()) {
            return;
        }
        if (event.isComposing || event.keyCode === 229) {
            return;
        }
        const input = root.querySelector<HTMLInputElement>("[data-psp-search]");
        if (!input) {
            return;
        }
        const shortcuts = this.host.searchShortcuts;
        const withCommand = (event.ctrlKey || event.metaKey) && !event.altKey;
        if (shortcuts.find && withCommand && event.key.toLowerCase() === "f") {
            event.preventDefault();
            event.stopPropagation();
            this.focusSearch(input);
            return;
        }
        if (shortcuts.escape && event.key === "Escape") {
            if (!this.active || this.host.isComboboxOpen?.()) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            input.value = "";
            this.updateSearch("");
            this.focusSearch(input);
            return;
        }
        if (shortcuts.slash && event.key === "/" && !withCommand) {
            if (isEditingControl(root.ownerDocument.activeElement)) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            this.focusSearch(input);
        }
    }

    private syncSearchClear(): void {
        const root = this.host.root;
        const input = root?.querySelector<HTMLInputElement>("[data-psp-search]");
        const clear = root?.querySelector<HTMLElement>("[data-psp-search-clear]");
        if (!input || !clear) {
            return;
        }
        clear.classList.toggle("fn__none", input.value === "");
    }

    private focusSearch(input: HTMLInputElement): void {
        input.focus();
        input.select();
    }

    updateSearch(raw: string): void {
        this.syncSearchClear();
        const keywords = parseQuery(raw);
        if (keywords.length === 0) {
            this.searchText = "";
            this.quitSearch();
            return;
        }
        if (this.active && raw === this.searchText) {
            return;
        }
        if (!this.active) {
            this.beginSearch();
        }
        this.searchText = raw;
        this.filterSearch(keywords);
    }

    refilter(): void {
        if (this.active) {
            this.filterSearch(parseQuery(this.searchText));
        }
    }

    private beginSearch(): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        this.captureScroll(root);
        this.active = true;
        this.lockTabBarHeight(root);
        this.host.cancelSwipe?.();
        root.querySelector<HTMLElement>(`.${c.root}`)?.classList.add(c.searchActive);
    }

    filterSearch(keywords: string[]): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        const index = this.cachedIndex ?? (this.cachedIndex = this.buildSearchIndex());
        const hits = matchIndex(index, keywords);
        this.clearHighlights(root);
        const showUnavailable = this.host.isShowUnavailable();
        const unavailableAll = this.host.unavailableItemsAll();
        const unavailableIds = new Set(unavailableAll.map((item) => item.id));
        const unavailableCategoriesOf = new Map(unavailableAll.map((item) => [item.id, item.category]));
        let shown = 0;

        root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
            const paneId = pane.dataset.pspTabPanel as string;
            if (paneId === UNAVAILABLE_PANE_ID) {
                return;
            }
            const showAll = paneId !== SINGLE_PAGE_PANE_ID && hits.categories.has(paneId);
            const itemRows = rowsByItem(pane);
            let visible = 0;
            itemRows.forEach((rows, id) => {
                const show = !unavailableIds.has(id) && (showAll || hits.items.has(id));
                if (show) {
                    visible += 1;
                    this.host.setItemDomCollapsed(pane, id, rows, false, false);
                }
                rows.forEach((row) => row.classList.toggle("fn__none", !show));
            });
            pane.classList.toggle("fn__none", visible === 0);
            const group = pane.querySelector<HTMLElement>("[data-psp-search-group]");
            if (group) {
                group.classList.toggle("fn__none", visible === 0 || !this.host.hasCategories);
            }
            pane.querySelector<HTMLElement>(`.${c.categoryEmpty}`)?.classList.add("fn__none");
            if (visible === 0) {
                return;
            }
            shown += visible;
            refreshLastRow(pane, c);
            refreshChildMarks(itemRows, c);
            this.highlightPane(pane, keywords);
        });

        const dedicated = root.querySelector<HTMLElement>(`[data-psp-tab-panel="${UNAVAILABLE_PANE_ID}"]`);
        if (dedicated) {
            const showAll = hits.categories.has(UNAVAILABLE_PANE_ID);
            const itemRows = rowsByItem(dedicated);
            let visible = 0;
            itemRows.forEach((rows, id) => {
                const show = showUnavailable &&
                    (showAll || hits.items.has(id) ||
                        (unavailableCategoriesOf.get(id) ?? []).some((category) => hits.categories.has(category)));
                if (show) {
                    visible += 1;
                    this.host.setItemDomCollapsed(dedicated, id, rows, false, false);
                }
                rows.forEach((row) => row.classList.toggle("fn__none", !show));
            });
            dedicated.classList.toggle("fn__none", visible === 0);
            dedicated.querySelector<HTMLElement>("[data-psp-search-group]")?.classList.toggle("fn__none", visible === 0);
            if (visible > 0) {
                shown += visible;
                refreshLastRow(dedicated, c);
                refreshChildMarks(itemRows, c);
                this.highlightPane(dedicated, keywords);
            }
        }
        root.querySelector<HTMLElement>(`.${c.searchEmpty}`)?.classList.toggle("fn__none", shown > 0);
        this.host.syncSegmentedLayout?.();
    }

    quitSearch(): void {
        if (!this.active) {
            return;
        }
        this.active = false;
        this.cachedIndex = undefined;
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        const flat = this.host.isFlatEffective();
        const showGroupHeader = flat && this.host.hasCategories;
        root.querySelector<HTMLElement>(`.${c.root}`)?.classList.remove(c.searchActive);
        this.releaseTabBarHeight(root);
        root.querySelector<HTMLElement>(`.${c.searchEmpty}`)?.classList.add("fn__none");
        root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
            pane.classList.remove("fn__none");
            pane.querySelectorAll<HTMLElement>(".config-item.fn__none").forEach((row) =>
                row.classList.remove("fn__none")
            );
            pane.querySelector<HTMLElement>("[data-psp-search-group]")?.classList.toggle("fn__none", !showGroupHeader);
            refreshLastRow(pane, c);
            refreshChildMarks(rowsByItem(pane), c);
        });
        this.clearHighlights(root);
        if (!flat && this.host.currentTab) {
            this.host.activateTab(this.host.currentTab);
        }
        this.host.applyUnavailableVisibility();
        this.host.syncAllCollapseStates();
        this.host.syncSegmentedLayout?.();
        this.restoreScroll(root);
    }

    private highlightPane(pane: HTMLElement, keywords: string[]): void {
        const c = this.host.classes;
        pane.querySelectorAll<HTMLElement>(".config-item").forEach((row) => {
            if (row.classList.contains("fn__none")) {
                return;
            }
            row.querySelectorAll<HTMLElement>(
                `.config-item__main, .${c.noteBody}, .b3-button, .${c.segmentedLabel}, .${c.chipLabel}, .${c.wheelLabel}, .${c.carouselTitle}, .${c.carouselBody}, .${c.radioLabel}, .${c.radioDesc}, .${c.radioBadge}, .${c.headingTitle}, .${c.headingDesc}, .${c.headingBadge}, .${c.dividerLabel}, .${c.statusValue}, .${c.statusDetail}, .${c.statusBadge}, .${c.alertTitle}, .${c.alertText}, .${c.checkboxGroupLabel}, .${c.checkboxGroupDesc}, .${c.sortableListLabel}, .${c.sortableListDesc}, .${c.objectListTitle}, .${c.objectListSubtitle}`,
            ).forEach((target) => this.highlightText(target, keywords));
        });
        const group = pane.querySelector<HTMLElement>("[data-psp-search-group]");
        if (group && !group.classList.contains("fn__none")) {
            this.highlightText(group, keywords);
        }
    }

    private highlightText(element: HTMLElement, keywords: string[]): void {
        const text = element.textContent ?? "";
        if (text === "") {
            return;
        }
        const haystack = text.toLowerCase();
        if (!keywords.some((keyword) => haystack.includes(keyword))) {
            return;
        }
        const c = this.host.classes;
        const walker = element.ownerDocument.createTreeWalker(element, SHOW_TEXT);
        const nodes: Text[] = [];
        while (walker.nextNode()) {
            const node = walker.currentNode as Text;
            if (!node.parentElement?.closest("select, textarea, [data-psp-code-backdrop]")) {
                nodes.push(node);
            }
        }
        nodes.forEach((node) => {
            const segments = highlightSegments(node.data, keywords);
            if (!segments.some((segment) => segment.hit)) {
                return;
            }
            const fragment = element.ownerDocument.createDocumentFragment();
            segments.forEach((segment) => {
                if (!segment.hit) {
                    fragment.append(element.ownerDocument.createTextNode(segment.text));
                    return;
                }
                const mark = element.ownerDocument.createElement("mark");
                mark.className = c.hit;
                mark.textContent = segment.text;
                fragment.append(mark);
                this.hasHighlights = true;
            });
            node.replaceWith(fragment);
        });
    }

    private clearHighlights(root: HTMLElement): void {
        if (!this.hasHighlights) {
            return;
        }
        this.hasHighlights = false;
        const c = this.host.classes;
        const touched = new Set<Element>();
        root.querySelectorAll(`mark.${c.hit}`).forEach((mark) => {
            const parent = mark.parentElement;
            mark.replaceWith(root.ownerDocument.createTextNode(mark.textContent ?? ""));
            if (parent) {
                touched.add(parent);
            }
        });
        touched.forEach((element) => element.normalize());
    }

    private buildSearchIndex(): SearchIndex {
        const categories: Record<string, SearchField> = {};
        const items: SearchRecord[] = [];
        const unavailable = this.host.unavailableItemsAll();
        if (this.host.hasCategories) {
            this.host.categories.forEach((category) => {
                if (
                    this.host.visibleItems(category.id).length === 0 &&
                    this.host.unavailableItems(category.id).length === 0
                ) {
                    return;
                }
                categories[category.id] = this.staticField(category.label);
            });
        }
        if (unavailable.length > 0) {
            categories[UNAVAILABLE_PANE_ID] = this.staticField("panel.unavailable.group");
        }
        this.host.visibleItemsAll().forEach((item) => items.push(this.searchRecordOf(item)));
        unavailable.forEach((item) => items.push(this.searchRecordOf(item)));
        return {categories, items};
    }

    private searchRecordOf(item: NormalizedSettingsItem): SearchRecord {
        const fields: SearchField[] = [fieldOf(item.id)];
        if (item.kind === "group") {
            fields.push(this.staticField(item.title));
            if (item.description) {
                fields.push(this.richField(item.description));
            }
        }
        item.settings.forEach((field) => {
            fields.push(fieldOf(field.key));
            if (field.kind === "note") {
                const format = field.format ?? "rich";
                fields.push(fieldOf(
                    ...this.localeTexts(field.text).map((variant) =>
                        stripRichText(variant, {values: field.values, labels: field.labels, format})
                    ),
                    ...Object.values(field.values ?? {}),
                    ...Object.values(field.labels ?? {}),
                ));
                (field.actions ?? []).forEach((action) => {
                    fields.push(
                        typeof action.label === "function" ?
                            fieldOf(this.host.actionLabel(action.label, item.id)) :
                            this.staticField(action.label),
                    );
                });
                return;
            }
            if (field.kind === "alert") {
                if (field.title) {
                    fields.push(this.staticField(field.title));
                }
                const alertText = field.text ?? field.description;
                if (alertText) {
                    fields.push(fieldOf(
                        ...this.localeTexts(alertText).map((variant) =>
                            stripRichText(variant, {values: field.values, labels: field.labels, format: "rich"})
                        ),
                    ));
                }
                (field.actions ?? []).forEach((action) => {
                    fields.push(
                        typeof action.label === "function" ?
                            fieldOf(this.host.actionLabel(action.label, item.id)) :
                            this.staticField(action.label),
                    );
                });
                return;
            }
            if (field.kind === "custom") {
                if (field.title) {
                    fields.push(this.staticField(field.title));
                }
                if (field.description) {
                    fields.push(this.richField(field.description));
                }
                if (field.searchText) {
                    fields.push(
                        typeof field.searchText === "function" ?
                            fieldOf(this.host.actionLabel(field.searchText, item.id)) :
                            this.staticField(field.searchText),
                    );
                }
                return;
            }
            if (field.kind === "carousel") {
                if (field.title) {
                    fields.push(this.staticField(field.title));
                }
                if (field.description) {
                    fields.push(this.richField(field.description));
                }
                if (field.slidesProvider) {
                    for (const slide of this.host.carouselSlidesOf(item, field)) {
                        if (slide.title) {
                            fields.push(fieldOf(slide.title));
                        }
                        if (slide.badge) {
                            fields.push(fieldOf(slide.badge));
                        }
                        if (slide.description) {
                            fields.push(fieldOf(stripRichText(slide.description)));
                        }
                    }
                } else {
                    for (const slide of field.slides ?? []) {
                        if (slide.title) {
                            fields.push(this.staticField(slide.title));
                        }
                        if (slide.badge) {
                            fields.push(this.staticField(slide.badge));
                        }
                        if (slide.description) {
                            fields.push(this.richField(slide.description));
                        }
                        if (slide.action) {
                            fields.push(
                                typeof slide.action.label === "function" ?
                                    fieldOf(this.host.actionLabel(slide.action.label, item.id)) :
                                    this.staticField(slide.action.label),
                            );
                        }
                    }
                }
                return;
            }
            if (field.kind === "divider") {
                if (field.label) {
                    fields.push(this.staticField(field.label));
                }
                return;
            }
            if (field.kind === "heading") {
                fields.push(this.staticField(field.title));
                if (field.description) {
                    fields.push(this.richField(field.description));
                }
                if (field.badge) {
                    fields.push(this.staticField(field.badge));
                }
                (field.actions ?? []).forEach((action) => {
                    fields.push(
                        typeof action.label === "function" ?
                            fieldOf(this.host.actionLabel(action.label, item.id)) :
                            this.staticField(action.label),
                    );
                });
                return;
            }
            if (field.kind === "status") {
                fields.push(this.staticField(field.title));
                if (field.description) {
                    fields.push(this.richField(field.description));
                }
                if (typeof field.value === "string" && field.value) {
                    fields.push(this.staticField(field.value));
                }
                if (field.detail) {
                    fields.push(this.staticField(field.detail));
                }
                if (field.badge) {
                    fields.push(this.staticField(field.badge));
                }
                (field.actions ?? []).forEach((action) => {
                    fields.push(
                        typeof action.label === "function" ?
                            fieldOf(this.host.actionLabel(action.label, item.id)) :
                            this.staticField(action.label),
                    );
                });
                return;
            }
            fields.push(this.staticField(field.title));
            if (field.description) {
                fields.push(this.richField(field.description));
            }
            if (
                (field.kind === "text" || field.kind === "password" || field.kind === "textarea" ||
                    field.kind === "tags" || field.kind === "hotkey" || field.kind === "combobox" ||
                    field.kind === "entity" || field.kind === "icon" || field.kind === "file") &&
                field.placeholder
            ) {
                fields.push(this.staticField(field.placeholder));
            }
            if ((field.kind === "entity" || field.kind === "icon") && field.pickerTitle) {
                fields.push(this.staticField(field.pickerTitle));
            }
            if (field.kind === "file") {
                if (field.buttonLabel) {
                    fields.push(this.staticField(field.buttonLabel));
                }
                if (field.dropHint) {
                    fields.push(this.staticField(field.dropHint));
                }
            }
            if (field.kind === "select") {
                if (field.optionsProvider) {
                    const opts = this.host.selectOptionsOf(field, item.id);
                    fields.push(fieldOf(...opts.flatMap((o) => (o.group ? [o.label, o.group] : [o.label]))));
                } else {
                    (field.options ?? []).forEach((option) => {
                        fields.push(this.staticField(option.label));
                        if (option.group) {
                            fields.push(this.staticField(option.group));
                        }
                    });
                }
            }
            if (field.kind === "segmented") {
                if (field.optionsProvider) {
                    fields.push(fieldOf(...this.host.segmentedOptionsOf(field, item.id).map((option) => option.label)));
                } else {
                    (field.options ?? []).forEach((option) => fields.push(this.staticField(option.label)));
                }
            }
            if (field.kind === "chips") {
                if (field.optionsProvider) {
                    fields.push(fieldOf(...this.host.chipsOptionsOf(field, item.id).map((option) => option.label)));
                } else {
                    (field.options ?? []).forEach((option) => fields.push(this.staticField(option.label)));
                }
            }
            if (field.kind === "wheel") {
                if (field.optionsProvider) {
                    fields.push(fieldOf(...this.host.wheelOptionsOf(field, item.id).map((option) => option.label)));
                } else {
                    (field.options ?? []).forEach((option) => fields.push(this.staticField(option.label)));
                }
            }
            if (field.kind === "combobox") {
                if (field.optionsProvider && this.host.comboboxOptionsOf) {
                    const opts = this.host.comboboxOptionsOf(item.id, field).options;
                    fields.push(fieldOf(...opts.flatMap((o) => [o.label, o.group ?? "", o.description ?? ""])));
                } else {
                    (field.options ?? []).forEach((option) => {
                        fields.push(this.staticField(option.label));
                        if (option.group) {
                            fields.push(this.staticField(option.group));
                        }
                        if (option.description) {
                            fields.push(this.staticField(option.description));
                        }
                    });
                }
            }
            if (field.kind === "radio") {
                if (field.optionsProvider && this.host.radioOptionsOf) {
                    const opts = this.host.radioOptionsOf(field, item.id);
                    fields.push(
                        fieldOf(
                            ...opts.flatMap((o) => [
                                o.label,
                                o.description ? stripRichText(o.description) : "",
                                o.badge ?? "",
                            ]),
                        ),
                    );
                } else {
                    (field.options ?? []).forEach((option) => {
                        fields.push(this.staticField(option.label));
                        if (option.description) {
                            fields.push(this.richField(option.description));
                        }
                        if (option.badge) {
                            fields.push(this.staticField(option.badge));
                        }
                    });
                }
            }
            if (field.kind === "kv-list") {
                if (field.keyLabel) {
                    fields.push(this.staticField(field.keyLabel));
                }
                if (field.valueLabel) {
                    fields.push(this.staticField(field.valueLabel));
                }
                if (field.addLabel) {
                    fields.push(this.staticField(field.addLabel));
                }
            }
            if (field.kind === "checkbox-group") {
                (field.options ?? []).forEach((option) => {
                    fields.push(this.staticField(option.label));
                    if (option.description) {
                        fields.push(this.richField(option.description));
                    }
                    if (option.badge) {
                        fields.push(this.staticField(option.badge));
                    }
                    if (option.code) {
                        fields.push(fieldOf(option.code));
                    }
                });
            }
            if (field.kind === "sortable-list") {
                (field.options ?? []).forEach((option) => {
                    fields.push(this.staticField(option.label));
                    if (option.description) {
                        fields.push(this.staticField(option.description));
                    }
                    if (option.badge) {
                        fields.push(this.staticField(option.badge));
                    }
                    if (option.code) {
                        fields.push(fieldOf(option.code));
                    }
                });
            }
            if (field.kind === "object-list") {
                if (field.addLabel) {
                    fields.push(this.staticField(field.addLabel));
                }
                field.fields.forEach((sub) => {
                    fields.push(this.staticField(sub.label));
                });
            }
            if (field.kind === "button") {
                fields.push(
                    typeof field.label === "function" ?
                        fieldOf(this.host.actionLabel(field.label, item.id)) :
                        this.staticField(field.label),
                );
            }
        });
        return {id: item.id, fields};
    }

    private staticField(key: string): SearchField {
        return fieldOf(...this.localeTexts(key));
    }

    private richField(key: string): SearchField {
        return fieldOf(...this.localeTexts(key).map((variant) => stripRichText(variant)));
    }

    private localeTexts(key: string): string[] {
        return this.host.resolver.variantsOf(key, this.host.searchLocales);
    }

    private captureScroll(root: HTMLElement): void {
        const c = this.host.classes;
        const panes = new Map<string, number>();
        root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
            panes.set(pane.dataset.pspTabPanel as string, pane.scrollTop);
        });
        this.searchSnapshot = {
            content: root.querySelector<HTMLElement>(".b3-dialog__content")?.scrollTop ?? 0,
            views: root.querySelector<HTMLElement>(`.${c.panes}`)?.scrollTop ?? 0,
            panes,
        };
    }

    private restoreScroll(root: HTMLElement): void {
        const snapshot = this.searchSnapshot;
        if (!snapshot) {
            return;
        }
        const c = this.host.classes;
        this.searchSnapshot = undefined;
        const apply = (): void => {
            const content = root.querySelector<HTMLElement>(".b3-dialog__content");
            const views = root.querySelector<HTMLElement>(`.${c.panes}`);
            if (content) {
                content.scrollTop = snapshot.content;
            }
            if (views) {
                views.scrollTop = snapshot.views;
            }
            root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
                pane.scrollTop = snapshot.panes.get(pane.dataset.pspTabPanel as string) ?? 0;
            });
        };
        apply();
        const view = root.ownerDocument.defaultView;
        if (!view || typeof view.requestAnimationFrame !== "function") {
            return;
        }
        if (this.scrollFrame !== undefined) {
            this.scrollFrameView?.cancelAnimationFrame(this.scrollFrame);
        }
        this.scrollFrameView = view;
        this.scrollFrame = view.requestAnimationFrame(() => {
            this.scrollFrame = undefined;
            this.scrollFrameView = undefined;
            if (root.isConnected) {
                apply();
            }
        });
    }

    private lockTabBarHeight(root: HTMLElement): void {
        const bar = root.querySelector<HTMLElement>(".layout-tab-bar");
        if (!bar || bar.style.getPropertyValue(TABBAR_HEIGHT_VAR)) {
            return;
        }
        const height = bar.offsetHeight || bar.scrollHeight;
        if (height > 0) {
            bar.style.setProperty(TABBAR_HEIGHT_VAR, `${height}px`);
            void bar.offsetHeight;
        }
    }

    private releaseTabBarHeight(root: HTMLElement): void {
        if (this.tabBarTimer !== undefined) {
            (this.tabBarTimerView ?? window).clearTimeout(this.tabBarTimer);
            this.tabBarTimer = undefined;
            this.tabBarTimerView = undefined;
        }
        const bar = root.querySelector<HTMLElement>(".layout-tab-bar");
        if (!bar) {
            return;
        }
        const view = root.ownerDocument.defaultView ?? window;
        this.tabBarTimerView = view;
        this.tabBarTimer = view.setTimeout(() => {
            this.tabBarTimer = undefined;
            this.tabBarTimerView = undefined;
            bar.style.removeProperty(TABBAR_HEIGHT_VAR);
        }, TABBAR_ANIM_MS);
    }

    dispose(): void {
        this.releaseSearchKeys();
        if (this.scrollFrame !== undefined) {
            this.scrollFrameView?.cancelAnimationFrame(this.scrollFrame);
            this.scrollFrame = undefined;
            this.scrollFrameView = undefined;
        }
        if (this.tabBarTimer !== undefined) {
            (this.tabBarTimerView ?? window).clearTimeout(this.tabBarTimer);
            this.tabBarTimer = undefined;
            this.tabBarTimerView = undefined;
        }
        this.active = false;
        this.searchText = "";
        this.searchSnapshot = undefined;
        this.cachedIndex = undefined;
        this.hasHighlights = false;
    }
}
