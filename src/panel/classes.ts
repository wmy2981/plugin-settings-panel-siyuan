/**
 * 面板样式类名与私有数据属性表（按 `classPrefix` 参数化生成）。
 */
import {DEFAULT_CLASS_PREFIX} from "../core/layer";

export interface PanelClasses {
    readonly root: string;
    readonly tabsLayout: string;
    readonly flatLayout: string;
    readonly mobile: string;
    readonly mobileNewTabBar: string;
    readonly searchActive: string;
    readonly showUnavailable: string;
    readonly collapseDisabled: string;
    readonly noSelect: string;
    readonly side: string;
    readonly tabs: string;
    readonly tab: string;
    readonly tabIcon: string;
    readonly tabBarScroll: string;
    readonly tabBarMoreStart: string;
    readonly tabBarMoreEnd: string;
    readonly tabBarArrow: string;
    readonly tabBarArrowStart: string;
    readonly tabBarArrowEnd: string;
    readonly tabBarArrowVisible: string;
    readonly search: string;
    readonly searchField: string;
    readonly searchClear: string;
    readonly searchEmpty: string;
    readonly views: string;
    readonly panes: string;
    readonly panesSwiping: string;
    readonly view: string;
    readonly viewSwipeActive: string;
    readonly viewSwipeAdjacent: string;
    readonly viewSwipeSettling: string;
    readonly viewEnterNext: string;
    readonly viewEnterPrev: string;
    readonly group: string;
    readonly hit: string;
    readonly sub: string;
    readonly subSwitch: string;
    readonly collapsibleSub: string;
    readonly collapsedSub: string;
    readonly titleRow: string;
    readonly collapseBtn: string;
    readonly interactiveRow: string;
    readonly child: string;
    readonly lastChild: string;
    readonly collapsedChild: string;
    readonly animatingChild: string;
    readonly empty: string;
    readonly categoryEmpty: string;
    readonly unavailable: string;
    readonly unavailableReason: string;
    readonly unavailableReasonBody: string;
    readonly unavailableReasonText: string;
    readonly note: string;
    readonly noteBody: string;
    readonly noteActions: string;
    readonly textareaRow: string;
    readonly textarea: string;
}

/** 归一化安全的 CSS 类名前缀。 */
export const sanitizeClassPrefix = (raw?: string): string => {
    const cleaned = (raw ?? "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    return cleaned && /^[a-zA-Z_]/.test(cleaned) ? cleaned : DEFAULT_CLASS_PREFIX;
};

/** 归一化安全的作用域标识（用于多插件样式隔离）。 */
export const sanitizeScopeId = (raw?: string): string => {
    const cleaned = (raw ?? "").trim().replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    return cleaned || "default";
};

export const createPanelClasses = (classPrefix?: string): PanelClasses => {
    const p = sanitizeClassPrefix(classPrefix);
    return {
        root: p,
        tabsLayout: `${p}--tabs`,
        flatLayout: `${p}--flat`,
        mobile: `${p}--mobile`,
        mobileNewTabBar: `${p}--mobile-new-tabbar`,
        searchActive: `${p}--search`,
        showUnavailable: `${p}--show-unavailable`,
        collapseDisabled: `${p}--collapse-disabled`,
        noSelect: `${p}--no-select`,
        side: `${p}__side`,
        tabs: `${p}__tabs`,
        tab: `${p}__tab`,
        tabIcon: `${p}__tab-icon`,
        tabBarScroll: `${p}__tabbar`,
        tabBarMoreStart: `${p}__tabbar--more-start`,
        tabBarMoreEnd: `${p}__tabbar--more-end`,
        tabBarArrow: `${p}__tabbar-arrow`,
        tabBarArrowStart: `${p}__tabbar-arrow--start`,
        tabBarArrowEnd: `${p}__tabbar-arrow--end`,
        tabBarArrowVisible: `${p}__tabbar-arrow--visible`,
        search: `${p}__search`,
        searchField: `${p}__search-field`,
        searchClear: `${p}__search-clear`,
        searchEmpty: `${p}__search-empty`,
        views: `${p}__views`,
        panes: `${p}__panes`,
        panesSwiping: `${p}__panes--swiping`,
        view: `${p}__view`,
        viewSwipeActive: `${p}__view--swipe-active`,
        viewSwipeAdjacent: `${p}__view--swipe-adjacent`,
        viewSwipeSettling: `${p}__view--swipe-settling`,
        viewEnterNext: `${p}__view--enter-next`,
        viewEnterPrev: `${p}__view--enter-prev`,
        group: `${p}__group`,
        hit: `${p}__hit`,
        sub: `${p}__sub`,
        subSwitch: `${p}__sub--switch`,
        collapsibleSub: `${p}__sub--collapsible`,
        collapsedSub: `${p}__sub--collapsed`,
        titleRow: `${p}__title-row`,
        collapseBtn: `${p}__collapse-btn`,
        interactiveRow: `${p}__interactive`,
        child: `${p}__child`,
        lastChild: `${p}__child--last`,
        collapsedChild: `${p}__child--collapsed`,
        animatingChild: `${p}__child--animating`,
        empty: `${p}__empty`,
        categoryEmpty: `${p}__category-empty`,
        unavailable: `${p}__unavailable`,
        unavailableReason: `${p}__unavailable-reason`,
        unavailableReasonBody: `${p}__unavailable-reason-body`,
        unavailableReasonText: `${p}__unavailable-reason-text`,
        note: `${p}__note`,
        noteBody: `${p}__note-body`,
        noteActions: `${p}__note-actions`,
        textareaRow: `${p}__textarea-row`,
        textarea: `${p}__textarea`,
    };
};

export const SCOPE_ATTR = "data-psp-scope";
export const DIALOG_SCOPE_ATTR = "data-psp-dialog-scope";
export const TABBAR_HEIGHT_VAR = "--psp-tabbar-height";
export const MOBILE_VIEWS_MIN_HEIGHT_VAR = "--psp-mobile-views-min-height";
