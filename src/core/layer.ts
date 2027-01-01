/**
 * 弹窗入场图层预热：在 `Dialog` 入场过渡前提前赋予 `will-change: transform`，
 * 避免移动端 WebView 在过渡结束拆层时闪出一帧旧纹理。
 */
import type {Dialog} from "siyuan";

export const DEFAULT_CLASS_PREFIX = "siyuan-settings-panel";

const SAFE_CLASS_PREFIX = /^[a-zA-Z_][a-zA-Z0-9_-]*$/;

const sanitizeLayerPrefix = (classPrefix: string): string =>
    SAFE_CLASS_PREFIX.test(classPrefix) ? classPrefix : DEFAULT_CLASS_PREFIX;

const ensureLayerCss = (doc: Document, classPrefix: string): string => {
    const safePrefix = sanitizeLayerPrefix(classPrefix);
    const layerClass = `${safePrefix}-layer`;
    const styleId = `${layerClass}-local-css`;
    const css = `
.${layerClass}.b3-dialog__container,
.${layerClass} .b3-dialog__content,
.${layerClass} .${safePrefix}:not(.${safePrefix}--mobile) .${safePrefix}__view:not(.fn__none) {
    will-change: transform;
}
`;
    let element = doc.getElementById(styleId) as HTMLStyleElement | null;
    if (!element) {
        element = doc.createElement("style");
        element.id = styleId;
        doc.head.append(element);
    }
    if (element.textContent !== css) {
        element.textContent = css;
    }
    return layerClass;
};

/**
 * 给刚创建、尚未开始入场动画的弹窗挂上图层预热（幂等，自动落在对话框所属 `ownerDocument`）。
 */
export const preheatDialogLayer = (dialog: Dialog, classPrefix = DEFAULT_CLASS_PREFIX): void => {
    const layerClass = ensureLayerCss(dialog.element.ownerDocument, classPrefix);
    dialog.element.querySelector<HTMLElement>(".b3-dialog__container")?.classList.add(layerClass);
};
