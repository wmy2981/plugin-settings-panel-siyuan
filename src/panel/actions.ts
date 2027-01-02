/**
 * 设置面板控件事件委托与动作行上下文。
 */
import type {
    Dialog,
    Plugin,
} from "siyuan";
import {PendingClickGuard} from "../core/click";
import {copyTextToClipboard} from "../core/clipboard";
import {
    colorToAlpha,
    isColorAlphaEnabled,
    normalizeColorForField,
    resolveColorAlphaStep,
    resolveColorFormat,
    withColorAlpha,
} from "../core/color";
import type {ErrorReporter} from "../core/error";
import {isMobileFrontend} from "../core/frontend";
import {openExternalLink} from "../core/link";
import {
    openColorPickerBridge,
    openDatePickerBridge,
} from "../core/pickers";
import {
    normalizeRangeValue,
    resolveRangeBounds,
    shiftRangeTrack,
    updateRangeProgress,
    updateRangeThumb,
} from "../core/range";
import {
    normalizeKeyValueList,
    normalizeSliderValue,
    resolveSliderBounds,
} from "../core/store";
import type {
    ConfirmDialogOptions,
    DialogOptions,
    InputDialogOptions,
    MobileSheetDialogOptions,
} from "../core/window-bridge";
import type {
    ItemConfig,
    KeyValueEntry,
    NormalizedSettingsItem,
    PanelActionContext,
    PanelLogger,
    SettingField,
    SettingsStoreAdapter,
} from "../types";
import type {PanelCarousel} from "./carousel";
import type {PanelClasses} from "./classes";
import type {PanelCollapse} from "./collapse-dom";
import type {PanelCombobox} from "./combobox";
import type {PanelEdits} from "./edits";
import type {PanelHotkey} from "./hotkey";
import type {PanelP1Pickers} from "./p1-pickers";
import {
    escapeHtml,
    INPUT_COPIED_SVG,
    INPUT_COPY_SVG,
    SECRET_EYE_OFF_SVG,
    SECRET_EYE_SVG,
} from "./html";
import {
    escapeAttrValue,
    parseBindKey,
} from "./rows";
import type {PanelSegmented} from "./segmented";
import type {PanelWheel} from "./wheel";

export interface PanelActionsHost {
    readonly root: HTMLElement | undefined;
    readonly plugin: Plugin;
    readonly classes: PanelClasses;
    readonly logger: PanelLogger;
    readonly reporter: ErrorReporter;
    readonly items: readonly NormalizedSettingsItem[];
    readonly store: SettingsStoreAdapter;
    findItem?(itemId: string): NormalizedSettingsItem | undefined;
    t(key: string, fallback?: string): string;
    showMessage(text: string, timeout?: number, type?: "info" | "error"): void;
    openDialog(options: DialogOptions): Dialog;
    openMobileSheetDialog(options: MobileSheetDialogOptions): Dialog;
    openInputDialog(options: InputDialogOptions): Dialog;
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
    setAllCollapsed(collapsed: boolean, excludeIds?: readonly string[]): Promise<number>;
    notifyChange(itemId: string, config: ItemConfig): void;
    retryAsyncOptions?(encodedKey: string): void;
    refreshStatus?(encodedKey: string): void;
    syncCodeEditor?(textarea: HTMLTextAreaElement): void;
}

const SLIDER_DRAG_LOCK_DISTANCE = 6;
const SLIDER_TOUCH_MOUSE_SUPPRESS_MS = 500;
const SLIDER_FALLBACK_TRACK_WIDTH = 200;
const SLIDER_EDGE_RUBBER_DAMPING = 0.12;
const SLIDER_EDGE_RUBBER_MAX_PX = 4;

const parseSliderAttr = (raw: string): number | undefined => {
    if (raw.trim() === "") {
        return undefined;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
};

const isSliderRtl = (element: HTMLElement): boolean => {
    try {
        const view = element.ownerDocument.defaultView;
        if (view && typeof view.getComputedStyle === "function") {
            return view.getComputedStyle(element).direction === "rtl";
        }
    } catch {
        // fallback to dir attribute
    }
    return element.closest("[dir]")?.getAttribute("dir") === "rtl";
};

export class PanelActions {
    private readonly unloadListeners = new Set<() => void>();
    private readonly clickGuard: PendingClickGuard;
    private cleanupSliderPointer?: () => void;
    private cleanupSliderDrag?: () => void;
    private cleanupRangeDrag?: () => void;
    private cleanupColorAlphaDrag?: () => void;
    private suppressSliderMouseUntil = 0;
    private sliderBlurTimer?: number;
    private sliderBlurView?: Window;
    private cleanupStepperHold?: () => void;
    private cleanupControls?: () => void;
    private suppressStepperClickBtn?: HTMLButtonElement;
    private readonly activePickers = new Set<{destroy(): void;}>();
    private readonly copyFeedbackTimers = new Set<{timer: number; view: Window;}>();

    constructor(
        private readonly host: PanelActionsHost,
        private readonly edits: PanelEdits,
        private readonly collapse: PanelCollapse,
        private readonly segmented: PanelSegmented,
        private readonly wheel: PanelWheel,
        private readonly carousel: PanelCarousel,
        private readonly hotkey: PanelHotkey,
        private readonly combobox: PanelCombobox,
        private readonly p1Pickers: PanelP1Pickers,
    ) {
        this.clickGuard = new PendingClickGuard(host.reporter);
    }

    dispose(): void {
        this.unbindControls();
        this.clearSliderPointer();
        this.clearSliderDrag();
        this.clearRangeDrag();
        this.clearColorAlphaDrag();
        this.suppressSliderMouseUntil = 0;
        this.clearStepperHold();
        for (const entry of this.copyFeedbackTimers) {
            entry.view.clearTimeout(entry.timer);
        }
        this.copyFeedbackTimers.clear();
        const pickers = [...this.activePickers];
        this.activePickers.clear();
        pickers.forEach((picker) => this.host.reporter.guardSilent("panel.picker.destroy", () => picker.destroy()));
        const listeners = [...this.unloadListeners];
        this.unloadListeners.clear();
        listeners.forEach((listener) => this.host.reporter.guardSilent("panel.unload", listener));
    }

    private clearSliderPointer(): void {
        this.cleanupSliderPointer?.();
        this.cleanupSliderPointer = undefined;
        if (this.sliderBlurTimer !== undefined) {
            this.sliderBlurView?.clearTimeout(this.sliderBlurTimer);
            this.sliderBlurTimer = undefined;
            this.sliderBlurView = undefined;
        }
    }

    private armSliderPointerBlur(slider: HTMLElement): void {
        this.clearSliderPointer();
        const doc = slider.ownerDocument;
        const blurIfFocused = (): void => {
            if (doc.activeElement === slider) {
                slider.blur();
            }
        };
        const finish = (): void => {
            this.cleanupSliderPointer?.();
            this.cleanupSliderPointer = undefined;
            queueMicrotask(blurIfFocused);
            const view = doc.defaultView;
            if (view && typeof view.setTimeout === "function") {
                this.sliderBlurView = view;
                this.sliderBlurTimer = view.setTimeout(() => {
                    this.sliderBlurTimer = undefined;
                    this.sliderBlurView = undefined;
                    blurIfFocused();
                }, 0);
            }
        };
        const onKeyDown = (): void => {
            this.clearSliderPointer();
        };
        doc.addEventListener("pointerup", finish, true);
        doc.addEventListener("pointercancel", finish, true);
        doc.addEventListener("mouseup", finish, true);
        doc.addEventListener("keydown", onKeyDown, true);
        this.cleanupSliderPointer = () => {
            doc.removeEventListener("pointerup", finish, true);
            doc.removeEventListener("pointercancel", finish, true);
            doc.removeEventListener("mouseup", finish, true);
            doc.removeEventListener("keydown", onKeyDown, true);
        };
    }

    private clearSliderDrag(): void {
        this.cleanupSliderDrag?.();
        this.cleanupSliderDrag = undefined;
    }

    private clearRangeDrag(): void {
        this.cleanupRangeDrag?.();
        this.cleanupRangeDrag = undefined;
    }

    private clearColorAlphaDrag(): void {
        this.cleanupColorAlphaDrag?.();
        this.cleanupColorAlphaDrag = undefined;
    }

    /**
     * 颜色透明度滑块与单数字滑块保持完全一致的水平滑动手势体验：
     * 禁止单击轨道跳值，纵向滑动交还页面滚动，横向拖动连续跟手并支持边缘阻尼回弹与松手平滑落位。
     */
    private startColorAlphaDrag(
        colorWrap: HTMLElement,
        alphaWrap: HTMLElement,
        alphaInput: HTMLInputElement,
        mode: "mouse" | "touch",
        startX: number,
        startY: number,
        touchId?: number,
    ): void {
        const encodedKey = alphaInput.dataset.pspColorAlpha;
        if (!encodedKey || alphaInput.disabled || colorWrap.getAttribute("aria-disabled") === "true") {
            return;
        }
        const [itemId, key] = parseBindKey(encodedKey);
        const field = this.findField(itemId, key, "color");
        if (!field) {
            return;
        }
        this.clearColorAlphaDrag();
        const doc = alphaInput.ownerDocument;
        const alphaStep = resolveColorAlphaStep(field);
        const bounds = {min: 0, max: 1, step: alphaStep};
        const rawInput = Number(alphaInput.value);
        const fallbackColor = field.fallbackColor ?? "#3575f0";
        const baseColor = colorWrap.dataset.pspColorValue || fallbackColor;
        const startAlpha = Number.isFinite(rawInput) ?
            Math.max(0, Math.min(1, rawInput)) :
            colorToAlpha(baseColor, 1);
        const control = alphaWrap.querySelector<HTMLElement>("[data-psp-color-alpha-control]") ?? alphaWrap;
        const track = alphaWrap.querySelector<HTMLElement>(`.${this.host.classes.colorAlphaTrack}`) ?? control;
        const rectWidth = track.getBoundingClientRect().width || control.getBoundingClientRect().width;
        const trackWidth = rectWidth > 0 ?
            rectWidth :
            (track.clientWidth || control.clientWidth || SLIDER_FALLBACK_TRACK_WIDTH);
        const rtl = isSliderRtl(alphaInput);
        const format = resolveColorFormat(field);

        let axis: "pending" | "x" | "y" = "pending";
        let lastAlpha = normalizeSliderValue(startAlpha, bounds);
        let currentColor = baseColor;
        let changed = false;

        const cleanup = (): void => {
            delete alphaWrap.dataset.pspColorAlphaDragging;
            alphaWrap.style.removeProperty("--psp-color-alpha-overshoot");
            if (mode === "touch") {
                doc.removeEventListener("touchmove", onTouchMove, true);
                doc.removeEventListener("touchend", onTouchEnd, true);
                doc.removeEventListener("touchcancel", onTouchCancel, true);
            } else {
                doc.removeEventListener("mousemove", onMouseMove, true);
                doc.removeEventListener("mouseup", onMouseUp, true);
            }
            if (this.cleanupColorAlphaDrag === cleanup) {
                this.cleanupColorAlphaDrag = undefined;
            }
        };

        const updateAt = (clientX: number, clientY: number, event: Event): void => {
            if (!alphaInput.isConnected || alphaInput.disabled || colorWrap.getAttribute("aria-disabled") === "true") {
                cleanup();
                return;
            }
            const dx = clientX - startX;
            const dy = clientY - startY;
            if (axis === "pending") {
                if (Math.abs(dy) >= SLIDER_DRAG_LOCK_DISTANCE && Math.abs(dy) > Math.abs(dx)) {
                    axis = "y";
                    cleanup();
                    return;
                }
                if (Math.abs(dx) >= SLIDER_DRAG_LOCK_DISTANCE && Math.abs(dx) >= Math.abs(dy)) {
                    axis = "x";
                    alphaWrap.dataset.pspColorAlphaDragging = "true";
                } else {
                    return;
                }
            }
            if (axis !== "x") {
                return;
            }
            if (event.cancelable) {
                event.preventDefault();
            }

            const signedDx = rtl ? -dx : dx;
            const rawProgress = startAlpha + signedDx / trackWidth;
            const clampedProgress = Math.max(0, Math.min(1, rawProgress));
            alphaWrap.style.setProperty("--psp-color-alpha", String(clampedProgress));
            if (rawProgress < 0 || rawProgress > 1) {
                const excessLogicalPx = (rawProgress < 0 ? rawProgress : rawProgress - 1) * trackWidth;
                const visualExcessPx = rtl ? -excessLogicalPx : excessLogicalPx;
                const overshootPx = Math.sign(visualExcessPx) *
                    Math.min(SLIDER_EDGE_RUBBER_MAX_PX, Math.abs(visualExcessPx) * SLIDER_EDGE_RUBBER_DAMPING);
                alphaWrap.style.setProperty("--psp-color-alpha-overshoot", `${overshootPx.toFixed(2)}px`);
            } else {
                alphaWrap.style.removeProperty("--psp-color-alpha-overshoot");
            }

            const nextAlpha = normalizeSliderValue(clampedProgress, bounds);
            if (nextAlpha !== lastAlpha) {
                lastAlpha = nextAlpha;
                changed = true;
                alphaInput.value = String(nextAlpha);
                currentColor = withColorAlpha(baseColor, nextAlpha, format, {
                    fallback: fallbackColor,
                    omitOpaqueAlpha: field.omitOpaqueAlpha,
                });
                this.edits.syncColorDisplay(colorWrap, encodedKey, currentColor, clampedProgress);
                this.host.reporter.guardSilent(`color.${itemId}.${key}.preview`, () => field.onPreview?.(currentColor));
            }
        };

        const finish = (cancelled: boolean): void => {
            const wasHorizontal = axis === "x";
            const shouldCommit = wasHorizontal && changed && colorWrap.isConnected && colorWrap.getAttribute("aria-disabled") !== "true";
            cleanup();
            if (wasHorizontal && colorWrap.isConnected) {
                // 释放后恢复平滑过渡，使透明度手柄从连续跟手位置丝滑落位到步进对齐值
                this.edits.syncColorDisplay(colorWrap, encodedKey, currentColor);
            }
            if (shouldCommit && !cancelled) {
                this.edits.commitControl(encodedKey, currentColor);
            }
            if (wasHorizontal && changed) {
                this.host.reporter.guardSilent(`color.${itemId}.${key}.previewEnd`, () => field.onPreviewEnd?.());
            }
        };

        const findTouch = (list: TouchList | undefined): Touch | undefined => {
            if (!list) {
                return undefined;
            }
            for (let i = 0; i < list.length; i++) {
                const item = list[i];
                if (item && item.identifier === touchId) {
                    return item;
                }
            }
            return undefined;
        };

        const onTouchMove = (event: TouchEvent): void => {
            if (event.touches.length !== 1) {
                finish(true);
                return;
            }
            const touch = findTouch(event.touches) ?? event.touches[0];
            if (!touch) {
                finish(true);
                return;
            }
            updateAt(touch.clientX, touch.clientY, event);
        };

        const onTouchEnd = (event: TouchEvent): void => {
            if (touchId !== undefined && findTouch(event.touches)) {
                return;
            }
            finish(false);
        };

        const onTouchCancel = (): void => {
            finish(true);
        };

        const onMouseMove = (event: MouseEvent): void => {
            if (event.buttons !== 0 && (event.buttons & 1) === 0) {
                finish(false);
                return;
            }
            updateAt(event.clientX, event.clientY, event);
        };

        const onMouseUp = (): void => {
            finish(false);
        };

        if (mode === "touch") {
            doc.addEventListener("touchmove", onTouchMove, {passive: false, capture: true});
            doc.addEventListener("touchend", onTouchEnd, true);
            doc.addEventListener("touchcancel", onTouchCancel, true);
        } else {
            doc.addEventListener("mousemove", onMouseMove, true);
            doc.addEventListener("mouseup", onMouseUp, true);
        }
        this.cleanupColorAlphaDrag = cleanup;
    }

    private readRangePair(wrap: HTMLElement): [number, number] {
        const s = Number(wrap.dataset.pspRangeStart);
        const e = Number(wrap.dataset.pspRangeEnd);
        const min = parseSliderAttr(wrap.dataset.pspRangeMin ?? "") ?? 0;
        const max = parseSliderAttr(wrap.dataset.pspRangeMax ?? "") ?? 100;
        return [Number.isFinite(s) ? s : min, Number.isFinite(e) ? e : max];
    }

    /**
     * 双端区间滑块与单数字滑块保持一致的水平滑动手势体验：
     * 禁止单击轨道跳值，纵向滑动交还页面滚动，横向超过阈值后相对起始位置连续跟手拖动，
     * 到达边界时提供轻微阻尼回弹，松手后平滑落位到步进对齐值。
     */
    private startRangeDrag(
        wrap: HTMLElement,
        encodedKey: string,
        mode: "mouse" | "touch",
        startX: number,
        startY: number,
        target: Element | null,
        touchId?: number,
    ): void {
        if (wrap.getAttribute("aria-disabled") === "true") {
            return;
        }
        const [itemId, key] = parseBindKey(encodedKey);
        const field = this.findField(itemId, key, "range");
        const bounds = field ?
            resolveRangeBounds(field) :
            resolveRangeBounds({
                min: parseSliderAttr(wrap.dataset.pspRangeMin ?? ""),
                max: parseSliderAttr(wrap.dataset.pspRangeMax ?? ""),
                step: parseSliderAttr(wrap.dataset.pspRangeStep ?? ""),
                minGap: parseSliderAttr(wrap.dataset.pspRangeMinGap ?? ""),
                maxGap: parseSliderAttr(wrap.dataset.pspRangeMaxGap ?? ""),
            });
        const moveCfg = {
            ...bounds,
            pushable: field?.pushable ?? wrap.dataset.pspRangePushable === "1",
            allowCross: field?.allowCross ?? wrap.dataset.pspRangeCross === "1",
        };
        const draggableTrack = field?.draggableTrack ?? wrap.dataset.pspRangeDraggableTrack === "1";
        const control = wrap.querySelector<HTMLElement>("[data-psp-range-control]") ?? wrap;
        const track = wrap.querySelector<HTMLElement>("[data-psp-range-track]") ?? control;
        const rect = track.getBoundingClientRect();
        const ctrlRect = control.getBoundingClientRect();
        const trackWidth = rect.width > 0 ?
            rect.width :
            (ctrlRect.width > 0 ? ctrlRect.width : (track.clientWidth || control.clientWidth || SLIDER_FALLBACK_TRACK_WIDTH));
        const rtl = isSliderRtl(wrap);
        const span = bounds.max - bounds.min;
        const initialPair = normalizeRangeValue(this.readRangePair(wrap), bounds).value;
        const startProgress0 = span > 0 ? Math.max(0, Math.min(1, (initialPair[0] - bounds.min) / span)) : 0;
        const endProgress0 = span > 0 ? Math.max(0, Math.min(1, (initialPair[1] - bounds.min) / span)) : 1;

        const thumbBtn = target?.closest?.("[data-psp-range-thumb]") as HTMLButtonElement | null | undefined;
        const fillEl = target?.closest?.("[data-psp-range-fill]") as HTMLElement | null | undefined;
        if (thumbBtn && wrap.contains(thumbBtn)) {
            this.armSliderPointerBlur(thumbBtn);
        }

        const pointerRatio = rect.width > 0 ?
            Math.max(0, Math.min(1, (rtl ? rect.right - startX : startX - rect.left) / rect.width)) :
            undefined;

        let initialTarget: "start" | "end" | "track";
        if (thumbBtn?.dataset.pspRangeThumb === "start" || thumbBtn?.dataset.pspRangeThumb === "end") {
            initialTarget = thumbBtn.dataset.pspRangeThumb;
        } else if (
            draggableTrack &&
            (
                (fillEl && wrap.contains(fillEl)) ||
                (pointerRatio !== undefined && pointerRatio > startProgress0 && pointerRatio < endProgress0)
            )
        ) {
            initialTarget = "track";
        } else {
            const clickRatio = pointerRatio ?? 0.5;
            const clickVal = bounds.min + clickRatio * span;
            const distStart = Math.abs(clickVal - initialPair[0]);
            const distEnd = Math.abs(clickVal - initialPair[1]);
            initialTarget = distStart <= distEnd ? "start" : "end";
        }

        this.clearRangeDrag();
        const doc = wrap.ownerDocument;
        const c = this.host.classes;
        const progressConstraints = {
            minGapProgress: span > 0 ? bounds.minGap / span : 0,
            maxGapProgress: span > 0 && bounds.maxGap !== undefined ? bounds.maxGap / span : undefined,
            pushable: moveCfg.pushable,
            allowCross: moveCfg.allowCross,
        };

        let axis: "pending" | "x" | "y" = "pending";
        let currentPair: [number, number] = [...initialPair];
        let visProgress: [number, number] = [startProgress0, endProgress0];
        let visualTarget: "start" | "end" | "track" = initialTarget;
        let logicalThumb: "start" | "end" = initialTarget === "end" ? "end" : "start";
        let anchorProgress = initialTarget === "end" ? endProgress0 : startProgress0;
        let changed = false;

        const markActiveThumb = (which: "start" | "end" | "track" | undefined): void => {
            wrap.querySelector<HTMLElement>('[data-psp-range-thumb="start"]')?.classList.toggle(
                c.rangeThumbActive,
                which === "start" || which === "track",
            );
            wrap.querySelector<HTMLElement>('[data-psp-range-thumb="end"]')?.classList.toggle(
                c.rangeThumbActive,
                which === "end" || which === "track",
            );
        };

        const applyVisual = (progress: readonly [number, number], excessProgress: number): void => {
            wrap.style.setProperty("--psp-range-start", String(Math.max(0, Math.min(1, progress[0]))));
            wrap.style.setProperty("--psp-range-end", String(Math.max(0, Math.min(1, progress[1]))));
            if (excessProgress !== 0) {
                const excessLogicalPx = excessProgress * trackWidth;
                const visualExcessPx = rtl ? -excessLogicalPx : excessLogicalPx;
                const overshootPx = Math.sign(visualExcessPx) *
                    Math.min(SLIDER_EDGE_RUBBER_MAX_PX, Math.abs(visualExcessPx) * SLIDER_EDGE_RUBBER_DAMPING);
                wrap.style.setProperty("--psp-range-overshoot", `${overshootPx.toFixed(2)}px`);
            } else {
                wrap.style.removeProperty("--psp-range-overshoot");
            }
        };

        const cleanup = (): void => {
            delete wrap.dataset.pspRangeDragging;
            wrap.style.removeProperty("--psp-range-overshoot");
            markActiveThumb(undefined);
            if (mode === "touch") {
                doc.removeEventListener("touchmove", onTouchMove, true);
                doc.removeEventListener("touchend", onTouchEnd, true);
                doc.removeEventListener("touchcancel", onTouchCancel, true);
            } else {
                doc.removeEventListener("mousemove", onMouseMove, true);
                doc.removeEventListener("mouseup", onMouseUp, true);
            }
            if (this.cleanupRangeDrag === cleanup) {
                this.cleanupRangeDrag = undefined;
            }
        };

        const updateAt = (clientX: number, clientY: number, event: Event): void => {
            if (!wrap.isConnected || wrap.getAttribute("aria-disabled") === "true") {
                cleanup();
                return;
            }
            const dx = clientX - startX;
            const dy = clientY - startY;
            if (axis === "pending") {
                if (Math.abs(dy) >= SLIDER_DRAG_LOCK_DISTANCE && Math.abs(dy) > Math.abs(dx)) {
                    axis = "y";
                    cleanup();
                    return;
                }
                if (Math.abs(dx) >= SLIDER_DRAG_LOCK_DISTANCE && Math.abs(dx) >= Math.abs(dy)) {
                    axis = "x";
                    // 两手柄重合且不允许交叉时，按首次横向滑动方向智能挑选可移动手柄
                    if (visualTarget !== "track" && initialPair[0] === initialPair[1] && !moveCfg.allowCross) {
                        const signedInitialDx = rtl ? -dx : dx;
                        if (signedInitialDx > 0 && initialPair[1] < bounds.max) {
                            visualTarget = "end";
                            logicalThumb = "end";
                            anchorProgress = endProgress0;
                        } else if (signedInitialDx < 0 && initialPair[0] > bounds.min) {
                            visualTarget = "start";
                            logicalThumb = "start";
                            anchorProgress = startProgress0;
                        }
                    }
                    wrap.dataset.pspRangeDragging = "true";
                    markActiveThumb(visualTarget);
                } else {
                    return;
                }
            }
            if (axis !== "x") {
                return;
            }
            if (event.cancelable) {
                event.preventDefault();
            }
            if (span <= 0) {
                return;
            }

            const signedDx = rtl ? -dx : dx;
            const deltaProgress = signedDx / trackWidth;

            if (visualTarget === "track") {
                const segWidth = endProgress0 - startProgress0;
                const rawStart = startProgress0 + deltaProgress;
                const rawEnd = endProgress0 + deltaProgress;
                const visStart = Math.max(0, Math.min(1 - segWidth, rawStart));
                const visEnd = visStart + segWidth;
                visProgress = [visStart, visEnd];
                const excessProgress = rawStart < 0 ? rawStart : (rawEnd > 1 ? rawEnd - 1 : 0);
                applyVisual(visProgress, excessProgress);

                const next = shiftRangeTrack(initialPair, deltaProgress * span, bounds);
                if (next[0] !== currentPair[0] || next[1] !== currentPair[1]) {
                    currentPair = next;
                    changed = true;
                    this.edits.syncRangeDisplay(wrap, encodedKey, currentPair, {start: visStart, end: visEnd});
                    this.edits.scheduleControl(encodedKey, currentPair);
                }
                return;
            }

            const rawProgress = anchorProgress + deltaProgress;
            const nextVis = updateRangeProgress(visProgress, visualTarget, rawProgress, progressConstraints);
            visProgress = nextVis.progress;
            if (nextVis.activeThumb !== visualTarget) {
                visualTarget = nextVis.activeThumb;
                markActiveThumb(visualTarget);
            }
            applyVisual(visProgress, nextVis.overshootProgress);

            const clampedTarget = bounds.min + Math.max(0, Math.min(1, rawProgress)) * span;
            const moved = updateRangeThumb(currentPair, logicalThumb, clampedTarget, moveCfg);
            logicalThumb = moved.activeThumb;
            if (moved.value[0] !== currentPair[0] || moved.value[1] !== currentPair[1]) {
                currentPair = moved.value;
                changed = true;
                this.edits.syncRangeDisplay(wrap, encodedKey, currentPair, {start: visProgress[0], end: visProgress[1]});
                this.edits.scheduleControl(encodedKey, currentPair);
            }
        };

        const finish = (cancelled: boolean): void => {
            const wasHorizontal = axis === "x";
            const shouldCommit = wasHorizontal && changed && wrap.isConnected && wrap.getAttribute("aria-disabled") !== "true";
            cleanup();
            if (wasHorizontal && wrap.isConnected) {
                // 释放后恢复平滑过渡，使双端手柄与高亮条从连续跟手位置丝滑落位到步进对齐值
                this.edits.syncRangeDisplay(wrap, encodedKey, currentPair);
            }
            if (shouldCommit && !cancelled) {
                this.edits.commitControl(encodedKey, currentPair);
            } else if (shouldCommit && cancelled) {
                void this.edits.flushPending();
            }
        };

        const findTouch = (list: TouchList | undefined): Touch | undefined => {
            if (!list) {
                return undefined;
            }
            for (let i = 0; i < list.length; i++) {
                const item = list[i];
                if (item && item.identifier === touchId) {
                    return item;
                }
            }
            return undefined;
        };

        const onTouchMove = (event: TouchEvent): void => {
            if (event.touches.length !== 1) {
                finish(true);
                return;
            }
            const touch = findTouch(event.touches) ?? event.touches[0];
            if (!touch) {
                finish(true);
                return;
            }
            updateAt(touch.clientX, touch.clientY, event);
        };

        const onTouchEnd = (event: TouchEvent): void => {
            if (touchId !== undefined && findTouch(event.touches)) {
                return;
            }
            finish(false);
        };

        const onTouchCancel = (): void => {
            finish(true);
        };

        const onMouseMove = (event: MouseEvent): void => {
            if (event.buttons !== 0 && (event.buttons & 1) === 0) {
                finish(false);
                return;
            }
            updateAt(event.clientX, event.clientY, event);
        };

        const onMouseUp = (): void => {
            finish(false);
        };

        if (mode === "touch") {
            doc.addEventListener("touchmove", onTouchMove, {passive: false, capture: true});
            doc.addEventListener("touchend", onTouchEnd, true);
            doc.addEventListener("touchcancel", onTouchCancel, true);
        } else {
            doc.addEventListener("mousemove", onMouseMove, true);
            doc.addEventListener("mouseup", onMouseUp, true);
        }
        this.cleanupRangeDrag = cleanup;
    }

    private triggerCopyFeedback(copyBtn: HTMLButtonElement, text: string): void {
        if (!text) {
            return;
        }
        void copyTextToClipboard(text, copyBtn.ownerDocument).then((ok) => {
            if (ok) {
                this.host.showMessage(this.host.t("panel.common.copied"), 2000);
                if (copyBtn.isConnected) {
                    copyBtn.dataset.pspCopied = "1";
                    copyBtn.innerHTML = INPUT_COPIED_SVG;
                    const view = copyBtn.ownerDocument.defaultView;
                    if (view) {
                        const entry = {
                            view,
                            timer: view.setTimeout(() => {
                                this.copyFeedbackTimers.delete(entry);
                                if (copyBtn.isConnected) {
                                    delete copyBtn.dataset.pspCopied;
                                    copyBtn.innerHTML = INPUT_COPY_SVG;
                                }
                            }, 1500),
                        };
                        this.copyFeedbackTimers.add(entry);
                    }
                }
            } else {
                this.host.showMessage(this.host.t("panel.common.copyFailed"), 3000, "error");
            }
        });
    }

    /**
     * 数值滑块仅响应水平滑动手势：禁止单击轨道跳值，纵向滑动交还页面滚动，
     * 横向达到阈值后在控件任意位置均可相对起始值平滑拖动调整。
     */
    private startSliderDrag(
        wrap: HTMLElement,
        slider: HTMLInputElement,
        mode: "mouse" | "touch",
        startX: number,
        startY: number,
        touchId?: number,
    ): void {
        const encodedKey = slider.dataset.pspSlider;
        if (!encodedKey || slider.disabled || wrap.getAttribute("aria-disabled") === "true") {
            return;
        }
        this.clearSliderDrag();
        const doc = slider.ownerDocument;
        const bounds = resolveSliderBounds({
            min: parseSliderAttr(slider.min),
            max: parseSliderAttr(slider.max),
            step: parseSliderAttr(slider.step),
        });
        const rawStart = Number(slider.value);
        const startValue = normalizeSliderValue(Number.isFinite(rawStart) ? rawStart : bounds.min, bounds);
        const control = slider.closest<HTMLElement>(`.${this.host.classes.sliderControl}`) ?? slider;
        const rectWidth = slider.getBoundingClientRect().width || control.getBoundingClientRect().width;
        const trackWidth = rectWidth > 0 ?
            rectWidth :
            (slider.clientWidth || control.clientWidth || SLIDER_FALLBACK_TRACK_WIDTH);
        const rtl = isSliderRtl(slider);
        const isSmooth = wrap.dataset.pspSliderAppearance !== "native";
        const span = bounds.max - bounds.min;
        const startProgress = span > 0 ? Math.max(0, Math.min(1, (startValue - bounds.min) / span)) : 0;

        let axis: "pending" | "x" | "y" = "pending";
        let lastValue = startValue;
        let changed = false;

        const cleanup = (): void => {
            delete wrap.dataset.pspSliderDragging;
            wrap.style.removeProperty("--psp-slider-overshoot");
            if (mode === "touch") {
                doc.removeEventListener("touchmove", onTouchMove, true);
                doc.removeEventListener("touchend", onTouchEnd, true);
                doc.removeEventListener("touchcancel", onTouchCancel, true);
            } else {
                doc.removeEventListener("mousemove", onMouseMove, true);
                doc.removeEventListener("mouseup", onMouseUp, true);
            }
            if (this.cleanupSliderDrag === cleanup) {
                this.cleanupSliderDrag = undefined;
            }
        };

        const updateAt = (clientX: number, clientY: number, event: Event): void => {
            if (!slider.isConnected || slider.disabled || wrap.getAttribute("aria-disabled") === "true") {
                cleanup();
                return;
            }
            const dx = clientX - startX;
            const dy = clientY - startY;
            if (axis === "pending") {
                if (Math.abs(dy) >= SLIDER_DRAG_LOCK_DISTANCE && Math.abs(dy) > Math.abs(dx)) {
                    axis = "y";
                    cleanup();
                    return;
                }
                if (Math.abs(dx) >= SLIDER_DRAG_LOCK_DISTANCE && Math.abs(dx) >= Math.abs(dy)) {
                    axis = "x";
                    wrap.dataset.pspSliderDragging = "true";
                } else {
                    return;
                }
            }
            if (axis !== "x") {
                return;
            }
            if (event.cancelable) {
                event.preventDefault();
            }
            if (span <= 0) {
                return;
            }
            const signedDx = rtl ? -dx : dx;
            const rawProgress = startProgress + signedDx / trackWidth;
            const clampedProgress = Math.max(0, Math.min(1, rawProgress));
            if (isSmooth) {
                wrap.style.setProperty("--psp-slider-progress", String(clampedProgress));
                if (rawProgress < 0 || rawProgress > 1) {
                    const excessLogicalPx = (rawProgress < 0 ? rawProgress : rawProgress - 1) * trackWidth;
                    const visualExcessPx = rtl ? -excessLogicalPx : excessLogicalPx;
                    const overshootPx = Math.sign(visualExcessPx) *
                        Math.min(SLIDER_EDGE_RUBBER_MAX_PX, Math.abs(visualExcessPx) * SLIDER_EDGE_RUBBER_DAMPING);
                    wrap.style.setProperty("--psp-slider-overshoot", `${overshootPx.toFixed(2)}px`);
                } else {
                    wrap.style.removeProperty("--psp-slider-overshoot");
                }
            }

            const nextValue = normalizeSliderValue(bounds.min + clampedProgress * span, bounds);
            if (nextValue !== lastValue) {
                lastValue = nextValue;
                changed = true;
                slider.value = String(nextValue);
                this.edits.syncSliderDisplay(slider, encodedKey, nextValue, isSmooth ? clampedProgress : undefined);
                this.edits.typeInput(encodedKey, String(nextValue));
            }
        };

        const finish = (cancelled: boolean): void => {
            const wasHorizontal = axis === "x";
            const shouldCommit = wasHorizontal && changed && slider.isConnected && !slider.disabled;
            cleanup();
            if (wasHorizontal && slider.isConnected) {
                // 释放后恢复平滑过渡，使滑块从连续跟手位置丝滑落位到步进对齐值
                this.edits.syncSliderDisplay(slider, encodedKey, slider.value);
            }
            if (shouldCommit && !cancelled) {
                this.edits.commitInput(encodedKey, slider.value);
            } else if (shouldCommit && cancelled) {
                void this.edits.flushPending();
            }
        };

        const findTouch = (list: TouchList | undefined): Touch | undefined => {
            if (!list) {
                return undefined;
            }
            for (let i = 0; i < list.length; i++) {
                const item = list[i];
                if (item && item.identifier === touchId) {
                    return item;
                }
            }
            return undefined;
        };

        const onTouchMove = (event: TouchEvent): void => {
            if (event.touches.length !== 1) {
                finish(true);
                return;
            }
            const touch = findTouch(event.touches) ?? event.touches[0];
            if (!touch) {
                finish(true);
                return;
            }
            updateAt(touch.clientX, touch.clientY, event);
        };

        const onTouchEnd = (event: TouchEvent): void => {
            if (touchId !== undefined && findTouch(event.touches)) {
                return;
            }
            finish(false);
        };

        const onTouchCancel = (): void => {
            finish(true);
        };

        const onMouseMove = (event: MouseEvent): void => {
            if (event.buttons !== 0 && (event.buttons & 1) === 0) {
                finish(false);
                return;
            }
            updateAt(event.clientX, event.clientY, event);
        };

        const onMouseUp = (): void => {
            finish(false);
        };

        if (mode === "touch") {
            doc.addEventListener("touchmove", onTouchMove, {passive: false, capture: true});
            doc.addEventListener("touchend", onTouchEnd, true);
            doc.addEventListener("touchcancel", onTouchCancel, true);
        } else {
            doc.addEventListener("mousemove", onMouseMove, true);
            doc.addEventListener("mouseup", onMouseUp, true);
        }
        this.cleanupSliderDrag = cleanup;
    }

    private clearStepperHold(): void {
        this.cleanupStepperHold?.();
        this.cleanupStepperHold = undefined;
    }

    private armStepperHold(button: HTMLButtonElement, wrap: HTMLElement, encoded: string, delta: number): void {
        this.clearStepperHold();
        const doc = button.ownerDocument;
        const view = doc.defaultView;
        if (!view) {
            return;
        }
        let repeated = false;
        let repeatInterval: number | undefined;
        const delayTimer = view.setTimeout(() => {
            if (!button.isConnected || button.disabled) {
                stop();
                return;
            }
            repeated = true;
            this.suppressStepperClickBtn = button;
            if (!this.edits.stepStepper(wrap, encoded, delta, "debounced")) {
                stop();
                return;
            }
            repeatInterval = view.setInterval(() => {
                if (!button.isConnected || button.disabled || !this.edits.stepStepper(wrap, encoded, delta, "debounced")) {
                    stop();
                }
            }, 90);
        }, 380);

        const stop = (): void => {
            this.clearStepperHold();
            if (repeated) {
                void this.edits.flushPending();
            }
        };
        doc.addEventListener("pointerup", stop, true);
        doc.addEventListener("pointercancel", stop, true);
        doc.addEventListener("mouseup", stop, true);
        button.addEventListener("pointerleave", stop);
        button.addEventListener("blur", stop);
        this.cleanupStepperHold = () => {
            view.clearTimeout(delayTimer);
            if (repeatInterval !== undefined) {
                view.clearInterval(repeatInterval);
            }
            doc.removeEventListener("pointerup", stop, true);
            doc.removeEventListener("pointercancel", stop, true);
            doc.removeEventListener("mouseup", stop, true);
            button.removeEventListener("pointerleave", stop);
            button.removeEventListener("blur", stop);
        };
    }

    /** 清除/恢复按钮触发隐藏后保护移动端滚动容器 scrollTop，避免焦点丢失或锚点变化引起的向上跳动。 */
    private findScrollGuardContainer(wrap: HTMLElement): HTMLElement | null {
        const dialogContent = wrap.closest<HTMLElement>(".b3-dialog__content");
        if (dialogContent && dialogContent.scrollTop > 0) {
            return dialogContent;
        }
        let cursor = wrap.parentElement;
        while (cursor) {
            if (cursor.scrollTop > 0) {
                return cursor;
            }
            cursor = cursor.parentElement;
        }
        return dialogContent ?? wrap.closest<HTMLElement>(".b3-dialog__body");
    }

    private runWithScrollGuard(wrap: HTMLElement, action: () => void): void {
        const scrollContainer = this.findScrollGuardContainer(wrap);
        if (!scrollContainer) {
            action();
            return;
        }
        const savedScrollTop = scrollContainer.scrollTop;
        action();
        if (scrollContainer.scrollTop !== savedScrollTop) {
            scrollContainer.scrollTop = savedScrollTop;
        }
        const view = scrollContainer.ownerDocument.defaultView;
        if (!view || typeof view.requestAnimationFrame !== "function") {
            return;
        }
        let cancelled = false;
        const cancel = (): void => {
            cancelled = true;
            scrollContainer.removeEventListener("touchstart", cancel);
            scrollContainer.removeEventListener("wheel", cancel);
        };
        scrollContainer.addEventListener("touchstart", cancel, {passive: true, once: true});
        scrollContainer.addEventListener("wheel", cancel, {passive: true, once: true});
        view.requestAnimationFrame(() => {
            scrollContainer.removeEventListener("touchstart", cancel);
            scrollContainer.removeEventListener("wheel", cancel);
            if (!cancelled && scrollContainer.isConnected && scrollContainer.scrollTop !== savedScrollTop) {
                scrollContainer.scrollTop = savedScrollTop;
            }
        });
    }

    private unbindControls(): void {
        this.cleanupControls?.();
        this.cleanupControls = undefined;
    }

    bindControls(scope: HTMLElement): void {
        this.unbindControls();
        const c = this.host.classes;
        const onPointerDown = (event: Event): void => {
            const target = event.target as Element | null;
            const sliderWrap = target?.closest?.("[data-psp-slider-wrap]") as HTMLElement | null | undefined;
            const slider = sliderWrap?.querySelector<HTMLInputElement>("[data-psp-slider]");
            if (
                sliderWrap &&
                slider &&
                scope.contains(sliderWrap) &&
                !slider.disabled &&
                sliderWrap.getAttribute("aria-disabled") !== "true"
            ) {
                this.armSliderPointerBlur(slider);
                if (event.type === "mousedown") {
                    const mouseEvent = event as MouseEvent;
                    if (mouseEvent.button === 0 && Date.now() >= this.suppressSliderMouseUntil) {
                        mouseEvent.preventDefault();
                        this.startSliderDrag(sliderWrap, slider, "mouse", mouseEvent.clientX, mouseEvent.clientY);
                    }
                }
                return;
            }
            const colorAlphaWrap = target?.closest?.("[data-psp-color-alpha-wrap]") as HTMLElement | null | undefined;
            const colorAlphaInput = colorAlphaWrap?.querySelector<HTMLInputElement>("[data-psp-color-alpha]");
            if (
                colorAlphaWrap &&
                colorAlphaInput &&
                scope.contains(colorAlphaWrap) &&
                !colorAlphaInput.disabled
            ) {
                const colorWrap = colorAlphaWrap.closest<HTMLElement>("[data-psp-color-wrap]");
                if (colorWrap && colorWrap.getAttribute("aria-disabled") !== "true") {
                    this.armSliderPointerBlur(colorAlphaInput);
                    if (event.type === "mousedown") {
                        const mouseEvent = event as MouseEvent;
                        if (mouseEvent.button === 0 && Date.now() >= this.suppressSliderMouseUntil) {
                            mouseEvent.preventDefault();
                            this.startColorAlphaDrag(
                                colorWrap,
                                colorAlphaWrap,
                                colorAlphaInput,
                                "mouse",
                                mouseEvent.clientX,
                                mouseEvent.clientY,
                            );
                        }
                    }
                }
                return;
            }
            const rangeControl = target?.closest?.("[data-psp-range-control]") as HTMLElement | null | undefined;
            if (rangeControl && scope.contains(rangeControl)) {
                const rangeWrap = rangeControl.closest<HTMLElement>("[data-psp-range-wrap]");
                const rangeKey = rangeWrap?.dataset.pspRangeWrap;
                if (
                    rangeWrap &&
                    rangeKey &&
                    rangeWrap.getAttribute("aria-disabled") !== "true" &&
                    event.type === "mousedown"
                ) {
                    const mouseEvent = event as MouseEvent;
                    if (mouseEvent.button === 0 && Date.now() >= this.suppressSliderMouseUntil) {
                        mouseEvent.preventDefault();
                        this.startRangeDrag(rangeWrap, rangeKey, "mouse", mouseEvent.clientX, mouseEvent.clientY, target);
                    }
                }
                return;
            }
            const clearBtn = target?.closest?.(
                "[data-psp-date-clear], [data-psp-color-clear], [data-psp-input-clear], [data-psp-tags-clear], [data-psp-hotkey-clear], [data-psp-hotkey-reset], [data-psp-combobox-clear], [data-psp-entity-clear], [data-psp-icon-clear], [data-psp-textarea-clear]",
            ) as HTMLButtonElement | null | undefined;
            if (clearBtn && scope.contains(clearBtn) && !clearBtn.disabled) {
                if (event.type === "mousedown") {
                    event.preventDefault();
                }
                return;
            }
            const stepBtn = target?.closest?.("[data-psp-stepper-step]") as HTMLButtonElement | null | undefined;
            if (stepBtn && scope.contains(stepBtn) && !stepBtn.disabled) {
                const wrap = stepBtn.closest<HTMLElement>("[data-psp-stepper-wrap]");
                const encoded = wrap?.dataset.pspStepperWrap;
                const delta = Number(stepBtn.dataset.pspStepperStep);
                if (wrap && encoded && Number.isFinite(delta) && delta !== 0) {
                    const [itemId, key] = parseBindKey(encoded);
                    const stepField = this.findField(itemId, key, "stepper");
                    if (stepField?.repeatOnHold !== false) {
                        this.armStepperHold(stepBtn, wrap, encoded, delta);
                    }
                }
            }
        };
        const onTouchStart = (event: TouchEvent): void => {
            if (event.touches.length !== 1) {
                return;
            }
            const target = event.target as Element | null;
            const colorAlphaWrap = target?.closest?.("[data-psp-color-alpha-wrap]") as HTMLElement | null | undefined;
            const colorAlphaInput = colorAlphaWrap?.querySelector<HTMLInputElement>("[data-psp-color-alpha]");
            if (colorAlphaWrap && colorAlphaInput && scope.contains(colorAlphaWrap) && !colorAlphaInput.disabled) {
                const colorWrap = colorAlphaWrap.closest<HTMLElement>("[data-psp-color-wrap]");
                if (colorWrap && colorWrap.getAttribute("aria-disabled") !== "true") {
                    this.suppressSliderMouseUntil = Date.now() + SLIDER_TOUCH_MOUSE_SUPPRESS_MS;
                    this.armSliderPointerBlur(colorAlphaInput);
                    const touch = event.touches[0];
                    this.startColorAlphaDrag(
                        colorWrap,
                        colorAlphaWrap,
                        colorAlphaInput,
                        "touch",
                        touch.clientX,
                        touch.clientY,
                        touch.identifier,
                    );
                }
                return;
            }
            const rangeControl = target?.closest?.("[data-psp-range-control]") as HTMLElement | null | undefined;
            if (rangeControl && scope.contains(rangeControl)) {
                const rangeWrap = rangeControl.closest<HTMLElement>("[data-psp-range-wrap]");
                const rangeKey = rangeWrap?.dataset.pspRangeWrap;
                if (rangeWrap && rangeKey && rangeWrap.getAttribute("aria-disabled") !== "true") {
                    this.suppressSliderMouseUntil = Date.now() + SLIDER_TOUCH_MOUSE_SUPPRESS_MS;
                    const touch = event.touches[0];
                    this.startRangeDrag(rangeWrap, rangeKey, "touch", touch.clientX, touch.clientY, target, touch.identifier);
                }
                return;
            }
            const sliderWrap = target?.closest?.("[data-psp-slider-wrap]") as HTMLElement | null | undefined;
            const slider = sliderWrap?.querySelector<HTMLInputElement>("[data-psp-slider]");
            if (
                !sliderWrap ||
                !slider ||
                !scope.contains(sliderWrap) ||
                slider.disabled ||
                sliderWrap.getAttribute("aria-disabled") === "true"
            ) {
                return;
            }
            this.suppressSliderMouseUntil = Date.now() + SLIDER_TOUCH_MOUSE_SUPPRESS_MS;
            this.armSliderPointerBlur(slider);
            const touch = event.touches[0];
            this.startSliderDrag(sliderWrap, slider, "touch", touch.clientX, touch.clientY, touch.identifier);
        };
        const onInput = (event: Event): void => {
            const input = event.target as HTMLInputElement | HTMLTextAreaElement | null;
            if (input?.dataset.pspComboboxSearch) {
                if ((event as InputEvent).isComposing) {
                    return;
                }
                const container = input.closest<HTMLElement>("[data-psp-combobox]");
                if (container) {
                    this.combobox.handleSearchInput(container);
                }
                return;
            }
            if (input?.dataset.pspTagsInput) {
                const container = input.closest<HTMLElement>("[data-psp-tags]");
                if (container) {
                    this.edits.clearContainerFieldError(container);
                }
                const clearBtn = container?.querySelector<HTMLButtonElement>("[data-psp-tags-clear]");
                if (clearBtn) {
                    clearBtn.classList.toggle("fn__none", input.value === "");
                }
                return;
            }
            const colorAlphaKey = input?.dataset.pspColorAlpha;
            if (input && colorAlphaKey) {
                const wrap = input.closest<HTMLElement>("[data-psp-color-wrap]");
                const alpha = Number(input.value);
                if (wrap && Number.isFinite(alpha) && wrap.getAttribute("aria-disabled") !== "true") {
                    const [itemId, key] = parseBindKey(colorAlphaKey);
                    const field = this.findField(itemId, key, "color");
                    if (field) {
                        const base = wrap.dataset.pspColorValue || field.fallbackColor || "#3575f0";
                        const nextColor = withColorAlpha(base, alpha, resolveColorFormat(field), {
                            fallback: field.fallbackColor ?? "#3575f0",
                            omitOpaqueAlpha: field.omitOpaqueAlpha,
                        });
                        this.edits.syncColorDisplay(wrap, colorAlphaKey, nextColor);
                        this.host.reporter.guardSilent(`color.${itemId}.${key}.preview`, () => field.onPreview?.(nextColor));
                    }
                }
                return;
            }
            const sliderKey = input?.dataset.pspSlider;
            if (input && sliderKey) {
                this.edits.syncSliderDisplay(input as HTMLInputElement, sliderKey, input.value);
                this.edits.typeInput(sliderKey, input.value);
                return;
            }
            const stepperKey = input?.dataset.pspStepper;
            if (input && stepperKey) {
                this.edits.typeInput(stepperKey, input.value);
                return;
            }
            const encoded = input?.dataset.pspNumber ?? input?.dataset.pspText ?? input?.dataset.pspTextarea;
            if (input && encoded) {
                this.edits.typeInput(encoded, input.value);
            }
        };
        const onChange = (event: Event): void => {
            const control = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
            if (!control) {
                return;
            }
            const fileInputKey = control.dataset.pspFileInput;
            if (fileInputKey && control.tagName === "INPUT") {
                const input = control as HTMLInputElement;
                const container = input.closest<HTMLElement>("[data-psp-file]");
                const files = input.files ? Array.from(input.files) : [];
                input.value = "";
                if (container && files.length > 0) {
                    void this.p1Pickers.handleFilesSelected(container, fileInputKey, files);
                }
                return;
            }
            if (control.dataset.pspKvToggle !== undefined) {
                const container = control.closest<HTMLElement>("[data-psp-kv-list]");
                const encoded = container?.dataset.pspKvList;
                const index = Number(control.dataset.pspKvToggle);
                if (container && encoded && Number.isInteger(index) && index >= 0) {
                    const checked = (control as HTMLInputElement).checked;
                    this.edits.mutateKvList(container, encoded, (entries) => {
                        if (!entries[index]) {
                            return null;
                        }
                        entries[index].enabled = checked;
                        return entries;
                    });
                }
                return;
            }
            const switchKey = control.dataset.pspSwitch;
            if (switchKey) {
                this.edits.commitControl(switchKey, (control as HTMLInputElement).checked);
                return;
            }
            const selectKey = control.dataset.pspSelect;
            if (selectKey) {
                this.edits.commitControl(selectKey, control.value);
                return;
            }
            const colorAlphaKey = control.dataset.pspColorAlpha;
            if (colorAlphaKey && control.tagName === "INPUT") {
                const wrap = control.closest<HTMLElement>("[data-psp-color-wrap]");
                const alpha = Number(control.value);
                if (wrap && Number.isFinite(alpha) && wrap.getAttribute("aria-disabled") !== "true") {
                    const [itemId, key] = parseBindKey(colorAlphaKey);
                    const field = this.findField(itemId, key, "color");
                    if (field) {
                        const base = wrap.dataset.pspColorValue || field.fallbackColor || "#3575f0";
                        const nextColor = withColorAlpha(base, alpha, resolveColorFormat(field), {
                            fallback: field.fallbackColor ?? "#3575f0",
                            omitOpaqueAlpha: field.omitOpaqueAlpha,
                        });
                        this.edits.syncColorDisplay(wrap, colorAlphaKey, nextColor);
                        this.edits.commitControl(colorAlphaKey, nextColor);
                        this.host.reporter.guardSilent(`color.${itemId}.${key}.previewEnd`, () => field.onPreviewEnd?.());
                    }
                }
                return;
            }
            const rangeInputSide = control.dataset.pspRangeInput;
            if ((rangeInputSide === "start" || rangeInputSide === "end") && control.tagName === "INPUT") {
                const wrap = control.closest<HTMLElement>("[data-psp-range-wrap]");
                const encoded = wrap?.dataset.pspRangeWrap;
                if (wrap && encoded && wrap.getAttribute("aria-disabled") !== "true") {
                    const [itemId, key] = parseBindKey(encoded);
                    const field = this.findField(itemId, key, "range");
                    const parsed = Number(control.value);
                    const current = this.readRangePair(wrap);
                    if (Number.isFinite(parsed) && field) {
                        const moved = updateRangeThumb(current, rangeInputSide, parsed, field);
                        this.edits.syncRangeDisplay(wrap, encoded, moved.value);
                        (control as HTMLInputElement).value = String(moved.value[rangeInputSide === "start" ? 0 : 1]);
                        this.edits.commitControl(encoded, moved.value);
                    } else {
                        this.edits.syncRangeDisplay(wrap, encoded, current);
                        (control as HTMLInputElement).value = String(current[rangeInputSide === "start" ? 0 : 1]);
                    }
                }
                return;
            }
            const sliderKey = control.dataset.pspSlider;
            if (sliderKey) {
                this.edits.syncSliderDisplay(control as HTMLInputElement, sliderKey, control.value);
                this.edits.commitInput(sliderKey, control.value);
                return;
            }
            const stepperKey = control.dataset.pspStepper;
            if (stepperKey) {
                const wrap = control.closest<HTMLElement>("[data-psp-stepper-wrap]");
                if (wrap && control.value.trim() !== "") {
                    this.edits.syncStepperDisplay(wrap, stepperKey, control.value);
                }
                this.edits.commitInput(stepperKey, control.value);
                return;
            }
            const inputKey = control.dataset.pspNumber ?? control.dataset.pspText ?? control.dataset.pspTextarea;
            if (inputKey) {
                this.edits.commitInput(inputKey, control.value);
            }
        };
        const onPaste = (event: ClipboardEvent): void => {
            const target = event.target as HTMLInputElement | null;
            const tagsKey = target?.dataset.pspTagsInput;
            if (!target || !tagsKey) {
                return;
            }
            const container = target.closest<HTMLElement>("[data-psp-tags]");
            const [itemId, key] = parseBindKey(tagsKey);
            const tagsField = this.findField(itemId, key, "tags");
            if (tagsField?.pasteSplit === false) {
                return;
            }
            const pasted = event.clipboardData?.getData("text") ?? "";
            if (container && pasted && this.edits.hasTagSeparator(pasted, tagsKey)) {
                event.preventDefault();
                const merged = target.value ? `${target.value}\n${pasted}` : pasted;
                if (this.edits.addTagsFromRaw(container, tagsKey, merged)) {
                    target.value = "";
                    container.querySelector<HTMLButtonElement>("[data-psp-tags-clear]")?.classList.add("fn__none");
                }
            }
        };
        const onFocusOut = (event: FocusEvent): void => {
            const target = event.target as HTMLInputElement | HTMLTextAreaElement | null;
            if (!target) {
                return;
            }
            const inputKey = target.dataset.pspNumber ?? target.dataset.pspText ?? target.dataset.pspTextarea;
            if (inputKey) {
                this.edits.commitInput(inputKey, target.value);
                return;
            }
            const tagsKey = target.dataset.pspTagsInput;
            if (!tagsKey || !target.value.trim()) {
                return;
            }
            const [itemId, key] = parseBindKey(tagsKey);
            const tagsField = this.findField(itemId, key, "tags");
            if (tagsField?.addOnBlur !== true) {
                return;
            }
            const container = target.closest<HTMLElement>("[data-psp-tags]");
            if (container && this.edits.addTagsFromRaw(container, tagsKey, target.value)) {
                target.value = "";
                container.querySelector<HTMLButtonElement>("[data-psp-tags-clear]")?.classList.add("fn__none");
            }
        };
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.isComposing) {
                return;
            }
            const target = event.target as Element | null;
            const tagsInput = target?.closest?.("[data-psp-tags-input]") as HTMLInputElement | null | undefined;
            if (tagsInput && scope.contains(tagsInput)) {
                const container = tagsInput.closest<HTMLElement>("[data-psp-tags]");
                const encoded = tagsInput.dataset.pspTagsInput;
                if (container && encoded) {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        event.stopPropagation();
                        if (this.edits.addTagsFromRaw(container, encoded, tagsInput.value)) {
                            tagsInput.value = "";
                            container.querySelector<HTMLButtonElement>("[data-psp-tags-clear]")?.classList.add("fn__none");
                        }
                        return;
                    }
                    if (event.key === "Backspace" && tagsInput.value === "") {
                        const [itemId, key] = parseBindKey(encoded);
                        const tagsField = this.findField(itemId, key, "tags");
                        if (tagsField?.backspaceToRemove !== false) {
                            event.preventDefault();
                            this.edits.removeLastTag(container, encoded);
                        }
                        return;
                    }
                }
                return;
            }
            const comboboxTrigger = target?.closest?.("[data-psp-combobox-trigger]") as
                | HTMLButtonElement
                | null
                | undefined;
            if (comboboxTrigger && scope.contains(comboboxTrigger)) {
                const container = comboboxTrigger.closest<HTMLElement>("[data-psp-combobox]");
                const encoded = comboboxTrigger.dataset.pspComboboxTrigger;
                if (container && encoded && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                    event.preventDefault();
                    event.stopPropagation();
                    this.combobox.openMenu(container, encoded);
                    return;
                }
            }
            const radioOption = target?.closest?.("[data-psp-radio-option]") as HTMLButtonElement | null | undefined;
            if (radioOption && scope.contains(radioOption)) {
                const container = radioOption.closest<HTMLElement>("[data-psp-radio]");
                if (!container || container.getAttribute("aria-disabled") === "true" || radioOption.disabled) {
                    return;
                }
                const enabledOptions = [
                    ...container.querySelectorAll<HTMLButtonElement>("[data-psp-radio-option]"),
                ].filter((opt) => !opt.disabled);
                const currentIndex = enabledOptions.indexOf(radioOption);
                if (currentIndex < 0 || enabledOptions.length === 0) {
                    return;
                }
                const rtl = this.collapse.isRtlDirection(container);
                const prevKey = rtl ? "ArrowRight" : "ArrowLeft";
                const nextKey = rtl ? "ArrowLeft" : "ArrowRight";
                let nextIndex = -1;
                if (event.key === nextKey || event.key === "ArrowDown") {
                    nextIndex = (currentIndex + 1) % enabledOptions.length;
                } else if (event.key === prevKey || event.key === "ArrowUp") {
                    nextIndex = (currentIndex - 1 + enabledOptions.length) % enabledOptions.length;
                } else if (event.key === "Home") {
                    nextIndex = 0;
                } else if (event.key === "End") {
                    nextIndex = enabledOptions.length - 1;
                }
                if (nextIndex >= 0) {
                    event.preventDefault();
                    event.stopPropagation();
                    const targetOpt = enabledOptions[nextIndex];
                    targetOpt.focus();
                    const encoded = container.dataset.pspRadio;
                    const nextValue = targetOpt.dataset.pspRadioOption;
                    if (encoded && nextValue !== undefined && targetOpt.getAttribute("aria-checked") !== "true") {
                        this.edits.syncRadioDisplay(container, nextValue);
                        this.edits.commitControl(encoded, nextValue);
                    }
                }
                return;
            }
            const rangeThumb = target?.closest?.("[data-psp-range-thumb]") as HTMLButtonElement | null | undefined;
            if (rangeThumb && scope.contains(rangeThumb) && !rangeThumb.disabled) {
                const side = rangeThumb.dataset.pspRangeThumb;
                const wrap = rangeThumb.closest<HTMLElement>("[data-psp-range-wrap]");
                const encoded = wrap?.dataset.pspRangeWrap;
                if (
                    wrap &&
                    encoded &&
                    wrap.getAttribute("aria-disabled") !== "true" &&
                    (side === "start" || side === "end")
                ) {
                    const [itemId, key] = parseBindKey(encoded);
                    const field = this.findField(itemId, key, "range");
                    const bounds = field ?
                        resolveRangeBounds(field) :
                        resolveRangeBounds({
                            min: parseSliderAttr(wrap.dataset.pspRangeMin ?? ""),
                            max: parseSliderAttr(wrap.dataset.pspRangeMax ?? ""),
                            step: parseSliderAttr(wrap.dataset.pspRangeStep ?? ""),
                            minGap: parseSliderAttr(wrap.dataset.pspRangeMinGap ?? ""),
                            maxGap: parseSliderAttr(wrap.dataset.pspRangeMaxGap ?? ""),
                        });
                    const moveCfg = {
                        ...bounds,
                        pushable: field?.pushable ?? wrap.dataset.pspRangePushable === "1",
                        allowCross: field?.allowCross ?? wrap.dataset.pspRangeCross === "1",
                    };
                    const rtl = isSliderRtl(wrap);
                    const decKey = rtl ? "ArrowRight" : "ArrowLeft";
                    const incKey = rtl ? "ArrowLeft" : "ArrowRight";
                    const current = normalizeRangeValue(this.readRangePair(wrap), bounds).value;
                    const curVal = side === "start" ? current[0] : current[1];
                    let nextTarget: number | undefined;
                    if (event.key === incKey || event.key === "ArrowUp") {
                        nextTarget = curVal + bounds.step;
                    } else if (event.key === decKey || event.key === "ArrowDown") {
                        nextTarget = curVal - bounds.step;
                    } else if (event.key === "PageUp") {
                        nextTarget = curVal + bounds.step * 10;
                    } else if (event.key === "PageDown") {
                        nextTarget = curVal - bounds.step * 10;
                    } else if (event.key === "Home") {
                        nextTarget = bounds.min;
                    } else if (event.key === "End") {
                        nextTarget = bounds.max;
                    }
                    if (nextTarget !== undefined) {
                        event.preventDefault();
                        event.stopPropagation();
                        const moved = updateRangeThumb(current, side, nextTarget, moveCfg);
                        if (moved.value[0] !== current[0] || moved.value[1] !== current[1]) {
                            this.edits.syncRangeDisplay(wrap, encoded, moved.value);
                            this.edits.commitControl(encoded, moved.value);
                            if (moved.activeThumb !== side) {
                                wrap.querySelector<HTMLButtonElement>(
                                    `[data-psp-range-thumb="${moved.activeThumb}"]`,
                                )?.focus();
                            }
                        }
                    }
                }
                return;
            }
            const segmentedOption = target?.closest?.("[data-psp-segmented-option]") as
                | HTMLButtonElement
                | null
                | undefined;
            if (segmentedOption && scope.contains(segmentedOption)) {
                const container = segmentedOption.closest<HTMLElement>("[data-psp-segmented]");
                if (!container || container.getAttribute("aria-disabled") === "true" || segmentedOption.disabled) {
                    return;
                }
                const enabledOptions = [
                    ...container.querySelectorAll<HTMLButtonElement>("[data-psp-segmented-option]"),
                ].filter((option) => !option.disabled);
                const currentIndex = enabledOptions.indexOf(segmentedOption);
                if (currentIndex < 0 || enabledOptions.length === 0) {
                    return;
                }
                const rtl = this.collapse.isRtlDirection(container);
                const prevKey = rtl ? "ArrowRight" : "ArrowLeft";
                const nextKey = rtl ? "ArrowLeft" : "ArrowRight";
                let nextIndex = -1;
                if (event.key === nextKey || event.key === "ArrowDown") {
                    nextIndex = (currentIndex + 1) % enabledOptions.length;
                } else if (event.key === prevKey || event.key === "ArrowUp") {
                    nextIndex = (currentIndex - 1 + enabledOptions.length) % enabledOptions.length;
                } else if (event.key === "Home") {
                    nextIndex = 0;
                } else if (event.key === "End") {
                    nextIndex = enabledOptions.length - 1;
                }
                if (nextIndex < 0) {
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                const targetOption = enabledOptions[nextIndex];
                targetOption.focus();
                const encoded = container.dataset.pspSegmented;
                const nextValue = targetOption.dataset.pspSegmentedOption;
                if (encoded && nextValue !== undefined && targetOption.getAttribute("aria-checked") !== "true") {
                    this.segmented.selectValue(container, nextValue, true);
                    this.edits.commitControl(encoded, nextValue);
                }
                return;
            }
            const carouselEl = target?.closest?.("[data-psp-carousel]") as HTMLElement | null | undefined;
            if (carouselEl && scope.contains(carouselEl) && !target?.closest?.("input, textarea, select")) {
                if (carouselEl.getAttribute("aria-disabled") === "true") {
                    return;
                }
                const rtl = this.collapse.isRtlDirection(carouselEl);
                const prevKey = rtl ? "ArrowRight" : "ArrowLeft";
                const nextKey = rtl ? "ArrowLeft" : "ArrowRight";
                if (event.key === nextKey) {
                    event.preventDefault();
                    event.stopPropagation();
                    this.carousel.step(carouselEl, 1, true);
                    return;
                }
                if (event.key === prevKey) {
                    event.preventDefault();
                    event.stopPropagation();
                    this.carousel.step(carouselEl, -1, true);
                    return;
                }
                if (event.key === "Home") {
                    event.preventDefault();
                    event.stopPropagation();
                    this.carousel.goToIndex(carouselEl, 0, true);
                    return;
                }
                if (event.key === "End") {
                    const count = carouselEl.querySelectorAll("[data-psp-carousel-slide]").length;
                    if (count > 0) {
                        event.preventDefault();
                        event.stopPropagation();
                        this.carousel.goToIndex(carouselEl, count - 1, true);
                    }
                    return;
                }
            }
            const wheelContainer = target?.closest?.("[data-psp-wheel]") as HTMLElement | null | undefined;
            if (wheelContainer && scope.contains(wheelContainer)) {
                if (wheelContainer.getAttribute("aria-disabled") === "true") {
                    return;
                }
                const encoded = wheelContainer.dataset.pspWheel;
                if (!encoded) {
                    return;
                }
                const prev = wheelContainer.querySelector<HTMLButtonElement>(`.${c.wheelOptionActive}`)?.dataset
                    .pspWheelOption;
                let next: string | undefined;
                if (event.key === "ArrowDown") {
                    event.preventDefault();
                    event.stopPropagation();
                    next = this.wheel.stepContainer(wheelContainer, 1);
                } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    event.stopPropagation();
                    next = this.wheel.stepContainer(wheelContainer, -1);
                } else if (event.key === "PageDown") {
                    event.preventDefault();
                    event.stopPropagation();
                    next = this.wheel.stepContainer(wheelContainer, 3);
                } else if (event.key === "PageUp") {
                    event.preventDefault();
                    event.stopPropagation();
                    next = this.wheel.stepContainer(wheelContainer, -3);
                } else if (event.key === "Home") {
                    event.preventDefault();
                    event.stopPropagation();
                    next = this.wheel.selectBoundary(wheelContainer, "first");
                } else if (event.key === "End") {
                    event.preventDefault();
                    event.stopPropagation();
                    next = this.wheel.selectBoundary(wheelContainer, "last");
                }
                if (next !== undefined && next !== prev) {
                    this.edits.commitControl(encoded, next);
                }
                return;
            }
            const chipOption = target?.closest?.("[data-psp-chip-option]") as HTMLButtonElement | null | undefined;
            if (chipOption && scope.contains(chipOption)) {
                const container = chipOption.closest<HTMLElement>("[data-psp-chips]");
                if (!container || container.getAttribute("aria-disabled") === "true" || chipOption.disabled) {
                    return;
                }
                const enabledChips = [
                    ...container.querySelectorAll<HTMLButtonElement>("[data-psp-chip-option]"),
                ].filter((btn) => !btn.disabled);
                const currentIndex = enabledChips.indexOf(chipOption);
                if (currentIndex < 0 || enabledChips.length === 0) {
                    return;
                }
                const rtl = this.collapse.isRtlDirection(container);
                const prevKey = rtl ? "ArrowRight" : "ArrowLeft";
                const nextKey = rtl ? "ArrowLeft" : "ArrowRight";
                let nextIndex = -1;
                if (event.key === nextKey || event.key === "ArrowDown") {
                    nextIndex = (currentIndex + 1) % enabledChips.length;
                } else if (event.key === prevKey || event.key === "ArrowUp") {
                    nextIndex = (currentIndex - 1 + enabledChips.length) % enabledChips.length;
                } else if (event.key === "Home") {
                    nextIndex = 0;
                } else if (event.key === "End") {
                    nextIndex = enabledChips.length - 1;
                }
                if (nextIndex >= 0) {
                    event.preventDefault();
                    event.stopPropagation();
                    enabledChips[nextIndex]?.focus();
                }
                return;
            }
            const stepperTarget = target?.closest?.("[data-psp-stepper], [data-psp-stepper-display]") as
                | HTMLElement
                | null
                | undefined;
            if (stepperTarget && scope.contains(stepperTarget)) {
                const wrap = stepperTarget.closest<HTMLElement>("[data-psp-stepper-wrap]");
                const encoded = wrap?.dataset.pspStepperWrap;
                if (!wrap || !encoded || wrap.getAttribute("aria-disabled") === "true") {
                    return;
                }
                const [stepItemId, stepKey] = parseBindKey(encoded);
                const stepField = this.findField(stepItemId, stepKey, "stepper");
                const pageStep = typeof stepField?.pageStep === "number" &&
                    Number.isFinite(stepField.pageStep) && stepField.pageStep > 0 ?
                    stepField.pageStep :
                    10;
                if (event.key === "ArrowUp") {
                    event.preventDefault();
                    event.stopPropagation();
                    this.edits.stepStepper(wrap, encoded, 1);
                } else if (event.key === "ArrowDown") {
                    event.preventDefault();
                    event.stopPropagation();
                    this.edits.stepStepper(wrap, encoded, -1);
                } else if (event.key === "PageUp") {
                    event.preventDefault();
                    event.stopPropagation();
                    this.edits.stepStepper(wrap, encoded, pageStep);
                } else if (event.key === "PageDown") {
                    event.preventDefault();
                    event.stopPropagation();
                    this.edits.stepStepper(wrap, encoded, -pageStep);
                } else if (event.key === "Home" && stepperTarget.hasAttribute("data-psp-stepper-display")) {
                    event.preventDefault();
                    event.stopPropagation();
                    this.edits.setStepperBound(wrap, encoded, "min");
                } else if (event.key === "End" && stepperTarget.hasAttribute("data-psp-stepper-display")) {
                    event.preventDefault();
                    event.stopPropagation();
                    this.edits.setStepperBound(wrap, encoded, "max");
                }
                return;
            }
            if (!this.collapse.store.isEnabled()) {
                return;
            }
            const collapseButton = target?.closest?.("[data-psp-collapse-toggle]") as
                | HTMLButtonElement
                | null
                | undefined;
            if (!collapseButton || !scope.contains(collapseButton)) {
                return;
            }
            const itemId = collapseButton.dataset.pspCollapseToggle;
            if (!itemId) {
                return;
            }
            const currentlyCollapsed = collapseButton.getAttribute("aria-expanded") === "false";
            const rtl = this.collapse.isRtlDirection(collapseButton);
            const collapseKey = rtl ? "ArrowRight" : "ArrowLeft";
            const expandKey = rtl ? "ArrowLeft" : "ArrowRight";
            if (event.key === collapseKey && !currentlyCollapsed) {
                event.preventDefault();
                event.stopPropagation();
                this.collapse.setItemCollapse(itemId, true);
            } else if (event.key === expandKey && currentlyCollapsed) {
                event.preventDefault();
                event.stopPropagation();
                this.collapse.setItemCollapse(itemId, false);
            }
        };
        const onClick = (event: MouseEvent): void => {
            const target = event.target as Element | null;
            const secretToggle = target?.closest?.("[data-psp-secret-toggle]") as HTMLButtonElement | null | undefined;
            if (secretToggle && scope.contains(secretToggle) && !secretToggle.disabled) {
                const encoded = secretToggle.dataset.pspSecretToggle;
                const input = encoded ?
                    scope.querySelector<HTMLInputElement>(`[data-psp-text="${escapeAttrValue(encoded)}"]`) :
                    null;
                if (input) {
                    const reveal = input.type === "password";
                    input.type = reveal ? "text" : "password";
                    secretToggle.setAttribute("aria-pressed", reveal ? "true" : "false");
                    const label = reveal ?
                        (secretToggle.dataset.pspHideLabel ?? "") :
                        (secretToggle.dataset.pspShowLabel ?? "");
                    secretToggle.setAttribute("aria-label", label);
                    secretToggle.title = label;
                    secretToggle.innerHTML = reveal ? SECRET_EYE_OFF_SVG : SECRET_EYE_SVG;
                }
                return;
            }
            const copyBtn = target?.closest?.("[data-psp-input-copy]") as HTMLButtonElement | null | undefined;
            if (copyBtn && scope.contains(copyBtn) && !copyBtn.disabled) {
                const encoded = copyBtn.dataset.pspInputCopy;
                if (encoded) {
                    const escaped = escapeAttrValue(encoded);
                    const fieldEl = scope.querySelector<HTMLInputElement | HTMLTextAreaElement>(
                        `[data-psp-text="${escaped}"], [data-psp-textarea="${escaped}"]`,
                    );
                    const text = fieldEl?.value ?? "";
                    if (text) {
                        void copyTextToClipboard(text, copyBtn.ownerDocument).then((ok) => {
                            if (ok) {
                                this.host.showMessage(this.host.t("panel.common.copied"), 2000);
                                if (copyBtn.isConnected) {
                                    copyBtn.dataset.pspCopied = "1";
                                    copyBtn.innerHTML = INPUT_COPIED_SVG;
                                    const view = copyBtn.ownerDocument.defaultView;
                                    if (view) {
                                        const entry = {
                                            view,
                                            timer: view.setTimeout(() => {
                                                this.copyFeedbackTimers.delete(entry);
                                                if (copyBtn.isConnected) {
                                                    delete copyBtn.dataset.pspCopied;
                                                    copyBtn.innerHTML = INPUT_COPY_SVG;
                                                }
                                            }, 1500),
                                        };
                                        this.copyFeedbackTimers.add(entry);
                                    }
                                }
                            } else {
                                this.host.showMessage(this.host.t("panel.common.copyFailed"), 3000, "error");
                            }
                        });
                    }
                }
                return;
            }
            const clearInputBtn = target?.closest?.("[data-psp-input-clear]") as HTMLButtonElement | null | undefined;
            if (clearInputBtn && scope.contains(clearInputBtn) && !clearInputBtn.disabled) {
                const encoded = clearInputBtn.dataset.pspInputClear;
                if (encoded) {
                    const escaped = escapeAttrValue(encoded);
                    const fieldEl = scope.querySelector<HTMLInputElement | HTMLTextAreaElement>(
                        `[data-psp-text="${escaped}"], [data-psp-textarea="${escaped}"], [data-psp-number="${escaped}"]`,
                    );
                    if (fieldEl && !fieldEl.disabled) {
                        fieldEl.value = "";
                        if (fieldEl.dataset.pspNumber) {
                            clearInputBtn.classList.add("fn__none");
                            this.edits.typeInput(encoded, "");
                        } else {
                            if (fieldEl.tagName === "TEXTAREA") {
                                this.host.syncCodeEditor?.(fieldEl as HTMLTextAreaElement);
                            }
                            this.edits.commitInput(encoded, "");
                        }
                        fieldEl.focus({preventScroll: true});
                    }
                }
                return;
            }
            const clearTagsBtn = target?.closest?.("[data-psp-tags-clear]") as HTMLButtonElement | null | undefined;
            if (clearTagsBtn && scope.contains(clearTagsBtn) && !clearTagsBtn.disabled) {
                const container = clearTagsBtn.closest<HTMLElement>("[data-psp-tags]");
                const input = container?.querySelector<HTMLInputElement>("[data-psp-tags-input]");
                if (input && !input.disabled) {
                    input.value = "";
                    clearTagsBtn.classList.add("fn__none");
                    input.focus({preventScroll: true});
                }
                return;
            }
            const retryBtn = target?.closest?.("[data-psp-options-retry]") as HTMLButtonElement | null | undefined;
            if (retryBtn && scope.contains(retryBtn) && !retryBtn.disabled) {
                const encoded = retryBtn.dataset.pspOptionsRetry;
                if (encoded) {
                    this.host.retryAsyncOptions?.(encoded);
                }
                return;
            }
            const tagAddBtn = target?.closest?.("[data-psp-tags-add]") as HTMLButtonElement | null | undefined;
            if (tagAddBtn && scope.contains(tagAddBtn) && !tagAddBtn.disabled) {
                const container = tagAddBtn.closest<HTMLElement>("[data-psp-tags]");
                const encoded = tagAddBtn.dataset.pspTagsAdd;
                const input = container?.querySelector<HTMLInputElement>("[data-psp-tags-input]");
                if (container && encoded && input) {
                    if (this.edits.addTagsFromRaw(container, encoded, input.value)) {
                        input.value = "";
                        container.querySelector<HTMLButtonElement>("[data-psp-tags-clear]")?.classList.add("fn__none");
                    }
                    input.focus({preventScroll: true});
                }
                return;
            }
            const tagRemoveBtn = target?.closest?.("[data-psp-tag-remove]") as HTMLButtonElement | null | undefined;
            if (tagRemoveBtn && scope.contains(tagRemoveBtn) && !tagRemoveBtn.disabled) {
                const container = tagRemoveBtn.closest<HTMLElement>("[data-psp-tags]");
                const encoded = container?.dataset.pspTags;
                const index = Number(tagRemoveBtn.dataset.pspTagRemove);
                if (container && encoded && Number.isInteger(index) && index >= 0) {
                    this.edits.removeTagAt(container, encoded, index);
                }
                return;
            }
            const hotkeyTrigger = target?.closest?.("[data-psp-hotkey-trigger]") as HTMLButtonElement | null | undefined;
            if (hotkeyTrigger && scope.contains(hotkeyTrigger) && !hotkeyTrigger.disabled) {
                const wrap = hotkeyTrigger.closest<HTMLElement>("[data-psp-hotkey-wrap]");
                const encoded = hotkeyTrigger.dataset.pspHotkeyTrigger;
                if (wrap && encoded) {
                    this.hotkey.startRecording(wrap, hotkeyTrigger, encoded);
                }
                return;
            }
            const hotkeyClear = target?.closest?.("[data-psp-hotkey-clear]") as HTMLButtonElement | null | undefined;
            if (hotkeyClear && scope.contains(hotkeyClear) && !hotkeyClear.disabled) {
                const wrap = hotkeyClear.closest<HTMLElement>("[data-psp-hotkey-wrap]");
                const encoded = hotkeyClear.dataset.pspHotkeyClear;
                if (wrap && encoded) {
                    if (hotkeyClear.ownerDocument.activeElement === hotkeyClear) {
                        hotkeyClear.blur();
                    }
                    this.runWithScrollGuard(wrap, () => {
                        this.hotkey.clearHotkey(wrap, encoded);
                    });
                }
                return;
            }
            const hotkeyReset = target?.closest?.("[data-psp-hotkey-reset]") as HTMLButtonElement | null | undefined;
            if (hotkeyReset && scope.contains(hotkeyReset) && !hotkeyReset.disabled) {
                const wrap = hotkeyReset.closest<HTMLElement>("[data-psp-hotkey-wrap]");
                const encoded = hotkeyReset.dataset.pspHotkeyReset;
                if (wrap && encoded) {
                    if (hotkeyReset.ownerDocument.activeElement === hotkeyReset) {
                        hotkeyReset.blur();
                    }
                    this.runWithScrollGuard(wrap, () => {
                        this.hotkey.resetHotkey(wrap, encoded);
                    });
                }
                return;
            }
            const comboboxRemove = target?.closest?.("[data-psp-combobox-remove]") as HTMLElement | null | undefined;
            if (comboboxRemove && scope.contains(comboboxRemove)) {
                event.preventDefault();
                event.stopPropagation();
                const container = comboboxRemove.closest<HTMLElement>("[data-psp-combobox]");
                const encoded = container?.dataset.pspCombobox;
                const val = comboboxRemove.dataset.pspComboboxRemove;
                if (container && encoded && val !== undefined) {
                    this.combobox.removeTag(container, encoded, val);
                }
                return;
            }
            const comboboxClear = target?.closest?.("[data-psp-combobox-clear]") as HTMLButtonElement | null | undefined;
            if (comboboxClear && scope.contains(comboboxClear) && !comboboxClear.disabled) {
                const container = comboboxClear.closest<HTMLElement>("[data-psp-combobox]");
                const encoded = comboboxClear.dataset.pspComboboxClear;
                if (container && encoded) {
                    this.combobox.clearValue(container, encoded);
                }
                return;
            }
            const comboboxOption = target?.closest?.("[data-psp-combobox-option]") as HTMLButtonElement | null | undefined;
            if (comboboxOption && scope.contains(comboboxOption)) {
                const container = comboboxOption.closest<HTMLElement>("[data-psp-combobox]");
                const encoded = container?.dataset.pspCombobox;
                const val = comboboxOption.dataset.pspComboboxOption;
                if (container && encoded && val !== undefined) {
                    this.combobox.selectOption(container, encoded, val);
                }
                return;
            }
            const comboboxTrigger = target?.closest?.("[data-psp-combobox-trigger]") as HTMLButtonElement | null | undefined;
            if (comboboxTrigger && scope.contains(comboboxTrigger) && !comboboxTrigger.disabled) {
                const container = comboboxTrigger.closest<HTMLElement>("[data-psp-combobox]");
                const encoded = comboboxTrigger.dataset.pspComboboxTrigger;
                if (container && encoded) {
                    this.combobox.toggleMenu(container, encoded);
                }
                return;
            }
            const kvAddBtn = target?.closest?.("[data-psp-kv-add]") as HTMLButtonElement | null | undefined;
            if (kvAddBtn && scope.contains(kvAddBtn) && !kvAddBtn.disabled) {
                const container = kvAddBtn.closest<HTMLElement>("[data-psp-kv-list]");
                const encoded = kvAddBtn.dataset.pspKvAdd;
                if (container && encoded) {
                    this.openKvEntryDialog(container, encoded, -1);
                }
                return;
            }
            const kvEditBtn = target?.closest?.("[data-psp-kv-edit]") as HTMLButtonElement | null | undefined;
            if (kvEditBtn && scope.contains(kvEditBtn) && !kvEditBtn.disabled) {
                const container = kvEditBtn.closest<HTMLElement>("[data-psp-kv-list]");
                const encoded = container?.dataset.pspKvList;
                const index = Number(kvEditBtn.dataset.pspKvEdit);
                if (container && encoded && Number.isInteger(index) && index >= 0) {
                    this.openKvEntryDialog(container, encoded, index);
                }
                return;
            }
            const kvDeleteBtn = target?.closest?.("[data-psp-kv-delete]") as HTMLButtonElement | null | undefined;
            if (kvDeleteBtn && scope.contains(kvDeleteBtn) && !kvDeleteBtn.disabled) {
                const container = kvDeleteBtn.closest<HTMLElement>("[data-psp-kv-list]");
                const encoded = container?.dataset.pspKvList;
                const index = Number(kvDeleteBtn.dataset.pspKvDelete);
                if (container && encoded && Number.isInteger(index) && index >= 0) {
                    const [itemId, key] = parseBindKey(encoded);
                    const kvField = this.findField(itemId, key, "kv-list");
                    const doDelete = (): void => {
                        if (!container.isConnected) {
                            return;
                        }
                        this.edits.mutateKvList(container, encoded, (entries) =>
                            entries.filter((_, idx) => idx !== index)
                        );
                    };
                    if (kvField?.confirmDelete === true) {
                        const rawVal = this.host.store.get(itemId)[key];
                        const rawEntries = normalizeKeyValueList(Array.isArray(rawVal) ? rawVal : [], kvField);
                        const entryKey = rawEntries[index]?.key ?? "";
                        const confirmTitle = kvField.confirmDeleteTitle ?
                            this.host.t(kvField.confirmDeleteTitle) :
                            this.host.t(kvField.title);
                        const confirmTextTemplate = kvField.confirmDeleteText ?
                            this.host.t(kvField.confirmDeleteText) :
                            this.host.t("panel.kvList.confirmDeleteText");
                        const confirmText = entryKey ?
                            confirmTextTemplate.replace(/\{key\}/g, entryKey) :
                            this.host.t("panel.common.delete");
                        this.host.confirm({
                            title: confirmTitle,
                            text: confirmText,
                            isDelete: true,
                            confirm: () => {
                                doDelete();
                            },
                        });
                    } else {
                        doDelete();
                    }
                }
                return;
            }
            const kvMoveBtn = target?.closest?.("[data-psp-kv-move]") as HTMLButtonElement | null | undefined;
            if (kvMoveBtn && scope.contains(kvMoveBtn) && !kvMoveBtn.disabled) {
                const container = kvMoveBtn.closest<HTMLElement>("[data-psp-kv-list]");
                const encoded = container?.dataset.pspKvList;
                const delta = Number(kvMoveBtn.dataset.pspKvMove);
                const index = Number(kvMoveBtn.dataset.pspKvIndex);
                if (container && encoded && Number.isInteger(index) && (delta === -1 || delta === 1)) {
                    this.edits.mutateKvList(container, encoded, (entries) => {
                        const targetIndex = index + delta;
                        if (targetIndex < 0 || targetIndex >= entries.length) {
                            return null;
                        }
                        const [moved] = entries.splice(index, 1);
                        entries.splice(targetIndex, 0, moved);
                        return entries;
                    });
                }
                return;
            }
            const entityRemove = target?.closest?.("[data-psp-entity-remove]") as HTMLButtonElement | null | undefined;
            if (entityRemove && scope.contains(entityRemove) && !entityRemove.disabled) {
                event.preventDefault();
                event.stopPropagation();
                const container = entityRemove.closest<HTMLElement>("[data-psp-entity]");
                const encoded = container?.dataset.pspEntity;
                const id = entityRemove.dataset.pspEntityRemove;
                if (container && encoded && id) {
                    this.p1Pickers.removeEntityTag(container, encoded, id);
                }
                return;
            }
            const entityClear = target?.closest?.("[data-psp-entity-clear]") as HTMLButtonElement | null | undefined;
            if (entityClear && scope.contains(entityClear) && !entityClear.disabled) {
                event.preventDefault();
                event.stopPropagation();
                const container = entityClear.closest<HTMLElement>("[data-psp-entity]");
                const encoded = entityClear.dataset.pspEntityClear;
                if (container && encoded) {
                    this.runWithScrollGuard(container, () => {
                        this.p1Pickers.clearEntity(container, encoded);
                    });
                }
                return;
            }
            const entityTrigger = target?.closest?.("[data-psp-entity-trigger]") as HTMLButtonElement | null | undefined;
            if (entityTrigger && scope.contains(entityTrigger) && !entityTrigger.disabled) {
                const container = entityTrigger.closest<HTMLElement>("[data-psp-entity]");
                const encoded = entityTrigger.dataset.pspEntityTrigger;
                if (container && encoded) {
                    this.p1Pickers.openEntityPicker(container, encoded);
                }
                return;
            }
            const iconPreset = target?.closest?.("[data-psp-icon-preset]") as HTMLButtonElement | null | undefined;
            if (iconPreset && scope.contains(iconPreset) && !iconPreset.disabled) {
                const wrap = iconPreset.closest<HTMLElement>("[data-psp-icon-wrap]");
                const encoded = wrap?.dataset.pspIconWrap;
                const val = iconPreset.dataset.pspIconPreset;
                if (wrap && encoded && val !== undefined) {
                    this.p1Pickers.selectIconPreset(wrap, encoded, val);
                }
                return;
            }
            const iconClear = target?.closest?.("[data-psp-icon-clear]") as HTMLButtonElement | null | undefined;
            if (iconClear && scope.contains(iconClear) && !iconClear.disabled) {
                event.preventDefault();
                event.stopPropagation();
                const wrap = iconClear.closest<HTMLElement>("[data-psp-icon-wrap]");
                const encoded = iconClear.dataset.pspIconClear;
                if (wrap && encoded) {
                    this.runWithScrollGuard(wrap, () => {
                        this.p1Pickers.clearIcon(wrap, encoded);
                    });
                }
                return;
            }
            const iconTrigger = target?.closest?.("[data-psp-icon-trigger]") as HTMLButtonElement | null | undefined;
            if (iconTrigger && scope.contains(iconTrigger) && !iconTrigger.disabled) {
                const wrap = iconTrigger.closest<HTMLElement>("[data-psp-icon-wrap]");
                const encoded = iconTrigger.dataset.pspIconTrigger;
                if (wrap && encoded) {
                    this.p1Pickers.openIconPicker(wrap, encoded);
                }
                return;
            }
            const fileCopy = target?.closest?.("[data-psp-file-copy]") as HTMLButtonElement | null | undefined;
            if (fileCopy && scope.contains(fileCopy) && !fileCopy.disabled) {
                const container = fileCopy.closest<HTMLElement>("[data-psp-file]");
                const encoded = fileCopy.dataset.pspFileCopy;
                const idx = Number(fileCopy.dataset.pspFileIndex ?? "0");
                if (container && encoded) {
                    this.p1Pickers.copyFileContent(container, encoded, Number.isFinite(idx) ? idx : 0);
                }
                return;
            }
            const fileDownload = target?.closest?.("[data-psp-file-download]") as HTMLButtonElement | null | undefined;
            if (fileDownload && scope.contains(fileDownload) && !fileDownload.disabled) {
                const container = fileDownload.closest<HTMLElement>("[data-psp-file]");
                const encoded = fileDownload.dataset.pspFileDownload;
                const idx = Number(fileDownload.dataset.pspFileIndex ?? "0");
                if (container && encoded) {
                    this.p1Pickers.downloadFileContent(container, encoded, Number.isFinite(idx) ? idx : 0);
                }
                return;
            }
            const fileRemove = target?.closest?.("[data-psp-file-remove]") as HTMLButtonElement | null | undefined;
            if (fileRemove && scope.contains(fileRemove) && !fileRemove.disabled) {
                const container = fileRemove.closest<HTMLElement>("[data-psp-file]");
                const encoded = fileRemove.dataset.pspFileRemove;
                const idx = Number(fileRemove.dataset.pspFileIndex ?? "0");
                if (container && encoded && Number.isInteger(idx) && idx >= 0) {
                    this.p1Pickers.removeFileItem(container, encoded, idx);
                }
                return;
            }
            const fileClear = target?.closest?.("[data-psp-file-clear]") as HTMLButtonElement | null | undefined;
            if (fileClear && scope.contains(fileClear) && !fileClear.disabled) {
                event.preventDefault();
                event.stopPropagation();
                const container = fileClear.closest<HTMLElement>("[data-psp-file]");
                const encoded = fileClear.dataset.pspFileClear;
                if (container && encoded) {
                    this.p1Pickers.clearFile(container, encoded);
                }
                return;
            }
            const fileTrigger = target?.closest?.("[data-psp-file-trigger]") as HTMLButtonElement | null | undefined;
            if (fileTrigger && scope.contains(fileTrigger) && !fileTrigger.disabled) {
                const container = fileTrigger.closest<HTMLElement>("[data-psp-file]");
                if (container) {
                    this.p1Pickers.triggerFilePicker(container);
                }
                return;
            }
            const segmentedOption = target?.closest?.("[data-psp-segmented-option]") as
                | HTMLButtonElement
                | null
                | undefined;
            if (segmentedOption && scope.contains(segmentedOption)) {
                const container = segmentedOption.closest<HTMLElement>("[data-psp-segmented]");
                if (container && container.getAttribute("aria-disabled") !== "true" && !segmentedOption.disabled) {
                    const encoded = container.dataset.pspSegmented;
                    const value = segmentedOption.dataset.pspSegmentedOption;
                    if (encoded && value !== undefined && segmentedOption.getAttribute("aria-checked") !== "true") {
                        this.segmented.selectValue(container, value, true);
                        this.edits.commitControl(encoded, value);
                    }
                }
                return;
            }
            const wheelOption = target?.closest?.("[data-psp-wheel-option]") as HTMLButtonElement | null | undefined;
            if (wheelOption && scope.contains(wheelOption)) {
                const container = wheelOption.closest<HTMLElement>("[data-psp-wheel]");
                if (container && container.getAttribute("aria-disabled") !== "true" && !wheelOption.disabled) {
                    const encoded = container.dataset.pspWheel;
                    const value = wheelOption.dataset.pspWheelOption;
                    if (encoded && value !== undefined) {
                        const changed = this.wheel.selectValue(container, value, true);
                        if (changed) {
                            this.edits.commitControl(encoded, value);
                        }
                    }
                }
                return;
            }
            const chipOption = target?.closest?.("[data-psp-chip-option]") as HTMLButtonElement | null | undefined;
            if (chipOption && scope.contains(chipOption)) {
                const container = chipOption.closest<HTMLElement>("[data-psp-chips]");
                if (container && container.getAttribute("aria-disabled") !== "true" && !chipOption.disabled) {
                    const encoded = container.dataset.pspChips;
                    const value = chipOption.dataset.pspChipOption;
                    if (encoded && value !== undefined) {
                        this.edits.toggleChipOption(container, encoded, value);
                    }
                }
                return;
            }
            const dateTrigger = target?.closest?.("[data-psp-date-trigger]") as HTMLButtonElement | null | undefined;
            if (dateTrigger && scope.contains(dateTrigger)) {
                const wrap = dateTrigger.closest<HTMLElement>("[data-psp-date-wrap]");
                const encoded = dateTrigger.dataset.pspDateTrigger;
                if (wrap && encoded && !dateTrigger.disabled && wrap.getAttribute("aria-disabled") !== "true") {
                    this.openDateFieldPicker(wrap, dateTrigger, encoded);
                }
                return;
            }
            const dateClear = target?.closest?.("[data-psp-date-clear]") as HTMLButtonElement | null | undefined;
            if (dateClear && scope.contains(dateClear)) {
                event.preventDefault();
                event.stopPropagation();
                const wrap = dateClear.closest<HTMLElement>("[data-psp-date-wrap]");
                const encoded = dateClear.dataset.pspDateClear;
                if (wrap && encoded && !dateClear.disabled && wrap.getAttribute("aria-disabled") !== "true") {
                    this.runWithScrollGuard(wrap, () => {
                        this.edits.syncDateDisplay(wrap, encoded, "");
                        this.edits.commitControl(encoded, "");
                    });
                }
                return;
            }
            const colorTrigger = target?.closest?.("[data-psp-color-trigger]") as HTMLButtonElement | null | undefined;
            if (colorTrigger && scope.contains(colorTrigger)) {
                const wrap = colorTrigger.closest<HTMLElement>("[data-psp-color-wrap]");
                const encoded = colorTrigger.dataset.pspColorTrigger;
                if (wrap && encoded && !colorTrigger.disabled && wrap.getAttribute("aria-disabled") !== "true") {
                    this.openColorFieldPicker(wrap, colorTrigger, encoded);
                }
                return;
            }
            const colorCopy = target?.closest?.("[data-psp-color-copy]") as HTMLButtonElement | null | undefined;
            if (colorCopy && scope.contains(colorCopy) && !colorCopy.disabled) {
                const wrap = colorCopy.closest<HTMLElement>("[data-psp-color-wrap]");
                const val = wrap?.dataset.pspColorValue ?? "";
                if (val) {
                    this.triggerCopyFeedback(colorCopy, val);
                }
                return;
            }
            const radioOption = target?.closest?.("[data-psp-radio-option]") as HTMLButtonElement | null | undefined;
            if (radioOption && scope.contains(radioOption) && !radioOption.disabled) {
                const container = radioOption.closest<HTMLElement>("[data-psp-radio]");
                const encoded = container?.dataset.pspRadio;
                const val = radioOption.dataset.pspRadioOption;
                if (container && encoded && val !== undefined && container.getAttribute("aria-disabled") !== "true") {
                    const alreadyChecked = radioOption.getAttribute("aria-checked") === "true";
                    if (alreadyChecked) {
                        if (container.dataset.pspRadioDeselect === "1") {
                            this.edits.syncRadioDisplay(container, "");
                            this.edits.commitControl(encoded, "");
                        }
                    } else {
                        this.edits.syncRadioDisplay(container, val);
                        this.edits.commitControl(encoded, val);
                    }
                }
                return;
            }
            const statusCopy = target?.closest?.("[data-psp-status-copy]") as HTMLButtonElement | null | undefined;
            if (statusCopy && scope.contains(statusCopy) && !statusCopy.disabled) {
                const text = statusCopy.dataset.pspStatusCopyText ?? "";
                if (text) {
                    this.triggerCopyFeedback(statusCopy, text);
                }
                return;
            }
            const statusRefresh = target?.closest?.("[data-psp-status-refresh]") as HTMLButtonElement | null | undefined;
            if (statusRefresh && scope.contains(statusRefresh) && !statusRefresh.disabled) {
                const encoded = statusRefresh.dataset.pspStatusRefresh;
                if (encoded) {
                    this.host.refreshStatus?.(encoded);
                }
                return;
            }
            const colorClear = target?.closest?.("[data-psp-color-clear]") as HTMLButtonElement | null | undefined;
            if (colorClear && scope.contains(colorClear)) {
                event.preventDefault();
                event.stopPropagation();
                const wrap = colorClear.closest<HTMLElement>("[data-psp-color-wrap]");
                const encoded = colorClear.dataset.pspColorClear;
                if (wrap && encoded && !colorClear.disabled && wrap.getAttribute("aria-disabled") !== "true") {
                    this.runWithScrollGuard(wrap, () => {
                        this.edits.syncColorDisplay(wrap, encoded, "");
                        this.edits.commitControl(encoded, "");
                    });
                }
                return;
            }
            const carouselNav = target?.closest?.("[data-psp-carousel-nav]") as HTMLButtonElement | null | undefined;
            if (carouselNav && scope.contains(carouselNav)) {
                const container = carouselNav.closest<HTMLElement>("[data-psp-carousel]");
                const delta = Number(carouselNav.dataset.pspCarouselNav);
                if (container && !carouselNav.disabled && container.getAttribute("aria-disabled") !== "true" && Number.isFinite(delta)) {
                    this.carousel.step(container, delta, true);
                }
                return;
            }
            const carouselDot = target?.closest?.("[data-psp-carousel-dot]") as HTMLButtonElement | null | undefined;
            if (carouselDot && scope.contains(carouselDot)) {
                const container = carouselDot.closest<HTMLElement>("[data-psp-carousel]");
                const index = Number(carouselDot.dataset.pspCarouselDot);
                if (container && !carouselDot.disabled && container.getAttribute("aria-disabled") !== "true" && Number.isFinite(index)) {
                    this.carousel.goToIndex(container, index, true);
                }
                return;
            }
            const colorPreset = target?.closest?.("[data-psp-color-preset]") as HTMLButtonElement | null | undefined;
            if (colorPreset && scope.contains(colorPreset)) {
                const wrap = colorPreset.closest<HTMLElement>("[data-psp-color-wrap]");
                const encoded = wrap?.dataset.pspColorWrap;
                const value = colorPreset.dataset.pspColorPreset;
                if (wrap && encoded && value && !colorPreset.disabled && wrap.getAttribute("aria-disabled") !== "true") {
                    this.edits.syncColorDisplay(wrap, encoded, value);
                    this.edits.commitControl(encoded, value);
                }
                return;
            }
            const stepBtn = target?.closest?.("[data-psp-stepper-step]") as HTMLButtonElement | null | undefined;
            if (stepBtn && scope.contains(stepBtn)) {
                if (this.suppressStepperClickBtn === stepBtn) {
                    this.suppressStepperClickBtn = undefined;
                    return;
                }
                if (!stepBtn.disabled) {
                    const wrap = stepBtn.closest<HTMLElement>("[data-psp-stepper-wrap]");
                    const encoded = wrap?.dataset.pspStepperWrap;
                    const delta = Number(stepBtn.dataset.pspStepperStep);
                    if (wrap && encoded && Number.isFinite(delta) && delta !== 0) {
                        this.edits.stepStepper(wrap, encoded, delta);
                    }
                }
                return;
            }
            const collapseButton = target?.closest?.("[data-psp-collapse-toggle]") as
                | HTMLButtonElement
                | null
                | undefined;
            if (collapseButton && scope.contains(collapseButton)) {
                event.preventDefault();
                event.stopPropagation();
                if (!this.collapse.store.isEnabled()) {
                    return;
                }
                const itemId = collapseButton.dataset.pspCollapseToggle;
                if (itemId) {
                    const currentlyCollapsed = collapseButton.getAttribute("aria-expanded") === "false";
                    this.collapse.setItemCollapse(itemId, !currentlyCollapsed);
                }
                return;
            }
            const collapsibleHeader = target?.closest?.(`.${c.collapsibleSub}`) as HTMLElement | null | undefined;
            if (
                collapsibleHeader &&
                scope.contains(collapsibleHeader) &&
                !collapsibleHeader.classList.contains(c.unavailable) &&
                !target?.closest?.("a, button, input, select, textarea, label, [data-psp-code-editor], [data-psp-input-group], [data-psp-tags], [data-psp-hotkey-wrap], [data-psp-combobox], [data-psp-kv-list], [data-psp-entity], [data-psp-icon-wrap], [data-psp-file], [data-psp-segmented], [data-psp-slider-wrap], [data-psp-stepper-wrap], [data-psp-chips], [data-psp-wheel], [data-psp-date-wrap], [data-psp-color-wrap], [data-psp-radio], [data-psp-range-wrap], [data-psp-status], [data-psp-carousel], [data-psp-duration-wrap], [data-psp-daterange-wrap], [data-psp-schedule-wrap], [data-psp-spacing-wrap], [data-psp-cbgroup], [data-psp-slist], [data-psp-olist], [data-psp-variables], [data-psp-alert]")
            ) {
                const selection = collapsibleHeader.ownerDocument.defaultView?.getSelection();
                if (selection && !selection.isCollapsed) {
                    return;
                }
                if (!this.collapse.store.isEnabled()) {
                    if (collapsibleHeader.classList.contains(c.subSwitch)) {
                        const switchInput = collapsibleHeader.querySelector<HTMLInputElement>("[data-psp-switch]");
                        if (switchInput && !switchInput.disabled) {
                            switchInput.click();
                        }
                    }
                    return;
                }
                const headerToggle = collapsibleHeader.querySelector<HTMLButtonElement>("[data-psp-collapse-toggle]");
                const itemId = headerToggle?.dataset.pspCollapseToggle;
                if (headerToggle && itemId) {
                    const currentlyCollapsed = headerToggle.getAttribute("aria-expanded") === "false";
                    this.collapse.setItemCollapse(itemId, !currentlyCollapsed);
                    return;
                }
            }
            const anchor = target?.closest?.(`.${c.note} a[href], .${c.richText} a[href]`) as
                | HTMLAnchorElement
                | null
                | undefined;
            if (anchor && scope.contains(anchor)) {
                event.preventDefault();
                event.stopPropagation();
                openExternalLink(anchor.href, event);
                return;
            }
            const button = target?.closest?.("[data-psp-button]") as HTMLButtonElement | null | undefined;
            if (!button || !scope.contains(button)) {
                return;
            }
            const encoded = button.dataset.pspButton as string;
            const [btnItemId, btnKey] = parseBindKey(encoded);
            const btnField = this.findField(btnItemId, btnKey, "button");
            const executeAction = (): void => {
                this.clickGuard.run(button, encoded, () => {
                    const action = this.actionOf(btnItemId, btnKey);
                    if (!action) {
                        this.host.logger.warn(`action "${encoded}" has no matching onClick, ignoring it`);
                        return;
                    }
                    return this.host.reporter.guardAsync(
                        `${btnItemId}.${btnKey}`,
                        () => Promise.resolve(action.onClick(this.actionContext(btnItemId))),
                        true,
                        this.host.root?.ownerDocument,
                    );
                }, this.host.root);
            };
            if (btnField?.confirm) {
                const cfg = typeof btnField.confirm === "string" ? {text: btnField.confirm} : btnField.confirm;
                this.host.confirm({
                    title: cfg.title ? this.host.t(cfg.title) : this.host.t(btnField.title),
                    text: this.host.t(cfg.text),
                    isDelete: cfg.isDelete === true || btnField.tone === "danger",
                    confirmLabel: cfg.confirmLabel ? this.host.t(cfg.confirmLabel) : undefined,
                    cancelLabel: cfg.cancelLabel ? this.host.t(cfg.cancelLabel) : undefined,
                    confirm: () => {
                        executeAction();
                    },
                });
                return;
            }
            executeAction();
        };
        const onDragOver = (event: DragEvent): void => {
            const target = event.target as HTMLElement | null;
            const zone = target?.closest?.("[data-psp-file-dropzone]") as HTMLElement | null | undefined;
            if (!zone || !scope.contains(zone)) {
                return;
            }
            const container = zone.closest<HTMLElement>("[data-psp-file]");
            if (!container || container.getAttribute("aria-disabled") === "true") {
                return;
            }
            event.preventDefault();
            zone.classList.add(c.fileDropzoneActive);
        };
        const onDragLeave = (event: DragEvent): void => {
            const target = event.target as HTMLElement | null;
            const zone = target?.closest?.("[data-psp-file-dropzone]") as HTMLElement | null | undefined;
            if (!zone || !scope.contains(zone)) {
                return;
            }
            const related = event.relatedTarget as Node | null;
            if (related && zone.contains(related)) {
                return;
            }
            zone.classList.remove(c.fileDropzoneActive);
        };
        const onDrop = (event: DragEvent): void => {
            const target = event.target as HTMLElement | null;
            const zone = target?.closest?.("[data-psp-file-dropzone]") as HTMLElement | null | undefined;
            if (!zone || !scope.contains(zone)) {
                return;
            }
            event.preventDefault();
            zone.classList.remove(c.fileDropzoneActive);
            const container = zone.closest<HTMLElement>("[data-psp-file]");
            const encoded = zone.dataset.pspFileDropzone;
            const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
            if (container && encoded && files.length > 0) {
                void this.p1Pickers.handleFilesSelected(container, encoded, files);
            }
        };
        scope.addEventListener("pointerdown", onPointerDown);
        scope.addEventListener("mousedown", onPointerDown);
        scope.addEventListener("touchstart", onTouchStart, {passive: true});
        scope.addEventListener("input", onInput);
        scope.addEventListener("change", onChange);
        scope.addEventListener("paste", onPaste);
        scope.addEventListener("focusout", onFocusOut);
        scope.addEventListener("keydown", onKeyDown);
        scope.addEventListener("click", onClick);
        scope.addEventListener("dragover", onDragOver);
        scope.addEventListener("dragleave", onDragLeave);
        scope.addEventListener("drop", onDrop);
        this.cleanupControls = () => {
            scope.removeEventListener("pointerdown", onPointerDown);
            scope.removeEventListener("mousedown", onPointerDown);
            scope.removeEventListener("touchstart", onTouchStart);
            scope.removeEventListener("input", onInput);
            scope.removeEventListener("change", onChange);
            scope.removeEventListener("paste", onPaste);
            scope.removeEventListener("focusout", onFocusOut);
            scope.removeEventListener("keydown", onKeyDown);
            scope.removeEventListener("click", onClick);
            scope.removeEventListener("dragover", onDragOver);
            scope.removeEventListener("dragleave", onDragLeave);
            scope.removeEventListener("drop", onDrop);
        };
    }

    actionLabel(
        label: string | ((context: PanelActionContext) => string),
        itemId: string,
    ): string {
        return typeof label === "function" ? label(this.actionContext(itemId)) : this.host.t(label);
    }

    private findField<K extends SettingField["kind"]>(
        itemId: string,
        key: string,
        kind: K,
    ): Extract<SettingField, {kind: K;}> | undefined {
        const item = this.host.findItem ?
            this.host.findItem(itemId) :
            this.host.items.find((entry) => entry.id === itemId);
        return item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: K;}> => entry.kind === kind && entry.key === key,
        );
    }

    private openKvEntryDialog(container: HTMLElement, encoded: string, editIndex: number): void {
        if (container.getAttribute("aria-disabled") === "true" || this.edits.isFrozen) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "kv-list");
        if (!field) {
            return;
        }
        const raw = this.host.store.get(itemId)[key];
        const current = Array.isArray(raw) ?
            normalizeKeyValueList(raw, field) :
            normalizeKeyValueList(field.default, field);
        const isEdit = editIndex >= 0 && editIndex < current.length;
        const initial: KeyValueEntry = isEdit ?
            {...current[editIndex]} :
            {key: "", value: "", ...(field.enableToggle ? {enabled: true} : {})};

        const title = isEdit ?
            (field.modalTitleEdit ? this.host.t(field.modalTitleEdit) : this.host.t("panel.kvList.editTitle")) :
            (field.modalTitleAdd ? this.host.t(field.modalTitleAdd) : this.host.t("panel.kvList.addTitle"));
        const keyLabel = field.keyLabel ? this.host.t(field.keyLabel) : this.host.t("panel.kvList.key");
        const valueLabel = field.valueLabel ? this.host.t(field.valueLabel) : this.host.t("panel.kvList.value");
        const keyPh = field.keyPlaceholder ? this.host.t(field.keyPlaceholder) : "";
        const valuePh = field.valuePlaceholder ? this.host.t(field.valuePlaceholder) : "";
        const toggleHtml = field.enableToggle ?
            `<label class="fn__flex" style="align-items:center;justify-content:space-between;margin-top:12px;">
                <span>${escapeHtml(this.host.t("common.enabled"))}</span>
                <input class="b3-switch" type="checkbox" data-psp-kv-modal-enabled="1"${
                    initial.enabled !== false ? " checked" : ""
                }/>
            </label>` :
            "";
        const content = `<div class="b3-dialog__content" style="display:flex;flex-direction:column;gap:10px;padding-bottom:24px;">
    <div style="position:relative;display:flex;flex-direction:column;gap:10px;">
        <label style="display:flex;flex-direction:column;gap:4px;">
            <span class="ft__on-surface">${escapeHtml(keyLabel)}</span>
            <input class="b3-text-field fn__block" type="text" data-psp-kv-modal-key="1" autocomplete="off" spellcheck="false" value="${
                escapeHtml(initial.key)
            }"${keyPh ? ` placeholder="${escapeHtml(keyPh)}"` : ""}/>
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;">
            <span class="ft__on-surface">${escapeHtml(valueLabel)}</span>
            <input class="b3-text-field fn__block" type="${
                field.secretValue ? "password" : "text"
            }" data-psp-kv-modal-value="1" autocomplete="off" spellcheck="false" value="${
                escapeHtml(initial.value)
            }"${valuePh ? ` placeholder="${escapeHtml(valuePh)}"` : ""}/>
        </label>
        <div class="ft__error fn__none" data-psp-kv-modal-error="1" role="alert" style="position:absolute;top:calc(100% + 2px);inset-inline:0;font-size:12px;line-height:15px;color:var(--b3-theme-error,#e05252);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;"></div>
    </div>
    ${toggleHtml}
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel" type="button" data-psp-kv-modal-cancel="1">${
        escapeHtml(this.host.t("panel.common.cancel"))
    }</button>
    <div class="fn__space"></div>
    <button class="b3-button b3-button--text" type="button" data-psp-kv-modal-confirm="1">${
        escapeHtml(this.host.t("panel.common.confirm"))
    }</button>
</div>`;

        const handle = {destroy: (): void => undefined};
        const dialog = this.host.openMobileSheetDialog({
            title,
            width: "440px",
            content,
            destroyCallback: () => {
                this.activePickers.delete(handle);
            },
        });
        handle.destroy = () => dialog.destroy();
        this.activePickers.add(handle);

        const el = dialog.element;
        const keyInput = el.querySelector<HTMLInputElement>("[data-psp-kv-modal-key]");
        const valInput = el.querySelector<HTMLInputElement>("[data-psp-kv-modal-value]");
        const enabledInput = el.querySelector<HTMLInputElement>("[data-psp-kv-modal-enabled]");
        const errorEl = el.querySelector<HTMLElement>("[data-psp-kv-modal-error]");
        const cancelBtn = el.querySelector<HTMLButtonElement>("[data-psp-kv-modal-cancel]");
        const confirmBtn = el.querySelector<HTMLButtonElement>("[data-psp-kv-modal-confirm]");

        const showError = (msg: string): void => {
            if (!errorEl) {
                return;
            }
            errorEl.textContent = msg;
            errorEl.title = msg;
            errorEl.classList.toggle("fn__none", !msg);
        };

        const validateEntry = (focusOnError: boolean): KeyValueEntry | null => {
            const nextKey = (keyInput?.value ?? "").trim();
            const nextVal = valInput?.value ?? "";
            if (!nextKey) {
                showError(this.host.t("panel.kvList.keyRequired"));
                if (focusOnError) {
                    keyInput?.focus();
                }
                return null;
            }
            if (field.allowEmptyValue === false && nextVal === "") {
                showError(this.host.t("panel.kvList.valueRequired"));
                if (focusOnError) {
                    valInput?.focus();
                }
                return null;
            }
            if (
                !field.allowDuplicateKeys &&
                current.some((entry, idx) => idx !== editIndex && entry.key === nextKey)
            ) {
                showError(this.host.t("panel.kvList.duplicateKey"));
                if (focusOnError) {
                    keyInput?.focus();
                }
                return null;
            }
            const nextEntry: KeyValueEntry = field.enableToggle ?
                {key: nextKey, value: nextVal, enabled: enabledInput ? enabledInput.checked : true} :
                {key: nextKey, value: nextVal};
            if (field.validate) {
                let err: string | null | undefined;
                try {
                    err = field.validate(nextEntry, current, isEdit ? editIndex : current.length);
                } catch (error) {
                    this.host.reporter.report(`kvList.${encoded}.validate`, error, false, el.ownerDocument);
                }
                if (err) {
                    showError(this.host.t(err));
                    return null;
                }
            }
            showError("");
            return nextEntry;
        };

        const submit = (): void => {
            const nextEntry = validateEntry(true);
            if (!nextEntry) {
                return;
            }
            if (container.isConnected) {
                this.edits.mutateKvList(container, encoded, (entries) => {
                    if (isEdit && editIndex < entries.length) {
                        entries[editIndex] = nextEntry;
                    } else {
                        entries.push(nextEntry);
                    }
                    return entries;
                });
            }
            dialog.destroy();
        };

        let touched = false;
        const onModalInput = (): void => {
            touched = true;
            showError("");
        };
        const onModalBlur = (event: FocusEvent): void => {
            if (!touched) {
                return;
            }
            const nextTarget = event.relatedTarget as Node | null;
            if (nextTarget && (nextTarget === cancelBtn || nextTarget === keyInput || nextTarget === valInput)) {
                return;
            }
            validateEntry(false);
        };
        keyInput?.addEventListener("input", onModalInput);
        valInput?.addEventListener("input", onModalInput);
        keyInput?.addEventListener("blur", onModalBlur);
        valInput?.addEventListener("blur", onModalBlur);

        cancelBtn?.addEventListener("click", () => dialog.destroy());
        confirmBtn?.addEventListener("click", submit);
        const onModalKeyDown = (event: KeyboardEvent): void => {
            if (event.isComposing) {
                return;
            }
            if (event.key === "Enter") {
                event.preventDefault();
                submit();
            }
        };
        keyInput?.addEventListener("keydown", onModalKeyDown);
        valInput?.addEventListener("keydown", onModalKeyDown);
        if (!isMobileFrontend()) {
            keyInput?.focus({preventScroll: true});
        }
    }

    private openDateFieldPicker(wrap: HTMLElement, trigger: HTMLButtonElement, encoded: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "date");
        if (!field) {
            return;
        }
        const current = String(this.host.store.get(itemId)[key] ?? wrap.dataset.pspDateValue ?? field.default ?? "");
        const handle = openDatePickerBridge({
            type: field.mode ?? "date",
            value: current,
            min: field.min,
            max: field.max,
            step: field.step,
            required: field.required,
            title: field.pickerTitle ? this.host.t(field.pickerTitle) : undefined,
            locale: field.locale,
            ownerPlugin: this.host.plugin,
            ownerElement: trigger,
            labels: {
                title: this.host.t(field.title),
                clear: this.host.t("panel.date.clear"),
                cancel: this.host.t("panel.common.cancel"),
                confirm: this.host.t("panel.common.confirm"),
            },
        });
        this.activePickers.add(handle);
        void handle.result
            .then((outcome) => {
                this.activePickers.delete(handle);
                if (outcome.type === "confirm" && wrap.isConnected) {
                    this.edits.syncDateDisplay(wrap, encoded, outcome.value);
                    this.edits.commitControl(encoded, outcome.value);
                }
            })
            .catch((error) => {
                this.activePickers.delete(handle);
                this.host.reporter.report(`date.${itemId}.${key}`, error, true, this.host.root?.ownerDocument);
            });
    }

    private openColorFieldPicker(wrap: HTMLElement, trigger: HTMLButtonElement, encoded: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "color");
        if (!field) {
            return;
        }
        const alphaEnabled = isColorAlphaEnabled(field);
        const format = resolveColorFormat(field);
        const stored = String(this.host.store.get(itemId)[key] ?? wrap.dataset.pspColorValue ?? field.default ?? "");
        const initialColor = normalizeColorForField(stored, field, false) ??
            normalizeColorForField(field.fallbackColor, field, false) ??
            normalizeColorForField("#3575f0", field, false) ??
            "#3575f0";
        const handle = openColorPickerBridge({
            value: initialColor,
            title: field.pickerTitle ? this.host.t(field.pickerTitle) : this.host.t(field.title),
            alpha: alphaEnabled,
            format,
            alphaStep: alphaEnabled ? resolveColorAlphaStep(field) : undefined,
            omitOpaqueAlpha: field.omitOpaqueAlpha,
            useNativePicker: field.useNativePicker,
            ownerPlugin: this.host.plugin,
            ownerElement: trigger,
            onPreview: (value) => {
                if (wrap.isConnected) {
                    this.edits.syncColorDisplay(wrap, encoded, value.formatted);
                }
                this.host.reporter.guardSilent(`color.${itemId}.${key}.preview`, () => field.onPreview?.(value.formatted));
            },
            onPreviewEnd: () => {
                if (wrap.isConnected) {
                    const committed = String(this.host.store.get(itemId)[key] ?? "");
                    this.edits.syncColorDisplay(wrap, encoded, committed);
                }
                this.host.reporter.guardSilent(`color.${itemId}.${key}.previewEnd`, () => field.onPreviewEnd?.());
            },
            labels: {
                title: this.host.t(field.title),
                alpha: alphaEnabled ? this.host.t("panel.color.alpha") : undefined,
                cancel: this.host.t("panel.common.cancel"),
                confirm: this.host.t("panel.common.confirm"),
            },
        });
        this.activePickers.add(handle);
        void handle.result
            .then((outcome) => {
                this.activePickers.delete(handle);
                if (outcome.type === "confirm" && wrap.isConnected) {
                    this.edits.syncColorDisplay(wrap, encoded, outcome.value.formatted);
                    this.edits.commitControl(encoded, outcome.value.formatted);
                }
            })
            .catch((error) => {
                this.activePickers.delete(handle);
                this.host.reporter.report(`color.${itemId}.${key}`, error, true, this.host.root?.ownerDocument);
            });
    }

    private actionOf(
        itemId: string,
        key: string,
    ): {onClick: (context: PanelActionContext) => void | Promise<void>;} | undefined {
        const item = this.host.findItem ?
            this.host.findItem(itemId) :
            this.host.items.find((entry) => entry.id === itemId);
        for (const field of item?.settings ?? []) {
            if (field.kind === "button" && field.key === key) {
                return field;
            }
            if (field.kind === "note" || field.kind === "heading" || field.kind === "status" || field.kind === "alert") {
                const action = field.actions?.find((entry) => entry.key === key);
                if (action) {
                    return action;
                }
            }
            if (field.kind === "carousel") {
                const prefix = `${field.key}::`;
                if (key.startsWith(prefix)) {
                    const slideVal = key.slice(prefix.length);
                    const slides = field.slidesProvider ? field.slidesProvider() : (field.slides ?? []);
                    const slide = slides.find((entry) => entry.value === slideVal);
                    if (slide?.action) {
                        return slide.action;
                    }
                }
            }
        }
        return undefined;
    }

    actionContext(itemId: string): PanelActionContext {
        const host = this.host;
        const confirmAction: PanelActionContext["confirm"] = ((
            optionsOrTitle: ConfirmDialogOptions | string,
            text?: string,
            confirmCallback?: (dialog?: Dialog) => void,
            cancelCallback?: (dialog: Dialog) => void,
            isDelete?: boolean,
            extraAction?: {label: string; callback: () => void;},
            confirmLabel?: string,
        ): Dialog | void => {
            if (typeof optionsOrTitle === "string") {
                host.confirm(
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
            return host.confirm(optionsOrTitle);
        }) as PanelActionContext["confirm"];

        return {
            i18n: (key: string) => host.t(key),
            itemId,
            pluginName: host.plugin.name,
            plugin: host.plugin,
            get ownerDocument(): Document | undefined {
                return host.root?.ownerDocument;
            },
            onUnload: (listener: () => void) => {
                this.unloadListeners.add(listener);
                return () => this.unloadListeners.delete(listener);
            },
            configOf: (id: string) => ({...host.store.get(id)}),
            updateConfig: async (id: string, patch: ItemConfig) => {
                await host.store.patch(id, patch);
                this.edits.syncControls(id);
                host.notifyChange(id, {...host.store.get(id)});
            },
            clearAllConfigs: async () => {
                if (!host.store.clearAll) {
                    throw new Error("current storage adapter does not support clearAllConfigs()");
                }
                this.edits.discardAll();
                this.edits.freeze();
                try {
                    await host.store.clearAll();
                    await this.collapse.store.clearAll();
                    host.items.forEach((item) => {
                        this.edits.syncControls(item.id);
                        host.notifyChange(item.id, {...host.store.get(item.id)});
                    });
                    this.collapse.syncAllCollapseStates();
                } finally {
                    this.edits.unfreeze();
                }
            },
            exportConfigs: async () => {
                if (!host.store.exportAll) {
                    throw new Error("current storage adapter does not support exportConfigs()");
                }
                await this.edits.flushPending();
                return host.store.exportAll();
            },
            importConfigs: async (config: Record<string, unknown>) => {
                if (!host.store.importMany) {
                    throw new Error("current storage adapter does not support importConfigs()");
                }
                this.edits.freeze();
                try {
                    await this.edits.flushPending();
                    const result = await host.store.importMany(config);
                    result.applied.forEach((id) => {
                        this.edits.syncControls(id);
                        host.notifyChange(id, {...host.store.get(id)});
                    });
                    return result;
                } finally {
                    this.edits.unfreeze();
                }
            },
            setAllCollapsed: (collapsed: boolean, excludeIds?: readonly string[]) =>
                host.setAllCollapsed(collapsed, excludeIds),
            showMessage: (text: string, timeout?: number, type?: "info" | "error") => {
                host.showMessage(text, timeout, type);
            },
            openDialog: (options: DialogOptions) => host.openDialog(options),
            openMobileSheetDialog: (options: MobileSheetDialogOptions) => host.openMobileSheetDialog(options),
            openInputDialog: (options: InputDialogOptions) => host.openInputDialog(options),
            confirm: confirmAction,
        };
    }
}
