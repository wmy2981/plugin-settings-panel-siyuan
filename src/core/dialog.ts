/**
 * 跨窗口弹窗（modal）统一路由入口。
 *
 * 在思源 Electron 独立设置窗口模式下，设置面板的 DOM 挂载在独立窗口的 `Document` 中，
 * 但动作行按钮的 `onClick` 回调运行在主窗口的 JS 上下文。直接调用主窗口的
 * `new Dialog` / `confirm` / `openMobileSheetDialog` / `openInputDialog` 会把弹窗弹到主窗口。
 *
 * 本模块按目标文档/对话框自动路由：
 * 1. 目标就是当前主窗口（或未指定目标）：直接调用原生 `siyuan` API；
 * 2. 目标窗口已登记桥接（`registerSettingsWindowBridge` / `registerWindowShowMessage`）：
 *    调用目标窗口自身的原生 `siyuan` API；
 * 3. 目标窗口尚未登记桥接：优先提取目标窗口中已有弹窗原型链上的原生 `Dialog` 构造器，
 *    仍不可用时在目标文档 `body` 上构造原生风格 `.b3-dialog` 降级弹窗，确保绝不误弹到主窗口。
 */
import * as siyuanApi from "siyuan";
import type {
    Dialog,
    openInputDialog as OpenInputDialogFn,
    openMobileSheetDialog as OpenMobileSheetDialogFn,
} from "siyuan";
import {isMobileFrontend} from "./frontend";
import {showMessageInDocument} from "./message";
import {
    DIALOG_BRIDGE,
    type BridgeWindow,
    type ConfirmDialogOptions,
    type DialogOptions,
    type InputDialogOptions,
    type MobileSheetDialogOptions,
} from "./window-bridge";

const resolveNativeMobileSheet = (): typeof OpenMobileSheetDialogFn | undefined => {
    const fn = (siyuanApi as {openMobileSheetDialog?: unknown;}).openMobileSheetDialog;
    return typeof fn === "function" ? (fn as typeof OpenMobileSheetDialogFn) : undefined;
};

const resolveNativeInputDialog = (): typeof OpenInputDialogFn | undefined => {
    const fn = (siyuanApi as {openInputDialog?: unknown;}).openInputDialog;
    return typeof fn === "function" ? (fn as typeof OpenInputDialogFn) : undefined;
};

const resolveNativeConfirm = (): ((...args: unknown[]) => unknown) | undefined => {
    const fn = (siyuanApi as {confirm?: unknown;}).confirm;
    return typeof fn === "function" ? (fn as (...args: unknown[]) => unknown) : undefined;
};

const stripMobileSheet = (options: MobileSheetDialogOptions): DialogOptions => {
    const {mobileSheet: _mobileSheet, ...rest} = options;
    return rest;
};

const openMainMobileSheetOrDialog = (options: MobileSheetDialogOptions): Dialog => {
    const nativeSheet = resolveNativeMobileSheet();
    if (nativeSheet) {
        try {
            return nativeSheet(options);
        } catch {
            // 宿主 API 不支持或异常时自动回退至普通 Dialog
        }
    }
    return new siyuanApi.Dialog(stripMobileSheet(options));
};

export type DialogTarget = Dialog | Document | Element | null | undefined;

const fallbackDialogStacks = new WeakMap<Document, Dialog[]>();
const ALLOWED_TEXTAREA_RESIZE = new Set(["none", "both", "horizontal", "vertical"]);

const isTopFallbackDialog = (doc: Document, dialog: Dialog): boolean => {
    const stack = fallbackDialogStacks.get(doc);
    return !stack || stack.length === 0 || stack[stack.length - 1] === dialog;
};

export type {
    ConfirmDialogOptions,
    DialogOptions,
    InputDialogOptions,
    MobileSheetDialogOptions,
};

type DialogConstructor = new (options: DialogOptions) => Dialog;
type DialogDestroyOptions = Parameters<Dialog["destroy"]>[0];

interface SiYuanRuntime {
    dialogs?: unknown[];
    zIndex?: number;
    languages?: Record<string, string>;
}

const escapeHtml = (value: string): string =>
    value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const isDocumentLike = (value: unknown): value is Document =>
    typeof value === "object" &&
    value !== null &&
    (value as {nodeType?: unknown;}).nodeType === 9 &&
    typeof (value as {createElement?: unknown;}).createElement === "function";

const isElementLike = (value: unknown): value is Element =>
    typeof value === "object" &&
    value !== null &&
    (value as {nodeType?: unknown;}).nodeType === 1 &&
    "ownerDocument" in value;

const isDialogLike = (value: unknown): value is Dialog =>
    typeof value === "object" &&
    value !== null &&
    isElementLike((value as {element?: unknown;}).element);

const resolveTarget = (
    target: DialogTarget,
): {doc: Document | undefined; hostDialog: Dialog | undefined;} => {
    if (isDialogLike(target)) {
        return {
            doc: target.element.ownerDocument,
            hostDialog: target,
        };
    }
    if (isDocumentLike(target)) {
        return {
            doc: target,
            hostDialog: undefined,
        };
    }
    if (isElementLike(target)) {
        return {
            doc: target.ownerDocument ?? undefined,
            hostDialog: undefined,
        };
    }
    return {
        doc: undefined,
        hostDialog: undefined,
    };
};

const isMainDocument = (targetDoc: Document | undefined): boolean =>
    !targetDoc || (typeof document !== "undefined" && targetDoc === document);

const targetWindowOf = (targetDoc: Document): BridgeWindow | null =>
    targetDoc.defaultView as BridgeWindow | null;

const runtimeOf = (win: unknown): SiYuanRuntime | undefined =>
    (win as {siyuan?: SiYuanRuntime;} | null | undefined)?.siyuan;

const hostLanguage = (targetDoc: Document, key: string, fallback: string): string => {
    const targetLangs = runtimeOf(targetWindowOf(targetDoc))?.languages;
    if (targetLangs && typeof targetLangs[key] === "string" && targetLangs[key]) {
        return targetLangs[key];
    }
    const mainLangs = typeof window !== "undefined" ? runtimeOf(window)?.languages : undefined;
    if (mainLangs && typeof mainLangs[key] === "string" && mainLangs[key]) {
        return mainLangs[key];
    }
    return fallback;
};

const resolveDialogCtorFromInstance = (
    instance: unknown,
    targetWin: Window | null,
): DialogConstructor | undefined => {
    if (!instance || typeof instance !== "object") {
        return undefined;
    }
    const remoteObjectProto = (targetWin as unknown as {Object?: {prototype?: object;};} | null)?.Object?.prototype;
    let proto: object | null = Object.getPrototypeOf(instance);
    let candidate: DialogConstructor | undefined;
    while (proto && proto !== Object.prototype && proto !== remoteObjectProto) {
        const ctor = (proto as {constructor?: unknown;}).constructor;
        const hasDestroy = typeof (proto as {destroy?: unknown;}).destroy === "function";
        if (typeof ctor === "function" && hasDestroy && ctor !== siyuanApi.Dialog) {
            candidate = ctor as DialogConstructor;
        }
        proto = Object.getPrototypeOf(proto);
    }
    return candidate;
};

const resolveTargetDialogCtor = (
    targetDoc: Document,
    hostDialog: Dialog | undefined,
): DialogConstructor | undefined => {
    const targetWin = targetWindowOf(targetDoc);
    const fromHost = resolveDialogCtorFromInstance(hostDialog, targetWin);
    if (fromHost) {
        return fromHost;
    }
    const dialogs = runtimeOf(targetWin)?.dialogs;
    if (Array.isArray(dialogs)) {
        for (const item of dialogs) {
            const ctor = resolveDialogCtorFromInstance(item, targetWin);
            if (ctor) {
                return ctor;
            }
        }
    }
    return undefined;
};

const createFallbackDialogInDocument = (
    targetDoc: Document,
    options: DialogOptions,
): Dialog => {
    const targetWin = targetWindowOf(targetDoc);
    const root = targetDoc.createElement("div");
    root.className = "b3-dialog--open";

    const dialogEl = targetDoc.createElement("div");
    dialogEl.className = "b3-dialog";
    const targetRuntime = runtimeOf(targetWin);
    if (targetRuntime && typeof targetRuntime.zIndex === "number") {
        dialogEl.style.zIndex = String(++targetRuntime.zIndex);
    } else {
        dialogEl.style.zIndex = "999999";
    }

    const scrim = targetDoc.createElement("div");
    scrim.className = "b3-dialog__scrim";
    if (options.transparent) {
        scrim.style.backgroundColor = "transparent";
    }

    const container = targetDoc.createElement("div");
    container.className = options.containerClassName ?
        `b3-dialog__container ${options.containerClassName}` :
        "b3-dialog__container";
    if (options.width) {
        container.style.width = options.width;
    }
    if (options.height) {
        container.style.height = options.height;
    }

    let destroyed = false;
    const onKeyDown = (event: KeyboardEvent) => {
        if (
            destroyed ||
            options.disableClose ||
            event.isComposing ||
            event.repeat ||
            event.key !== "Escape" ||
            !isTopFallbackDialog(targetDoc, dialog)
        ) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        dialog.destroy();
    };

    const dialog: Dialog = {
        element: root,
        editors: {},
        data: undefined,
        resize() {
            if (options.resizeCallback && container.style.maxWidth !== "none") {
                options.resizeCallback("l");
            }
        },
        destroy(closeOptions?: DialogDestroyOptions) {
            if (destroyed || options.beforeClose?.() === false) {
                return;
            }
            destroyed = true;
            const stack = fallbackDialogStacks.get(targetDoc);
            if (stack) {
                const index = stack.lastIndexOf(dialog);
                if (index >= 0) {
                    stack.splice(index, 1);
                }
                if (stack.length === 0) {
                    fallbackDialogStacks.delete(targetDoc);
                }
            }
            targetDoc.removeEventListener("keydown", onKeyDown, true);
            root.classList.remove("b3-dialog--open");
            root.remove();
            options.destroyCallback?.(closeOptions);
        },
        bindInput(
            inputElement: HTMLInputElement | HTMLTextAreaElement,
            enterEvent?: () => void,
            bindEnter = true,
        ) {
            inputElement.focus();
            inputElement.addEventListener("keydown", (rawEvent: Event) => {
                const event = rawEvent as KeyboardEvent;
                if (event.isComposing) {
                    event.preventDefault();
                    return;
                }
                if (event.key === "Escape" && !event.repeat) {
                    if (options.disableClose || !isTopFallbackDialog(targetDoc, dialog)) {
                        return;
                    }
                    dialog.destroy();
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
                if (
                    !event.shiftKey &&
                    !event.ctrlKey &&
                    !event.metaKey &&
                    !event.altKey &&
                    event.key === "Enter" &&
                    enterEvent &&
                    bindEnter &&
                    !event.repeat
                ) {
                    enterEvent();
                    event.preventDefault();
                    event.stopPropagation();
                }
            });
        },
    };

    if (!options.hideCloseIcon) {
        const closeBtn = targetDoc.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "b3-dialog__close";
        closeBtn.setAttribute("aria-label", hostLanguage(targetDoc, "close", "Close"));
        const svg = targetDoc.createElementNS("http://www.w3.org/2000/svg", "svg");
        const use = targetDoc.createElementNS("http://www.w3.org/2000/svg", "use");
        use.setAttribute("xlink:href", "#iconCloseRound");
        svg.append(use);
        closeBtn.append(svg);
        closeBtn.addEventListener("click", () => {
            dialog.destroy();
        });
        container.append(closeBtn);
    }

    if (options.title) {
        const header = targetDoc.createElement("div");
        header.className = "b3-dialog__header";
        header.textContent = options.title;
        container.append(header);
    }

    const body = targetDoc.createElement("div");
    body.className = "b3-dialog__body";
    body.innerHTML = options.content;
    container.append(body);

    if (!options.disableClose) {
        scrim.addEventListener("click", () => {
            dialog.destroy();
        });
    }

    dialogEl.append(scrim, container);
    root.append(dialogEl);
    targetDoc.body.append(root);
    const stack = fallbackDialogStacks.get(targetDoc) ?? [];
    stack.push(dialog);
    fallbackDialogStacks.set(targetDoc, stack);
    targetDoc.addEventListener("keydown", onKeyDown, true);

    return dialog;
};

const openRawDialogInTarget = (
    targetDoc: Document,
    hostDialog: Dialog | undefined,
    options: DialogOptions,
): Dialog => {
    const targetWin = targetWindowOf(targetDoc);
    const mobile = isMobileFrontend();
    if (mobile) {
        const bridgedSheet = targetWin?.[DIALOG_BRIDGE]?.openMobileSheetDialog;
        if (typeof bridgedSheet === "function") {
            try {
                return bridgedSheet(options);
            } catch {
                // 桥接不支持时继续尝试原生抽屉或回退 Dialog
            }
        }
        if (isMainDocument(targetDoc)) {
            return openMainMobileSheetOrDialog(options);
        }
    }
    const bridged = targetWin?.[DIALOG_BRIDGE]?.openDialog;
    if (typeof bridged === "function") {
        return bridged(options);
    }
    const TargetDialog = resolveTargetDialogCtor(targetDoc, hostDialog);
    if (TargetDialog) {
        return new TargetDialog(options);
    }
    if (isMainDocument(targetDoc)) {
        return mobile ?
            openMainMobileSheetOrDialog(options) :
            new siyuanApi.Dialog(options);
    }
    if (targetDoc.body) {
        return createFallbackDialogInDocument(targetDoc, options);
    }
    return new siyuanApi.Dialog(options);
};

const openConfirmFallback = (
    targetDoc: Document,
    hostDialog: Dialog | undefined,
    options: ConfirmDialogOptions,
): Dialog => {
    const isDelete = options.isDelete === true;
    const cancelText = options.cancelLabel || hostLanguage(targetDoc, "cancel", "Cancel");
    const confirmText = options.confirmLabel ||
        hostLanguage(targetDoc, isDelete ? "delete" : "confirm", isDelete ? "Delete" : "Confirm");
    const failText = hostLanguage(targetDoc, "confirmActionFailed", "Action failed");
    const previousActive = targetDoc.activeElement as HTMLElement | null;

    let handled = false;
    let pending = false;
    let destroyed = false;

    const handleCancel = () => {
        if (handled) {
            return;
        }
        handled = true;
        options.cancel?.(dialog);
    };

    const dialog = openRawDialogInTarget(targetDoc, hostDialog, {
        title: options.title,
        content: `<div class="b3-dialog__content">
    <div class="ft__breakword">${escapeHtml(options.text)}</div>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel" id="cancelDialogConfirmBtn">${escapeHtml(cancelText)}</button><div class="fn__space"></div>
    <button class="b3-button ${isDelete ? "b3-button--remove" : "b3-button--text"}" id="confirmDialogConfirmBtn">${escapeHtml(confirmText)}</button>
</div>`,
        width: isMobileFrontend() ? "92vw" : "520px",
        beforeClose: () => !pending,
        destroyCallback: () => {
            destroyed = true;
            handleCancel();
            if (!previousActive?.isConnected) {
                return;
            }
            const active = targetDoc.activeElement as HTMLElement | null;
            if (!active || active === targetDoc.body) {
                previousActive.focus({preventScroll: true});
            }
        },
    });

    const runConfirm = async (): Promise<boolean> => {
        if (!options.confirm) {
            return true;
        }
        const buttons = Array.from(dialog.element.querySelectorAll<HTMLButtonElement>("button"))
            .filter((button) => !button.disabled);
        buttons.forEach((button) => {
            button.disabled = true;
        });
        let success = false;
        try {
            success = await options.confirm(dialog) !== false;
        } catch {
            showMessageInDocument(targetDoc, failText, 6000, "error");
        } finally {
            buttons.forEach((button) => {
                if (button.isConnected) {
                    button.disabled = false;
                }
            });
        }
        return success;
    };

    if (options.extraAction) {
        const confirmBtn = dialog.element.querySelector("#confirmDialogConfirmBtn");
        if (confirmBtn) {
            const extraBtn = targetDoc.createElement("button");
            extraBtn.className = "b3-button b3-button--text";
            extraBtn.id = "extraDialogConfirmBtn";
            extraBtn.textContent = options.extraAction.label;
            const space = targetDoc.createElement("div");
            space.className = "fn__space";
            confirmBtn.before(extraBtn, space);
        }
    }

    dialog.element.addEventListener("click", (event) => {
        if (pending || destroyed) {
            return;
        }
        let target = event.target as HTMLElement | null;
        const isDispatch = typeof event.detail === "string";
        while ((target && target !== dialog.element) || isDispatch) {
            if (target?.id === "cancelDialogConfirmBtn" || (isDispatch && event.detail === "Escape")) {
                handleCancel();
                dialog.destroy();
                break;
            }
            if (target?.id === "extraDialogConfirmBtn") {
                handled = true;
                options.extraAction?.callback();
                dialog.destroy();
                break;
            }
            if (target?.id === "confirmDialogConfirmBtn" || (isDispatch && event.detail === "Enter")) {
                pending = true;
                void runConfirm().then((success) => {
                    pending = false;
                    if (!success || destroyed) {
                        return;
                    }
                    handled = true;
                    dialog.destroy();
                });
                break;
            }
            if (!target) {
                break;
            }
            target = target.parentElement;
        }
    });

    dialog.element.querySelector<HTMLButtonElement>("#confirmDialogConfirmBtn")?.focus({preventScroll: true});
    return dialog;
};

const openInputFallback = (
    targetDoc: Document,
    hostDialog: Dialog | undefined,
    options: InputDialogOptions,
): Dialog => {
    const cancelText = hostLanguage(targetDoc, "cancel", "Cancel");
    const confirmText = options.confirmText || hostLanguage(targetDoc, "confirm", "Confirm");
    const safeResize = options.resize && ALLOWED_TEXTAREA_RESIZE.has(options.resize) ? options.resize : "none";
    const inputHTML = options.multiline ?
        `<textarea spellcheck="false" class="b3-text-field fn__block" style="resize:${safeResize};${
            safeResize === "vertical" ? "min-height:28px;max-height:min(480px, 50vh)" : ""
        }" data-dialog-input></textarea>` :
        `<input spellcheck="false" class="b3-text-field fn__block" value="" data-dialog-input>`;

    const actionsHTML = (position: "beforeCancel" | "beforeConfirm" | "afterConfirm") =>
        (options.actions || [])
            .map((action, index) => (action.position || "beforeConfirm") === position ?
                `<button class="b3-button b3-button--${action.danger ? "remove" : "text"}" data-input-action="${index}">${
                    escapeHtml(action.text)
                }</button>` :
                "")
            .filter(Boolean)
            .join('<div class="fn__space"></div>');

    const actionHTML = [
        actionsHTML("beforeCancel"),
        `<button class="b3-button b3-button--cancel" data-input-cancel>${escapeHtml(cancelText)}</button>`,
        actionsHTML("beforeConfirm"),
        `<button class="b3-button b3-button--text" data-input-confirm>${escapeHtml(confirmText)}</button>`,
        actionsHTML("afterConfirm"),
    ].filter(Boolean).join('<div class="fn__space"></div>');

    const dialog = openRawDialogInTarget(targetDoc, hostDialog, {
        title: options.title,
        positionId: options.positionId,
        content: `<div class="b3-dialog__content">${options.prefixContent || ""}${
            options.label ?
                `<label>${escapeHtml(options.label)}<div class="fn__hr"></div>${inputHTML}</label>` :
                inputHTML
        }${options.description ? `<div class="b3-label__text">${options.description}</div>` : ""}${
            options.extraContent || ""
        }</div>
<div class="b3-dialog__action">
    ${actionHTML}
</div>`,
        width: options.width || (isMobileFrontend() ? "92vw" : "520px"),
        destroyCallback: options.destroyCallback,
    });

    const inputElement = dialog.element.querySelector<HTMLInputElement | HTMLTextAreaElement>("[data-dialog-input]");
    const cancelElement = dialog.element.querySelector<HTMLButtonElement>("[data-input-cancel]");
    const confirmElement = dialog.element.querySelector<HTMLButtonElement>("[data-input-confirm]");

    if (inputElement) {
        // 跨窗口环境下禁止使用 `instanceof HTMLInputElement`，按 tagName 判定
        if (inputElement.tagName === "INPUT") {
            const input = inputElement as HTMLInputElement;
            if (options.type !== undefined) {
                input.type = options.type;
            }
            if (options.min !== undefined) {
                input.min = options.min;
            }
            if (options.max !== undefined) {
                input.max = options.max;
            }
            if (options.step !== undefined) {
                input.step = options.step;
            }
        }
        if (options.placeholder !== undefined) {
            inputElement.placeholder = options.placeholder;
        }
        inputElement.value = options.value;
        if (options.maxLength !== undefined) {
            inputElement.maxLength = options.maxLength;
        }
    }

    cancelElement?.addEventListener("click", () => {
        dialog.destroy();
    });

    let pending = false;
    confirmElement?.addEventListener("click", () => {
        if (!inputElement || confirmElement.disabled || pending) {
            return;
        }
        const value = inputElement.value;
        if (options.awaitConfirm && options.mobileSheet) {
            pending = true;
            confirmElement.disabled = true;
            void Promise.resolve(options.onConfirm(value, dialog))
                .then((result) => {
                    if (result === true) {
                        dialog.destroy();
                    }
                })
                .catch(() => {
                    showMessageInDocument(
                        targetDoc,
                        hostLanguage(targetDoc, "confirmActionFailed", "Action failed"),
                        6000,
                        "error",
                    );
                })
                .finally(() => {
                    pending = false;
                    if (confirmElement.isConnected) {
                        confirmElement.disabled = false;
                    }
                });
            return;
        }
        options.onConfirm(value, dialog);
    });

    dialog.element.querySelectorAll<HTMLButtonElement>("[data-input-action]").forEach((button) => {
        button.addEventListener("click", () => {
            const index = Number(button.dataset.inputAction);
            const action = options.actions?.[index];
            if (action && inputElement) {
                action.onClick(inputElement.value, dialog);
            }
        });
    });

    if (inputElement) {
        if (options.bindInput !== false) {
            dialog.bindInput(inputElement, () => {
                confirmElement?.click();
            });
        } else {
            inputElement.focus();
        }
        if (!options.multiline && "select" in inputElement) {
            inputElement.select();
        }
    }

    return dialog;
};

/** 在指定文档或对话框所属窗口中打开自定义 `Dialog`；移动端自动优先走思源原生底部抽屉 API，不支持时回退 `new Dialog`。 */
export const openDialogInDocument = (
    target: DialogTarget,
    options: DialogOptions,
): Dialog => {
    const {doc, hostDialog} = resolveTarget(target);
    if (isMainDocument(doc)) {
        if (isMobileFrontend()) {
            return openMainMobileSheetOrDialog(options);
        }
        return new siyuanApi.Dialog(options);
    }
    return openRawDialogInTarget(doc as Document, hostDialog, options);
};

/** 在指定文档或对话框所属窗口中打开自适应底部抽屉/对话框；未指定或即为主窗口时优先走原生 `openMobileSheetDialog`，不支持时自动回退 `Dialog`。 */
export const openMobileSheetDialogInDocument = (
    target: DialogTarget,
    options: MobileSheetDialogOptions,
): Dialog => {
    const {doc, hostDialog} = resolveTarget(target);
    if (isMainDocument(doc)) {
        return openMainMobileSheetOrDialog(options);
    }
    const targetDoc = doc as Document;
    const bridged = targetWindowOf(targetDoc)?.[DIALOG_BRIDGE]?.openMobileSheetDialog;
    if (typeof bridged === "function") {
        try {
            return bridged(options);
        } catch {
            // 桥接不支持时回退目标窗口 Dialog
        }
    }
    return openRawDialogInTarget(targetDoc, hostDialog, stripMobileSheet(options));
};

/** 在指定文档或对话框所属窗口中打开单输入框对话框；移动端默认启用原生底部抽屉，宿主不支持时自动回退 `Dialog`。 */
export const openInputDialogInDocument = (
    target: DialogTarget,
    options: InputDialogOptions,
): Dialog => {
    const {doc, hostDialog} = resolveTarget(target);
    if (isMainDocument(doc)) {
        const nativeInput = resolveNativeInputDialog();
        if (nativeInput) {
            const hasSheet = Boolean(resolveNativeMobileSheet());
            const resolvedOptions = isMobileFrontend() && hasSheet && options.mobileSheet === undefined ?
                ({...options, mobileSheet: true} as InputDialogOptions) :
                options;
            try {
                return nativeInput(resolvedOptions);
            } catch {
                // 旧版宿主或异常时自动回退 Dialog 输入框
            }
        }
        return openInputFallback(doc ?? document, undefined, options);
    }
    const targetDoc = doc as Document;
    const bridged = targetWindowOf(targetDoc)?.[DIALOG_BRIDGE]?.openInputDialog;
    if (typeof bridged === "function") {
        try {
            return bridged(options);
        } catch {
            // ignore bridge failure and fallback
        }
    }
    return openInputFallback(targetDoc, hostDialog, options);
};

/** 在指定文档或对话框所属窗口中打开确认框；移动端优先启用原生底部抽屉，不支持时自动回退 `Dialog`。 */
export function confirmInDocument(target: DialogTarget, options: ConfirmDialogOptions): Dialog;
export function confirmInDocument(
    target: DialogTarget,
    title: string,
    text: string,
    confirmCallback?: (dialog?: Dialog) => void,
    cancelCallback?: (dialog: Dialog) => void,
    isDelete?: boolean,
    extraAction?: {label: string; callback: () => void;},
    confirmLabel?: string,
): void;
export function confirmInDocument(
    target: DialogTarget,
    optionsOrTitle: ConfirmDialogOptions | string,
    text?: string,
    confirmCallback?: (dialog?: Dialog) => void,
    cancelCallback?: (dialog: Dialog) => void,
    isDelete?: boolean,
    extraAction?: {label: string; callback: () => void;},
    confirmLabel?: string,
): Dialog | void {
    const {doc, hostDialog} = resolveTarget(target);
    if (isMainDocument(doc)) {
        const nativeConfirm = resolveNativeConfirm();
        const hasSheet = Boolean(resolveNativeMobileSheet());
        if (typeof optionsOrTitle === "string") {
            if (nativeConfirm) {
                if (isMobileFrontend() && hasSheet) {
                    try {
                        nativeConfirm({
                            title: optionsOrTitle,
                            text: text ?? "",
                            confirm: confirmCallback,
                            cancel: cancelCallback,
                            isDelete,
                            extraAction,
                            confirmLabel,
                            mobileSheet: true,
                        });
                        return;
                    } catch {
                        // 回退到传统位置参数调用
                    }
                }
                try {
                    nativeConfirm(
                        optionsOrTitle,
                        text ?? "",
                        confirmCallback,
                        cancelCallback,
                        isDelete,
                        extraAction,
                        confirmLabel,
                    );
                    return;
                } catch {
                    // 回退至 Dialog 确认框
                }
            }
            openConfirmFallback(doc ?? document, undefined, {
                title: optionsOrTitle,
                text: text ?? "",
                confirm: confirmCallback,
                cancel: cancelCallback,
                isDelete,
                extraAction,
                confirmLabel,
            });
            return;
        }
        if (nativeConfirm && hasSheet) {
            const resolvedOptions = isMobileFrontend() && optionsOrTitle.mobileSheet === undefined ?
                {...optionsOrTitle, mobileSheet: true} :
                optionsOrTitle;
            try {
                return nativeConfirm(resolvedOptions) as Dialog;
            } catch {
                // 回退至 Dialog 确认框
            }
        }
        return openConfirmFallback(doc ?? document, undefined, optionsOrTitle);
    }
    const targetDoc = doc as Document;
    const bridged = targetWindowOf(targetDoc)?.[DIALOG_BRIDGE]?.confirm;
    if (typeof bridged === "function") {
        if (typeof optionsOrTitle === "string") {
            bridged(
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
        return bridged(optionsOrTitle);
    }
    if (typeof optionsOrTitle === "string") {
        openConfirmFallback(targetDoc, hostDialog, {
            title: optionsOrTitle,
            text: text ?? "",
            confirm: confirmCallback,
            cancel: cancelCallback,
            isDelete,
            extraAction,
            confirmLabel,
        });
        return;
    }
    return openConfirmFallback(targetDoc, hostDialog, optionsOrTitle);
}
