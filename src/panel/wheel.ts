/**
 * 滚筒选择器控件的 DOM 侧控制：滚动吸附定位、鼠标滚轮步进、选中态同步与多窗口安全清理。
 */
import type {PanelClasses} from "./classes";

export interface PanelWheelHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    commitWheelValue(encodedKey: string, value: string): void;
}

const prefersReducedMotion = (doc: Document): boolean => {
    try {
        return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    } catch {
        return false;
    }
};

const DEFAULT_ITEM_HEIGHT = 28;
const SCROLL_SETTLE_MS = 90;

export class PanelWheel {
    private cleanups: (() => void)[] = [];
    private readonly programmaticTimers = new Map<HTMLElement, {timer: number; view: Window;}>();

    constructor(private readonly host: PanelWheelHost) {}

    bind(panel: HTMLElement): void {
        this.dispose();
        const containers = panel.querySelectorAll<HTMLElement>("[data-psp-wheel]");
        if (containers.length === 0) {
            return;
        }
        containers.forEach((container) => {
            this.bindContainer(container);
            this.syncContainerScroll(container, false);
        });
    }

    syncAll(animate = false): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        root.querySelectorAll<HTMLElement>("[data-psp-wheel]").forEach((container) => {
            this.syncContainerScroll(container, animate);
        });
    }

    selectValue(container: HTMLElement, value: string, animate = true): boolean {
        const c = this.host.classes;
        const options = [...container.querySelectorAll<HTMLButtonElement>("[data-psp-wheel-option]")];
        if (options.length === 0) {
            return false;
        }
        let changed = false;
        let activeIndex = -1;
        options.forEach((option, index) => {
            const active = option.dataset.pspWheelOption === value;
            if (option.classList.contains(c.wheelOptionActive) !== active) {
                changed = true;
            }
            option.classList.toggle(c.wheelOptionActive, active);
            option.setAttribute("aria-selected", active ? "true" : "false");
            if (active) {
                activeIndex = index;
            }
        });
        if (activeIndex >= 0) {
            this.scrollToIndex(container, activeIndex, animate && changed);
        }
        return changed;
    }

    stepContainer(container: HTMLElement, delta: number): string | undefined {
        if (container.getAttribute("aria-disabled") === "true") {
            return undefined;
        }
        const options = [...container.querySelectorAll<HTMLButtonElement>("[data-psp-wheel-option]")];
        if (options.length === 0) {
            return undefined;
        }
        const c = this.host.classes;
        const currentIndex = Math.max(
            0,
            options.findIndex((option) => option.classList.contains(c.wheelOptionActive)),
        );
        const nextIndex = Math.max(0, Math.min(options.length - 1, currentIndex + delta));
        const target = options[nextIndex];
        const value = target?.dataset.pspWheelOption;
        if (value === undefined) {
            return undefined;
        }
        this.selectValue(container, value, true);
        return value;
    }

    selectBoundary(container: HTMLElement, end: "first" | "last"): string | undefined {
        if (container.getAttribute("aria-disabled") === "true") {
            return undefined;
        }
        const options = [...container.querySelectorAll<HTMLButtonElement>("[data-psp-wheel-option]")];
        if (options.length === 0) {
            return undefined;
        }
        const target = end === "first" ? options[0] : options[options.length - 1];
        const value = target?.dataset.pspWheelOption;
        if (value === undefined) {
            return undefined;
        }
        this.selectValue(container, value, true);
        return value;
    }

    private itemHeightOf(container: HTMLElement): number {
        const parsed = Number(container.dataset.pspWheelItemHeight);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_ITEM_HEIGHT;
    }

    private syncContainerScroll(container: HTMLElement, animate: boolean): void {
        const c = this.host.classes;
        const options = [...container.querySelectorAll<HTMLButtonElement>("[data-psp-wheel-option]")];
        const activeIndex = options.findIndex((option) => option.classList.contains(c.wheelOptionActive));
        if (activeIndex >= 0) {
            this.scrollToIndex(container, activeIndex, animate);
        }
    }

    private clearProgrammatic(container: HTMLElement): void {
        const pending = this.programmaticTimers.get(container);
        if (pending) {
            pending.view.clearTimeout(pending.timer);
            this.programmaticTimers.delete(container);
        }
    }

    private scrollToIndex(container: HTMLElement, index: number, animate: boolean): void {
        const viewport = container.querySelector<HTMLElement>("[data-psp-wheel-viewport]");
        if (!viewport) {
            return;
        }
        const top = Math.max(0, index * this.itemHeightOf(container));
        this.clearProgrammatic(container);
        const view = container.ownerDocument.defaultView;
        const smooth = animate && !prefersReducedMotion(container.ownerDocument);
        if (view) {
            const timer = view.setTimeout(() => {
                this.programmaticTimers.delete(container);
            }, smooth ? 180 : 0);
            this.programmaticTimers.set(container, {timer, view});
        }
        if (smooth && typeof viewport.scrollTo === "function") {
            viewport.scrollTo({top, behavior: "smooth"});
        } else {
            viewport.scrollTop = top;
        }
    }

    private bindContainer(container: HTMLElement): void {
        const viewport = container.querySelector<HTMLElement>("[data-psp-wheel-viewport]");
        const encoded = container.dataset.pspWheel;
        if (!viewport || !encoded) {
            return;
        }
        const view = container.ownerDocument.defaultView;
        let settleTimer: number | undefined;

        const clearTimer = (): void => {
            if (settleTimer !== undefined) {
                view?.clearTimeout(settleTimer);
                settleTimer = undefined;
            }
        };

        const commitNearest = (): void => {
            if (!container.isConnected || container.getAttribute("aria-disabled") === "true") {
                return;
            }
            const options = [...container.querySelectorAll<HTMLButtonElement>("[data-psp-wheel-option]")];
            if (options.length === 0) {
                return;
            }
            const height = this.itemHeightOf(container);
            const index = Math.max(0, Math.min(options.length - 1, Math.round(viewport.scrollTop / height)));
            const option = options[index];
            const value = option?.dataset.pspWheelOption;
            if (value === undefined) {
                return;
            }
            const changed = this.selectValue(container, value, true);
            if (changed) {
                this.host.commitWheelValue(encoded, value);
            }
        };

        const onScroll = (): void => {
            if (this.programmaticTimers.has(container) || container.getAttribute("aria-disabled") === "true") {
                return;
            }
            clearTimer();
            if (view) {
                settleTimer = view.setTimeout(() => {
                    settleTimer = undefined;
                    commitNearest();
                }, SCROLL_SETTLE_MS);
            } else {
                commitNearest();
            }
        };

        const onWheel = (event: WheelEvent): void => {
            if (container.getAttribute("aria-disabled") === "true" || event.deltaY === 0) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const delta = event.deltaY > 0 ? 1 : -1;
            const c = this.host.classes;
            const prev = container.querySelector<HTMLButtonElement>(`.${c.wheelOptionActive}`)?.dataset.pspWheelOption;
            const next = this.stepContainer(container, delta);
            if (next !== undefined && next !== prev) {
                this.host.commitWheelValue(encoded, next);
            }
        };

        viewport.addEventListener("scroll", onScroll, {passive: true});
        viewport.addEventListener("wheel", onWheel, {passive: false});
        this.cleanups.push(() => {
            clearTimer();
            viewport.removeEventListener("scroll", onScroll);
            viewport.removeEventListener("wheel", onWheel);
        });
    }

    dispose(): void {
        for (const pending of this.programmaticTimers.values()) {
            pending.view.clearTimeout(pending.timer);
        }
        this.programmaticTimers.clear();
        const list = this.cleanups.splice(0);
        list.forEach((cleanup) => cleanup());
    }
}
