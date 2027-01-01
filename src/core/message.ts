/**
 * 跨窗口提示条（toast）统一入口。
 *
 * 思源 Electron 独立设置窗口拥有独立的 `Document` 与 `#message` 容器，
 * 主窗口直接调用 `showMessage` 不会显示在独立设置窗口里。
 * 这里按目标 `Document` 自动路由，确保提示始终落在用户正在看的那个窗口。
 */
import {showMessage} from "siyuan";

export type MessageType = "info" | "error";

type ShowMessageFn = (text: string, timeout?: number, type?: MessageType) => void;

interface TargetWindow extends Window {
    [SHOW_MESSAGE_BRIDGE]?: ShowMessageFn;
}

const SHOW_MESSAGE_BRIDGE = Symbol.for("plugin-settings-panel-siyuan:showMessage");
const HIDE_ANIMATION_MS = 250;

let fallbackSeq = 0;
let registeredBridge: ShowMessageFn | undefined;

/**
 * 在当前窗口登记原生 `showMessage` 桥接，供主窗口的设置面板在跨窗口时调用。
 * 插件若声明了 `settingsWindow: true`，建议在 `onload()` 调用一次、`onunload()` 取消登记。
 */
export const registerWindowShowMessage = (): void => {
    if (typeof window === "undefined") {
        return;
    }
    const bridge: ShowMessageFn = (text, timeout, type) => {
        showMessage(text, timeout, type);
    };
    registeredBridge = bridge;
    (window as TargetWindow)[SHOW_MESSAGE_BRIDGE] = bridge;
};

/** 卸载时撤掉当前窗口登记的 `showMessage` 桥接。 */
export const unregisterWindowShowMessage = (): void => {
    if (typeof window === "undefined" || !registeredBridge) {
        return;
    }
    const target = window as TargetWindow;
    if (target[SHOW_MESSAGE_BRIDGE] === registeredBridge) {
        delete target[SHOW_MESSAGE_BRIDGE];
    }
    registeredBridge = undefined;
};

const hideFallbackMessage = (targetDoc: Document, id: string): void => {
    const container = targetDoc.getElementById("message");
    const list = container?.firstElementChild as HTMLElement | null;
    if (!container || !list) {
        return;
    }
    const timerHost = targetDoc.defaultView ?? window;
    const item = list.querySelector<HTMLElement>(`[data-id="${id}"]`);
    if (item) {
        item.classList.add("b3-snackbar--hide");
        const timeoutId = Number.parseInt(item.getAttribute("data-timeoutid") ?? "", 10);
        if (Number.isFinite(timeoutId)) {
            timerHost.clearTimeout(timeoutId);
        }
        timerHost.setTimeout(() => {
            item.remove();
            if (list.childElementCount === 0) {
                container.classList.remove("b3-snackbars--show");
                list.innerHTML = "";
            }
        }, HIDE_ANIMATION_MS);
    }
    const hasVisible = Array.from(list.children).some((child) => !child.classList.contains("b3-snackbar--hide"));
    container.classList.toggle("b3-snackbars--show", hasVisible);
};

const showFallbackInDocument = (
    targetDoc: Document,
    text: string,
    timeout: number,
    type: MessageType,
): boolean => {
    const container = targetDoc.getElementById("message");
    const list = container?.firstElementChild as HTMLElement | null;
    if (!container || !list) {
        return false;
    }
    const targetWin = targetDoc.defaultView as TargetWindow | null;
    const timerHost = targetWin ?? window;
    const id = `psp-toast-${++fallbackSeq}`;

    const snackbar = targetDoc.createElement("div");
    snackbar.setAttribute("data-id", id);
    snackbar.className = `b3-snackbar--hide b3-snackbar${type === "error" ? " b3-snackbar--error" : ""}`;

    const content = targetDoc.createElement("div");
    content.setAttribute("data-type", "textMenu");
    content.className = `b3-snackbar__content${timeout === 0 ? " b3-snackbar__content--close" : ""}`;
    content.textContent = text;
    snackbar.append(content);

    if (timeout === 0) {
        const closeIcon = targetDoc.createElementNS("http://www.w3.org/2000/svg", "svg");
        closeIcon.setAttribute("class", "b3-snackbar__close");
        const use = targetDoc.createElementNS("http://www.w3.org/2000/svg", "use");
        use.setAttribute("xlink:href", "#iconCloseRound");
        closeIcon.append(use);
        snackbar.append(closeIcon);
    } else if (timeout > 0) {
        const timeoutId = timerHost.setTimeout(() => {
            hideFallbackMessage(targetDoc, id);
        }, timeout);
        snackbar.setAttribute("data-timeoutid", String(timeoutId));
    }

    container.classList.add("b3-snackbars--show");
    if (targetWin?.siyuan && typeof targetWin.siyuan.zIndex === "number") {
        container.style.zIndex = String(++targetWin.siyuan.zIndex);
    } else {
        container.style.zIndex = "999999";
    }

    list.prepend(snackbar);
    timerHost.setTimeout(() => {
        snackbar.classList.remove("b3-snackbar--hide");
    }, 0);

    if (snackbar.nextElementSibling && snackbar.nextElementSibling.textContent === snackbar.textContent) {
        snackbar.nextElementSibling.remove();
    }
    if (typeof list.scrollTo === "function") {
        list.scrollTo({top: 0, behavior: "smooth"});
    }
    return true;
};

/** 在指定文档所属窗口中显示一条 toast；不传或就是当前文档时直接走宿主 `showMessage`。 */
export const showMessageInDocument = (
    targetDoc: Document | undefined,
    text: string,
    timeout = 6000,
    type: MessageType = "info",
): void => {
    if (!text) {
        return;
    }
    if (!targetDoc || (typeof document !== "undefined" && targetDoc === document)) {
        showMessage(text, timeout, type);
        return;
    }
    const targetWin = targetDoc.defaultView as TargetWindow | null;
    const bridge = targetWin?.[SHOW_MESSAGE_BRIDGE];
    if (typeof bridge === "function") {
        bridge(text, timeout, type);
        return;
    }
    if (showFallbackInDocument(targetDoc, text, timeout, type)) {
        return;
    }
    showMessage(text, timeout, type);
};
