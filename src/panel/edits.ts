/**
 * 设置面板「改完即落盘」引擎：防抖合并写盘、在途输入保护、失败自动回滚控件、开启自动展开子项。
 */
import type {ErrorReporter} from "../core/error";
import {
    normalizeChipsValue,
    normalizeStepperValue,
    resolveChipsLimits,
    resolveStepperBounds,
    stepStepperValue,
} from "../core/store";
import type {PanelClasses} from "./classes";
import type {
    ItemConfig,
    NormalizedSettingsItem,
    PanelLogger,
    SettingField,
    SettingsStoreAdapter,
} from "../types";
import {
    bindKey,
    parseBindKey,
} from "./rows";

export interface PanelEditsHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly items: readonly NormalizedSettingsItem[];
    readonly store: SettingsStoreAdapter;
    readonly logger: PanelLogger;
    readonly reporter: ErrorReporter;
    readonly debounceMs: number;
    readonly autoExpandOnEnable: boolean;
    findItem?(itemId: string): NormalizedSettingsItem | undefined;
    isCollapseEnabled(): boolean;
    isDisposed(): boolean;
    isItemCollapsedInDom(itemId: string): boolean;
    setItemCollapse(itemId: string, collapsed: boolean): void;
    notifyChange(itemId: string, config: ItemConfig): void;
    syncSegmentedValue?(container: HTMLElement, value: string, animate: boolean): void;
    syncWheelValue?(container: HTMLElement, value: string, animate: boolean): void;
    syncCarouselValue?(container: HTMLElement, value: string): void;
    formatSliderValue?(itemId: string, key: string, value: number): string;
    formatStepperValue?(itemId: string, key: string, value: number): string;
    formatDateValue?(itemId: string, key: string, value: string): string;
    colorPlaceholderOf?(itemId: string, key: string): string;
    syncCodeEditor?(textarea: HTMLTextAreaElement): void;
    syncCustomFields?(itemId: string, config: ItemConfig): void;
}

interface ControlBinding<T extends HTMLElement> {
    readonly element: T;
    readonly encoded: string;
    readonly key: string;
}

interface ItemControlGroup {
    switches: ControlBinding<HTMLInputElement>[];
    selects: ControlBinding<HTMLSelectElement>[];
    segmenteds: ControlBinding<HTMLElement>[];
    sliders: ControlBinding<HTMLInputElement>[];
    steppers: ControlBinding<HTMLElement>[];
    chips: ControlBinding<HTMLElement>[];
    wheels: ControlBinding<HTMLElement>[];
    dates: ControlBinding<HTMLElement>[];
    colors: ControlBinding<HTMLElement>[];
    carousels: ControlBinding<HTMLElement>[];
    inputs: ControlBinding<HTMLInputElement | HTMLTextAreaElement>[];
}

export class PanelEdits {
    private pending = new Map<string, ItemConfig>();
    private readonly dirtyControls = new Map<string, number>();
    private editSeq = 0;
    private flushTimer?: number;
    private freezeDepth = 0;
    private controlIndex?: Map<string, ItemControlGroup>;
    private controlIndexRoot?: HTMLElement;

    constructor(private readonly host: PanelEditsHost) {}

    get isFrozen(): boolean {
        return this.freezeDepth > 0;
    }

    invalidateControlIndex(): void {
        this.controlIndex = undefined;
        this.controlIndexRoot = undefined;
    }

    reset(): void {
        this.pending = new Map();
        this.dirtyControls.clear();
        this.freezeDepth = 0;
        this.clearFlushTimer();
        this.invalidateControlIndex();
    }

    freeze(): void {
        this.freezeDepth += 1;
    }

    unfreeze(): void {
        this.freezeDepth = Math.max(0, this.freezeDepth - 1);
    }

    discardAll(): void {
        this.clearFlushTimer();
        this.pending = new Map();
        this.dirtyControls.clear();
    }

    private lookupItem(itemId: string): NormalizedSettingsItem | undefined {
        return this.host.findItem ?
            this.host.findItem(itemId) :
            this.host.items.find((entry) => entry.id === itemId);
    }

    private maybeAutoExpand(itemId: string, key: string, value: unknown): void {
        const item = this.lookupItem(itemId);
        if (item && this.host.autoExpandOnEnable && this.host.isCollapseEnabled()) {
            const prevConfig = this.host.store.get(itemId);
            const wasEnabled = item.isEnabled ? item.isEnabled(prevConfig) : prevConfig.enabled === true;
            const nextConfig = {...prevConfig, [key]: value};
            const willBeEnabled = item.isEnabled ? item.isEnabled(nextConfig) : nextConfig.enabled === true;
            if (!wasEnabled && willBeEnabled && this.host.isItemCollapsedInDom(itemId)) {
                this.host.setItemCollapse(itemId, false);
            }
        }
    }

    commitControl(encodedKey: string, value: unknown): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        this.maybeAutoExpand(target.itemId, target.key, value);
        void this.commit(target.itemId, {[target.key]: value});
    }

    syncSliderDisplay(
        input: HTMLInputElement,
        encodedKey: string,
        raw: string | number,
        visualProgress?: number,
    ): void {
        const value = typeof raw === "number" ? raw : Number(raw);
        if (!Number.isFinite(value)) {
            return;
        }
        const [itemId, key] = parseBindKey(encodedKey);
        if (!key) {
            return;
        }
        const label = this.host.formatSliderValue?.(itemId, key, value) ?? String(value);
        input.setAttribute("aria-valuetext", label);
        const tooltip = input.closest<HTMLElement>(".b3-tooltips");
        if (tooltip && tooltip.getAttribute("aria-label") !== label) {
            tooltip.setAttribute("aria-label", label);
        }
        const wrap = input.closest<HTMLElement>("[data-psp-slider-wrap]");
        if (wrap && wrap.dataset.pspSliderAppearance !== "native") {
            let progress: number;
            if (visualProgress !== undefined && Number.isFinite(visualProgress)) {
                progress = Math.max(0, Math.min(1, visualProgress));
            } else {
                const min = Number(input.min);
                const max = Number(input.max);
                progress = Number.isFinite(min) && Number.isFinite(max) && max > min ?
                    Math.max(0, Math.min(1, (value - min) / (max - min))) :
                    0;
            }
            wrap.style.setProperty("--psp-slider-progress", String(progress));
        }
        const output = wrap?.querySelector<HTMLElement>("[data-psp-slider-value]");
        if (output && output.textContent !== label) {
            output.textContent = label;
        }
    }

    private findStepperField(
        encodedKey: string,
    ): {itemId: string; key: string; field: Extract<SettingField, {kind: "stepper";}>;} | undefined {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "stepper";}> =>
                entry.kind === "stepper" && entry.key === key,
        );
        return field ? {itemId, key, field} : undefined;
    }

    syncStepperDisplay(wrap: HTMLElement, encodedKey: string, raw: string | number): void {
        const value = typeof raw === "number" ? raw : Number(raw);
        if (!Number.isFinite(value)) {
            return;
        }
        const resolved = this.findStepperField(encodedKey);
        const bounds = resolved ? resolveStepperBounds(resolved.field) : {step: 1};
        const normalized = resolved ? normalizeStepperValue(value, resolved.field) : value;
        const label = resolved ?
            (this.host.formatStepperValue?.(resolved.itemId, resolved.key, normalized) ?? String(normalized)) :
            String(normalized);
        const disabled = wrap.getAttribute("aria-disabled") === "true";

        const input = wrap.querySelector<HTMLInputElement>("[data-psp-stepper]");
        if (input) {
            const nextStr = String(normalized);
            if (input.value !== nextStr) {
                input.value = nextStr;
            }
            input.setAttribute("aria-valuetext", label);
        }
        const display = wrap.querySelector<HTMLElement>("[data-psp-stepper-display]");
        if (display) {
            if (display.textContent !== label) {
                display.textContent = label;
            }
            display.setAttribute("aria-valuenow", String(normalized));
            display.setAttribute("aria-valuetext", label);
        }
        const decBtn = wrap.querySelector<HTMLButtonElement>('[data-psp-stepper-step="-1"]');
        if (decBtn) {
            decBtn.disabled = disabled || (bounds.min !== undefined && normalized <= bounds.min);
        }
        const incBtn = wrap.querySelector<HTMLButtonElement>('[data-psp-stepper-step="1"]');
        if (incBtn) {
            incBtn.disabled = disabled || (bounds.max !== undefined && normalized >= bounds.max);
        }
    }

    stepStepper(
        wrap: HTMLElement,
        encodedKey: string,
        delta: number,
        mode: "immediate" | "debounced" = "immediate",
    ): boolean {
        if (wrap.getAttribute("aria-disabled") === "true" || this.isFrozen) {
            return false;
        }
        const resolved = this.findStepperField(encodedKey);
        if (!resolved) {
            return false;
        }
        const input = wrap.querySelector<HTMLInputElement>("[data-psp-stepper]");
        const display = wrap.querySelector<HTMLElement>("[data-psp-stepper-display]");
        const rawCurrent = input ?
            Number(input.value) :
            Number(display?.getAttribute("aria-valuenow") ?? this.host.store.get(resolved.itemId)[resolved.key]);
        const base = Number.isFinite(rawCurrent) ?
            rawCurrent :
            Number(this.host.store.get(resolved.itemId)[resolved.key] ?? resolved.field.default);
        const current = normalizeStepperValue(base, resolved.field);
        const next = stepStepperValue(current, delta, resolved.field);
        this.syncStepperDisplay(wrap, encodedKey, next);
        if (next === current) {
            return false;
        }
        if (mode === "debounced") {
            this.schedule(resolved.itemId, {[resolved.key]: next});
        } else {
            this.maybeAutoExpand(resolved.itemId, resolved.key, next);
            void this.commit(resolved.itemId, {[resolved.key]: next});
        }
        return true;
    }

    setStepperBound(wrap: HTMLElement, encodedKey: string, bound: "min" | "max"): boolean {
        if (wrap.getAttribute("aria-disabled") === "true" || this.isFrozen) {
            return false;
        }
        const resolved = this.findStepperField(encodedKey);
        if (!resolved) {
            return false;
        }
        const bounds = resolveStepperBounds(resolved.field);
        const target = bound === "min" ? bounds.min : bounds.max;
        if (target === undefined) {
            return false;
        }
        const next = normalizeStepperValue(target, resolved.field);
        this.syncStepperDisplay(wrap, encodedKey, next);
        this.maybeAutoExpand(resolved.itemId, resolved.key, next);
        void this.commit(resolved.itemId, {[resolved.key]: next});
        return true;
    }

    syncDateDisplay(wrap: HTMLElement, encodedKey: string, value: string): void {
        const c = this.host.classes;
        const [itemId, key] = parseBindKey(encodedKey);
        const text = this.host.formatDateValue?.(itemId, key, value) ?? value;
        const isEmpty = value === "";
        wrap.dataset.pspDateValue = value;
        const textEl = wrap.querySelector<HTMLElement>("[data-psp-date-text]");
        if (textEl) {
            if (textEl.textContent !== text) {
                textEl.textContent = text;
            }
            textEl.classList.toggle(c.datePlaceholder, isEmpty);
        }
        const clearBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-date-clear]");
        if (clearBtn) {
            if (isEmpty && clearBtn.ownerDocument.activeElement === clearBtn) {
                wrap.querySelector<HTMLButtonElement>("[data-psp-date-trigger]")?.focus?.({preventScroll: true});
            }
            clearBtn.classList.toggle("fn__none", isEmpty);
        }
    }

    syncColorDisplay(wrap: HTMLElement, encodedKey: string, value: string): void {
        const c = this.host.classes;
        const [itemId, key] = parseBindKey(encodedKey);
        const isEmpty = value === "";
        wrap.dataset.pspColorValue = value;
        const swatch = wrap.querySelector<HTMLElement>("[data-psp-color-swatch]");
        if (swatch) {
            swatch.classList.toggle(c.colorSwatchEmpty, isEmpty);
            if (isEmpty) {
                swatch.style.removeProperty("background-color");
            } else {
                swatch.style.backgroundColor = value;
            }
        }
        const code = wrap.querySelector<HTMLElement>("[data-psp-color-code]");
        if (code) {
            const label = isEmpty ? (this.host.colorPlaceholderOf?.(itemId, key) ?? "") : value;
            if (code.textContent !== label) {
                code.textContent = label;
            }
            code.classList.toggle(c.datePlaceholder, isEmpty);
        }
        const clearBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-color-clear]");
        if (clearBtn) {
            if (isEmpty && clearBtn.ownerDocument.activeElement === clearBtn) {
                wrap.querySelector<HTMLButtonElement>("[data-psp-color-trigger]")?.focus?.({preventScroll: true});
            }
            clearBtn.classList.toggle("fn__none", isEmpty);
        }
        wrap.querySelectorAll<HTMLButtonElement>("[data-psp-color-preset]").forEach((btn) => {
            const active = !isEmpty && btn.dataset.pspColorPreset === value;
            btn.classList.toggle(c.colorPresetActive, active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    syncChipsDisplay(container: HTMLElement, selected: readonly string[]): void {
        const c = this.host.classes;
        const set = new Set(selected);
        container.querySelectorAll<HTMLButtonElement>("[data-psp-chip-option]").forEach((button) => {
            const value = button.dataset.pspChipOption ?? "";
            const active = set.has(value);
            button.classList.toggle("b3-chip--primary", active);
            button.classList.toggle(c.chipActive, active);
            button.setAttribute("aria-checked", active ? "true" : "false");
        });
    }

    toggleChipOption(container: HTMLElement, encodedKey: string, value: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.isFrozen) {
            return;
        }
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "chips";}> =>
                entry.kind === "chips" && entry.key === key,
        );
        if (!field) {
            return;
        }
        const currentRaw = this.host.store.get(itemId)[key];
        const current = Array.isArray(currentRaw) ?
            normalizeChipsValue(currentRaw.filter((v): v is string => typeof v === "string"), field) :
            normalizeChipsValue(field.default, field);
        const {min, max} = resolveChipsLimits(field);
        const exists = current.includes(value);
        let next: string[];
        if (exists) {
            if (current.length <= min) {
                return;
            }
            next = current.filter((entry) => entry !== value);
        } else {
            if (max !== undefined && current.length >= max) {
                return;
            }
            next = [...current, value];
        }
        this.syncChipsDisplay(container, next);
        this.maybeAutoExpand(itemId, key, next);
        void this.commit(itemId, {[key]: next});
    }

    typeInput(encodedKey: string, raw: string): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        if (!target.numeric) {
            this.schedule(target.itemId, {[target.key]: raw});
            return;
        }
        if (raw.trim() === "") {
            return;
        }
        const value = Number(raw);
        if (Number.isFinite(value)) {
            this.schedule(target.itemId, {[target.key]: value});
        }
    }

    commitInput(encodedKey: string, raw: string): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        if (target.numeric) {
            const parsed = raw.trim() === "" ? Number.NaN : Number(raw);
            if (!Number.isFinite(parsed)) {
                this.syncControls(target.itemId);
                return;
            }
            if (target.autoExpand) {
                this.maybeAutoExpand(target.itemId, target.key, parsed);
            }
            void this.commit(target.itemId, {[target.key]: parsed});
            return;
        }
        void this.commit(target.itemId, {[target.key]: raw});
    }

    private targetOf(
        encodedKey: string,
    ): {itemId: string; key: string; numeric: boolean; autoExpand: boolean;} | undefined {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        if (!item) {
            this.host.logger.warn(`control "${encodedKey}" has no matching item, change discarded`);
            return undefined;
        }
        const field = item.settings.find((entry) => entry.key === key);
        const autoExpand = field?.kind === "slider" || field?.kind === "stepper";
        return {itemId, key, numeric: field?.kind === "number" || autoExpand, autoExpand};
    }

    private commit(itemId: string, patch: ItemConfig): Promise<void> {
        if (this.isFrozen) {
            return Promise.resolve();
        }
        this.markEdits(itemId, patch);
        const queued = this.pending.get(itemId);
        this.pending.delete(itemId);
        this.clearFlushTimer();
        const writing = this.write(itemId, queued ? {...queued, ...patch} : patch);
        if (this.pending.size > 0) {
            this.armFlushTimer();
        }
        return writing;
    }

    private schedule(itemId: string, patch: ItemConfig): void {
        if (this.isFrozen) {
            return;
        }
        this.markEdits(itemId, patch);
        this.pending.set(itemId, {...this.pending.get(itemId), ...patch});
        this.clearFlushTimer();
        if (this.host.debounceMs <= 0) {
            void this.flushPending();
            return;
        }
        this.armFlushTimer();
    }

    private markEdits(itemId: string, patch: ItemConfig): void {
        for (const key of Object.keys(patch)) {
            this.dirtyControls.set(bindKey(itemId, key), ++this.editSeq);
        }
    }

    private settleEdits(itemId: string, patch: ItemConfig, editSeq: number): void {
        for (const key of Object.keys(patch)) {
            const encoded = bindKey(itemId, key);
            const last = this.dirtyControls.get(encoded);
            if (last !== undefined && last <= editSeq) {
                this.dirtyControls.delete(encoded);
            }
        }
    }

    private armFlushTimer(): void {
        this.flushTimer = window.setTimeout(() => {
            this.flushTimer = undefined;
            void this.flushPending();
        }, this.host.debounceMs);
    }

    async flushPending(): Promise<void> {
        this.clearFlushTimer();
        if (this.pending.size === 0) {
            return;
        }
        if (this.host.isDisposed()) {
            this.pending = new Map();
            return;
        }
        const queued = [...this.pending];
        this.pending = new Map();
        for (const [itemId, patch] of queued) {
            await this.write(itemId, patch);
        }
    }

    clearFlushTimer(): void {
        if (this.flushTimer === undefined) {
            return;
        }
        window.clearTimeout(this.flushTimer);
        this.flushTimer = undefined;
    }

    private async write(itemId: string, patch: ItemConfig): Promise<void> {
        const editSeq = this.editSeq;
        let succeeded = false;
        try {
            await this.host.store.patch(itemId, patch);
            succeeded = true;
        } catch (error) {
            this.host.reporter.report(`settings.${itemId}`, error, true, this.host.root?.ownerDocument);
        } finally {
            this.settleEdits(itemId, patch, editSeq);
            this.syncControls(itemId);
            if (succeeded) {
                this.host.notifyChange(itemId, {...this.host.store.get(itemId)});
            }
        }
    }

    syncControls(itemId: string): void {
        this.applyConfig(itemId, this.host.store.get(itemId));
    }

    private ensureControlIndex(root: HTMLElement): Map<string, ItemControlGroup> {
        if (this.controlIndex && this.controlIndexRoot === root) {
            return this.controlIndex;
        }
        const map = new Map<string, ItemControlGroup>();
        const groupOf = (itemId: string): ItemControlGroup => {
            let group = map.get(itemId);
            if (!group) {
                group = {switches: [], selects: [], segmenteds: [], sliders: [], steppers: [], chips: [], wheels: [], dates: [], colors: [], carousels: [], inputs: []};
                map.set(itemId, group);
            }
            return group;
        };
        root.querySelectorAll<HTMLInputElement>("[data-psp-switch]").forEach((input) => {
            const encoded = input.dataset.pspSwitch;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).switches.push({element: input, encoded, key});
            }
        });
        root.querySelectorAll<HTMLSelectElement>("[data-psp-select]").forEach((select) => {
            const encoded = select.dataset.pspSelect;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).selects.push({element: select, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-segmented]").forEach((segmented) => {
            const encoded = segmented.dataset.pspSegmented;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).segmenteds.push({element: segmented, encoded, key});
            }
        });
        root.querySelectorAll<HTMLInputElement>("[data-psp-slider]").forEach((slider) => {
            const encoded = slider.dataset.pspSlider;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).sliders.push({element: slider, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-stepper-wrap]").forEach((wrap) => {
            const encoded = wrap.dataset.pspStepperWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).steppers.push({element: wrap, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-chips]").forEach((chips) => {
            const encoded = chips.dataset.pspChips;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).chips.push({element: chips, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-wheel]").forEach((wheel) => {
            const encoded = wheel.dataset.pspWheel;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).wheels.push({element: wheel, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-date-wrap]").forEach((wrap) => {
            const encoded = wrap.dataset.pspDateWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).dates.push({element: wrap, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-color-wrap]").forEach((wrap) => {
            const encoded = wrap.dataset.pspColorWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).colors.push({element: wrap, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>('[data-psp-carousel][data-psp-carousel-selectable="1"]').forEach((carousel) => {
            const encoded = carousel.dataset.pspCarousel;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).carousels.push({element: carousel, encoded, key});
            }
        });
        root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
            "[data-psp-number], [data-psp-text], [data-psp-textarea]",
        ).forEach((input) => {
            const encoded = input.dataset.pspNumber ?? input.dataset.pspText ?? input.dataset.pspTextarea;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).inputs.push({element: input, encoded, key});
            }
        });
        this.controlIndex = map;
        this.controlIndexRoot = root;
        return map;
    }

    applyConfig(itemId: string, config: ItemConfig): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const group = this.ensureControlIndex(root).get(itemId);
        if (group) {
            for (const {element, encoded, key} of group.switches) {
                if (!this.dirtyControls.has(encoded)) {
                    const next = config[key] === true;
                    if (element.checked !== next) {
                        element.checked = next;
                    }
                }
            }
            for (const {element, encoded, key} of group.selects) {
                if (!this.dirtyControls.has(encoded)) {
                    const next = String(config[key] ?? "");
                    if (element.value !== next) {
                        element.value = next;
                    }
                }
            }
            for (const {element, encoded, key} of group.segmenteds) {
                if (!this.dirtyControls.has(encoded)) {
                    this.host.syncSegmentedValue?.(element, String(config[key] ?? ""), true);
                }
            }
            for (const {element, encoded, key} of group.sliders) {
                if (!this.dirtyControls.has(encoded)) {
                    const rawValue = config[key];
                    const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
                    const next = Number.isFinite(num) ? String(num) : "";
                    if (element.value !== next) {
                        element.value = next;
                    }
                    if (Number.isFinite(num)) {
                        this.syncSliderDisplay(element, encoded, num);
                    }
                }
            }
            for (const {element, encoded, key} of group.steppers) {
                if (!this.dirtyControls.has(encoded)) {
                    const rawValue = config[key];
                    const num = typeof rawValue === "number" ? rawValue : Number(rawValue);
                    if (Number.isFinite(num)) {
                        this.syncStepperDisplay(element, encoded, num);
                    }
                }
            }
            for (const {element, encoded, key} of group.chips) {
                if (!this.dirtyControls.has(encoded)) {
                    const rawValue = config[key];
                    const selected = Array.isArray(rawValue) ?
                        rawValue.filter((entry): entry is string => typeof entry === "string") :
                        [];
                    this.syncChipsDisplay(element, selected);
                }
            }
            for (const {element, encoded, key} of group.wheels) {
                if (!this.dirtyControls.has(encoded)) {
                    this.host.syncWheelValue?.(element, String(config[key] ?? ""), true);
                }
            }
            for (const {element, encoded, key} of group.dates) {
                if (!this.dirtyControls.has(encoded)) {
                    this.syncDateDisplay(element, encoded, String(config[key] ?? ""));
                }
            }
            for (const {element, encoded, key} of group.colors) {
                if (!this.dirtyControls.has(encoded)) {
                    this.syncColorDisplay(element, encoded, String(config[key] ?? ""));
                }
            }
            for (const {element, encoded, key} of group.carousels) {
                if (!this.dirtyControls.has(encoded)) {
                    this.host.syncCarouselValue?.(element, String(config[key] ?? ""));
                }
            }
            for (const {element, encoded, key} of group.inputs) {
                if (!this.dirtyControls.has(encoded)) {
                    const next = String(config[key] ?? "");
                    if (element.value !== next) {
                        element.value = next;
                    }
                    if (element.tagName === "TEXTAREA") {
                        this.host.syncCodeEditor?.(element as HTMLTextAreaElement);
                    }
                }
            }
        }
        this.host.syncCustomFields?.(itemId, config);
    }
}
