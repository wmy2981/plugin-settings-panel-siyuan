/**
 * 面板样式生成与按 `ownerDocument` 作用域隔离注入。
 *
 * 所有规则严格限定在 `.${classes.root}[data-psp-scope="${scopeId}"]` 下，
 * 确保同一思源实例里多个插件同时使用不同版本依赖时互不覆盖、互不干扰。
 */
import {
    DIALOG_SCOPE_ATTR,
    MOBILE_VIEWS_MIN_HEIGHT_VAR,
    MODAL_SCOPE_ATTR,
    SCOPE_ATTR,
    SEARCH_OVERLAY_HEIGHT_VAR,
    TABBAR_HEIGHT_VAR,
    type PanelClasses,
} from "./classes";
import {buildIssue6Css} from "./issue6-css";

export const buildPanelCss = (
    c: PanelClasses,
    scopeId: string,
    narrowBreakpoint = 750,
    customCss = "",
): string => {
    const R = `.${c.root}[${SCOPE_ATTR}="${scopeId}"]`;
    const D = `[${DIALOG_SCOPE_ATTR}="${scopeId}"]`;
    const M = `.${c.comboboxMenu}[${SCOPE_ATTR}="${scopeId}"]`;
    const P = `[${MODAL_SCOPE_ATTR}="${scopeId}"]`;
    const animNext = `${c.root}-${scopeId}-view-enter-next`;
    const animPrev = `${c.root}-${scopeId}-view-enter-prev`;
    const animSpin = `${c.root}-${scopeId}-spin`;

    const baseCss = `
${R} {
    --psp-side-width: 220px;
    --psp-search-max-width: 22rem;
    --psp-search-padding: 16px 24px 8px 48px;
    --psp-search-blur-radius: 8px;
    --psp-search-blur-bg: var(--b3-theme-surface, Canvas);
    --psp-search-blur-fade-height: 14px;
    --psp-view-padding: 4px 24px 24px;
    --psp-child-indent: 40px;
    --psp-child-guide-offset: 20px;
    --psp-control-width: 200px;
    --psp-transition-fast: .15s cubic-bezier(.2, 0, 0, 1);
    --psp-transition-motion: .22s cubic-bezier(.22, 1, .36, 1);
    --psp-collapse-duration: .2s;
    --psp-segmented-duration: .22s;
    --psp-segmented-min-height: 24px;
    --psp-row-hover-bg: color-mix(in srgb, var(--b3-list-hover) 35%, transparent);
    --psp-row-active-bg: color-mix(in srgb, var(--b3-list-hover) 65%, transparent);
    --psp-hit-bg: var(--b3-theme-primary-lightest);
    display: flex;
    height: 100%;
}
${R}.${c.noSelect} {
    -webkit-user-select: none;
    user-select: none;
}
${R}.${c.noSelect} input,
${R}.${c.noSelect} textarea,
${R}.${c.noSelect} [contenteditable="true"] {
    -webkit-user-select: text;
    user-select: text;
}
${R}.${c.mobile} {
    flex-direction: column;
    height: auto;
}
${R}.${c.mobile} > .layout-tab-bar {
    position: sticky;
    top: 0;
    z-index: 20;
    flex-shrink: 0;
    background-color: var(--b3-theme-surface);
    padding: 0;
    box-sizing: border-box;
    height: var(${TABBAR_HEIGHT_VAR}, auto);
    transition: height .2s cubic-bezier(.22, 1, .36, 1), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), visibility 0s;
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarScroll} {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    padding: 0 4px;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarScroll}::-webkit-scrollbar {
    display: none;
}
${R} .${c.tabBarMoreEnd} {
    --psp-tabbar-mask: linear-gradient(to right, #000 0, #000 calc(100% - 1.5rem), transparent 100%);
    -webkit-mask-image: var(--psp-tabbar-mask);
    mask-image: var(--psp-tabbar-mask);
}
${R} .${c.tabBarMoreStart} {
    --psp-tabbar-mask: linear-gradient(to right, transparent 0, #000 1.5rem);
    -webkit-mask-image: var(--psp-tabbar-mask);
    mask-image: var(--psp-tabbar-mask);
}
${R} .${c.tabBarMoreStart}.${c.tabBarMoreEnd} {
    --psp-tabbar-mask: linear-gradient(to right, transparent 0, #000 1.5rem, #000 calc(100% - 1.5rem), transparent 100%);
    -webkit-mask-image: var(--psp-tabbar-mask);
    mask-image: var(--psp-tabbar-mask);
}
${R}.${c.mobile}.${c.mobileNewTabBar} .${c.tabBarMoreEnd} {
    --psp-tabbar-mask: linear-gradient(to right, #000 0, #000 calc(100% - 3.25rem),
        rgba(0, 0, 0, 0.35) calc(100% - 2.1rem), transparent calc(100% - 1.35rem), transparent 100%);
}
${R}.${c.mobile}.${c.mobileNewTabBar} .${c.tabBarMoreStart} {
    --psp-tabbar-mask: linear-gradient(to right, transparent 0, transparent 1.35rem,
        rgba(0, 0, 0, 0.35) 2.1rem, #000 3.25rem);
}
${R}.${c.mobile}.${c.mobileNewTabBar} .${c.tabBarMoreStart}.${c.tabBarMoreEnd} {
    --psp-tabbar-mask: linear-gradient(to right, transparent 0, transparent 1.35rem,
        rgba(0, 0, 0, 0.35) 2.1rem, #000 3.25rem, #000 calc(100% - 3.25rem),
        rgba(0, 0, 0, 0.35) calc(100% - 2.1rem), transparent calc(100% - 1.35rem), transparent 100%);
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow} {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 1;
    display: none;
    align-items: center;
    box-sizing: border-box;
    width: 28px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition: opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), visibility 0s linear .15s, color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R}.${c.mobile}.${c.mobileNewTabBar} > .layout-tab-bar > .${c.tabBarArrow} {
    display: flex;
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow}.${c.tabBarArrowVisible} {
    opacity: 0.85;
    visibility: visible;
    pointer-events: auto;
    transition: opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), visibility 0s, color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow}:active {
    color: var(--b3-theme-on-surface);
}
@media (hover: hover) {
    ${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow}:hover {
        color: var(--b3-theme-on-surface);
        opacity: 1;
    }
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow} svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
    flex: 0 0 auto;
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrowStart} {
    left: 0;
    justify-content: flex-start;
    padding-left: 4px;
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrowEnd} {
    right: 0;
    justify-content: flex-end;
    padding-right: 4px;
}
${R}.${c.searchActive}.${c.mobile} > .layout-tab-bar {
    height: 0;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition: height .2s cubic-bezier(.22, 1, .36, 1), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), visibility 0s linear .2s;
}
${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarScroll} > .${c.tab} {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 6.5rem;
    padding: 0 10px;
}
${R}.${c.mobile}.${c.mobileNewTabBar} > .layout-tab-bar > .${c.tabBarScroll} > .${c.tab} {
    min-width: auto;
    padding: 0 12px;
}
${R} .${c.tabIcon} {
    width: 16px;
    height: 16px;
    flex: 0 0 auto;
    margin-inline-end: 6px;
    fill: currentColor;
}
${R} > .${c.side} {
    flex: 0 0 auto;
    width: var(--psp-side-width, 220px);
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    padding: 12px;
    box-sizing: border-box;
    border-right: 1px solid var(--b3-border-color);
    user-select: none;
    transition: width .2s cubic-bezier(.22, 1, .36, 1), padding .2s cubic-bezier(.22, 1, .36, 1), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), border-right-color .2s cubic-bezier(.22, 1, .36, 1), visibility 0s;
}
${R}.${c.searchActive} > .${c.side} {
    width: 0;
    padding-inline: 0;
    opacity: 0;
    border-right-color: transparent;
    visibility: hidden;
    pointer-events: none;
    transition: width .2s cubic-bezier(.22, 1, .36, 1), padding .2s cubic-bezier(.22, 1, .36, 1), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), border-right-color .2s cubic-bezier(.22, 1, .36, 1), visibility 0s linear .2s;
}
@media (prefers-reduced-motion: reduce) {
    ${R} > .${c.side},
    ${R}.${c.searchActive} > .${c.side},
    ${R}.${c.mobile} > .layout-tab-bar,
    ${R}.${c.searchActive}.${c.mobile} > .layout-tab-bar,
    ${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow},
    ${R}.${c.mobile} > .layout-tab-bar > .${c.tabBarArrow}.${c.tabBarArrowVisible},
    ${R} .${c.searchClear},
    ${R} .${c.collapseBtn},
    ${R} .${c.collapseBtn} svg,
    ${R} .${c.segmentedTrack}.${c.segmentedAnimated} > .${c.segmentedThumb},
    ${R} .${c.segmentedItem},
    ${R} .${c.sliderTrack},
    ${R} .${c.sliderFill},
    ${R} .${c.sliderThumbRail},
    ${R} .${c.sliderThumbPos},
    ${R} .${c.sliderThumb},
    ${R} .${c.sliderValue},
    ${R} .${c.stepper},
    ${R} .${c.stepperBtn},
    ${R} .${c.chip},
    ${R} .${c.chipCheck},
    ${R} .${c.wheel},
    ${R} .${c.wheelOption},
    ${R} .${c.dateTrigger},
    ${R} .${c.dateClear},
    ${R} .${c.colorTrigger},
    ${R} .${c.colorClear},
    ${R} .${c.colorPreset},
    ${R} .${c.colorAlphaTrack},
    ${R} .${c.colorAlphaThumbRail},
    ${R} .${c.colorAlphaThumbPos},
    ${R} .${c.colorAlphaThumb},
    ${R} .${c.colorAlphaValue},
    ${R} .${c.carousel},
    ${R} .${c.carouselTrack},
    ${R} .${c.carouselNav},
    ${R} .${c.carouselDot},
    ${R} .${c.codeEditor},
    ${R} .${c.inputClear},
    ${R} .${c.textareaClear},
    ${R} .${c.hotkeyClear},
    ${R} .${c.inputActionBtn},
    ${R} .${c.tagRemove},
    ${R} .${c.hotkeyTrigger},
    ${R} .${c.hotkeyBtn},
    ${R} .${c.comboboxTrigger},
    ${R} .${c.comboboxChevron},
    ${R} .${c.comboboxClear},
    ${M} .${c.comboboxOption},
    ${M} .${c.inputClear},
    ${R} .${c.kvListBtn},
    ${R} .${c.entityTrigger},
    ${R} .${c.entityClear},
    ${R} .${c.entityTagRemove},
    ${R} .${c.iconTrigger},
    ${R} .${c.iconClear},
    ${R} .${c.iconPreset},
    ${R} .${c.fileDropzone},
    ${R} .${c.radioOption},
    ${R} .${c.radioIndicator},
    ${R} .${c.rangeTrack},
    ${R} .${c.rangeFill},
    ${R} .${c.rangeThumbRail},
    ${R} .${c.rangeThumbPos},
    ${R} .${c.rangeThumb},
    ${R} .${c.rangeThumbTooltip},
    ${R} .${c.rangeValue},
    ${R} .${c.statusProgressFill},
    ${P} .${c.inputActionBtn},
    ${P} .${c.pickerTab},
    ${P} .${c.pickerItem},
    ${P} .${c.iconTile},
    ${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewSwipeSettling},
    ${R} .config-items > .${c.animatingChild} {
        transition: none;
    }
    ${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewEnterNext},
    ${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewEnterPrev},
    ${R} .${c.statusDotPulse},
    ${R} .${c.statusProgressIndeterminate} {
        animation: none;
    }
}
${R} .${c.tabs} {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-gutter: stable;
    margin: 0;
    padding: 0;
    list-style: none;
}
${R} > .${c.side} .b3-list-item {
    line-height: 32px;
    margin: 8px;
}
${R} > .${c.side} .b3-list-item__graphic {
    padding: 0 6px 0 4px;
}
${R} .${c.search} {
    flex: 0 0 auto;
    padding: var(--psp-search-padding, 16px 24px 8px 48px);
}
${R} .${c.searchField} {
    position: relative;
}
${R}:not(.${c.mobile}) .${c.searchField} {
    max-width: var(--psp-search-max-width, 22rem);
}
${R} .${c.searchField} .b3-text-field {
    width: 100%;
    box-sizing: border-box;
}
${R} .${c.searchField}:has(> .${c.searchClear}:not(.fn__none)) .b3-text-field.${c.inputHasClear},
${R} .${c.inputInner}:has(> .${c.inputClear}:not(.fn__none), > .${c.hotkeyClear}:not(.fn__none), > .${c.entityClear}:not(.fn__none), > .${c.iconClear}:not(.fn__none)) > .b3-text-field.${c.inputHasClear}:not(.${c.comboboxTrigger}),
${M} .${c.comboboxSearchField}:has(> .${c.inputClear}:not(.fn__none)) > .b3-text-field.${c.inputHasClear},
${P} .${c.comboboxSearchField}:has(> .${c.inputClear}:not(.fn__none)) > .b3-text-field.${c.inputHasClear} {
    padding-inline-end: 28px;
}
${R} .${c.searchClear},
${R} .${c.dateClear},
${R} .${c.colorClear},
${R} .${c.inputClear},
${R} .${c.hotkeyClear},
${R} .${c.comboboxClear},
${R} .${c.entityClear},
${R} .${c.iconClear},
${M} .${c.inputClear},
${P} .${c.inputClear} {
    position: absolute;
    top: 50%;
    inset-inline-end: 4px;
    transform: translateY(-50%);
    overflow-anchor: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    z-index: 2;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.comboboxClear} {
    inset-inline-end: 26px;
}
${R} .${c.textareaClear} {
    position: static;
    overflow-anchor: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${R} .${c.searchClear}:hover:not(:disabled),
    ${R} .${c.dateClear}:hover:not(:disabled),
    ${R} .${c.colorClear}:hover:not(:disabled),
    ${R} .${c.inputClear}:hover:not(:disabled),
    ${R} .${c.hotkeyClear}:hover:not(:disabled),
    ${R} .${c.comboboxClear}:hover:not(:disabled),
    ${R} .${c.entityClear}:hover:not(:disabled),
    ${R} .${c.iconClear}:hover:not(:disabled),
    ${R} .${c.textareaClear}:hover:not(:disabled),
    ${M} .${c.inputClear}:hover:not(:disabled),
    ${P} .${c.inputClear}:hover:not(:disabled) {
        color: var(--b3-theme-on-background);
        background-color: var(--b3-list-hover);
    }
}
${R} .${c.searchClear}:focus-visible,
${R} .${c.dateClear}:focus-visible,
${R} .${c.colorClear}:focus-visible,
${R} .${c.inputClear}:focus-visible,
${R} .${c.hotkeyClear}:focus-visible,
${R} .${c.comboboxClear}:focus-visible,
${R} .${c.entityClear}:focus-visible,
${R} .${c.iconClear}:focus-visible,
${R} .${c.textareaClear}:focus-visible,
${M} .${c.inputClear}:focus-visible,
${P} .${c.inputClear}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
${R} .${c.searchClear}:disabled,
${R} .${c.dateClear}:disabled,
${R} .${c.colorClear}:disabled,
${R} .${c.inputClear}:disabled,
${R} .${c.hotkeyClear}:disabled,
${R} .${c.comboboxClear}:disabled,
${R} .${c.entityClear}:disabled,
${R} .${c.iconClear}:disabled,
${R} .${c.textareaClear}:disabled,
${M} .${c.inputClear}:disabled,
${P} .${c.inputClear}:disabled {
    cursor: default;
    opacity: .5;
}
${R} .${c.searchClear} svg,
${R} .${c.dateClear} svg,
${R} .${c.colorClear} svg,
${R} .${c.inputClear} svg,
${R} .${c.hotkeyClear} svg,
${R} .${c.comboboxClear} svg,
${R} .${c.entityClear} svg,
${R} .${c.iconClear} svg,
${R} .${c.textareaClear} svg,
${M} .${c.inputClear} svg,
${P} .${c.inputClear} svg {
    width: 11px;
    height: 11px;
    fill: currentColor;
}
${R}.${c.mobile} .${c.searchClear},
${R}.${c.mobile} .${c.dateClear},
${R}.${c.mobile} .${c.colorClear},
${R}.${c.mobile} .${c.inputClear},
${R}.${c.mobile} .${c.hotkeyClear},
${R}.${c.mobile} .${c.comboboxClear},
${R}.${c.mobile} .${c.entityClear},
${R}.${c.mobile} .${c.iconClear},
${R}.${c.mobile} .${c.textareaClear} {
    width: 22px;
    height: 22px;
}
${R}.${c.mobile} .${c.searchClear} svg,
${R}.${c.mobile} .${c.dateClear} svg,
${R}.${c.mobile} .${c.colorClear} svg,
${R}.${c.mobile} .${c.inputClear} svg,
${R}.${c.mobile} .${c.hotkeyClear} svg,
${R}.${c.mobile} .${c.comboboxClear} svg,
${R}.${c.mobile} .${c.entityClear} svg,
${R}.${c.mobile} .${c.iconClear} svg,
${R}.${c.mobile} .${c.textareaClear} svg {
    width: 13px;
    height: 13px;
}
${R}.${c.mobile} .${c.searchField}:has(> .${c.searchClear}:not(.fn__none)) .b3-text-field.${c.inputHasClear},
${R}.${c.mobile} .${c.inputInner}:has(> .${c.inputClear}:not(.fn__none), > .${c.hotkeyClear}:not(.fn__none), > .${c.entityClear}:not(.fn__none), > .${c.iconClear}:not(.fn__none)) > .b3-text-field.${c.inputHasClear}:not(.${c.comboboxTrigger}) {
    padding-inline-end: 30px;
}
${R}.${c.mobile} > .${c.search} {
    padding: 8px 8px 0;
}
${R} > .${c.views} {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
}
${R} > .${c.views} > .${c.panes} {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
}
${R} > .${c.views} > .${c.panes} > .${c.view} {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-gutter: stable;
    contain: layout style;
    box-sizing: border-box;
    padding: var(--psp-view-padding, 4px 24px 24px);
}
${R}.${c.mobile} > .${c.views} {
    position: relative;
    z-index: 0;
    isolation: isolate;
    flex: 0 0 auto;
    overflow: visible;
}
${R}.${c.mobile}:not(.${c.searchActive}) > .${c.views} {
    min-height: var(${MOBILE_VIEWS_MIN_HEIGHT_VAR}, 0px);
}
${R}.${c.mobile} > .${c.views} > .${c.panes} {
    position: static;
    flex: 0 0 auto;
    overflow: visible;
}
${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.view} {
    position: static;
    overflow: visible;
    scrollbar-gutter: auto;
    contain: style;
    padding: 8px;
}
${R}.${c.mobile}.${c.mobileNewTabBar}.${c.tabsLayout}:not(.${c.searchActive}) {
    touch-action: pan-y;
}
${R}.${c.mobile} > .${c.views} > .${c.panes}.${c.panesSwiping} {
    position: relative;
    overflow-x: hidden;
    overflow-x: clip;
}
${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewSwipeActive} {
    will-change: transform;
}
${R}.${c.mobile} > .${c.views} > .${c.panes}.${c.panesSwiping} > .${c.view} {
    pointer-events: none;
}
${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewSwipeAdjacent} {
    position: absolute;
    top: 0;
    right: 0;
    bottom: auto;
    left: 0;
    width: 100%;
    height: auto;
    box-sizing: border-box;
    pointer-events: none;
    will-change: transform;
}
${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewSwipeSettling} {
    transition: transform var(--psp-transition-motion, .22s cubic-bezier(.22, 1, .36, 1));
}
@keyframes ${animNext} {
    from {
        opacity: .72;
        transform: translate3d(18px, 0, 0);
    }
    to {
        opacity: 1;
        transform: translate3d(0, 0, 0);
    }
}
@keyframes ${animPrev} {
    from {
        opacity: .72;
        transform: translate3d(-18px, 0, 0);
    }
    to {
        opacity: 1;
        transform: translate3d(0, 0, 0);
    }
}
${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewEnterNext} {
    animation: ${animNext} .18s cubic-bezier(.22, 1, .36, 1);
}
${R}.${c.mobile} > .${c.views} > .${c.panes} > .${c.viewEnterPrev} {
    animation: ${animPrev} .18s cubic-bezier(.22, 1, .36, 1);
}
${R} .config-items {
    background-color: transparent;
    border-radius: 0;
}
${R}.${c.searchActive} > .${c.views} > .${c.panes},
${R}.${c.flatLayout} > .${c.views} > .${c.panes} {
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-gutter: stable;
}
${R}.${c.searchActive} > .${c.views} > .${c.panes} > .${c.view},
${R}.${c.flatLayout} > .${c.views} > .${c.panes} > .${c.view} {
    position: static;
    overflow: visible;
    scrollbar-gutter: auto;
    padding: 0 24px;
}
${R}.${c.searchActive}.${c.mobile} > .${c.views} > .${c.panes},
${R}.${c.flatLayout}.${c.mobile} > .${c.views} > .${c.panes} {
    overflow: visible;
    scrollbar-gutter: auto;
}
${R}.${c.searchActive}.${c.mobile} > .${c.views} > .${c.panes} > .${c.view},
${R}.${c.flatLayout}.${c.mobile} > .${c.views} > .${c.panes} > .${c.view} {
    position: static;
    overflow: visible;
    scrollbar-gutter: auto;
    padding: 0 8px;
}
${R}.${c.searchBlur}:not(.${c.mobile}) .${c.search} {
    position: absolute;
    top: 0;
    inset-inline: 0;
    z-index: 10;
    pointer-events: none;
}
${R}.${c.searchBlur}:not(.${c.mobile}) .${c.search}::before {
    content: "";
    position: absolute;
    top: 0;
    inset-inline: 0;
    bottom: calc(-1 * var(--psp-search-blur-fade-height, 14px));
    z-index: 0;
    pointer-events: none;
    background: linear-gradient(
        to bottom,
        var(--psp-search-blur-bg, var(--b3-theme-surface, Canvas)) 0%,
        transparent 100%
    );
    background: linear-gradient(
        to bottom,
        color-mix(in srgb, var(--psp-search-blur-bg, var(--b3-theme-surface, Canvas)) 88%, transparent) 0%,
        color-mix(in srgb, var(--psp-search-blur-bg, var(--b3-theme-surface, Canvas)) 65%, transparent) 68%,
        transparent 100%
    );
    -webkit-backdrop-filter: blur(var(--psp-search-blur-radius, 8px));
    backdrop-filter: blur(var(--psp-search-blur-radius, 8px));
    -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 68%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 0%, #000 68%, transparent 100%);
}
${R}.${c.searchBlur}:not(.${c.mobile}) .${c.searchField} {
    position: relative;
    z-index: 1;
    pointer-events: auto;
}
${R}.${c.searchBlur}:not(.${c.mobile}) > .${c.views} > .${c.panes} > .${c.view} {
    padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 4px);
    scroll-padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 8px);
}
${R}.${c.searchBlur}:not(.${c.mobile}).${c.flatLayout} > .${c.views} > .${c.panes},
${R}.${c.searchBlur}:not(.${c.mobile}).${c.searchActive} > .${c.views} > .${c.panes} {
    padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 4px);
    scroll-padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 8px);
}
${R}.${c.searchBlur}:not(.${c.mobile}).${c.flatLayout} > .${c.views} > .${c.panes} > .${c.view},
${R}.${c.searchBlur}:not(.${c.mobile}).${c.searchActive} > .${c.views} > .${c.panes} > .${c.view} {
    padding-top: 0;
    scroll-padding-top: 0;
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    ${R}.${c.searchBlur}:not(.${c.mobile}) .${c.search}::before {
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
    }
}
@media (prefers-reduced-transparency: reduce) {
    ${R}.${c.searchBlur}:not(.${c.mobile}) .${c.search}::before {
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
    }
}
${R} .${c.group} {
    padding: 12px 24px 4px;
    color: var(--b3-theme-on-surface);
    opacity: .7;
    font-size: 12px;
    line-height: 1.6;
    user-select: none;
}
${R} .${c.hit} {
    background-color: var(--psp-hit-bg, var(--b3-theme-primary-lightest));
    color: inherit;
    border-radius: var(--b3-border-radius-s, 4px);
}
${R} .config-items > .${c.child} {
    position: relative;
    padding-inline-start: var(--psp-child-indent, 40px);
}
${R} .config-items > .${c.child}::before,
${R} .config-items > .${c.child}::after {
    content: "";
    position: absolute;
    pointer-events: none;
    background-color: var(--b3-border-color);
}
${R} .config-items > .${c.child}::before {
    inset-inline-start: var(--psp-child-guide-offset, 20px);
    top: 0;
    bottom: 0;
    width: 1px;
}
${R} .config-items > .${c.child}::after {
    inset-inline-start: var(--psp-child-guide-offset, 20px);
    top: 50%;
    width: 10px;
    height: 1px;
}
${R} .config-items > .${c.lastChild}::before {
    bottom: 50%;
}
${R} .${c.titleRow} {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
}
${R} .${c.titleRow} > .config-name {
    min-width: 0;
}
${R} .${c.collapseBtn} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.collapseBtn}:active {
    transform: scale(.9);
}
${R} .${c.collapseBtn}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
${R} .${c.collapseBtn} svg {
    width: 10px;
    height: 10px;
    fill: currentColor;
    transform: rotate(90deg);
    transition: transform var(--psp-collapse-duration, .2s) cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.collapsedSub} .${c.collapseBtn} svg {
    transform: rotate(0deg);
}
[dir="rtl"] ${R} .${c.collapsedSub} .${c.collapseBtn} svg {
    transform: rotate(180deg);
}
${R} .config-item.${c.collapsibleSub}:not(.${c.unavailable}) {
    cursor: pointer;
}
${R}.${c.collapseDisabled} .${c.collapseBtn} {
    display: none !important;
}
${R}.${c.collapseDisabled} .config-item.${c.collapsibleSub}:not(.${c.subSwitch}) {
    cursor: default;
}
${R}.${c.mobile} .${c.collapseBtn} {
    width: 22px;
    height: 22px;
}
${R}.${c.mobile} .${c.collapseBtn} svg {
    width: 11px;
    height: 11px;
}
@media (hover: hover) {
    ${R} .config-items > .${c.interactiveRow}:hover {
        background-color: var(--b3-list-hover);
        background-color: var(--psp-row-hover-bg, color-mix(in srgb, var(--b3-list-hover) 35%, transparent));
    }
}
${R} .config-items > .${c.interactiveRow}:active {
    background-color: var(--b3-list-hover);
    background-color: var(--psp-row-active-bg, color-mix(in srgb, var(--b3-list-hover) 65%, transparent));
}
${R}.${c.collapseDisabled} .config-items > .config-item.${c.collapsibleSub}:not(.${c.subSwitch}):hover,
${R}.${c.collapseDisabled} .config-items > .config-item.${c.collapsibleSub}:not(.${c.subSwitch}):active {
    background-color: transparent;
}
${R} .config-items > .${c.interactiveRow}.${c.unavailable}:hover,
${R} .config-items > .${c.interactiveRow}.${c.unavailable}:active {
    background-color: transparent;
}
${R} .config-item.${c.unavailable} .${c.collapseBtn} {
    pointer-events: auto;
    cursor: pointer;
}
${R} .config-items > .${c.collapsedChild} {
    display: none !important;
}
${R} .config-items > .${c.animatingChild} {
    overflow: hidden;
    box-sizing: border-box;
    contain: layout style paint;
    will-change: height, opacity;
    transition: height var(--psp-collapse-duration, .2s) cubic-bezier(.22, 1, .36, 1),
        opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        padding-top var(--psp-collapse-duration, .2s) cubic-bezier(.22, 1, .36, 1),
        padding-bottom var(--psp-collapse-duration, .2s) cubic-bezier(.22, 1, .36, 1),
        border-bottom-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .config-item__main .b3-label__text {
    color: var(--b3-theme-on-surface);
}
${R} .config-item:last-child,
${R} .config-item--last-visible {
    border-bottom: 0;
}
${R} .${c.empty} {
    flex: 1 1 auto;
    min-width: 0;
    padding: 18px 12px;
    text-align: center;
    color: var(--b3-theme-on-surface);
    opacity: .7;
}
${R} .config-item.${c.unavailable} {
    opacity: .5;
    pointer-events: none;
}
${R} .${c.unavailableReasonBody} {
    flex: 1 1 auto;
    min-width: 0;
}
${R} .${c.unavailableReasonText} {
    color: var(--b3-theme-on-surface);
    font-size: 12px;
    line-height: 1.6;
}
${R} .${c.unavailableReasonText} + .${c.unavailableReasonText} {
    margin-top: 2px;
}
${R} .${c.categoryEmpty} {
    padding: 18px 12px;
    text-align: center;
    color: var(--b3-theme-on-surface);
    opacity: .7;
}
${R} .${c.note} .b3-label__text {
    margin-top: 0;
}
${R} .${c.note} .b3-label__text + .b3-label__text {
    margin-top: 6px;
}
${R} .${c.note} {
    display: flex;
    align-items: center;
    gap: 8px;
}
${R} .${c.noteBody} {
    flex: 1 1 0;
    min-width: 0;
}
${R} .${c.noteActions} {
    display: flex;
    flex: 0 0 var(--psp-control-width, 200px);
    width: var(--psp-control-width, 200px);
    flex-direction: column;
    gap: 8px;
}
${R} .${c.noteActions}.${c.noteActionsRow} {
    flex: 0 1 auto;
    width: auto;
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: flex-end;
}
${R} .${c.noteActions} .b3-button {
    width: 100%;
    box-sizing: border-box;
}
${R} .${c.noteActions}.${c.noteActionsRow} .b3-button {
    width: auto;
}
${R} .${c.note} a,
${R} .${c.richText} a {
    color: var(--b3-theme-primary);
    text-decoration: none;
    word-break: break-word;
}
${R} .${c.note} a:hover,
${R} .${c.richText} a:hover {
    text-decoration: underline;
}
${R} .${c.richText} strong {
    font-weight: 600;
    color: var(--b3-protyle-inline-strong-color, inherit);
}
${R} .${c.richText} em {
    font-style: italic;
    color: var(--b3-protyle-inline-em-color, inherit);
}
${R} .${c.richText} s {
    text-decoration: line-through;
    color: var(--b3-protyle-inline-s-color, inherit);
}
${R} .${c.richText} u {
    text-decoration: none;
    border-bottom: 1px solid currentColor;
    color: var(--b3-protyle-inline-u-color, inherit);
}
${R} .${c.richText} mark:not(.${c.hit}) {
    padding: 0 3px;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-protyle-inline-mark-background, var(--b3-theme-primary-lightest));
    color: var(--b3-protyle-inline-mark-color, inherit);
}
${R} .${c.richText} code:not(.hljs) {
    padding: 1px 5px;
    font-size: .92em;
    font-family: var(--b3-font-family-code);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-theme-surface-lighter);
    border-radius: var(--b3-border-radius-s, 4px);
    word-break: break-word;
}
${R} .${c.richText} kbd {
    display: inline-block;
    padding: 1px 5px;
    font: .85em var(--b3-font-family-kbd, var(--b3-font-family-code));
    line-height: 1.25;
    color: var(--b3-theme-on-surface);
    vertical-align: middle;
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-theme-surface-lighter);
    border-radius: var(--b3-border-radius-s, 4px);
    box-shadow: inset 0 -1px 0 var(--b3-theme-surface-lighter);
}
${R} .${c.richText} sup,
${R} .${c.richText} sub {
    position: relative;
    font-size: 75%;
    line-height: 0;
    vertical-align: baseline;
}
${R} .${c.richText} sup {
    top: -.45em;
}
${R} .${c.richText} sub {
    bottom: -.2em;
}
${R} .${c.richText} img {
    max-width: 100%;
    height: auto;
    border-radius: var(--b3-border-radius, 6px);
    vertical-align: middle;
}
${R} .${c.richText} h1,
${R} .${c.richText} h2,
${R} .${c.richText} h3,
${R} .${c.richText} h4,
${R} .${c.richText} h5,
${R} .${c.richText} h6 {
    margin: 8px 0 4px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--b3-theme-on-background);
}
${R} .${c.richText} > :first-child {
    margin-top: 0;
}
${R} .${c.richText} > :last-child {
    margin-bottom: 0;
}
${R} .${c.richText} h1 { font-size: 1.3em; }
${R} .${c.richText} h2 { font-size: 1.18em; }
${R} .${c.richText} h3 { font-size: 1.08em; }
${R} .${c.richText} h4,
${R} .${c.richText} h5,
${R} .${c.richText} h6 { font-size: 1em; }
${R} .${c.richText} hr {
    border: 0;
    border-top: 1px solid var(--b3-border-color);
    margin: 8px 0;
}
${R} .${c.richText} ul,
${R} .${c.richText} ol {
    margin: 6px 0;
    padding-inline-start: 1.4em;
    line-height: 1.6;
    color: var(--b3-theme-on-surface);
    font-size: 12px;
}
${R} .${c.richText} li + li {
    margin-top: 2px;
}
${R} .${c.richText} ul[data-task-list="1"] {
    list-style: none;
    padding-inline-start: 0;
}
${R} .${c.richText} li[data-task="1"] {
    display: flex;
    align-items: flex-start;
    gap: 6px;
}
${R} .${c.richText} li[data-task="1"] > input[type="checkbox"] {
    margin-top: 3px;
    flex: 0 0 auto;
    accent-color: var(--b3-theme-primary);
}
${R} .${c.richText} blockquote {
    position: relative;
    margin: 6px 0;
    padding: 6px 10px 6px 14px;
    color: var(--b3-theme-on-surface);
    background-color: var(--b3-bq-background, var(--b3-theme-surface));
    border-radius: var(--b3-border-radius, 6px);
}
${R} .${c.richText} blockquote::before {
    content: "";
    position: absolute;
    inset-block: 6px;
    inset-inline-start: 4px;
    width: 3px;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-theme-surface-lighter);
}
${R} .${c.richText} .callout {
    position: relative;
    margin: 6px 0;
    padding: 6px 10px 6px 14px;
    color: var(--b3-theme-on-surface);
    background-color: var(--b3-bq-background, var(--b3-theme-surface));
    border-radius: var(--b3-border-radius, 6px);
}
${R} .${c.richText} .callout::before {
    content: "";
    position: absolute;
    inset-block: 6px;
    inset-inline-start: 4px;
    width: 3px;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-callout-note, var(--b3-theme-primary));
}
${R} .${c.richText} .callout-info {
    display: flex;
    align-items: center;
    margin-bottom: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--b3-callout-note, var(--b3-theme-primary));
}
${R} .${c.richText} .callout[data-subtype="TIP"]::before {
    background-color: var(--b3-callout-tip, var(--b3-card-success-color, #2e9e5b));
}
${R} .${c.richText} .callout[data-subtype="TIP"] .callout-info {
    color: var(--b3-callout-tip, var(--b3-card-success-color, #2e9e5b));
}
${R} .${c.richText} .callout[data-subtype="IMPORTANT"]::before {
    background-color: var(--b3-callout-important, #8b5cf6);
}
${R} .${c.richText} .callout[data-subtype="IMPORTANT"] .callout-info {
    color: var(--b3-callout-important, #8b5cf6);
}
${R} .${c.richText} .callout[data-subtype="WARNING"]::before {
    background-color: var(--b3-callout-warning, var(--b3-card-warning-color, #d97706));
}
${R} .${c.richText} .callout[data-subtype="WARNING"] .callout-info {
    color: var(--b3-callout-warning, var(--b3-card-warning-color, #d97706));
}
${R} .${c.richText} .callout[data-subtype="CAUTION"]::before {
    background-color: var(--b3-callout-caution, var(--b3-card-error-color, #e05252));
}
${R} .${c.richText} .callout[data-subtype="CAUTION"] .callout-info {
    color: var(--b3-callout-caution, var(--b3-card-error-color, #e05252));
}
${R} .${c.richText} pre.code-block {
    position: relative;
    margin: 6px 0;
    padding: 8px 10px;
    overflow-x: auto;
    font-size: 12px;
    line-height: 1.5;
    font-family: var(--b3-font-family-code);
    border: 1px solid var(--b3-theme-surface-lighter);
    border-radius: var(--b3-border-radius, 6px);
}
${R} .${c.richText} pre.code-block:not(.hljs) {
    background-color: var(--b3-theme-surface);
}
${R} .${c.richText} pre.code-block.hljs {
    margin: 6px 0 !important;
    padding: 8px 10px !important;
    border: 1px solid var(--b3-theme-surface-lighter) !important;
    border-radius: var(--b3-border-radius, 6px) !important;
    background-image: linear-gradient(var(--psp-code-bg), var(--psp-code-bg));
}
${R} .${c.richText} pre.code-block[data-lang] {
    padding-top: 22px;
}
${R} .${c.richText} pre.code-block.hljs[data-lang] {
    padding-top: 22px !important;
}
${R} .${c.richText} .psp-rich-code-lang {
    position: absolute;
    top: 4px;
    inset-inline-end: 8px;
    font-size: 11px;
    color: var(--b3-theme-on-surface-light);
    user-select: none;
}
${R} .${c.richText} pre.code-block > code.hljs {
    display: block;
    padding: 0 !important;
    margin: 0 !important;
    background: transparent !important;
    border: 0 !important;
    font-family: inherit;
    font-size: inherit;
    color: var(--b3-theme-on-background);
    white-space: pre;
}
${R} .${c.richText} pre.code-block.hljs > code.hljs {
    color: inherit;
}
${R} .${c.richTable} {
    overflow-x: auto;
    max-width: 100%;
    margin: 6px 0;
}
${R} .${c.richTable} table {
    border-collapse: separate;
    border-spacing: 0;
    font-size: 12px;
    line-height: 1.5;
    border-top: 1px solid var(--b3-theme-surface-lighter);
    border-left: 1px solid var(--b3-theme-surface-lighter);
    border-radius: var(--b3-border-radius-s, 4px);
}
${R} .${c.richTable} th,
${R} .${c.richTable} td {
    padding: 4px 8px;
    border-right: 1px solid var(--b3-theme-surface-lighter);
    border-bottom: 1px solid var(--b3-theme-surface-lighter);
    color: var(--b3-theme-on-surface);
}
${R} .${c.richTable} thead th {
    font-weight: 600;
    color: var(--b3-theme-on-background);
    background-color: var(--b3-table-even-background, var(--b3-theme-surface));
}
${D}.b3-dialog__container {
    max-width: 100% !important;
    min-width: 0;
}
${R} .config-item__unit {
    flex: 0 0 auto;
    font-size: 12px;
    line-height: 20px;
    white-space: nowrap;
}
${R} .config-item,
${R} .config-item__main {
    min-width: 0;
}
${R} .config-items > .config-item {
    contain: style;
}
${R} label.config-item > .config-item__main:first-child,
${R} div.config-item > .config-item__main:first-child {
    flex: 1 1 12rem;
}
${R} .config-item .fn__size200 {
    width: var(--psp-control-width, 200px);
    max-width: 100%;
    flex-shrink: 0;
}
${R} .config-item.fn__flex > .fn__size200,
${R} .config-item.fn__flex > .${c.color},
${R} .config-item.fn__flex > .${c.segmented},
${R} .config-item.fn__flex > .${c.chips},
${R} .config-item.fn__flex > .${c.wheel},
${R} .config-item.fn__flex > .${c.tags},
${R} .config-item.fn__flex > .${c.customSlot} {
    margin-inline-start: auto;
}
${R} .config-item .config-item__number {
    max-width: 100%;
}
${R} .config-item .b3-select,
${R} .config-item .b3-text-field {
    min-width: 0;
}
${R} .config-item input.b3-text-field {
    text-overflow: ellipsis;
}
${R} .config-item input.b3-text-field[type="number"] {
    font-variant-numeric: tabular-nums;
}
${R} .config-item input.b3-text-field[type="number"]::-webkit-inner-spin-button,
${R} .config-item input.b3-text-field[type="number"]::-webkit-outer-spin-button {
    transform: scale(0.7);
    transform-origin: center;
}
${R} .config-item input.b3-text-field[type="number"].${c.inputHasClear} {
    -moz-appearance: textfield;
    appearance: textfield;
}
${R} .config-item input.b3-text-field[type="number"].${c.inputHasClear}::-webkit-inner-spin-button,
${R} .config-item input.b3-text-field[type="number"].${c.inputHasClear}::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
${R} .config-item .b3-select:disabled,
${R} .config-item .b3-text-field:disabled,
${R} .config-item .b3-button:disabled,
${R} .config-item .b3-switch:disabled,
${R} .config-item .b3-slider:disabled {
    cursor: default;
}
${R} .b3-switch {
    margin-inline-start: auto;
}
${R} .b3-button[data-psp-button-tone="danger"]:not(.b3-button--outline) {
    background-color: var(--b3-theme-error);
    color: var(--b3-theme-on-error, #fff);
}
${R} .b3-button[data-psp-button-tone="danger"]:not(.b3-button--outline):hover:not(:disabled),
${R} .b3-button[data-psp-button-tone="danger"]:not(.b3-button--outline):focus-visible:not(:disabled) {
    background-color: var(--b3-theme-error);
    color: var(--b3-theme-on-error, #fff);
    box-shadow: var(--b3-button-shadow);
    filter: brightness(1.06);
}
${R} .b3-button.b3-button--outline[data-psp-button-tone="danger"] {
    color: var(--b3-theme-error);
    box-shadow: inset 0 0 0 0.6px var(--b3-theme-error);
    background-color: transparent;
}
${R} .b3-button.b3-button--outline[data-psp-button-tone="danger"]:hover:not(:disabled),
${R} .b3-button.b3-button--outline[data-psp-button-tone="danger"]:focus-visible:not(:disabled) {
    color: var(--b3-theme-error);
    background-color: color-mix(in srgb, var(--b3-theme-error) 10%, transparent);
    box-shadow: inset 0 0 0 1px var(--b3-theme-error);
}
${R} .b3-button.b3-button--outline[data-psp-button-tone="danger"]:active:not(:disabled) {
    background-color: color-mix(in srgb, var(--b3-theme-error) 16%, transparent);
}
${R} .${c.textarea} {
    display: block;
    width: 100%;
    box-sizing: border-box;
    margin-top: 8px;
    resize: vertical;
    line-height: 1.6;
}
${R} .${c.textarea}.${c.inputHasClear} {
    padding-inline-end: 30px;
}
${R} .${c.textareaField}:has(> .${c.textareaToolbar} > [data-psp-input-copy]):has(> .${c.textareaToolbar} > .${c.textareaClear}:not(.fn__none)) > .${c.textarea}.${c.inputHasClear} {
    padding-inline-end: 54px;
}
${R}.${c.mobile} .${c.textareaField}:has(> .${c.textareaToolbar} > [data-psp-input-copy]):has(> .${c.textareaToolbar} > .${c.textareaClear}:not(.fn__none)) > .${c.textarea}.${c.inputHasClear} {
    padding-inline-end: 60px;
}
${R} .${c.textareaField} {
    position: relative;
    width: 100%;
}
${R} .${c.textareaField} > .${c.textarea} {
    margin-top: 0;
}
${R} .${c.codeEditor} {
    position: relative;
    display: block;
    width: 100%;
    box-sizing: border-box;
    margin: 8px 0 0 !important;
    padding: 0 !important;
    overflow: hidden;
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    font-size: var(--psp-code-font-size, 13px);
    line-height: var(--psp-code-line-height, 1.6);
    letter-spacing: 0;
    word-spacing: 0;
    tab-size: var(--psp-code-tab-size, 4);
    -moz-tab-size: var(--psp-code-tab-size, 4);
    font-variant-ligatures: none;
    background-color: var(--psp-code-bg, var(--b3-theme-background)) !important;
}
${R} .${c.codeEditor}.${c.codeEditorPlain} {
    color: var(--b3-theme-on-background);
}
${R} .${c.codeEditor}:focus-within:not(.${c.codeEditorDisabled}) {
    outline: 1px solid var(--b3-focus-color, var(--b3-theme-primary-light, var(--b3-theme-primary, Highlight)));
    outline-offset: -1px;
}
${R} .${c.codeEditor}.${c.inputHasClear} > .${c.codeBackdrop},
${R} .${c.codeEditor}.${c.inputHasClear} > .${c.codeInput} {
    padding-inline-end: 32px;
}
${R} .${c.codeEditor}.${c.inputHasClear}:has(> .${c.textareaToolbar} > [data-psp-input-copy]):has(> .${c.textareaToolbar} > .${c.textareaClear}:not(.fn__none)) > .${c.codeBackdrop},
${R} .${c.codeEditor}.${c.inputHasClear}:has(> .${c.textareaToolbar} > [data-psp-input-copy]):has(> .${c.textareaToolbar} > .${c.textareaClear}:not(.fn__none)) > .${c.codeInput} {
    padding-inline-end: 56px;
}
${R}.${c.mobile} .${c.codeEditor}.${c.inputHasClear}:has(> .${c.textareaToolbar} > [data-psp-input-copy]):has(> .${c.textareaToolbar} > .${c.textareaClear}:not(.fn__none)) > .${c.codeBackdrop},
${R}.${c.mobile} .${c.codeEditor}.${c.inputHasClear}:has(> .${c.textareaToolbar} > [data-psp-input-copy]):has(> .${c.textareaToolbar} > .${c.textareaClear}:not(.fn__none)) > .${c.codeInput} {
    padding-inline-end: 62px;
}
${R} .config-item:not(.${c.unavailable}) .${c.codeEditorDisabled} {
    opacity: .6;
}
${R} .${c.codeBackdrop},
${R} .${c.codeInput} {
    box-sizing: border-box;
    margin: 0;
    padding: var(--psp-code-padding, 8px 10px);
    border: 0;
    border-radius: 0;
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
    font-weight: 400;
    font-style: normal;
    letter-spacing: inherit;
    word-spacing: inherit;
    tab-size: inherit;
    -moz-tab-size: inherit;
    font-variant-ligatures: inherit;
    white-space: pre;
    word-break: normal;
    overflow-wrap: normal;
}
${R} .${c.codeEditorWrap} > .${c.codeBackdrop},
${R} .${c.codeEditorWrap} > .${c.codeInput} {
    white-space: pre-wrap;
    word-break: break-word;
    overflow-wrap: break-word;
}
${R} .${c.codeBackdrop} {
    position: absolute;
    inset: 0;
    z-index: 1;
    overflow: hidden;
    pointer-events: none;
    user-select: none;
    background: transparent !important;
    color: inherit;
}
${R} .${c.codeEditorPlain} > .${c.codeBackdrop} {
    display: none;
}
${R} .${c.codeBackdrop},
${R} .${c.codeContent},
${R} .${c.codeContent} * {
    font-family: inherit !important;
    font-size: inherit !important;
    line-height: inherit !important;
    font-weight: inherit !important;
    font-style: inherit !important;
    letter-spacing: inherit !important;
    word-spacing: inherit !important;
    tab-size: inherit !important;
    font-variant-ligatures: inherit !important;
}
${R} .${c.codeContent}.hljs {
    display: block;
    margin: 0 !important;
    padding: 0 !important;
    border: 0 !important;
    background: transparent !important;
    color: inherit;
    overflow: visible !important;
    white-space: inherit;
    word-break: inherit;
    overflow-wrap: inherit;
}
${R} .${c.codeInput} {
    position: relative;
    z-index: 2;
    display: block;
    width: 100%;
    margin-top: 0;
    resize: vertical;
    overflow: auto;
    outline: none;
    box-shadow: none !important;
    background: transparent !important;
    color: inherit;
    -webkit-text-fill-color: transparent;
    caret-color: var(--psp-code-caret, currentColor);
}
${R} .${c.codeEditorWrap} > .${c.codeInput} {
    overflow-x: hidden;
    overflow-y: auto;
}
${R} .${c.codeInput}:hover,
${R} .${c.codeInput}:focus {
    box-shadow: none !important;
}
${R} .${c.codeEditor}:not(.${c.codeEditorPlain}) > .${c.codeInput}::placeholder {
    color: var(--b3-theme-on-surface-light);
    -webkit-text-fill-color: var(--b3-theme-on-surface-light);
    opacity: 1;
}
${R} .${c.codeEditor}:not(.${c.codeEditorPlain}) > .${c.codeInput}::selection {
    background-color: var(--b3-theme-primary-lightest, rgba(66, 133, 244, 0.28));
    color: transparent;
    -webkit-text-fill-color: transparent;
}
${R} .${c.codeEditorPlain} > .${c.codeInput} {
    color: var(--b3-theme-on-background);
    -webkit-text-fill-color: currentColor;
    caret-color: auto;
}
${R} .config-items > .${c.textareaRow}::after {
    top: 26px;
}
${R} .${c.segmented} {
    position: relative;
    display: flex;
    align-items: center;
    box-sizing: border-box;
    max-width: 100%;
    padding: 2px;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-background);
    box-shadow: 0 0 0 1px var(--b3-border-color) inset;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    -webkit-overflow-scrolling: touch;
    -webkit-tap-highlight-color: transparent;
    scrollbar-width: none;
}
${R} .${c.segmented}::-webkit-scrollbar {
    display: none;
}
${R} .${c.segmentedBlock} > .${c.segmented} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.segmentedRow}:not(.${c.segmentedBlock}) > .${c.segmented},
${R} .config-item.${c.sub} > .${c.segmented} {
    flex: 0 1 auto;
    align-self: center;
}
${R} .config-items > .${c.segmentedBlock}::after {
    top: 26px;
}
${R} .${c.segmentedTrack} {
    position: relative;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(max-content, 1fr);
    align-items: stretch;
    gap: 2px;
    flex: 1 0 auto;
    min-width: 100%;
}
${R} .${c.segmentedThumb} {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 0;
    pointer-events: none;
    box-sizing: border-box;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-theme-surface-light);
    box-shadow: 0 0 0 1px var(--b3-border-color) inset;
    opacity: 0;
    will-change: transform, width;
}
${R} .${c.segmentedTrack}[data-psp-thumb-ready="1"] > .${c.segmentedThumb} {
    opacity: 1;
}
${R} .${c.segmentedTrack}.${c.segmentedAnimated} > .${c.segmentedThumb} {
    transition: transform var(--psp-segmented-duration, .22s) cubic-bezier(.22, 1, .36, 1),
        width var(--psp-segmented-duration, .22s) cubic-bezier(.22, 1, .36, 1),
        height var(--psp-segmented-duration, .22s) cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.segmentedItem} {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    min-height: var(--psp-segmented-min-height, 24px);
    margin: 0;
    padding: 0 12px;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: transparent;
    color: var(--b3-theme-on-surface);
    font-family: inherit;
    font-size: 14px;
    font-weight: 400;
    line-height: 20px;
    text-align: center;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    -webkit-appearance: none;
    appearance: none;
    -webkit-tap-highlight-color: transparent;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.segmentedItem}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
@media (hover: hover) {
    ${R} .${c.segmentedItem}:hover:not(.${c.segmentedItemActive}):not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.segmentedItem}:active:not(.${c.segmentedItemActive}):not(:disabled) {
    background-color: var(--b3-list-hover);
    color: var(--b3-theme-on-background);
}
${R} .${c.segmentedItemActive} {
    color: var(--b3-theme-on-background);
}
${R} .${c.segmentedTrack}:not([data-psp-thumb-ready="1"]) > .${c.segmentedItemActive} {
    background-color: var(--b3-theme-surface-light);
    box-shadow: 0 0 0 1px var(--b3-border-color) inset;
}
${R} .${c.segmentedItem}:disabled {
    opacity: .42;
    cursor: default;
}
${R} .config-item:not(.${c.unavailable}) .${c.segmented}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.segmentedIcon} {
    width: 14px;
    height: 14px;
    flex: 0 0 auto;
    fill: currentColor;
}
${R} .${c.segmentedLabel} {
    display: inline-block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.slider} {
    --psp-slider-progress: 0;
    --psp-slider-overshoot: 0px;
    --psp-slider-thumb-size: 16px;
    --psp-slider-track-height: 4px;
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    min-height: 28px;
    box-sizing: border-box;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
}
${R}.${c.mobile} .${c.slider} {
    --psp-slider-thumb-size: 18px;
    --psp-slider-track-height: 5px;
}
${R} .${c.sliderControl} {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    height: 28px;
    display: flex;
    align-items: center;
    touch-action: pan-y;
    cursor: grab;
    -webkit-tap-highlight-color: transparent;
}
${R} .${c.slider}[data-psp-slider-dragging="true"] .${c.sliderControl} {
    cursor: grabbing;
}
${R} .${c.sliderTrack} {
    position: relative;
    width: calc(100% - var(--psp-slider-thumb-size, 16px));
    margin-inline: auto;
    height: var(--psp-slider-track-height, 4px);
    border-radius: 999px;
    background-color: var(--b3-theme-surface-lighter, var(--b3-border-color));
    overflow: hidden;
    pointer-events: none;
    transform: translate3d(var(--psp-slider-overshoot, 0px), 0, 0);
    will-change: transform, height;
    transition: height .18s cubic-bezier(.22, 1, .36, 1),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        transform .28s cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.slider}[data-psp-slider-dragging="true"] .${c.sliderTrack} {
    height: calc(var(--psp-slider-track-height, 4px) + 2px);
    transition: height .18s cubic-bezier(.22, 1, .36, 1),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.sliderFill} {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background-color: var(--b3-theme-primary);
    transform-origin: left center;
    transform: scaleX(var(--psp-slider-progress, 0));
    will-change: transform;
    transition: transform .22s cubic-bezier(.22, 1, .36, 1),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
[dir="rtl"] ${R} .${c.sliderFill} {
    transform-origin: right center;
}
${R} .${c.slider}[data-psp-slider-dragging="true"] .${c.sliderFill} {
    transition: none;
}
${R} .${c.sliderThumbRail} {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transform: translate3d(var(--psp-slider-overshoot, 0px), 0, 0);
    will-change: transform;
    transition: transform .28s cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.slider}[data-psp-slider-dragging="true"] .${c.sliderThumbRail} {
    transition: none;
}
${R} .${c.sliderThumbPos} {
    position: absolute;
    top: 50%;
    inset-inline-start: 0;
    width: calc(100% - var(--psp-slider-thumb-size, 16px));
    height: 0;
    pointer-events: none;
    transform: translate3d(calc(var(--psp-slider-progress, 0) * 100%), 0, 0);
    will-change: transform;
    transition: transform .22s cubic-bezier(.22, 1, .36, 1);
}
[dir="rtl"] ${R} .${c.sliderThumbPos} {
    transform: translate3d(calc(var(--psp-slider-progress, 0) * -100%), 0, 0);
}
${R} .${c.slider}[data-psp-slider-dragging="true"] .${c.sliderThumbPos} {
    transition: none;
}
${R} .${c.sliderThumb} {
    position: absolute;
    top: 0;
    inset-inline-start: 0;
    width: var(--psp-slider-thumb-size, 16px);
    height: var(--psp-slider-thumb-size, 16px);
    border-radius: 50%;
    box-sizing: border-box;
    background-color: var(--b3-theme-background);
    border: 2px solid var(--b3-theme-primary);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .18), 0 0 0 0 transparent;
    transform: translate3d(0, -50%, 0) scale(1);
    will-change: transform, box-shadow;
    transition: transform .2s cubic-bezier(.22, 1, .36, 1),
        box-shadow .2s cubic-bezier(.22, 1, .36, 1),
        border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${R} .${c.slider}:not([aria-disabled="true"]) .${c.sliderControl}:hover .${c.sliderThumb} {
        transform: translate3d(0, -50%, 0) scale(1.1);
        box-shadow: 0 1px 4px rgba(0, 0, 0, .22), 0 0 0 4px color-mix(in srgb, var(--b3-theme-primary) 14%, transparent);
    }
}
${R} .${c.slider}[data-psp-slider-dragging="true"] .${c.sliderThumb} {
    transform: translate3d(0, -50%, 0) scale(1.18);
    box-shadow: 0 2px 6px rgba(0, 0, 0, .24), 0 0 0 6px color-mix(in srgb, var(--b3-theme-primary) 20%, transparent);
}
${R} .${c.sliderControl}:has(> .b3-slider:focus-visible) .${c.sliderThumb} {
    transform: translate3d(0, -50%, 0) scale(1.1);
    box-shadow: 0 0 0 2px var(--b3-theme-background), 0 0 0 4px var(--b3-theme-primary);
}
${R} .${c.sliderControl} > .b3-slider {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    min-width: 0;
    height: 28px;
    margin: 0;
    box-sizing: border-box;
    opacity: 0;
    pointer-events: none;
    touch-action: pan-y;
}
${R} .${c.slider}.${c.sliderNative} .${c.sliderControl} > .b3-slider {
    position: static;
    opacity: 1;
}
${R} .${c.slider}[aria-disabled="true"] .${c.sliderControl} {
    cursor: default;
}
${R} .config-item:not(.${c.unavailable}) .${c.slider}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.sliderValue} {
    display: none;
    flex: 0 0 auto;
    min-width: 3ch;
    text-align: end;
    font-size: 14px;
    line-height: 20px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    transition: color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.slider}[data-psp-slider-dragging="true"] > .${c.sliderValue} {
    color: var(--b3-theme-primary);
}
${R} .${c.slider}.${c.sliderShowValue} > .${c.sliderValue} {
    display: inline-block;
}
${R}.${c.mobile} .${c.slider}:not(.${c.sliderHideValue}) > .${c.sliderValue} {
    display: inline-block;
}
${R} .${c.stepper} {
    display: inline-flex;
    align-items: stretch;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    height: 28px;
    padding: 0;
    overflow: hidden;
}
${R} .${c.stepper}:focus-within:not([aria-disabled="true"]) {
    outline: 1px solid var(--b3-focus-color, var(--b3-theme-primary-light, var(--b3-theme-primary, Highlight)));
    outline-offset: -1px;
}
${R} .config-item:not(.${c.unavailable}) .${c.stepper}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.stepperBtn} {
    flex: 0 0 26px;
    width: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--b3-theme-on-surface);
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R}.${c.mobile} .${c.stepperBtn} {
    flex: 0 0 clamp(36px, 24%, 72px);
    width: auto;
    min-width: 36px;
}
${R} .${c.stepperBtn}:first-child {
    border-inline-end: 1px solid var(--b3-border-color);
}
${R} .${c.stepperBtn}:last-child {
    border-inline-start: 1px solid var(--b3-border-color);
}
@media (hover: hover) {
    ${R} .${c.stepperBtn}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.stepperBtn}:active:not(:disabled) {
    background-color: var(--b3-theme-surface-lighter);
}
${R} .${c.stepperBtn}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
${R} .${c.stepperBtn}:disabled {
    opacity: .38;
    cursor: default;
}
${R} .${c.stepperBtn} svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
}
${R} .${c.stepperInput} {
    flex: 1 1 0;
    min-width: 2.5rem;
    width: 0;
    border: 0;
    margin: 0;
    padding: 0 6px;
    background: transparent;
    color: var(--b3-theme-on-background);
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    text-align: center;
    font-variant-numeric: tabular-nums;
    outline: none;
    -moz-appearance: textfield;
    appearance: textfield;
}
${R} .${c.stepperInput}::-webkit-outer-spin-button,
${R} .${c.stepperInput}::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
${R} .${c.stepperInput}:disabled {
    cursor: default;
}
${R} .${c.stepperValue} {
    flex: 1 1 0;
    min-width: 2.5rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 8px;
    color: var(--b3-theme-on-background);
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    outline: none;
}
${R} .${c.stepperValue}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
${R} .${c.stepperUnit} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    padding-inline-end: 8px;
    font-size: 12px;
    line-height: 20px;
    white-space: nowrap;
    user-select: none;
}
${R} .${c.chips} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 0;
    min-width: 0;
    max-width: 100%;
}
${R} .${c.chipsBlock} > .${c.chips} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.chipsRow}:not(.${c.chipsBlock}) > .${c.chips} {
    flex: 0 1 auto;
    justify-content: flex-end;
    align-self: center;
}
${R} .config-items > .${c.chipsBlock}::after {
    top: 26px;
}
${R} .${c.chip} {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    box-sizing: border-box;
    margin: 0;
    padding: 0 10px;
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
    box-shadow: none;
    opacity: 1;
    font-family: inherit;
    font-size: 14px;
    font-weight: 400;
    line-height: 20px;
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition: border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${R} .${c.chip}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        border-color: var(--b3-field-hover-border-color, var(--b3-border-color));
        opacity: 1;
        box-shadow: none;
    }
    ${R} .${c.chip}.${c.chipActive}:hover:not(:disabled) {
        background-color: var(--b3-theme-primary);
        border-color: var(--b3-theme-primary);
        opacity: .9;
        box-shadow: none;
    }
}
${R} .${c.chip}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.chip}.${c.chipActive} {
    background-color: var(--b3-theme-primary);
    border-color: var(--b3-theme-primary);
    color: var(--b3-theme-on-primary);
    opacity: 1;
}
${R} .${c.chip}:disabled,
${R} .${c.chip}[aria-disabled="true"] {
    opacity: .42;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .${c.chip}.${c.chipActive}:disabled,
${R} .${c.chip}.${c.chipActive}[aria-disabled="true"] {
    opacity: .55;
    background-color: color-mix(in srgb, var(--b3-theme-primary) 65%, var(--b3-theme-surface-light));
    border-color: transparent;
    color: var(--b3-theme-on-primary);
    cursor: default;
}
${R} .config-item:not(.${c.unavailable}) .${c.chips}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.chipCheck} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 0;
    height: 14px;
    margin-inline-end: -5px;
    overflow: hidden;
    opacity: 0;
    transition: width var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), margin-inline-end var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.chip}.${c.chipActive} > .${c.chipCheck} {
    width: 14px;
    margin-inline-end: 0;
    opacity: 1;
}
${R} .${c.chipCheck} > svg {
    width: 14px;
    height: 14px;
    flex: 0 0 auto;
    margin: 0;
}
${R} .${c.chip} > svg.${c.chipIcon} {
    width: 14px;
    height: 14px;
    margin: 0;
    flex: 0 0 auto;
    fill: currentColor;
}
${R} .${c.chipLabel} {
    white-space: nowrap;
}
${R}.${c.mobile} .${c.chip} {
    padding: 0 12px;
}
${R} .${c.wheel} {
    position: relative;
    flex: 0 0 var(--psp-control-width, 200px);
    width: var(--psp-control-width, 200px);
    max-width: 100%;
    box-sizing: border-box;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    box-shadow: inset 0 0 0 1px var(--b3-border-color);
    overflow: hidden;
    user-select: none;
    outline: none;
    transition: box-shadow var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), outline-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.wheel}:focus-visible:not([aria-disabled="true"]) {
    outline: 1px solid var(--b3-focus-color, var(--b3-theme-primary-light, var(--b3-theme-primary, Highlight)));
    outline-offset: -1px;
    box-shadow: 0 0 0 .6px var(--b3-focus-shadow-color, var(--b3-theme-primary-lighter, transparent));
}
${R} .config-item:not(.${c.unavailable}) .${c.wheel}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.wheelBlock} > .${c.wheel} {
    width: 100%;
    margin-top: 8px;
}
${R} .config-items > .${c.wheelBlock}::after {
    top: 26px;
}
${R} .${c.wheelHighlight} {
    position: absolute;
    inset-inline: 6px;
    top: 50%;
    height: var(--psp-wheel-item-height, 28px);
    transform: translateY(-50%);
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-list-hover);
    box-shadow: inset 0 1px 0 var(--b3-border-color), inset 0 -1px 0 var(--b3-border-color);
    pointer-events: none;
    z-index: 0;
}
${R} .${c.wheelViewport} {
    position: relative;
    z-index: 1;
    height: calc(var(--psp-wheel-item-height, 28px) * var(--psp-wheel-visible, 5));
    overflow-y: auto;
    overflow-x: hidden;
    scroll-snap-type: y mandatory;
    overscroll-behavior-y: contain;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 28%, #000 72%, transparent 100%);
    mask-image: linear-gradient(to bottom, transparent 0%, #000 28%, #000 72%, transparent 100%);
}
${R} .${c.wheelViewport}::-webkit-scrollbar {
    display: none;
}
${R} .${c.wheelList} {
    display: flex;
    flex-direction: column;
    padding-block: calc(var(--psp-wheel-item-height, 28px) * (var(--psp-wheel-visible, 5) - 1) / 2);
}
${R} .${c.wheelOption} {
    flex: 0 0 var(--psp-wheel-item-height, 28px);
    height: var(--psp-wheel-item-height, 28px);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    margin: 0;
    padding: 0 12px;
    border: 0;
    background: transparent;
    color: var(--b3-theme-on-surface);
    opacity: .68;
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    cursor: pointer;
    scroll-snap-align: center;
    -webkit-tap-highlight-color: transparent;
    transition: color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.wheelOption}:disabled {
    opacity: .42;
    cursor: default;
}
${R} .${c.wheelOptionActive} {
    color: var(--b3-theme-on-background);
    opacity: 1;
}
${R} .${c.wheelLabel} {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R}.${c.mobile} .${c.wheelRow}:not(.${c.wheelBlock}) {
    flex-wrap: wrap;
}
${R}.${c.mobile} .${c.wheelRow}:not(.${c.wheelBlock}) > .config-item__main {
    flex: 1 1 100%;
}
${R}.${c.mobile} .${c.wheelRow}:not(.${c.wheelBlock}) > .fn__space {
    display: none;
}
${R}.${c.mobile} .${c.wheelRow}:not(.${c.wheelBlock}) > .${c.wheel} {
    flex: 1 1 100%;
    width: 100%;
    max-width: 100%;
    margin-top: 6px;
}
${R} .${c.date} {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    overflow-anchor: none;
}
${R} .config-item:not(.${c.unavailable}) .${c.date}[aria-disabled="true"],
${R} .config-item:not(.${c.unavailable}) .${c.color}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.dateTrigger},
${R} .${c.colorTrigger} {
    display: inline-flex;
    align-items: center;
    width: 100%;
    min-width: 0;
    height: 28px;
    box-sizing: border-box;
    margin: 0;
    padding-block: 4px;
    padding-inline: 8px;
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    text-align: start;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
}
${R} .${c.date}:has(> .${c.dateClear}:not(.fn__none)) > .${c.dateTrigger}.${c.inputHasClear},
${R} .${c.color} > [data-psp-color-field]:has(> .${c.colorClear}:not(.fn__none)) > .${c.colorTrigger}.${c.inputHasClear} {
    padding-inline-end: 28px;
}
${R}.${c.mobile} .${c.date}:has(> .${c.dateClear}:not(.fn__none)) > .${c.dateTrigger}.${c.inputHasClear},
${R}.${c.mobile} .${c.color} > [data-psp-color-field]:has(> .${c.colorClear}:not(.fn__none)) > .${c.colorTrigger}.${c.inputHasClear} {
    padding-inline-end: 30px;
}
${R} .${c.dateTrigger}:disabled,
${R} .${c.colorTrigger}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${R} .${c.dateTrigger} {
    gap: 6px;
}
${R} .${c.dateIcon} {
    width: 14px;
    height: 14px;
    flex: 0 0 auto;
    fill: currentColor;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.dateValue} {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
${R} .${c.datePlaceholder} {
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.color} {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    overflow-anchor: none;
}
${R} .${c.color} > [data-psp-color-field] {
    position: relative;
    flex: 0 1 auto;
    min-width: 128px;
}
${R} .${c.colorPresets} {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
}
${R} .${c.colorPreset} {
    position: relative;
    overflow: hidden;
    width: 20px;
    height: 20px;
    padding: 0;
    margin: 0;
    border: 1px solid var(--b3-border-color);
    border-radius: 50%;
    cursor: pointer;
    box-sizing: border-box;
    transition: transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), box-shadow var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.color}[data-psp-color-alpha-enabled="1"] .${c.colorPreset},
${R} .${c.color}[data-psp-color-alpha-enabled="1"] .${c.colorSwatch}:not(.${c.colorSwatchEmpty}) {
    background-image:
        linear-gradient(45deg, var(--b3-border-color) 25%, transparent 25%),
        linear-gradient(-45deg, var(--b3-border-color) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, var(--b3-border-color) 75%),
        linear-gradient(-45deg, transparent 75%, var(--b3-border-color) 75%);
    background-size: 8px 8px;
    background-position: 0 0, 0 4px, 4px -4px, -4px 0;
    background-color: var(--b3-theme-background);
}
${R} .${c.colorPreset} > span,
${R} .${c.colorSwatch} > [data-psp-color-swatch-fill] {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
}
${R} .${c.colorSwatchEmpty} > [data-psp-color-swatch-fill] {
    display: none;
}
@media (hover: hover) {
    ${R} .${c.colorPreset}:hover:not(:disabled) {
        transform: scale(1.1);
    }
}
${R} .${c.colorPreset}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.colorPresetActive} {
    box-shadow: 0 0 0 2px var(--b3-theme-background), 0 0 0 3.5px var(--b3-theme-primary);
}
${R} .${c.colorPreset}:disabled {
    opacity: .42;
    cursor: default;
}
${R} .${c.colorTrigger} {
    gap: 8px;
}
${R} .${c.colorSwatch} {
    position: relative;
    overflow: hidden;
    width: 16px;
    height: 16px;
    flex: 0 0 16px;
    border-radius: var(--b3-border-radius-s, 4px);
    border: 1px solid var(--b3-border-color);
    box-sizing: border-box;
}
${R} .${c.colorCopy} {
    flex: 0 0 auto;
}
${R} .${c.colorAlpha} {
    --psp-slider-thumb-size: 16px;
    --psp-color-alpha-track-height: 6px;
    --psp-color-alpha-overshoot: 0px;
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
    min-width: 144px;
    min-height: 28px;
    box-sizing: border-box;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
}
${R}.${c.mobile} .${c.colorAlpha} {
    --psp-slider-thumb-size: 18px;
    --psp-color-alpha-track-height: 7px;
}
${R} .${c.colorAlphaControl} {
    position: relative;
    flex: 1 1 92px;
    min-width: 80px;
    height: 28px;
    display: flex;
    align-items: center;
    touch-action: pan-y;
    cursor: grab;
    -webkit-tap-highlight-color: transparent;
}
${R} .${c.colorAlpha}[data-psp-color-alpha-dragging="true"] .${c.colorAlphaControl} {
    cursor: grabbing;
}
${R} .${c.colorAlpha}[aria-disabled="true"] .${c.colorAlphaControl} {
    cursor: default;
}
${R} .${c.colorAlphaTrack} {
    position: relative;
    width: calc(100% - var(--psp-slider-thumb-size, 16px));
    margin-inline: auto;
    height: var(--psp-color-alpha-track-height, 6px);
    border-radius: 999px;
    box-shadow: inset 0 0 0 1px var(--b3-border-color);
    box-sizing: border-box;
    pointer-events: none;
    background-image:
        linear-gradient(to right, transparent, var(--psp-color-rgb, #3575f0)),
        linear-gradient(45deg, var(--b3-border-color) 25%, transparent 25%),
        linear-gradient(-45deg, var(--b3-border-color) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, var(--b3-border-color) 75%),
        linear-gradient(-45deg, transparent 75%, var(--b3-border-color) 75%);
    background-size: 100% 100%, 8px 8px, 8px 8px, 8px 8px, 8px 8px;
    background-position: 0 0, 0 0, 0 4px, 4px -4px, -4px 0;
    background-color: var(--b3-theme-background);
    transform: translate3d(var(--psp-color-alpha-overshoot, 0px), 0, 0);
    will-change: transform, height;
    transition: height .18s cubic-bezier(.22, 1, .36, 1),
        transform .28s cubic-bezier(.22, 1, .36, 1);
}
[dir="rtl"] ${R} .${c.colorAlphaTrack} {
    background-image:
        linear-gradient(to left, transparent, var(--psp-color-rgb, #3575f0)),
        linear-gradient(45deg, var(--b3-border-color) 25%, transparent 25%),
        linear-gradient(-45deg, var(--b3-border-color) 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, var(--b3-border-color) 75%),
        linear-gradient(-45deg, transparent 75%, var(--b3-border-color) 75%);
}
${R} .${c.colorAlpha}[data-psp-color-alpha-dragging="true"] .${c.colorAlphaTrack} {
    height: calc(var(--psp-color-alpha-track-height, 6px) + 2px);
    transition: height .18s cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.colorAlphaThumbRail} {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transform: translate3d(var(--psp-color-alpha-overshoot, 0px), 0, 0);
    will-change: transform;
    transition: transform .28s cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.colorAlpha}[data-psp-color-alpha-dragging="true"] .${c.colorAlphaThumbRail} {
    transition: none;
}
${R} .${c.colorAlphaThumbPos} {
    position: absolute;
    top: 50%;
    inset-inline-start: 0;
    width: calc(100% - var(--psp-slider-thumb-size, 16px));
    height: 0;
    pointer-events: none;
    transform: translate3d(calc(var(--psp-color-alpha, 1) * 100%), 0, 0);
    will-change: transform;
    transition: transform .22s cubic-bezier(.22, 1, .36, 1);
}
[dir="rtl"] ${R} .${c.colorAlphaThumbPos} {
    transform: translate3d(calc(var(--psp-color-alpha, 1) * -100%), 0, 0);
}
${R} .${c.colorAlpha}[data-psp-color-alpha-dragging="true"] .${c.colorAlphaThumbPos} {
    transition: none;
}
${R} .${c.colorAlphaThumb} {
    position: absolute;
    top: 0;
    inset-inline-start: 0;
    width: var(--psp-slider-thumb-size, 16px);
    height: var(--psp-slider-thumb-size, 16px);
    border-radius: 50%;
    box-sizing: border-box;
    background-color: var(--b3-theme-background);
    border: 2px solid var(--b3-theme-primary);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .18), 0 0 0 0 transparent;
    transform: translate3d(0, -50%, 0) scale(1);
    will-change: transform, box-shadow;
    transition: transform .2s cubic-bezier(.22, 1, .36, 1),
        box-shadow .2s cubic-bezier(.22, 1, .36, 1),
        border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${R} .${c.colorAlpha}:not([aria-disabled="true"]) .${c.colorAlphaControl}:hover .${c.colorAlphaThumb} {
        transform: translate3d(0, -50%, 0) scale(1.1);
        box-shadow: 0 1px 4px rgba(0, 0, 0, .22), 0 0 0 4px color-mix(in srgb, var(--b3-theme-primary) 14%, transparent);
    }
}
${R} .${c.colorAlpha}[data-psp-color-alpha-dragging="true"] .${c.colorAlphaThumb} {
    transform: translate3d(0, -50%, 0) scale(1.18);
    box-shadow: 0 2px 6px rgba(0, 0, 0, .24), 0 0 0 6px color-mix(in srgb, var(--b3-theme-primary) 20%, transparent);
}
${R} .${c.colorAlphaControl}:has(> .${c.colorAlphaInput}:focus-visible) .${c.colorAlphaThumb} {
    transform: translate3d(0, -50%, 0) scale(1.1);
    box-shadow: 0 0 0 2px var(--b3-theme-background), 0 0 0 4px var(--b3-theme-primary);
}
${R} .${c.colorAlphaInput} {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    min-width: 0;
    height: 28px;
    margin: 0;
    box-sizing: border-box;
    opacity: 0;
    pointer-events: none;
    touch-action: pan-y;
}
${R} .${c.colorAlphaValue} {
    flex: 0 0 auto;
    min-width: 4ch;
    text-align: end;
    font-size: 14px;
    line-height: 20px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    transition: color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.colorAlpha}[data-psp-color-alpha-dragging="true"] > .${c.colorAlphaValue} {
    color: var(--b3-theme-primary);
}
${R} .${c.colorSwatchEmpty} {
    background: linear-gradient(135deg, var(--b3-theme-surface) 44%, var(--b3-theme-error, #e05252) 48%, var(--b3-theme-error, #e05252) 52%, var(--b3-theme-surface) 56%);
}
${R} .${c.colorCode} {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--b3-font-family-code);
    font-size: 12px;
    line-height: 20px;
}
${R} .${c.colorCode}.${c.datePlaceholder} {
    font-family: inherit;
    font-size: 14px;
}
${R} .${c.carouselRow} {
    display: block;
}
${R} .config-items > .${c.carouselRow}::after {
    top: 26px;
}
${R} .${c.carousel} {
    width: 100%;
    margin-top: 8px;
    box-sizing: border-box;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    box-shadow: inset 0 0 0 1px var(--b3-border-color);
    overflow: hidden;
    outline: none;
    transition: box-shadow var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), outline-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.carouselRow} > .${c.carousel}:first-child {
    margin-top: 0;
}
${R} .${c.carousel}:focus-visible:not([aria-disabled="true"]) {
    outline: 1px solid var(--b3-focus-color, var(--b3-theme-primary-light, var(--b3-theme-primary, Highlight)));
    outline-offset: -1px;
    box-shadow: 0 0 0 .6px var(--b3-focus-shadow-color, var(--b3-theme-primary-lighter, transparent));
}
${R} .${c.carouselSelectable} {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--b3-theme-primary) 45%, var(--b3-border-color));
}
${R} .config-item:not(.${c.unavailable}) .${c.carousel}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.carouselViewport} {
    width: 100%;
    overflow: hidden;
    touch-action: pan-y;
}
${R} .${c.carouselTrack} {
    display: flex;
    width: 100%;
    transition: transform var(--psp-transition-motion, .22s cubic-bezier(.22, 1, .36, 1));
    will-change: transform;
}
${R} .${c.carouselSlide} {
    flex: 0 0 100%;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
}
${R} .${c.carouselMedia} {
    width: 100%;
    max-height: 200px;
    overflow: hidden;
    background-color: var(--b3-theme-background);
    border-bottom: 1px solid var(--b3-border-color);
}
${R} .${c.carouselMedia} > img {
    display: block;
    width: 100%;
    height: 100%;
    max-height: 200px;
    object-fit: cover;
}
${R} .${c.carouselContent} {
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
${R} .${c.carouselHeader} {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}
${R} .${c.carouselIcon},
${R} .${c.carouselHeader} > svg {
    width: 16px;
    height: 16px;
    flex: 0 0 auto;
    fill: currentColor;
    color: var(--b3-theme-primary);
}
${R} .${c.carouselTitle} {
    flex: 1 1 auto;
    min-width: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--b3-theme-on-background);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.carouselBadge} {
    flex: 0 0 auto;
    margin: 0;
}
${R} .${c.carouselBody} {
    font-size: 12px;
    line-height: 1.6;
    color: var(--b3-theme-on-surface);
}
${R} .${c.carouselAction} {
    margin-top: 4px;
    display: flex;
    align-items: center;
    gap: 8px;
}
${R} .${c.carouselControls} {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-background);
}
${R} .${c.carouselControls} > [data-psp-carousel-nav-group] {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-inline-start: auto;
}
${R} .${c.carouselDots} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}
${R} .${c.carouselDot} {
    width: 7px;
    height: 7px;
    padding: 0;
    margin: 0;
    border: 0;
    border-radius: 999px;
    background-color: var(--b3-theme-surface-lighter);
    cursor: pointer;
    transition: width var(--psp-transition-motion, .22s cubic-bezier(.22, 1, .36, 1)), background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.carouselDotActive} {
    width: 18px;
    background-color: var(--b3-theme-primary);
}
${R} .${c.carouselDot}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 2px;
}
${R} .${c.carouselDot}:disabled {
    opacity: .42;
    cursor: default;
}
${R} .${c.carouselNav} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    margin: 0;
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    color: var(--b3-theme-on-surface);
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${R} .${c.carouselNav}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.carouselNav}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
${R} .${c.carouselNav}:disabled {
    opacity: .38;
    cursor: default;
}
${R} .${c.carouselNav} svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
}
${R}.${c.mobile} .${c.carouselNav} {
    width: 32px;
    height: 32px;
}
${R} .${c.customRow} > .${c.customSlot} {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    display: flex;
    align-items: center;
    justify-content: flex-end;
}
${R} .${c.customBlock} > .${c.customSlot} {
    flex: 1 1 100%;
    width: 100%;
    display: block;
    min-width: 0;
}
${R} .config-items > .${c.customBlock}::after {
    top: 26px;
}
${R} .${c.inputGroup} {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    min-width: 0;
    box-sizing: border-box;
}
${R} .${c.inputControl} {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
}
${R} .${c.inputInner} {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
}
${R} .${c.inputControl} > .b3-text-field,
${R} .${c.inputInner} > .b3-text-field {
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
}
${R} .${c.inputMonospace} {
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    font-size: 12px;
}
${R} .${c.inputActions} {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: 0 0 auto;
}
${R} .${c.inputActionBtn},
${R} .${c.hotkeyBtn},
${R} .${c.kvListBtn},
${P} .${c.inputActionBtn} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow-anchor: none;
    width: 28px;
    height: 28px;
    padding: 0;
    margin: 0;
    border: 0;
    border-radius: var(--b3-border-radius, 6px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    flex: 0 0 auto;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.inputActionBtn} svg,
${R} .${c.hotkeyBtn} svg,
${R} .${c.kvListBtn} svg,
${P} .${c.inputActionBtn} svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
}
@media (hover: hover) {
    ${R} .${c.inputActionBtn}:hover:not(:disabled),
    ${R} .${c.hotkeyBtn}:hover:not(:disabled),
    ${R} .${c.kvListBtn}:hover:not(:disabled),
    ${P} .${c.inputActionBtn}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.inputActionBtn}:active:not(:disabled),
${R} .${c.hotkeyBtn}:active:not(:disabled),
${R} .${c.kvListBtn}:active:not(:disabled),
${P} .${c.inputActionBtn}:active:not(:disabled) {
    background-color: var(--b3-theme-surface-lighter);
    transform: scale(.92);
}
${R} .${c.inputActionBtn}:focus-visible,
${R} .${c.hotkeyBtn}:focus-visible,
${R} .${c.kvListBtn}:focus-visible,
${P} .${c.inputActionBtn}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -1px;
}
${R} .${c.inputActionBtn}:disabled,
${R} .${c.hotkeyBtn}:disabled,
${R} .${c.kvListBtn}:disabled,
${P} .${c.inputActionBtn}:disabled {
    opacity: .4;
    cursor: default;
}
${R} .${c.inputActionBtn}[data-psp-copied="1"] {
    color: var(--b3-theme-primary);
}
${R} .${c.textareaWrap} {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    margin-top: 8px;
}
${R} .${c.textareaWrap} > .${c.textarea},
${R} .${c.textareaWrap} > .${c.codeEditor} {
    margin-top: 0;
}
${R} .${c.textareaToolbar} {
    position: absolute;
    top: 6px;
    inset-inline-end: 6px;
    z-index: 3;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    overflow-anchor: none;
}
${R} .${c.textareaToolbar} > .${c.inputActionBtn} {
    width: 20px;
    height: 20px;
    border-radius: var(--b3-border-radius-s, 4px);
}
${R} .${c.textareaToolbar} > .${c.inputActionBtn} svg {
    width: 12px;
    height: 12px;
}
${R}.${c.mobile} .${c.textareaToolbar} > .${c.inputActionBtn} {
    width: 22px;
    height: 22px;
}
${R}.${c.mobile} .${c.textareaToolbar} > .${c.inputActionBtn} svg {
    width: 13px;
    height: 13px;
}
${R} .${c.inputGroupInvalid} .b3-text-field {
    outline: 1px solid var(--b3-theme-error, #e05252);
    outline-offset: -1px;
}
${R} .${c.fieldError} {
    position: absolute;
    top: calc(100% + 2px);
    inset-inline: 0;
    z-index: 2;
    font-size: 12px;
    line-height: 15px;
    color: var(--b3-theme-error, #e05252);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
}
${R} .${c.optionsStatus} {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.optionsRetry} {
    height: 28px;
    min-height: 28px;
    padding: 4px 10px;
    font-size: 12px;
    line-height: 18px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${R} .${c.tagsBlock} {
    display: block;
}
${R} .config-items > .${c.tagsBlock}::after,
${R} .config-items > .${c.comboboxBlock}::after,
${R} .config-items > .${c.kvListRow}::after,
${R} .config-items > .${c.entityBlock}::after,
${R} .config-items > .${c.fileBlock}::after {
    top: 26px;
}
${R} .${c.tags} {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    box-sizing: border-box;
}
${R} .${c.tagsBlock} > .${c.tags} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.tagsRow}:not(.${c.tagsBlock}) > .${c.tags} {
    flex: 0 1 280px;
    width: 280px;
    max-width: 100%;
}
${R} .${c.tagsList} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
}
${R} .${c.tagsList}:empty {
    display: none;
}
${R} .${c.tagItem} {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin: 0;
    padding: 2px 8px;
    min-height: 26px;
    max-width: 100%;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-border-color);
    color: var(--b3-theme-on-background);
    font-size: 12px;
    line-height: 18px;
    box-sizing: border-box;
}
${R} .${c.tagLabel} {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.tagRemove},
${R} .${c.comboboxTagRemove} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    margin: 0 -2px 0 0;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    flex: 0 0 auto;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.tagRemove} svg,
${R} .${c.comboboxTagRemove} svg {
    width: 10px;
    height: 10px;
    fill: currentColor;
}
${R} .${c.tagRemove}:disabled,
${R} .${c.comboboxTagRemove}:disabled,
${R} .${c.entityTagRemove}:disabled {
    opacity: .38;
    cursor: default;
}
@media (hover: hover) {
    ${R} .${c.tagRemove}:hover:not(:disabled),
    ${R} .${c.comboboxTagRemove}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.tagRemove}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 0;
}
${R} .${c.tagsInputRow} {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    min-width: 0;
}
${R} .${c.tagsInput} {
    min-width: 0;
}
${R} .${c.tagsAddBtn} {
    flex: 0 0 28px;
    width: 28px;
    min-width: 28px;
    height: 28px;
    padding: 0;
    margin: 0;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
}
${R} .${c.tagsAddBtn} svg {
    width: 14px;
    height: 14px;
    margin: 0;
    display: block;
    fill: currentColor;
}
${R} .${c.hotkey} {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    min-width: 0;
}
${R} .${c.hotkeyTrigger} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 28px;
    min-height: 28px;
    padding: 4px 8px;
    margin: 0;
    cursor: pointer;
    text-align: center;
    box-sizing: border-box;
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    -webkit-appearance: none;
    appearance: none;
}
${R} .${c.hotkeyTrigger}:disabled {
    opacity: .6;
    cursor: default;
}
${R} .${c.hotkeyRecording} {
    outline: 1px solid var(--b3-focus-color, var(--b3-theme-primary));
    outline-offset: -1px;
    background-color: color-mix(in srgb, var(--b3-theme-primary) 10%, var(--b3-theme-background));
}
${R} .${c.hotkeyValue} {
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    font-size: 12px;
    line-height: 20px;
    color: var(--b3-theme-on-background);
    background: transparent;
    border: 0;
    padding: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.hotkeyPlaceholder} {
    font-family: inherit;
    font-size: 14px;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.hotkeyActions} {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: 0 0 auto;
}
${R} .${c.comboboxBlock} {
    display: block;
}
${R} .${c.combobox} {
    position: relative;
    min-width: 0;
    box-sizing: border-box;
}
${R} .${c.comboboxBlock} > .${c.combobox} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.comboboxTrigger} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
    height: auto;
    padding-block: 4px;
    padding-inline: 8px 26px;
    margin: 0;
    text-align: start;
    cursor: pointer;
    box-sizing: border-box;
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    background: var(--b3-select-background);
    background-color: var(--b3-theme-background);
    -webkit-appearance: none;
    appearance: none;
}
[dir="rtl"] ${R} .${c.comboboxTrigger} {
    background-position: left 2px center;
}
${R} .${c.inputInner}:has(> .${c.comboboxClear}:not(.fn__none)) > .${c.comboboxTrigger} {
    padding-inline-end: 48px;
}
${R}.${c.mobile} .${c.inputInner}:has(> .${c.comboboxClear}:not(.fn__none)) > .${c.comboboxTrigger} {
    padding-inline-end: 50px;
}
${R} .${c.comboboxTrigger}:disabled {
    opacity: .6;
    cursor: default;
}
${R} .${c.comboboxTriggerOpen} {
    outline: 1px solid var(--b3-focus-color, var(--b3-theme-primary));
    outline-offset: -1px;
}
${R} .${c.comboboxTrigger} > [data-psp-combobox-display] {
    display: flex;
    align-items: center;
    min-width: 0;
    overflow: hidden;
}
${R} .${c.comboboxValue} {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
    line-height: 20px;
}
${R} .${c.comboboxPlaceholder} {
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.comboboxTags} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    min-width: 0;
    width: 100%;
}
${R} .${c.comboboxTag} {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin: 0;
    padding: 1px 6px;
    max-width: 100%;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-border-color);
    font-size: 12px;
    line-height: 18px;
}
${R} .${c.comboboxChevron} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    flex: 0 0 auto;
    color: var(--b3-theme-on-surface-light);
    transition: transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.comboboxTriggerOpen} .${c.comboboxChevron} {
    transform: rotate(180deg);
}
${R} .${c.comboboxChevron} svg {
    width: 14px;
    height: 14px;
}
${M} {
    position: fixed;
    z-index: 10000;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-menu-background, var(--b3-theme-background));
    border: 1px solid var(--b3-border-color);
    box-shadow: var(--b3-dialog-shadow, 0 8px 24px rgba(0, 0, 0, .2));
    box-sizing: border-box;
    min-width: 200px;
    max-width: calc(100vw - 16px);
    color: var(--b3-theme-on-background);
    font-family: var(--b3-font-family);
}
${M}.fn__none {
    display: none;
}
${M} .${c.comboboxSearchField},
${P} .${c.comboboxSearchField} {
    position: relative;
    flex: 0 0 auto;
}
${M} .${c.comboboxSearch},
${P} .${c.comboboxSearch} {
    width: 100%;
    box-sizing: border-box;
}
${M} .${c.comboboxList} {
    max-height: 240px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
${P} .${c.comboboxList} {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
${M} .${c.comboboxGroup},
${P} .${c.comboboxGroup} {
    padding: 6px 8px 2px;
    font-size: 12px;
    font-weight: 600;
    color: var(--b3-theme-on-surface-light);
    user-select: none;
}
${M} .${c.comboboxOption},
${P} .${c.comboboxOption} {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 6px 8px;
    margin: 0;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-background);
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    text-align: start;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${M} .${c.comboboxOption}:hover:not(:disabled),
    ${P} .${c.comboboxOption}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
    }
}
${M} .${c.comboboxOptionActive},
${P} .${c.comboboxOptionActive} {
    background-color: var(--b3-list-hover);
}
${M} .${c.comboboxOptionSelected},
${P} .${c.comboboxOptionSelected} {
    color: var(--b3-theme-primary);
    font-weight: 500;
}
${M} .${c.comboboxOption}:disabled,
${M} .${c.comboboxOption}[aria-disabled="true"],
${P} .${c.comboboxOption}:disabled,
${P} .${c.comboboxOption}[aria-disabled="true"] {
    opacity: .42;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${M} .${c.comboboxOptionCheck},
${P} .${c.comboboxOptionCheck} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    flex: 0 0 14px;
    color: var(--b3-theme-primary);
}
${M} .${c.comboboxOptionCheck} svg,
${P} .${c.comboboxOptionCheck} svg {
    width: 13px;
    height: 13px;
    fill: currentColor;
}
${M} .${c.comboboxOptionIcon},
${P} .${c.comboboxOptionIcon} {
    width: 14px;
    height: 14px;
    flex: 0 0 14px;
    fill: currentColor;
    color: var(--b3-theme-on-surface-light);
}
${M} .${c.comboboxOptionText},
${P} .${c.comboboxOptionText} {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1 1 auto;
}
${M} .${c.comboboxOptionLabel},
${P} .${c.comboboxOptionLabel} {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${M} .${c.comboboxOptionDesc},
${P} .${c.comboboxOptionDesc} {
    font-size: 12px;
    line-height: 1.4;
    color: var(--b3-theme-on-surface-light);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${M} .${c.comboboxCustomOption},
${P} .${c.comboboxCustomOption} {
    color: var(--b3-theme-primary);
}
${M} .${c.comboboxEmpty},
${P} .${c.comboboxEmpty} {
    padding: 12px 8px;
    text-align: center;
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
}
${M} .${c.optionsStatus},
${P} .${c.optionsStatus} {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--b3-theme-on-surface-light);
}
${M} .${c.optionsRetry},
${P} .${c.optionsRetry} {
    height: 28px;
    min-height: 28px;
    padding: 4px 10px;
    font-size: 12px;
    line-height: 18px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${R} .${c.kvListRow} {
    display: block;
}
${R} .${c.kvList} {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    margin-top: 8px;
    box-sizing: border-box;
}
${R} .${c.kvListItems} {
    display: flex;
    flex-direction: column;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-surface);
    overflow: hidden;
}
${R} .${c.kvListItem} {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--b3-border-color);
    min-width: 0;
}
${R} .${c.kvListItem}:last-child {
    border-bottom: 0;
}
${R} .${c.kvListItemDisabled} .${c.kvListMain} {
    opacity: .55;
}
${R} .${c.kvListToggle} {
    flex: 0 0 auto;
}
${R} .${c.kvListMain} {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 10px;
    flex: 1 1 auto;
    min-width: 0;
}
${R} .${c.kvListKey} {
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    font-size: 12px;
    font-weight: 600;
    color: var(--b3-theme-on-background);
    word-break: break-all;
}
${R} .${c.kvListValue} {
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
    flex: 1 1 120px;
    min-width: 0;
}
${R} .${c.kvListValueSecret} {
    letter-spacing: 1px;
}
${R} .${c.kvListItemActions} {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: 0 0 auto;
}
${R} .${c.kvListEmpty} {
    padding: 12px;
    text-align: center;
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.kvListFooter} {
    display: flex;
    align-items: center;
    justify-content: flex-start;
}
${R} .${c.entityBlock},
${R} .${c.fileBlock} {
    display: block;
}
${R} .${c.entity} {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    box-sizing: border-box;
}
${R} .${c.entityBlock} > .${c.entity},
${R} .${c.fileBlock} > .${c.file} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.entityTrigger} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    min-height: 28px;
    padding: 4px 8px;
    margin: 0;
    text-align: start;
    cursor: pointer;
    box-sizing: border-box;
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    -webkit-appearance: none;
    appearance: none;
}
${R} .${c.entityTrigger}:disabled {
    opacity: .6;
    cursor: default;
}
${R} .${c.entityIcon} {
    width: 14px;
    height: 14px;
    flex: 0 0 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    line-height: 1;
    overflow: hidden;
    white-space: nowrap;
    object-fit: contain;
    fill: currentColor;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.entityValue} {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.entityPlaceholder} {
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.entityTags} {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    width: 100%;
}
${R} .${c.entityTag} {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 26px;
    max-width: 100%;
    padding: 2px 8px;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-border-color);
    font-size: 12px;
    line-height: 20px;
    color: var(--b3-theme-on-background);
    box-sizing: border-box;
}
${R} .${c.entityTagRemove} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    margin: 0;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    flex: 0 0 auto;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.entityTagRemove} svg {
    width: 10px;
    height: 10px;
    fill: currentColor;
}
@media (hover: hover) {
    ${R} .${c.entityTagRemove}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.entityActions} {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
}
${R} .${c.icon} {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    flex: 0 0 auto;
    max-width: 100%;
}
${R} .${c.iconTrigger} {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    min-height: 28px;
    padding: 4px 8px;
    margin: 0;
    text-align: start;
    cursor: pointer;
    box-sizing: border-box;
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    -webkit-appearance: none;
    appearance: none;
}
${R} .${c.iconTrigger}:disabled {
    opacity: .6;
    cursor: default;
}
${R} .${c.iconPreview} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    flex: 0 0 18px;
    font-size: 15px;
    line-height: 1;
    color: var(--b3-theme-on-background);
}
${R} .${c.iconPreview} svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
}
${R} .${c.iconPreview} img {
    width: 16px;
    height: 16px;
    object-fit: contain;
    display: block;
}
${R} .${c.iconPreviewEmpty} {
    border: 1px dashed var(--b3-border-color);
    border-radius: var(--b3-border-radius-s, 4px);
    box-sizing: border-box;
}
${R} .${c.iconCode} {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: inherit;
    font-size: 12px;
    line-height: 20px;
}
${R} .${c.iconCode}[data-psp-icon-symbol="1"] {
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
}
${R} .${c.iconPresets},
${P} .${c.iconPresets} {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: 0 0 auto;
}
${R} .${c.iconPreset},
${P} .${c.iconPreset} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    min-width: 28px;
    min-height: 28px;
    padding: 0;
    margin: 0;
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
    font-size: 15px;
    line-height: 1;
    cursor: pointer;
    box-sizing: border-box;
    transition: border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.iconPreset} svg,
${P} .${c.iconPreset} svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
}
${R} .${c.iconPreset} img,
${P} .${c.iconPreset} img {
    width: 16px;
    height: 16px;
    object-fit: contain;
    display: block;
}
${R} .${c.iconPresetActive},
${P} .${c.iconPresetActive} {
    border-color: var(--b3-theme-primary);
    background-color: var(--b3-theme-primary-lightest);
    color: var(--b3-theme-primary);
}
@media (hover: hover) {
    ${R} .${c.iconPreset}:hover:not(:disabled),
    ${P} .${c.iconPreset}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
    }
}
${R} .${c.iconPreset}:focus-visible,
${P} .${c.iconPreset}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.iconPreset}:disabled {
    opacity: .55;
    cursor: default;
}
${R} .${c.file} {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    box-sizing: border-box;
}
${R} .${c.fileTriggerRow} {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
}
${R} .${c.fileBlock} .${c.fileTriggerRow} {
    justify-content: flex-start;
}
${R} .${c.fileSummary} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 220px;
    font-size: 12px;
    line-height: 20px;
    color: var(--b3-theme-on-background);
    overflow: hidden;
}
${R} .${c.fileSummary} > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.filePlaceholder} {
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.fileDropzone} {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    min-height: 52px;
    padding: 10px 14px;
    border: 1px dashed var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    color: var(--b3-theme-on-surface);
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    cursor: pointer;
    box-sizing: border-box;
    transition: border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.fileDropzone} svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
    flex: 0 0 auto;
}
@media (hover: hover) {
    ${R} .${c.fileDropzone}:hover:not(:disabled) {
        border-color: var(--b3-theme-primary);
        color: var(--b3-theme-primary);
    }
}
${R} .${c.fileDropzoneActive} {
    border-color: var(--b3-theme-primary);
    background-color: var(--b3-theme-primary-lightest);
    color: var(--b3-theme-primary);
}
${R} .${c.fileDropzone}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -2px;
}
${R} .${c.fileDropzone}:disabled {
    opacity: .6;
    cursor: default;
}
${R} .${c.fileList} {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    overflow: hidden;
}
${R} .${c.fileItem} {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--b3-border-color);
    min-width: 0;
}
${R} .${c.fileItem}:last-child {
    border-bottom: 0;
}
${R} .${c.fileItemThumb} {
    width: 28px;
    height: 28px;
    border-radius: var(--b3-border-radius-s, 4px);
    object-fit: cover;
    flex: 0 0 auto;
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-background);
}
${R} .${c.fileSummary} .${c.fileItemThumb} {
    width: 20px;
    height: 20px;
}
${R} .${c.fileItemMeta} {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1 1 auto;
    min-width: 0;
}
${R} .${c.fileItemName} {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 14px;
    font-weight: 500;
    color: var(--b3-theme-on-background);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.fileItemSize} {
    font-size: 11px;
    font-weight: 400;
    color: var(--b3-theme-on-surface-light);
    flex: 0 0 auto;
}
${R} .${c.fileItemPreview} {
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    font-size: 11px;
    line-height: 1.4;
    color: var(--b3-theme-on-surface-light);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${R} .${c.fileItemActions} {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: 0 0 auto;
}
${P} .b3-dialog__body:has(> .${c.pickerModal}) {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
}
${P} .${c.pickerModal} {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
    box-sizing: border-box;
    color: var(--b3-theme-on-background);
}
${P} .${c.pickerModal} > *:not(.${c.pickerBody}):not(.${c.fieldError}) {
    flex-shrink: 0;
}
${P} .${c.pickerTabs} {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-border-color);
}
${P} .${c.pickerTab} {
    flex: 1 1 0;
    min-height: 24px;
    padding: 2px 10px;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-surface);
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    cursor: pointer;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${P} .${c.pickerTabActive} {
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-primary);
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(0, 0, 0, .08);
}
${P} .${c.pickerSearchRow},
${P} .${c.pickerManualRow} {
    display: flex;
    align-items: center;
    gap: 6px;
}
${P} .${c.pickerSearchRow} > .b3-text-field,
${P} .${c.pickerManualRow} > .b3-text-field {
    flex: 1 1 auto;
    min-width: 0;
}
${P} .${c.pickerBody} {
    flex: 1 1 auto;
    min-height: 120px;
    max-height: var(--psp-picker-max-height, none);
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-background);
    padding: 6px;
    box-sizing: border-box;
    transition: opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${P} .${c.pickerBody}[data-psp-loading="1"] {
    opacity: .55;
    pointer-events: none;
}
${P} .${c.inputActionBtn}[data-psp-spinning="1"] svg {
    animation: ${animSpin} .8s linear infinite;
}
@keyframes ${animSpin} {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
    ${P} .${c.pickerBody},
    ${P} .${c.inputActionBtn}[data-psp-spinning="1"] svg {
        transition: none;
        animation: none;
    }
}
${P} .${c.pickerList} {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
${P} .${c.pickerItem} {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: var(--b3-border-radius-s, 4px);
    cursor: pointer;
    font-size: 14px;
    line-height: 20px;
    color: var(--b3-theme-on-background);
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${P} .${c.pickerItem}:hover:not([aria-disabled="true"]) {
        background-color: var(--b3-list-hover);
    }
}
${P} .${c.pickerItem}[aria-disabled="true"] {
    opacity: .42;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${P} .${c.pickerItemSelected} {
    background-color: var(--b3-theme-primary-lightest);
    color: var(--b3-theme-primary);
    font-weight: 500;
}
${P} .${c.pickerItemExpand} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    margin: 0;
    border: 0;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    flex: 0 0 20px;
}
${P} .${c.pickerItemExpand} svg {
    width: 11px;
    height: 11px;
    fill: currentColor;
}
${P} .${c.pickerItemIcon} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    flex: 0 0 16px;
    font-size: 14px;
    line-height: 1;
    overflow: hidden;
    white-space: nowrap;
    object-fit: contain;
    fill: currentColor;
    color: var(--b3-theme-on-surface-light);
}
${P} .${c.pickerItemMain} {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1 1 auto;
}
${P} .${c.pickerItemLabel} {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${P} .${c.pickerItemDesc} {
    font-size: 11px;
    line-height: 1.4;
    color: var(--b3-theme-on-surface-light);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${P} .${c.pickerItemBadge} {
    flex: 0 0 auto;
    margin: 0;
}
${P} .${c.pickerStatus} {
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
    padding: 4px 0;
}
${P} .${c.pickerEmpty} {
    padding: 20px 12px;
    text-align: center;
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
}
${P} .${c.pickerPreviewBar} {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-border-color);
}
${P} .${c.pickerPreviewGlyph} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    flex: 0 0 28px;
    font-size: 20px;
    line-height: 1;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-theme-background);
    border: 1px solid var(--b3-border-color);
}
${P} .${c.pickerPreviewGlyph} svg {
    width: 18px;
    height: 18px;
    fill: currentColor;
}
${P} .${c.pickerPreviewGlyph} img {
    width: 20px;
    height: 20px;
    object-fit: contain;
    display: block;
}
${P} .${c.pickerPreviewText} {
    font-family: inherit;
    font-size: 12px;
    color: var(--b3-theme-on-background);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
${P} .${c.pickerPreviewText}[data-psp-icon-symbol="1"] {
    font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
}
${P} .${c.iconGroupTitle} {
    font-size: 11px;
    font-weight: 600;
    color: var(--b3-theme-on-surface-light);
    padding: 6px 4px 4px;
    user-select: none;
}
${P} .${c.iconGrid} {
    display: grid;
    grid-template-columns: repeat(var(--psp-icon-cols, 8), minmax(0, 1fr));
    gap: 4px;
}
${P} .${c.iconTile} {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 36px;
    padding: 6px 4px;
    border: 1px solid transparent;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-background);
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)), border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${P} .${c.iconTile}:hover {
        background-color: var(--b3-list-hover);
    }
}
${P} .${c.iconTileActive} {
    border-color: var(--b3-theme-primary);
    background-color: var(--b3-theme-primary-lightest);
    color: var(--b3-theme-primary);
}
${P} .${c.iconTileGlyph} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: var(--psp-icon-size, 18px);
    line-height: 1;
}
${P} .${c.iconTileGlyph} svg {
    width: var(--psp-icon-size, 18px);
    height: var(--psp-icon-size, 18px);
    fill: currentColor;
}
${P} .${c.iconTileGlyph} img {
    width: var(--psp-icon-size, 18px);
    height: var(--psp-icon-size, 18px);
    object-fit: contain;
    display: block;
}
${P} .${c.iconTileLabel} {
    font-size: 10px;
    line-height: 1.2;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--b3-theme-on-surface-light);
}
${R} .b3-button:disabled,
${P} .b3-button:disabled,
${R} .b3-text-field:disabled,
${P} .b3-text-field:disabled,
${R} .b3-select:disabled,
${P} .b3-select:disabled {
    opacity: .48;
    cursor: default;
}
${P} .${c.fieldError} {
    position: absolute;
    bottom: 2px;
    inset-inline: 16px;
    font-size: 12px;
    line-height: 15px;
    color: var(--b3-theme-error, #e05252);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
}
/* ---------- P2: radio / range / heading / divider / status ---------- */
${R} .${c.radioBlock} {
    display: block;
}
${R} .config-items > .${c.radioBlock}::after,
${R} .config-items > .${c.rangeBlock}::after,
${R} .config-items > .${c.statusBlock}::after,
${R} .config-items > .${c.headingRow}::after {
    top: 26px;
}
${R} .${c.radio} {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
}
${R} .${c.radioBlock} > .${c.radio} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.radioRow}:not(.${c.radioBlock}) > .${c.radio} {
    flex: 0 1 320px;
    max-width: 60%;
}
${R} .${c.radio}.${c.radioHorizontal} {
    flex-direction: row;
    flex-wrap: wrap;
}
${R} .${c.radio}.${c.radioGrid} {
    display: grid;
    grid-template-columns: repeat(var(--psp-radio-cols, 2), minmax(0, 1fr));
}
${R} .${c.radio}.${c.radioList} {
    gap: 2px;
}
${R} .${c.radioOption} {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    margin: 0;
    text-align: start;
    font: inherit;
    color: var(--b3-theme-on-background);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
    cursor: pointer;
    transition: border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        box-shadow var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.radio}.${c.radioHorizontal} > .${c.radioOption} {
    width: auto;
    flex: 1 1 140px;
}
${R} .${c.radio}.${c.radioList} > .${c.radioOption} {
    padding: 7px 10px;
    background-color: transparent;
    border-color: transparent;
}
@media (hover: hover) {
    ${R} .${c.radio}:not([aria-disabled="true"]) .${c.radioOption}:hover:not(:disabled) {
        border-color: color-mix(in srgb, var(--b3-theme-primary) 55%, var(--b3-border-color));
        background-color: color-mix(in srgb, var(--b3-theme-primary) 4%, var(--b3-theme-surface));
    }
    ${R} .${c.radio}.${c.radioList}:not([aria-disabled="true"]) .${c.radioOption}:hover:not(:disabled) {
        border-color: transparent;
        background-color: var(--b3-list-hover, var(--b3-theme-surface));
    }
}
${R} .${c.radioOption}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -1px;
}
${R} .${c.radioOptionActive} {
    border-color: var(--b3-theme-primary);
    background-color: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--b3-theme-primary) 35%, transparent);
}
${R} .${c.radio}.${c.radioList} > .${c.radioOptionActive} {
    border-color: transparent;
    box-shadow: none;
    background-color: color-mix(in srgb, var(--b3-theme-primary) 10%, transparent);
}
${R} .${c.radioOptionDisabled},
${R} .${c.radioOption}:disabled {
    opacity: .5;
    cursor: default;
}
${R} .config-item:not(.${c.unavailable}) .${c.radio}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.radioIndicator} {
    position: relative;
    flex: 0 0 16px;
    width: 16px;
    height: 16px;
    margin-top: 2px;
    border-radius: 50%;
    border: 1.5px solid var(--b3-theme-on-surface-light, var(--b3-border-color));
    background-color: var(--b3-theme-background);
    box-sizing: border-box;
    transition: border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.radioIndicator}::after {
    content: "";
    position: absolute;
    inset: 3px;
    border-radius: 50%;
    background-color: var(--b3-theme-primary);
    transform: scale(0);
    transition: transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.radioOptionActive} .${c.radioIndicator} {
    border-color: var(--b3-theme-primary);
}
${R} .${c.radioOptionActive} .${c.radioIndicator}::after {
    transform: scale(1);
}
${R} .${c.radioOptionBody} {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
${R} .${c.radioOptionHeader} {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
}
${R} .${c.radioIcon} {
    width: 15px;
    height: 15px;
    flex: 0 0 15px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--b3-theme-on-surface);
}
${R} .${c.radioIcon} svg {
    width: 15px;
    height: 15px;
}
${R} .${c.radioLabel} {
    font-size: 14px;
    font-weight: 500;
    line-height: 1.4;
    word-break: break-word;
}
${R} .${c.radioBadge} {
    display: inline-flex;
    align-items: center;
    padding: 1px 6px;
    font-size: 11px;
    line-height: 1.4;
    border-radius: var(--b3-border-radius-s, 4px);
    color: var(--b3-theme-primary);
    background-color: color-mix(in srgb, var(--b3-theme-primary) 12%, transparent);
}
${R} .${c.radioDesc} {
    font-size: 12px;
    line-height: 1.45;
    word-break: break-word;
}

${R} .${c.rangeBlock} {
    display: block;
}
${R} .${c.range} {
    --psp-range-start: 0;
    --psp-range-end: 1;
    --psp-range-overshoot: 0px;
    --psp-range-thumb-size: 16px;
    --psp-range-track-height: 4px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
}
${R} .${c.rangeRow}:not(.${c.rangeBlock}) > .${c.range} {
    flex: 0 1 240px;
    width: 240px;
    max-width: 55%;
}
${R} .${c.rangeBlock} > .${c.range} {
    width: 100%;
    margin-top: 8px;
}
${R}.${c.mobile} .${c.range} {
    --psp-range-thumb-size: 18px;
    --psp-range-track-height: 5px;
}
${R} .${c.rangeMain} {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    min-width: 0;
}
${R} .${c.rangeTrackArea} {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
}
${R} .${c.rangeControl} {
    position: relative;
    width: 100%;
    min-width: 0;
    height: 28px;
    display: flex;
    align-items: center;
    touch-action: pan-y;
    cursor: grab;
    -webkit-tap-highlight-color: transparent;
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeControl} {
    cursor: grabbing;
}
${R} .${c.range}[aria-disabled="true"] .${c.rangeControl} {
    cursor: default;
}
${R} .config-item:not(.${c.unavailable}) .${c.range}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.rangeTrack} {
    position: relative;
    width: calc(100% - var(--psp-range-thumb-size, 16px));
    margin-inline: auto;
    height: var(--psp-range-track-height, 4px);
    border-radius: 999px;
    background-color: var(--b3-theme-surface-lighter, var(--b3-border-color));
    overflow: hidden;
    pointer-events: none;
    transform: translate3d(var(--psp-range-overshoot, 0px), 0, 0);
    will-change: transform, height;
    transition: height .18s cubic-bezier(.22, 1, .36, 1),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        transform .28s cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeTrack} {
    height: calc(var(--psp-range-track-height, 4px) + 2px);
    transition: height .18s cubic-bezier(.22, 1, .36, 1),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.rangeFill} {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background-color: var(--b3-theme-primary);
    transform-origin: left center;
    transform: translate3d(calc(var(--psp-range-start, 0) * 100%), 0, 0) scaleX(calc(var(--psp-range-end, 1) - var(--psp-range-start, 0)));
    will-change: transform;
    transition: transform .22s cubic-bezier(.22, 1, .36, 1),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
[dir="rtl"] ${R} .${c.rangeFill} {
    transform-origin: right center;
    transform: translate3d(calc(var(--psp-range-start, 0) * -100%), 0, 0) scaleX(calc(var(--psp-range-end, 1) - var(--psp-range-start, 0)));
}
${R} .${c.rangeFillDraggable} {
    pointer-events: auto;
    cursor: grab;
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeFill} {
    transition: none;
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeFillDraggable} {
    cursor: grabbing;
}
${R} .${c.rangeThumbRail} {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transform: translate3d(var(--psp-range-overshoot, 0px), 0, 0);
    will-change: transform;
    transition: transform .28s cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeThumbRail} {
    transition: none;
}
${R} .${c.rangeThumbPos} {
    position: absolute;
    top: 50%;
    inset-inline-start: 0;
    width: calc(100% - var(--psp-range-thumb-size, 16px));
    height: 0;
    pointer-events: none;
    z-index: 1;
    will-change: transform;
    transition: transform .22s cubic-bezier(.22, 1, .36, 1);
}
${R} .${c.rangeThumbPos}[data-psp-range-thumb-pos="start"] {
    transform: translate3d(calc(var(--psp-range-start, 0) * 100%), 0, 0);
}
${R} .${c.rangeThumbPos}[data-psp-range-thumb-pos="end"] {
    transform: translate3d(calc(var(--psp-range-end, 1) * 100%), 0, 0);
}
[dir="rtl"] ${R} .${c.rangeThumbPos}[data-psp-range-thumb-pos="start"] {
    transform: translate3d(calc(var(--psp-range-start, 0) * -100%), 0, 0);
}
[dir="rtl"] ${R} .${c.rangeThumbPos}[data-psp-range-thumb-pos="end"] {
    transform: translate3d(calc(var(--psp-range-end, 1) * -100%), 0, 0);
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeThumbPos} {
    transition: none;
}
${R} .${c.rangeThumbPos}:has(.${c.rangeThumbActive}),
${R} .${c.rangeThumbPos}:has(.${c.rangeThumb}:focus-visible),
${R} .${c.rangeThumbPos}:has(.${c.rangeThumb}:hover) {
    z-index: 2;
}
${R} .${c.rangeThumb} {
    position: absolute;
    top: 0;
    inset-inline-start: 0;
    width: var(--psp-range-thumb-size, 16px);
    height: var(--psp-range-thumb-size, 16px);
    padding: 0;
    margin: 0;
    border-radius: 50%;
    box-sizing: border-box;
    background-color: var(--b3-theme-background);
    border: 2px solid var(--b3-theme-primary);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .18), 0 0 0 0 transparent;
    pointer-events: auto;
    cursor: grab;
    transform: translate3d(0, -50%, 0) scale(1);
    will-change: transform, box-shadow;
    transition: transform .2s cubic-bezier(.22, 1, .36, 1),
        box-shadow .2s cubic-bezier(.22, 1, .36, 1),
        border-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        background-color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
@media (hover: hover) {
    ${R} .${c.range}:not([aria-disabled="true"]) .${c.rangeThumb}:hover {
        transform: translate3d(0, -50%, 0) scale(1.1);
        box-shadow: 0 1px 4px rgba(0, 0, 0, .22), 0 0 0 4px color-mix(in srgb, var(--b3-theme-primary) 14%, transparent);
    }
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeThumb}.${c.rangeThumbActive},
${R} .${c.rangeThumbActive} {
    cursor: grabbing;
    transform: translate3d(0, -50%, 0) scale(1.18);
    box-shadow: 0 2px 6px rgba(0, 0, 0, .24), 0 0 0 6px color-mix(in srgb, var(--b3-theme-primary) 20%, transparent);
}
${R} .${c.rangeThumb}:focus-visible {
    outline: none;
    transform: translate3d(0, -50%, 0) scale(1.1);
    box-shadow: 0 0 0 2px var(--b3-theme-background), 0 0 0 4px var(--b3-theme-primary);
}
${R} .${c.rangeThumb}:disabled {
    cursor: default;
}
${R} .${c.rangeThumbTooltip} {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 50%;
    transform: translateX(-50%) translateY(2px);
    padding: 2px 6px;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-tooltips-background, #303133);
    color: var(--b3-tooltips-color, #fff);
    font-size: 11px;
    line-height: 1.3;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1)),
        transform var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.rangeThumb}:hover .${c.rangeThumbTooltip},
${R} .${c.rangeThumb}:focus-visible .${c.rangeThumbTooltip},
${R} .${c.rangeThumbActive} .${c.rangeThumbTooltip} {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
}
${R} .${c.rangeValue} {
    display: none;
    flex: 0 0 auto;
    min-width: 3ch;
    text-align: end;
    font-size: 14px;
    line-height: 28px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    transition: color var(--psp-transition-fast, .15s cubic-bezier(.2, 0, 0, 1));
}
${R} .${c.range}[data-psp-range-dragging="true"] .${c.rangeValue} {
    color: var(--b3-theme-primary);
}
${R} .${c.rangeShowValue} .${c.rangeValue},
${R}.${c.mobile} .${c.range}:not(.${c.rangeHideValue}) .${c.rangeValue} {
    display: inline-block;
}
${R} .${c.rangeTicks} {
    position: relative;
    height: 20px;
    width: calc(100% - var(--psp-range-thumb-size, 16px));
    margin-inline: auto;
}
${R} .${c.rangeTick} {
    position: absolute;
    top: 0;
    inset-inline-start: calc(var(--psp-tick-pos, 0) * 100%);
    transform: translateX(-50%);
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
}
[dir="rtl"] ${R} .${c.rangeTick} {
    transform: translateX(50%);
}
${R} .${c.rangeTickMark} {
    width: 1px;
    height: 4px;
    background-color: var(--b3-border-color);
}
${R} .${c.rangeTickLabel} {
    font-size: 11px;
    line-height: 1.2;
    color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
${R} .${c.rangeInputs} {
    display: flex;
    align-items: center;
    gap: 8px;
}
${R} .${c.rangeInputField} {
    flex: 1 1 0;
    min-width: 0;
    height: 28px;
    font-variant-numeric: tabular-nums;
}
${R} .${c.rangeInputSep} {
    flex: 0 0 auto;
    font-size: 12px;
}

${R} .${c.headingRow} {
    display: block;
    padding-top: 16px;
    padding-bottom: 6px;
    border-bottom: none;
}
${R} .${c.headingCompact} {
    padding-top: 10px;
    padding-bottom: 4px;
}
${R} .${c.heading} {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    min-width: 0;
}
${R} .${c.headingHeader} {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
}
${R} .${c.headingAlignCenter} .${c.headingHeader} {
    justify-content: center;
}
${R} .${c.headingAlignCenter} .${c.headingDesc} {
    text-align: center;
}
${R} .${c.headingAlignRight} .${c.headingHeader} {
    justify-content: flex-end;
}
${R} .${c.headingAlignRight} .${c.headingDesc} {
    text-align: right;
}
${R} .${c.headingTitleWrap} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
${R} .${c.headingIcon} {
    width: 16px;
    height: 16px;
    flex: 0 0 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--b3-theme-primary);
}
${R} .${c.headingIcon} svg {
    width: 16px;
    height: 16px;
}
${R} .${c.headingTitle} {
    font-weight: 600;
    color: var(--b3-theme-on-background);
    line-height: 1.4;
}
${R} .${c.headingLevel1} .${c.headingTitle} {
    font-size: 16px;
}
${R} .${c.headingLevel2} .${c.headingTitle} {
    font-size: 14px;
}
${R} .${c.headingLevel3} .${c.headingTitle} {
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: .04em;
    color: var(--b3-theme-on-surface);
}
${R} .${c.headingBadge} {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
    line-height: 1.4;
    background-color: var(--psp-status-bg, var(--b3-theme-surface));
    color: var(--psp-status-fg, var(--b3-theme-on-surface));
}
${R} .${c.headingActions} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}
${R} .${c.headingDesc} {
    font-size: 12px;
    line-height: 1.5;
}
${R} .${c.headingDivider} {
    height: 1px;
    margin-top: 4px;
    background-color: var(--b3-border-color);
}

${R} .${c.dividerRow} {
    display: block;
    padding-top: 10px;
    padding-bottom: 10px;
    border-bottom: none;
}
${R} .${c.dividerCompact} {
    padding-top: 4px;
    padding-bottom: 4px;
}
${R} .${c.dividerRelaxed} {
    padding-top: 18px;
    padding-bottom: 18px;
}
${R} .${c.dividerInset} .${c.divider} {
    padding-inline: 16px;
}
${R} .${c.divider} {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    box-sizing: border-box;
}
${R} .${c.dividerLine} {
    flex: 1 1 auto;
    height: 0;
    border-top: 1px solid var(--b3-border-color);
}
${R} .${c.dividerDashed} .${c.dividerLine} {
    border-top-style: dashed;
}
${R} .${c.dividerDotted} .${c.dividerLine} {
    border-top-style: dotted;
}
${R} .${c.dividerLabel} {
    flex: 0 0 auto;
    font-size: 12px;
    line-height: 1.3;
    color: var(--b3-theme-on-surface-light, var(--b3-theme-on-surface));
    white-space: nowrap;
}

${R} .${c.statusToneNeutral} {
    --psp-status-color: var(--b3-theme-on-surface-light, #8a8f98);
    --psp-status-bg: var(--b3-theme-surface);
    --psp-status-fg: var(--b3-theme-on-surface);
}
${R} .${c.statusToneInfo} {
    --psp-status-color: var(--b3-theme-primary, #3575f0);
    --psp-status-bg: color-mix(in srgb, var(--b3-theme-primary, #3575f0) 12%, transparent);
    --psp-status-fg: var(--b3-theme-primary, #3575f0);
}
${R} .${c.statusToneSuccess} {
    --psp-status-color: var(--b3-card-success-color, #2e9e5b);
    --psp-status-bg: color-mix(in srgb, var(--b3-card-success-color, #2e9e5b) 14%, transparent);
    --psp-status-fg: var(--b3-card-success-color, #2e9e5b);
}
${R} .${c.statusToneWarning} {
    --psp-status-color: var(--b3-card-warning-color, #d9822b);
    --psp-status-bg: color-mix(in srgb, var(--b3-card-warning-color, #d9822b) 14%, transparent);
    --psp-status-fg: var(--b3-card-warning-color, #d9822b);
}
${R} .${c.statusToneDanger} {
    --psp-status-color: var(--b3-theme-error, #e05252);
    --psp-status-bg: color-mix(in srgb, var(--b3-theme-error, #e05252) 14%, transparent);
    --psp-status-fg: var(--b3-theme-error, #e05252);
}
${R} .${c.statusBlock} {
    display: block;
}
${R} .${c.status} {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}
${R} .${c.statusRow}:not(.${c.statusBlock}) > .${c.status} {
    flex: 0 1 auto;
    align-items: flex-end;
    max-width: 60%;
}
${R} .${c.statusBlock} > .${c.status} {
    width: 100%;
    margin-top: 8px;
    padding: 10px 12px;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    border: 1px solid var(--b3-border-color);
    box-sizing: border-box;
}
${R} .${c.statusHeader} {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    min-width: 0;
}
${R} .${c.statusDot} {
    width: 8px;
    height: 8px;
    flex: 0 0 8px;
    border-radius: 50%;
    background-color: var(--psp-status-color);
}
@keyframes psp-status-pulse-${scopeId} {
    0%, 100% {
        box-shadow: 0 0 0 0 color-mix(in srgb, var(--psp-status-color) 45%, transparent);
    }
    50% {
        box-shadow: 0 0 0 5px transparent;
    }
}
${R} .${c.statusDotPulse} {
    animation: psp-status-pulse-${scopeId} 1.6s ease-in-out infinite;
}
${R} .${c.statusValue} {
    font-size: 14px;
    font-weight: 500;
    color: var(--b3-theme-on-background);
    word-break: break-word;
}
${R} .${c.statusBadge} {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
    line-height: 1.4;
    background-color: var(--psp-status-bg);
    color: var(--psp-status-fg);
}
${R} .${c.statusActions} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-inline-start: auto;
    flex-wrap: wrap;
}
${R} .${c.statusDetail} {
    font-size: 12px;
    line-height: 1.45;
    word-break: break-word;
}
${R} .${c.statusProgressWrap} {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
}
${R} .${c.statusProgressBar} {
    position: relative;
    flex: 1 1 auto;
    height: 6px;
    border-radius: 999px;
    background-color: var(--b3-theme-surface-lighter, var(--b3-border-color));
    overflow: hidden;
}
${R} .${c.statusProgressFill} {
    height: 100%;
    border-radius: inherit;
    background-color: var(--psp-status-color);
    transition: width .22s cubic-bezier(.22, 1, .36, 1);
}
@keyframes psp-status-indeterminate-${scopeId} {
    0% {
        transform: translateX(-100%);
    }
    100% {
        transform: translateX(300%);
    }
}
${R} .${c.statusProgressIndeterminate} {
    width: 35%;
    animation: psp-status-indeterminate-${scopeId} 1.4s ease-in-out infinite;
}
${R} .${c.statusProgressText} {
    flex: 0 0 auto;
    font-size: 12px;
    line-height: 1;
    font-variant-numeric: tabular-nums;
}
${R} .config-item:not(.${c.unavailable}) .${c.status}[aria-disabled="true"] {
    opacity: .6;
}
@media (max-width: ${narrowBreakpoint}px) {
    ${D} .b3-dialog__action {
        padding: 7px 8px;
    }
    .b3-dialog__body ${R} > .${c.views} > .${c.panes} > .${c.view} {
        padding: 8px;
    }
    .b3-dialog__body ${R} > .${c.side} {
        width: auto;
        padding: 12px 4px;
    }
    .b3-dialog__body ${R} > .${c.side} .b3-list-item {
        width: 24px;
        margin: 8px auto;
    }
    .b3-dialog__body ${R} > .${c.side} .b3-list-item__text {
        display: none;
    }
    .b3-dialog__body ${R} .${c.search} {
        padding: 8px 10px 6px 18px;
    }
    .b3-dialog__body ${R}.${c.mobile} > .${c.search} {
        padding: 8px 8px 6px;
    }
    .b3-dialog__body ${R} .${c.group} {
        padding: 8px 10px 4px;
    }
    .b3-dialog__body ${R}.${c.searchActive} > .${c.views} > .${c.panes} > .${c.view},
    .b3-dialog__body ${R}.${c.flatLayout} > .${c.views} > .${c.panes} > .${c.view} {
        padding: 0 10px;
    }
    .b3-dialog__body ${R}.${c.searchActive}.${c.mobile} > .${c.views} > .${c.panes} > .${c.view},
    .b3-dialog__body ${R}.${c.flatLayout}.${c.mobile} > .${c.views} > .${c.panes} > .${c.view} {
        padding: 0 8px;
    }
    .b3-dialog__body ${R}.${c.searchBlur}:not(.${c.mobile}) > .${c.views} > .${c.panes} > .${c.view} {
        padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 4px);
        scroll-padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 8px);
    }
    .b3-dialog__body ${R}.${c.searchBlur}:not(.${c.mobile}).${c.flatLayout} > .${c.views} > .${c.panes},
    .b3-dialog__body ${R}.${c.searchBlur}:not(.${c.mobile}).${c.searchActive} > .${c.views} > .${c.panes} {
        padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 4px);
        scroll-padding-top: calc(var(${SEARCH_OVERLAY_HEIGHT_VAR}, 56px) + 8px);
    }
    .b3-dialog__body ${R}.${c.searchBlur}:not(.${c.mobile}).${c.flatLayout} > .${c.views} > .${c.panes} > .${c.view},
    .b3-dialog__body ${R}.${c.searchBlur}:not(.${c.mobile}).${c.searchActive} > .${c.views} > .${c.panes} > .${c.view} {
        padding-top: 0;
        scroll-padding-top: 0;
    }
    .b3-dialog__body ${R} .b3-label.config-item,
    .b3-dialog__body ${R} .config-item {
        padding: 8px 10px;
    }
    .b3-dialog__body ${R} .${c.collapseBtn} {
        width: 22px;
        height: 22px;
    }
    .b3-dialog__body ${R} .${c.collapseBtn} svg {
        width: 11px;
        height: 11px;
    }
    .b3-dialog__body ${R} .b3-label.config-item.${c.child} {
        padding-inline-start: 26px;
    }
    .b3-dialog__body ${R} .config-items > .${c.child}::before,
    .b3-dialog__body ${R} .config-items > .${c.child}::after {
        inset-inline-start: 12px;
    }
    .b3-dialog__body ${R} .config-items > .${c.child}::after {
        width: 8px;
    }
    .b3-dialog__body ${R} .config-items > .${c.textareaRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.segmentedBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.chipsBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.wheelBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.carouselRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.customBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.tagsBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.comboboxBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.kvListRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.entityBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.fileBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.radioBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.rangeBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.statusBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.headingRow}::after {
        top: 22px;
    }
    .b3-dialog__body ${R} .${c.segmentedRow}:not(.${c.segmentedBlock}) > .${c.segmented},
    .b3-dialog__body ${R} .${c.chipsRow}:not(.${c.chipsBlock}) > .${c.chips},
    .b3-dialog__body ${R} .${c.wheelRow}:not(.${c.wheelBlock}) > .${c.wheel},
    .b3-dialog__body ${R} .${c.tagsRow}:not(.${c.tagsBlock}) > .${c.tags},
    .b3-dialog__body ${R} .${c.comboboxRow}:not(.${c.comboboxBlock}) > .${c.combobox},
    .b3-dialog__body ${R} .${c.entityRow}:not(.${c.entityBlock}) > .${c.entity},
    .b3-dialog__body ${R} .${c.fileRow}:not(.${c.fileBlock}) > .${c.file},
    .b3-dialog__body ${R} .${c.radioRow}:not(.${c.radioBlock}) > .${c.radio},
    .b3-dialog__body ${R} .${c.rangeRow}:not(.${c.rangeBlock}) > .${c.range},
    .b3-dialog__body ${R} .${c.statusRow}:not(.${c.statusBlock}) > .${c.status},
    .b3-dialog__body ${R} .${c.iconRow} > .${c.icon},
    .b3-dialog__body ${R} .${c.colorRow} > .${c.color} {
        flex: 1 1 100%;
        width: 100%;
        max-width: 100%;
        margin-inline-start: 0;
        justify-content: flex-start;
        margin-top: 6px;
    }
    .b3-dialog__body ${R} .${c.colorAlpha} {
        flex: 1 1 100%;
        width: 100%;
    }
    .b3-dialog__body ${R} .${c.radio}.${c.radioGrid} {
        grid-template-columns: 1fr;
    }
    .b3-dialog__body ${R} .${c.range}:not(.${c.rangeHideValue}) .${c.rangeValue} {
        display: inline-block;
    }
    .b3-dialog__body ${R} .${c.colorRow} > .${c.color} > [data-psp-color-field],
    .b3-dialog__body ${R} .${c.iconRow} > .${c.icon} > [data-psp-icon-field] {
        flex: 1 1 100%;
        width: 100%;
        max-width: 100%;
    }
    .b3-dialog__body ${R} .${c.customRow}:not(.${c.customBlock}) > .${c.customSlot} {
        width: 100%;
        margin-inline-start: 0;
        justify-content: flex-start;
        margin-top: 6px;
    }
    .b3-dialog__body ${R} .config-item:has(.${c.fieldError}:not(.fn__none)) {
        padding-bottom: 22px;
    }
    .b3-dialog__body ${R} .config-item__main {
        flex: 1 1 100%;
        margin: 0;
    }
    .b3-dialog__body ${R} .config-item.${c.sub} > .config-item__main {
        flex: 1 1 0;
    }
    .b3-dialog__body ${R} .config-item.${c.sub} > .b3-select {
        flex: 0 1 auto;
        width: auto;
        min-width: 7rem;
        max-width: 55%;
        margin-top: 0;
    }
    .b3-dialog__body ${R} .config-item.${c.sub} > .${c.segmented} {
        flex: 0 1 auto;
        max-width: 60%;
        margin-top: 0;
    }
    .b3-dialog__body ${R} .config-item.${c.sub} > .${c.slider},
    .b3-dialog__body ${R} .config-item.${c.sub} > .${c.stepper} {
        flex: 0 1 auto;
        width: auto;
        min-width: 7rem;
        max-width: 55%;
        margin-top: 0;
    }
    .b3-dialog__body ${R} .${c.slider} {
        flex-wrap: nowrap;
        gap: 10px;
    }
    .b3-dialog__body ${R} .${c.slider} > .${c.sliderControl} {
        flex: 1 1 auto;
        width: auto;
        min-width: 0;
        margin-top: 0;
    }
    .b3-dialog__body ${R} .${c.slider}:not(.${c.sliderHideValue}) > .${c.sliderValue} {
        display: inline-block;
    }
    .b3-dialog__body ${R} .config-item > .fn__space {
        display: none;
    }
    .b3-dialog__body ${R} .config-item:not(.${c.sub}) > .fn__size200:not(.b3-switch),
    .b3-dialog__body ${R} .config-item > .b3-text-field,
    .b3-dialog__body ${R} .config-item > .b3-select {
        width: 100%;
        max-width: 100%;
        margin-inline-start: 0;
        margin-top: 6px;
    }
    .b3-dialog__body ${R} .${c.codeEditor} {
        margin-top: 6px !important;
    }
    .b3-dialog__body ${R} .${c.note} {
        display: block;
    }
    .b3-dialog__body ${R} .${c.noteActions} {
        width: auto;
        margin-top: 12px;
    }
    .b3-dialog__body ${R} .${c.noteActions} .b3-button {
        width: 100%;
    }
    .b3-dialog__body ${R} .config-item__number {
        flex-wrap: nowrap;
    }
    .b3-dialog__body ${R} .config-item__number > .b3-text-field {
        width: auto;
        margin-top: 0;
    }
}
${buildIssue6Css(c, R, P, narrowBreakpoint)}
`;
    return customCss.trim() ? `${baseCss}\n${customCss}\n` : baseCss;
};

/**
 * 在面板所属 `Document` 中注入或重写样式表（幂等，插件重载无需刷新页面即可生效）。
 */
export const ensurePanelCss = (
    doc: Document,
    classes: PanelClasses,
    scopeId: string,
    narrowBreakpoint = 750,
    customCss = "",
): void => {
    const styleId = `${classes.root}-css-${scopeId}`;
    const css = buildPanelCss(classes, scopeId, narrowBreakpoint, customCss);
    let element = doc.getElementById(styleId) as HTMLStyleElement | null;
    if (!element) {
        element = doc.createElement("style");
        element.id = styleId;
        doc.head.append(element);
    }
    if (element.textContent !== css) {
        element.textContent = css;
    }
};
