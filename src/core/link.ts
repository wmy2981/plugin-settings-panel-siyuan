/**
 * 外链安全打开：先向全部已加载插件的 `eventBus` 派发 `open-link` 事件，
 * 若未被任一插件 `preventDefault()` 拦截再调用 `window.open`。
 */
export const openExternalLink = (href: string, event?: MouseEvent): void => {
    const detail = {href, originalHref: href, event};
    for (const plugin of window.siyuan?.ws?.app?.plugins ?? []) {
        if (plugin.eventBus?.emit("open-link", detail) === false) {
            return;
        }
    }
    try {
        window.open(href, "_blank");
    } catch {
        // 弹窗被拦截或宿主未提供 window.open 时静默忽略，避免打断事件循环
    }
};
