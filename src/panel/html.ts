/**
 * 思源原生风格的面板 HTML 基元构造器（支持分组主行/缩进子行与独立顶层行）。
 */
import {
    highlightCodeHtml,
    type NormalizedTextareaHighlight,
} from "../core/highlight";
import {
    escapeHtml,
    isSafeImageSrc,
    renderRichBlock,
    renderRichInline,
} from "../core/rich-text";
import type {SliderAppearance} from "../types";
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

export const searchBoxHtml = (c: PanelClasses, placeholder: string, clearLabel: string): string =>
    `<div class="${c.search}">
    <div class="${c.searchField}">
        <input class="b3-text-field" type="text" data-psp-search="1" role="searchbox"
        autocomplete="off" spellcheck="false" placeholder="${escapeHtml(placeholder)}" aria-label="${
        escapeHtml(placeholder)
    }"/>
        <button class="${c.searchClear} fn__none" type="button" data-psp-search-clear="1"
        aria-label="${escapeHtml(clearLabel)}" title="${escapeHtml(clearLabel)}">
            <svg><use xlink:href="#iconClose"></use></svg>
        </button>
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

export const selectControlHtml = (
    key: string,
    options: {value: string; label: string;}[],
    current: string,
    disabled = false,
): string =>
    `<select class="b3-select fn__flex-center fn__size200" data-psp-select="${escapeHtml(key)}"${
        disabled ? " disabled" : ""
    }>
    ${
        options.map((option) =>
            `<option value="${escapeHtml(option.value)}"${option.value === current ? " selected" : ""}>${
                escapeHtml(option.label)
            }</option>`
        ).join("")
    }
    </select>`;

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
    return `<div class="${c.segmented}" data-psp-segmented="${escapeHtml(key)}" role="radiogroup" aria-label="${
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
        layout?: "row" | "block";
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const control = segmentedControlHtml(c, key, title, options, current, rowOptions.disabled);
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

const CHIP_CHECK_SVG =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.2 8.4L6.5 11.6L12.8 4.8"/></svg>';

export const chipsControlHtml = (
    c: PanelClasses,
    key: string,
    label: string,
    options: readonly RenderedChipOption[],
    selected: readonly string[],
    controlOptions: {
        disabled?: boolean;
        showCheckIcon?: boolean;
    } = {},
): string => {
    const selectedSet = new Set(selected);
    const disabled = controlOptions.disabled === true;
    const showCheck = controlOptions.showCheckIcon !== false;
    const itemsHtml = options.map((option) => {
        const active = selectedSet.has(option.value);
        const checkHtml = showCheck ?
            `<span class="${c.chipCheck}" aria-hidden="true">${CHIP_CHECK_SVG}</span>` :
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
        }"${disabled ? " disabled" : ""}>${checkHtml}${iconHtml}<span class="${c.chipLabel}">${
            escapeHtml(option.label)
        }</span></button>`;
    }).join("");
    return `<div class="b3-chips ${c.chips}" data-psp-chips="${escapeHtml(key)}" role="group" aria-label="${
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
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const control = chipsControlHtml(c, key, title, options, selected, {
        disabled: rowOptions.disabled,
        showCheckIcon: rowOptions.showCheckIcon,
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
    const hasMatch = options.some((option) => option.value === current);
    const itemsHtml = options.map((option, index) => {
        const active = option.value === current || (!hasMatch && index === 0);
        return `<button class="${c.wheelOption}${active ? ` ${c.wheelOptionActive}` : ""}" type="button" role="option" data-psp-wheel-option="${
            escapeHtml(option.value)
        }" aria-selected="${active ? "true" : "false"}" tabindex="-1"${disabled ? " disabled" : ""}><span class="${c.wheelLabel}">${
            escapeHtml(option.label)
        }</span></button>`;
    }).join("");

    return `<div class="${c.wheel}" data-psp-wheel="${escapeHtml(key)}" data-psp-wheel-item-height="${itemHeight}" data-psp-wheel-visible="${visibleItems}" style="--psp-wheel-item-height:${itemHeight}px;--psp-wheel-visible:${visibleItems};" role="listbox" tabindex="${
        disabled ? "-1" : "0"
    }" aria-label="${escapeHtml(label)}"${disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.wheelHighlight}" aria-hidden="true"></div>
    <div class="${c.wheelViewport}" data-psp-wheel-viewport="1">
        <div class="${c.wheelList}">${itemsHtml}</div>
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
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const control = wheelControlHtml(c, key, title, options, current, {
        visibleItems: rowOptions.visibleItems,
        itemHeight: rowOptions.itemHeight,
        disabled: rowOptions.disabled,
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
    const clearBtn = options.required ?
        "" :
        `<button class="${c.dateClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-date-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel)
        }" title="${escapeHtml(options.clearLabel)}"${options.disabled ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>`;
    return `<div class="${c.date} fn__flex-center fn__size200" data-psp-date-wrap="${escapedKey}" data-psp-date-mode="${
        escapeHtml(options.mode)
    }" data-psp-date-value="${escapeHtml(value)}"${options.disabled ? ' aria-disabled="true"' : ""}>
    <button class="${c.dateTrigger}" type="button" data-psp-date-trigger="${escapedKey}" aria-label="${escapedLabel}"${
        options.disabled ? " disabled" : ""
    }>
        <svg class="${c.dateIcon}" aria-hidden="true"><use xlink:href="#${icon}"></use></svg>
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
    allowClear?: boolean;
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
    const swatchStyle = isEmpty ? "" : ` style="background-color:${escapeHtml(value)}"`;
    const clearBtn = options.allowClear ?
        `<button class="${c.colorClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-color-clear="${escapedKey}" aria-label="${
            escapeHtml(options.clearLabel)
        }" title="${escapeHtml(options.clearLabel)}"${options.disabled ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";
    const presetsHtml = options.presets && options.presets.length > 0 ?
        `<div class="${c.colorPresets}" role="group" aria-label="${escapedLabel}">${
            options.presets.map((preset) => {
                const active = preset === value;
                return `<button class="${c.colorPreset}${active ? ` ${c.colorPresetActive}` : ""}" type="button" data-psp-color-preset="${
                    escapeHtml(preset)
                }" style="background-color:${escapeHtml(preset)}" title="${escapeHtml(preset)}" aria-label="${
                    escapeHtml(preset)
                }" aria-pressed="${active ? "true" : "false"}"${options.disabled ? " disabled" : ""}></button>`;
            }).join("")
        }</div>` :
        "";
    return `<div class="${c.color} fn__flex-center" data-psp-color-wrap="${escapedKey}" data-psp-color-value="${
        escapeHtml(value)
    }"${options.disabled ? ' aria-disabled="true"' : ""}>
    ${presetsHtml}
    <div class="fn__size200" data-psp-color-field="1">
        <button class="${c.colorTrigger}" type="button" data-psp-color-trigger="${escapedKey}" aria-label="${escapedLabel}"${
        options.disabled ? " disabled" : ""
    }>
            <span class="${c.colorSwatch}${isEmpty ? ` ${c.colorSwatchEmpty}` : ""}" data-psp-color-swatch="${escapedKey}"${swatchStyle}></span>
            <span class="${c.colorCode}${isEmpty ? ` ${c.datePlaceholder}` : ""}" data-psp-color-code="${escapedKey}">${
        escapeHtml(isEmpty ? options.placeholder : value)
    }</span>
        </button>
        ${clearBtn}
    </div>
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
    }" data-psp-carousel-selectable="${options.selectable ? "1" : "0"}"${autoplayAttr} role="region" aria-roledescription="carousel" aria-label="${escapedLabel}" tabindex="${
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
    options: {value: string; label: string;}[],
    current: string,
    description?: string,
    disabled = false,
    isChild = true,
    className?: string,
    richText = true,
): string =>
    `<div class="fn__flex b3-label config-item${childCls(c, isChild)}${extraClass(className)}" data-psp-row="${escapeHtml(key)}">
    ${mainHtml(c, title, description, richText)}
    <span class="fn__space"></span>
    ${selectControlHtml(key, options, current, disabled)}
</div>`;

export interface SliderControlOptions {
    min: number;
    max: number;
    step: number;
    valueText: string;
    disabled?: boolean;
    showValue?: boolean;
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
    return `<div class="${c.slider}${valueMod}${nativeMod} fn__size200 fn__flex-center" data-psp-slider-wrap="${escapedKey}" data-psp-slider-appearance="${appearance}"${progressStyle}${
        options.disabled ? ' aria-disabled="true"' : ""
    }>
    <div class="${c.sliderControl} b3-tooltips b3-tooltips__n" aria-label="${escapedValueText}">${smoothVisual}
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

    return `<div class="${c.stepper} fn__flex-center fn__size200" data-psp-stepper-wrap="${escapedKey}" role="group" aria-label="${escapedLabel}"${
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
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string => {
    const input = `<input class="b3-text-field ${options.unit ? "fn__flex-1" : "fn__flex-center fn__size200"}"
    type="number" data-psp-number="${escapeHtml(key)}" value="${value}"
    min="${typeof options.min === "number" ? options.min : ""}"
    max="${typeof options.max === "number" ? options.max : ""}"
    step="${typeof options.step === "number" ? options.step : ""}"${options.disabled ? " disabled" : ""}/>`;
    const control = options.unit ?
        `<div class="fn__size200 fn__flex-center fn__flex config-item__number">${input}<span class="fn__space"></span><span class="config-item__unit ft__on-surface">${
            escapeHtml(options.unit)
        }</span></div>` :
        input;
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)}${extraClass(options.className)}" data-psp-row="${
        escapeHtml(key)
    }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

export const textRowHtml = (
    c: PanelClasses,
    key: string,
    title: string,
    value: string,
    options: {
        placeholder?: string;
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        className?: string;
        richText?: boolean;
    } = {},
): string =>
    `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)}${extraClass(options.className)}" data-psp-row="${
        escapeHtml(key)
    }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    <input class="b3-text-field fn__flex-center fn__size200" type="text" data-psp-text="${escapeHtml(key)}"
    spellcheck="false" value="${escapeHtml(value)}"${
        options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : ""
    }${options.disabled ? " disabled" : ""}/>
</div>`;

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
    const hl = options.highlight;

    if (!hl) {
        return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.textareaRow}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <textarea class="b3-text-field fn__block ${c.textarea}" data-psp-textarea="${escapedKey}"
    rows="${rows}" spellcheck="false"${placeholderAttr}${disabledAttr}>${escapeHtml(value)}</textarea>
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
        c.codeEditor,
        initial.highlighted ? "hljs" : c.codeEditorPlain,
        hl.wrap ? c.codeEditorWrap : "",
        options.disabled ? c.codeEditorDisabled : "",
    ].filter(Boolean).join(" ");

    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.textareaRow}${extraClass(options.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <div class="${editorClasses}" data-psp-code-editor="${escapedKey}" data-psp-code-lang="${
        escapeHtml(hl.language)
    }" data-psp-code-wrap="${hl.wrap ? "1" : "0"}" data-psp-code-max-length="${hl.maxLength}" data-psp-code-tab-size="${
        hl.tabSize
    }" style="--psp-code-tab-size:${hl.tabSize};"${options.disabled ? ' aria-disabled="true"' : ""}>
        <pre class="${c.codeBackdrop}" data-psp-code-backdrop="1" aria-hidden="true"><code class="hljs ${c.codeContent}">${codeHtml}</code></pre>
        <textarea class="b3-text-field fn__block ${c.textarea} ${c.codeInput}" data-psp-textarea="${escapedKey}"
        rows="${rows}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="${
            hl.wrap ? "soft" : "off"
        }"${placeholderAttr}${disabledAttr}>${escapeHtml(value)}</textarea>
    </div>
</div>`;
};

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
): string =>
    `<div class="b3-label config-item ${c.note}${childCls(c, isChild)}${extraClass(className)}" data-psp-row="${escapeHtml(key)}">
    <div class="${c.noteBody}${richText ? ` ${c.richText}` : ""}">${bodyHtml}</div>${
        actionsHtml ? `<div class="${c.noteActions}">${actionsHtml}</div>` : ""
    }
</div>`;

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
