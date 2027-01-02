/**
 * 分段滑块控件的 DOM 侧控制：选中态切换、平滑滑块定位动画、尺寸变化重排与溢出自动滚入视野。
 */
import type {PanelClasses} from "./classes";

export interface PanelSegmentedHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
}

const prefersReducedMotion = (doc: Document): boolean => {
    try {
        return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    } catch {
        return false;
    }
};

interface ThumbRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

export class PanelSegmented {
    private resizeObserver?: ResizeObserver;
    private syncFrame?: number;
    private syncView?: Window;
    private readonly lastRects = new WeakMap<HTMLElement, ThumbRect>();

    constructor(private readonly host: PanelSegmentedHost) {}

    /** 绑定当前面板内全部滑块轨道的尺寸监听并完成首帧无闪烁定位。 */
    bind(panel: HTMLElement): void {
        this.dispose();
        const c = this.host.classes;
        const tracks = panel.querySelectorAll<HTMLElement>(`.${c.segmentedTrack}`);
        if (tracks.length === 0) {
            return;
        }
        tracks.forEach((track) => this.syncTrack(track, false));
        if (typeof ResizeObserver !== "undefined") {
            this.resizeObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    const target = entry.target as HTMLElement;
                    if (target.isConnected) {
                        this.syncTrack(target, false);
                    }
                }
            });
            tracks.forEach((track) => this.resizeObserver?.observe(track));
        }
        this.scheduleSync(panel.ownerDocument);
    }

    /** 同步面板中全部可见滑块的位置（切换页签、展开折叠或搜索过滤后调用）。 */
    syncAll(animate = false): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        root.querySelectorAll<HTMLElement>(`.${c.segmentedTrack}`).forEach((track) => {
            this.syncTrack(track, animate);
        });
    }

    /** 切换指定分段滑块容器的选中值，并驱动滑块平滑滑动至目标项。 */
    selectValue(container: HTMLElement, value: string, animate = true): boolean {
        const c = this.host.classes;
        const options = [...container.querySelectorAll<HTMLButtonElement>("[data-psp-segmented-option]")];
        if (options.length === 0) {
            return false;
        }
        let changed = false;
        let matched: HTMLButtonElement | undefined;
        for (const option of options) {
            const nextActive = option.dataset.pspSegmentedOption === value;
            const wasActive = option.classList.contains(c.segmentedItemActive);
            if (nextActive !== wasActive) {
                changed = true;
            }
            option.classList.toggle(c.segmentedItemActive, nextActive);
            option.setAttribute("aria-checked", String(nextActive));
            option.tabIndex = nextActive && !option.disabled ? 0 : -1;
            if (nextActive) {
                matched = option;
            }
        }
        if (!matched) {
            const firstEnabled = options.find((option) => !option.disabled);
            if (firstEnabled) {
                firstEnabled.tabIndex = 0;
            }
        }
        const track = container.querySelector<HTMLElement>(`.${c.segmentedTrack}`);
        const allowAnimate = container.dataset.pspSegmentedAnimated !== "0";
        if (track) {
            this.syncTrack(track, allowAnimate && animate && changed);
        }
        if (matched && changed) {
            this.revealOption(container, matched, allowAnimate && animate);
        }
        return changed;
    }

    /** 按当前激活项的本地几何坐标更新滑块指示器位置与尺寸。 */
    syncTrack(track: HTMLElement, animate: boolean): void {
        const c = this.host.classes;
        const thumb = track.querySelector<HTMLElement>(`.${c.segmentedThumb}`);
        if (!thumb) {
            return;
        }
        const active = track.querySelector<HTMLElement>(`.${c.segmentedItemActive}`);
        if (!active) {
            track.classList.remove(c.segmentedAnimated);
            delete track.dataset.pspThumbReady;
            this.lastRects.delete(track);
            return;
        }
        const width = active.offsetWidth;
        const height = active.offsetHeight;
        if (width <= 0 || height <= 0) {
            return;
        }
        const left = active.offsetLeft;
        const top = active.offsetTop;
        const prev = this.lastRects.get(track);
        if (
            !animate &&
            track.dataset.pspThumbReady === "1" &&
            prev &&
            prev.left === left &&
            prev.top === top &&
            prev.width === width &&
            prev.height === height
        ) {
            return;
        }
        const canAnimate = animate &&
            track.dataset.pspThumbReady === "1" &&
            !prefersReducedMotion(track.ownerDocument);

        if (canAnimate) {
            if (!track.classList.contains(c.segmentedAnimated)) {
                track.classList.add(c.segmentedAnimated);
                void thumb.offsetWidth;
            }
        } else {
            track.classList.remove(c.segmentedAnimated);
        }

        thumb.style.width = `${width}px`;
        thumb.style.height = `${height}px`;
        thumb.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        this.lastRects.set(track, {left, top, width, height});
        track.dataset.pspThumbReady = "1";
    }

    /** 选项超出可视宽时平滑滚动使其完整露出。 */
    private revealOption(container: HTMLElement, option: HTMLElement, smooth: boolean): void {
        const viewWidth = container.clientWidth;
        if (viewWidth <= 0 || container.scrollWidth <= viewWidth + 1) {
            return;
        }
        const containerRect = container.getBoundingClientRect();
        const optionRect = option.getBoundingClientRect();
        if (optionRect.width <= 0) {
            return;
        }
        const pad = 6;
        const start = optionRect.left - containerRect.left;
        const end = optionRect.right - containerRect.right;
        let delta = 0;
        if (start < pad) {
            delta = start - pad;
        } else if (end > -pad) {
            delta = end + pad;
        }
        if (Math.abs(delta) < 1) {
            return;
        }
        const maxScroll = Math.max(0, container.scrollWidth - viewWidth);
        const target = Math.max(0, Math.min(maxScroll, container.scrollLeft + delta));
        const useSmooth = smooth &&
            !prefersReducedMotion(container.ownerDocument) &&
            typeof container.scrollTo === "function";
        if (useSmooth) {
            container.scrollTo({left: target, behavior: "smooth"});
        } else {
            container.scrollLeft = target;
        }
    }

    private scheduleSync(doc: Document): void {
        this.cancelSyncFrame();
        const view = doc.defaultView;
        if (!view || typeof view.requestAnimationFrame !== "function") {
            return;
        }
        this.syncView = view;
        this.syncFrame = view.requestAnimationFrame(() => {
            this.syncFrame = undefined;
            this.syncView = undefined;
            this.syncAll(false);
        });
    }

    private cancelSyncFrame(): void {
        if (this.syncFrame === undefined) {
            return;
        }
        this.syncView?.cancelAnimationFrame(this.syncFrame);
        this.syncFrame = undefined;
        this.syncView = undefined;
    }

    dispose(): void {
        this.cancelSyncFrame();
        this.resizeObserver?.disconnect();
        this.resizeObserver = undefined;
    }
}
