/**
 * 设置面板布局管理：桌面端弹窗宽度测量与视口轮询、独立设置窗口内边距清零、移动端底部抽屉布局与搜索框收起空间同步。
 */
import type {PanelDesktopLayoutOptions} from "../types";
import {
    MOBILE_VIEWS_MIN_HEIGHT_VAR,
    SEARCH_OVERLAY_HEIGHT_VAR,
    type PanelClasses,
} from "./classes";

const viewportWidth = (doc: Document): number =>
    doc.documentElement.clientWidth || doc.defaultView?.innerWidth || window.innerWidth || 0;

/** 计算移动端滚动容器中「搜索框恰好完全收起、页签栏吸顶」时的临界 scrollTop。 */
export const computeMobileStickyThreshold = (
    panes: HTMLElement | null,
    tabBar: HTMLElement | null,
    scrollContainer: HTMLElement | null,
    c: PanelClasses,
): number => {
    if (!scrollContainer) {
        return 0;
    }
    const search = scrollContainer.querySelector<HTMLElement>(`.${c.search}`);
    if (!search || search.classList.contains("fn__none")) {
        return 0;
    }
    if (panes) {
        const panesRect = panes.getBoundingClientRect();
        const containerRect = scrollContainer.getBoundingClientRect();
        const tabBarHeight = tabBar ? (tabBar.getBoundingClientRect().height || tabBar.offsetHeight) : 0;
        if (panesRect.height > 0 || containerRect.height > 0) {
            const panesTop = Math.max(0, Math.round(panesRect.top - containerRect.top + scrollContainer.scrollTop));
            return Math.max(0, Math.round(panesTop - tabBarHeight));
        }
    }
    return Math.round(search.getBoundingClientRect().height || search.offsetHeight);
};

/** 移动端切页后对齐滚动位置：若已滚动超过搜索框收起阈值，则停留在吸顶起点，避免突然露出搜索框或落在新页中部。 */
export const alignMobileScrollAfterTabSwitch = (
    scrollContainer: HTMLElement | null,
    stickyThreshold: number,
): void => {
    if (!scrollContainer) {
        return;
    }
    if (scrollContainer.scrollTop > stickyThreshold) {
        scrollContainer.scrollTop = stickyThreshold;
    }
};

export interface PanelLayoutHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly desktopLayout: Required<PanelDesktopLayoutOptions>;
    isSearchEnabled(): boolean;
}

export class PanelLayout {
    private viewportTimer?: number;
    private mobileResizeObserver?: ResizeObserver;
    private mobileResizeHandler?: () => void;
    private mobileResizeView?: Window;
    private mobileSyncFrame?: number;
    private mobileSyncView?: Window;
    private searchOverlayObserver?: ResizeObserver;
    private searchOverlayObserved?: HTMLElement;
    private searchOverlayResizeHandler?: () => void;
    private searchOverlayResizeView?: Window;
    private searchOverlayFrame?: number;
    private searchOverlayFrameView?: Window;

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
        this.watchMobileLayout();
        this.scheduleMobileSearchCollapseSpaceSync();
    }

    /**
     * 同步移动端内容区的最小高度（`视口高度 - 吸顶页签栏高度`），
     * 即使当前页签设置项未充满页面也允许平滑向上滚动收起搜索框，
     * 并在切页至较短页签时保持搜索框收起状态不发生突现跳动。
     */
    syncMobileSearchCollapseSpace(): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        const panel = root.querySelector<HTMLElement>(`.${c.root}.${c.mobile}`);
        if (!panel) {
            return;
        }
        const search = panel.querySelector<HTMLElement>(`.${c.search}`);
        const searchVisible = this.host.isSearchEnabled() && Boolean(search) && !search!.classList.contains("fn__none");
        if (!searchVisible) {
            panel.style.removeProperty(MOBILE_VIEWS_MIN_HEIGHT_VAR);
            return;
        }
        const content = root.querySelector<HTMLElement>(".b3-dialog__content");
        const contentHeight = content ?
            Math.round(content.clientHeight || content.getBoundingClientRect().height) :
            0;
        if (contentHeight <= 0) {
            panel.style.removeProperty(MOBILE_VIEWS_MIN_HEIGHT_VAR);
            return;
        }
        const tabBar = root.querySelector<HTMLElement>(`.${c.root}.${c.mobile} > .layout-tab-bar`);
        const tabBarHeight = tabBar ? Math.round(tabBar.getBoundingClientRect().height || tabBar.offsetHeight) : 0;
        const minHeight = Math.max(0, contentHeight - tabBarHeight);
        panel.style.setProperty(MOBILE_VIEWS_MIN_HEIGHT_VAR, `${minHeight}px`);
    }

    /** 重新绑定移动端容器尺寸监听并刷新搜索框收起空间（重渲染后调用）。 */
    refreshMobileLayout(): void {
        this.watchMobileLayout();
        this.syncMobileSearchCollapseSpace();
        this.scheduleMobileSearchCollapseSpaceSync();
    }

    /**
     * 立即同步桌面端悬浮搜索栏的占位高度到 `--psp-search-overlay-height`；
     * 未启用或处于移动端时移除该变量并断开尺寸监听。
     */
    syncSearchOverlay(): void {
        const root = this.host.root;
        const c = this.host.classes;
        const panel = root?.querySelector<HTMLElement>(`.${c.root}`);
        if (!panel) {
            this.stopSearchOverlayWatch();
            return;
        }
        const active = this.host.isSearchEnabled() &&
            !panel.classList.contains(c.mobile) &&
            panel.classList.contains(c.searchBlur);
        if (!active) {
            this.stopSearchOverlayWatch();
            panel.style.removeProperty(SEARCH_OVERLAY_HEIGHT_VAR);
            return;
        }
        const search = panel.querySelector<HTMLElement>(`.${c.search}`);
        if (!search) {
            this.stopSearchOverlayWatch();
            panel.style.removeProperty(SEARCH_OVERLAY_HEIGHT_VAR);
            return;
        }
        const height = Math.round(search.getBoundingClientRect().height || search.offsetHeight);
        if (height > 0) {
            panel.style.setProperty(SEARCH_OVERLAY_HEIGHT_VAR, `${height}px`);
        } else {
            panel.style.removeProperty(SEARCH_OVERLAY_HEIGHT_VAR);
        }
        this.watchSearchOverlay(search);
    }

    /** 重新绑定桌面端悬浮搜索栏尺寸监听并在下一帧刷新占位高度（重渲染或开关切换后调用）。 */
    refreshSearchOverlay(): void {
        this.cancelSearchOverlayFrame();
        const view = this.host.root?.ownerDocument.defaultView;
        if (!view || typeof view.requestAnimationFrame !== "function") {
            this.syncSearchOverlay();
            return;
        }
        this.searchOverlayFrameView = view;
        this.searchOverlayFrame = view.requestAnimationFrame(() => {
            this.searchOverlayFrame = undefined;
            this.searchOverlayFrameView = undefined;
            this.syncSearchOverlay();
        });
    }

    private watchSearchOverlay(search: HTMLElement): void {
        const view = search.ownerDocument.defaultView;
        if (
            this.searchOverlayObserved === search &&
            this.searchOverlayResizeView === view &&
            (this.searchOverlayObserver || this.searchOverlayResizeHandler)
        ) {
            return;
        }
        this.stopSearchOverlayWatch();
        const ObserverCtor = view?.ResizeObserver;
        if (typeof ObserverCtor === "function") {
            this.searchOverlayObserver = new ObserverCtor(() => this.refreshSearchOverlay());
            this.searchOverlayObserver.observe(search);
        }
        if (view) {
            this.searchOverlayResizeView = view;
            this.searchOverlayResizeHandler = () => this.refreshSearchOverlay();
            view.addEventListener("resize", this.searchOverlayResizeHandler);
        }
        this.searchOverlayObserved = search;
    }

    private stopSearchOverlayWatch(): void {
        this.cancelSearchOverlayFrame();
        this.searchOverlayObserver?.disconnect();
        this.searchOverlayObserver = undefined;
        if (this.searchOverlayResizeHandler && this.searchOverlayResizeView) {
            this.searchOverlayResizeView.removeEventListener("resize", this.searchOverlayResizeHandler);
        }
        this.searchOverlayResizeHandler = undefined;
        this.searchOverlayResizeView = undefined;
        this.searchOverlayObserved = undefined;
    }

    private cancelSearchOverlayFrame(): void {
        if (this.searchOverlayFrame === undefined) {
            return;
        }
        this.searchOverlayFrameView?.cancelAnimationFrame(this.searchOverlayFrame);
        this.searchOverlayFrame = undefined;
        this.searchOverlayFrameView = undefined;
    }

    private scheduleMobileSearchCollapseSpaceSync(): void {
        this.cancelMobileSyncFrame();
        const view = this.host.root?.ownerDocument.defaultView;
        if (!view || typeof view.requestAnimationFrame !== "function") {
            this.syncMobileSearchCollapseSpace();
            return;
        }
        this.mobileSyncView = view;
        this.mobileSyncFrame = view.requestAnimationFrame(() => {
            this.mobileSyncFrame = undefined;
            this.mobileSyncView = undefined;
            this.syncMobileSearchCollapseSpace();
        });
    }

    private cancelMobileSyncFrame(): void {
        if (this.mobileSyncFrame === undefined) {
            return;
        }
        this.mobileSyncView?.cancelAnimationFrame(this.mobileSyncFrame);
        this.mobileSyncFrame = undefined;
        this.mobileSyncView = undefined;
    }

    private watchMobileLayout(): void {
        this.stopMobileLayoutWatch();
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        const content = root.querySelector<HTMLElement>(".b3-dialog__content");
        const tabBar = root.querySelector<HTMLElement>(`.${c.root}.${c.mobile} > .layout-tab-bar`);
        if (typeof ResizeObserver !== "undefined") {
            this.mobileResizeObserver = new ResizeObserver(() => this.syncMobileSearchCollapseSpace());
            if (content) {
                this.mobileResizeObserver.observe(content);
            }
            if (tabBar) {
                this.mobileResizeObserver.observe(tabBar);
            }
        }
        const view = root.ownerDocument.defaultView;
        if (view) {
            this.mobileResizeView = view;
            this.mobileResizeHandler = () => this.syncMobileSearchCollapseSpace();
            view.addEventListener("resize", this.mobileResizeHandler);
        }
    }

    private stopMobileLayoutWatch(): void {
        this.cancelMobileSyncFrame();
        this.mobileResizeObserver?.disconnect();
        this.mobileResizeObserver = undefined;
        if (this.mobileResizeHandler && this.mobileResizeView) {
            this.mobileResizeView.removeEventListener("resize", this.mobileResizeHandler);
        }
        this.mobileResizeHandler = undefined;
        this.mobileResizeView = undefined;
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
        this.stopMobileLayoutWatch();
        this.stopSearchOverlayWatch();
        if (this.viewportTimer === undefined) {
            return;
        }
        window.clearInterval(this.viewportTimer);
        this.viewportTimer = undefined;
    }
}
