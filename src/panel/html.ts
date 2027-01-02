/**
 * 思源原生风格的面板 HTML 基元构造器（支持分组主行/缩进子行与独立顶层行）。
 */
import {
    colorToAlpha,
    colorToCss,
    colorToHexRgb,
    sameColorValue,
} from "../core/color";
import {
    classifySiYuanIcon,
    defaultEntityIconName,
    resolveSiYuanDefaultEntityIcon,
    type SiYuanDefaultIconRole,
} from "../core/entity";
import {
    formatFileSize,
    isPreviewableImageDataUrl,
    normalizeAcceptAttr,
    normalizeFileEntry,
} from "../core/file";
import {
    highlightCodeHtml,
    type NormalizedTextareaHighlight,
} from "../core/highlight";
import {
    isCustomEmojiImagePath,
    isSiYuanIconSymbol,
    resolveIconDisplayLabel,
} from "../core/icon";
import {
    escapeHtml,
    isSafeImageSrc,
    renderRichBlock,
    renderRichInline,
} from "../core/rich-text";
import type {ResolvedRangeTick} from "../core/range";
import type {
    EntityOption,
    KeyValueEntry,
    SiYuanEntityType,
    SliderAppearance,
    StatusTone,
} from "../types";
import type {PanelClasses} from "./classes";

export {escapeHtml};

const extraClass = (className?: string): string => {
    const trimmed = className?.trim();
    return trimmed ? ` ${escapeHtml(trimmed)}` : "";
};

export interface RenderedTab {
    id: string;
    label: string;
    icon?: string;
    iconSvg?: string;
    className?: string;
}

export interface TabBarArrowLabels {
    start: string;
    end: string;
}

export interface SubtitleCollapseOptions {
    itemId: string;
    collapsed: boolean;
    label: string;
}

export interface ActionButtonOptions {
    disabled?: boolean;
    appearance?: "outline" | "block";
    tone?: "primary" | "pink" | "danger";
    icon?: string;
    iconSvg?: string;
    className?: string;
}

export const mainHtml = (
    c: PanelClasses,
    title: string,
    description?: string,
    richText = true,
): string =>
    `<div class="fn__flex-1 config-item__main"><div class="config-name">${escapeHtml(title)}</div>${
        description ?
            `<div class="b3-label__text${richText ? ` ${c.richText}` : ""}">${
                richText ? renderRichInline(description) : escapeHtml(description)
            }</div>` :
            ""
    }</div>`;

export const markLastChildRow = (rowsHtml: string, c: PanelClasses): string => {
    const pattern = /class="([^"]*)"/g;
    let index = -1;
    let match = pattern.exec(rowsHtml);
    while (match) {
        if (match[1].split(/\s+/).includes(c.child)) {
            index = match.index;
        }
        match = pattern.exec(rowsHtml);
    }
    if (index < 0) {
        return rowsHtml;
    }
    const head = rowsHtml.slice(0, index + 'class="'.length);
    const tail = rowsHtml.slice(index + 'class="'.length);
    return `${head}${c.lastChild} ${tail}`;
};

export const searchBoxHtml = (
    c: PanelClasses,
    placeholder: string,
    clearLabel: string,
    clearable = true,
): string =>
    `<div class="${c.search}">
    <div class="${c.searchField}">
        <input class="b3-text-field${clearable ? ` ${c.inputHasClear}` : ""}" type="text" data-psp-search="1" role="searchbox"
        autocomplete="off" spellcheck="false" placeholder="${escapeHtml(placeholder)}" aria-label="${
        escapeHtml(placeholder)
    }"/>${
        clearable ?
            `
        <button class="${c.searchClear} fn__none" type="button" data-psp-search-clear="1"
        aria-label="${escapeHtml(clearLabel)}" title="${escapeHtml(clearLabel)}">
            <svg><use xlink:href="#iconClose"></use></svg>
        </button>` :
            ""
    }
    </div>
</div>`;

export const tabSideHtml = (c: PanelClasses, itemsHtml: string): string =>
    `<div class="${c.side} b3-list b3-list--background">
    <ul class="${c.tabs}" role="tablist" tabindex="-1">${itemsHtml}</ul>
</div>`;

export const tabBarHtml = (c: PanelClasses, itemsHtml: string, arrows?: TabBarArrowLabels): string => {
    const startAttr = arrows?.start ?
        ` aria-label="${escapeHtml(arrows.start)}" title="${escapeHtml(arrows.start)}"` :
        "";
    const endAttr = arrows?.end ?
        ` aria-label="${escapeHtml(arrows.end)}" title="${escapeHtml(arrows.end)}"` :
        "";
    return `<div class="layout-tab-bar fn__flex fn__flex-shrink"><button class="${c.tabBarArrow} ${c.tabBarArrowStart}" type="button" data-psp-tabbar-scroll="start" tabindex="-1" aria-hidden="true"${startAttr}><svg aria-hidden="true"><use xlink:href="#iconLeft"></use></svg></button><div class="${c.tabBarScroll}">${itemsHtml}</div><button class="${c.tabBarArrow} ${c.tabBarArrowEnd}" type="button" data-psp-tabbar-scroll="end" tabindex="-1" aria-hidden="true"${endAttr}><svg aria-hidden="true"><use xlink:href="#iconRight"></use></svg></button></div>`;
};

const tabIconHtml = (c: PanelClasses, tab: RenderedTab, mobile: boolean): string => {
    if (tab.iconSvg) {
        return tab.iconSvg;
    }
    if (!tab.icon) {
        return "";
    }
    const cls = mobile ? c.tabIcon : "b3-list-item__graphic";
    return `<svg class="${cls}"><use xlink:href="#${escapeHtml(tab.icon)}"></use></svg>`;
};

export const tabItemHtml = (c: PanelClasses, tab: RenderedTab, active: boolean, mobile: boolean): string => {
    const extra = extraClass(tab.className);
    if (mobile) {
        return `<div class="${c.tab} item${active ? " item--focus" : ""}${extra}"
    data-psp-tab="${escapeHtml(tab.id)}" role="tab" tabindex="0"${active ? ' aria-selected="true"' : ""}>
    ${tabIconHtml(c, tab, true)}
    <span class="item__text">${escapeHtml(tab.label)}</span>
</div>`;
    }
    return `<li class="b3-list-item ${c.tab}${active ? " b3-list-item--focus" : ""}${extra}"
    data-psp-tab="${escapeHtml(tab.id)}" role="tab" tabindex="0"${active ? ' aria-selected="true"' : ""}>
    ${tabIconHtml(c, tab, false)}
    <span class="b3-list-item__text">${escapeHtml(tab.label)}</span>
</li>`;
};

export const tabPaneHtml = (
    c: PanelClasses,
    id: string,
    bodyHtml: string,
    active: boolean,
    className?: string,
): string =>
    `<div class="${c.view}${active ? "" : " fn__none"}${extraClass(className)}" data-psp-tab-panel="${escapeHtml(id)}" role="tabpanel">
    <div class="config-items">${bodyHtml}</div>
</div>`;

export const searchGroupHtml = (c: PanelClasses, category: string, label: string, hidden = true): string =>
    `<div class="${c.group}${hidden ? " fn__none" : ""}" data-psp-search-group="${escapeHtml(category)}">${
        escapeHtml(label)
    }</div>`;

export const categoryEmptyHtml = (c: PanelClasses, message: string, hidden = false): string =>
    `<div class="${c.categoryEmpty}${hidden ? " fn__none" : ""}">${escapeHtml(message)}</div>`;

export const unavailableReasonRowHtml = (c: PanelClasses, reasons: string[]): string =>
    `<div class="b3-label config-item ${c.child} ${c.unavailableReason}">
    <div class="${c.unavailableReasonBody}">${
        reasons.map((reason) => `<div class="${c.unavailableReasonText}">${escapeHtml(reason)}</div>`).join("")
    }</div>
</div>`;

export const tabViewsHtml = (c: PanelClasses, searchHtml: string, panesHtml: string, trailingHtml = ""): string =>
    `<div class="${c.views}">${searchHtml}<div class="${c.panes}">${panesHtml}${trailingHtml}</div></div>`;

export const switchControlHtml = (
    key: string,
    label: string,
    checked: boolean,
    disabled = false,
): string =>
    `<input class="b3-switch fn__flex-center" type="checkbox" data-psp-switch="${escapeHtml(key)}" aria-label="${
        escapeHtml(label)
    }"${checked ? " checked" : ""}${disabled ? " disabled" : ""}/>`;

export interface RenderedSelectOption {
    value: string;
    label: string;
    group?: string;
}

export type AsyncOptionsState = "loading" | "error";

export const selectOptionsHtml = (
    options: readonly RenderedSelectOption[],
    current: string,
): string => {
    type Segment =
        | {kind: "option"; option: RenderedSelectOption;}
        | {kind: "group"; label: string; options: RenderedSelectOption[];};
    const segments: Segment[] = [];
    const groups = new Map<string, {kind: "group"; label: string; options: RenderedSelectOption[];}>();
    for (const option of options) {
        const groupLabel = option.group?.trim();
        if (!groupLabel) {
            segments.push({kind: "option", option});
            continue;
        }
        let bucket = groups.get(groupLabel);
        if (!bucket) {
            bucket = {kind: "group", label: groupLabel, options: []};
            groups.set(groupLabel, bucket);
            segments.push(bucket);
        }
        bucket.options.push(option);
    }
    const renderOption = (option: RenderedSelectOption): string =>
        `<option value="${escapeHtml(option.value)}"${option.value === current ? " selected" : ""}>${
            escapeHtml(option.label)
        }</option>`;
    return segments.map((segment) => {
        if (segment.kind === "option") {
            return renderOption(segment.option);
        }
        return `<optgroup label="${escapeHtml(segment.label)}">${
            segment.options.map(renderOption).join("")
        }</optgroup>`;
    }).join("");
};

export const selectControlHtml = (
    key: string,
    options: readonly RenderedSelectOption[],
    current: string,
    disabled = false,
    asyncOptions?: {state?: AsyncOptionsState; statusLabel?: string;},
): string => {
    const state = asyncOptions?.state;
    const isLocked = disabled || state === "loading" || (state === "error" && options.length === 0);
    const stateAttr = state ? ` data-psp-async-state="${state}"` : "";
    const innerHtml = state === "loading" || (state === "error" && options.length === 0) ?
        `<option value="">${escapeHtml(asyncOptions?.statusLabel ?? "")}</option>` :
        selectOptionsHtml(options, current);
    return `<select class="b3-select fn__flex-center fn__size200" data-psp-select="${escapeHtml(key)}"${stateAttr}${
        isLocked ? " disabled" : ""
    }>${innerHtml}</select>`;
};

export const subtitleRowHtml = (
    c: PanelClasses,
    title: string,
    description?: string,
    control?: {key: string; html: string; toggles?: boolean;},
    collapse?: SubtitleCollapseOptions,
    richText = true,
): string => {
    const collapseButton = collapse ?
        `<button class="${c.collapseBtn}" type="button" data-psp-collapse-toggle="${
            escapeHtml(collapse.itemId)
        }" aria-expanded="${collapse.collapsed ? "false" : "true"}" aria-label="${escapeHtml(collapse.label)}" title="${
            escapeHtml(collapse.label)
        }"><svg aria-hidden="true"><use xlink:href="#iconRight"></use></svg></button>` :
        "";
    const descHtml = description ?
        `<div class="b3-label__text${richText ? ` ${c.richText}` : ""}">${
            richText ? renderRichInline(description) : escapeHtml(description)
        }</div>` :
        "";
    const main = collapse ?
        `<div class="fn__flex-1 config-item__main"><div class="${c.titleRow}"><div class="config-name">${
            escapeHtml(title)
        }</div>${collapseButton}</div>${descHtml}</div>` :
        mainHtml(c, title, description, richText);
    const collapseClasses = collapse ?
        ` ${c.collapsibleSub}${collapse.collapsed ? ` ${c.collapsedSub}` : ""}` :
        "";
    const interactiveClass = collapse || control?.toggles ? ` ${c.interactiveRow}` : "";
    if (!control) {
        return `<div class="b3-label config-item ${c.sub}${collapseClasses}${interactiveClass}">${main}</div>`;
    }
    if (control.toggles && collapse) {
        return `<div class="fn__flex b3-label config-item ${c.sub} ${c.subSwitch}${collapseClasses}${interactiveClass}" data-psp-row="${
            escapeHtml(control.key)
        }">
    ${main}
    <span class="fn__space"></span>
    ${control.html}
</div>`;
    }
    const tag = control.toggles ? "label" : "div";
    return `<${tag} class="fn__flex b3-label config-item ${c.sub}${collapseClasses}${interactiveClass}" data-psp-row="${
        escapeHtml(control.key)
    }">
    ${main}
    <span class="fn__space"></span>
    ${control.html}
</${tag}>`;
};

const childCls = (c: PanelClasses, isChild: boolean): string => (isChild ? ` ${c.child}` : "");

export const switchRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    checked: boolean,
    description?: string,
    disabled = false,
    isChild = true,
    className?: string,
    richText = true,
): string =>
    `<label class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.interactiveRow}${extraClass(className)}" data-psp-row="${
        escapeHtml(key)
    }">
    ${mainHtml(c, title, description, richText)}
    <span class="fn__space"></span>
    ${switchControlHtml(key, title, checked, disabled)}
</label>`;

export interface RenderedSegmentedOption {
    value: string;
    label: string;
    icon?: string;
    iconSvg?: string;
}

export const segmentedControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    options: readonly RenderedSegmentedOption[],
    current: string,
    disabled = false,
    animated = true,
): string => {
    const hasMatch = options.some((option) => option.value === current);
    const itemsHtml = options.map((option, index) => {
        const active = option.value === current;
        const focusable = !disabled && (active || (!hasMatch && index === 0));
        const iconHtml = option.iconSvg ??
            (option.icon ?
                `<svg class="${c.segmentedIcon}" aria-hidden="true"><use xlink:href="#${
                    escapeHtml(option.icon)
                }"></use></svg>` :
                "");
        return `<button class="${c.segmentedItem}${active ? ` ${c.segmentedItemActive}` : ""}" type="button" role="radio" data-psp-segmented-option="${
            escapeHtml(option.value)
        }" aria-checked="${active ? "true" : "false"}" tabindex="${focusable ? "0" : "-1"}"${
            disabled ? " disabled" : ""
        }>${iconHtml}<span class="${c.segmentedLabel}">${escapeHtml(option.label)}</span></button>`;
    }).join("");
    return `<div class="${c.segmented}" data-psp-segmented="${escapeHtml(key)}"${
        animated === false ? ' data-psp-segmented-animated="0"' : ""
    } role="radiogroup" aria-label="${
        escapeHtml(label)
    }"${disabled ? ' aria-disabled="true"' : ""}><div class="${c.segmentedTrack}"><div class="${c.segmentedThumb}" aria-hidden="true"></div>${itemsHtml}</div></div>`;
};

export const segmentedRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: readonly RenderedSegmentedOption[],
    current: string,
    rowOptions: {
        description?: string;
        disabled?: boolean;
        animated?: boolean;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const control = segmentedControlHtml(
        c,
        key,
        title,
        options,
        current,
        rowOptions.disabled,
        rowOptions.animated !== false,
    );
    const isChild = rowOptions.isChild !== false;
    const richText = rowOptions.richText !== false;
    const extra = extraClass(rowOptions.className);
    if ((rowOptions.layout ?? "block") === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.segmentedRow} ${c.segmentedBlock}${extra}" data-psp-row="${
            escapeHtml(key)
        }">
    ${mainHtml(c, title, rowOptions.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.segmentedRow}${extra}" data-psp-row="${
        escapeHtml(key)
    }">
    ${mainHtml(c, title, rowOptions.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export interface RenderedChipOption {
    value: string;
    label: string;
    icon?: string;
    iconSvg?: string;
}

export const CHECK_ICON_SVG =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.2 8.4L6.5 11.6L12.8 4.8"/></svg>';

export const chipsOptionsHtml = (
    c: PanelClasses,
    options: readonly RenderedChipOption[],
    selected: readonly string[],
    controlOptions: {
        disabled?: boolean;
        showCheckIcon?: boolean;
        min?: number;
        max?: number;
    } = {},
): string => {
    const selectedSet = new Set(selected);
    const groupDisabled = controlOptions.disabled === true;
    const showCheck = controlOptions.showCheckIcon !== false;
    const min = typeof controlOptions.min === "number" && Number.isFinite(controlOptions.min) && controlOptions.min > 0 ?
        Math.floor(controlOptions.min) :
        0;
    const max = typeof controlOptions.max === "number" && Number.isFinite(controlOptions.max) && controlOptions.max >= 0 ?
        Math.floor(controlOptions.max) :
        undefined;
    return options.map((option) => {
        const active = selectedSet.has(option.value);
        const limitLocked = (!active && max !== undefined && selectedSet.size >= max) ||
            (active && min > 0 && selectedSet.size <= min);
        const btnDisabled = groupDisabled || limitLocked;
        const checkHtml = showCheck ?
            `<span class="${c.chipCheck}" aria-hidden="true">${CHECK_ICON_SVG}</span>` :
            "";
        const iconHtml = option.iconSvg ??
            (option.icon ?
                `<svg class="${c.chipIcon}" aria-hidden="true"><use xlink:href="#${
                    escapeHtml(option.icon)
                }"></use></svg>` :
                "");
        return `<button class="b3-chip b3-chip--middle b3-chip--pointer ${c.chip}${
            active ? ` b3-chip--primary ${c.chipActive}` : ""
        }" type="button" role="checkbox" data-psp-chip-option="${escapeHtml(option.value)}" aria-checked="${
            active ? "true" : "false"
        }"${btnDisabled ? ' disabled aria-disabled="true"' : ""}>${checkHtml}${iconHtml}<span class="${c.chipLabel}">${
            escapeHtml(option.label)
        }</span></button>`;
    }).join("");
};

export const asyncOptionsStatusHtml = (
    c: PanelClasses,
    key: string,
    state: AsyncOptionsState,
    statusLabel: string,
    retryLabel?: string,
    disabled = false,
): string => {
    const retryHtml = state === "error" && retryLabel && !disabled ?
        `<button class="b3-button b3-button--outline ${c.optionsRetry}" type="button" data-psp-options-retry="${
            escapeHtml(key)
        }">${escapeHtml(retryLabel)}</button>` :
        "";
    return `<div class="${c.optionsStatus}" data-psp-async-state="${state}"><span>${escapeHtml(statusLabel)}</span>${retryHtml}</div>`;
};

export const chipsControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    options: readonly RenderedChipOption[],
    selected: readonly string[],
    controlOptions: {
        disabled?: boolean;
        showCheckIcon?: boolean;
        min?: number;
        max?: number;
        asyncState?: AsyncOptionsState;
        statusLabel?: string;
        retryLabel?: string;
    } = {},
): string => {
    const disabled = controlOptions.disabled === true;
    const state = controlOptions.asyncState;
    const minAttr = typeof controlOptions.min === "number" && Number.isFinite(controlOptions.min) && controlOptions.min > 0 ?
        ` data-psp-chips-min="${Math.floor(controlOptions.min)}"` :
        "";
    const maxAttr = typeof controlOptions.max === "number" && Number.isFinite(controlOptions.max) && controlOptions.max >= 0 ?
        ` data-psp-chips-max="${Math.floor(controlOptions.max)}"` :
        "";
    const itemsHtml = state === "loading" || (state === "error" && options.length === 0) ?
        asyncOptionsStatusHtml(c, key, state, controlOptions.statusLabel ?? "", controlOptions.retryLabel, disabled) :
        chipsOptionsHtml(c, options, selected, controlOptions);
    return `<div class="b3-chips ${c.chips}" data-psp-chips="${escapeHtml(key)}"${minAttr}${maxAttr}${
        state ? ` data-psp-async-state="${state}"` : ""
    } role="group" aria-label="${
        escapeHtml(label)
    }"${disabled ? ' aria-disabled="true"' : ""}>${itemsHtml}</div>`;
};

export const chipsRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: readonly RenderedChipOption[],
    selected: readonly string[],
    rowOptions: {
        description?: string;
        disabled?: boolean;
        layout?: "row" | "block";
        showCheckIcon?: boolean;
        min?: number;
        max?: number;
        asyncState?: AsyncOptionsState;
        statusLabel?: string;
        retryLabel?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const control = chipsControlHtml(c, key, title, options, selected, {
        disabled: rowOptions.disabled,
        showCheckIcon: rowOptions.showCheckIcon,
        min: rowOptions.min,
        max: rowOptions.max,
        asyncState: rowOptions.asyncState,
        statusLabel: rowOptions.statusLabel,
        retryLabel: rowOptions.retryLabel,
    });
    const isChild = rowOptions.isChild !== false;
    const richText = rowOptions.richText !== false;
    const extra = extraClass(rowOptions.className);
    if ((rowOptions.layout ?? "block") === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.chipsRow} ${c.chipsBlock}${extra}" data-psp-row="${
            escapeHtml(key)
        }">
    ${mainHtml(c, title, rowOptions.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.chipsRow}${extra}" data-psp-row="${
        escapeHtml(key)
    }">
    ${mainHtml(c, title, rowOptions.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export const wheelOptionsHtml = (
    c: PanelClasses,
    options: readonly {value: string; label: string;}[],
    current: string,
    disabled = false,
): string => {
    const hasMatch = options.some((option) => option.value === current);
    return options.map((option, index) => {
        const active = option.value === current || (!hasMatch && index === 0);
        return `<button class="${c.wheelOption}${active ? ` ${c.wheelOptionActive}` : ""}" type="button" role="option" data-psp-wheel-option="${
            escapeHtml(option.value)
        }" aria-selected="${active ? "true" : "false"}" tabindex="-1"${disabled ? " disabled" : ""}><span class="${c.wheelLabel}">${
            escapeHtml(option.label)
        }</span></button>`;
    }).join("");
};

export const wheelControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    options: readonly {value: string; label: string;}[],
    current: string,
    controlOptions: {
        visibleItems?: number;
        itemHeight?: number;
        disabled?: boolean;
        asyncState?: AsyncOptionsState;
        statusLabel?: string;
        retryLabel?: string;
    } = {},
): string => {
    const rawVisible = typeof controlOptions.visibleItems === "number" && Number.isFinite(controlOptions.visibleItems) ?
        Math.round(controlOptions.visibleItems) :
        5;
    const clampedVisible = Math.min(7, Math.max(3, rawVisible));
    const visibleItems = clampedVisible % 2 === 0 ? Math.min(7, clampedVisible + 1) : clampedVisible;
    const itemHeight = typeof controlOptions.itemHeight === "number" &&
        Number.isFinite(controlOptions.itemHeight) && controlOptions.itemHeight >= 24 ?
        Math.round(controlOptions.itemHeight) :
        28;
    const disabled = controlOptions.disabled === true;
    const state = controlOptions.asyncState;
    const showStatus = state === "loading" || (state === "error" && options.length === 0);
    const itemsHtml = showStatus ?
        asyncOptionsStatusHtml(c, key, state, controlOptions.statusLabel ?? "", controlOptions.retryLabel, disabled) :
        wheelOptionsHtml(c, options, current, disabled);

    return `<div class="${c.wheel}" data-psp-wheel="${escapeHtml(key)}"${
        state ? ` data-psp-async-state="${state}"` : ""
    } data-psp-wheel-item-height="${itemHeight}" data-psp-wheel-visible="${visibleItems}" style="--psp-wheel-item-height:${itemHeight}px;--psp-wheel-visible:${visibleItems};" role="listbox" tabindex="${
        disabled ? "-1" : "0"
    }" aria-label="${escapeHtml(label)}"${disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.wheelHighlight}" aria-hidden="true"></div>
    <div class="${c.wheelViewport}" data-psp-wheel-viewport="1">
        <div class="${c.wheelList}" data-psp-wheel-list="1">${itemsHtml}</div>
    </div>
</div>`;
};

export const wheelRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: readonly {value: string; label: string;}[],
    current: string,
    rowOptions: {
        description?: string;
        disabled?: boolean;
        visibleItems?: number;
        itemHeight?: number;
        layout?: "row" | "block";
        asyncState?: AsyncOptionsState;
        statusLabel?: string;
        retryLabel?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const control = wheelControlHtml(c, key, title, options, current, {
        visibleItems: rowOptions.visibleItems,
        itemHeight: rowOptions.itemHeight,
        disabled: rowOptions.disabled,
        asyncState: rowOptions.asyncState,
        statusLabel: rowOptions.statusLabel,
        retryLabel: rowOptions.retryLabel,
    });
    const isChild = rowOptions.isChild !== false;
    const richText = rowOptions.richText !== false;
    const extra = extraClass(rowOptions.className);
    if (rowOptions.layout === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.wheelRow} ${c.wheelBlock}${extra}" data-psp-row="${
            escapeHtml(key)
        }">
    ${mainHtml(c, title, rowOptions.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.wheelRow}${extra}" data-psp-row="${
        escapeHtml(key)
    }">
    ${mainHtml(c, title, rowOptions.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export interface DateControlOptions {
    mode: "date" | "datetime-local" | "time";
    displayText: string;
    placeholder: string;
    clearLabel: string;
    required?: boolean;
    clearable?: boolean;
    showIcon?: boolean;
    disabled?: boolean;
}

export const dateControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    value: string,
    options: DateControlOptions,
): string => {
    const escapedKey = escapeHtml(key);
    const escapedLabel = escapeHtml(label);
    const isEmpty = value === "";
    const text = isEmpty ? options.placeholder : options.displayText;
    const icon = options.mode === "time" ? "iconClock" : "iconCalendar";
    const showClear = options.clearable === true && !options.required;
    const showIcon = options.showIcon !== false;
    const iconHtml = showIcon ?
        `<svg class="${c.dateIcon}" aria-hidden="true"><use xlink:href="#${icon}"></use></svg>` :
        "";
    const clearBtn = showClear ?
        `<button class="${c.dateClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-date-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel)
        }" title="${escapeHtml(options.clearLabel)}"${options.disabled ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    return `<div class="${c.date} fn__flex-center fn__size200" data-psp-date-wrap="${escapedKey}" data-psp-date-mode="${
        escapeHtml(options.mode)
    }" data-psp-date-value="${escapeHtml(value)}"${options.disabled ? ' aria-disabled="true"' : ""}>
    <button class="b3-text-field ${c.dateTrigger}${showClear ? ` ${c.inputHasClear}` : ""}" type="button" data-psp-date-trigger="${escapedKey}" aria-label="${escapedLabel}"${
        options.disabled ? " disabled" : ""
    }>
        ${iconHtml}
        <span class="${c.dateValue}${isEmpty ? ` ${c.datePlaceholder}` : ""}" data-psp-date-text="${escapedKey}">${
        escapeHtml(text)
    }</span>
    </button>
    ${clearBtn}
</div>`;
};

export const dateRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string,
    options: DateControlOptions & {
        description?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string =>
    `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.dateRow}${
        extraClass(options.className)
    }" data-psp-row="${escapeHtml(key)}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${dateControlHtml(c, key, title, value, options)}
</div>`;

export interface ColorControlOptions {
    placeholder: string;
    clearLabel: string;
    clearable?: boolean;
    copyable?: boolean;
    copyLabel?: string;
    showCode?: boolean;
    alpha?: boolean;
    alphaStep?: number;
    showAlphaSlider?: boolean;
    showAlphaPercent?: boolean;
    alphaLabel?: string;
    fallbackColor?: string;
    presets?: readonly string[];
    disabled?: boolean;
}

export const colorControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    value: string,
    options: ColorControlOptions,
): string => {
    const escapedKey = escapeHtml(key);
    const escapedLabel = escapeHtml(label);
    const isEmpty = value === "";
    const alphaEnabled = options.alpha === true;
    const cssColor = isEmpty ? "" : (colorToCss(value) || value);
    const swatchInner = alphaEnabled ?
        `<span data-psp-color-swatch-fill="1"${isEmpty ? "" : ` style="background-color:${escapeHtml(cssColor)}"`}></span>` :
        "";
    const swatchStyle = !alphaEnabled && !isEmpty ? ` style="background-color:${escapeHtml(value)}"` : "";
    const showClear = options.clearable === true;
    const showCopy = options.copyable === true;
    const showCode = options.showCode !== false;
    const clearBtn = showClear ?
        `<button class="${c.colorClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-color-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel)
        }" title="${escapeHtml(options.clearLabel)}"${options.disabled ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    const copyBtn = showCopy ?
        `<button class="${c.inputActionBtn} ${c.colorCopy}${isEmpty ? " fn__none" : ""}" type="button" data-psp-color-copy="${escapedKey}" aria-label="${
            escapeHtml(options.copyLabel ?? "")
        }" title="${escapeHtml(options.copyLabel ?? "")}"${options.disabled ? " disabled" : ""}>${COPY_SVG}</button>` :
        "";
    const presetsHtml = options.presets && options.presets.length > 0 ?
        `<div class="${c.colorPresets}" role="group" aria-label="${escapedLabel}">${
            options.presets.map((preset) => {
                const active = !isEmpty && sameColorValue(preset, value);
                const presetCss = colorToCss(preset) || preset;
                if (alphaEnabled) {
                    return `<button class="${c.colorPreset}${active ? ` ${c.colorPresetActive}` : ""}" type="button" data-psp-color-preset="${
                        escapeHtml(preset)
                    }" title="${escapeHtml(preset)}" aria-label="${
                        escapeHtml(preset)
                    }" aria-pressed="${active ? "true" : "false"}"${options.disabled ? " disabled" : ""}><span style="background-color:${escapeHtml(presetCss)}"></span></button>`;
                }
                return `<button class="${c.colorPreset}${active ? ` ${c.colorPresetActive}` : ""}" type="button" data-psp-color-preset="${
                    escapeHtml(preset)
                }" style="background-color:${escapeHtml(preset)}" title="${escapeHtml(preset)}" aria-label="${
                    escapeHtml(preset)
                }" aria-pressed="${active ? "true" : "false"}"${options.disabled ? " disabled" : ""}></button>`;
            }).join("")
        }</div>` :
        "";
    const codeHtml = showCode ?
        `<span class="${c.colorCode}${isEmpty ? ` ${c.datePlaceholder}` : ""}" data-psp-color-code="${escapedKey}">${
            escapeHtml(isEmpty ? options.placeholder : value)
        }</span>` :
        "";
    const showAlphaBar = alphaEnabled && options.showAlphaSlider !== false;
    const alphaVal = isEmpty ? 1 : colorToAlpha(value, 1);
    const rgbHex = colorToHexRgb(isEmpty ? (options.fallbackColor ?? "#3575f0") : value, options.fallbackColor ?? "#3575f0");
    const alphaStep = options.alphaStep ?? 0.01;
    const alphaPct = Math.round(alphaVal * 100);
    const alphaBarHtml = showAlphaBar ?
        `<div class="${c.colorAlpha}" data-psp-color-alpha-wrap="${escapedKey}" style="--psp-color-rgb:${escapeHtml(rgbHex)};--psp-color-alpha:${alphaVal};"${
            options.disabled ? ' aria-disabled="true"' : ""
        }>
        <div class="${c.colorAlphaControl} b3-tooltips b3-tooltips__n" data-psp-color-alpha-control="1" aria-label="${alphaPct}%">
            <div class="${c.colorAlphaTrack}" aria-hidden="true"></div>
            <div class="${c.colorAlphaThumbRail}" aria-hidden="true">
                <div class="${c.colorAlphaThumbPos}">
                    <div class="${c.colorAlphaThumb}"></div>
                </div>
            </div>
            <input class="${c.colorAlphaInput}" type="range" min="0" max="1" step="${alphaStep}" value="${alphaVal}" data-psp-color-alpha="${escapedKey}" aria-label="${
            escapeHtml(options.alphaLabel ?? "Opacity")
        }" aria-valuetext="${alphaPct}%"${options.disabled ? " disabled" : ""}/>
        </div>
        ${
            options.showAlphaPercent !== false ?
                `<output class="${c.colorAlphaValue} ft__on-surface" data-psp-color-alpha-value="${escapedKey}">${alphaPct}%</output>` :
                ""
        }
    </div>` :
        "";
    return `<div class="${c.color} fn__flex-center" data-psp-color-wrap="${escapedKey}" data-psp-color-value="${
        escapeHtml(value)
    }"${alphaEnabled ? ' data-psp-color-alpha-enabled="1"' : ""}${options.disabled ? ' aria-disabled="true"' : ""}>
    ${presetsHtml}
    <div class="fn__size200" data-psp-color-field="1">
        <button class="b3-text-field ${c.colorTrigger}${showClear ? ` ${c.inputHasClear}` : ""}" type="button" data-psp-color-trigger="${escapedKey}" aria-label="${escapedLabel}"${
        options.disabled ? " disabled" : ""
    }>
            <span class="${c.colorSwatch}${isEmpty ? ` ${c.colorSwatchEmpty}` : ""}" data-psp-color-swatch="${escapedKey}"${swatchStyle}>${swatchInner}</span>
            ${codeHtml}
        </button>
        ${clearBtn}
    </div>
    ${copyBtn}
    ${alphaBarHtml}
</div>`;
};

export const colorRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string,
    options: ColorControlOptions & {
        description?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string =>
    `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.colorRow}${
        extraClass(options.className)
    }" data-psp-row="${escapeHtml(key)}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${colorControlHtml(c, key, title, value, options)}
</div>`;

export interface RenderedCarouselSlide {
    value: string;
    title?: string;
    description?: string;
    badge?: string;
    icon?: string;
    iconSvg?: string;
    image?: string;
    imageAlt?: string;
    actionHtml?: string;
}

export interface CarouselControlOptions {
    selectable: boolean;
    activeValue: string;
    loop: boolean;
    showArrows: boolean;
    showIndicators: boolean;
    swipeable?: boolean;
    autoplay?: boolean;
    autoplayMs?: number;
    prevLabel: string;
    nextLabel: string;
    disabled?: boolean;
    richText?: boolean;
    ownerDocument?: Document;
}

const DEFAULT_CAROUSEL_AUTOPLAY_MS = 5000;

const resolveCarouselAutoplayMs = (
    selectable: boolean,
    autoplay?: boolean,
    autoplayMs?: number,
): number | undefined => {
    if (selectable || autoplay === false) {
        return undefined;
    }
    const validMs = typeof autoplayMs === "number" && Number.isFinite(autoplayMs) && autoplayMs >= 1000 ?
        Math.round(autoplayMs) :
        undefined;
    if (autoplay === true) {
        return validMs ?? DEFAULT_CAROUSEL_AUTOPLAY_MS;
    }
    return validMs;
};

export const carouselControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    slides: readonly RenderedCarouselSlide[],
    options: CarouselControlOptions,
): string => {
    const escapedKey = escapeHtml(key);
    const escapedLabel = escapeHtml(label);
    const disabled = options.disabled === true;
    const richText = options.richText !== false;
    const matchedIndex = slides.findIndex((slide) => slide.value === options.activeValue);
    const activeIndex = matchedIndex >= 0 ? matchedIndex : 0;
    const slidesHtml = slides.map((slide, index) => {
        const active = index === activeIndex;
        const mediaHtml = slide.image && isSafeImageSrc(slide.image) ?
            `<div class="${c.carouselMedia}"><img src="${escapeHtml(slide.image.trim())}" alt="${
                escapeHtml(slide.imageAlt ?? slide.title ?? "")
            }" loading="lazy"/></div>` :
            "";
        const iconHtml = slide.iconSvg ??
            (slide.icon ?
                `<svg class="${c.carouselIcon}" aria-hidden="true"><use xlink:href="#${
                    escapeHtml(slide.icon)
                }"></use></svg>` :
                "");
        const titleHtml = slide.title ? `<span class="${c.carouselTitle}">${escapeHtml(slide.title)}</span>` : "";
        const badgeHtml = slide.badge ?
            `<span class="b3-chip b3-chip--small ${active && options.selectable ? "b3-chip--primary " : ""}${c.carouselBadge}">${
                escapeHtml(slide.badge)
            }</span>` :
            "";
        const headerHtml = iconHtml || titleHtml || badgeHtml ?
            `<div class="${c.carouselHeader}">${iconHtml}${titleHtml}${badgeHtml}</div>` :
            "";
        const bodyHtml = slide.description ?
            `<div class="${c.carouselBody}${richText ? ` ${c.richText}` : ""}">${
                renderRichBlock(slide.description, {
                    format: richText ? "rich" : "plain",
                    tableWrapperClass: c.richTable,
                    ownerDocument: options.ownerDocument,
                })
            }</div>` :
            "";
        const actionHtml = slide.actionHtml ? `<div class="${c.carouselAction}">${slide.actionHtml}</div>` : "";
        return `<div class="${c.carouselSlide}${active ? ` ${c.carouselSlideActive}` : ""}" data-psp-carousel-slide="${
            escapeHtml(slide.value)
        }" role="group" aria-roledescription="slide" aria-hidden="${active ? "false" : "true"}">${mediaHtml}<div class="${c.carouselContent}">${headerHtml}${bodyHtml}${actionHtml}</div></div>`;
    }).join("");

    const prevDisabled = disabled || slides.length <= 1 || (!options.loop && activeIndex <= 0);
    const nextDisabled = disabled || slides.length <= 1 || (!options.loop && activeIndex >= slides.length - 1);
    const arrowsHtml = options.showArrows && slides.length > 1 ?
        `<button class="${c.carouselNav}" type="button" data-psp-carousel-nav="-1" aria-label="${
            escapeHtml(options.prevLabel)
        }" title="${escapeHtml(options.prevLabel)}"${prevDisabled ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconLeft"></use></svg></button><button class="${c.carouselNav}" type="button" data-psp-carousel-nav="1" aria-label="${
            escapeHtml(options.nextLabel)
        }" title="${escapeHtml(options.nextLabel)}"${nextDisabled ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconRight"></use></svg></button>` :
        "";
    const dotsHtml = options.showIndicators && slides.length > 1 ?
        `<div class="${c.carouselDots}" role="tablist" aria-label="${escapedLabel}">${
            slides.map((slide, index) => {
                const active = index === activeIndex;
                const dotLabel = slide.title || `${index + 1}`;
                return `<button class="${c.carouselDot}${active ? ` ${c.carouselDotActive}` : ""}" type="button" role="tab" data-psp-carousel-dot="${index}" aria-selected="${
                    active ? "true" : "false"
                }" aria-label="${escapeHtml(dotLabel)}" title="${escapeHtml(dotLabel)}"${
                    disabled ? " disabled" : ""
                }></button>`;
            }).join("")
        }</div>` :
        "";
    const controlsHtml = arrowsHtml || dotsHtml ?
        `<div class="${c.carouselControls}">${dotsHtml}${
            arrowsHtml ? `<div data-psp-carousel-nav-group="1">${arrowsHtml}</div>` : ""
        }</div>` :
        "";
    const resolvedAutoplayMs = resolveCarouselAutoplayMs(
        options.selectable,
        options.autoplay,
        options.autoplayMs,
    );
    const autoplayAttr = resolvedAutoplayMs !== undefined ?
        ` data-psp-carousel-autoplay="${resolvedAutoplayMs}"` :
        "";

    return `<div class="${c.carousel}${options.selectable ? ` ${c.carouselSelectable}` : ""}" data-psp-carousel="${escapedKey}" data-psp-carousel-index="${activeIndex}" data-psp-carousel-loop="${
        options.loop ? "1" : "0"
    }" data-psp-carousel-selectable="${options.selectable ? "1" : "0"}"${
        options.swipeable === false ? ' data-psp-carousel-swipeable="0"' : ""
    }${autoplayAttr} role="region" aria-roledescription="carousel" aria-label="${escapedLabel}" tabindex="${
        disabled ? "-1" : "0"
    }"${disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.carouselViewport}" data-psp-carousel-viewport="1">
        <div class="${c.carouselTrack}" data-psp-carousel-track="1" style="transform:translateX(-${
        activeIndex * 100
    }%);">${slidesHtml}</div>
    </div>
    ${controlsHtml}
</div>`;
};

export const carouselRowHtml = (
    c: PanelClasses,
    key: string,
    slides: readonly RenderedCarouselSlide[],
    options: CarouselControlOptions & {
        title?: string;
        description?: string;
        isChild?: boolean;
        className?: string;
    },
): string => {
    const header = options.title || options.description ?
        mainHtml(c, options.title ?? "", options.description, options.richText !== false) :
        "";
    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.carouselRow}${
        extraClass(options.className)
    }" data-psp-row="${escapeHtml(key)}">
    ${header}
    ${carouselControlHtml(c, key, options.title || key, slides, options)}
</div>`;
};

export const selectRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: readonly RenderedSelectOption[],
    current: string,
    description?: string,
    disabled = false,
    isChild = true,
    className?: string,
    richText = true,
    asyncOptions?: {state?: AsyncOptionsState; statusLabel?: string;},
): string =>
    `<div class="fn__flex b3-label config-item${childCls(c, isChild)}${extraClass(className)}" data-psp-row="${escapeHtml(key)}">
    ${mainHtml(c, title, description, richText)}
    <span class="fn__space"></span>
    ${selectControlHtml(key, options, current, disabled, asyncOptions)}
</div>`;

export interface SliderControlOptions {
    min: number;
    max: number;
    step: number;
    valueText: string;
    disabled?: boolean;
    showValue?: boolean;
    showTooltip?: boolean;
    appearance?: SliderAppearance;
}

export const sliderControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    value: number,
    options: SliderControlOptions,
): string => {
    const appearance: SliderAppearance = options.appearance === "native" ? "native" : "smooth";
    const isNative = appearance === "native";
    const valueMod = options.showValue === true ?
        ` ${c.sliderShowValue}` :
        (options.showValue === false ? ` ${c.sliderHideValue}` : "");
    const nativeMod = isNative ? ` ${c.sliderNative}` : "";
    const span = options.max - options.min;
    const progress = span > 0 ? Math.max(0, Math.min(1, (value - options.min) / span)) : 0;
    const progressStyle = isNative ? "" : ` style="--psp-slider-progress:${progress};"`;
    const smoothVisual = isNative ?
        "" :
        `
        <div class="${c.sliderTrack}" aria-hidden="true">
            <div class="${c.sliderFill}"></div>
        </div>
        <div class="${c.sliderThumbRail}" aria-hidden="true">
            <div class="${c.sliderThumbPos}">
                <div class="${c.sliderThumb}"></div>
            </div>
        </div>`;
    const escapedKey = escapeHtml(key);
    const escapedValueText = escapeHtml(options.valueText);
    const tooltipClasses = options.showTooltip === false ?
        c.sliderControl :
        `${c.sliderControl} b3-tooltips b3-tooltips__n`;
    const tooltipAttr = options.showTooltip === false ? "" : ` aria-label="${escapedValueText}"`;
    return `<div class="${c.slider}${valueMod}${nativeMod} fn__size200 fn__flex-center" data-psp-slider-wrap="${escapedKey}" data-psp-slider-appearance="${appearance}"${progressStyle}${
        options.disabled ? ' aria-disabled="true"' : ""
    }>
    <div class="${tooltipClasses}"${tooltipAttr}>${smoothVisual}
        <input class="b3-slider" type="range" data-psp-slider="${escapedKey}" value="${value}" min="${options.min}" max="${options.max}" step="${options.step}" aria-label="${
        escapeHtml(label)
    }" aria-valuetext="${escapedValueText}"${options.disabled ? " disabled" : ""}/>
    </div>
    <output class="${c.sliderValue} ft__on-surface" data-psp-slider-value="${escapedKey}">${escapedValueText}</output>
</div>`;
};

export const sliderRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: number,
    options: SliderControlOptions & {
        description?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string =>
    `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.sliderRow}${
        extraClass(options.className)
    }" data-psp-row="${escapeHtml(key)}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${sliderControlHtml(c, key, title, value, options)}
</div>`;

export interface StepperControlOptions {
    min?: number;
    max?: number;
    step: number;
    unit?: string;
    editable?: boolean;
    valueText: string;
    decreaseLabel: string;
    increaseLabel: string;
    disabled?: boolean;
}

export const stepperControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    value: number,
    options: StepperControlOptions,
): string => {
    const escapedKey = escapeHtml(key);
    const escapedLabel = escapeHtml(label);
    const escapedValueText = escapeHtml(options.valueText);
    const atMin = options.min !== undefined && value <= options.min;
    const atMax = options.max !== undefined && value >= options.max;
    const decDisabled = options.disabled || atMin;
    const incDisabled = options.disabled || atMax;
    const editable = options.editable !== false;
    const center = editable ?
        `<input class="${c.stepperInput}" type="number" inputmode="decimal" data-psp-stepper="${escapedKey}" value="${value}"${
            options.min !== undefined ? ` min="${options.min}"` : ""
        }${options.max !== undefined ? ` max="${options.max}"` : ""} step="${options.step}" aria-label="${escapedLabel}" aria-valuetext="${escapedValueText}"${
            options.disabled ? " disabled" : ""
        }/>${options.unit ? `<span class="${c.stepperUnit} ft__on-surface">${escapeHtml(options.unit)}</span>` : ""}` :
        `<span class="${c.stepperValue}" data-psp-stepper-display="${escapedKey}" role="spinbutton" tabindex="${
            options.disabled ? "-1" : "0"
        }" aria-label="${escapedLabel}" aria-valuenow="${value}"${
            options.min !== undefined ? ` aria-valuemin="${options.min}"` : ""
        }${options.max !== undefined ? ` aria-valuemax="${options.max}"` : ""} aria-valuetext="${escapedValueText}"${
            options.disabled ? ' aria-disabled="true"' : ""
        }>${escapedValueText}</span>`;

    return `<div class="b3-text-field ${c.stepper} fn__flex-center fn__size200" data-psp-stepper-wrap="${escapedKey}" role="group" aria-label="${escapedLabel}"${
        options.disabled ? ' aria-disabled="true"' : ""
    }>
    <button class="${c.stepperBtn}" type="button" data-psp-stepper-step="-1" aria-label="${
        escapeHtml(options.decreaseLabel)
    }" title="${escapeHtml(options.decreaseLabel)}"${decDisabled ? " disabled" : ""}>
        <svg aria-hidden="true"><use xlink:href="#iconMin"></use></svg>
    </button>
    ${center}
    <button class="${c.stepperBtn}" type="button" data-psp-stepper-step="1" aria-label="${
        escapeHtml(options.increaseLabel)
    }" title="${escapeHtml(options.increaseLabel)}"${incDisabled ? " disabled" : ""}>
        <svg aria-hidden="true"><use xlink:href="#iconAdd"></use></svg>
    </button>
</div>`;
};

export const stepperRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: number,
    options: StepperControlOptions & {
        description?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string =>
    `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.stepperRow}${
        extraClass(options.className)
    }" data-psp-row="${escapeHtml(key)}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${stepperControlHtml(c, key, title, value, options)}
</div>`;

export const numberRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: number,
    options: {
        min?: number;
        max?: number;
        step?: number;
        unit?: string;
        placeholder?: string;
        clearable?: boolean;
        clearLabel?: string;
        monospace?: boolean;
        error?: string;
        hasValidate?: boolean;
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const escapedKey = escapeHtml(key);
    const clearable = options.clearable === true && !options.disabled;
    const monospace = options.monospace === true;
    const error = options.error?.trim() || "";
    const hasMeta = Boolean(error) || options.hasValidate === true;
    const placeholderAttr = options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : "";
    const valueText = Number.isFinite(value) ? String(value) : "";
    const extraInputCls = `${monospace ? ` ${c.inputMonospace}` : ""}${clearable ? ` ${c.inputHasClear}` : ""}`;
    const rawInput = `<input class="b3-text-field ${
        options.unit || clearable || hasMeta ? "fn__flex-1" : "fn__flex-center fn__size200"
    }${extraInputCls}"
    type="number" data-psp-number="${escapedKey}" value="${escapeHtml(valueText)}"
    min="${typeof options.min === "number" ? options.min : ""}"
    max="${typeof options.max === "number" ? options.max : ""}"
    step="${typeof options.step === "number" ? options.step : ""}"${placeholderAttr}${
        error ? ' aria-invalid="true"' : ""
    }${options.disabled ? " disabled" : ""}/>`;
    const inputField = clearable ?
        `<div class="${c.inputInner} fn__flex-1">${rawInput}<button class="${c.inputClear}${
            valueText === "" ? " fn__none" : ""
        }" type="button" data-psp-input-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel ?? "")
        }" title="${escapeHtml(options.clearLabel ?? "")}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button></div>` :
        rawInput;
    let control: string;
    if (options.unit) {
        control = `<div class="fn__size200 fn__flex-center fn__flex config-item__number">${inputField}<span class="fn__space"></span><span class="config-item__unit ft__on-surface">${
            escapeHtml(options.unit)
        }</span></div>`;
    } else if (clearable) {
        control = `<div class="${c.inputControl} fn__flex-center fn__size200">${inputField}</div>`;
    } else {
        control = inputField;
    }
    if (hasMeta) {
        const inner = options.unit ?
            `<div class="${c.inputControl} config-item__number">${inputField}<span class="fn__space"></span><span class="config-item__unit ft__on-surface">${
                escapeHtml(options.unit)
            }</span></div>` :
            `<div class="${c.inputControl}">${inputField}</div>`;
        control = `<div class="${c.inputGroup} fn__flex-center fn__size200${
            error ? ` ${c.inputGroupInvalid}` : ""
        }" data-psp-input-group="${escapedKey}">${inner}<div class="${c.fieldError}${
            error ? "" : " fn__none"
        }" data-psp-field-error="${escapedKey}" role="alert">${escapeHtml(error)}</div></div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

const EYE_SVG = '<svg aria-hidden="true"><use xlink:href="#iconEye"></use></svg>';
const EYE_OFF_SVG = '<svg aria-hidden="true"><use xlink:href="#iconEyeoff"></use></svg>';
const COPY_SVG = '<svg aria-hidden="true"><use xlink:href="#iconCopy"></use></svg>';

export interface TextRowOptions {
    placeholder?: string;
    description?: string;
    disabled?: boolean;
    inputType?: "text" | "url" | "email" | "tel" | "search";
    secret?: boolean;
    revealable?: boolean;
    copyable?: boolean;
    clearable?: boolean;
    monospace?: boolean;
    maxLength?: number;
    autocomplete?: string;
    spellcheck?: boolean;
    error?: string;
    hasValidate?: boolean;
    showLabel?: string;
    hideLabel?: string;
    copyLabel?: string;
    clearLabel?: string;
    variablesBarHtml?: string;
    variablesPosition?: "below" | "above";
    isChild?: boolean;
    className?: string;
    richText?: boolean;
}

export const textRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string,
    options: TextRowOptions = {},
): string => {
    const escapedKey = escapeHtml(key);
    const secret = options.secret === true;
    const revealable = secret && options.revealable !== false;
    const copyable = options.copyable === true;
    const clearable = options.clearable === true && !options.disabled;
    const monospace = options.monospace === true;
    const error = options.error?.trim() || "";
    const inputType = secret ? "password" : (options.inputType ?? "text");
    const maxLenAttr = typeof options.maxLength === "number" && Number.isFinite(options.maxLength) && options.maxLength > 0 ?
        ` maxlength="${Math.floor(options.maxLength)}"` :
        "";
    const autocompleteVal = options.autocomplete ?? (secret ? "off" : undefined);
    const autocompleteAttr = autocompleteVal ? ` autocomplete="${escapeHtml(autocompleteVal)}"` : "";
    const spellcheckVal = options.spellcheck === true ? "true" : "false";
    const varsBarHtml = options.variablesBarHtml ?? "";
    const varsAbove = Boolean(varsBarHtml) && options.variablesPosition === "above";
    const varsBelow = Boolean(varsBarHtml) && options.variablesPosition !== "above";
    const hasEnhanced = secret || copyable || clearable || monospace || Boolean(error) ||
        options.hasValidate === true || Boolean(varsBarHtml);

    if (!hasEnhanced) {
        return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    <input class="b3-text-field fn__flex-center fn__size200" type="${escapeHtml(inputType)}" data-psp-text="${escapedKey}"
    spellcheck="${spellcheckVal}"${autocompleteAttr}${maxLenAttr} value="${escapeHtml(value)}"${
        options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : ""
    }${options.disabled ? " disabled" : ""}/>
</div>`;
    }

    const isEmpty = value === "";
    const actions: string[] = [];
    if (revealable) {
        const showLabel = options.showLabel ?? "";
        const hideLabel = options.hideLabel ?? showLabel;
        actions.push(
            `<button class="${c.inputActionBtn}" type="button" data-psp-secret-toggle="${escapedKey}" data-psp-show-label="${
                escapeHtml(showLabel)
            }" data-psp-hide-label="${escapeHtml(hideLabel)}" aria-pressed="false" aria-label="${
                escapeHtml(showLabel)
            }" title="${escapeHtml(showLabel)}"${options.disabled ? " disabled" : ""}>${EYE_SVG}</button>`,
        );
    }
    if (copyable) {
        const copyLabel = options.copyLabel ?? "";
        actions.push(
            `<button class="${c.inputActionBtn}" type="button" data-psp-input-copy="${escapedKey}" aria-label="${
                escapeHtml(copyLabel)
            }" title="${escapeHtml(copyLabel)}"${isEmpty ? " disabled" : ""}>${COPY_SVG}</button>`,
        );
    }
    const actionsHtml = actions.length > 0 ? `<div class="${c.inputActions}">${actions.join("")}</div>` : "";
    const clearBtnHtml = clearable ?
        `<button class="${c.inputClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-input-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel ?? "")
        }" title="${escapeHtml(options.clearLabel ?? "")}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    const inputElHtml = `<input class="b3-text-field fn__flex-1${monospace ? ` ${c.inputMonospace}` : ""}${
        clearable ? ` ${c.inputHasClear}` : ""
    }" type="${escapeHtml(inputType)}" data-psp-text="${escapedKey}"
            ${autocompleteAttr || 'autocomplete="off"'} spellcheck="${spellcheckVal}"${maxLenAttr} autocapitalize="off" autocorrect="off" value="${escapeHtml(value)}"${
                options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : ""
            }${error ? ' aria-invalid="true"' : ""}${options.disabled ? " disabled" : ""}/>`;
    const innerHtml = clearable ?
        `<div class="${c.inputInner} fn__flex-1">${inputElHtml}${clearBtnHtml}</div>` :
        inputElHtml;
    const groupClasses = `${c.inputGroup} fn__flex-center fn__size200${error ? ` ${c.inputGroupInvalid}` : ""}`;
    if (varsBarHtml) {
        return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.textareaRow}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <div class="${c.textareaWrap}${error ? ` ${c.inputGroupInvalid}` : ""}" data-psp-input-group="${escapedKey}">
        ${varsAbove ? varsBarHtml : ""}
        <div class="${c.inputControl}">
            ${innerHtml}
            ${actionsHtml}
        </div>
        ${varsBelow ? varsBarHtml : ""}
        <div class="${c.fieldError}${error ? "" : " fn__none"}" data-psp-field-error="${escapedKey}" role="alert">${
            escapeHtml(error)
        }</div>
    </div>
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    <div class="${groupClasses}" data-psp-input-group="${escapedKey}">
        <div class="${c.inputControl}">
            ${innerHtml}
            ${actionsHtml}
        </div>
        <div class="${c.fieldError}${error ? "" : " fn__none"}" data-psp-field-error="${escapedKey}" role="alert">${
            escapeHtml(error)
        }</div>
    </div>
</div>`;
};

const ALLOWED_TEXTAREA_RESIZE_VALUES = new Set(["none", "vertical", "horizontal", "both"]);

export const textareaRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string,
    options: {
        placeholder?: string;
        description?: string;
        disabled?: boolean;
        rows?: number;
        resize?: "none" | "vertical" | "horizontal" | "both";
        maxLength?: number;
        spellcheck?: boolean;
        copyable?: boolean;
        clearable?: boolean;
        monospace?: boolean;
        error?: string;
        hasValidate?: boolean;
        copyLabel?: string;
        clearLabel?: string;
        variablesBarHtml?: string;
        variablesPosition?: "below" | "above";
        highlight?: NormalizedTextareaHighlight;
        ownerDocument?: Document;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const escapedKey = escapeHtml(key);
    const rows = options.rows ?? 6;
    const placeholderAttr = options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : "";
    const disabledAttr = options.disabled ? " disabled" : "";
    const maxLenAttr = typeof options.maxLength === "number" && Number.isFinite(options.maxLength) && options.maxLength > 0 ?
        ` maxlength="${Math.floor(options.maxLength)}"` :
        "";
    const spellcheckVal = options.spellcheck === true ? "true" : "false";
    const resizeStyle = options.resize && ALLOWED_TEXTAREA_RESIZE_VALUES.has(options.resize) && options.resize !== "vertical" ?
        ` style="resize:${options.resize};"` :
        "";
    const hl = options.highlight;
    const copyable = options.copyable === true;
    const clearable = options.clearable === true && !options.disabled;
    const monospace = options.monospace === true;
    const error = options.error?.trim() || "";
    const isEmpty = value === "";

    const copyBtnHtml = copyable ?
        `<button class="${c.inputActionBtn}" type="button" data-psp-input-copy="${escapedKey}" aria-label="${
            escapeHtml(options.copyLabel ?? "")
        }" title="${escapeHtml(options.copyLabel ?? "")}"${isEmpty ? " disabled" : ""}>${COPY_SVG}</button>` :
        "";
    const clearBtnHtml = clearable ?
        `<button class="${c.textareaClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-input-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel ?? "")
        }" title="${escapeHtml(options.clearLabel ?? "")}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    const hasOverlayActions = copyable || clearable;
    const overlayToolbarHtml = hasOverlayActions ?
        `<div class="${c.textareaToolbar}" data-psp-textarea-actions="${escapedKey}">${copyBtnHtml}${clearBtnHtml}</div>` :
        "";
    const errorHtml = `<div class="${c.fieldError}${error ? "" : " fn__none"}" data-psp-field-error="${escapedKey}" role="alert">${
        escapeHtml(error)
    }</div>`;
    const varsBarHtml = options.variablesBarHtml ?? "";
    const varsAbove = Boolean(varsBarHtml) && options.variablesPosition === "above";
    const varsBelow = Boolean(varsBarHtml) && options.variablesPosition !== "above";
    const hasMeta = hasOverlayActions || Boolean(error) || options.hasValidate === true || Boolean(varsBarHtml);

    if (!hl) {
        const invalidCls = error ? ` ${c.inputGroupInvalid}` : "";
        const monoCls = monospace ? ` ${c.inputMonospace}` : "";
        const clearCls = hasOverlayActions ? ` ${c.inputHasClear}` : "";
        const taHtml = `<textarea class="b3-text-field fn__block ${c.textarea}${monoCls}${clearCls}" data-psp-textarea="${escapedKey}"
    rows="${rows}" spellcheck="${spellcheckVal}"${maxLenAttr}${resizeStyle}${error ? ' aria-invalid="true"' : ""}${placeholderAttr}${disabledAttr}>${escapeHtml(value)}</textarea>`;
        const fieldHtml = hasOverlayActions ?
            `<div class="${c.textareaField}">${taHtml}${overlayToolbarHtml}</div>` :
            taHtml;
        const body = hasMeta ?
            `<div class="${c.textareaWrap}${invalidCls}" data-psp-input-group="${escapedKey}">${varsAbove ? varsBarHtml : ""}${fieldHtml}${varsBelow ? varsBarHtml : ""}${errorHtml}</div>` :
            taHtml;
        return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.textareaRow}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    ${body}
</div>`;
    }

    const normalizedValue = value.replace(/\r\n?/g, "\n");
    const initial = highlightCodeHtml(normalizedValue, hl.language, {
        ownerDocument: options.ownerDocument,
        maxLength: hl.maxLength,
    });
    const codeHtml = initial.highlighted ?
        (normalizedValue.endsWith("\n") ? `${initial.html}\u200b` : initial.html) :
        "";
    const editorClasses = [
        "b3-text-field",
        c.codeEditor,
        initial.highlighted ? "hljs" : c.codeEditorPlain,
        hl.wrap ? c.codeEditorWrap : "",
        options.disabled ? c.codeEditorDisabled : "",
        hasOverlayActions ? c.inputHasClear : "",
    ].filter(Boolean).join(" ");

    const editorHtml = `<div class="${editorClasses}" data-psp-code-editor="${escapedKey}" data-psp-code-lang="${
        escapeHtml(hl.language)
    }" data-psp-code-wrap="${hl.wrap ? "1" : "0"}" data-psp-code-max-length="${hl.maxLength}" data-psp-code-tab-size="${
        hl.tabSize
    }" style="--psp-code-tab-size:${hl.tabSize};"${options.disabled ? ' aria-disabled="true"' : ""}>
        <pre class="${c.codeBackdrop}" data-psp-code-backdrop="1" aria-hidden="true"><code class="hljs ${c.codeContent}">${codeHtml}</code></pre>
        <textarea class="fn__block ${c.textarea} ${c.codeInput}" data-psp-textarea="${escapedKey}"
        rows="${rows}" spellcheck="${spellcheckVal}"${maxLenAttr}${resizeStyle} autocapitalize="off" autocomplete="off" autocorrect="off" wrap="${
            hl.wrap ? "soft" : "off"
        }"${error ? ' aria-invalid="true"' : ""}${placeholderAttr}${disabledAttr}>${escapeHtml(value)}</textarea>
        ${overlayToolbarHtml}
    </div>`;
    const body = hasMeta ?
        `<div class="${c.textareaWrap}${error ? ` ${c.inputGroupInvalid}` : ""}" data-psp-input-group="${escapedKey}">${varsAbove ? varsBarHtml : ""}${editorHtml}${varsBelow ? varsBarHtml : ""}${errorHtml}</div>` :
        editorHtml;

    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.textareaRow}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    ${body}
</div>`;
};

export const SECRET_EYE_SVG = EYE_SVG;
export const SECRET_EYE_OFF_SVG = EYE_OFF_SVG;
export const INPUT_COPY_SVG = COPY_SVG;
export const INPUT_COPIED_SVG = CHECK_ICON_SVG;

export const actionButtonHtml = (
    key: string,
    label: string,
    options: ActionButtonOptions = {},
): string => {
    const icon = options.iconSvg ??
        (options.icon ?
            `<svg class="b3-button__icon"><use xlink:href="#${escapeHtml(options.icon)}"></use></svg>` :
            "");
    const modifier = options.appearance === "block" ?
        (options.tone === "danger" ?
            " b3-button--error" :
            (options.tone === "pink" ? " b3-button--pink" : "")) :
        " b3-button--outline";
    const toneAttr = options.tone === "danger" ? ' data-psp-button-tone="danger"' : "";
    const classes = `b3-button${modifier}${extraClass(options.className)}`;
    const disabled = options.disabled ? " disabled" : "";
    return `<button class="${classes}" type="button" data-psp-button="${escapeHtml(key)}"${toneAttr}${disabled}>${icon}${
        escapeHtml(label)
    }</button>`;
};

export const buttonRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    label: string,
    options: ActionButtonOptions & {
        description?: string;
        isChild?: boolean;
        rowClassName?: string;
        richText?: boolean;
    } = {},
): string => {
    const baseClass = options.appearance === "block" ? "fn__block" : "fn__flex-center fn__size200";
    const mergedClass = options.className ? `${baseClass} ${options.className}` : baseClass;
    const button = actionButtonHtml(key, label, {...options, className: mergedClass});
    const control = options.appearance === "block" ?
        `<div class="fn__flex-center fn__size200">${button}</div>` :
        button;
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)}${extraClass(options.rowClassName)}" data-psp-row="${
        escapeHtml(key)
    }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export const noteBodyHtml = (
    c: PanelClasses,
    text: string,
    values: Record<string, string> = {},
    labels: Record<string, string> = {},
    format: "rich" | "plain" = "rich",
    ownerDocument?: Document,
): string =>
    renderRichBlock(text, {
        values,
        labels,
        format,
        tableWrapperClass: c.richTable,
        ownerDocument,
    });

export const noteRowHtml = (
    c: PanelClasses,
    key: string,
    bodyHtml: string,
    actionsHtml = "",
    isChild = true,
    className?: string,
    richText = true,
    actionsLayout: "column" | "row" = "column",
    toneOptions?: {tone?: "neutral" | "info" | "success" | "warning" | "danger"; variant?: "subtle" | "outlined" | "left-accent"; iconHtml?: string;},
): string => {
    if (toneOptions?.tone) {
        const noteToneCls = toneOptions.tone === "neutral" ?
            c.noteToneNeutral :
            (toneOptions.tone === "success" ?
                c.noteToneSuccess :
                (toneOptions.tone === "warning" ?
                    c.noteToneWarning :
                    (toneOptions.tone === "danger" ? c.noteToneDanger : c.noteToneInfo)));
        const alertToneCls = toneOptions.tone === "neutral" ?
            c.alertToneNeutral :
            (toneOptions.tone === "success" ?
                c.alertToneSuccess :
                (toneOptions.tone === "warning" ?
                    c.alertToneWarning :
                    (toneOptions.tone === "danger" ? c.alertToneDanger : c.alertToneInfo)));
        const variantCls = toneOptions.variant === "outlined" ?
            `${c.alertOutlined} ${c.noteOutlined}` :
            (toneOptions.variant === "left-accent" ? `${c.alertLeftAccent} ${c.noteLeftAccent}` : c.alertSubtle);
        return `<div class="b3-label config-item ${c.note} ${c.noteToned} ${noteToneCls}${childCls(c, isChild)}${extraClass(className)}" data-psp-row="${escapeHtml(key)}">
    <div class="${c.alert} ${variantCls} ${alertToneCls}">
        ${toneOptions.iconHtml ?? ""}
        <div class="${c.alertBody}">
            <div class="${c.noteBody}${richText ? ` ${c.richText}` : ""}">${bodyHtml}</div>${
                actionsHtml ?
                    `<div class="${c.alertActions}${actionsLayout === "row" ? ` ${c.alertActionsRow}` : ""}">${actionsHtml}</div>` :
                    ""
            }
        </div>
    </div>
</div>`;
    }
    return `<div class="b3-label config-item ${c.note}${childCls(c, isChild)}${extraClass(className)}" data-psp-row="${escapeHtml(key)}">
    <div class="${c.noteBody}${richText ? ` ${c.richText}` : ""}">${bodyHtml}</div>${
        actionsHtml ?
            `<div class="${c.noteActions}${actionsLayout === "row" ? ` ${c.noteActionsRow}` : ""}">${actionsHtml}</div>` :
            ""
    }
</div>`;
};

export const customRowHtml = (
    c: PanelClasses,
    key: string,
    options: {
        title?: string;
        description?: string;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const escapedKey = escapeHtml(key);
    const extra = extraClass(options.className);
    if (options.layout === "block") {
        return `<div class="b3-label config-item ${c.customRow} ${c.customBlock}${childCls(c, options.isChild !== false)}${extra}" data-psp-row="${escapedKey}" data-psp-custom="${escapedKey}">
    <div class="${c.customSlot}" data-psp-custom-slot="${escapedKey}"></div>
</div>`;
    }
    return `<div class="fn__flex b3-label config-item ${c.customRow}${childCls(c, options.isChild !== false)}${extra}" data-psp-row="${escapedKey}" data-psp-custom="${escapedKey}">
    ${mainHtml(c, options.title ?? "", options.description, options.richText !== false)}
    <span class="fn__space"></span>
    <div class="${c.customSlot}" data-psp-custom-slot="${escapedKey}"></div>
</div>`;
};

export const tagsListHtml = (
    c: PanelClasses,
    tags: readonly string[],
    removeLabelTemplate: string,
    disabled = false,
): string =>
    tags.map((tag, index) => {
        const removeLabel = removeLabelTemplate.replace("{tag}", tag);
        const removeBtn = disabled ?
            "" :
            `<button class="${c.tagRemove}" type="button" data-psp-tag-remove="${index}" aria-label="${
                escapeHtml(removeLabel)
            }" title="${escapeHtml(removeLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>`;
        return `<span class="b3-chip b3-chip--middle ${c.tagItem}" data-psp-tag-index="${index}"><span class="${c.tagLabel}">${
            escapeHtml(tag)
        }</span>${removeBtn}</span>`;
    }).join("");

export const tagsRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    tags: readonly string[],
    options: {
        placeholder?: string;
        addLabel: string;
        clearLabel?: string;
        clearable?: boolean;
        showAddButton?: boolean;
        maxItems?: number;
        removeLabelTemplate: string;
        description?: string;
        disabled?: boolean;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const disabled = options.disabled === true;
    const clearable = options.clearable === true && !disabled;
    const showAddButton = options.showAddButton !== false;
    const maxItems = typeof options.maxItems === "number" && Number.isFinite(options.maxItems) && options.maxItems >= 0 ?
        Math.floor(options.maxItems) :
        undefined;
    const atMax = maxItems !== undefined && tags.length >= maxItems;
    const maxAttr = maxItems !== undefined ? ` data-psp-tags-max="${maxItems}"` : "";
    const listHtml = tagsListHtml(c, tags, options.removeLabelTemplate, disabled);
    const rawInput = `<input class="b3-text-field fn__flex-1 ${c.tagsInput}${
        clearable ? ` ${c.inputHasClear}` : ""
    }" type="text" data-psp-tags-input="${escapedKey}"
        autocomplete="off" spellcheck="false" aria-label="${escapeHtml(title)}"${
            options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : ""
        }${disabled ? " disabled" : ""}/>`;
    const inputHtml = clearable ?
        `<div class="${c.inputInner} fn__flex-1">${rawInput}<button class="${c.inputClear} fn__none" type="button" data-psp-tags-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel ?? "")
        }" title="${escapeHtml(options.clearLabel ?? "")}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button></div>` :
        rawInput;
    const addBtnHtml = showAddButton ?
        `<button class="b3-button b3-button--outline ${c.tagsAddBtn}" type="button" data-psp-tags-add="${escapedKey}" aria-label="${
            escapeHtml(options.addLabel)
        }" title="${escapeHtml(options.addLabel)}"${disabled || atMax ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconAdd"></use></svg></button>` :
        "";
    const control = `<div class="${c.tags}" data-psp-tags="${escapedKey}"${maxAttr}${disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.tagsList}" data-psp-tags-list="1">${listHtml}</div>
    <div class="${c.tagsInputRow}">
        ${inputHtml}
        ${addBtnHtml}
    </div>
    <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
</div>`;
    const isChild = options.isChild !== false;
    const richText = options.richText !== false;
    const extra = extraClass(options.className);
    if ((options.layout ?? "block") === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.tagsRow} ${c.tagsBlock}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.tagsRow}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export const hotkeyRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string,
    options: {
        displayValue: string;
        placeholder: string;
        defaultValue: string;
        clearable?: boolean;
        allowReset?: boolean;
        clearLabel: string;
        resetLabel: string;
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const disabled = options.disabled === true;
    const isEmpty = value === "";
    const showClear = options.clearable === true && !disabled;
    const allowReset = options.allowReset === true || (options.allowReset !== false && options.defaultValue !== "");
    const showReset = allowReset && value !== options.defaultValue;
    const valueHtml = isEmpty ?
        `<span class="${c.hotkeyValue} ${c.hotkeyPlaceholder}" data-psp-hotkey-text="1">${escapeHtml(options.placeholder)}</span>` :
        `<kbd class="${c.hotkeyValue}" data-psp-hotkey-text="1">${escapeHtml(options.displayValue)}</kbd>`;
    const clearBtn = showClear ?
        `<button class="${c.hotkeyClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-hotkey-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel)
        }" title="${escapeHtml(options.clearLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    const resetBtn = allowReset && !disabled ?
        `<button class="${c.hotkeyBtn}${showReset ? "" : " fn__none"}" type="button" data-psp-hotkey-reset="${escapedKey}" aria-label="${
            escapeHtml(options.resetLabel)
        }" title="${escapeHtml(options.resetLabel)}"><svg aria-hidden="true"><use xlink:href="#iconUndo"></use></svg></button>` :
        "";
    const actionsHtml = resetBtn ? `<div class="${c.hotkeyActions}">${resetBtn}</div>` : "";
    const triggerBtn = `<button class="b3-text-field fn__flex-1 ${c.hotkeyTrigger}${
        showClear ? ` ${c.inputHasClear}` : ""
    }" type="button" data-psp-hotkey-trigger="${escapedKey}" aria-label="${
        escapeHtml(title)
    }"${disabled ? " disabled" : ""}>${valueHtml}</button>`;
    const innerHtml = showClear ?
        `<div class="${c.inputInner} fn__flex-1">${triggerBtn}${clearBtn}</div>` :
        triggerBtn;
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.hotkeyRow}${
        extraClass(options.className)
    }" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    <div class="${c.hotkey} fn__flex-center fn__size200" data-psp-hotkey-wrap="${escapedKey}" data-psp-hotkey-value="${
        escapeHtml(value)
    }"${disabled ? ' aria-disabled="true"' : ""}>
        <div class="${c.inputControl}">
            ${innerHtml}
            ${actionsHtml}
        </div>
        <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
    </div>
</div>`;
};

export interface RenderedComboboxOption {
    value: string;
    label: string;
    group?: string;
    description?: string;
    icon?: string;
    iconSvg?: string;
}

export const comboboxTriggerContentHtml = (
    c: PanelClasses,
    options: readonly RenderedComboboxOption[],
    value: string | readonly string[],
    triggerOptions: {
        multiple: boolean;
        placeholder: string;
        removeLabelTemplate: string;
        disabled?: boolean;
    },
): string => {
    const labelMap = new Map(options.map((opt) => [opt.value, opt.label]));
    if (triggerOptions.multiple) {
        const list = Array.isArray(value) ? value : [];
        if (list.length === 0) {
            return `<span class="${c.comboboxValue} ${c.comboboxPlaceholder}">${escapeHtml(triggerOptions.placeholder)}</span>`;
        }
        const chips = list.map((val) => {
            const label = labelMap.get(val) ?? val;
            const removeLabel = triggerOptions.removeLabelTemplate.replace("{tag}", label);
            const removeBtn = triggerOptions.disabled ?
                "" :
                `<span class="${c.comboboxTagRemove}" role="button" tabindex="-1" data-psp-combobox-remove="${
                    escapeHtml(val)
                }" aria-label="${escapeHtml(removeLabel)}" title="${escapeHtml(removeLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></span>`;
            return `<span class="b3-chip b3-chip--middle ${c.comboboxTag}"><span class="${c.tagLabel}">${
                escapeHtml(label)
            }</span>${removeBtn}</span>`;
        }).join("");
        return `<span class="${c.comboboxTags}">${chips}</span>`;
    }
    const str = typeof value === "string" ? value : "";
    if (!str) {
        return `<span class="${c.comboboxValue} ${c.comboboxPlaceholder}">${escapeHtml(triggerOptions.placeholder)}</span>`;
    }
    const display = labelMap.get(str) ?? str;
    return `<span class="${c.comboboxValue}">${escapeHtml(display)}</span>`;
};

export const comboboxListHtml = (
    c: PanelClasses,
    key: string,
    options: readonly RenderedComboboxOption[],
    selected: ReadonlySet<string>,
    listOptions: {
        query: string;
        allowCustom?: boolean;
        maxItemsReached?: boolean;
        emptyText: string;
        customTemplate: string;
        asyncState?: AsyncOptionsState;
        statusLabel?: string;
        retryLabel?: string;
        disabled?: boolean;
    },
): string => {
    const state = listOptions.asyncState;
    if (state === "loading" || (state === "error" && options.length === 0)) {
        return asyncOptionsStatusHtml(
            c,
            key,
            state,
            listOptions.statusLabel ?? "",
            listOptions.retryLabel,
            listOptions.disabled,
        );
    }
    const q = listOptions.query.trim().toLowerCase();
    const filtered = q ?
        options.filter((opt) =>
            opt.label.toLowerCase().includes(q) ||
            opt.value.toLowerCase().includes(q) ||
            (opt.group?.toLowerCase().includes(q) ?? false) ||
            (opt.description?.toLowerCase().includes(q) ?? false)
        ) :
        options;

    type Segment =
        | {kind: "option"; option: RenderedComboboxOption;}
        | {kind: "group"; label: string; options: RenderedComboboxOption[];};
    const segments: Segment[] = [];
    const groups = new Map<string, {kind: "group"; label: string; options: RenderedComboboxOption[];}>();
    for (const option of filtered) {
        const groupLabel = option.group?.trim();
        if (!groupLabel) {
            segments.push({kind: "option", option});
            continue;
        }
        let bucket = groups.get(groupLabel);
        if (!bucket) {
            bucket = {kind: "group", label: groupLabel, options: []};
            groups.set(groupLabel, bucket);
            segments.push(bucket);
        }
        bucket.options.push(option);
    }

    const renderOption = (option: RenderedComboboxOption): string => {
        const isSelected = selected.has(option.value);
        const optDisabled = listOptions.disabled === true || (!isSelected && listOptions.maxItemsReached === true);
        const iconHtml = option.iconSvg ??
            (option.icon ?
                `<svg class="${c.comboboxOptionIcon}" aria-hidden="true"><use xlink:href="#${
                    escapeHtml(option.icon)
                }"></use></svg>` :
                "");
        const descHtml = option.description ?
            `<span class="${c.comboboxOptionDesc}">${escapeHtml(option.description)}</span>` :
            "";
        return `<button class="${c.comboboxOption}${isSelected ? ` ${c.comboboxOptionSelected}` : ""}" type="button" role="option" data-psp-combobox-option="${
            escapeHtml(option.value)
        }" aria-selected="${isSelected ? "true" : "false"}"${optDisabled ? ' disabled aria-disabled="true"' : ""}><span class="${c.comboboxOptionCheck}" aria-hidden="true">${
            isSelected ? CHECK_ICON_SVG : ""
        }</span>${iconHtml}<span class="${c.comboboxOptionText}"><span class="${c.comboboxOptionLabel}">${
            escapeHtml(option.label)
        }</span>${descHtml}</span></button>`;
    };

    const parts: string[] = [];
    const trimmedQuery = listOptions.query.trim();
    const exactMatch = trimmedQuery ? options.some((opt) => opt.value === trimmedQuery) : true;
    if (listOptions.allowCustom && trimmedQuery && !exactMatch) {
        const customSelected = selected.has(trimmedQuery);
        const customDisabled = listOptions.disabled === true || (!customSelected && listOptions.maxItemsReached === true);
        const customLabel = listOptions.customTemplate.replace("{value}", trimmedQuery);
        parts.push(
            `<button class="${c.comboboxOption} ${c.comboboxCustomOption}" type="button" role="option" data-psp-combobox-option="${
                escapeHtml(trimmedQuery)
            }" data-psp-combobox-custom-option="1" aria-selected="${
                customSelected ? "true" : "false"
            }"${customDisabled ? ' disabled aria-disabled="true"' : ""}><span class="${c.comboboxOptionCheck}" aria-hidden="true"><svg aria-hidden="true"><use xlink:href="#iconAdd"></use></svg></span><span class="${c.comboboxOptionText}"><span class="${c.comboboxOptionLabel}">${
                escapeHtml(customLabel)
            }</span></span></button>`,
        );
    }

    for (const segment of segments) {
        if (segment.kind === "option") {
            parts.push(renderOption(segment.option));
        } else {
            parts.push(`<div class="${c.comboboxGroup}">${escapeHtml(segment.label)}</div>`);
            parts.push(...segment.options.map(renderOption));
        }
    }

    if (parts.length === 0) {
        return `<div class="${c.comboboxEmpty}">${escapeHtml(listOptions.emptyText)}</div>`;
    }
    return parts.join("");
};

export const comboboxRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: readonly RenderedComboboxOption[],
    value: string | readonly string[],
    rowOptions: {
        multiple: boolean;
        allowCustom?: boolean;
        clearable?: boolean;
        searchable?: boolean;
        searchClearable?: boolean;
        maxMenuHeight?: number;
        placeholder: string;
        searchPlaceholder: string;
        clearLabel: string;
        removeLabelTemplate: string;
        asyncState?: AsyncOptionsState;
        description?: string;
        disabled?: boolean;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const disabled = rowOptions.disabled === true;
    const isEmpty = rowOptions.multiple ?
        (!Array.isArray(value) || value.length === 0) :
        (typeof value !== "string" || value === "");
    const showClear = rowOptions.clearable === true && !disabled;
    const searchable = rowOptions.searchable !== false;
    const searchClearable = searchable && rowOptions.searchClearable === true;
    const maxMenuHeight = typeof rowOptions.maxMenuHeight === "number" &&
        Number.isFinite(rowOptions.maxMenuHeight) && rowOptions.maxMenuHeight >= 80 ?
        Math.round(rowOptions.maxMenuHeight) :
        undefined;
    const triggerContent = comboboxTriggerContentHtml(c, options, value, {
        multiple: rowOptions.multiple,
        placeholder: rowOptions.placeholder,
        removeLabelTemplate: rowOptions.removeLabelTemplate,
        disabled,
    });
    const clearBtn = showClear ?
        `<button class="${c.comboboxClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-combobox-clear="${escapedKey}" aria-label="${
            escapeHtml(rowOptions.clearLabel)
        }" title="${escapeHtml(rowOptions.clearLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    const searchBox = searchable ?
        `<div class="${c.comboboxSearchField}">
            <input class="b3-text-field fn__block ${c.comboboxSearch}${
                searchClearable ? ` ${c.inputHasClear}` : ""
            }" type="text" data-psp-combobox-search="${escapedKey}"
            autocomplete="off" spellcheck="false" placeholder="${escapeHtml(rowOptions.searchPlaceholder)}" aria-label="${
                escapeHtml(rowOptions.searchPlaceholder)
            }"/>${
                searchClearable ?
                    `<button class="${c.inputClear} fn__none" type="button" data-psp-combobox-search-clear="${escapedKey}" aria-label="${
                        escapeHtml(rowOptions.clearLabel)
                    }" title="${escapeHtml(rowOptions.clearLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
                    ""
            }
        </div>` :
        `<input class="fn__none ${c.comboboxSearch}" type="text" data-psp-combobox-search="${escapedKey}" tabindex="-1" aria-hidden="true"/>`;
    const layout = rowOptions.layout ?? (rowOptions.multiple ? "block" : "row");
    const control = `<div class="${c.combobox}${layout === "row" ? " fn__flex-center fn__size200" : ""}" data-psp-combobox="${escapedKey}"${
        rowOptions.multiple ? ' data-psp-combobox-multiple="1"' : ""
    }${rowOptions.allowCustom ? ' data-psp-combobox-custom="1"' : ""}${
        showClear ? ' data-psp-combobox-clearable="1"' : ""
    }${!searchable ? ' data-psp-combobox-searchable="0"' : ""}${
        rowOptions.asyncState ? ` data-psp-async-state="${rowOptions.asyncState}"` : ""
    }${disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.inputInner}">
        <button class="b3-text-field fn__flex-1 ${c.comboboxTrigger}${showClear ? ` ${c.inputHasClear}` : ""}" type="button" role="combobox" aria-haspopup="listbox" aria-expanded="false" data-psp-combobox-trigger="${escapedKey}" aria-label="${
            escapeHtml(title)
        }"${disabled ? " disabled" : ""}>
            <span class="fn__flex-1" data-psp-combobox-display="1">${triggerContent}</span>
        </button>
        ${clearBtn}
    </div>
    <div class="${c.comboboxMenu} fn__none" data-psp-combobox-menu="${escapedKey}">
        ${searchBox}
        <div class="${c.comboboxList}" role="listbox" data-psp-combobox-list="${escapedKey}"${
            maxMenuHeight ? ` style="max-height:${maxMenuHeight}px;"` : ""
        }${rowOptions.multiple ? ' aria-multiselectable="true"' : ""}></div>
    </div>
</div>`;
    const isChild = rowOptions.isChild !== false;
    const richText = rowOptions.richText !== false;
    const extra = extraClass(rowOptions.className);
    if (layout === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.comboboxRow} ${c.comboboxBlock}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, rowOptions.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.comboboxRow}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, rowOptions.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export interface KvListLabels {
    empty: string;
    add: string;
    edit: string;
    delete: string;
    moveUp: string;
    moveDown: string;
}

export const kvListItemsHtml = (
    c: PanelClasses,
    entries: readonly KeyValueEntry[],
    options: {
        enableToggle?: boolean;
        sortable?: boolean;
        editable?: boolean;
        deletable?: boolean;
        secretValue?: boolean;
        disabled?: boolean;
        labels: KvListLabels;
    },
): string => {
    if (entries.length === 0) {
        return `<div class="${c.kvListEmpty}">${escapeHtml(options.labels.empty)}</div>`;
    }
    const disabled = options.disabled === true;
    const sortable = options.sortable !== false && entries.length > 1;
    const editable = options.editable !== false;
    const deletable = options.deletable !== false;
    const enableToggle = options.enableToggle === true;
    const secretValue = options.secretValue === true;
    return entries.map((entry, index) => {
        const entryDisabled = enableToggle && entry.enabled === false;
        const toggleHtml = enableToggle ?
            `<input class="b3-switch ${c.kvListToggle}" type="checkbox" data-psp-kv-toggle="${index}" aria-label="${
                escapeHtml(entry.key)
            }"${entry.enabled !== false ? " checked" : ""}${disabled ? " disabled" : ""}/>` :
            "";
        const displayVal = secretValue ? (entry.value ? "••••••••" : "") : entry.value;
        const actions: string[] = [];
        if (!disabled) {
            if (sortable) {
                actions.push(
                    `<button class="${c.kvListBtn}" type="button" data-psp-kv-move="-1" data-psp-kv-index="${index}" aria-label="${
                        escapeHtml(options.labels.moveUp)
                    }" title="${escapeHtml(options.labels.moveUp)}"${
                        index === 0 ? " disabled" : ""
                    }><svg aria-hidden="true"><use xlink:href="#iconUp"></use></svg></button>`,
                    `<button class="${c.kvListBtn}" type="button" data-psp-kv-move="1" data-psp-kv-index="${index}" aria-label="${
                        escapeHtml(options.labels.moveDown)
                    }" title="${escapeHtml(options.labels.moveDown)}"${
                        index === entries.length - 1 ? " disabled" : ""
                    }><svg aria-hidden="true"><use xlink:href="#iconDown"></use></svg></button>`,
                );
            }
            if (editable) {
                actions.push(
                    `<button class="${c.kvListBtn}" type="button" data-psp-kv-edit="${index}" aria-label="${
                        escapeHtml(options.labels.edit)
                    }" title="${escapeHtml(options.labels.edit)}"><svg aria-hidden="true"><use xlink:href="#iconEdit"></use></svg></button>`,
                );
            }
            if (deletable) {
                actions.push(
                    `<button class="${c.kvListBtn}" type="button" data-psp-kv-delete="${index}" aria-label="${
                        escapeHtml(options.labels.delete)
                    }" title="${escapeHtml(options.labels.delete)}"><svg aria-hidden="true"><use xlink:href="#iconTrashcan"></use></svg></button>`,
                );
            }
        }
        return `<div class="${c.kvListItem}${entryDisabled ? ` ${c.kvListItemDisabled}` : ""}" data-psp-kv-row="${index}">
    ${toggleHtml}
    <div class="${c.kvListMain}">
        <span class="${c.kvListKey}">${escapeHtml(entry.key)}</span>
        <span class="${c.kvListValue}${secretValue ? ` ${c.kvListValueSecret}` : ""}">${escapeHtml(displayVal)}</span>
    </div>
    ${actions.length > 0 ? `<div class="${c.kvListItemActions}">${actions.join("")}</div>` : ""}
</div>`;
    }).join("");
};

export const kvListRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    entries: readonly KeyValueEntry[],
    options: {
        enableToggle?: boolean;
        sortable?: boolean;
        addable?: boolean;
        editable?: boolean;
        deletable?: boolean;
        secretValue?: boolean;
        maxItems?: number;
        labels: KvListLabels;
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const disabled = options.disabled === true;
    const addable = options.addable !== false;
    const atMax = typeof options.maxItems === "number" && Number.isFinite(options.maxItems) &&
        entries.length >= Math.floor(options.maxItems);
    const itemsHtml = kvListItemsHtml(c, entries, options);
    const footerHtml = addable ?
        `<div class="${c.kvListFooter}">
            <button class="b3-button b3-button--outline" type="button" data-psp-kv-add="${escapedKey}"${
                disabled || atMax ? " disabled" : ""
            }><svg class="b3-button__icon"><use xlink:href="#iconAdd"></use></svg>${escapeHtml(options.labels.add)}</button>
        </div>` :
        "";
    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.kvListRow}${
        extraClass(options.className)
    }" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <div class="${c.kvList}" data-psp-kv-list="${escapedKey}"${disabled ? ' aria-disabled="true"' : ""}>
        <div class="${c.kvListItems}" data-psp-kv-items="1">${itemsHtml}</div>
        ${footerHtml}
    </div>
</div>`;
};

export const entityIconHtml = (icon: string | undefined, fallbackIcon: string, className: string): string => {
    const resolved = classifySiYuanIcon(icon);
    if (resolved.kind === "image") {
        return `<img class="${className}" src="${escapeHtml(resolved.src)}" alt="" aria-hidden="true" loading="lazy"/>`;
    }
    if (resolved.kind === "symbol") {
        return `<svg class="${className}" aria-hidden="true"><use xlink:href="#${escapeHtml(resolved.symbol)}"></use></svg>`;
    }
    if (resolved.kind === "emoji") {
        return `<span class="${className}" aria-hidden="true">${escapeHtml(resolved.text)}</span>`;
    }
    const fallbackResolved = classifySiYuanIcon(fallbackIcon);
    if (fallbackResolved.kind === "image") {
        return `<img class="${className}" src="${escapeHtml(fallbackResolved.src)}" alt="" aria-hidden="true" loading="lazy"/>`;
    }
    if (fallbackResolved.kind === "emoji") {
        return `<span class="${className}" aria-hidden="true">${escapeHtml(fallbackResolved.text)}</span>`;
    }
    const symbol = fallbackResolved.kind === "symbol" ? fallbackResolved.symbol : fallbackIcon;
    return `<svg class="${className}" aria-hidden="true"><use xlink:href="#${escapeHtml(symbol)}"></use></svg>`;
};

export interface EntityDisplayOptions {
    entityType: SiYuanEntityType;
    multiple: boolean;
    placeholder: string;
    selectLabel: string;
    removeLabelTemplate: string;
    showIcon?: boolean;
    resolvedMap?: ReadonlyMap<string, EntityOption>;
    formatDisplay?: (entity: EntityOption) => string;
    minItems?: number;
    disabled?: boolean;
    ownerDocument?: Document | null;
}

const formatEntityLabel = (
    id: string,
    options: Pick<EntityDisplayOptions, "entityType" | "resolvedMap" | "formatDisplay">,
): {label: string; icon?: string; hasChildren?: boolean; titleAttr: string;} => {
    const entity = options.resolvedMap?.get(id);
    if (entity) {
        const label = options.formatDisplay ? options.formatDisplay(entity) : entity.label;
        const titleAttr = entity.description ? `${label} (${entity.description})` : label;
        return {label, icon: entity.icon, hasChildren: entity.hasChildren, titleAttr};
    }
    const label = options.entityType === "tag" && !id.startsWith("#") ? `#${id}` : id;
    return {label, titleAttr: label};
};

const entityRoleOf = (entityType: SiYuanEntityType, hasChildren?: boolean): SiYuanDefaultIconRole => {
    if (entityType === "notebook") {
        return "notebook";
    }
    if (entityType === "tag") {
        return "tag";
    }
    return hasChildren ? "folder" : "file";
};

const resolveEntityFallbackIcon = (
    entityType: SiYuanEntityType,
    hasChildren: boolean | undefined,
    ownerDocument: Document | null | undefined,
): string => {
    if (entityType === "notebook" || entityType === "document" || entityType === "tag") {
        return resolveSiYuanDefaultEntityIcon(entityRoleOf(entityType, hasChildren), ownerDocument);
    }
    return defaultEntityIconName(entityType);
};

export const entityTriggerDisplayHtml = (
    c: PanelClasses,
    value: string,
    options: EntityDisplayOptions,
): string => {
    const showIcon = options.showIcon !== false;
    if (!value) {
        const fallback = resolveEntityFallbackIcon(options.entityType, undefined, options.ownerDocument);
        const iconHtml = showIcon ? entityIconHtml("", fallback, c.entityIcon) : "";
        return `${iconHtml}<span class="${c.entityValue} ${c.entityPlaceholder}">${escapeHtml(options.placeholder)}</span>`;
    }
    const info = formatEntityLabel(value, options);
    const fallback = resolveEntityFallbackIcon(options.entityType, info.hasChildren, options.ownerDocument);
    const iconHtml = showIcon ? entityIconHtml(info.icon, fallback, c.entityIcon) : "";
    return `${iconHtml}<span class="${c.entityValue}" title="${escapeHtml(info.titleAttr)}">${escapeHtml(info.label)}</span>`;
};

export const entityTagsHtml = (
    c: PanelClasses,
    values: readonly string[],
    options: EntityDisplayOptions,
): string => {
    if (values.length === 0) {
        return "";
    }
    const showIcon = options.showIcon !== false;
    const disabled = options.disabled === true;
    const minItems = typeof options.minItems === "number" && Number.isFinite(options.minItems) && options.minItems > 0 ?
        Math.floor(options.minItems) :
        0;
    const lockedByMin = minItems > 0 && values.length <= minItems;
    return values.map((id) => {
        const info = formatEntityLabel(id, options);
        const fallback = resolveEntityFallbackIcon(options.entityType, info.hasChildren, options.ownerDocument);
        const iconHtml = showIcon ? entityIconHtml(info.icon, fallback, c.entityIcon) : "";
        const removeLabel = options.removeLabelTemplate.replace(/\{tag\}/g, info.label);
        const removeBtn = disabled ?
            "" :
            `<button class="${c.entityTagRemove}" type="button" data-psp-entity-remove="${escapeHtml(id)}" aria-label="${
                escapeHtml(removeLabel)
            }" title="${escapeHtml(removeLabel)}"${lockedByMin ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>`;
        return `<span class="${c.entityTag}" data-psp-entity-chip="${escapeHtml(id)}" title="${escapeHtml(info.titleAttr)}">${iconHtml}<span class="${c.tagLabel}">${
            escapeHtml(info.label)
        }</span>${removeBtn}</span>`;
    }).join("");
};

export const entityRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string | readonly string[],
    options: EntityDisplayOptions & {
        clearable?: boolean;
        clearLabel: string;
        description?: string;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const disabled = options.disabled === true;
    const multiple = options.multiple;
    const values = multiple ?
        (Array.isArray(value) ? value : []) :
        (typeof value === "string" && value ? [value] : []);
    const isEmpty = values.length === 0;
    const showClear = options.clearable === true && !disabled;
    const layout = options.layout ?? (multiple ? "block" : "row");

    let control: string;
    if (multiple) {
        const tagsHtml = entityTagsHtml(c, values, options);
        const clearBtn = showClear ?
            `<button class="b3-button b3-button--cancel${isEmpty ? " fn__none" : ""}" type="button" data-psp-entity-clear="${escapedKey}" aria-label="${
                escapeHtml(options.clearLabel)
            }" title="${escapeHtml(options.clearLabel)}">${escapeHtml(options.clearLabel)}</button>` :
            "";
        control = `<div class="${c.entity}${layout === "row" ? " fn__flex-center fn__size200" : ""}" data-psp-entity="${escapedKey}" data-psp-entity-type="${
            escapeHtml(options.entityType)
        }" data-psp-entity-multiple="1"${disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.entityTags}${isEmpty ? " fn__none" : ""}" data-psp-entity-tags="1">${tagsHtml}</div>
    <div class="${c.entityActions}">
        <button class="b3-button b3-button--outline" type="button" data-psp-entity-trigger="${escapedKey}"${
            disabled ? " disabled" : ""
        }><svg class="b3-button__icon"><use xlink:href="#${
            escapeHtml(defaultEntityIconName(options.entityType))
        }"></use></svg>${escapeHtml(options.selectLabel)}</button>
        ${clearBtn}
    </div>
    <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
</div>`;
    } else {
        const singleVal = values[0] ?? "";
        const clearBtn = showClear ?
            `<button class="${c.entityClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-entity-clear="${escapedKey}" aria-label="${
                escapeHtml(options.clearLabel)
            }" title="${escapeHtml(options.clearLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
            "";
        control = `<div class="${c.entity}${layout === "row" ? " fn__flex-center fn__size200" : ""}" data-psp-entity="${escapedKey}" data-psp-entity-type="${
            escapeHtml(options.entityType)
        }" data-psp-entity-value="${escapeHtml(singleVal)}"${disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.inputInner}">
        <button class="b3-text-field fn__flex-1 ${c.entityTrigger}${showClear ? ` ${c.inputHasClear}` : ""}" type="button" data-psp-entity-trigger="${escapedKey}" aria-label="${
            escapeHtml(title)
        }"${disabled ? " disabled" : ""}>${entityTriggerDisplayHtml(c, singleVal, options)}</button>
        ${clearBtn}
    </div>
    <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
</div>`;
    }

    const isChild = options.isChild !== false;
    const richText = options.richText !== false;
    const extra = extraClass(options.className);
    if (layout === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.entityRow} ${c.entityBlock}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.entityRow}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export const iconGlyphHtml = (value: string, symbolPrefix = "icon"): string => {
    const clean = value.trim();
    if (!clean) {
        return "";
    }
    if (isSiYuanIconSymbol(clean, symbolPrefix)) {
        return `<svg aria-hidden="true"><use xlink:href="#${escapeHtml(clean)}"></use></svg>`;
    }
    if (isCustomEmojiImagePath(clean)) {
        return `<img src="/emojis/${escapeHtml(clean)}" alt="" loading="lazy"/>`;
    }
    return `<span aria-hidden="true">${escapeHtml(clean)}</span>`;
};

export interface IconControlOptions {
    placeholder: string;
    clearLabel: string;
    clearable?: boolean;
    showCode?: boolean;
    symbolPrefix?: string;
    displayLabel?: string;
    presets?: readonly string[];
    showPresetsInline?: boolean;
    disabled?: boolean;
}

export const iconRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string,
    options: IconControlOptions & {
        description?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const disabled = options.disabled === true;
    const clean = value.trim();
    const isEmpty = clean === "";
    const prefix = options.symbolPrefix ?? "icon";
    const showClear = options.clearable === true && !disabled;
    const showCode = options.showCode !== false;
    const presets = options.showPresetsInline !== false && options.presets && options.presets.length > 0 ?
        options.presets.filter((entry) => entry.trim() !== "") :
        [];
    const presetsHtml = presets.length > 0 ?
        `<div class="${c.iconPresets}" data-psp-icon-presets="${escapedKey}">${
            presets.map((preset) => {
                const active = preset === clean;
                return `<button class="${c.iconPreset}${active ? ` ${c.iconPresetActive}` : ""}" type="button" data-psp-icon-preset="${
                    escapeHtml(preset)
                }" title="${escapeHtml(preset)}" aria-label="${escapeHtml(preset)}" aria-pressed="${
                    active ? "true" : "false"
                }"${disabled ? " disabled" : ""}>${iconGlyphHtml(preset, prefix)}</button>`;
            }).join("")
        }</div>` :
        "";
    const clearBtn = showClear ?
        `<button class="${c.iconClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-icon-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel)
        }" title="${escapeHtml(options.clearLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    const previewHtml = `<span class="${c.iconPreview}${isEmpty ? ` ${c.iconPreviewEmpty}` : ""}" data-psp-icon-preview="${escapedKey}">${
        isEmpty ? "" : iconGlyphHtml(clean, prefix)
    }</span>`;
    const displayLabel = isEmpty ?
        options.placeholder :
        (options.displayLabel ?? resolveIconDisplayLabel(clean, {symbolPrefix: prefix}));
    const isSymbol = !isEmpty && isSiYuanIconSymbol(clean, prefix);
    const codeHtml = showCode ?
        `<span class="${c.iconCode}${isEmpty ? ` ${c.datePlaceholder}` : ""}" data-psp-icon-code="${escapedKey}"${
            isSymbol ? ' data-psp-icon-symbol="1"' : ""
        }>${escapeHtml(displayLabel)}</span>` :
        "";
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.iconRow}${
        extraClass(options.className)
    }" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    <div class="${c.icon} fn__flex-center" data-psp-icon-wrap="${escapedKey}" data-psp-icon-value="${
        escapeHtml(clean)
    }"${disabled ? ' aria-disabled="true"' : ""}>
        ${presetsHtml}
        <div class="${c.inputInner} fn__size200" data-psp-icon-field="1">
            <button class="b3-text-field fn__flex-1 ${c.iconTrigger}${showClear ? ` ${c.inputHasClear}` : ""}" type="button" data-psp-icon-trigger="${escapedKey}" aria-label="${
                escapeHtml(title)
            }"${disabled ? " disabled" : ""}>
                ${previewHtml}
                ${codeHtml}
            </button>
            ${clearBtn}
            <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
        </div>
    </div>
</div>`;
};

export interface FileRenderItem {
    name: string;
    size?: number;
    previewText?: string;
    imageSrc?: string;
}

export const extractFileRenderItems = (
    value: unknown,
    options: {
        multiple: boolean;
        objectFormat: boolean;
        showPreview?: boolean;
        previewMaxLength?: number;
        fallbackName: string;
    },
): FileRenderItem[] => {
    const showPreview = options.showPreview !== false;
    const maxLen = typeof options.previewMaxLength === "number" && Number.isFinite(options.previewMaxLength) && options.previewMaxLength > 0 ?
        Math.floor(options.previewMaxLength) :
        160;
    const rawList: unknown[] = options.multiple ?
        (Array.isArray(value) ? value : []) :
        (value === null || value === undefined || value === "" ? [] : [value]);

    const formatPreview = (content: unknown): {previewText?: string; imageSrc?: string;} => {
        if (!showPreview || content === undefined || content === null || content === "") {
            return {};
        }
        if (isPreviewableImageDataUrl(content)) {
            return {imageSrc: content.trim()};
        }
        const rawText = typeof content === "string" ? content : JSON.stringify(content);
        if (!rawText) {
            return {};
        }
        const compact = rawText.replace(/\s+/g, " ").trim();
        const truncated = compact.length > maxLen ? `${compact.slice(0, maxLen)}…` : compact;
        return {previewText: truncated};
    };

    const items: FileRenderItem[] = [];
    for (const raw of rawList) {
        const entry = options.objectFormat ? normalizeFileEntry(raw) : undefined;
        if (entry) {
            items.push({
                name: entry.name,
                size: entry.size,
                ...formatPreview(entry.content),
            });
        } else if (typeof raw === "string") {
            if (raw === "") {
                continue;
            }
            const preview = formatPreview(raw);
            items.push({
                name: preview.imageSrc ? options.fallbackName : options.fallbackName,
                size: raw.length,
                ...preview,
            });
        } else if (raw !== null && raw !== undefined) {
            const text = JSON.stringify(raw);
            items.push({
                name: options.fallbackName,
                size: text.length,
                ...formatPreview(raw),
            });
        }
    }
    return items;
};

export interface FileControlLabels {
    choose: string;
    placeholder: string;
    dropHint: string;
    clear: string;
    copy: string;
    download: string;
    removeTemplate: string;
}

export const fileListHtml = (
    c: PanelClasses,
    encodedKey: string,
    items: readonly FileRenderItem[],
    options: {
        multiple: boolean;
        showFileSize?: boolean;
        copyable?: boolean;
        downloadable?: boolean;
        clearable?: boolean;
        disabled?: boolean;
        labels: FileControlLabels;
    },
): string => {
    if (items.length === 0) {
        return "";
    }
    const escapedKey = escapeHtml(encodedKey);
    const disabled = options.disabled === true;
    const showSize = options.showFileSize !== false;
    return items.map((item, index) => {
        const thumbHtml = item.imageSrc ?
            `<img class="${c.fileItemThumb}" src="${escapeHtml(item.imageSrc)}" alt="${escapeHtml(item.name)}"/>` :
            "";
        const sizeHtml = showSize && typeof item.size === "number" ?
            `<span class="${c.fileItemSize}">${escapeHtml(formatFileSize(item.size))}</span>` :
            "";
        const previewHtml = item.previewText ?
            `<div class="${c.fileItemPreview}">${escapeHtml(item.previewText)}</div>` :
            "";
        const actions: string[] = [];
        if (options.copyable) {
            actions.push(
                `<button class="${c.inputActionBtn}" type="button" data-psp-file-copy="${escapedKey}" data-psp-file-index="${index}" aria-label="${
                    escapeHtml(options.labels.copy)
                }" title="${escapeHtml(options.labels.copy)}"><svg aria-hidden="true"><use xlink:href="#iconCopy"></use></svg></button>`,
            );
        }
        if (options.downloadable) {
            actions.push(
                `<button class="${c.inputActionBtn}" type="button" data-psp-file-download="${escapedKey}" data-psp-file-index="${index}" aria-label="${
                    escapeHtml(options.labels.download)
                }" title="${escapeHtml(options.labels.download)}"><svg aria-hidden="true"><use xlink:href="#iconDownload"></use></svg></button>`,
            );
        }
        if (!disabled && (options.multiple || options.clearable)) {
            const removeLabel = options.labels.removeTemplate.replace(/\{name\}/g, item.name);
            actions.push(
                `<button class="${c.inputActionBtn}" type="button" data-psp-file-remove="${escapedKey}" data-psp-file-index="${index}" aria-label="${
                    escapeHtml(removeLabel)
                }" title="${escapeHtml(removeLabel)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>`,
            );
        }
        return `<div class="${c.fileItem}" data-psp-file-item="${index}">
    ${thumbHtml}
    <div class="${c.fileItemMeta}">
        <div class="${c.fileItemName}">${escapeHtml(item.name)}${sizeHtml}</div>
        ${previewHtml}
    </div>
    ${actions.length > 0 ? `<div class="${c.fileItemActions}">${actions.join("")}</div>` : ""}
</div>`;
    }).join("");
};

export const fileRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: unknown,
    options: {
        multiple: boolean;
        objectFormat: boolean;
        persisted: boolean;
        accept?: string | readonly string[];
        dragDrop: boolean;
        showPreview?: boolean;
        previewMaxLength?: number;
        showFileSize?: boolean;
        copyable?: boolean;
        downloadable?: boolean;
        clearable?: boolean;
        layout: "row" | "block";
        labels: FileControlLabels;
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const disabled = options.disabled === true;
    const acceptAttr = normalizeAcceptAttr(options.accept);
    const items = options.persisted ?
        extractFileRenderItems(value, {
            multiple: options.multiple,
            objectFormat: options.objectFormat,
            showPreview: options.showPreview,
            previewMaxLength: options.previewMaxLength,
            fallbackName: title,
        }) :
        [];
    const hasItems = items.length > 0;
    const inputHtml = `<input class="fn__none" type="file" data-psp-file-input="${escapedKey}"${
        acceptAttr ? ` accept="${escapeHtml(acceptAttr)}"` : ""
    }${options.multiple ? " multiple" : ""}${disabled ? " disabled" : ""}/>`;

    let innerHtml: string;
    if (options.layout === "block") {
        const dropzoneHtml = options.dragDrop ?
            `<button class="${c.fileDropzone}" type="button" data-psp-file-dropzone="${escapedKey}" data-psp-file-trigger="${escapedKey}"${
                disabled ? " disabled" : ""
            }><svg aria-hidden="true"><use xlink:href="#iconUpload"></use></svg><span>${
                escapeHtml(options.labels.dropHint)
            }</span></button>` :
            `<div class="${c.fileTriggerRow}">
                <button class="b3-button b3-button--outline ${c.fileTrigger}" type="button" data-psp-file-trigger="${escapedKey}"${
                    disabled ? " disabled" : ""
                }><svg class="b3-button__icon"><use xlink:href="#iconUpload"></use></svg>${escapeHtml(options.labels.choose)}</button>
                ${
                    options.clearable && !disabled ?
                        `<button class="b3-button b3-button--cancel${hasItems ? "" : " fn__none"}" type="button" data-psp-file-clear="${escapedKey}">${
                            escapeHtml(options.labels.clear)
                        }</button>` :
                        ""
                }
            </div>`;
        const listHtml = fileListHtml(c, key, items, {
            multiple: options.multiple,
            showFileSize: options.showFileSize,
            copyable: options.copyable,
            downloadable: options.downloadable,
            clearable: options.clearable,
            disabled,
            labels: options.labels,
        });
        innerHtml = `${dropzoneHtml}
        <div class="${c.fileList}${hasItems ? "" : " fn__none"}" data-psp-file-list="${escapedKey}">${listHtml}</div>`;
    } else {
        const first = items[0];
        const summaryText = first ?
            (options.showFileSize !== false && typeof first.size === "number" ?
                `${first.name} (${formatFileSize(first.size)})` :
                first.name) :
            options.labels.placeholder;
        const actionBtns: string[] = [];
        if (options.copyable) {
            actionBtns.push(
                `<button class="${c.inputActionBtn}${hasItems ? "" : " fn__none"}" type="button" data-psp-file-copy="${escapedKey}" data-psp-file-index="0" aria-label="${
                    escapeHtml(options.labels.copy)
                }" title="${escapeHtml(options.labels.copy)}"><svg aria-hidden="true"><use xlink:href="#iconCopy"></use></svg></button>`,
            );
        }
        if (options.downloadable) {
            actionBtns.push(
                `<button class="${c.inputActionBtn}${hasItems ? "" : " fn__none"}" type="button" data-psp-file-download="${escapedKey}" data-psp-file-index="0" aria-label="${
                    escapeHtml(options.labels.download)
                }" title="${escapeHtml(options.labels.download)}"><svg aria-hidden="true"><use xlink:href="#iconDownload"></use></svg></button>`,
            );
        }
        if (options.clearable && !disabled) {
            actionBtns.push(
                `<button class="${c.inputActionBtn}${hasItems ? "" : " fn__none"}" type="button" data-psp-file-clear="${escapedKey}" aria-label="${
                    escapeHtml(options.labels.clear)
                }" title="${escapeHtml(options.labels.clear)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>`,
            );
        }
        const thumbHtml = first?.imageSrc ?
            `<img class="${c.fileItemThumb}" src="${escapeHtml(first.imageSrc)}" alt="${escapeHtml(first.name)}"/>` :
            "";
        innerHtml = `<div class="${c.fileTriggerRow}">
            <span class="${c.fileSummary}${hasItems ? "" : ` ${c.filePlaceholder}`}" data-psp-file-summary="${escapedKey}">${thumbHtml}<span>${
                escapeHtml(summaryText)
            }</span></span>
            <button class="b3-button b3-button--outline ${c.fileTrigger}" type="button" data-psp-file-trigger="${escapedKey}"${
                disabled ? " disabled" : ""
            }>${escapeHtml(options.labels.choose)}</button>
            ${actionBtns.length > 0 ? `<div class="${c.inputActions}">${actionBtns.join("")}</div>` : ""}
        </div>`;
    }

    const control = `<div class="${c.file}" data-psp-file="${escapedKey}"${
        options.multiple ? ' data-psp-file-multiple="1"' : ""
    }${options.dragDrop ? ' data-psp-file-dragdrop="1"' : ""}${disabled ? ' aria-disabled="true"' : ""}>
    ${inputHtml}
    ${innerHtml}
    <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
</div>`;

    const isChild = options.isChild !== false;
    const richText = options.richText !== false;
    const extra = extraClass(options.className);
    if (options.layout === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.fileRow} ${c.fileBlock}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.fileRow}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

const statusToneClass = (c: PanelClasses, tone?: StatusTone): string => {
    switch (tone) {
        case "info":
            return c.statusToneInfo;
        case "success":
            return c.statusToneSuccess;
        case "warning":
            return c.statusToneWarning;
        case "danger":
            return c.statusToneDanger;
        default:
            return c.statusToneNeutral;
    }
};

export interface RenderedRadioOption {
    value: string;
    label: string;
    description?: string;
    badge?: string;
    icon?: string;
    iconSvg?: string;
    disabled?: boolean;
}

export const radioOptionsHtml = (
    c: PanelClasses,
    options: readonly RenderedRadioOption[],
    selected: string,
    config: {
        disabled?: boolean;
        showIndicator?: boolean;
        showDescription?: boolean;
        richText?: boolean;
    } = {},
): string => {
    const showIndicator = config.showIndicator !== false;
    const showDesc = config.showDescription !== false;
    const richText = config.richText !== false;
    return options.map((opt) => {
        const active = opt.value === selected;
        const optDisabled = Boolean(config.disabled || opt.disabled);
        const iconHtml = opt.iconSvg ?
            `<span class="${c.radioIcon}" aria-hidden="true">${opt.iconSvg}</span>` :
            (opt.icon ?
                `<svg class="${c.radioIcon}" aria-hidden="true"><use xlink:href="#${escapeHtml(opt.icon)}"></use></svg>` :
                "");
        const badgeHtml = opt.badge ?
            `<span class="${c.radioBadge}">${escapeHtml(opt.badge)}</span>` :
            "";
        const descHtml = showDesc && opt.description ?
            `<span class="${c.radioDesc} ft__on-surface${richText ? ` ${c.richText}` : ""}">${
                richText ? renderRichInline(opt.description) : escapeHtml(opt.description)
            }</span>` :
            "";
        return `<button class="${c.radioOption}${active ? ` ${c.radioOptionActive}` : ""}${
            optDisabled ? ` ${c.radioOptionDisabled}` : ""
        }" type="button" role="radio" aria-checked="${active ? "true" : "false"}" data-psp-radio-option="${
            escapeHtml(opt.value)
        }"${optDisabled ? " disabled" : ""}>
    ${showIndicator ? `<span class="${c.radioIndicator}" aria-hidden="true"></span>` : ""}
    <span class="${c.radioOptionBody}">
        <span class="${c.radioOptionHeader}">${iconHtml}<span class="${c.radioLabel}">${escapeHtml(opt.label)}</span>${badgeHtml}</span>
        ${descHtml}
    </span>
</button>`;
    }).join("");
};

export interface RadioControlOptions {
    appearance?: "card" | "list";
    direction?: "vertical" | "horizontal" | "grid";
    columns?: number;
    showIndicator?: boolean;
    showDescription?: boolean;
    allowDeselect?: boolean;
    asyncState?: AsyncOptionsState;
    statusLabel?: string;
    retryLabel?: string;
    disabled?: boolean;
    richText?: boolean;
}

export const radioControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    options: readonly RenderedRadioOption[],
    selected: string,
    config: RadioControlOptions = {},
): string => {
    const escapedKey = escapeHtml(key);
    const appearanceCls = config.appearance === "list" ? c.radioList : c.radioCard;
    const dirCls = config.direction === "horizontal" ?
        ` ${c.radioHorizontal}` :
        (config.direction === "grid" ? ` ${c.radioGrid}` : "");
    const gridStyle = config.direction === "grid" ?
        ` style="--psp-radio-cols:${config.columns ?? 2};"` :
        "";
    const body = config.asyncState === "loading" || (config.asyncState === "error" && options.length === 0) ?
        asyncOptionsStatusHtml(
            c,
            key,
            config.asyncState,
            config.statusLabel ?? "",
            config.retryLabel,
            config.disabled,
        ) :
        radioOptionsHtml(c, options, selected, {
            disabled: config.disabled,
            showIndicator: config.showIndicator,
            showDescription: config.showDescription,
            richText: config.richText,
        });
    return `<div class="${c.radio} ${appearanceCls}${dirCls}" role="radiogroup" aria-label="${escapeHtml(label)}" data-psp-radio="${escapedKey}"${
        config.allowDeselect ? ' data-psp-radio-deselect="1"' : ""
    }${config.asyncState ? ` data-psp-async-state="${config.asyncState}"` : ""}${
        config.disabled ? ' aria-disabled="true"' : ""
    }${gridStyle}>${body}</div>`;
};

export const radioRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: readonly RenderedRadioOption[],
    selected: string,
    config: RadioControlOptions & {
        description?: string;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
    } = {},
): string => {
    const escapedKey = escapeHtml(key);
    const layout = config.layout ?? "block";
    const isChild = config.isChild !== false;
    const richText = config.richText !== false;
    const extra = extraClass(config.className);
    const control = radioControlHtml(c, key, title, options, selected, config);
    if (layout === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.radioRow} ${c.radioBlock}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, config.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.radioRow}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, config.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export interface RangeControlOptions {
    min: number;
    max: number;
    step: number;
    minGap: number;
    maxGap?: number;
    pushable?: boolean;
    allowCross?: boolean;
    draggableTrack?: boolean;
    startText: string;
    endText: string;
    summaryText: string;
    minLabel: string;
    maxLabel: string;
    separator: string;
    showValue?: boolean;
    showTooltip?: boolean;
    showInputs?: boolean;
    valueMinCh?: number;
    ticks?: readonly ResolvedRangeTick[];
    disabled?: boolean;
}

export const rangeControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    value: readonly [number, number],
    options: RangeControlOptions,
): string => {
    const escapedKey = escapeHtml(key);
    const escapedLabel = escapeHtml(label);
    const [start, end] = value;
    const span = options.max - options.min;
    const startPct = span > 0 ? Math.max(0, Math.min(1, (start - options.min) / span)) : 0;
    const endPct = span > 0 ? Math.max(0, Math.min(1, (end - options.min) / span)) : 1;
    const valueMod = options.showValue === true ?
        ` ${c.rangeShowValue}` :
        (options.showValue === false ? ` ${c.rangeHideValue}` : "");
    const showTooltip = options.showTooltip !== false;
    const ticks = options.ticks ?? [];
    const ticksHtml = ticks.length > 0 ?
        `<div class="${c.rangeTicks}" aria-hidden="true">${
            ticks.map((tick) =>
                `<span class="${c.rangeTick}" style="--psp-tick-pos:${tick.progress};"><span class="${c.rangeTickMark}"></span><span class="${c.rangeTickLabel}">${escapeHtml(tick.label)}</span></span>`
            ).join("")
        }</div>` :
        "";
    const inputsHtml = options.showInputs === true ?
        `<div class="${c.rangeInputs}">
        <input class="b3-text-field ${c.rangeInputField}" type="number" data-psp-range-input="start" value="${start}" min="${options.min}" max="${options.max}" step="${options.step}" aria-label="${escapedLabel} (${escapeHtml(options.minLabel)})"${options.disabled ? " disabled" : ""}/>
        <span class="${c.rangeInputSep} ft__on-surface">${escapeHtml(options.separator.trim() || "–")}</span>
        <input class="b3-text-field ${c.rangeInputField}" type="number" data-psp-range-input="end" value="${end}" min="${options.min}" max="${options.max}" step="${options.step}" aria-label="${escapedLabel} (${escapeHtml(options.maxLabel)})"${options.disabled ? " disabled" : ""}/>
    </div>` :
        "";
    return `<div class="${c.range}${valueMod}" data-psp-range-wrap="${escapedKey}" data-psp-range-min="${options.min}" data-psp-range-max="${options.max}" data-psp-range-step="${options.step}" data-psp-range-min-gap="${options.minGap}"${
        options.maxGap !== undefined ? ` data-psp-range-max-gap="${options.maxGap}"` : ""
    }${options.pushable ? ' data-psp-range-pushable="1"' : ""}${
        options.allowCross ? ' data-psp-range-cross="1"' : ""
    }${options.draggableTrack ? ' data-psp-range-draggable-track="1"' : ""} data-psp-range-start="${start}" data-psp-range-end="${end}" style="--psp-range-start:${startPct};--psp-range-end:${endPct};"${
        options.disabled ? ' aria-disabled="true"' : ""
    }>
    <div class="${c.rangeMain}">
        <div class="${c.rangeTrackArea}">
            <div class="${c.rangeControl}" data-psp-range-control="1">
                <div class="${c.rangeTrack}" data-psp-range-track="1">
                    <div class="${c.rangeFill}${options.draggableTrack ? ` ${c.rangeFillDraggable}` : ""}" data-psp-range-fill="1"></div>
                </div>
                <div class="${c.rangeThumbRail}">
                    <div class="${c.rangeThumbPos}" data-psp-range-thumb-pos="start">
                        <button class="${c.rangeThumb}" type="button" role="slider" data-psp-range-thumb="start" aria-label="${escapedLabel} (${escapeHtml(options.minLabel)})" aria-valuemin="${options.min}" aria-valuemax="${options.max}" aria-valuenow="${start}" aria-valuetext="${escapeHtml(options.startText)}"${
        options.disabled ? " disabled" : ""
    }>${showTooltip ? `<span class="${c.rangeThumbTooltip}" data-psp-range-tooltip="start">${escapeHtml(options.startText)}</span>` : ""}</button>
                    </div>
                    <div class="${c.rangeThumbPos}" data-psp-range-thumb-pos="end">
                        <button class="${c.rangeThumb}" type="button" role="slider" data-psp-range-thumb="end" aria-label="${escapedLabel} (${escapeHtml(options.maxLabel)})" aria-valuemin="${options.min}" aria-valuemax="${options.max}" aria-valuenow="${end}" aria-valuetext="${escapeHtml(options.endText)}"${
        options.disabled ? " disabled" : ""
    }>${showTooltip ? `<span class="${c.rangeThumbTooltip}" data-psp-range-tooltip="end">${escapeHtml(options.endText)}</span>` : ""}</button>
                    </div>
                </div>
            </div>
            ${ticksHtml}
        </div>
        <output class="${c.rangeValue} ft__on-surface" data-psp-range-value="${escapedKey}"${
        options.valueMinCh ? ` style="min-width:${options.valueMinCh}ch;"` : ""
    }>${escapeHtml(options.summaryText)}</output>
    </div>
    ${inputsHtml}
</div>`;
};

export const rangeRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: readonly [number, number],
    options: RangeControlOptions & {
        description?: string;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const hasExtras = options.showInputs === true || (options.ticks !== undefined && options.ticks.length > 0);
    const layout = options.layout ?? (hasExtras ? "block" : "row");
    const isChild = options.isChild !== false;
    const richText = options.richText !== false;
    const extra = extraClass(options.className);
    const control = rangeControlHtml(c, key, title, value, options);
    if (layout === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.rangeRow} ${c.rangeBlock}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.rangeRow}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export const headingRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: {
        description?: string;
        level?: 1 | 2 | 3;
        icon?: string;
        iconSvg?: string;
        badge?: string;
        badgeTone?: StatusTone;
        align?: "left" | "center" | "right";
        divider?: boolean;
        compact?: boolean;
        actionsHtml?: string;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const escapedKey = escapeHtml(key);
    const levelCls = options.level === 1 ? c.headingLevel1 : (options.level === 3 ? c.headingLevel3 : c.headingLevel2);
    const alignCls = options.align === "center" ?
        ` ${c.headingAlignCenter}` :
        (options.align === "right" ? ` ${c.headingAlignRight}` : "");
    const iconHtml = options.iconSvg ?
        `<span class="${c.headingIcon}" aria-hidden="true">${options.iconSvg}</span>` :
        (options.icon ?
            `<svg class="${c.headingIcon}" aria-hidden="true"><use xlink:href="#${escapeHtml(options.icon)}"></use></svg>` :
            "");
    const badgeHtml = options.badge ?
        `<span class="${c.headingBadge} ${statusToneClass(c, options.badgeTone)}">${escapeHtml(options.badge)}</span>` :
        "";
    const actionsHtml = options.actionsHtml ?
        `<div class="${c.headingActions}">${options.actionsHtml}</div>` :
        "";
    const richText = options.richText !== false;
    const descHtml = options.description ?
        `<div class="${c.headingDesc} ft__on-surface${richText ? ` ${c.richText}` : ""}">${
            richText ? renderRichInline(options.description) : escapeHtml(options.description)
        }</div>` :
        "";
    const dividerHtml = options.divider !== false ?
        `<div class="${c.headingDivider}" aria-hidden="true"></div>` :
        "";
    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.headingRow}${
        options.compact ? ` ${c.headingCompact}` : ""
    }${extraClass(options.className)}" data-psp-row="${escapedKey}" data-psp-heading="${escapedKey}">
    <div class="${c.heading} ${levelCls}${alignCls}">
        <div class="${c.headingHeader}">
            <div class="${c.headingTitleWrap}">${iconHtml}<span class="${c.headingTitle}">${escapeHtml(title)}</span>${badgeHtml}</div>
            ${actionsHtml}
        </div>
        ${descHtml}
        ${dividerHtml}
    </div>
</div>`;
};

export const dividerRowHtml = (
    c: PanelClasses,
    key: string,
    options: {
        label?: string;
        labelAlign?: "left" | "center" | "right";
        variant?: "solid" | "dashed" | "dotted";
        spacing?: "compact" | "normal" | "relaxed";
        inset?: boolean;
        isChild?: boolean;
        className?: string;
    } = {},
): string => {
    const escapedKey = escapeHtml(key);
    const spacingCls = options.spacing === "compact" ?
        ` ${c.dividerCompact}` :
        (options.spacing === "relaxed" ? ` ${c.dividerRelaxed}` : "");
    const insetCls = options.inset ? ` ${c.dividerInset}` : "";
    const variantCls = options.variant === "dashed" ?
        ` ${c.dividerDashed}` :
        (options.variant === "dotted" ? ` ${c.dividerDotted}` : "");
    const label = options.label?.trim() ?? "";
    const align = options.labelAlign ?? "center";
    let inner: string;
    if (!label) {
        inner = `<span class="${c.dividerLine}"></span>`;
    } else if (align === "left") {
        inner = `<span class="${c.dividerLine}" style="flex:0 0 12px;"></span><span class="${c.dividerLabel}">${
            escapeHtml(label)
        }</span><span class="${c.dividerLine}"></span>`;
    } else if (align === "right") {
        inner = `<span class="${c.dividerLine}"></span><span class="${c.dividerLabel}">${
            escapeHtml(label)
        }</span><span class="${c.dividerLine}" style="flex:0 0 12px;"></span>`;
    } else {
        inner = `<span class="${c.dividerLine}"></span><span class="${c.dividerLabel}">${
            escapeHtml(label)
        }</span><span class="${c.dividerLine}"></span>`;
    }
    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.dividerRow}${spacingCls}${insetCls}${
        extraClass(options.className)
    }" data-psp-row="${escapedKey}" data-psp-divider="${escapedKey}" role="separator"${
        label ? ` aria-label="${escapeHtml(label)}"` : ""
    }>
    <div class="${c.divider}${variantCls}">${inner}</div>
</div>`;
};

export interface StatusRenderOptions {
    value: string;
    detail?: string;
    tone?: StatusTone;
    badge?: string;
    showDot?: boolean;
    pulse?: boolean;
    progress?: number;
    progressMax?: number;
    progressText?: string;
    showProgressText?: boolean;
    indeterminate?: boolean;
    monospace?: boolean;
    copyable?: boolean;
    copyText?: string;
    copyLabel?: string;
    refreshable?: boolean;
    refreshLabel?: string;
    actionsHtml?: string;
    loading?: boolean;
    disabled?: boolean;
}

export const statusContentHtml = (
    c: PanelClasses,
    key: string,
    options: StatusRenderOptions,
): string => {
    const escapedKey = escapeHtml(key);
    const toneCls = statusToneClass(c, options.tone);
    const showDot = options.showDot !== false;
    const dotHtml = showDot ?
        `<span class="${c.statusDot}${options.pulse || options.loading ? ` ${c.statusDotPulse}` : ""}" aria-hidden="true"></span>` :
        "";
    const valueHtml = options.value ?
        `<span class="${c.statusValue}${options.monospace ? ` ${c.inputMonospace}` : ""}" data-psp-status-value="${escapedKey}">${
            escapeHtml(options.value)
        }</span>` :
        "";
    const badgeHtml = options.badge ?
        `<span class="${c.statusBadge}">${escapeHtml(options.badge)}</span>` :
        "";
    const copyPayload = options.copyText ?? options.value;
    const utilityBtns: string[] = [];
    if (options.copyable && copyPayload) {
        utilityBtns.push(
            `<button class="${c.inputActionBtn} ${c.statusActionBtn}" type="button" data-psp-status-copy="${escapedKey}" data-psp-status-copy-text="${
                escapeHtml(copyPayload)
            }" aria-label="${escapeHtml(options.copyLabel ?? "")}" title="${
                escapeHtml(options.copyLabel ?? "")
            }"${options.disabled ? " disabled" : ""}>${COPY_SVG}</button>`,
        );
    }
    if (options.refreshable) {
        utilityBtns.push(
            `<button class="${c.inputActionBtn} ${c.statusActionBtn}" type="button" data-psp-status-refresh="${escapedKey}" aria-label="${
                escapeHtml(options.refreshLabel ?? "")
            }" title="${escapeHtml(options.refreshLabel ?? "")}"${
                options.disabled || options.loading ? " disabled" : ""
            }><svg aria-hidden="true"><use xlink:href="#iconRefresh"></use></svg></button>`,
        );
    }
    const actionsRow = utilityBtns.length > 0 || options.actionsHtml ?
        `<div class="${c.statusActions}">${utilityBtns.join("")}${options.actionsHtml ?? ""}</div>` :
        "";
    const detailHtml = options.detail ?
        `<div class="${c.statusDetail} ft__on-surface">${escapeHtml(options.detail)}</div>` :
        "";
    let progressHtml = "";
    const hasProgress = options.indeterminate === true ||
        (typeof options.progress === "number" && Number.isFinite(options.progress));
    if (hasProgress) {
        const max = typeof options.progressMax === "number" && Number.isFinite(options.progressMax) && options.progressMax > 0 ?
            options.progressMax :
            100;
        const clamped = typeof options.progress === "number" && Number.isFinite(options.progress) ?
            Math.max(0, Math.min(max, options.progress)) :
            0;
        const pct = Math.round((clamped / max) * 100);
        const label = options.progressText ?? (options.indeterminate ? "" : `${pct}%`);
        progressHtml = `<div class="${c.statusProgressWrap}">
            <div class="${c.statusProgressBar}" role="progressbar" aria-valuemin="0" aria-valuemax="${max}"${
            options.indeterminate ? "" : ` aria-valuenow="${clamped}"`
        }><div class="${c.statusProgressFill}${options.indeterminate ? ` ${c.statusProgressIndeterminate}` : ""}"${
            options.indeterminate ? "" : ` style="width:${pct}%;"`
        }></div></div>
            ${
            options.showProgressText !== false && label ?
                `<span class="${c.statusProgressText} ft__on-surface">${escapeHtml(label)}</span>` :
                ""
        }
        </div>`;
    }
    return `<div class="${c.status} ${toneCls}" data-psp-status="${escapedKey}"${
        options.disabled ? ' aria-disabled="true"' : ""
    }>
    <div class="${c.statusHeader}">${dotHtml}${valueHtml}${badgeHtml}${actionsRow}</div>
    ${detailHtml}
    ${progressHtml}
</div>`;
};

export const statusRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    options: StatusRenderOptions & {
        description?: string;
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    },
): string => {
    const escapedKey = escapeHtml(key);
    const hasProgress = options.indeterminate === true ||
        (typeof options.progress === "number" && Number.isFinite(options.progress));
    const layout = options.layout ?? (hasProgress || options.detail || options.actionsHtml ? "block" : "row");
    const isChild = options.isChild !== false;
    const richText = options.richText !== false;
    const extra = extraClass(options.className);
    const content = statusContentHtml(c, key, options);
    if (layout === "block") {
        return `<div class="b3-label config-item${childCls(c, isChild)} ${c.statusRow} ${c.statusBlock}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    ${content}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, isChild)} ${c.statusRow}${extra}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, richText)}
    <span class="fn__space"></span>
    ${content}
</div>`;
};
