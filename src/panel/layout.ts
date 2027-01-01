/**
 * 设置面板布局管理：桌面端弹窗宽度测量与视口轮询、独立设置窗口内边距清零、移动端底部抽屉布局。
 */
import type {PanelDesktopLayoutOptions} from "../types";

const viewportWidth = (doc: Document): number =>
    doc.documentElement.clientWidth || doc.defaultView?.innerWidth || window.innerWidth || 0;

export interface PanelLayoutHost {
    readonly root: HTMLElement | undefined;
    readonly desktopLayout: Required<PanelDesktopLayoutOptions>;
}

export class PanelLayout {
    private viewportTimer?: number;

    constructor(private readonly host: PanelLayoutHost) {}

    applyDesktopLayout(): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const content = root.querySelector<HTMLElement>(".b3-dialog__content");
        if (content) {
            content.style.padding = "0";
            content.style.overflow = "hidden";
        }
        if (root.querySelector(".b3-dialog--window")) {
            return;
        }
        this.applyPanelWidth();
        this.watchViewport();
    }

    applyPanelWidth(): void {
        const root = this.host.root;
        const container = root?.querySelector<HTMLElement>(".b3-dialog__container");
        if (!root || !container) {
            return;
        }
        const cfg = this.host.desktopLayout;
        const viewport = viewportWidth(root.ownerDocument);
        const narrow = viewport <= cfg.narrowBreakpoint;
        const width = Math.max(
            Math.min(narrow ? viewport - cfg.narrowGutter : viewport - cfg.wideGutter, cfg.maxWidth),
            cfg.minWidth,
        );
        container.style.width = `${width}px`;
        container.style.maxWidth = `${width}px`;
        container.style.minWidth = "0";

        container.dataset.pspViewport = String(viewport);
        container.dataset.pspWidth = String(width);
        container.dataset.pspNarrow = String(narrow);
    }

    applySheetLayout(): void {
        const content = this.host.root?.querySelector<HTMLElement>(".b3-dialog__content");
        if (content) {
            content.style.padding = "0";
            content.style.overflow = "auto";
        }
    }

    private watchViewport(): void {
        const pollMs = this.host.desktopLayout.viewportPollMs;
        if (this.viewportTimer !== undefined || pollMs <= 0) {
            return;
        }
        const root = this.host.root;
        if (!root) {
            return;
        }
        let last = viewportWidth(root.ownerDocument);
        this.viewportTimer = window.setInterval(() => {
            if (!this.host.root || !this.host.root.isConnected) {
                this.stopViewportWatch();
                return;
            }
            const current = viewportWidth(this.host.root.ownerDocument);
            if (Math.abs(current - last) >= 1) {
                last = current;
                this.applyPanelWidth();
            }
        }, pollMs);
    }

    stopViewportWatch(): void {
        if (this.viewportTimer === undefined) {
            return;
        }
        window.clearInterval(this.viewportTimer);
        this.viewportTimer = undefined;
    }
}
