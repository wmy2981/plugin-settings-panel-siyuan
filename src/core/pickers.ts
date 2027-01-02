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
import {openMobileSheetDialogInDocument} from "./dialog";
import {isMobileFrontend} from "./frontend";
import {escapeHtml} from "./rich-text";
import {normalizeColorValue} from "./store";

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
    ownerPlugin: Plugin;
    ownerElement: HTMLElement;
    onPreview?: (value: IColorValue) => void;
    onPreviewEnd?: () => void;
    labels: {
        title: string;
        cancel: string;
        confirm: string;
    };
}

const resolveNativeColorPicker = (): ((options: IColorPickerOptions) => IColorPickerHandle) | undefined => {
    const candidate = (siyuanApi as {openColorPicker?: unknown;}).openColorPicker;
    return typeof candidate === "function" ?
        (candidate as (options: IColorPickerOptions) => IColorPickerHandle) :
        undefined;
};

const hexToColorValue = (hex: string): IColorValue => {
    const clean = normalizeColorValue(hex, false) ?? "#3575f0";
    return {
        hex: clean,
        rgb: {
            r: Number.parseInt(clean.slice(1, 3), 16),
            g: Number.parseInt(clean.slice(3, 5), 16),
            b: Number.parseInt(clean.slice(5, 7), 16),
        },
    };
};

/** 打开思源原生颜色选择器；若旧版宿主无此 API，则自动降级为原生对话框内的取色器 + HEX 输入。 */
export const openColorPickerBridge = (options: ColorPickerBridgeOptions): IColorPickerHandle => {
    const initial = hexToColorValue(options.value);
    const nativeOpen = resolveNativeColorPicker();
    if (nativeOpen) {
        try {
            return nativeOpen({
                value: initial.hex,
                title: options.title,
                ownerPlugin: options.ownerPlugin,
                ownerElement: options.ownerElement,
                onPreview: options.onPreview,
                onPreviewEnd: options.onPreviewEnd,
            });
        } catch {
            // 宿主 API 在旧版或异常环境下不可用时自动降级
        }
    }

    let settled = false;
    let previewEnded = false;
    let resolveResult: (result: TColorPickerResult) => void = () => undefined;
    const result = new Promise<TColorPickerResult>((resolve) => {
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
    const finish = (outcome: TColorPickerResult): void => {
        if (settled) {
            return;
        }
        settled = true;
        endPreviewOnce();
        resolveResult(outcome);
    };

    const dialog = openMobileSheetDialogInDocument(options.ownerElement, {
        title: options.title || options.labels.title,
        width: "360px",
        content: `<div class="b3-dialog__content color-picker">
    <div class="color-picker__preview">
        <input type="color" data-psp-color-fb-picker="1" value="${escapeHtml(initial.hex)}" aria-label="${
            escapeHtml(options.title || options.labels.title)
        }"/>
        <input class="b3-text-field fn__flex-1" type="text" data-psp-color-fb-hex="1" spellcheck="false" value="${
            escapeHtml(initial.hex)
        }" placeholder="#3575f0"/>
    </div>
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
    const confirmBtn = dialog.element.querySelector<HTMLButtonElement>("[data-psp-color-fb-confirm]");
    const cancelBtn = dialog.element.querySelector<HTMLButtonElement>("[data-psp-color-fb-cancel]");

    const emitPreview = (hex: string): void => {
        try {
            options.onPreview?.(hexToColorValue(hex));
        } catch {
            // ignore preview callback error
        }
    };

    pickerInput?.addEventListener("input", () => {
        const normalized = normalizeColorValue(pickerInput.value, false);
        if (!normalized) {
            return;
        }
        if (hexInput && hexInput.value !== normalized) {
            hexInput.value = normalized;
        }
        if (confirmBtn) {
            confirmBtn.disabled = false;
        }
        emitPreview(normalized);
    });

    hexInput?.addEventListener("input", () => {
        const normalized = normalizeColorValue(hexInput.value, false);
        if (confirmBtn) {
            confirmBtn.disabled = normalized === undefined;
        }
        if (normalized) {
            if (pickerInput && pickerInput.value !== normalized) {
                pickerInput.value = normalized;
            }
            emitPreview(normalized);
        }
    });

    const doConfirm = (): void => {
        const normalized = normalizeColorValue(hexInput?.value ?? pickerInput?.value, false);
        if (!normalized) {
            return;
        }
        const value = hexToColorValue(normalized);
        finish({type: "confirm", value, changed: value.hex !== initial.hex});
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
