/**
 * P0 列表类控件（`checkbox-group`、`sortable-list`、`object-list`）纯逻辑与持久化归一化工具。
 */
import type {
    CheckboxGroupOption,
    ObjectListFieldSchema,
    ObjectListRecord,
    SettingField,
    SortableListEntry,
    SortableListOption,
} from "../types";
import {normalizeDurationValue} from "./duration";

export type CheckboxGroupField = Extract<SettingField, {kind: "checkbox-group";}>;
export type SortableListField = Extract<SettingField, {kind: "sortable-list";}>;
export type ObjectListField = Extract<SettingField, {kind: "object-list";}>;

// ------------------------------------------------------------ checkbox-group

/** 解析多选框组的批处理动作列表。 */
export const resolveCheckboxBatchActions = (
    batchActions: CheckboxGroupField["batchActions"],
): ("all" | "clear" | "invert")[] => {
    if (batchActions === true) {
        return ["all", "clear", "invert"];
    }
    if (!Array.isArray(batchActions)) {
        return [];
    }
    const out: ("all" | "clear" | "invert")[] = [];
    for (const act of batchActions) {
        if ((act === "all" || act === "clear" || act === "invert") && !out.includes(act)) {
            out.push(act);
        }
    }
    return out;
};

/** 归一化多选框组网格列数（`1..4`，默认 `2`）。 */
export const resolveCheckboxGroupColumns = (columns?: number): number => {
    if (typeof columns !== "number" || !Number.isFinite(columns)) {
        return 2;
    }
    return Math.max(1, Math.min(4, Math.floor(columns)));
};

/** 归一化多选框组持久化值（去重、裁剪超限、可选静态选项校验）。 */
export const normalizeCheckboxGroupValue = (
    raw: unknown,
    field: Pick<CheckboxGroupField, "default" | "options" | "optionsProvider" | "max">,
): {value: string[]; valid: boolean;} => {
    const allowed = field.options && !field.optionsProvider ?
        new Set(field.options.map((opt) => opt.value)) :
        undefined;
    const max = typeof field.max === "number" && Number.isFinite(field.max) && field.max >= 0 ?
        Math.floor(field.max) :
        undefined;

    const sanitize = (input: readonly unknown[]): string[] => {
        const out: string[] = [];
        const seen = new Set<string>();
        for (const entry of input) {
            if (typeof entry !== "string") {
                continue;
            }
            if (seen.has(entry)) {
                continue;
            }
            if (allowed && !allowed.has(entry)) {
                continue;
            }
            if (max !== undefined && out.length >= max) {
                break;
            }
            seen.add(entry);
            out.push(entry);
        }
        return out;
    };

    const fallback = sanitize(Array.isArray(field.default) ? field.default : []);
    if (!Array.isArray(raw) || !raw.every((item) => typeof item === "string")) {
        return {value: fallback, valid: false};
    }
    return {value: sanitize(raw), valid: true};
};

/** 过滤 `checkbox-group` 选项（支持匹配 `label`、`value`、`code`、`description`、`badge`）。 */
export const matchesCheckboxGroupQuery = (
    option: CheckboxGroupOption,
    query: string,
    translate: (key: string) => string,
): boolean => {
    const clean = query.trim().toLowerCase();
    if (!clean) {
        return true;
    }
    const tokens = clean.split(/\s+/).filter(Boolean);
    const haystack = [
        option.value,
        option.label,
        translate(option.label),
        option.code ?? "",
        option.description ?? "",
        option.description ? translate(option.description) : "",
        option.badge ?? "",
        option.badge ? translate(option.badge) : "",
    ]
        .join(" ")
        .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
};

// ------------------------------------------------------------ sortable-list

/** 判定可排序勾选列表是否使用纯 `string[]` 持久化格式。 */
export const isSortableListIdsFormat = (
    field: Pick<SortableListField, "valueFormat" | "default">,
): boolean => {
    if (field.valueFormat === "ids") {
        return true;
    }
    if (field.valueFormat === "objects") {
        return false;
    }
    if (Array.isArray(field.default) && field.default.length > 0) {
        return typeof field.default[0] === "string";
    }
    return false;
};

/** 将 `sortable-list` 存储值与候选 `options` 合并为完整有序条目列表。 */
export const resolveSortableListEntries = (
    raw: unknown,
    options: readonly SortableListOption[],
    field: Pick<SortableListField, "default" | "valueFormat" | "checkable" | "keepUnknown" | "maxEnabled">,
): SortableListEntry[] => {
    const idsMode = isSortableListIdsFormat(field);
    const checkable = field.checkable !== false;
    const keepUnknown = field.keepUnknown === true;
    const optionMap = new Map(options.map((opt) => [opt.id, opt]));

    const parseRawEntries = (input: unknown): SortableListEntry[] | undefined => {
        if (!Array.isArray(input)) {
            return undefined;
        }
        const entries: SortableListEntry[] = [];
        const seen = new Set<string>();
        for (const item of input) {
            if (typeof item === "string") {
                const id = item.trim();
                if (!id || seen.has(id)) {
                    continue;
                }
                seen.add(id);
                entries.push({id, enabled: true});
            } else if (typeof item === "object" && item !== null && typeof (item as SortableListEntry).id === "string") {
                const id = (item as SortableListEntry).id.trim();
                if (!id || seen.has(id)) {
                    continue;
                }
                seen.add(id);
                entries.push({id, enabled: (item as SortableListEntry).enabled !== false});
            }
        }
        return entries;
    };

    const parsed = parseRawEntries(raw) ?? parseRawEntries(field.default) ?? [];
    const result: SortableListEntry[] = [];
    const seen = new Set<string>();

    for (const entry of parsed) {
        const opt = optionMap.get(entry.id);
        if (!opt && options.length > 0 && !keepUnknown) {
            continue;
        }
        seen.add(entry.id);
        result.push({
            id: entry.id,
            enabled: !checkable || opt?.locked === true ? true : entry.enabled,
        });
    }

    // 补充新出现的候选项（保持声明顺序附加在末尾）
    for (const opt of options) {
        if (seen.has(opt.id)) {
            continue;
        }
        seen.add(opt.id);
        const enabled = !checkable || opt.locked === true ?
            true :
            (idsMode ? false : opt.defaultEnabled !== false);
        result.push({id: opt.id, enabled});
    }

    // 校验最大启用数（不取消锁定项）
    const maxEnabled = typeof field.maxEnabled === "number" && Number.isFinite(field.maxEnabled) && field.maxEnabled >= 0 ?
        Math.floor(field.maxEnabled) :
        undefined;
    if (checkable && maxEnabled !== undefined) {
        let enabledCount = 0;
        for (const entry of result) {
            const opt = optionMap.get(entry.id);
            if (!entry.enabled) {
                continue;
            }
            if (opt?.locked === true) {
                enabledCount += 1;
                continue;
            }
            if (enabledCount >= maxEnabled) {
                entry.enabled = false;
            } else {
                enabledCount += 1;
            }
        }
    }

    return result;
};

/** 将内部完整有序条目转换为持久化目标格式（`SortableListEntry[]` 或 `string[]`）。 */
export const serializeSortableListEntries = (
    entries: readonly SortableListEntry[],
    idsFormat: boolean,
): SortableListEntry[] | string[] => {
    if (idsFormat) {
        return entries.filter((entry) => entry.enabled).map((entry) => entry.id);
    }
    return entries.map((entry) => ({id: entry.id, enabled: entry.enabled}));
};

/** 归一化 `sortable-list` 持久化值。 */
export const normalizeSortableListValue = (
    raw: unknown,
    field: Pick<
        SortableListField,
        "default" | "options" | "optionsProvider" | "valueFormat" | "checkable" | "keepUnknown" | "maxEnabled"
    >,
): {value: SortableListEntry[] | string[]; valid: boolean;} => {
    const idsFormat = isSortableListIdsFormat(field);
    const options = field.options && !field.optionsProvider ? field.options : [];
    const checkRawValid = (input: unknown): boolean => {
        if (!Array.isArray(input)) {
            return false;
        }
        if (idsFormat) {
            return input.every((item) => typeof item === "string");
        }
        return input.every(
            (item) =>
                typeof item === "object" &&
                item !== null &&
                !Array.isArray(item) &&
                typeof (item as SortableListEntry).id === "string" &&
                typeof (item as SortableListEntry).enabled === "boolean",
        );
    };

    const valid = checkRawValid(raw);
    const entries = resolveSortableListEntries(valid ? raw : field.default, options, field);
    return {
        value: serializeSortableListEntries(entries, idsFormat),
        valid,
    };
};

// ------------------------------------------------------------ object-list

/** 按子字段 Schema 构造单条记录的默认值。 */
export const createDefaultObjectRecord = (
    fields: readonly ObjectListFieldSchema[],
    createDefault?: () => ObjectListRecord,
): ObjectListRecord => {
    const record: ObjectListRecord = {};
    for (const sub of fields) {
        switch (sub.kind) {
            case "switch":
                record[sub.key] = sub.default === true;
                break;
            case "number":
            case "slider":
                record[sub.key] = typeof sub.default === "number" && Number.isFinite(sub.default) ?
                    sub.default :
                    (typeof sub.min === "number" ? sub.min : 0);
                break;
            case "duration":
                record[sub.key] = normalizeDurationValue(sub.default ?? 0, {
                    default: sub.default ?? 0,
                    storageUnit: sub.storageUnit,
                    min: sub.min,
                    max: sub.max,
                    allowDecimal: sub.allowDecimal,
                }).value;
                break;
            case "tags":
            case "checkbox-group":
                record[sub.key] = Array.isArray(sub.default) ? [...sub.default] : [];
                break;
            case "select":
            case "radio":
                record[sub.key] = typeof sub.default === "string" ?
                    sub.default :
                    (sub.options[0]?.value ?? "");
                break;
            default:
                record[sub.key] = typeof sub.default === "string" ? sub.default : "";
                break;
        }
    }
    if (createDefault) {
        const custom = createDefault();
        if (custom && typeof custom === "object" && !Array.isArray(custom)) {
            return {...record, ...custom};
        }
    }
    return record;
};

/** 按子字段 Schema 归一化单条对象记录。 */
export const normalizeObjectRecord = (
    raw: unknown,
    fields: readonly ObjectListFieldSchema[],
): ObjectListRecord => {
    const source = typeof raw === "object" && raw !== null && !Array.isArray(raw) ?
        (raw as Record<string, unknown>) :
        {};
    const defaults = createDefaultObjectRecord(fields);
    const out: ObjectListRecord = {...source};

    for (const sub of fields) {
        const val = source[sub.key];
        switch (sub.kind) {
            case "switch":
                out[sub.key] = typeof val === "boolean" ? val : Boolean(defaults[sub.key]);
                break;
            case "number":
            case "slider": {
                let n = typeof val === "number" && Number.isFinite(val) ? val : (defaults[sub.key] as number);
                if (typeof sub.min === "number" && Number.isFinite(sub.min)) {
                    n = Math.max(sub.min, n);
                }
                if (typeof sub.max === "number" && Number.isFinite(sub.max)) {
                    n = Math.min(sub.max, n);
                }
                out[sub.key] = n;
                break;
            }
            case "duration":
                out[sub.key] = normalizeDurationValue(val, {
                    default: (defaults[sub.key] as number) ?? 0,
                    storageUnit: sub.storageUnit,
                    min: sub.min,
                    max: sub.max,
                    allowDecimal: sub.allowDecimal,
                }).value;
                break;
            case "tags": {
                const list = Array.isArray(val) ? val.filter((v): v is string => typeof v === "string") : (defaults[sub.key] as string[]);
                const deduped: string[] = [];
                const seen = new Set<string>();
                for (const item of list) {
                    const clean = item.trim();
                    if (!clean) {
                        continue;
                    }
                    if (!sub.allowDuplicates && seen.has(clean)) {
                        continue;
                    }
                    if (typeof sub.maxItems === "number" && deduped.length >= sub.maxItems) {
                        break;
                    }
                    seen.add(clean);
                    deduped.push(clean);
                }
                out[sub.key] = deduped;
                break;
            }
            case "checkbox-group": {
                const allowed = new Set(sub.options.map((o) => o.value));
                const list = Array.isArray(val) ?
                    val.filter((v): v is string => typeof v === "string" && allowed.has(v)) :
                    (defaults[sub.key] as string[]);
                const deduped: string[] = [];
                const seen = new Set<string>();
                for (const item of list) {
                    if (seen.has(item)) {
                        continue;
                    }
                    if (typeof sub.max === "number" && deduped.length >= sub.max) {
                        break;
                    }
                    seen.add(item);
                    deduped.push(item);
                }
                out[sub.key] = deduped;
                break;
            }
            case "select":
            case "radio": {
                const validValues = new Set(sub.options.map((o) => o.value));
                out[sub.key] = typeof val === "string" && (validValues.size === 0 || validValues.has(val)) ?
                    val :
                    (defaults[sub.key] as string);
                break;
            }
            default: {
                let s = typeof val === "string" ? val : (defaults[sub.key] as string);
                if ("trim" in sub && sub.trim) {
                    s = s.trim();
                }
                out[sub.key] = s;
                break;
            }
        }
    }
    return out;
};

/** 归一化 `object-list` 持久化记录数组。 */
export const normalizeObjectListValue = (
    raw: unknown,
    field: Pick<ObjectListField, "default" | "fields" | "maxItems" | "uniqueBy">,
): {value: ObjectListRecord[]; valid: boolean;} => {
    const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
        Math.floor(field.maxItems) :
        undefined;
    const uniqueKeys = typeof field.uniqueBy === "string" ?
        [field.uniqueBy] :
        (Array.isArray(field.uniqueBy) ? [...field.uniqueBy] : []);

    const sanitizeList = (input: readonly unknown[]): ObjectListRecord[] => {
        const out: ObjectListRecord[] = [];
        const seenKeys = new Set<string>();
        for (const item of input) {
            if (typeof item !== "object" || item === null || Array.isArray(item)) {
                continue;
            }
            const normalized = normalizeObjectRecord(item, field.fields);
            if (uniqueKeys.length > 0) {
                const sig = uniqueKeys.map((k) => JSON.stringify(normalized[k] ?? "")).join("\0");
                if (seenKeys.has(sig)) {
                    continue;
                }
                seenKeys.add(sig);
            }
            if (maxItems !== undefined && out.length >= maxItems) {
                break;
            }
            out.push(normalized);
        }
        return out;
    };

    const fallback = sanitizeList(Array.isArray(field.default) ? field.default : []);
    if (!Array.isArray(raw) || !raw.every((item) => typeof item === "object" && item !== null && !Array.isArray(item))) {
        return {value: fallback, valid: false};
    }
    return {value: sanitizeList(raw), valid: true};
};

/** 生成结构化对象列表行主标题。 */
export const resolveObjectRecordTitle = (
    record: ObjectListRecord,
    index: number,
    field: Pick<ObjectListField, "fields" | "titleField" | "formatTitle">,
): string => {
    if (field.formatTitle) {
        const formatted = field.formatTitle(record, index);
        if (formatted) {
            return formatted;
        }
    }
    const key = field.titleField ??
        field.fields.find((f) => f.kind === "text" || f.kind === "select" || f.kind === "radio")?.key ??
        field.fields[0]?.key;
    if (key) {
        const val = record[key];
        if (typeof val === "string" && val.trim()) {
            return val.trim();
        }
        if (typeof val === "number") {
            return String(val);
        }
    }
    return `#${index + 1}`;
};

/** 生成结构化对象列表行副标题。 */
export const resolveObjectRecordSubtitle = (
    record: ObjectListRecord,
    index: number,
    field: Pick<ObjectListField, "fields" | "subtitleField" | "formatSubtitle">,
): string => {
    if (field.formatSubtitle) {
        return field.formatSubtitle(record, index);
    }
    if (!field.subtitleField) {
        return "";
    }
    const val = record[field.subtitleField];
    const schema = field.fields.find((f) => f.key === field.subtitleField);
    if (schema?.kind === "password" || (schema?.kind === "text" && schema.secret)) {
        return typeof val === "string" && val ? "••••••••" : "";
    }
    if (Array.isArray(val)) {
        return val.join(", ");
    }
    if (typeof val === "string") {
        return val.trim();
    }
    if (typeof val === "number" || typeof val === "boolean") {
        return String(val);
    }
    return "";
};

/** 生成结构化对象列表行徽标文案。 */
export const resolveObjectRecordBadge = (
    record: ObjectListRecord,
    index: number,
    field: Pick<ObjectListField, "badgeField" | "formatBadge">,
): string => {
    if (field.formatBadge) {
        return field.formatBadge(record, index);
    }
    if (!field.badgeField) {
        return "";
    }
    const val = record[field.badgeField];
    return typeof val === "string" ? val.trim() : (typeof val === "number" ? String(val) : "");
};
