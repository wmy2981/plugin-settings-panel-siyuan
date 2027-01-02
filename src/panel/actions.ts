/**
 * 设置面板控件事件委托与动作行上下文。
 */
import type {
    Dialog,
    Plugin,
} from "siyuan";
import {PendingClickGuard} from "../core/click";
import type {ErrorReporter} from "../core/error";
import {openExternalLink} from "../core/link";
import {
    openColorPickerBridge,
    openDatePickerBridge,
} from "../core/pickers";
import {
    normalizeColorValue,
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
    NormalizedSettingsItem,
    PanelActionContext,
    PanelLogger,
    SettingField,
    SettingsStoreAdapter,
} from "../types";
import type {PanelCarousel} from "./carousel";
import type {PanelClasses} from "./classes";
import type {PanelCollapse} from "./collapse-dom";
import type {PanelEdits} from "./edits";
import {parseBindKey} from "./rows";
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
    private suppressSliderMouseUntil = 0;
    private sliderBlurTimer?: number;
    private sliderBlurView?: Window;
    private cleanupStepperHold?: () => void;
    private cleanupControls?: () => void;
    private suppressStepperClickBtn?: HTMLButtonElement;
    private readonly activePickers = new Set<{destroy(): void;}>();

    constructor(
        private readonly host: PanelActionsHost,
        private readonly edits: PanelEdits,
        private readonly collapse: PanelCollapse,
        private readonly segmented: PanelSegmented,
        private readonly wheel: PanelWheel,
        private readonly carousel: PanelCarousel,
    ) {
        this.clickGuard = new PendingClickGuard(host.reporter);
    }

    dispose(): void {
        this.unbindControls();
        this.clearSliderPointer();
        this.clearSliderDrag();
        this.suppressSliderMouseUntil = 0;
        this.clearStepperHold();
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

    private armSliderPointerBlur(slider: HTMLInputElement): void {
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

    /** 清除日期/颜色后保护移动端滚动容器 scrollTop，避免按钮隐藏触发的向上跳动。 */
    private runWithScrollGuard(wrap: HTMLElement, action: () => void): void {
        const scrollContainer = wrap.closest<HTMLElement>(".b3-dialog__content");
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
            const clearBtn = target?.closest?.("[data-psp-date-clear], [data-psp-color-clear]") as
                | HTMLButtonElement
                | null
                | undefined;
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
                    this.armStepperHold(stepBtn, wrap, encoded, delta);
                }
            }
        };
        const onTouchStart = (event: TouchEvent): void => {
            if (event.touches.length !== 1) {
                return;
            }
            const target = event.target as Element | null;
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
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.isComposing) {
                return;
            }
            const target = event.target as Element | null;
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
                    this.edits.stepStepper(wrap, encoded, 10);
                } else if (event.key === "PageDown") {
                    event.preventDefault();
                    event.stopPropagation();
                    this.edits.stepStepper(wrap, encoded, -10);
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
                !target?.closest?.("a, button, input, select, textarea, label, [data-psp-code-editor], [data-psp-segmented], [data-psp-slider-wrap], [data-psp-stepper-wrap], [data-psp-chips], [data-psp-wheel], [data-psp-date-wrap], [data-psp-color-wrap], [data-psp-carousel]")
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
            this.clickGuard.run(button, encoded, () => {
                const [itemId, key] = parseBindKey(encoded);
                const action = this.actionOf(itemId, key);
                if (!action) {
                    this.host.logger.warn(`action "${encoded}" has no matching onClick, ignoring it`);
                    return;
                }
                return this.host.reporter.guardAsync(
                    `${itemId}.${key}`,
                    () => Promise.resolve(action.onClick(this.actionContext(itemId))),
                    true,
                    this.host.root?.ownerDocument,
                );
            }, this.host.root);
        };
        scope.addEventListener("pointerdown", onPointerDown);
        scope.addEventListener("mousedown", onPointerDown);
        scope.addEventListener("touchstart", onTouchStart, {passive: true});
        scope.addEventListener("input", onInput);
        scope.addEventListener("change", onChange);
        scope.addEventListener("keydown", onKeyDown);
        scope.addEventListener("click", onClick);
        this.cleanupControls = () => {
            scope.removeEventListener("pointerdown", onPointerDown);
            scope.removeEventListener("mousedown", onPointerDown);
            scope.removeEventListener("touchstart", onTouchStart);
            scope.removeEventListener("input", onInput);
            scope.removeEventListener("change", onChange);
            scope.removeEventListener("keydown", onKeyDown);
            scope.removeEventListener("click", onClick);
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
        const stored = String(this.host.store.get(itemId)[key] ?? wrap.dataset.pspColorValue ?? field.default ?? "");
        const initialHex = normalizeColorValue(stored, false) ??
            normalizeColorValue(field.fallbackColor, false) ??
            "#3575f0";
        const handle = openColorPickerBridge({
            value: initialHex,
            title: field.pickerTitle ? this.host.t(field.pickerTitle) : this.host.t(field.title),
            ownerPlugin: this.host.plugin,
            ownerElement: trigger,
            onPreview: (value) => {
                if (wrap.isConnected) {
                    this.edits.syncColorDisplay(wrap, encoded, value.hex);
                }
                this.host.reporter.guardSilent(`color.${itemId}.${key}.preview`, () => field.onPreview?.(value.hex));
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
                cancel: this.host.t("panel.common.cancel"),
                confirm: this.host.t("panel.common.confirm"),
            },
        });
        this.activePickers.add(handle);
        void handle.result
            .then((outcome) => {
                this.activePickers.delete(handle);
                if (outcome.type === "confirm" && wrap.isConnected) {
                    this.edits.syncColorDisplay(wrap, encoded, outcome.value.hex);
                    this.edits.commitControl(encoded, outcome.value.hex);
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
            if (field.kind === "note") {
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
