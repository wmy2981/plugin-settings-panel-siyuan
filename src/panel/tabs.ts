/**
 * 设置面板页签交互：桌面端左侧栏 / 移动端横向可滑页签条、滚动入视野、渐隐与快捷箭头、页签记忆。
 */
import type {Plugin} from "siyuan";
import type {ErrorReporter} from "../core/error";
import {isMobileFrontend} from "../core/frontend";
import {
    isReadonlyHost,
    readStoredFile,
    writeStoredFile,
} from "../core/storage-io";
import type {
    NormalizedSettingsItem,
    PanelCategory,
    PanelLogger,
} from "../types";
import type {PanelClasses} from "./classes";
import {
    alignMobileScrollAfterTabSwitch,
    computeMobileStickyThreshold,
} from "./layout";
import {escapeAttrValue} from "./rows";

const EDGE_TOLERANCE = 1;
const TAB_BAR_SCROLL_RATIO = 0.7;
const VIEW_ENTER_CLEANUP_MS = 220;
const TAB_FOCUS_CLASSES = ["b3-list-item--focus", "item--focus"];

interface PanelState {
    tab?: string;
}

export interface ActivateTabOptions {
    animate?: boolean;
    smooth?: boolean;
    center?: boolean;
}

export interface PanelTabsHost {
    readonly root: HTMLElement | undefined;
    readonly plugin: Plugin;
    readonly classes: PanelClasses;
    readonly logger: PanelLogger;
    readonly reporter: ErrorReporter;
    readonly isOpen: boolean;
    readonly categories: readonly PanelCategory[];
    readonly rememberTabEnabled: boolean;
    readonly rememberTabStorageName: string;
    readonly rememberTabVerifyWrite: boolean;
    isFlatEffective(): boolean;
    isMobileNewTabBarEnabled(): boolean;
    isCurrentGeneration(generation: number): boolean;
    visibleItems(category: string): NormalizedSettingsItem[];
    unavailableItems(category: string): NormalizedSettingsItem[];
    refilterSearch(): void;
    syncSegmentedLayout?(): void;
    cancelSwipe?(): void;
    notifyTabChange?(tabId: string, previousTabId: string | undefined): void;
}

export class PanelTabs {
    private currentTab?: string;
    private lastTab?: string;
    private storedTab?: string;
    private tabTouched = false;
    private tabWriteQueue: Promise<void> = Promise.resolve();
    private revealFrame?: number;
    private revealView?: Window;
    private edgeObserver?: ResizeObserver;
    private enterCleanup?: () => void;

    constructor(private readonly host: PanelTabsHost) {}

    get current(): string | undefined {
        return this.currentTab;
    }

    setCurrent(tab: string | undefined): void {
        this.currentTab = tab;
    }

    restoreLastTab(): void {
        const root = this.host.root;
        if (!this.lastTab || !root?.querySelector(`[data-psp-tab="${escapeAttrValue(this.lastTab)}"]`)) {
            return;
        }
        this.activateTab(this.lastTab);
    }

    resetForShow(): void {
        this.tabTouched = false;
        this.storedTab = undefined;
        this.lastTab = undefined;
        this.cancelRevealFrame();
        this.unwatchTabBarEdges();
        this.clearEnterAnimation();
    }

    bindTabs(scope: HTMLElement): void {
        scope.querySelectorAll<HTMLElement>("[data-psp-tab]").forEach((item) => {
            const id = item.dataset.pspTab as string;
            item.addEventListener("click", () => {
                this.tabTouched = true;
                this.activateTab(id, {animate: true, smooth: true});
            });
            item.addEventListener("keydown", (event) => {
                if (event.isComposing || (event.key !== "Enter" && event.key !== " ")) {
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                this.tabTouched = true;
                this.activateTab(id, {animate: true, smooth: true});
            });
        });
        this.watchTabBarEdges(scope);
    }

    private watchTabBarEdges(scope: HTMLElement): void {
        this.unwatchTabBarEdges();
        const bar = scope.querySelector<HTMLElement>(`.${this.host.classes.tabBarScroll}`);
        if (!bar) {
            return;
        }
        bar.parentElement?.querySelectorAll<HTMLButtonElement>("[data-psp-tabbar-scroll]").forEach((arrow) => {
            const direction = arrow.dataset.pspTabbarScroll;
            if (direction !== "start" && direction !== "end") {
                return;
            }
            arrow.addEventListener("click", () => this.scrollTabBar(bar, direction));
        });
        bar.addEventListener("scroll", () => this.syncTabBarEdges(bar), {passive: true});
        this.syncTabBarEdges(bar);
        if (typeof ResizeObserver === "undefined") {
            return;
        }
        this.edgeObserver = new ResizeObserver(() => this.syncTabBarEdges(bar));
        this.edgeObserver.observe(bar);
    }

    unwatchTabBarEdges(): void {
        this.edgeObserver?.disconnect();
        this.edgeObserver = undefined;
    }

    refreshTabBarEdges(): void {
        const bar = this.host.root?.querySelector<HTMLElement>(`.${this.host.classes.tabBarScroll}`);
        if (!bar) {
            return;
        }
        this.syncTabBarEdges(bar);
    }

    private syncTabBarEdges(bar: HTMLElement): void {
        const c = this.host.classes;
        const view = bar.clientWidth;
        const start = view > 0 && bar.scrollLeft > EDGE_TOLERANCE;
        const end = view > 0 && bar.scrollLeft < bar.scrollWidth - view - EDGE_TOLERANCE;
        const arrowsEnabled = this.host.isMobileNewTabBarEnabled();
        this.syncTabBarArrows(bar, arrowsEnabled && start, arrowsEnabled && end);
        if (
            start === bar.classList.contains(c.tabBarMoreStart) &&
            end === bar.classList.contains(c.tabBarMoreEnd)
        ) {
            return;
        }
        bar.classList.toggle(c.tabBarMoreStart, start);
        bar.classList.toggle(c.tabBarMoreEnd, end);
    }

    private syncTabBarArrows(bar: HTMLElement, start: boolean, end: boolean): void {
        const container = bar.parentElement;
        if (!container) {
            return;
        }
        const toggle = (direction: "start" | "end", visible: boolean): void => {
            const arrow = container.querySelector<HTMLButtonElement>(`[data-psp-tabbar-scroll="${direction}"]`);
            if (!arrow) {
                return;
            }
            arrow.classList.toggle(this.host.classes.tabBarArrowVisible, visible);
            arrow.setAttribute("aria-hidden", String(!visible));
            arrow.tabIndex = visible ? 0 : -1;
        };
        toggle("start", start);
        toggle("end", end);
    }

    private prefersReducedMotion(doc: Document): boolean {
        try {
            return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
        } catch {
            return false;
        }
    }

    private scrollTabBar(bar: HTMLElement, direction: "start" | "end"): void {
        if (!this.host.isMobileNewTabBarEnabled()) {
            return;
        }
        const view = bar.clientWidth;
        if (view <= 0) {
            return;
        }
        const step = Math.max(1, Math.round(view * TAB_BAR_SCROLL_RATIO));
        const delta = direction === "start" ? -step : step;
        const behavior: ScrollBehavior = this.prefersReducedMotion(bar.ownerDocument) ? "auto" : "smooth";
        if (typeof bar.scrollBy === "function") {
            bar.scrollBy({left: delta, behavior});
        } else {
            bar.scrollLeft += delta;
            this.syncTabBarEdges(bar);
        }
    }

    activateTab(id: string, options: ActivateTabOptions = {}): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        this.host.cancelSwipe?.();
        const previousId = this.currentTab;
        const mobile = isMobileFrontend();
        const c = this.host.classes;
        const scrollContainer = mobile ? root.querySelector<HTMLElement>(".b3-dialog__content") : null;
        const stickyThreshold = mobile && previousId && previousId !== id ?
            computeMobileStickyThreshold(
                root.querySelector<HTMLElement>(`.${c.panes}`),
                root.querySelector<HTMLElement>(`.${c.mobile} > .layout-tab-bar`),
                scrollContainer,
                c,
            ) :
            undefined;
        const tabItems = [...root.querySelectorAll<HTMLElement>("[data-psp-tab]")];
        const prevIndex = previousId ? tabItems.findIndex((item) => item.dataset.pspTab === previousId) : -1;
        const nextIndex = tabItems.findIndex((item) => item.dataset.pspTab === id);
        this.applyTabFocus(root, id);
        let targetPane: HTMLElement | undefined;
        root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
            const active = pane.dataset.pspTabPanel === id;
            pane.classList.toggle("fn__none", !active);
            if (active) {
                targetPane = pane;
            }
        });
        if (stickyThreshold !== undefined) {
            alignMobileScrollAfterTabSwitch(scrollContainer, stickyThreshold);
        }
        this.currentTab = id;
        this.lastTab = id;
        if (previousId !== id) {
            this.host.notifyTabChange?.(id, previousId);
        }
        const shouldAnimate = Boolean(options.animate) && !this.prefersReducedMotion(root.ownerDocument);
        if (
            shouldAnimate &&
            mobile &&
            this.host.isMobileNewTabBarEnabled() &&
            targetPane &&
            prevIndex >= 0 &&
            nextIndex >= 0 &&
            prevIndex !== nextIndex
        ) {
            this.playViewEnterAnimation(targetPane, nextIndex > prevIndex ? "next" : "prev");
        } else {
            this.clearEnterAnimation();
        }
        this.revealTab(id, options);
        this.host.syncSegmentedLayout?.();
    }

    commitSwipeTab(id: string): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        this.clearEnterAnimation();
        const previousId = this.currentTab;
        this.tabTouched = true;
        this.applyTabFocus(root, id);
        this.currentTab = id;
        this.lastTab = id;
        if (previousId !== id) {
            this.host.notifyTabChange?.(id, previousId);
        }
        this.revealTab(id, {smooth: true, center: true});
        this.host.syncSegmentedLayout?.();
    }

    private applyTabFocus(root: HTMLElement, id: string): void {
        root.querySelectorAll<HTMLElement>("[data-psp-tab]").forEach((item) => {
            const active = item.dataset.pspTab === id;
            TAB_FOCUS_CLASSES.forEach((name) => item.classList.toggle(name, active));
            item.setAttribute("aria-selected", String(active));
        });
    }

    private playViewEnterAnimation(pane: HTMLElement, direction: "next" | "prev"): void {
        const c = this.host.classes;
        this.clearEnterAnimation();
        const className = direction === "next" ? c.viewEnterNext : c.viewEnterPrev;
        pane.classList.remove(c.viewEnterNext, c.viewEnterPrev);
        void pane.offsetWidth;
        pane.classList.add(className);
        const view = pane.ownerDocument.defaultView;
        let timer: number | undefined;
        const cleanup = (): void => {
            pane.removeEventListener("animationend", cleanup);
            if (timer !== undefined) {
                view?.clearTimeout(timer);
                timer = undefined;
            }
            pane.classList.remove(c.viewEnterNext, c.viewEnterPrev);
            if (this.enterCleanup === cleanup) {
                this.enterCleanup = undefined;
            }
        };
        pane.addEventListener("animationend", cleanup);
        if (view && typeof view.setTimeout === "function") {
            timer = view.setTimeout(cleanup, VIEW_ENTER_CLEANUP_MS);
        }
        this.enterCleanup = cleanup;
    }

    private clearEnterAnimation(): void {
        this.enterCleanup?.();
        this.enterCleanup = undefined;
    }

    private revealTab(id: string, options: ActivateTabOptions = {}): void {
        this.cancelRevealFrame();
        if (this.putTabInView(id, options)) {
            return;
        }
        const view = this.host.root?.ownerDocument.defaultView;
        if (!view || typeof view.requestAnimationFrame !== "function") {
            return;
        }
        this.revealView = view;
        this.revealFrame = view.requestAnimationFrame(() => {
            this.revealFrame = undefined;
            this.revealView = undefined;
            this.putTabInView(id, options);
        });
    }

    private putTabInView(id: string, options: ActivateTabOptions = {}): boolean {
        const root = this.host.root;
        const item = root?.querySelector<HTMLElement>(`[data-psp-tab="${escapeAttrValue(id)}"]`);
        if (!root || !item) {
            return true;
        }
        const c = this.host.classes;
        const bar = item.closest<HTMLElement>(`.${c.tabBarScroll}`);
        const scroller = bar ?? item.closest<HTMLElement>(`.${c.tabs}`);
        if (!scroller) {
            return true;
        }
        const axis: "x" | "y" = bar ? "x" : "y";
        const view = axis === "x" ? scroller.clientWidth : scroller.clientHeight;
        const content = axis === "x" ? scroller.scrollWidth : scroller.scrollHeight;
        if (view <= 0) {
            return false;
        }
        if (content <= view) {
            return true;
        }
        const box = scroller.getBoundingClientRect();
        const rect = item.getBoundingClientRect();
        const start = axis === "x" ? rect.left - box.left : rect.top - box.top;
        const size = axis === "x" ? rect.width : rect.height;
        if (size <= 0) {
            return false;
        }
        const maxScroll = Math.max(0, content - view);
        let delta: number;
        if (axis === "x" && options.center) {
            const target = Math.max(
                0,
                Math.min(maxScroll, Math.round(scroller.scrollLeft + start - (view - size) / 2)),
            );
            delta = target - scroller.scrollLeft;
        } else {
            delta = start < 0 ? start : Math.max(0, start + size - view);
        }
        if (Math.abs(delta) < 1) {
            return true;
        }
        if (axis === "x") {
            const nextLeft = Math.max(0, Math.min(maxScroll, scroller.scrollLeft + delta));
            const useSmooth = Boolean(options.smooth) &&
                !this.prefersReducedMotion(scroller.ownerDocument) &&
                typeof scroller.scrollTo === "function";
            if (useSmooth) {
                scroller.scrollTo({left: nextLeft, behavior: "smooth"});
            } else {
                scroller.scrollLeft = nextLeft;
            }
        } else {
            scroller.scrollTop += delta;
        }
        if (bar) {
            this.syncTabBarEdges(bar);
        }
        return true;
    }

    cancelRevealFrame(): void {
        if (this.revealFrame === undefined) {
            return;
        }
        this.revealView?.cancelAnimationFrame(this.revealFrame);
        this.revealFrame = undefined;
        this.revealView = undefined;
    }

    async restoreTab(generation: number): Promise<void> {
        if (!this.host.rememberTabEnabled || this.host.isFlatEffective()) {
            return;
        }
        const stored = await readStoredFile(this.host.plugin, this.host.rememberTabStorageName, this.host.logger);
        if (!this.host.isCurrentGeneration(generation) || !this.host.isOpen || this.tabTouched || this.host.isFlatEffective()) {
            return;
        }
        const tab = typeof stored === "object" && stored !== null && !Array.isArray(stored) ?
            (stored as PanelState).tab :
            undefined;
        if (typeof tab !== "string") {
            return;
        }
        const available = this.host.categories.some((category) =>
            category.id === tab &&
            (this.host.visibleItems(category.id).length > 0 || this.host.unavailableItems(category.id).length > 0)
        );
        if (!available) {
            return;
        }
        this.storedTab = tab;
        this.activateTab(tab);
        this.host.refilterSearch();
    }

    saveTab(generation: number): Promise<void> {
        const tab = this.currentTab;
        const storageName = this.host.rememberTabStorageName;
        const enabled = this.host.rememberTabEnabled;
        const verifyWrite = this.host.rememberTabVerifyWrite;
        const task = this.tabWriteQueue.catch((): void => undefined).then(async () => {
            if (!enabled || isReadonlyHost() || !tab || tab === this.storedTab) {
                return;
            }
            const value: PanelState = {tab};
            const status = await writeStoredFile(this.host.plugin, storageName, value, this.host.logger);
            if (!status.ok) {
                throw new Error(status.detail);
            }
            if (verifyWrite) {
                const readBack = await readStoredFile(this.host.plugin, storageName, this.host.logger);
                const actual = typeof readBack === "object" && readBack !== null && !Array.isArray(readBack) ?
                    (readBack as PanelState).tab :
                    undefined;
                if (actual !== tab) {
                    throw new Error(`tab: wrote ${JSON.stringify(tab)} / read back ${JSON.stringify(actual)}`);
                }
            }
            if (this.host.isCurrentGeneration(generation)) {
                this.storedTab = tab;
            }
        });
        this.tabWriteQueue = task;
        return task.catch((error: unknown) =>
            this.host.reporter.report("settings.panel-state", error, true, this.host.root?.ownerDocument)
        );
    }
}
