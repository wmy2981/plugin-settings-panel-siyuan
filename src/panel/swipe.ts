/**
 * 移动端设置面板内容区左右滑动切换分类页签（双页跟手过渡 + 橡皮筋回弹 + 轻拂速度判定）。
 */
import {isMobileFrontend} from "../core/frontend";
import type {PanelLogger} from "../types";
import type {PanelClasses} from "./classes";
import {
    alignMobileScrollAfterTabSwitch,
    computeMobileStickyThreshold,
} from "./layout";
import {escapeAttrValue} from "./rows";

const LOCK_DISTANCE = 5;
const VERTICAL_LOCK_DISTANCE = 8;
const HORIZONTAL_LOCK_RATIO = 0.85;
const COMMIT_DISTANCE_RATIO = 0.14;
const COMMIT_DISTANCE_CAP = 52;
const FLICK_MIN_DISTANCE = 18;
const FLICK_MIN_VELOCITY = 0.18;
const VELOCITY_WINDOW_MS = 100;
const RUBBER_DAMPING = 0.25;
const MAX_RUBBER_OFFSET = 48;
const SWIPE_SETTLE_MIN_MS = 140;
const SWIPE_SETTLE_SPAN_MS = 140;
const SWIPE_SETTLE_FALLBACK_PADDING_MS = 60;
const SUPPRESS_CLICK_MS = 300;

interface SettleState {
    panes: HTMLElement;
    currentPane: HTMLElement;
    adjacentPane?: HTMLElement;
    committed: boolean;
    fromId: string;
    targetId?: string;
    scrollContainer: HTMLElement | null;
    previousOverflowAnchor: string;
    stickyThreshold: number;
    timer?: number;
    view?: Window;
    onTransitionEnd: (event: TransitionEvent) => void;
}

interface DragState {
    panes: HTMLElement;
    currentId: string;
    currentPane: HTMLElement;
    tabIds: string[];
    currentIndex: number;
    rtl: boolean;
    reducedMotion: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    samples: {x: number; t: number;}[];
    axis: "pending" | "x" | "y";
    width: number;
    scrollContainer: HTMLElement | null;
    previousOverflowAnchor: string;
    stickyThreshold: number;
    stickyOffset: number;
    offset: number;
    visualDir: -1 | 0 | 1;
    adjacentId?: string;
    adjacentPane?: HTMLElement;
    staged: boolean;
}

export interface PanelSwipeHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly logger: PanelLogger;
    readonly currentTab: string | undefined;
    isFlatEffective(): boolean;
    isSwipeEnabled(): boolean;
    isSearchActive(): boolean;
    activateTab(id: string): void;
    commitSwipeTab(id: string): void;
}

const prefersReducedMotion = (doc: Document): boolean => {
    try {
        return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    } catch {
        return false;
    }
};

const isRtl = (element: HTMLElement): boolean => {
    try {
        const view = element.ownerDocument.defaultView;
        if (view && typeof view.getComputedStyle === "function") {
            return view.getComputedStyle(element).direction === "rtl";
        }
    } catch {
        // fallback to dir attribute
    }
    return element.closest("[dir]")?.getAttribute("dir") === "rtl";
};

const shouldIgnoreTouchTarget = (target: EventTarget | null, boundary: HTMLElement, c: PanelClasses): boolean => {
    if (!(target instanceof Element)) {
        return false;
    }
    if (
        target.closest(`.${c.search}`) ||
        target.closest(".layout-tab-bar") ||
        target.closest("[data-psp-carousel]") ||
        target.closest("[data-psp-slider-wrap]") ||
        target.closest("[data-psp-range-wrap]") ||
        target.closest("[data-psp-color-alpha-wrap]") ||
        target.closest("[data-psp-combobox-menu]") ||
        target.closest("[data-psp-file-dropzone]") ||
        target.closest("[data-psp-scroll-lock]") ||
        target.closest("[data-psp-slist-item][draggable='true']") ||
        target.closest("[data-psp-olist-item][draggable='true']")
    ) {
        return true;
    }
    const active = target.ownerDocument.activeElement;
    const codeEditor = target.closest<HTMLElement>("[data-psp-code-editor]");
    if (codeEditor) {
        const textarea = codeEditor.querySelector<HTMLTextAreaElement>("[data-psp-textarea]");
        if (textarea) {
            if (textarea === active && !textarea.disabled) {
                return true;
            }
            if (textarea.scrollWidth > textarea.clientWidth + 4) {
                const view = textarea.ownerDocument.defaultView;
                const overflowX = view?.getComputedStyle?.(textarea)?.overflowX;
                if (overflowX === "auto" || overflowX === "scroll") {
                    return true;
                }
            }
        }
    }
    let node: Element | null = target;
    while (node && node !== boundary) {
        const tag = node.tagName;
        if (tag === "INPUT" && (node as HTMLInputElement).type.toLowerCase() === "range") {
            return true;
        }
        const isEditableText = tag === "TEXTAREA" ||
            (node as HTMLElement).isContentEditable ||
            (tag === "INPUT" &&
                !["checkbox", "radio", "button", "submit"].includes((node as HTMLInputElement).type.toLowerCase()));
        if (isEditableText && node === active && !(node as HTMLInputElement | HTMLTextAreaElement).disabled) {
            return true;
        }
        if (
            !isEditableText &&
            tag !== "SELECT" &&
            node instanceof HTMLElement &&
            node.scrollWidth > node.clientWidth + 4
        ) {
            const view = node.ownerDocument.defaultView;
            const overflowX = view?.getComputedStyle?.(node)?.overflowX;
            if (overflowX === "auto" || overflowX === "scroll") {
                return true;
            }
        }
        node = node.parentElement;
    }
    return false;
};

const measureHeight = (element: HTMLElement): number =>
    Math.max(element.offsetHeight, element.scrollHeight, Math.round(element.getBoundingClientRect().height));

export class PanelSwipe {
    private boundSurface?: HTMLElement;
    private drag?: DragState;
    private settle?: SettleState;
    private suppressClickUntil = 0;

    private readonly onTouchStart = (event: TouchEvent): void => this.handleTouchStart(event);
    private readonly onTouchMove = (event: TouchEvent): void => this.handleTouchMove(event);
    private readonly onTouchEnd = (event: TouchEvent): void => this.handleTouchEnd(event, false);
    private readonly onTouchCancel = (event: TouchEvent): void => this.handleTouchEnd(event, true);
    private readonly onClickCapture = (event: MouseEvent): void => this.handleClickCapture(event);

    constructor(private readonly host: PanelSwipeHost) {}

    bind(panel: HTMLElement): void {
        this.dispose();
        if (!isMobileFrontend() || this.host.isFlatEffective()) {
            return;
        }
        const surface = panel.closest<HTMLElement>(".b3-dialog__content") ?? panel;
        this.boundSurface = surface;
        surface.addEventListener("touchstart", this.onTouchStart, {passive: true});
        surface.addEventListener("touchmove", this.onTouchMove, {passive: false});
        surface.addEventListener("touchend", this.onTouchEnd, {passive: true});
        surface.addEventListener("touchcancel", this.onTouchCancel, {passive: true});
        surface.addEventListener("click", this.onClickCapture, true);
    }

    cancel(): void {
        if (this.settle) {
            this.finishSettle(this.settle);
        }
        if (this.drag) {
            this.cleanupDrag(this.drag);
            this.drag = undefined;
        }
    }

    dispose(): void {
        this.cancel();
        this.suppressClickUntil = 0;
        const surface = this.boundSurface;
        if (!surface) {
            return;
        }
        surface.removeEventListener("touchstart", this.onTouchStart);
        surface.removeEventListener("touchmove", this.onTouchMove);
        surface.removeEventListener("touchend", this.onTouchEnd);
        surface.removeEventListener("touchcancel", this.onTouchCancel);
        surface.removeEventListener("click", this.onClickCapture, true);
        this.boundSurface = undefined;
    }

    private handleClickCapture(event: MouseEvent): void {
        if (Date.now() < this.suppressClickUntil) {
            this.suppressClickUntil = 0;
            event.preventDefault();
            event.stopPropagation();
        }
    }

    private handleTouchStart(event: TouchEvent): void {
        if (!this.canSwipe() || event.touches.length !== 1) {
            if (this.drag) {
                this.cleanupDrag(this.drag);
                this.drag = undefined;
            }
            return;
        }
        const surface = this.boundSurface;
        const root = this.host.root;
        const c = this.host.classes;
        if (!surface || !root || shouldIgnoreTouchTarget(event.target, surface, c)) {
            return;
        }
        if (this.settle) {
            this.finishSettle(this.settle);
        }
        const tabIds = [...root.querySelectorAll<HTMLElement>("[data-psp-tab]")]
            .map((item) => item.dataset.pspTab)
            .filter((id): id is string => Boolean(id));
        if (tabIds.length < 2) {
            return;
        }
        const currentId = this.host.currentTab ?? tabIds[0];
        const currentIndex = tabIds.indexOf(currentId);
        if (currentIndex < 0) {
            return;
        }
        const panes = root.querySelector<HTMLElement>(`.${c.panes}`);
        const currentPane = panes?.querySelector<HTMLElement>(`[data-psp-tab-panel="${escapeAttrValue(currentId)}"]`);
        if (!panes || !currentPane) {
            return;
        }
        const touch = event.touches[0];
        const now = Date.now();
        const scrollContainer = root.querySelector<HTMLElement>(".b3-dialog__content");
        const tabBar = root.querySelector<HTMLElement>(`.${c.mobile} > .layout-tab-bar`);
        const stickyThreshold = computeMobileStickyThreshold(panes, tabBar, scrollContainer, c);
        const stickyOffset = scrollContainer ? Math.max(0, scrollContainer.scrollTop - stickyThreshold) : 0;
        const width = panes.clientWidth || surface.clientWidth || root.clientWidth || 320;
        this.drag = {
            panes,
            currentId,
            currentPane,
            tabIds,
            currentIndex,
            rtl: isRtl(panes),
            reducedMotion: prefersReducedMotion(panes.ownerDocument),
            startX: touch.clientX,
            startY: touch.clientY,
            startTime: now,
            lastX: touch.clientX,
            lastTime: now,
            samples: [{x: touch.clientX, t: now}],
            axis: "pending",
            width,
            scrollContainer,
            previousOverflowAnchor: scrollContainer?.style.overflowAnchor ?? "",
            stickyThreshold,
            stickyOffset,
            offset: 0,
            visualDir: 0,
            staged: false,
        };
    }

    private handleTouchMove(event: TouchEvent): void {
        const drag = this.drag;
        if (!drag) {
            return;
        }
        if (!this.canSwipe() || event.touches.length !== 1) {
            this.cleanupDrag(drag);
            this.drag = undefined;
            return;
        }
        const touch = event.touches[0];
        const dx = touch.clientX - drag.startX;
        const dy = touch.clientY - drag.startY;
        const now = Date.now();

        if (drag.axis === "pending") {
            const absX = Math.abs(dx);
            const absY = Math.abs(dy);
            if (absX >= LOCK_DISTANCE && absX >= absY * HORIZONTAL_LOCK_RATIO) {
                drag.axis = "x";
            } else if (absY >= VERTICAL_LOCK_DISTANCE && absY > absX) {
                drag.axis = "y";
                return;
            } else {
                return;
            }
        }
        if (drag.axis !== "x") {
            return;
        }
        if (event.cancelable) {
            event.preventDefault();
        }
        drag.lastX = touch.clientX;
        drag.lastTime = now;
        drag.samples.push({x: touch.clientX, t: now});
        while (drag.samples.length > 2 && now - drag.samples[0].t > VELOCITY_WINDOW_MS) {
            drag.samples.shift();
        }

        const visualDir: -1 | 0 | 1 = dx < 0 ? 1 : (dx > 0 ? -1 : 0);
        const targetId = this.resolveAdjacentTabId(drag, visualDir);
        drag.visualDir = visualDir;

        if (drag.reducedMotion) {
            drag.offset = dx;
            drag.adjacentId = targetId;
            return;
        }

        this.ensureStaged(drag);
        this.syncAdjacentPane(drag, targetId);

        if (drag.adjacentPane && targetId) {
            const clamped = Math.max(-drag.width, Math.min(drag.width, dx));
            drag.offset = clamped;
            drag.currentPane.style.transform = `translate3d(${clamped}px, 0, 0)`;
            drag.adjacentPane.style.transform = `translate3d(${clamped + visualDir * drag.width}px, 0, 0)`;
        } else {
            const damped = Math.sign(dx) * Math.min(MAX_RUBBER_OFFSET, Math.abs(dx) * RUBBER_DAMPING);
            drag.offset = damped;
            drag.currentPane.style.transform = `translate3d(${damped}px, 0, 0)`;
        }
    }

    private handleTouchEnd(_event: TouchEvent, cancelled: boolean): void {
        const drag = this.drag;
        if (!drag) {
            return;
        }
        this.drag = undefined;
        if (drag.axis !== "x") {
            return;
        }
        this.suppressClickUntil = Date.now() + SUPPRESS_CLICK_MS;

        const rawDx = drag.lastX - drag.startX;
        const firstSample = drag.samples[0] ?? {x: drag.startX, t: drag.startTime};
        const recentDx = drag.lastX - firstSample.x;
        const recentDt = Math.max(1, drag.lastTime - firstSample.t);
        const totalDt = Math.max(1, drag.lastTime - drag.startTime);
        const sameDirection = recentDx === 0 || Math.sign(recentDx) === Math.sign(rawDx);
        const recentVelocity = sameDirection ? Math.abs(recentDx) / recentDt : 0;
        const averageVelocity = sameDirection ? Math.abs(rawDx) / totalDt : 0;
        const velocity = Math.max(recentVelocity, averageVelocity);
        const distanceThreshold = Math.min(drag.width * COMMIT_DISTANCE_RATIO, COMMIT_DISTANCE_CAP);
        const passedDistance = Math.abs(rawDx) >= distanceThreshold;
        const passedFlick = Math.abs(rawDx) >= FLICK_MIN_DISTANCE && velocity >= FLICK_MIN_VELOCITY;
        const shouldCommit = !cancelled && Boolean(drag.adjacentId) && (passedDistance || passedFlick);

        if (drag.reducedMotion) {
            if (shouldCommit && drag.adjacentId) {
                this.host.activateTab(drag.adjacentId);
                this.alignScrollAfterCommit(drag.scrollContainer, drag.stickyThreshold);
            }
            return;
        }

        if (!drag.staged) {
            return;
        }
        if (shouldCommit && drag.adjacentPane && drag.adjacentId) {
            this.startSettle(drag, true);
        } else {
            this.startSettle(drag, false);
        }
    }

    private canSwipe(): boolean {
        return isMobileFrontend() && this.host.isSwipeEnabled() && !this.host.isFlatEffective() &&
            !this.host.isSearchActive();
    }

    private resolveAdjacentTabId(drag: DragState, visualDir: -1 | 0 | 1): string | undefined {
        if (visualDir === 0) {
            return undefined;
        }
        const indexDelta = drag.rtl ? -visualDir : visualDir;
        const nextIndex = drag.currentIndex + indexDelta;
        return drag.tabIds[nextIndex];
    }

    private ensureStaged(drag: DragState): void {
        if (drag.staged) {
            return;
        }
        const c = this.host.classes;
        drag.staged = true;
        if (drag.scrollContainer) {
            drag.scrollContainer.style.overflowAnchor = "none";
        }
        drag.panes.classList.add(c.panesSwiping);
        drag.currentPane.classList.add(c.viewSwipeActive);
    }

    private syncAdjacentPane(drag: DragState, targetId: string | undefined): void {
        if (drag.adjacentId === targetId) {
            return;
        }
        const c = this.host.classes;
        if (drag.adjacentPane) {
            drag.adjacentPane.classList.remove(c.viewSwipeAdjacent, c.viewSwipeSettling);
            drag.adjacentPane.classList.add("fn__none");
            drag.adjacentPane.style.transform = "";
            drag.adjacentPane.style.top = "";
            drag.adjacentPane = undefined;
        }
        drag.adjacentId = targetId;
        if (!targetId) {
            drag.panes.style.minHeight = "";
            return;
        }
        const pane = drag.panes.querySelector<HTMLElement>(`[data-psp-tab-panel="${escapeAttrValue(targetId)}"]`);
        if (!pane) {
            drag.adjacentId = undefined;
            drag.panes.style.minHeight = "";
            return;
        }
        pane.classList.remove("fn__none");
        pane.classList.add(c.viewSwipeAdjacent);
        pane.style.top = `${drag.stickyOffset}px`;
        drag.adjacentPane = pane;
        const currentHeight = measureHeight(drag.currentPane);
        const adjacentHeight = measureHeight(pane);
        const neededHeight = Math.max(currentHeight, drag.stickyOffset + adjacentHeight);
        drag.panes.style.minHeight = neededHeight > 0 ? `${neededHeight}px` : "";
    }

    private startSettle(drag: DragState, committed: boolean): void {
        const c = this.host.classes;
        const {panes, currentPane, adjacentPane, width, visualDir} = drag;
        if (committed && drag.adjacentId) {
            this.host.commitSwipeTab(drag.adjacentId);
        }

        const targetCurrentOffset = committed && adjacentPane ? -visualDir * width : 0;
        const settle: SettleState = {
            panes,
            currentPane,
            adjacentPane,
            committed,
            fromId: drag.currentId,
            targetId: committed ? drag.adjacentId : undefined,
            scrollContainer: drag.scrollContainer,
            previousOverflowAnchor: drag.previousOverflowAnchor,
            stickyThreshold: drag.stickyThreshold,
            onTransitionEnd: (event: TransitionEvent): void => {
                if (event.target !== currentPane || event.propertyName !== "transform") {
                    return;
                }
                this.finishSettle(settle);
            },
        };
        this.settle = settle;

        if (Math.abs(targetCurrentOffset - drag.offset) < 0.5) {
            this.finishSettle(settle);
            return;
        }

        const remainingRatio = Math.min(1, Math.abs(targetCurrentOffset - drag.offset) / Math.max(1, width));
        const durationMs = Math.round(SWIPE_SETTLE_MIN_MS + remainingRatio * SWIPE_SETTLE_SPAN_MS);

        currentPane.classList.add(c.viewSwipeSettling);
        currentPane.style.transitionDuration = `${durationMs}ms`;
        if (adjacentPane) {
            adjacentPane.classList.add(c.viewSwipeSettling);
            adjacentPane.style.transitionDuration = `${durationMs}ms`;
        }
        void panes.offsetWidth;

        if (committed && adjacentPane) {
            currentPane.style.transform = `translate3d(${targetCurrentOffset}px, 0, 0)`;
            adjacentPane.style.transform = "translate3d(0, 0, 0)";
        } else {
            currentPane.style.transform = "translate3d(0, 0, 0)";
            if (adjacentPane) {
                adjacentPane.style.transform = `translate3d(${visualDir * width}px, 0, 0)`;
            }
        }

        currentPane.addEventListener("transitionend", settle.onTransitionEnd);
        const view = panes.ownerDocument.defaultView;
        if (view && typeof view.setTimeout === "function") {
            settle.view = view;
            settle.timer = view.setTimeout(
                () => this.finishSettle(settle),
                durationMs + SWIPE_SETTLE_FALLBACK_PADDING_MS,
            );
        }
    }

    private finishSettle(settle: SettleState): void {
        if (this.settle !== settle) {
            return;
        }
        const c = this.host.classes;
        this.settle = undefined;
        settle.currentPane.removeEventListener("transitionend", settle.onTransitionEnd);
        if (settle.timer !== undefined) {
            settle.view?.clearTimeout(settle.timer);
            settle.timer = undefined;
        }
        settle.panes.classList.remove(c.panesSwiping);
        settle.panes.style.minHeight = "";
        settle.currentPane.classList.remove(c.viewSwipeActive, c.viewSwipeSettling);
        settle.currentPane.style.transform = "";
        settle.currentPane.style.transitionDuration = "";

        if (settle.adjacentPane) {
            settle.adjacentPane.classList.remove(c.viewSwipeAdjacent, c.viewSwipeSettling);
            settle.adjacentPane.style.transform = "";
            settle.adjacentPane.style.transitionDuration = "";
            settle.adjacentPane.style.top = "";
        }

        if (settle.committed && settle.adjacentPane && settle.targetId) {
            settle.currentPane.classList.add("fn__none");
            settle.adjacentPane.classList.remove("fn__none");
            this.alignScrollAfterCommit(settle.scrollContainer, settle.stickyThreshold);
            this.host.logger.info("switched tab via swipe", {from: settle.fromId, to: settle.targetId});
        } else if (settle.adjacentPane) {
            settle.adjacentPane.classList.add("fn__none");
        }
        if (settle.scrollContainer) {
            settle.scrollContainer.style.overflowAnchor = settle.previousOverflowAnchor;
        }
    }

    private cleanupDrag(drag: DragState): void {
        const c = this.host.classes;
        if (drag.staged) {
            drag.panes.classList.remove(c.panesSwiping);
            drag.panes.style.minHeight = "";
            drag.currentPane.classList.remove(c.viewSwipeActive, c.viewSwipeSettling);
            drag.currentPane.style.transform = "";
            if (drag.scrollContainer) {
                drag.scrollContainer.style.overflowAnchor = drag.previousOverflowAnchor;
            }
        }
        if (drag.adjacentPane) {
            drag.adjacentPane.classList.remove(c.viewSwipeAdjacent, c.viewSwipeSettling);
            drag.adjacentPane.classList.add("fn__none");
            drag.adjacentPane.style.transform = "";
            drag.adjacentPane.style.top = "";
            drag.adjacentPane = undefined;
        }
    }

    private alignScrollAfterCommit(scrollContainer: HTMLElement | null, stickyThreshold: number): void {
        alignMobileScrollAfterTabSwitch(scrollContainer, stickyThreshold);
    }
}
