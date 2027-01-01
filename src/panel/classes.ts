/**
 * 面板样式类名与私有数据属性表（按 `classPrefix` 参数化生成）。
 */
import {DEFAULT_CLASS_PREFIX} from "../core/layer";
import type {PanelClasses} from "../types";

export type {PanelClasses};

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
        richText: `${p}__rich-text`,
        richTable: `${p}__rich-table`,
        textareaRow: `${p}__textarea-row`,
        textarea: `${p}__textarea`,
        segmentedRow: `${p}__segmented-row`,
        segmentedBlock: `${p}__segmented-block`,
        segmented: `${p}__segmented`,
        segmentedTrack: `${p}__segmented-track`,
        segmentedThumb: `${p}__segmented-thumb`,
        segmentedAnimated: `${p}__segmented--animated`,
        segmentedItem: `${p}__segmented-item`,
        segmentedItemActive: `${p}__segmented-item--active`,
        segmentedIcon: `${p}__segmented-icon`,
        segmentedLabel: `${p}__segmented-label`,
        sliderRow: `${p}__slider-row`,
        slider: `${p}__slider`,
        sliderControl: `${p}__slider-control`,
        sliderValue: `${p}__slider-value`,
        sliderShowValue: `${p}__slider--show-value`,
        sliderHideValue: `${p}__slider--hide-value`,
        stepperRow: `${p}__stepper-row`,
        stepper: `${p}__stepper`,
        stepperBtn: `${p}__stepper-btn`,
        stepperInput: `${p}__stepper-input`,
        stepperValue: `${p}__stepper-value`,
        stepperUnit: `${p}__stepper-unit`,
        chipsRow: `${p}__chips-row`,
        chipsBlock: `${p}__chips-block`,
        chips: `${p}__chips`,
        chip: `${p}__chip`,
        chipActive: `${p}__chip--active`,
        chipCheck: `${p}__chip-check`,
        chipIcon: `${p}__chip-icon`,
        chipLabel: `${p}__chip-label`,
        wheelRow: `${p}__wheel-row`,
        wheelBlock: `${p}__wheel-block`,
        wheel: `${p}__wheel`,
        wheelHighlight: `${p}__wheel-highlight`,
        wheelViewport: `${p}__wheel-viewport`,
        wheelList: `${p}__wheel-list`,
        wheelOption: `${p}__wheel-option`,
        wheelOptionActive: `${p}__wheel-option--active`,
        wheelLabel: `${p}__wheel-label`,
        dateRow: `${p}__date-row`,
        date: `${p}__date`,
        dateTrigger: `${p}__date-trigger`,
        dateIcon: `${p}__date-icon`,
        dateValue: `${p}__date-value`,
        datePlaceholder: `${p}__date-placeholder`,
        dateClear: `${p}__date-clear`,
        colorRow: `${p}__color-row`,
        color: `${p}__color`,
        colorTrigger: `${p}__color-trigger`,
        colorSwatch: `${p}__color-swatch`,
        colorSwatchEmpty: `${p}__color-swatch--empty`,
        colorCode: `${p}__color-code`,
        colorClear: `${p}__color-clear`,
        colorPresets: `${p}__color-presets`,
        colorPreset: `${p}__color-preset`,
        colorPresetActive: `${p}__color-preset--active`,
        customRow: `${p}__custom-row`,
        customBlock: `${p}__custom-block`,
        customSlot: `${p}__custom-slot`,
    };
};

export const SCOPE_ATTR = "data-psp-scope";
export const DIALOG_SCOPE_ATTR = "data-psp-dialog-scope";
export const TABBAR_HEIGHT_VAR = "--psp-tabbar-height";
export const MOBILE_VIEWS_MIN_HEIGHT_VAR = "--psp-mobile-views-min-height";
