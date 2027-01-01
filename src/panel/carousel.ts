/**
 * 轮播控件的 DOM 侧控制：索引切换、循环衔接、触摸滑动、自动播放与多窗口安全清理。
 */
import type {PanelClasses} from "./classes";

export interface PanelCarouselHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    commitCarouselValue(encodedKey: string, value: string): void;
}

const prefersReducedMotion = (doc: Document): boolean => {
    try {
        return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    } catch {
        return false;
    }
};

const SWIPE_THRESHOLD_PX = 36;

export class PanelCarousel {
    private cleanups: (() => void)[] = [];

    constructor(private readonly host: PanelCarouselHost) {}

    bind(panel: HTMLElement): void {
        this.dispose();
        const containers = panel.querySelectorAll<HTMLElement>("[data-psp-carousel]");
        if (containers.length === 0) {
            return;
        }
        containers.forEach((container) => this.bindContainer(container));
    }

    selectValue(container: HTMLElement, value: string, emitCommit = false): boolean {
        const slides = [...container.querySelectorAll<HTMLElement>("[data-psp-carousel-slide]")];
        const index = slides.findIndex((slide) => slide.dataset.pspCarouselSlide === value);
        if (index < 0) {
            return false;
        }
        return this.goToIndex(container, index, emitCommit);
    }

    step(container: HTMLElement, delta: number, emitCommit = true): boolean {
        const slides = [...container.querySelectorAll<HTMLElement>("[data-psp-carousel-slide]")];
        if (slides.length <= 1) {
            return false;
        }
        const loop = container.dataset.pspCarouselLoop !== "0";
        const current = this.currentIndex(container);
        let next = current + delta;
        if (loop) {
            next = (next % slides.length + slides.length) % slides.length;
        } else {
            next = Math.max(0, Math.min(slides.length - 1, next));
        }
        return this.goToIndex(container, next, emitCommit);
    }

    goToIndex(container: HTMLElement, rawIndex: number, emitCommit = true): boolean {
        const c = this.host.classes;
        const slides = [...container.querySelectorAll<HTMLElement>("[data-psp-carousel-slide]")];
        if (slides.length === 0) {
            return false;
        }
        const index = Math.max(0, Math.min(slides.length - 1, rawIndex));
        const previous = this.currentIndex(container);
        container.dataset.pspCarouselIndex = String(index);

        const track = container.querySelector<HTMLElement>("[data-psp-carousel-track]");
        if (track) {
            track.style.transform = `translateX(-${index * 100}%)`;
        }
        slides.forEach((slide, idx) => {
            const active = idx === index;
            slide.classList.toggle(c.carouselSlideActive, active);
            slide.setAttribute("aria-hidden", active ? "false" : "true");
        });
        container.querySelectorAll<HTMLButtonElement>("[data-psp-carousel-dot]").forEach((dot, idx) => {
            const active = idx === index;
            dot.classList.toggle(c.carouselDotActive, active);
            dot.setAttribute("aria-selected", active ? "true" : "false");
        });
        const loop = container.dataset.pspCarouselLoop !== "0";
        const disabled = container.getAttribute("aria-disabled") === "true";
        const prevBtn = container.querySelector<HTMLButtonElement>('[data-psp-carousel-nav="-1"]');
        const nextBtn = container.querySelector<HTMLButtonElement>('[data-psp-carousel-nav="1"]');
        if (prevBtn) {
            prevBtn.disabled = disabled || (!loop && index <= 0) || slides.length <= 1;
        }
        if (nextBtn) {
            nextBtn.disabled = disabled || (!loop && index >= slides.length - 1) || slides.length <= 1;
        }

        const changed = index !== previous;
        if (
            changed &&
            emitCommit &&
            !disabled &&
            container.dataset.pspCarouselSelectable === "1"
        ) {
            const encoded = container.dataset.pspCarousel;
            const value = slides[index]?.dataset.pspCarouselSlide;
            if (encoded && value !== undefined) {
                this.host.commitCarouselValue(encoded, value);
            }
        }
        return changed;
    }

    private currentIndex(container: HTMLElement): number {
        const parsed = Number(container.dataset.pspCarouselIndex);
        return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
    }

    private bindContainer(container: HTMLElement): void {
        const viewport = container.querySelector<HTMLElement>("[data-psp-carousel-viewport]");
        const view = container.ownerDocument.defaultView;
        const autoplayMs = Number(container.dataset.pspCarouselAutoplay);
        const selectable = container.dataset.pspCarouselSelectable === "1";

        let pointerId: number | undefined;
        let startX = 0;
        let startY = 0;
        let paused = false;
        let timer: number | undefined;

        const clearTimer = (): void => {
            if (timer !== undefined) {
                view?.clearInterval(timer);
                timer = undefined;
            }
        };

        const armAutoplay = (): void => {
            clearTimer();
            if (
                !view ||
                selectable ||
                !Number.isFinite(autoplayMs) ||
                autoplayMs < 1000 ||
                paused ||
                prefersReducedMotion(container.ownerDocument)
            ) {
                return;
            }
            const slides = container.querySelectorAll("[data-psp-carousel-slide]");
            if (slides.length <= 1) {
                return;
            }
            timer = view.setInterval(() => {
                if (!container.isConnected || paused || container.getAttribute("aria-disabled") === "true") {
                    return;
                }
                this.step(container, 1, false);
            }, autoplayMs);
        };

        const pause = (): void => {
            paused = true;
            clearTimer();
        };
        const resume = (): void => {
            paused = false;
            armAutoplay();
        };

        const onPointerDown = (event: PointerEvent): void => {
            if (event.button !== 0 && event.pointerType === "mouse") {
                return;
            }
            if ((event.target as Element | null)?.closest?.("a, button")) {
                return;
            }
            pointerId = event.pointerId;
            startX = event.clientX;
            startY = event.clientY;
        };

        const onPointerEnd = (event: PointerEvent): void => {
            if (pointerId === undefined || event.pointerId !== pointerId) {
                return;
            }
            pointerId = undefined;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) {
                return;
            }
            event.stopPropagation();
            if (container.getAttribute("aria-disabled") === "true") {
                return;
            }
            this.step(container, dx < 0 ? 1 : -1, true);
        };

        const onTouchStart = (event: TouchEvent): void => {
            if (event.touches.length !== 1) {
                return;
            }
            startX = event.touches[0].clientX;
            startY = event.touches[0].clientY;
        };

        const onTouchEnd = (event: TouchEvent): void => {
            if (event.changedTouches.length !== 1) {
                return;
            }
            const dx = event.changedTouches[0].clientX - startX;
            const dy = event.changedTouches[0].clientY - startY;
            if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) {
                return;
            }
            event.stopPropagation();
            if (container.getAttribute("aria-disabled") === "true") {
                return;
            }
            this.step(container, dx < 0 ? 1 : -1, true);
        };

        container.addEventListener("mouseenter", pause);
        container.addEventListener("mouseleave", resume);
        container.addEventListener("focusin", pause);
        container.addEventListener("focusout", resume);
        viewport?.addEventListener("pointerdown", onPointerDown);
        viewport?.addEventListener("pointerup", onPointerEnd);
        viewport?.addEventListener("pointercancel", onPointerEnd);
        viewport?.addEventListener("touchstart", onTouchStart, {passive: true});
        viewport?.addEventListener("touchend", onTouchEnd, {passive: true});

        armAutoplay();

        this.cleanups.push(() => {
            clearTimer();
            container.removeEventListener("mouseenter", pause);
            container.removeEventListener("mouseleave", resume);
            container.removeEventListener("focusin", pause);
            container.removeEventListener("focusout", resume);
            viewport?.removeEventListener("pointerdown", onPointerDown);
            viewport?.removeEventListener("pointerup", onPointerEnd);
            viewport?.removeEventListener("pointercancel", onPointerEnd);
            viewport?.removeEventListener("touchstart", onTouchStart);
            viewport?.removeEventListener("touchend", onTouchEnd);
        });
    }

    dispose(): void {
        const list = this.cleanups.splice(0);
        list.forEach((cleanup) => cleanup());
    }
}
