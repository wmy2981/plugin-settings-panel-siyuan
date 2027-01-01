/**
 * 设置面板全局搜索纯逻辑：查询解析、同字段多语言匹配域、命中计算与安全高亮分段。
 */

/** 一个逻辑字段的匹配域（同一字段的若干多语言版本）。 */
export type SearchField = readonly string[];

export interface SearchRecord {
    id: string;
    fields: SearchField[];
}

export interface SearchIndex {
    categories: Record<string, SearchField>;
    items: SearchRecord[];
}

export interface SearchHits {
    categories: Set<string>;
    items: Set<string>;
}

export interface HighlightSegment {
    text: string;
    hit: boolean;
}

const DOMAIN_SEPARATOR = "\u0000";

/** 解析搜索词：去首尾空白、按空白拆词、转小写。 */
export const parseQuery = (raw: string): string[] =>
    raw.trim()
        .split(/\s+/)
        .filter((keyword) => keyword !== "")
        .map((keyword) => keyword.toLowerCase());

/** 将同一字段的若干多语言版本去重拼为匹配域。 */
export const fieldOf = (...variants: (string | undefined | null)[]): SearchField => {
    const seen = new Set<string>();
    const field: string[] = [];
    for (const variant of variants) {
        if (typeof variant !== "string") {
            continue;
        }
        const text = variant.trim();
        if (text === "" || seen.has(text)) {
            continue;
        }
        seen.add(text);
        field.push(text);
    }
    return field;
};

/** 所有关键词均需命中同一个字段的匹配域（英文忽略大小写、连续子串、顺序不限）。 */
export const matchField = (field: SearchField, keywords: readonly string[]): boolean => {
    if (field.length === 0 || keywords.length === 0) {
        return false;
    }
    const domain = field.map((text) => text.toLowerCase()).join(DOMAIN_SEPARATOR);
    return keywords.every((keyword) => domain.includes(keyword));
};

/** 按索引与关键词计算命中的分类集合与条目集合。 */
export const matchIndex = (index: SearchIndex, keywords: readonly string[]): SearchHits => {
    const hits: SearchHits = {categories: new Set(), items: new Set()};
    if (keywords.length === 0) {
        return hits;
    }
    for (const category of Object.keys(index.categories)) {
        if (matchField(index.categories[category], keywords)) {
            hits.categories.add(category);
        }
    }
    for (const record of index.items) {
        if (record.fields.some((field) => matchField(field, keywords))) {
            hits.items.add(record.id);
        }
    }
    return hits;
};

/** 把原文按命中区间切成安全分段（合并重叠/相邻命中，保留原文大小写）。 */
export const highlightSegments = (text: string, keywords: readonly string[]): HighlightSegment[] => {
    const haystack = text.toLowerCase();
    const ranges: {start: number; end: number;}[] = [];
    for (const keyword of keywords) {
        if (keyword === "") {
            continue;
        }
        let index = haystack.indexOf(keyword);
        while (index >= 0) {
            ranges.push({start: index, end: index + keyword.length});
            index = haystack.indexOf(keyword, index + keyword.length);
        }
    }
    if (ranges.length === 0) {
        return [{text, hit: false}];
    }
    ranges.sort((left, right) => left.start - right.start);
    const merged: {start: number; end: number;}[] = [];
    for (const range of ranges) {
        const last = merged[merged.length - 1];
        if (last && range.start <= last.end) {
            last.end = Math.max(last.end, range.end);
            continue;
        }
        merged.push({...range});
    }
    const segments: HighlightSegment[] = [];
    let cursor = 0;
    for (const range of merged) {
        const start = Math.max(0, Math.min(range.start, text.length));
        const end = Math.max(start, Math.min(range.end, text.length));
        if (start > cursor) {
            segments.push({text: text.slice(cursor, start), hit: false});
        }
        if (end > start) {
            segments.push({text: text.slice(start, end), hit: true});
        }
        cursor = Math.max(cursor, end);
    }
    if (cursor < text.length) {
        segments.push({text: text.slice(cursor), hit: false});
    }
    return segments;
};
