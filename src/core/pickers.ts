/**
 * 思源原生选择器插件 API 适配层（`openDatePicker` 等）：
 * - 宿主提供思源插件 API 时优先直接调用（原生支持独立设置窗口与插件卸载生命周期）
 * - 旧版思源未导出对应 API 时，自动降级为目标 `ownerDocument` 内的思源原生对话框 + 浏览器原生输入控件
 */
import * as siyuanApi from "siyuan";
import type {
    IColorPickerHandle,
    IColorPickerOptions,
    IColorValue,
    IDatePickerHandle,
    IDatePickerOptions,
    Plugin,
    TColorPickerResult,
    TDatePickerResult,
    TDatePickerType,
} from "siyuan";
import {
    colorToAlpha,
    colorToCss,
    colorToHexRgb,
    formatColor,
    parseColor,
    withColorAlpha,
} from "./color";
import {openMobileSheetDialogInDocument} from "./dialog";
import {isMobileFrontend} from "./frontend";
import {escapeHtml} from "./rich-text";
import {normalizeColorValue} from "./store";
import type {ColorFormat} from "../types";

export interface DatePickerBridgeOptions {
    type: TDatePickerType;
    value: string;
    min?: string;
    max?: string;
    step?: string;
    required?: boolean;
    title?: string;
    locale?: string;
    ownerPlugin: Plugin;
    ownerElement: HTMLElement;
    labels: {
        title: string;
        clear: string;
        cancel: string;
        confirm: string;
    };
}

const resolveNativeDatePicker = (): ((options: IDatePickerOptions) => IDatePickerHandle) | undefined => {
    const candidate = (siyuanApi as {openDatePicker?: unknown;}).openDatePicker;
    return typeof candidate === "function" ?
        (candidate as (options: IDatePickerOptions) => IDatePickerHandle) :
        undefined;
};

/** 打开思源原生日期/时间选择器；若旧版宿主无此 API，则自动降级为原生对话框内的 `<input>`。 */
export const openDatePickerBridge = (options: DatePickerBridgeOptions): IDatePickerHandle => {
    const nativeOpen = resolveNativeDatePicker();
    if (nativeOpen) {
        try {
            return nativeOpen({
                type: options.type,
                value: options.value || undefined,
                min: options.min,
                max: options.max,
                step: options.step,
                required: options.required,
                title: options.title,
                locale: options.locale,
                ownerPlugin: options.ownerPlugin,
                ownerElement: options.ownerElement,
            });
        } catch {
            // 宿主 API 在特殊环境下不可用时自动走降级对话框
        }
    }

    let settled = false;
    let resolveResult: (result: TDatePickerResult) => void = () => undefined;
    const result = new Promise<TDatePickerResult>((resolve) => {
        resolveResult = resolve;
    });
    const finish = (outcome: TDatePickerResult): void => {
        if (settled) {
            return;
        }
        settled = true;
        resolveResult(outcome);
    };

    const initial = options.value;
    const dialog = openMobileSheetDialogInDocument(options.ownerElement, {
        title: options.title || options.labels.title,
        width: "360px",
        mobileSheet: {initiallyExpanded: false},
        content: `<div class="b3-dialog__content">
    <input class="b3-text-field fn__block" type="${escapeHtml(options.type)}" data-psp-date-fallback="1" value="${
            escapeHtml(initial)
        }"${options.min ? ` min="${escapeHtml(options.min)}"` : ""}${
            options.max ? ` max="${escapeHtml(options.max)}"` : ""
        }${options.step ? ` step="${escapeHtml(options.step)}"` : ""}${options.required ? " required" : ""}/>
</div>
<div class="b3-dialog__action">
    ${
            options.required ?
                "" :
                `<button class="b3-button b3-button--cancel" type="button" data-psp-date-fb-clear="1">${
                    escapeHtml(options.labels.clear)
                }</button><span class="fn__flex-1"></span>`
        }
    <button class="b3-button b3-button--cancel" type="button" data-psp-date-fb-cancel="1">${
            escapeHtml(options.labels.cancel)
        }</button>
    <span class="fn__space"></span>
    <button class="b3-button b3-button--text" type="button" data-psp-date-fb-confirm="1">${
            escapeHtml(options.labels.confirm)
        }</button>
</div>`,
        destroyCallback: () => {
            finish({type: "cancel", reason: "dismiss"});
        },
    });

    const input = dialog.element.querySelector<HTMLInputElement>("[data-psp-date-fallback]");
    const confirmBtn = dialog.element.querySelector<HTMLButtonElement>("[data-psp-date-fb-confirm]");
    const cancelBtn = dialog.element.querySelector<HTMLButtonElement>("[data-psp-date-fb-cancel]");
    const clearBtn = dialog.element.querySelector<HTMLButtonElement>("[data-psp-date-fb-clear]");

    const syncConfirmDisabled = (): void => {
        if (!confirmBtn || !input) {
            return;
        }
        const emptyDisallowed = options.required === true && input.value.trim() === "";
        const invalid = typeof input.checkValidity === "function" ? !input.checkValidity() : false;
        confirmBtn.disabled = emptyDisallowed || invalid;
    };

    const doConfirm = (): void => {
        if (!input) {
            return;
        }
        syncConfirmDisabled();
        if (confirmBtn?.disabled) {
            return;
        }
        const nextValue = input.value.trim();
        finish({type: "confirm", value: nextValue, changed: nextValue !== initial});
        dialog.destroy();
    };

    input?.addEventListener("input", syncConfirmDisabled);
    input?.addEventListener("change", syncConfirmDisabled);
    input?.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.isComposing) {
            event.preventDefault();
            doConfirm();
        }
    });
    confirmBtn?.addEventListener("click", doConfirm);
    cancelBtn?.addEventListener("click", () => {
        finish({type: "cancel", reason: "cancel"});
        dialog.destroy();
    });
    clearBtn?.addEventListener("click", () => {
        finish({type: "confirm", value: "", changed: initial !== ""});
        dialog.destroy();
    });
    syncConfirmDisabled();
    if (!isMobileFrontend()) {
        input?.focus({preventScroll: true});
    }

    return {
        result,
        destroy: () => {
            finish({type: "cancel", reason: "destroy"});
            dialog.destroy();
        },
    };
};

export interface ColorPickerBridgeOptions {
    value: string;
    title?: string;
    alpha?: boolean;
    format?: ColorFormat;
    alphaStep?: number;
    omitOpaqueAlpha?: boolean;
    useNativePicker?: boolean;
    ownerPlugin: Plugin;
    ownerElement: HTMLElement;
    onPreview?: (value: IColorValue & {formatted: string; alpha: number;}) => void;
    onPreviewEnd?: () => void;
    labels: {
        title: string;
        alpha?: string;
        cancel: string;
        confirm: string;
    };
}

export type ColorPickerBridgeResult =
    | {type: "confirm"; value: IColorValue & {formatted: string; alpha: number;}; changed: boolean;}
    | Extract<TColorPickerResult, {type: "cancel";}>;

export interface ColorPickerBridgeHandle {
    readonly result: Promise<ColorPickerBridgeResult>;
    destroy(): void;
}

const resolveNativeColorPicker = (): ((options: IColorPickerOptions) => IColorPickerHandle) | undefined => {
    const candidate = (siyuanApi as {openColorPicker?: unknown;}).openColorPicker;
    return typeof candidate === "function" ?
        (candidate as (options: IColorPickerOptions) => IColorPickerHandle) :
        undefined;
};

const toBridgeColorValue = (
    raw: string,
    alphaEnabled: boolean,
    format: ColorFormat,
    omitOpaqueAlpha?: boolean,
): IColorValue & {formatted: string; alpha: number;} => {
    const parsed = parseColor(raw) ?? {r: 53, g: 117, b: 240, a: 1};
    const alpha = alphaEnabled ? parsed.a : 1;
    const hex = formatColor({...parsed, a: 1}, "hex");
    const formatted = formatColor({...parsed, a: alpha}, format, {omitOpaqueAlpha});
    return {
        hex,
        rgb: {r: parsed.r, g: parsed.g, b: parsed.b},
        alpha,
        formatted,
    };
};

/** 打开思源原生颜色选择器；若旧版宿主无此 API 或显式禁用原生弹窗，则自动降级为支持 Alpha 透明度的原生对话框。 */
export const openColorPickerBridge = (options: ColorPickerBridgeOptions): ColorPickerBridgeHandle => {
    const alphaEnabled = options.alpha === true;
    const format: ColorFormat = options.format ?? (alphaEnabled ? "hexa" : "hex");
    const alphaStep = typeof options.alphaStep === "number" && Number.isFinite(options.alphaStep) && options.alphaStep > 0 ?
        Math.max(0.001, Math.min(1, options.alphaStep)) :
        0.01;
    const initial = toBridgeColorValue(options.value, alphaEnabled, format, options.omitOpaqueAlpha);
    const nativeOpen = options.useNativePicker === false ? undefined : resolveNativeColorPicker();
    if (nativeOpen) {
        try {
            const handle = nativeOpen({
                value: initial.hex,
                title: options.title,
                ownerPlugin: options.ownerPlugin,
                ownerElement: options.ownerElement,
                onPreview: (value) => {
                    const combined = alphaEnabled ?
                        toBridgeColorValue(
                            withColorAlpha(value.hex, initial.alpha, format, {omitOpaqueAlpha: options.omitOpaqueAlpha}),
                            true,
                            format,
                            options.omitOpaqueAlpha,
                        ) :
                        toBridgeColorValue(value.hex, false, format, options.omitOpaqueAlpha);
                    options.onPreview?.(combined);
                },
                onPreviewEnd: options.onPreviewEnd,
            });
            return {
                result: handle.result.then((outcome) => {
                    if (outcome.type !== "confirm") {
                        return outcome;
                    }
                    const next = alphaEnabled ?
                        toBridgeColorValue(
                            withColorAlpha(outcome.value.hex, initial.alpha, format, {omitOpaqueAlpha: options.omitOpaqueAlpha}),
                            true,
                            format,
                            options.omitOpaqueAlpha,
                        ) :
                        toBridgeColorValue(outcome.value.hex, false, format, options.omitOpaqueAlpha);
                    return {
                        type: "confirm",
                        value: next,
                        changed: next.formatted !== initial.formatted,
                    };
                }),
                destroy: () => handle.destroy(),
            };
        } catch {
            // 宿主 API 在旧版或异常环境下不可用时自动降级
        }
    }

    let settled = false;
    let previewEnded = false;
    let resolveResult: (result: ColorPickerBridgeResult) => void = () => undefined;
    const result = new Promise<ColorPickerBridgeResult>((resolve) => {
        resolveResult = resolve;
    });
    const endPreviewOnce = (): void => {
        if (previewEnded) {
            return;
        }
        previewEnded = true;
        try {
            options.onPreviewEnd?.();
        } catch {
            // ignore preview teardown error
        }
    };
    const finish = (outcome: ColorPickerBridgeResult): void => {
        if (settled) {
            return;
        }
        settled = true;
        endPreviewOnce();
        resolveResult(outcome);
    };

    const alphaLabel = options.labels.alpha ?? "Alpha";
    const alphaPct = Math.round(initial.alpha * 100);
    const alphaRowHtml = alphaEnabled ?
        `<div class="fn__flex fn__flex-center" style="gap:8px;margin-top:10px;" data-psp-color-fb-alpha-row="1">
        <span class="ft__on-surface" style="font-size:12px;flex:0 0 auto;">${escapeHtml(alphaLabel)}</span>
        <input class="b3-slider fn__flex-1" type="range" min="0" max="1" step="${alphaStep}" value="${initial.alpha}" data-psp-color-fb-alpha="1" aria-label="${escapeHtml(alphaLabel)}"/>
        <span class="ft__on-surface" style="font-size:12px;min-width:36px;text-align:right;font-variant-numeric:tabular-nums;" data-psp-color-fb-alpha-pct="1">${alphaPct}%</span>
    </div>` :
        "";
    const previewSwatchHtml = alphaEnabled ?
        `<span data-psp-color-fb-swatch="1" style="width:28px;height:28px;flex:0 0 28px;border-radius:var(--b3-border-radius-s,4px);border:1px solid var(--b3-border-color);background-image:linear-gradient(45deg,var(--b3-border-color) 25%,transparent 25%),linear-gradient(-45deg,var(--b3-border-color) 25%,transparent 25%),linear-gradient(45deg,transparent 75%,var(--b3-border-color) 75%),linear-gradient(-45deg,transparent 75%,var(--b3-border-color) 75%);background-size:8px 8px;background-position:0 0,0 4px,4px -4px,-4px 0;position:relative;overflow:hidden;"><span data-psp-color-fb-swatch-fill="1" style="position:absolute;inset:0;background-color:${escapeHtml(colorToCss(initial.formatted))};"></span></span>` :
        "";

    const dialog = openMobileSheetDialogInDocument(options.ownerElement, {
        title: options.title || options.labels.title,
        width: "380px",
        mobileSheet: {initiallyExpanded: false},
        content: `<div class="b3-dialog__content color-picker">
    <div class="color-picker__preview" style="display:flex;align-items:center;gap:8px;">
        <input type="color" data-psp-color-fb-picker="1" value="${escapeHtml(initial.hex)}" aria-label="${
            escapeHtml(options.title || options.labels.title)
        }"/>
        ${previewSwatchHtml}
        <input class="b3-text-field fn__flex-1" type="text" data-psp-color-fb-hex="1" spellcheck="false" value="${
            escapeHtml(initial.formatted)
        }" placeholder="${escapeHtml(format === "rgba" ? "rgba(53, 117, 240, 1)" : (format === "hsla" ? "hsla(219, 86%, 57%, 1)" : (alphaEnabled ? "#3575f0ff" : "#3575f0")))}"/>
    </div>
    ${alphaRowHtml}
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel" type="button" data-psp-color-fb-cancel="1">${
            escapeHtml(options.labels.cancel)
        }</button>
    <span class="fn__space"></span>
    <button class="b3-button b3-button--text" type="button" data-psp-color-fb-confirm="1">${
            escapeHtml(options.labels.confirm)
        }</button>
</div>`,
        destroyCallback: () => {
            finish({type: "cancel", reason: "dismiss"});
        },
    });

    const pickerInput = dialog.element.querySelector<HTMLInputElement>("[data-psp-color-fb-picker]");
    const hexInput = dialog.element.querySelector<HTMLInputElement>("[data-psp-color-fb-hex]");
    const alphaInput = dialog.element.querySelector<HTMLInputElement>("[data-psp-color-fb-alpha]");
    const alphaPctEl = dialog.element.querySelector<HTMLElement>("[data-psp-color-fb-alpha-pct]");
    const swatchFill = dialog.element.querySelector<HTMLElement>("[data-psp-color-fb-swatch-fill]");
    const confirmBtn = dialog.element.querySelector<HTMLButtonElement>("[data-psp-color-fb-confirm]");
    const cancelBtn = dialog.element.querySelector<HTMLButtonElement>("[data-psp-color-fb-cancel]");

    let currentHex = initial.hex;
    let currentAlpha = initial.alpha;

    const currentFormatted = (): string =>
        alphaEnabled ?
            withColorAlpha(currentHex, currentAlpha, format, {omitOpaqueAlpha: options.omitOpaqueAlpha}) :
            toBridgeColorValue(currentHex, false, format, options.omitOpaqueAlpha).formatted;

    const syncSwatch = (formatted: string): void => {
        if (swatchFill) {
            swatchFill.style.backgroundColor = colorToCss(formatted);
        }
    };

    const emitPreview = (raw: string): void => {
        try {
            options.onPreview?.(toBridgeColorValue(raw, alphaEnabled, format, options.omitOpaqueAlpha));
        } catch {
            // ignore preview callback error
        }
    };

    pickerInput?.addEventListener("input", () => {
        const normalized = normalizeColorValue(pickerInput.value, false);
        if (!normalized) {
            return;
        }
        currentHex = normalized;
        const formatted = currentFormatted();
        if (hexInput && hexInput.value !== formatted) {
            hexInput.value = formatted;
        }
        syncSwatch(formatted);
        if (confirmBtn) {
            confirmBtn.disabled = false;
        }
        emitPreview(formatted);
    });

    alphaInput?.addEventListener("input", () => {
        const parsed = Number(alphaInput.value);
        if (!Number.isFinite(parsed)) {
            return;
        }
        currentAlpha = Math.max(0, Math.min(1, parsed));
        if (alphaPctEl) {
            alphaPctEl.textContent = `${Math.round(currentAlpha * 100)}%`;
        }
        const formatted = currentFormatted();
        if (hexInput && hexInput.value !== formatted) {
            hexInput.value = formatted;
        }
        syncSwatch(formatted);
        if (confirmBtn) {
            confirmBtn.disabled = false;
        }
        emitPreview(formatted);
    });

    hexInput?.addEventListener("input", () => {
        const parsed = alphaEnabled ? parseColor(hexInput.value) : (
            normalizeColorValue(hexInput.value, false) ? parseColor(hexInput.value) : undefined
        );
        if (confirmBtn) {
            confirmBtn.disabled = parsed === undefined;
        }
        if (parsed) {
            currentHex = colorToHexRgb(hexInput.value, currentHex);
            currentAlpha = alphaEnabled ? colorToAlpha(hexInput.value, 1) : 1;
            if (pickerInput && pickerInput.value !== currentHex) {
                pickerInput.value = currentHex;
            }
            if (alphaInput) {
                alphaInput.value = String(currentAlpha);
            }
            if (alphaPctEl) {
                alphaPctEl.textContent = `${Math.round(currentAlpha * 100)}%`;
            }
            const formatted = currentFormatted();
            syncSwatch(formatted);
            emitPreview(formatted);
        }
    });

    const doConfirm = (): void => {
        const rawCandidate = hexInput?.value ?? currentFormatted();
        const parsed = alphaEnabled ?
            parseColor(rawCandidate) :
            (normalizeColorValue(rawCandidate, false) ? parseColor(rawCandidate) : undefined);
        if (!parsed) {
            return;
        }
        const value = toBridgeColorValue(rawCandidate, alphaEnabled, format, options.omitOpaqueAlpha);
        finish({type: "confirm", value, changed: value.formatted !== initial.formatted});
        dialog.destroy();
    };

    hexInput?.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.isComposing) {
            event.preventDefault();
            doConfirm();
        }
    });
    confirmBtn?.addEventListener("click", doConfirm);
    cancelBtn?.addEventListener("click", () => {
        finish({type: "cancel", reason: "cancel"});
        dialog.destroy();
    });

    return {
        result,
        destroy: () => {
            finish({type: "cancel", reason: "destroy"});
            dialog.destroy();
        },
    };
};
