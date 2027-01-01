/**
 * 设置项折叠的 DOM 侧控制：箭头状态、平滑高度/透明度过渡、RTL 键盘方向、批量状态同步。
 */
import type {CollapseStateStore} from "../core/collapse-store";
import type {ErrorReporter} from "../core/error";
import {isReadonlyHost} from "../core/storage-io";
import type {PanelLogger} from "../types";
import type {PanelClasses} from "./classes";
import {
    bindKey,
    refreshChildMarks,
    refreshLastRow,
    rowsByItem,
} from "./rows";

const COLLAPSE_ANIM_MS = 200;

export interface PanelCollapseHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly logger: PanelLogger;
    readonly reporter: ErrorReporter;
    readonly collapseAnimate: boolean;
    readonly readonlyGuard: boolean;
    /** 需跟随折叠开关同步禁用态的批量折叠按钮所在条目 id 列表。 */
    readonly collapseActionItemIds: readonly string[];
    t(key: string, fallback?: string): string;
    isFrozen(): boolean;
    isSearchActive(): boolean;
    isCurrentGeneration(generation: number): boolean;
}

export class PanelCollapse {
    readonly store: CollapseStateStore;
    private readonly collapseTimers = new Map<string, number>();
    private readonly animatingRows = new Map<string, HTMLElement[]>();

    constructor(
        private readonly host: PanelCollapseHost,
        store: CollapseStateStore,
    ) {
        this.store = store;
    }

    collapseLabel(collapsed: boolean): string {
        return this.host.t(collapsed ? "panel.collapse.expand" : "panel.collapse.collapse");
    }

    private prefersReducedMotion(doc: Document): boolean {
        try {
            return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
        } catch {
            return false;
        }
    }

    async loadCollapseStates(generation: number): Promise<void> {
        await this.store.load();
        if (!this.host.isCurrentGeneration(generation) || !this.host.root) {
            return;
        }
        this.syncAllCollapseStates();
    }

    isRtlDirection(element: HTMLElement): boolean {
        try {
            const dir = element.ownerDocument.defaultView?.getComputedStyle?.(element)?.direction;
            if (dir === "rtl" || dir === "ltr") {
                return dir === "rtl";
            }
        } catch {
            // ignore
        }
        return element.ownerDocument.documentElement.getAttribute("dir") === "rtl";
    }

    isItemCollapsedInDom(itemId: string): boolean {
        const root = this.host.root;
        if (!root) {
            return false;
        }
        for (const button of root.querySelectorAll<HTMLButtonElement>("[data-psp-collapse-toggle]")) {
            if (button.dataset.pspCollapseToggle === itemId && button.getAttribute("aria-expanded") === "false") {
                return true;
            }
        }
        return false;
    }

    syncCollapseActionButtons(): void {
        const root = this.host.root;
        if (!root || this.host.collapseActionItemIds.length === 0) {
            return;
        }
        const disabled = (this.host.readonlyGuard && isReadonlyHost()) || !this.store.isEnabled();
        for (const itemId of this.host.collapseActionItemIds) {
            for (const key of ["collapseAll", "expandAll"]) {
                const encoded = bindKey(itemId, key);
                root.querySelectorAll<HTMLButtonElement>(`[data-psp-button="${encoded}"]`).forEach((button) => {
                    button.disabled = disabled;
                });
            }
        }
    }

    applyCollapseAvailability(): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        const enabled = this.store.isEnabled();
        root.querySelector<HTMLElement>(`.${c.root}`)?.classList.toggle(c.collapseDisabled, !enabled);
        this.syncCollapseActionButtons();
        this.syncAllCollapseStates();
        this.host.logger.info("collapse availability applied", {enabled});
    }

    setItemCollapse(itemId: string, collapsed: boolean): void {
        if (this.host.isFrozen() || !this.store.isEnabled()) {
            return;
        }
        this.host.logger.info("toggling item collapse state", {
            itemId,
            collapsed,
            searchActive: this.host.isSearchActive(),
        });
        this.applyItemCollapse(itemId, collapsed, true);
        if (this.host.isSearchActive()) {
            return;
        }
        void this.store.setCollapsed(itemId, collapsed).catch((error: unknown) => {
            this.host.reporter.report("settings.collapse-state", error, true, this.host.root?.ownerDocument);
        });
    }

    private applyItemCollapse(itemId: string, collapsed: boolean, animate: boolean): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const c = this.host.classes;
        root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
            const itemRows = rowsByItem(pane);
            const rows = itemRows.get(itemId);
            if (!rows || rows.length === 0) {
                return;
            }
            const visiblePane = !pane.classList.contains("fn__none");
            this.setItemDomCollapsed(pane, itemId, rows, collapsed, animate && visiblePane);
            refreshChildMarks(itemRows, c);
            refreshLastRow(pane, c);
        });
    }

    syncAllCollapseStates(forceDuringSearch = false): void {
        const root = this.host.root;
        if (!root || (this.host.isSearchActive() && !forceDuringSearch)) {
            return;
        }
        const c = this.host.classes;
        root.querySelectorAll<HTMLElement>("[data-psp-tab-panel]").forEach((pane) => {
            const itemRows = rowsByItem(pane);
            itemRows.forEach((rows, itemId) => {
                const subRow = rows.find((row) => row.classList.contains(c.collapsibleSub));
                if (!subRow) {
                    return;
                }
                const collapsed = this.store.isCollapsed(itemId);
                if (subRow.classList.contains(c.collapsedSub) === collapsed) {
                    return;
                }
                this.setItemDomCollapsed(pane, itemId, rows, collapsed, false);
            });
            refreshChildMarks(itemRows, c);
            refreshLastRow(pane, c);
        });
    }

    setItemDomCollapsed(
        pane: HTMLElement,
        itemId: string,
        rows: HTMLElement[],
        collapsed: boolean,
        animate: boolean,
    ): void {
        const c = this.host.classes;
        const subRow = rows.find((row) => row.classList.contains(c.collapsibleSub));
        if (!subRow) {
            return;
        }
        const children = rows.filter((row) => row.classList.contains(c.child));
        if (children.length === 0) {
            return;
        }
        const animKey = `${pane.dataset.pspTabPanel ?? ""}::${itemId}`;
        this.cancelCollapseAnimation(animKey);

        subRow.classList.toggle(c.collapsedSub, collapsed);
        const toggle = subRow.querySelector<HTMLButtonElement>("[data-psp-collapse-toggle]");
        if (toggle) {
            const label = this.collapseLabel(collapsed);
            toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
            toggle.setAttribute("aria-label", label);
            toggle.setAttribute("title", label);
        }

        const shouldAnimate = animate && this.host.collapseAnimate && !this.prefersReducedMotion(pane.ownerDocument);
        if (!shouldAnimate) {
            children.forEach((child) => child.classList.toggle(c.collapsedChild, collapsed));
            return;
        }

        const targetChildren = children.filter((child) => !child.classList.contains("fn__none"));
        if (targetChildren.length === 0) {
            children.forEach((child) => child.classList.toggle(c.collapsedChild, collapsed));
            return;
        }

        if (collapsed) {
            const heights = targetChildren.map((child) => child.offsetHeight);
            if (heights.every((height) => height <= 0)) {
                children.forEach((child) => child.classList.add(c.collapsedChild));
                return;
            }
            targetChildren.forEach((child, index) => {
                child.classList.add(c.animatingChild);
                child.style.height = `${heights[index]}px`;
            });
            void targetChildren[0].offsetHeight;
            targetChildren.forEach((child) => {
                child.style.height = "0px";
                child.style.paddingTop = "0px";
                child.style.paddingBottom = "0px";
                child.style.opacity = "0";
                child.style.borderBottomColor = "transparent";
            });
            this.animatingRows.set(animKey, targetChildren);
            const timer = window.setTimeout(() => {
                this.collapseTimers.delete(animKey);
                this.animatingRows.delete(animKey);
                this.resetAnimatingStyles(targetChildren);
                children.forEach((child) => child.classList.add(c.collapsedChild));
                if (pane.isConnected) {
                    refreshChildMarks(rowsByItem(pane), c);
                    refreshLastRow(pane, c);
                }
            }, COLLAPSE_ANIM_MS);
            this.collapseTimers.set(animKey, timer);
            return;
        }

        children.forEach((child) => child.classList.remove(c.collapsedChild));
        const heights = targetChildren.map((child) => child.offsetHeight);
        if (heights.every((height) => height <= 0)) {
            return;
        }
        targetChildren.forEach((child) => {
            child.style.height = "0px";
            child.style.paddingTop = "0px";
            child.style.paddingBottom = "0px";
            child.style.opacity = "0";
            child.style.borderBottomColor = "transparent";
            child.classList.add(c.animatingChild);
        });
        void targetChildren[0].offsetHeight;
        targetChildren.forEach((child, index) => {
            child.style.height = `${heights[index]}px`;
            child.style.removeProperty("padding-top");
            child.style.removeProperty("padding-bottom");
            child.style.removeProperty("border-bottom-color");
            child.style.removeProperty("opacity");
        });
        this.animatingRows.set(animKey, targetChildren);
        const timer = window.setTimeout(() => {
            this.collapseTimers.delete(animKey);
            this.animatingRows.delete(animKey);
            this.resetAnimatingStyles(targetChildren);
        }, COLLAPSE_ANIM_MS);
        this.collapseTimers.set(animKey, timer);
    }

    private resetAnimatingStyles(rows: HTMLElement[]): void {
        const c = this.host.classes;
        rows.forEach((row) => {
            row.classList.remove(c.animatingChild);
            row.style.removeProperty("height");
            row.style.removeProperty("padding-top");
            row.style.removeProperty("padding-bottom");
            row.style.removeProperty("opacity");
            row.style.removeProperty("border-bottom-color");
        });
    }

    cancelCollapseAnimation(animKey: string): void {
        const timer = this.collapseTimers.get(animKey);
        if (timer !== undefined) {
            window.clearTimeout(timer);
            this.collapseTimers.delete(animKey);
        }
        const rows = this.animatingRows.get(animKey);
        if (rows) {
            this.animatingRows.delete(animKey);
            this.resetAnimatingStyles(rows);
        }
    }

    clearAllCollapseAnimations(): void {
        for (const animKey of [...this.collapseTimers.keys()]) {
            this.cancelCollapseAnimation(animKey);
        }
    }
}
