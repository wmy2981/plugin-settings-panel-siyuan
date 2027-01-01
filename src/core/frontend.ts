/**
 * 前端类型判别与移动端打开防自动聚焦。
 */
import {getFrontend} from "siyuan";
import type {PanelFrontend} from "../types";

const isElectronShell = (): boolean =>
    typeof navigator !== "undefined" && /\bElectron\b/.test(navigator.userAgent);

/** 当前设备满足的全部前端标识（Electron 桌面端同时满足 `desktop` 与 `electron-desktop`）。 */
export const currentFrontends = (): PanelFrontend[] => {
    const frontend = getFrontend();
    if (frontend === "mobile" || frontend === "browser-mobile") {
        return ["mobile"];
    }
    if (frontend === "desktop" || frontend === "desktop-window") {
        return isElectronShell() ? ["desktop", "electron-desktop"] : ["desktop"];
    }
    return ["desktop"];
};

export const currentFrontend = (): PanelFrontend =>
    currentFrontends().includes("mobile") ? "mobile" : "desktop";

export const isMobileFrontend = (): boolean => currentFrontend() === "mobile";

/** 判定条目声明的 `frontends` 是否适用于当前设备；未写表示全端适用，空数组表示两端均不适用。 */
export const supportsCurrentFrontend = (target: {readonly frontends?: PanelFrontend[];}): boolean => {
    if (!target.frontends) {
        return true;
    }
    const current = currentFrontends();
    return target.frontends.some((frontend) => current.includes(frontend));
};

/**
 * 移动端同步打开宿主浮层期间，临时拦截程序性对 `input` / `textarea` 的聚焦，
 * 避免一打开设置面板就顶起软键盘压缩可视视口。
 */
export const withoutMobileInputFocus = <T>(run: () => T): T => {
    if (!isMobileFrontend()) {
        return run();
    }
    const originalFocus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function(this: HTMLElement, options?: FocusOptions): void {
        if (this instanceof HTMLInputElement || this instanceof HTMLTextAreaElement) {
            return;
        }
        originalFocus.call(this, options);
    };
    try {
        return run();
    } finally {
        HTMLElement.prototype.focus = originalFocus;
    }
};
