/**
 * 可搜索下拉 / 组合框控件的 DOM 侧控制：
 * - 打开时将弹层传送挂载至 `ownerDocument.body`（携带作用域标识与动态顶层 `z-index`），
 *   彻底规避面板视图 `contain: layout` / `overflow` / `transform` 导致的裁切与错位；
 * - 完整支持单选/多选、自由输入、搜索开关与清空、分组与说明过滤、键盘导航与异步重载。
 */
import {
    isComboboxClearable,
    isComboboxMultiple,
    normalizeComboboxValue,
} from "../core/store";
import type {
    ItemConfig,
    NormalizedSettingsItem,
    SettingField,
    SettingsStoreAdapter,
} from "../types";
import {
    SCOPE_ATTR,
    type PanelClasses,
} from "./classes";
import {
    comboboxListHtml,
    comboboxTriggerContentHtml,
    type AsyncOptionsState,
    type RenderedComboboxOption,
} from "./html";
import {parseBindKey} from "./rows";

export interface PanelComboboxHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly scopeId: string;
    readonly store: SettingsStoreAdapter;
    findItem?(itemId: string): NormalizedSettingsItem | undefined;
    t(key: string, fallback?: string): string;
    isFrozen(): boolean;
    comboboxOptionsOf(
        itemId: string,
        field: Extract<SettingField, {kind: "combobox";}>,
    ): {options: RenderedComboboxOption[]; asyncState?: AsyncOptionsState;};
    commitComboboxValue(encodedKey: string, value: string | string[]): void;
    retryAsyncOptions?(encodedKey: string): void;
}

interface OpenMenuState {
    readonly container: HTMLElement;
    readonly trigger: HTMLButtonElement;
    readonly menu: HTMLElement;
    readonly searchInput: HTMLInputElement;
    readonly listEl: HTMLElement;
    readonly encoded: string;
    readonly itemId: string;
    readonly field: Extract<SettingField, {kind: "combobox";}>;
    readonly doc: Document;
    readonly searchable: boolean;
    activeIndex: number;
    readonly onOutsideMouseDown: (event: Event) => void;
    readonly onDocKeyDown: (event: KeyboardEvent) => void;
    readonly onDocScroll: (event: Event) => void;
    readonly onReposition: () => void;
    readonly onMenuMouseDown: (event: MouseEvent) => void;
    readonly onMenuClick: (event: MouseEvent) => void;
    readonly onMenuInput: (event: Event) => void;
}

const computeMenuZIndex = (container: HTMLElement, doc: Document): number => {
    let base = 10000;
    const dialogEl = container.closest<HTMLElement>(".b3-dialog");
    if (dialogEl) {
        const inlineZ = Number.parseInt(dialogEl.style.zIndex, 10);
        if (Number.isFinite(inlineZ)) {
            base = Math.max(base, inlineZ + 20);
        }
        const computedZ = Number.parseInt(doc.defaultView?.getComputedStyle?.(dialogEl)?.zIndex ?? "", 10);
        if (Number.isFinite(computedZ)) {
            base = Math.max(base, computedZ + 20);
        }
    }
    const runtimeZ = (doc.defaultView as {siyuan?: {zIndex?: number;};} | null)?.siyuan?.zIndex;
    if (typeof runtimeZ === "number" && Number.isFinite(runtimeZ)) {
        base = Math.max(base, runtimeZ + 20);
    }
    return base;
};

export class PanelCombobox {
    private openState?: OpenMenuState;

    constructor(private readonly host: PanelComboboxHost) {}

    isOpen(): boolean {
        return Boolean(this.openState);
    }

    private findField(encoded: string): {
        itemId: string;
        key: string;
        field: Extract<SettingField, {kind: "combobox";}>;
    } | undefined {
        const [itemId, key] = parseBindKey(encoded);
        const item = this.host.findItem?.(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "combobox";}> =>
                entry.kind === "combobox" && entry.key === key,
        );
        return field ? {itemId, key, field} : undefined;
    }

    private currentValue(itemId: string, field: Extract<SettingField, {kind: "combobox";}>, config?: ItemConfig): string | string[] {
        const source = config ?? this.host.store.get(itemId);
        return normalizeComboboxValue(source[field.key], field).value;
    }

    toggleMenu(container: HTMLElement, encoded: string): void {
        if (this.openState?.container === container) {
            this.closeMenu(true);
            return;
        }
        this.openMenu(container, encoded);
    }

    openMenu(container: HTMLElement, encoded: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const resolved = this.findField(encoded);
        if (!resolved) {
            return;
        }
        this.closeMenu(false);
        const trigger = container.querySelector<HTMLButtonElement>("[data-psp-combobox-trigger]");
        const menu = container.querySelector<HTMLElement>("[data-psp-combobox-menu]");
        const searchInput = menu?.querySelector<HTMLInputElement>("[data-psp-combobox-search]") ?? null;
        const listEl = menu?.querySelector<HTMLElement>("[data-psp-combobox-list]") ?? null;
        if (!trigger || !menu || !searchInput || !listEl || trigger.disabled) {
            return;
        }

        const c = this.host.classes;
        const doc = container.ownerDocument;
        const view = doc.defaultView;
        const searchable = resolved.field.searchable !== false;

        searchInput.value = "";
        this.syncSearchClearButton(menu, "");
        trigger.setAttribute("aria-expanded", "true");
        trigger.classList.add(c.comboboxTriggerOpen);
        menu.setAttribute(SCOPE_ATTR, this.host.scopeId);
        menu.style.zIndex = String(computeMenuZIndex(container, doc));
        if (doc.body && menu.parentElement !== doc.body) {
            doc.body.append(menu);
        }
        menu.classList.remove("fn__none");

        const onOutsideMouseDown = (event: Event): void => {
            const target = event.target as Node | null;
            if (target && (container.contains(target) || menu.contains(target))) {
                return;
            }
            this.closeMenu(false);
        };

        const onDocKeyDown = (event: KeyboardEvent): void => {
            if (!this.openState || this.openState.container !== container) {
                return;
            }
            if (event.isComposing || event.keyCode === 229) {
                return;
            }
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                this.closeMenu(true);
                return;
            }
            if (event.key === "ArrowDown") {
                event.preventDefault();
                event.stopPropagation();
                this.moveActive(1);
                return;
            }
            if (event.key === "ArrowUp") {
                event.preventDefault();
                event.stopPropagation();
                this.moveActive(-1);
                return;
            }
            if (event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                this.commitActiveOption();
            }
        };

        const onReposition = (): void => {
            this.positionMenu();
        };

        const onDocScroll = (event: Event): void => {
            const target = event.target as Node | null;
            if (target && menu.contains(target)) {
                return;
            }
            this.positionMenu();
        };

        const onMenuMouseDown = (event: MouseEvent): void => {
            const target = event.target as Element | null;
            if (target?.closest?.("[data-psp-combobox-search]")) {
                return;
            }
            event.preventDefault();
        };

        const onMenuClick = (event: MouseEvent): void => {
            const target = event.target as Element | null;
            const searchClear = target?.closest?.("[data-psp-combobox-search-clear]") as HTMLButtonElement | null | undefined;
            if (searchClear && menu.contains(searchClear)) {
                event.preventDefault();
                event.stopPropagation();
                searchInput.value = "";
                this.syncSearchClearButton(menu, "");
                this.handleSearchInput(container);
                searchInput.focus({preventScroll: true});
                return;
            }
            const retryBtn = target?.closest?.("[data-psp-options-retry]") as HTMLButtonElement | null | undefined;
            if (retryBtn && menu.contains(retryBtn) && !retryBtn.disabled) {
                event.preventDefault();
                event.stopPropagation();
                const retryKey = retryBtn.dataset.pspOptionsRetry ?? encoded;
                this.host.retryAsyncOptions?.(retryKey);
                return;
            }
            const optionBtn = target?.closest?.("[data-psp-combobox-option]") as HTMLButtonElement | null | undefined;
            if (optionBtn && menu.contains(optionBtn)) {
                event.preventDefault();
                event.stopPropagation();
                const val = optionBtn.dataset.pspComboboxOption;
                if (val !== undefined) {
                    this.selectOption(container, encoded, val);
                }
            }
        };

        const onMenuInput = (event: Event): void => {
            const input = event.target as HTMLInputElement | null;
            if (!input || input !== searchInput) {
                return;
            }
            this.syncSearchClearButton(menu, input.value);
            if ((event as InputEvent).isComposing) {
                return;
            }
            this.handleSearchInput(container);
        };

        this.openState = {
            container,
            trigger,
            menu,
            searchInput,
            listEl,
            encoded,
            itemId: resolved.itemId,
            field: resolved.field,
            doc,
            searchable,
            activeIndex: -1,
            onOutsideMouseDown,
            onDocKeyDown,
            onDocScroll,
            onReposition,
            onMenuMouseDown,
            onMenuClick,
            onMenuInput,
        };

        this.renderOpenList();
        this.positionMenu();

        menu.addEventListener("mousedown", onMenuMouseDown);
        menu.addEventListener("click", onMenuClick);
        menu.addEventListener("input", onMenuInput);
        doc.addEventListener("mousedown", onOutsideMouseDown, true);
        doc.addEventListener("keydown", onDocKeyDown, true);
        doc.addEventListener("scroll", onDocScroll, true);
        view?.addEventListener("resize", onReposition);
        view?.visualViewport?.addEventListener("resize", onReposition);
        view?.visualViewport?.addEventListener("scroll", onReposition);

        if (searchable) {
            searchInput.focus({preventScroll: true});
        }
    }

    closeMenu(restoreFocus = false): void {
        const state = this.openState;
        if (!state) {
            return;
        }
        this.openState = undefined;
        const c = this.host.classes;
        const view = state.doc.defaultView;
        state.trigger.setAttribute("aria-expanded", "false");
        state.trigger.classList.remove(c.comboboxTriggerOpen);
        state.menu.classList.add("fn__none");
        state.menu.style.removeProperty("top");
        state.menu.style.removeProperty("left");
        state.menu.style.removeProperty("width");
        state.menu.style.removeProperty("z-index");
        state.menu.removeEventListener("mousedown", state.onMenuMouseDown);
        state.menu.removeEventListener("click", state.onMenuClick);
        state.menu.removeEventListener("input", state.onMenuInput);
        state.doc.removeEventListener("mousedown", state.onOutsideMouseDown, true);
        state.doc.removeEventListener("keydown", state.onDocKeyDown, true);
        state.doc.removeEventListener("scroll", state.onDocScroll, true);
        view?.removeEventListener("resize", state.onReposition);
        view?.visualViewport?.removeEventListener("resize", state.onReposition);
        view?.visualViewport?.removeEventListener("scroll", state.onReposition);
        if (state.container.isConnected) {
            state.container.append(state.menu);
        } else {
            state.menu.remove();
        }
        if (restoreFocus && state.trigger.isConnected) {
            state.trigger.focus({preventScroll: true});
        }
    }

    handleSearchInput(container: HTMLElement): void {
        if (!this.openState || this.openState.container !== container) {
            return;
        }
        this.syncSearchClearButton(this.openState.menu, this.openState.searchInput.value);
        this.openState.activeIndex = -1;
        this.renderOpenList();
        this.positionMenu();
    }

    private syncSearchClearButton(menu: HTMLElement, value: string): void {
        const clearBtn = menu.querySelector<HTMLButtonElement>("[data-psp-combobox-search-clear]");
        if (clearBtn) {
            clearBtn.classList.toggle("fn__none", value === "");
        }
    }

    selectOption(container: HTMLElement, encoded: string, optionValue: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const resolved = this.findField(encoded);
        if (!resolved) {
            return;
        }
        const {itemId, field} = resolved;
        const multiple = isComboboxMultiple(field);
        const closeOnSelect = field.closeOnSelect ?? !multiple;
        if (multiple) {
            const current = this.currentValue(itemId, field);
            const list = Array.isArray(current) ? [...current] : [];
            const idx = list.indexOf(optionValue);
            const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
                Math.floor(field.maxItems) :
                undefined;
            let next: string[];
            if (idx >= 0) {
                next = list.filter((v) => v !== optionValue);
            } else {
                if (maxItems !== undefined && list.length >= maxItems) {
                    return;
                }
                next = [...list, optionValue];
            }
            this.syncDisplay(container, encoded, next);
            this.host.commitComboboxValue(encoded, next);
            if (closeOnSelect) {
                this.closeMenu(true);
            } else if (this.openState?.container === container) {
                if (field.allowCustom && this.openState.searchInput.value.trim() === optionValue) {
                    this.openState.searchInput.value = "";
                    this.syncSearchClearButton(this.openState.menu, "");
                }
                this.renderOpenList(next);
                this.positionMenu();
            }
            return;
        }

        this.syncDisplay(container, encoded, optionValue);
        this.host.commitComboboxValue(encoded, optionValue);
        if (closeOnSelect) {
            this.closeMenu(true);
        } else if (this.openState?.container === container) {
            this.renderOpenList(optionValue);
            this.positionMenu();
        }
    }

    removeTag(container: HTMLElement, encoded: string, optionValue: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const resolved = this.findField(encoded);
        if (!resolved || !isComboboxMultiple(resolved.field)) {
            return;
        }
        const current = this.currentValue(resolved.itemId, resolved.field);
        const list = Array.isArray(current) ? current : [];
        const next = list.filter((v) => v !== optionValue);
        this.syncDisplay(container, encoded, next);
        this.host.commitComboboxValue(encoded, next);
        if (this.openState?.container === container) {
            this.renderOpenList(next);
            this.positionMenu();
        }
    }

    clearValue(container: HTMLElement, encoded: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const resolved = this.findField(encoded);
        if (!resolved || !isComboboxClearable(resolved.field)) {
            return;
        }
        const next: string | string[] = isComboboxMultiple(resolved.field) ? [] : "";
        this.syncDisplay(container, encoded, next);
        this.host.commitComboboxValue(encoded, next);
        if (this.openState?.container === container) {
            this.renderOpenList(next);
            this.positionMenu();
        }
    }

    refreshAsyncOptions(encoded: string): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const resolved = this.findField(encoded);
        if (!resolved) {
            return;
        }
        const val = this.currentValue(resolved.itemId, resolved.field);
        root.querySelectorAll<HTMLElement>("[data-psp-combobox]").forEach((container) => {
            if (container.dataset.pspCombobox !== encoded) {
                return;
            }
            this.syncDisplay(container, encoded, val);
            if (this.openState?.container === container) {
                this.renderOpenList(val);
                this.positionMenu();
            }
        });
    }

    syncDisplay(container: HTMLElement, encoded: string, value: string | readonly string[]): void {
        const resolved = this.findField(encoded);
        if (!resolved) {
            return;
        }
        const {itemId, field} = resolved;
        const c = this.host.classes;
        const multiple = isComboboxMultiple(field);
        const disabled = container.getAttribute("aria-disabled") === "true";
        const {options, asyncState} = this.host.comboboxOptionsOf(itemId, field);
        if (asyncState) {
            container.dataset.pspAsyncState = asyncState;
        } else {
            delete container.dataset.pspAsyncState;
        }
        const displayEl = container.querySelector<HTMLElement>("[data-psp-combobox-display]");
        if (displayEl) {
            displayEl.innerHTML = comboboxTriggerContentHtml(c, options, value, {
                multiple,
                placeholder: field.placeholder ?
                    this.host.t(field.placeholder) :
                    this.host.t("panel.combobox.placeholder"),
                removeLabelTemplate: this.host.t("panel.tags.remove"),
                disabled,
            });
        }
        const clearBtn = container.querySelector<HTMLButtonElement>("[data-psp-combobox-clear]");
        if (clearBtn) {
            const isEmpty = multiple ?
                (!Array.isArray(value) || value.length === 0) :
                (typeof value !== "string" || value === "");
            clearBtn.classList.toggle("fn__none", isEmpty);
        }
        if (this.openState?.container === container) {
            this.renderOpenList(value);
        }
    }

    private renderOpenList(overrideValue?: string | readonly string[]): void {
        const state = this.openState;
        if (!state) {
            return;
        }
        const c = this.host.classes;
        const {options, asyncState} = this.host.comboboxOptionsOf(state.itemId, state.field);
        const val = overrideValue ?? this.currentValue(state.itemId, state.field);
        const selected = new Set<string>(
            Array.isArray(val) ? val : (typeof val === "string" && val !== "" ? [val] : []),
        );
        const statusLabel = asyncState === "loading" ?
            (state.field.loadingText ? this.host.t(state.field.loadingText) : this.host.t("panel.options.loading")) :
            (asyncState === "error" ?
                (state.field.errorText ? this.host.t(state.field.errorText) : this.host.t("panel.options.loadFailed")) :
                undefined);
        const retryLabel = state.field.retryable === false ? undefined : this.host.t("panel.common.retry");
        state.listEl.innerHTML = comboboxListHtml(c, state.encoded, options, selected, {
            query: state.searchable ? state.searchInput.value : "",
            allowCustom: state.field.allowCustom,
            emptyText: state.field.emptyText ?
                this.host.t(state.field.emptyText) :
                this.host.t("panel.combobox.empty"),
            customTemplate: this.host.t("panel.combobox.useCustom"),
            asyncState,
            statusLabel,
            retryLabel,
            disabled: state.container.getAttribute("aria-disabled") === "true",
        });
        const items = [...state.listEl.querySelectorAll<HTMLButtonElement>("[data-psp-combobox-option]")];
        if (items.length === 0) {
            state.activeIndex = -1;
        } else if (state.activeIndex >= items.length) {
            state.activeIndex = 0;
        }
        this.applyActiveHighlight(items);
    }

    private moveActive(delta: number): void {
        const state = this.openState;
        if (!state) {
            return;
        }
        const items = [...state.listEl.querySelectorAll<HTMLButtonElement>("[data-psp-combobox-option]")];
        if (items.length === 0) {
            return;
        }
        if (state.activeIndex < 0) {
            state.activeIndex = delta > 0 ? 0 : items.length - 1;
        } else {
            state.activeIndex = (state.activeIndex + delta + items.length) % items.length;
        }
        this.applyActiveHighlight(items);
        items[state.activeIndex]?.scrollIntoView?.({block: "nearest"});
    }

    private applyActiveHighlight(items: readonly HTMLButtonElement[]): void {
        const state = this.openState;
        if (!state) {
            return;
        }
        const c = this.host.classes;
        items.forEach((btn, idx) => {
            btn.classList.toggle(c.comboboxOptionActive, idx === state.activeIndex);
        });
    }

    private commitActiveOption(): void {
        const state = this.openState;
        if (!state) {
            return;
        }
        const items = [...state.listEl.querySelectorAll<HTMLButtonElement>("[data-psp-combobox-option]")];
        const target = state.activeIndex >= 0 ? items[state.activeIndex] : items[0];
        const value = target?.dataset.pspComboboxOption;
        if (value !== undefined) {
            this.selectOption(state.container, state.encoded, value);
        }
    }

    private positionMenu(): void {
        const state = this.openState;
        if (!state || !state.container.isConnected) {
            return;
        }
        const view = state.doc.defaultView;
        const rect = state.trigger.getBoundingClientRect();
        const vv = view?.visualViewport;
        const vw = vv?.width || view?.innerWidth || 800;
        const vh = vv?.height || view?.innerHeight || 600;
        const offsetTop = vv?.offsetTop ?? 0;
        const offsetLeft = vv?.offsetLeft ?? 0;
        const width = Math.min(Math.max(rect.width, 220), Math.max(200, vw - 16));
        const left = Math.max(offsetLeft + 8, Math.min(rect.left, offsetLeft + vw - width - 8));
        const maxMenuH = typeof state.field.maxMenuHeight === "number" &&
            Number.isFinite(state.field.maxMenuHeight) && state.field.maxMenuHeight >= 80 ?
            Math.round(state.field.maxMenuHeight) :
            240;
        const estimatedHeight = Math.min(state.menu.offsetHeight || (maxMenuH + 54), maxMenuH + 60);
        const spaceBelow = offsetTop + vh - rect.bottom - 8;
        const spaceAbove = rect.top - offsetTop - 8;
        const top = spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove ?
            Math.min(offsetTop + vh - 8, rect.bottom + 4) :
            Math.max(offsetTop + 8, rect.top - estimatedHeight - 4);
        state.menu.style.left = `${Math.round(left)}px`;
        state.menu.style.top = `${Math.round(top)}px`;
        state.menu.style.width = `${Math.round(width)}px`;
    }

    dispose(): void {
        this.closeMenu(false);
    }
}
