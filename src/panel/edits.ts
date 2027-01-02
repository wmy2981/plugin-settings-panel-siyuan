/**
 * 设置面板「改完即落盘」引擎：防抖合并写盘、在途输入保护、失败自动回滚控件、开启自动展开子项。
 */
import {
    colorToAlpha,
    colorToCss,
    colorToHexRgb,
    sameColorValue,
} from "../core/color";
import {normalizeDateRangeValue} from "../core/date-range";
import {normalizeDurationValue} from "../core/duration";
import {normalizeEntityValue} from "../core/entity";
import type {ErrorReporter} from "../core/error";
import {isFilePersisted, normalizeFileValue} from "../core/file";
import {normalizeIconValue} from "../core/icon";
import {
    normalizeCheckboxGroupValue,
    normalizeObjectListValue,
} from "../core/list-controls";
import {normalizeRangeValue, resolveRangeBounds} from "../core/range";
import {normalizeScheduleValue} from "../core/schedule";
import {normalizeSpacingValue} from "../core/spacing";
import {
    normalizeChipsValue,
    normalizeComboboxValue,
    normalizeKeyValueList,
    normalizeStepperValue,
    normalizeTagsValue,
    resolveChipsLimits,
    resolveStepperBounds,
    stepStepperValue,
} from "../core/store";
import type {PanelClasses} from "./classes";
import {
    kvListItemsHtml,
    tagsListHtml,
    type KvListLabels,
} from "./html";
import type {
    ItemConfig,
    KeyValueEntry,
    NormalizedSettingsItem,
    PanelLogger,
    SettingField,
    SettingsStoreAdapter,
} from "../types";
import {
    bindKey,
    escapeAttrValue,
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
    t?(key: string, fallback?: string): string;
    isCollapseEnabled(): boolean;
    isDisposed(): boolean;
    isItemCollapsedInDom(itemId: string): boolean;
    setItemCollapse(itemId: string, collapsed: boolean): void;
    notifyChange(itemId: string, config: ItemConfig): void;
    syncSegmentedValue?(container: HTMLElement, value: string, animate: boolean): void;
    syncWheelValue?(container: HTMLElement, value: string, animate: boolean): void;
    syncCarouselValue?(container: HTMLElement, value: string): void;
    syncHotkeyValue?(wrap: HTMLElement, encodedKey: string, value: string): void;
    syncComboboxValue?(container: HTMLElement, encodedKey: string, value: string | readonly string[]): void;
    syncEntityValue?(container: HTMLElement, encodedKey: string, value: string | readonly string[]): void;
    syncIconValue?(wrap: HTMLElement, encodedKey: string, value: string): void;
    syncFileValue?(container: HTMLElement, encodedKey: string, value: unknown): void;
    syncDurationValue?(wrap: HTMLElement, encodedKey: string, value: number): void;
    syncDateRangeValue?(wrap: HTMLElement, encodedKey: string, value: {start: string; end: string;}): void;
    syncScheduleValue?(wrap: HTMLElement, encodedKey: string, value: unknown): void;
    syncSpacingValue?(wrap: HTMLElement, encodedKey: string, value: unknown): void;
    syncCheckboxGroupValue?(container: HTMLElement, encodedKey: string, value: readonly string[]): void;
    syncSortableListValue?(encodedKey: string, value: unknown): void;
    syncObjectListValue?(encodedKey: string, value: readonly Record<string, unknown>[]): void;
    kvListLabelsOf?(field: Extract<SettingField, {kind: "kv-list";}>): KvListLabels;
    formatSliderValue?(itemId: string, key: string, value: number): string;
    formatRangeThumb?(itemId: string, key: string, value: number, thumb: "start" | "end"): string;
    formatRangeSummary?(itemId: string, key: string, range: readonly [number, number]): string;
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
    radios: ControlBinding<HTMLElement>[];
    ranges: ControlBinding<HTMLElement>[];
    carousels: ControlBinding<HTMLElement>[];
    tags: ControlBinding<HTMLElement>[];
    hotkeys: ControlBinding<HTMLElement>[];
    comboboxes: ControlBinding<HTMLElement>[];
    kvLists: ControlBinding<HTMLElement>[];
    entities: ControlBinding<HTMLElement>[];
    icons: ControlBinding<HTMLElement>[];
    files: ControlBinding<HTMLElement>[];
    durations: ControlBinding<HTMLElement>[];
    dateRanges: ControlBinding<HTMLElement>[];
    schedules: ControlBinding<HTMLElement>[];
    spacings: ControlBinding<HTMLElement>[];
    checkboxGroups: ControlBinding<HTMLElement>[];
    sortableLists: ControlBinding<HTMLElement>[];
    objectLists: ControlBinding<HTMLElement>[];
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

    scheduleControl(encodedKey: string, value: unknown): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        this.schedule(target.itemId, {[target.key]: value});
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
            if (visualProgress !== undefined && Number.isFinite(visualProgress)) {
                wrap.style.setProperty("--psp-slider-progress", String(Math.max(0, Math.min(1, visualProgress))));
            } else if (wrap.dataset.pspSliderDragging !== "true") {
                const min = Number(input.min);
                const max = Number(input.max);
                const progress = Number.isFinite(min) && Number.isFinite(max) && max > min ?
                    Math.max(0, Math.min(1, (value - min) / (max - min))) :
                    0;
                wrap.style.setProperty("--psp-slider-progress", String(progress));
            }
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

    syncColorDisplay(wrap: HTMLElement, encodedKey: string, value: string, visualAlpha?: number): void {
        const c = this.host.classes;
        const [itemId, key] = parseBindKey(encodedKey);
        const isEmpty = value === "";
        const alphaEnabled = wrap.dataset.pspColorAlphaEnabled === "1";
        wrap.dataset.pspColorValue = value;
        const swatch = wrap.querySelector<HTMLElement>("[data-psp-color-swatch]");
        if (swatch) {
            swatch.classList.toggle(c.colorSwatchEmpty, isEmpty);
            const cssColor = isEmpty ? "" : (colorToCss(value) || value);
            if (alphaEnabled) {
                const fill = swatch.querySelector<HTMLElement>("[data-psp-color-swatch-fill]");
                if (fill) {
                    if (isEmpty) {
                        fill.style.removeProperty("background-color");
                    } else {
                        fill.style.backgroundColor = cssColor;
                    }
                }
            } else if (isEmpty) {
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
        const copyBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-color-copy]");
        if (copyBtn) {
            copyBtn.classList.toggle("fn__none", isEmpty);
        }
        if (alphaEnabled) {
            const alphaWrap = wrap.querySelector<HTMLElement>("[data-psp-color-alpha-wrap]");
            const alphaInput = wrap.querySelector<HTMLInputElement>("[data-psp-color-alpha]");
            const alphaValueEl = wrap.querySelector<HTMLElement>("[data-psp-color-alpha-value]");
            const item = this.lookupItem(itemId);
            const field = item?.settings.find(
                (entry): entry is Extract<SettingField, {kind: "color";}> =>
                    entry.kind === "color" && entry.key === key,
            );
            const fallback = field?.fallbackColor ?? "#3575f0";
            const alpha = isEmpty ? 1 : colorToAlpha(value, 1);
            const rgbHex = colorToHexRgb(isEmpty ? fallback : value, fallback);
            const alphaPct = Math.round(alpha * 100);
            const alphaControl = wrap.querySelector<HTMLElement>("[data-psp-color-alpha-control]");
            if (alphaWrap) {
                alphaWrap.style.setProperty("--psp-color-rgb", rgbHex);
                if (visualAlpha !== undefined && Number.isFinite(visualAlpha)) {
                    alphaWrap.style.setProperty("--psp-color-alpha", String(Math.max(0, Math.min(1, visualAlpha))));
                } else if (alphaWrap.dataset.pspColorAlphaDragging !== "true") {
                    alphaWrap.style.setProperty("--psp-color-alpha", String(alpha));
                }
            }
            if (alphaControl) {
                const tipText = `${alphaPct}%`;
                if (alphaControl.getAttribute("aria-label") !== tipText) {
                    alphaControl.setAttribute("aria-label", tipText);
                }
            }
            if (alphaInput) {
                if (Number(alphaInput.value) !== alpha) {
                    alphaInput.value = String(alpha);
                }
                alphaInput.setAttribute("aria-valuetext", `${alphaPct}%`);
            }
            if (alphaValueEl) {
                const text = `${alphaPct}%`;
                if (alphaValueEl.textContent !== text) {
                    alphaValueEl.textContent = text;
                }
            }
        }
        wrap.querySelectorAll<HTMLButtonElement>("[data-psp-color-preset]").forEach((btn) => {
            const presetVal = btn.dataset.pspColorPreset ?? "";
            const active = !isEmpty && (alphaEnabled ? sameColorValue(presetVal, value) : presetVal === value);
            btn.classList.toggle(c.colorPresetActive, active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    syncRadioDisplay(container: HTMLElement, value: string): void {
        const c = this.host.classes;
        container.querySelectorAll<HTMLButtonElement>("[data-psp-radio-option]").forEach((btn) => {
            const active = btn.dataset.pspRadioOption === value;
            btn.classList.toggle(c.radioOptionActive, active);
            btn.setAttribute("aria-checked", active ? "true" : "false");
        });
    }

    syncRangeDisplay(
        wrap: HTMLElement,
        encodedKey: string,
        range: readonly [number, number],
        overrideProgress?: {start?: number; end?: number;},
    ): void {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "range";}> =>
                entry.kind === "range" && entry.key === key,
        );
        const bounds = field ?
            resolveRangeBounds(field) :
            resolveRangeBounds({
                min: Number(wrap.dataset.pspRangeMin),
                max: Number(wrap.dataset.pspRangeMax),
                step: Number(wrap.dataset.pspRangeStep),
                minGap: Number(wrap.dataset.pspRangeMinGap),
                maxGap: wrap.dataset.pspRangeMaxGap !== undefined ? Number(wrap.dataset.pspRangeMaxGap) : undefined,
            });
        const [start, end] = normalizeRangeValue(range, bounds).value;
        wrap.dataset.pspRangeStart = String(start);
        wrap.dataset.pspRangeEnd = String(end);
        const span = bounds.max - bounds.min;
        if (overrideProgress !== undefined) {
            const startPct = overrideProgress.start ??
                (span > 0 ? Math.max(0, Math.min(1, (start - bounds.min) / span)) : 0);
            const endPct = overrideProgress.end ??
                (span > 0 ? Math.max(0, Math.min(1, (end - bounds.min) / span)) : 1);
            wrap.style.setProperty("--psp-range-start", String(Math.max(0, Math.min(1, startPct))));
            wrap.style.setProperty("--psp-range-end", String(Math.max(0, Math.min(1, endPct))));
        } else if (wrap.dataset.pspRangeDragging !== "true") {
            const startPct = span > 0 ? Math.max(0, Math.min(1, (start - bounds.min) / span)) : 0;
            const endPct = span > 0 ? Math.max(0, Math.min(1, (end - bounds.min) / span)) : 1;
            wrap.style.setProperty("--psp-range-start", String(startPct));
            wrap.style.setProperty("--psp-range-end", String(endPct));
        }

        const startText = this.host.formatRangeThumb ?
            this.host.formatRangeThumb(itemId, key, start, "start") :
            String(start);
        const endText = this.host.formatRangeThumb ?
            this.host.formatRangeThumb(itemId, key, end, "end") :
            String(end);
        const summaryText = this.host.formatRangeSummary ?
            this.host.formatRangeSummary(itemId, key, [start, end]) :
            `${startText} – ${endText}`;

        const startThumb = wrap.querySelector<HTMLButtonElement>('[data-psp-range-thumb="start"]');
        if (startThumb) {
            startThumb.setAttribute("aria-valuenow", String(start));
            startThumb.setAttribute("aria-valuetext", startText);
            const tip = startThumb.querySelector<HTMLElement>('[data-psp-range-tooltip="start"]');
            if (tip && tip.textContent !== startText) {
                tip.textContent = startText;
            }
        }
        const endThumb = wrap.querySelector<HTMLButtonElement>('[data-psp-range-thumb="end"]');
        if (endThumb) {
            endThumb.setAttribute("aria-valuenow", String(end));
            endThumb.setAttribute("aria-valuetext", endText);
            const tip = endThumb.querySelector<HTMLElement>('[data-psp-range-tooltip="end"]');
            if (tip && tip.textContent !== endText) {
                tip.textContent = endText;
            }
        }
        const output = wrap.querySelector<HTMLElement>("[data-psp-range-value]");
        if (output && output.textContent !== summaryText) {
            output.textContent = summaryText;
        }
        const startInput = wrap.querySelector<HTMLInputElement>('[data-psp-range-input="start"]');
        if (startInput && startInput.ownerDocument.activeElement !== startInput && startInput.value !== String(start)) {
            startInput.value = String(start);
        }
        const endInput = wrap.querySelector<HTMLInputElement>('[data-psp-range-input="end"]');
        if (endInput && endInput.ownerDocument.activeElement !== endInput && endInput.value !== String(end)) {
            endInput.value = String(end);
        }
    }

    syncChipsDisplay(container: HTMLElement, selected: readonly string[]): void {
        const c = this.host.classes;
        const set = new Set(selected);
        const groupDisabled = container.getAttribute("aria-disabled") === "true";
        const minRaw = container.dataset.pspChipsMin;
        const maxRaw = container.dataset.pspChipsMax;
        const min = minRaw ? Number(minRaw) : 0;
        const max = maxRaw !== undefined && maxRaw !== "" ? Number(maxRaw) : undefined;
        container.querySelectorAll<HTMLButtonElement>("[data-psp-chip-option]").forEach((button) => {
            const value = button.dataset.pspChipOption ?? "";
            const active = set.has(value);
            const limitLocked = (!active && max !== undefined && Number.isFinite(max) && set.size >= max) ||
                (active && Number.isFinite(min) && min > 0 && set.size <= min);
            const disabled = groupDisabled || limitLocked;
            button.classList.toggle("b3-chip--primary", active);
            button.classList.toggle(c.chipActive, active);
            button.setAttribute("aria-checked", active ? "true" : "false");
            button.disabled = disabled;
            if (disabled) {
                button.setAttribute("aria-disabled", "true");
            } else {
                button.removeAttribute("aria-disabled");
            }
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

    private hasFieldValidator(encodedKey: string): boolean {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find((entry) => entry.key === key);
        if (!field) {
            return false;
        }
        return (field.kind === "text" || field.kind === "password" || field.kind === "textarea" ||
            field.kind === "number") && typeof field.validate === "function";
    }

    private hasPendingKey(itemId: string, key: string): boolean {
        const queued = this.pending.get(itemId);
        return Boolean(queued && Object.prototype.hasOwnProperty.call(queued, key));
    }

    private validateTextControl(encodedKey: string, raw: string): boolean {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "text" | "password" | "textarea";}> =>
                (entry.kind === "text" || entry.kind === "password" || entry.kind === "textarea") &&
                entry.key === key,
        );
        if (!field) {
            return true;
        }
        this.syncTextInputActions(encodedKey, raw);
        if (!field.validate) {
            return true;
        }
        let errorMsg: string | null | undefined;
        try {
            errorMsg = field.validate(raw);
        } catch (error) {
            this.host.reporter.report(`${field.kind}.${encodedKey}.validate`, error, false, this.host.root?.ownerDocument);
            errorMsg = null;
        }
        const resolved = errorMsg ? (this.host.t ? this.host.t(errorMsg) : errorMsg) : "";
        this.setTextControlError(encodedKey, resolved);
        return !resolved;
    }

    private validateNumberControl(encodedKey: string, value: number, raw: string): boolean {
        this.syncTextInputActions(encodedKey, raw);
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "number";}> =>
                entry.kind === "number" && entry.key === key,
        );
        if (!field || !field.validate) {
            return true;
        }
        let errorMsg: string | null | undefined;
        try {
            errorMsg = field.validate(value);
        } catch (error) {
            this.host.reporter.report(`number.${encodedKey}.validate`, error, false, this.host.root?.ownerDocument);
            errorMsg = null;
        }
        const resolved = errorMsg ? (this.host.t ? this.host.t(errorMsg) : errorMsg) : "";
        this.setTextControlError(encodedKey, resolved);
        return !resolved;
    }

    private setTextControlError(encodedKey: string, message: string): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        const escaped = escapeAttrValue(encodedKey);
        const group = root.querySelector<HTMLElement>(`[data-psp-input-group="${escaped}"]`);
        const errorEl = root.querySelector<HTMLElement>(`[data-psp-field-error="${escaped}"]`);
        const control = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(
            `[data-psp-text="${escaped}"], [data-psp-textarea="${escaped}"], [data-psp-number="${escaped}"]`,
        );
        if (group) {
            group.classList.toggle(c.inputGroupInvalid, Boolean(message));
        }
        if (control) {
            if (message) {
                control.setAttribute("aria-invalid", "true");
            } else {
                control.removeAttribute("aria-invalid");
            }
        }
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.title = message;
            errorEl.classList.toggle("fn__none", !message);
        }
    }

    private syncTextInputActions(encodedKey: string, raw: string): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const escaped = escapeAttrValue(encodedKey);
        const isEmpty = raw === "";
        const copyBtn = root.querySelector<HTMLButtonElement>(`[data-psp-input-copy="${escaped}"]`);
        if (copyBtn) {
            copyBtn.disabled = isEmpty;
        }
        const clearBtn = root.querySelector<HTMLButtonElement>(`[data-psp-input-clear="${escaped}"]`);
        if (clearBtn) {
            clearBtn.classList.toggle("fn__none", isEmpty);
        }
    }

    private cancelPendingKey(itemId: string, key: string): void {
        const queued = this.pending.get(itemId);
        if (!queued || !Object.prototype.hasOwnProperty.call(queued, key)) {
            return;
        }
        const next = {...queued};
        delete next[key];
        if (Object.keys(next).length === 0) {
            this.pending.delete(itemId);
        } else {
            this.pending.set(itemId, next);
        }
        this.dirtyControls.delete(bindKey(itemId, key));
    }

    syncTagsDisplay(container: HTMLElement, tags: readonly string[]): void {
        const c = this.host.classes;
        const disabled = container.getAttribute("aria-disabled") === "true";
        const listEl = container.querySelector<HTMLElement>("[data-psp-tags-list]");
        if (listEl) {
            const tpl = this.host.t ? this.host.t("panel.tags.remove") : "Remove {tag}";
            listEl.innerHTML = tagsListHtml(c, tags, tpl, disabled);
        }
        const addBtn = container.querySelector<HTMLButtonElement>("[data-psp-tags-add]");
        if (addBtn) {
            const maxRaw = container.dataset.pspTagsMax;
            const maxItems = maxRaw !== undefined && maxRaw !== "" ? Number(maxRaw) : undefined;
            const atMax = maxItems !== undefined && Number.isFinite(maxItems) && tags.length >= maxItems;
            addBtn.disabled = disabled || atMax;
        }
    }

    clearContainerFieldError(container: HTMLElement): void {
        this.setContainerFieldError(container, "");
    }

    private setContainerFieldError(container: HTMLElement, message: string): void {
        const errorEl = container.querySelector<HTMLElement>("[data-psp-field-error]");
        if (!errorEl) {
            return;
        }
        errorEl.textContent = message;
        errorEl.title = message;
        errorEl.classList.toggle("fn__none", !message);
    }

    private splitTagsRaw(raw: string, separators?: readonly string[] | RegExp): string[] {
        if (separators instanceof RegExp) {
            return raw.split(separators);
        }
        if (Array.isArray(separators) && separators.length > 0) {
            const escaped = separators
                .filter((sep) => sep.length > 0)
                .map((sep) => sep.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
            if (escaped.length > 0) {
                return raw.split(new RegExp(escaped.join("|"), "g"));
            }
        }
        return raw.split(/[\r\n,;，；]+/);
    }

    hasTagSeparator(raw: string, encodedKey: string): boolean {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "tags";}> =>
                entry.kind === "tags" && entry.key === key,
        );
        const parts = this.splitTagsRaw(raw, field?.separators);
        return parts.length > 1;
    }

    addTagsFromRaw(container: HTMLElement, encodedKey: string, raw: string): boolean {
        if (container.getAttribute("aria-disabled") === "true" || this.isFrozen) {
            return false;
        }
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "tags";}> =>
                entry.kind === "tags" && entry.key === key,
        );
        if (!field) {
            return false;
        }
        const trim = field.trim !== false;
        const allowDuplicates = field.allowDuplicates === true;
        const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
            Math.floor(field.maxItems) :
            undefined;
        const currentRaw = this.host.store.get(itemId)[key];
        const current = Array.isArray(currentRaw) ?
            normalizeTagsValue(currentRaw.filter((v): v is string => typeof v === "string"), field) :
            normalizeTagsValue(field.default, field);

        const candidates = this.splitTagsRaw(raw, field.separators)
            .map((part) => (trim ? part.trim() : part))
            .filter((part) => part.length > 0);
        if (candidates.length === 0) {
            this.setContainerFieldError(container, "");
            return false;
        }

        const next = [...current];
        let lastError = "";
        let added = 0;

        for (const candidate of candidates) {
            if (!allowDuplicates && next.includes(candidate)) {
                lastError = this.host.t ? this.host.t("panel.tags.duplicate") : "Already exists";
                continue;
            }
            if (maxItems !== undefined && next.length >= maxItems) {
                const tpl = this.host.t ? this.host.t("panel.tags.maxItems") : "Up to {max} items allowed";
                lastError = tpl.replace("{max}", String(maxItems));
                break;
            }
            if (field.validate) {
                let err: string | null | undefined;
                try {
                    err = field.validate(candidate, next);
                } catch (error) {
                    this.host.reporter.report(`tags.${encodedKey}.validate`, error, false, container.ownerDocument);
                }
                if (err) {
                    lastError = this.host.t ? this.host.t(err) : err;
                    continue;
                }
            }
            next.push(candidate);
            added += 1;
        }

        this.setContainerFieldError(container, lastError);
        if (added > 0) {
            this.syncTagsDisplay(container, next);
            this.maybeAutoExpand(itemId, key, next);
            void this.commit(itemId, {[key]: next});
            return true;
        }
        return false;
    }

    removeTagAt(container: HTMLElement, encodedKey: string, index: number): void {
        if (container.getAttribute("aria-disabled") === "true" || this.isFrozen) {
            return;
        }
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "tags";}> =>
                entry.kind === "tags" && entry.key === key,
        );
        if (!field) {
            return;
        }
        const currentRaw = this.host.store.get(itemId)[key];
        const current = Array.isArray(currentRaw) ?
            normalizeTagsValue(currentRaw.filter((v): v is string => typeof v === "string"), field) :
            normalizeTagsValue(field.default, field);
        if (index < 0 || index >= current.length) {
            return;
        }
        const next = current.filter((_, idx) => idx !== index);
        this.setContainerFieldError(container, "");
        this.syncTagsDisplay(container, next);
        void this.commit(itemId, {[key]: next});
    }

    removeLastTag(container: HTMLElement, encodedKey: string): void {
        const [itemId, key] = parseBindKey(encodedKey);
        const currentRaw = this.host.store.get(itemId)[key];
        if (!Array.isArray(currentRaw) || currentRaw.length === 0) {
            return;
        }
        this.removeTagAt(container, encodedKey, currentRaw.length - 1);
    }

    syncKvListDisplay(container: HTMLElement, encodedKey: string, entries: readonly KeyValueEntry[]): void {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "kv-list";}> =>
                entry.kind === "kv-list" && entry.key === key,
        );
        if (!field) {
            return;
        }
        const c = this.host.classes;
        const disabled = container.getAttribute("aria-disabled") === "true";
        const labels: KvListLabels = this.host.kvListLabelsOf?.(field) ?? {
            empty: "No entries yet",
            add: "Add",
            edit: "Edit",
            delete: "Delete",
            moveUp: "Move up",
            moveDown: "Move down",
        };
        const itemsEl = container.querySelector<HTMLElement>("[data-psp-kv-items]");
        if (itemsEl) {
            const existingRows = [...itemsEl.querySelectorAll<HTMLElement>("[data-psp-kv-row]")];
            const enableToggle = field.enableToggle === true;
            const secretValue = field.secretValue === true;
            const sortable = field.sortable !== false && entries.length > 1;
            const canPatchInPlace = entries.length > 0 &&
                existingRows.length === entries.length &&
                existingRows.every((row, idx) => {
                    const hasToggle = Boolean(row.querySelector("[data-psp-kv-toggle]"));
                    const hasMove = Boolean(row.querySelector("[data-psp-kv-move]"));
                    return hasToggle === enableToggle && hasMove === (!disabled && sortable) &&
                        Number(row.dataset.pspKvRow) === idx;
                });
            if (canPatchInPlace) {
                entries.forEach((entry, index) => {
                    const row = existingRows[index];
                    const entryDisabled = enableToggle && entry.enabled === false;
                    row.classList.toggle(c.kvListItemDisabled, entryDisabled);
                    const toggle = row.querySelector<HTMLInputElement>("[data-psp-kv-toggle]");
                    if (toggle) {
                        const nextChecked = entry.enabled !== false;
                        if (toggle.checked !== nextChecked) {
                            toggle.checked = nextChecked;
                        }
                        toggle.disabled = disabled;
                        toggle.setAttribute("aria-label", entry.key);
                    }
                    const keyEl = row.querySelector<HTMLElement>(`.${c.kvListKey}`);
                    if (keyEl && keyEl.textContent !== entry.key) {
                        keyEl.textContent = entry.key;
                    }
                    const valEl = row.querySelector<HTMLElement>(`.${c.kvListValue}`);
                    const displayVal = secretValue ? (entry.value ? "••••••••" : "") : entry.value;
                    if (valEl && valEl.textContent !== displayVal) {
                        valEl.textContent = displayVal;
                    }
                    const upBtn = row.querySelector<HTMLButtonElement>('[data-psp-kv-move="-1"]');
                    if (upBtn) {
                        upBtn.disabled = disabled || index === 0;
                    }
                    const downBtn = row.querySelector<HTMLButtonElement>('[data-psp-kv-move="1"]');
                    if (downBtn) {
                        downBtn.disabled = disabled || index === entries.length - 1;
                    }
                });
            } else {
                itemsEl.innerHTML = kvListItemsHtml(c, entries, {
                    enableToggle: field.enableToggle,
                    sortable: field.sortable,
                    editable: field.editable,
                    deletable: field.deletable,
                    secretValue: field.secretValue,
                    disabled,
                    labels,
                });
            }
        }
        const addBtn = container.querySelector<HTMLButtonElement>("[data-psp-kv-add]");
        if (addBtn) {
            const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) ?
                Math.floor(field.maxItems) :
                undefined;
            addBtn.disabled = disabled || (maxItems !== undefined && entries.length >= maxItems);
        }
    }

    mutateKvList(
        container: HTMLElement,
        encodedKey: string,
        mutator: (entries: KeyValueEntry[], field: Extract<SettingField, {kind: "kv-list";}>) => KeyValueEntry[] | null,
    ): void {
        if (container.getAttribute("aria-disabled") === "true" || this.isFrozen) {
            return;
        }
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        const field = item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "kv-list";}> =>
                entry.kind === "kv-list" && entry.key === key,
        );
        if (!field) {
            return;
        }
        const raw = this.host.store.get(itemId)[key];
        const current = Array.isArray(raw) ?
            normalizeKeyValueList(raw, field) :
            normalizeKeyValueList(field.default, field);
        const next = mutator(current.map((e) => ({...e})), field);
        if (!next) {
            return;
        }
        const normalized = normalizeKeyValueList(next, field);
        this.syncKvListDisplay(container, encodedKey, normalized);
        this.maybeAutoExpand(itemId, key, normalized);
        void this.commit(itemId, {[key]: normalized});
    }

    typeInput(encodedKey: string, raw: string): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        this.syncTextInputActions(encodedKey, raw);
        this.setTextControlError(encodedKey, "");
        // 含自定义校验的控件在输入过程中不触发校验与写入，统一在失焦 / 提交时校验，避免打扰与误触发
        if (this.hasFieldValidator(encodedKey)) {
            this.cancelPendingKey(target.itemId, target.key);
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
                this.setTextControlError(encodedKey, "");
                this.syncControls(target.itemId);
                return;
            }
            if (!this.validateNumberControl(encodedKey, parsed, raw)) {
                this.cancelPendingKey(target.itemId, target.key);
                return;
            }
            const stored = this.host.store.get(target.itemId)[target.key];
            if (stored === parsed && !this.hasPendingKey(target.itemId, target.key)) {
                return;
            }
            if (target.autoExpand) {
                this.maybeAutoExpand(target.itemId, target.key, parsed);
            }
            void this.commit(target.itemId, {[target.key]: parsed});
            return;
        }
        let nextRaw = raw;
        const item = this.lookupItem(target.itemId);
        const field = item?.settings.find((entry) => entry.key === target.key);
        if ((field?.kind === "text" || field?.kind === "password") && field.trim === true) {
            const trimmed = raw.trim();
            if (trimmed !== raw) {
                nextRaw = trimmed;
                const el = this.host.root?.querySelector<HTMLInputElement>(
                    `[data-psp-text="${escapeAttrValue(encodedKey)}"]`,
                );
                if (el && el.value !== trimmed) {
                    el.value = trimmed;
                }
            }
        }
        if (!this.validateTextControl(encodedKey, nextRaw)) {
            this.cancelPendingKey(target.itemId, target.key);
            return;
        }
        const stored = this.host.store.get(target.itemId)[target.key];
        if (stored === nextRaw && !this.hasPendingKey(target.itemId, target.key)) {
            return;
        }
        void this.commit(target.itemId, {[target.key]: nextRaw});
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

    commitPatch(itemId: string, patch: ItemConfig): Promise<void> {
        return this.commit(itemId, patch);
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
                group = {
                    switches: [],
                    selects: [],
                    segmenteds: [],
                    sliders: [],
                    steppers: [],
                    chips: [],
                    wheels: [],
                    dates: [],
                    colors: [],
                    radios: [],
                    ranges: [],
                    carousels: [],
                    tags: [],
                    hotkeys: [],
                    comboboxes: [],
                    kvLists: [],
                    entities: [],
                    icons: [],
                    files: [],
                    durations: [],
                    dateRanges: [],
                    schedules: [],
                    spacings: [],
                    checkboxGroups: [],
                    sortableLists: [],
                    objectLists: [],
                    inputs: [],
                };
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
        root.querySelectorAll<HTMLElement>("[data-psp-radio]").forEach((radioEl) => {
            const encoded = radioEl.dataset.pspRadio;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).radios.push({element: radioEl, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-range-wrap]").forEach((wrap) => {
            const encoded = wrap.dataset.pspRangeWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).ranges.push({element: wrap, encoded, key});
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
        root.querySelectorAll<HTMLElement>("[data-psp-tags]").forEach((tagsEl) => {
            const encoded = tagsEl.dataset.pspTags;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).tags.push({element: tagsEl, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-hotkey-wrap]").forEach((wrap) => {
            const encoded = wrap.dataset.pspHotkeyWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).hotkeys.push({element: wrap, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-combobox]").forEach((combo) => {
            const encoded = combo.dataset.pspCombobox;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).comboboxes.push({element: combo, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-kv-list]").forEach((kvEl) => {
            const encoded = kvEl.dataset.pspKvList;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).kvLists.push({element: kvEl, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-entity]").forEach((entityEl) => {
            const encoded = entityEl.dataset.pspEntity;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).entities.push({element: entityEl, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-icon-wrap]").forEach((iconEl) => {
            const encoded = iconEl.dataset.pspIconWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).icons.push({element: iconEl, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-file]").forEach((fileEl) => {
            const encoded = fileEl.dataset.pspFile;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).files.push({element: fileEl, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-duration-wrap]").forEach((el) => {
            const encoded = el.dataset.pspDurationWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).durations.push({element: el, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-daterange-wrap]").forEach((el) => {
            const encoded = el.dataset.pspDaterangeWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).dateRanges.push({element: el, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-schedule-wrap]").forEach((el) => {
            const encoded = el.dataset.pspScheduleWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).schedules.push({element: el, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-spacing-wrap]").forEach((el) => {
            const encoded = el.dataset.pspSpacingWrap;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).spacings.push({element: el, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-cbgroup]").forEach((el) => {
            const encoded = el.dataset.pspCbgroup;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).checkboxGroups.push({element: el, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-slist]").forEach((el) => {
            const encoded = el.dataset.pspSlist;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).sortableLists.push({element: el, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-olist]").forEach((el) => {
            const encoded = el.dataset.pspOlist;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).objectLists.push({element: el, encoded, key});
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
                const sliderWrap = element.closest<HTMLElement>("[data-psp-slider-wrap]");
                if (!this.dirtyControls.has(encoded) && sliderWrap?.dataset.pspSliderDragging !== "true") {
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
                const alphaWrap = element.querySelector<HTMLElement>("[data-psp-color-alpha-wrap]");
                if (!this.dirtyControls.has(encoded) && alphaWrap?.dataset.pspColorAlphaDragging !== "true") {
                    this.syncColorDisplay(element, encoded, String(config[key] ?? ""));
                }
            }
            for (const {element, encoded, key} of group.radios) {
                if (!this.dirtyControls.has(encoded)) {
                    this.syncRadioDisplay(element, String(config[key] ?? ""));
                }
            }
            for (const {element, encoded, key} of group.ranges) {
                if (!this.dirtyControls.has(encoded) && element.dataset.pspRangeDragging !== "true") {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "range";}> =>
                            entry.kind === "range" && entry.key === key,
                    );
                    const pair = field ?
                        normalizeRangeValue(config[key], field).value :
                        (Array.isArray(config[key]) && config[key].length === 2 ?
                            [Number(config[key][0]), Number(config[key][1])] as [number, number] :
                            [0, 100] as [number, number]);
                    this.syncRangeDisplay(element, encoded, pair);
                }
            }
            for (const {element, encoded, key} of group.carousels) {
                if (!this.dirtyControls.has(encoded)) {
                    this.host.syncCarouselValue?.(element, String(config[key] ?? ""));
                }
            }
            for (const {element, encoded, key} of group.tags) {
                if (!this.dirtyControls.has(encoded)) {
                    const rawValue = config[key];
                    const tags = Array.isArray(rawValue) ?
                        rawValue.filter((entry): entry is string => typeof entry === "string") :
                        [];
                    this.syncTagsDisplay(element, tags);
                }
            }
            for (const {element, encoded, key} of group.hotkeys) {
                if (!this.dirtyControls.has(encoded)) {
                    this.host.syncHotkeyValue?.(element, encoded, String(config[key] ?? ""));
                }
            }
            for (const {element, encoded, key} of group.comboboxes) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "combobox";}> =>
                            entry.kind === "combobox" && entry.key === key,
                    );
                    const val = field ?
                        normalizeComboboxValue(config[key], field).value :
                        (Array.isArray(config[key]) ? (config[key] as string[]) : String(config[key] ?? ""));
                    this.host.syncComboboxValue?.(element, encoded, val);
                }
            }
            for (const {element, encoded, key} of group.kvLists) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "kv-list";}> =>
                            entry.kind === "kv-list" && entry.key === key,
                    );
                    const rawVal = config[key];
                    const entries = field ?
                        normalizeKeyValueList(Array.isArray(rawVal) ? rawVal : field.default, field) :
                        [];
                    this.syncKvListDisplay(element, encoded, entries);
                }
            }
            for (const {element, encoded, key} of group.entities) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "entity";}> =>
                            entry.kind === "entity" && entry.key === key,
                    );
                    const val = field ?
                        normalizeEntityValue(config[key], field).value :
                        (Array.isArray(config[key]) ? (config[key] as string[]) : String(config[key] ?? ""));
                    this.host.syncEntityValue?.(element, encoded, val);
                }
            }
            for (const {element, encoded, key} of group.icons) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "icon";}> =>
                            entry.kind === "icon" && entry.key === key,
                    );
                    const val = field ?
                        normalizeIconValue(config[key], field).value :
                        String(config[key] ?? "");
                    this.host.syncIconValue?.(element, encoded, val);
                }
            }
            for (const {element, encoded, key} of group.files) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "file";}> =>
                            entry.kind === "file" && entry.key === key,
                    );
                    if (field && isFilePersisted(field)) {
                        const val = normalizeFileValue(config[key], field).value;
                        this.host.syncFileValue?.(element, encoded, val);
                    }
                }
            }
            for (const {element, encoded, key} of group.durations) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "duration";}> =>
                            entry.kind === "duration" && entry.key === key,
                    );
                    if (field) {
                        this.host.syncDurationValue?.(element, encoded, normalizeDurationValue(config[key], field).value);
                    }
                }
            }
            for (const {element, encoded, key} of group.dateRanges) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "date-range";}> =>
                            entry.kind === "date-range" && entry.key === key,
                    );
                    if (field) {
                        this.host.syncDateRangeValue?.(element, encoded, normalizeDateRangeValue(config[key], field).value);
                    }
                }
            }
            for (const {element, encoded, key} of group.schedules) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "schedule";}> =>
                            entry.kind === "schedule" && entry.key === key,
                    );
                    if (field) {
                        this.host.syncScheduleValue?.(element, encoded, normalizeScheduleValue(config[key], field).value);
                    }
                }
            }
            for (const {element, encoded, key} of group.spacings) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "spacing";}> =>
                            entry.kind === "spacing" && entry.key === key,
                    );
                    if (field) {
                        this.host.syncSpacingValue?.(element, encoded, normalizeSpacingValue(config[key], field).value);
                    }
                }
            }
            for (const {element, encoded, key} of group.checkboxGroups) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "checkbox-group";}> =>
                            entry.kind === "checkbox-group" && entry.key === key,
                    );
                    if (field) {
                        this.host.syncCheckboxGroupValue?.(element, encoded, normalizeCheckboxGroupValue(config[key], field).value);
                    }
                }
            }
            for (const {encoded, key} of group.sortableLists) {
                if (!this.dirtyControls.has(encoded)) {
                    this.host.syncSortableListValue?.(encoded, config[key]);
                }
            }
            for (const {encoded, key} of group.objectLists) {
                if (!this.dirtyControls.has(encoded)) {
                    const item = this.lookupItem(itemId);
                    const field = item?.settings.find(
                        (entry): entry is Extract<SettingField, {kind: "object-list";}> =>
                            entry.kind === "object-list" && entry.key === key,
                    );
                    if (field) {
                        this.host.syncObjectListValue?.(encoded, normalizeObjectListValue(config[key], field).value);
                    }
                }
            }
            for (const {element, encoded, key} of group.inputs) {
                if (!this.dirtyControls.has(encoded)) {
                    const next = String(config[key] ?? "");
                    if (element.value !== next) {
                        element.value = next;
                    }
                    if (element.dataset.pspText || element.dataset.pspTextarea) {
                        this.validateTextControl(encoded, next);
                    } else if (element.dataset.pspNumber) {
                        const num = Number(next);
                        if (Number.isFinite(num)) {
                            this.validateNumberControl(encoded, num, next);
                        } else {
                            this.syncTextInputActions(encoded, next);
                        }
                    }
                    if (element.tagName === "TEXTAREA") {
                        this.host.syncCodeEditor?.(element as HTMLTextAreaElement);
                    }
                }
            }
        }
        const itemDirtyPrefix = `${itemId}::`;
        let hasDirtyCustom = false;
        for (const dirtyKey of this.dirtyControls.keys()) {
            if (dirtyKey.startsWith(itemDirtyPrefix)) {
                hasDirtyCustom = true;
                break;
            }
        }
        if (!hasDirtyCustom) {
            this.host.syncCustomFields?.(itemId, config);
        }
    }
}
