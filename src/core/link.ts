/**
 * 外链安全打开：先向全部已加载插件的 `eventBus` 派发 `open-link` 事件，
 * 若未被任一插件 `preventDefault()` 拦截再调用 `window.open`。
 */
import {isSafeLinkHref} from "./rich-text";

export const openExternalLink = (href: string, event?: MouseEvent): void => {
    if (!isSafeLinkHref(href)) {
        return;
    }
    const detail = {href, originalHref: href, event};
    for (const plugin of window.siyuan?.ws?.app?.plugins ?? []) {
        if (plugin.eventBus?.emit("open-link", detail) === false) {
            return;
        }
    }
    try {
        const opened = window.open(href, "_blank");
        if (opened) {
            opened.opener = null;
        }
    } catch {
        // 弹窗被拦截或宿主未提供 window.open 时静默忽略，避免打断事件循环
    }
};
