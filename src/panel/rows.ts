/**
 * 面板行与页的 HTML 标记及 DOM 分组/收尾重算。
 */
import type {PanelClasses} from "./classes";
import {escapeHtml} from "./html";

const BIND_SEPARATOR = "::";

export const bindKey = (itemId: string, key: string): string => `${itemId}${BIND_SEPARATOR}${key}`;

/** 转义属性选择器内的动态字符串，防止特殊字符（如 `"`、`\`、`]`）引发 `querySelector` SyntaxError。 */
export const escapeAttrValue = (value: string): string => {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
        return CSS.escape(value);
    }
    return value.replace(/["\\]/g, "\\$&");
};

export const parseBindKey = (value: string): [string, string] => {
    const index = value.indexOf(BIND_SEPARATOR);
    return index < 0 ?
        [value, ""] :
        [value.slice(0, index), value.slice(index + BIND_SEPARATOR.length)];
};

export const LAST_ROW_CLASS = "config-item--last-visible";
export const ROW_ITEM_ATTR = "data-psp-item";
export const UNAVAILABLE_ATTR = "data-psp-unavailable";
export const UNAVAILABLE_PANE_ID = "__unavailable";
export const SINGLE_PAGE_PANE_ID = "__all";

const isRowClass = (classes: string): boolean => classes.split(/\s+/).includes("config-item");

export const markLastRow = (rowsHtml: string, c: PanelClasses): string => {
    const pattern = /class="([^"]*)"/g;
    let index = -1;
    let match = pattern.exec(rowsHtml);
    while (match) {
        const tokens = match[1].split(/\s+/);
        if (tokens.includes("config-item") && !tokens.includes("fn__none") && !tokens.includes(c.collapsedChild)) {
            index = match.index;
        }
        match = pattern.exec(rowsHtml);
    }
    if (index < 0) {
        return rowsHtml;
    }
    const head = rowsHtml.slice(0, index + 'class="'.length);
    const tail = rowsHtml.slice(index + 'class="'.length);
    return `${head}${LAST_ROW_CLASS} ${tail}`;
};

export const tagRows = (rowsHtml: string, itemId: string, extraClassName?: string): string => {
    const trimmed = extraClassName?.trim();
    const extra = trimmed ? ` ${escapeHtml(trimmed)}` : "";
    return rowsHtml.replace(
        /class="([^"]*)"/g,
        (whole: string, classes: string) =>
            isRowClass(classes) ?
                `class="${classes}${extra}" ${ROW_ITEM_ATTR}="${escapeHtml(itemId)}"` :
                whole,
    );
};

export const markUnavailableRows = (rowsHtml: string, c: PanelClasses, hidden = false): string =>
    rowsHtml.replace(
        /class="([^"]*)"/g,
        (whole: string, classes: string) =>
            isRowClass(classes) ?
                `${
                    whole.replace(classes, `${hidden ? "fn__none " : ""}${c.unavailable} ${classes}`)
                } ${UNAVAILABLE_ATTR}="1"` :
                whole,
    );

export const markCollapsedChildRows = (rowsHtml: string, c: PanelClasses): string =>
    rowsHtml.replace(
        /class="([^"]*)"/g,
        (whole: string, classes: string) =>
            isRowClass(classes) ? whole.replace(classes, `${c.collapsedChild} ${classes}`) : whole,
    );

export const itemRowsCache = new WeakMap<HTMLElement, Map<string, HTMLElement[]>>();

export const rowsByItem = (pane: HTMLElement): Map<string, HTMLElement[]> => {
    const cached = itemRowsCache.get(pane);
    if (cached) {
        return cached;
    }
    const items = new Map<string, HTMLElement[]>();
    pane.querySelectorAll<HTMLElement>(".config-item").forEach((row) => {
        const id = row.dataset.pspItem;
        if (!id) {
            return;
        }
        const rows = items.get(id);
        if (rows) {
            rows.push(row);
            return;
        }
        items.set(id, [row]);
    });
    itemRowsCache.set(pane, items);
    return items;
};

export const refreshLastRow = (pane: HTMLElement, c: PanelClasses): void => {
    const container = pane.querySelector<HTMLElement>(".config-items");
    if (!container) {
        return;
    }
    const prev = container.querySelector<HTMLElement>(`.${LAST_ROW_CLASS}`);
    const children = container.children;
    let next: HTMLElement | undefined;
    for (let i = children.length - 1; i >= 0; i -= 1) {
        const el = children[i] as HTMLElement;
        if (
            el.classList.contains("config-item") &&
            !el.classList.contains("fn__none") &&
            !el.classList.contains(c.collapsedChild)
        ) {
            next = el;
            break;
        }
    }
    if (prev === next) {
        return;
    }
    prev?.classList.remove(LAST_ROW_CLASS);
    next?.classList.add(LAST_ROW_CLASS);
};

export const refreshItemChildMarks = (rows: readonly HTMLElement[], c: PanelClasses): void => {
    let last: HTMLElement | undefined;
    for (const row of rows) {
        if (!row.classList.contains(c.child)) {
            continue;
        }
        if (row.classList.contains(c.lastChild)) {
            row.classList.remove(c.lastChild);
        }
        if (!row.classList.contains("fn__none") && !row.classList.contains(c.collapsedChild)) {
            last = row;
        }
    }
    last?.classList.add(c.lastChild);
};

export const refreshChildMarks = (items: Map<string, HTMLElement[]>, c: PanelClasses): void => {
    items.forEach((rows) => refreshItemChildMarks(rows, c));
};
