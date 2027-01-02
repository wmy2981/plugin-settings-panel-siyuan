/**
 * 独立窗口安全的剪贴板写入工具（优先 Async Clipboard API，失败自动降级 `execCommand("copy")`）。
 */

/** 将文本复制到系统剪贴板，返回是否成功。 */
export const copyTextToClipboard = async (text: string, ownerDocument?: Document): Promise<boolean> => {
    const doc = ownerDocument ?? (typeof document !== "undefined" ? document : undefined);
    const nav = doc?.defaultView?.navigator ?? (typeof navigator !== "undefined" ? navigator : undefined);
    if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
        try {
            await nav.clipboard.writeText(text);
            return true;
        } catch {
            // 降级至 execCommand
        }
    }
    if (!doc || !doc.body || typeof doc.execCommand !== "function") {
        return false;
    }
    const previousActive = doc.activeElement as HTMLElement | null;
    const textarea = doc.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    doc.body.append(textarea);
    try {
        textarea.focus({preventScroll: true});
        textarea.select();
        return doc.execCommand("copy") === true;
    } catch {
        return false;
    } finally {
        textarea.remove();
        previousActive?.focus?.({preventScroll: true});
    }
};
