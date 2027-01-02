/**
 * 独立设置窗口跨窗口桥接注册中心（toast + 弹窗）。
 *
 * 思源 Electron 独立设置窗口拥有独立的 `window`、`document` 与 `siyuan` 运行时模块。
 * 插件在 `plugin.json` 中声明 `settingsWindow: true` 并在 `onload()` 注册桥接后，
 * 主窗口的设置面板即可通过 `Symbol.for` 将 toast 与各类 modal 直接路由到独立设置窗口自身。
 */
import * as siyuanApi from "siyuan";
import type {
    confirm as siyuanConfirm,
    Dialog,
    MobileSheetOptions,
    openInputDialog,
    openMobileSheetDialog,
} from "siyuan";
import {isMobileFrontend} from "./frontend";

export type {MobileSheetOptions};

export type MessageType = "info" | "error";

export type ShowMessageFn = (text: string, timeout?: number, type?: MessageType) => void;

export type DialogOptions = ConstructorParameters<typeof Dialog>[0];
export type MobileSheetDialogOptions = Parameters<typeof openMobileSheetDialog>[0];
export type InputDialogOptions = Parameters<typeof openInputDialog>[0];

export interface ConfirmDialogOptions {
    title: string;
    text: string;
    confirm?: (dialog?: Dialog) => boolean | void | Promise<boolean | void>;
    cancel?: (dialog: Dialog) => void;
    isDelete?: boolean;
    extraAction?: {label: string; callback: () => void;};
    confirmLabel?: string;
    cancelLabel?: string;
    mobileSheet?: boolean | MobileSheetOptions;
}

export interface WindowDialogBridge {
    openDialog?: (options: DialogOptions) => Dialog;
    openMobileSheetDialog?: (options: MobileSheetDialogOptions) => Dialog;
    openInputDialog?: (options: InputDialogOptions) => Dialog;
    confirm?: typeof siyuanConfirm;
}

export const SHOW_MESSAGE_BRIDGE = Symbol.for("plugin-settings-panel-siyuan:showMessage");
export const DIALOG_BRIDGE = Symbol.for("plugin-settings-panel-siyuan:dialogBridge");

export interface BridgeWindow extends Window {
    [SHOW_MESSAGE_BRIDGE]?: ShowMessageFn;
    [DIALOG_BRIDGE]?: WindowDialogBridge;
}

let showMessageRefCount = 0;
let registeredShowMessage: ShowMessageFn | undefined;

let dialogRefCount = 0;
let registeredDialogBridge: WindowDialogBridge | undefined;

const registerShowMessageOnly = (): void => {
    if (typeof window === "undefined") {
        return;
    }
    showMessageRefCount++;
    if (!registeredShowMessage) {
        const bridge: ShowMessageFn = (text, timeout, type) => {
            if (typeof siyuanApi.showMessage === "function") {
                siyuanApi.showMessage(text, timeout, type);
            }
        };
        registeredShowMessage = bridge;
    }
    (window as BridgeWindow)[SHOW_MESSAGE_BRIDGE] = registeredShowMessage;
};

const unregisterShowMessageOnly = (): void => {
    if (typeof window === "undefined" || showMessageRefCount === 0) {
        return;
    }
    showMessageRefCount--;
    if (showMessageRefCount > 0 || !registeredShowMessage) {
        return;
    }
    const target = window as BridgeWindow;
    if (target[SHOW_MESSAGE_BRIDGE] === registeredShowMessage) {
        delete target[SHOW_MESSAGE_BRIDGE];
    }
    registeredShowMessage = undefined;
};

/**
 * 在当前窗口登记原生弹窗（`Dialog`、`confirm`、`openMobileSheetDialog`、`openInputDialog`）桥接，
 * 供主窗口的设置面板在独立设置窗口模式下直接将 modal 弹出到目标窗口。
 */
export const registerWindowDialogBridge = (): void => {
    if (typeof window === "undefined") {
        return;
    }
    dialogRefCount++;
    if (!registeredDialogBridge) {
        const bridge: WindowDialogBridge = {};
        if (typeof siyuanApi.Dialog === "function") {
            bridge.openDialog = (options) => {
                if (isMobileFrontend()) {
                    const sheetFn = (siyuanApi as {openMobileSheetDialog?: typeof openMobileSheetDialog;}).openMobileSheetDialog;
                    if (typeof sheetFn === "function") {
                        try {
                            return sheetFn(options);
                        } catch {
                            // 宿主抽屉 API 不支持或异常时回退 Dialog
                        }
                    }
                }
                return new siyuanApi.Dialog(options);
            };
        }
        if (typeof (siyuanApi as {openMobileSheetDialog?: unknown;}).openMobileSheetDialog === "function") {
            bridge.openMobileSheetDialog = (options) => siyuanApi.openMobileSheetDialog(options);
        }
        if (typeof (siyuanApi as {openInputDialog?: unknown;}).openInputDialog === "function") {
            bridge.openInputDialog = (options) => siyuanApi.openInputDialog(options);
        }
        if (typeof (siyuanApi as {confirm?: unknown;}).confirm === "function") {
            bridge.confirm = siyuanApi.confirm;
        }
        registeredDialogBridge = bridge;
    }
    (window as BridgeWindow)[DIALOG_BRIDGE] = registeredDialogBridge;
};

/** 卸载时撤掉当前窗口登记的原生弹窗桥接。 */
export const unregisterWindowDialogBridge = (): void => {
    if (typeof window === "undefined" || dialogRefCount === 0) {
        return;
    }
    dialogRefCount--;
    if (dialogRefCount > 0 || !registeredDialogBridge) {
        return;
    }
    const target = window as BridgeWindow;
    if (target[DIALOG_BRIDGE] === registeredDialogBridge) {
        delete target[DIALOG_BRIDGE];
    }
    registeredDialogBridge = undefined;
};

/**
 * 在当前窗口登记独立设置窗口全部原生桥接（toast 与各类弹窗）。
 * 插件若声明了 `settingsWindow: true`，推荐在 `onload()` 调用一次、`onunload()` 取消登记。
 */
export const registerSettingsWindowBridge = (): void => {
    registerShowMessageOnly();
    registerWindowDialogBridge();
};

/** 卸载时撤掉当前窗口登记的独立设置窗口桥接。 */
export const unregisterSettingsWindowBridge = (): void => {
    unregisterShowMessageOnly();
    unregisterWindowDialogBridge();
};

/**
 * 在当前窗口登记原生 `showMessage` 桥接（同时自动登记弹窗桥接以保持向后兼容）。
 * 插件若声明了 `settingsWindow: true`，建议在 `onload()` 调用一次、`onunload()` 取消登记。
 */
export const registerWindowShowMessage = (): void => {
    registerSettingsWindowBridge();
};

/** 卸载时撤掉当前窗口登记的 `showMessage`（及配套弹窗）桥接。 */
export const unregisterWindowShowMessage = (): void => {
    unregisterSettingsWindowBridge();
};
