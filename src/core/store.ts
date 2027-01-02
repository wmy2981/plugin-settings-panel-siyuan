/**
 * 配置归一化与双内置存储引擎（单文件存储 + 按条目分文件存储）。
 */
import type {Plugin} from "siyuan";
import {
    normalizeItem,
    type ItemConfig,
    type KeyValueEntry,
    type MultiFileStoreOptions,
    type NormalizedSettingsItem,
    type PanelLogger,
    type SettingField,
    type SettingsItemInput,
    type SettingsStoreAdapter,
    type SingleFileStoreOptions,
} from "../types";
import {
    isColorAlphaEnabled,
    normalizeColorForField,
} from "./color";
import {normalizeDateRangeValue} from "./date-range";
import {normalizeDurationValue} from "./duration";
import {normalizeEntityValue} from "./entity";
import {isFilePersisted, normalizeFileValue} from "./file";
import {normalizeHotkey} from "./hotkey";
import {normalizeIconValue} from "./icon";
import {
    normalizeCheckboxGroupValue,
    normalizeObjectListValue,
    normalizeSortableListValue,
} from "./list-controls";
import {createPanelLogger} from "./logger";
import {normalizeRangeValue} from "./range";
import {normalizeScheduleValue} from "./schedule";
import {normalizeSpacingValue} from "./spacing";
import {
    CONFIG_IO_CONCURRENCY,
    listStoredFiles,
    mapLimit,
    readStoredFile,
    readStoredFileChecked,
    removeStoredFile,
    writeStoredFile,
} from "./storage-io";

/** 允许的条目 id 字符集（用于安全映射文件名与存储键）。 */
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const isSafeId = (id: string): boolean => SAFE_ID_PATTERN.test(id) && !FORBIDDEN_KEYS.has(id);
const hasOwn = (obj: Record<string, unknown>, key: string): boolean =>
    Object.prototype.hasOwnProperty.call(obj, key);

/** 给错误挂上可读的问题清单，供调用方一次性展示。 */
export const attachProblems = (problems: string[]): Error & {problems: string[];} => {
    const error = new Error(problems.join("; ")) as Error & {problems: string[];};
    error.problems = problems;
    return error;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** 比较两份配置是否在值语义上完全一致。 */
export const sameConfig = (left: ItemConfig, right: ItemConfig): boolean => {
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    return [...keys].every((key) => JSON.stringify(left[key]) === JSON.stringify(right[key]));
};

/** 比较写入值与读回值，一致时返回空串，不一致时返回差异说明。 */
export const describeMismatch = (written: ItemConfig, readBack: unknown): string => {
    if (!isPlainObject(readBack)) {
        return `read back is not an object (${JSON.stringify(readBack)})`;
    }
    const diffs = Object.keys(written)
        .filter((key) => JSON.stringify(readBack[key]) !== JSON.stringify(written[key]))
        .map((key) => `${key}: wrote ${JSON.stringify(written[key])} / read back ${JSON.stringify(readBack[key])}`);
    return diffs.join("; ");
};

const clampNumber = (value: number, field: Extract<SettingField, {kind: "number";}>): number => {
    let next = value;
    if (typeof field.min === "number" && next < field.min) {
        next = field.min;
    }
    if (typeof field.max === "number" && next > field.max) {
        next = field.max;
    }
    return next;
};

const decimalPlaces = (value: number): number => {
    const text = String(value).toLowerCase();
    if (text.includes("e-")) {
        const [base, exp] = text.split("e-");
        const baseDecimals = base.includes(".") ? base.split(".")[1].length : 0;
        return baseDecimals + Number(exp);
    }
    return text.includes(".") ? text.split(".")[1].length : 0;
};

/** 解析滑块字段的有效范围与步长（与 HTML `<input type="range">` 默认一致：`0`..`100`，步长 `1`）。 */
export const resolveSliderBounds = (
    field: Pick<Extract<SettingField, {kind: "slider";}>, "min" | "max" | "step">,
): {min: number; max: number; step: number;} => {
    const min = typeof field.min === "number" && Number.isFinite(field.min) ? field.min : 0;
    const rawMax = typeof field.max === "number" && Number.isFinite(field.max) ? field.max : 100;
    const max = rawMax < min ? min : rawMax;
    const step = typeof field.step === "number" && Number.isFinite(field.step) && field.step > 0 ? field.step : 1;
    return {min, max, step};
};

/** 将滑块数值钳制到 `[min, max]` 并按 `step` 对齐，消除浮点误差。 */
export const normalizeSliderValue = (
    value: number,
    field: Pick<Extract<SettingField, {kind: "slider";}>, "min" | "max" | "step">,
): number => {
    const {min, max, step} = resolveSliderBounds(field);
    const clamped = Math.min(max, Math.max(min, value));
    const steps = Math.round((clamped - min) / step);
    let snapped = min + steps * step;
    if (snapped > max + step * 1e-9) {
        snapped = min + Math.floor((max - min) / step + 1e-9) * step;
    }
    snapped = Math.min(max, Math.max(min, snapped));
    const decimals = Math.min(10, Math.max(decimalPlaces(min), decimalPlaces(step)));
    const rounded = Number(snapped.toFixed(decimals));
    return rounded === 0 ? 0 : rounded;
};

/** 解析步进器字段的有效边界与步长（`min`/`max` 可选，`step` 默认 `1`）。 */
export const resolveStepperBounds = (
    field: Pick<Extract<SettingField, {kind: "stepper";}>, "min" | "max" | "step">,
): {min?: number; max?: number; step: number;} => {
    const min = typeof field.min === "number" && Number.isFinite(field.min) ? field.min : undefined;
    const rawMax = typeof field.max === "number" && Number.isFinite(field.max) ? field.max : undefined;
    const max = min !== undefined && rawMax !== undefined && rawMax < min ? min : rawMax;
    const step = typeof field.step === "number" && Number.isFinite(field.step) && field.step > 0 ? field.step : 1;
    return {min, max, step};
};

/** 将步进器数值钳制到 `[min, max]` 并按精度规整，消除浮点误差。 */
export const normalizeStepperValue = (
    value: number,
    field: Pick<Extract<SettingField, {kind: "stepper";}>, "min" | "max" | "step">,
): number => {
    const {min, max, step} = resolveStepperBounds(field);
    let next = value;
    if (min !== undefined && next < min) {
        next = min;
    }
    if (max !== undefined && next > max) {
        next = max;
    }
    const decimals = Math.min(
        10,
        Math.max(
            decimalPlaces(step),
            min !== undefined ? decimalPlaces(min) : 0,
            decimalPlaces(next),
        ),
    );
    const rounded = Number(next.toFixed(decimals));
    return rounded === 0 ? 0 : rounded;
};

/** 计算步进器按 `delta` 个步长调整后的规整值。 */
export const stepStepperValue = (
    current: number,
    delta: number,
    field: Pick<Extract<SettingField, {kind: "stepper";}>, "min" | "max" | "step">,
): number => {
    const {min, max, step} = resolveStepperBounds(field);
    const raw = current + delta * step;
    const decimals = Math.min(
        10,
        Math.max(decimalPlaces(step), min !== undefined ? decimalPlaces(min) : 0, decimalPlaces(current)),
    );
    const precise = Number(raw.toFixed(decimals));
    let next = precise;
    if (min !== undefined && next < min) {
        next = min;
    }
    if (max !== undefined && next > max) {
        next = max;
    }
    const rounded = Number(next.toFixed(decimals));
    return rounded === 0 ? 0 : rounded;
};

/** 解析多选芯片字段的选中数量上下限（`min` >= 0，`max` >= `min`）。 */
export const resolveChipsLimits = (
    field: Pick<Extract<SettingField, {kind: "chips";}>, "min" | "max">,
): {min: number; max?: number;} => {
    const min = typeof field.min === "number" && Number.isFinite(field.min) && field.min > 0 ?
        Math.floor(field.min) :
        0;
    const rawMax = typeof field.max === "number" && Number.isFinite(field.max) && field.max >= 0 ?
        Math.floor(field.max) :
        undefined;
    const max = rawMax !== undefined && rawMax < min ? min : rawMax;
    return {min, max};
};

/** 归一化多选芯片数组值：去重、校验合法静态选项并强制满足 `min`/`max` 约束。 */
export const normalizeChipsValue = (
    raw: readonly string[],
    field: Pick<Extract<SettingField, {kind: "chips";}>, "default" | "options" | "optionsProvider" | "min" | "max">,
): string[] => {
    const {min, max} = resolveChipsLimits(field);
    const allowed = field.options && !field.optionsProvider ?
        new Set(field.options.map((option) => option.value)) :
        undefined;
    const result: string[] = [];
    const seen = new Set<string>();
    const push = (item: string): void => {
        if (seen.has(item)) {
            return;
        }
        if (allowed && !allowed.has(item)) {
            return;
        }
        if (max !== undefined && result.length >= max) {
            return;
        }
        seen.add(item);
        result.push(item);
    };
    for (const item of raw) {
        if (typeof item === "string") {
            push(item);
        }
    }
    if (result.length < min) {
        for (const item of field.default) {
            if (result.length >= min) {
                break;
            }
            push(item);
        }
        for (const option of field.options ?? []) {
            if (result.length >= min) {
                break;
            }
            push(option.value);
        }
    }
    return result;
};

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_ONLY_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;
const DATETIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

const isValidCalendarDate = (year: number, month: number, day: number): boolean => {
    if (month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
    }
    const probe = new Date(Date.UTC(year, month - 1, day));
    return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
};

const isValidClockTime = (hour: number, minute: number, second?: number): boolean =>
    hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 &&
    (second === undefined || (second >= 0 && second <= 59));

/** 校验并规范化公历日期/时间字符串（非法时返回 `undefined`）。 */
export const normalizeDateValue = (
    raw: unknown,
    mode: "date" | "datetime-local" | "time" = "date",
): string | undefined => {
    if (typeof raw !== "string") {
        return undefined;
    }
    const trimmed = raw.trim();
    if (trimmed === "") {
        return "";
    }
    if (mode === "date") {
        const match = DATE_ONLY_PATTERN.exec(trimmed);
        if (!match) {
            return undefined;
        }
        return isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3])) ? trimmed : undefined;
    }
    if (mode === "time") {
        const match = TIME_ONLY_PATTERN.exec(trimmed);
        if (!match) {
            return undefined;
        }
        const sec = match[3] !== undefined ? Number(match[3]) : undefined;
        return isValidClockTime(Number(match[1]), Number(match[2]), sec) ? trimmed : undefined;
    }
    const match = DATETIME_PATTERN.exec(trimmed);
    if (!match) {
        return undefined;
    }
    const sec = match[6] !== undefined ? Number(match[6]) : undefined;
    if (
        !isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3])) ||
        !isValidClockTime(Number(match[4]), Number(match[5]), sec)
    ) {
        return undefined;
    }
    return trimmed.replace(" ", "T");
};

const HEX_SHORT_PATTERN = /^#?([0-9a-f]{3})$/i;
const HEX_FULL_PATTERN = /^#?([0-9a-f]{6})$/i;

/** 校验并规范化 sRGB HEX 颜色字符串为小写 6 位 `#rrggbb`（非法返回 `undefined`）。 */
export const normalizeColorValue = (raw: unknown, allowEmpty = false): string | undefined => {
    if (typeof raw !== "string") {
        return undefined;
    }
    const trimmed = raw.trim();
    if (trimmed === "") {
        return allowEmpty ? "" : undefined;
    }
    const full = HEX_FULL_PATTERN.exec(trimmed);
    if (full) {
        return `#${full[1].toLowerCase()}`;
    }
    const short = HEX_SHORT_PATTERN.exec(trimmed);
    if (short) {
        const [r, g, b] = short[1].toLowerCase();
        return `#${r}${r}${g}${g}${b}${b}`;
    }
    return undefined;
};

/** 判定颜色字段是否允许空值（用于存储归一化；内嵌清空按钮需显式开启 `clearable`/`allowClear`）。 */
export const isColorClearable = (
    field: Pick<Extract<SettingField, {kind: "color";}>, "default" | "clearable" | "allowClear">,
): boolean => {
    const explicit = field.clearable ?? field.allowClear;
    return explicit === true || (explicit !== false && field.default.trim() === "");
};

/** 解析单选组网格列数（`1..4`，默认 `2`）。 */
export const resolveRadioColumns = (raw?: number): number => {
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return 2;
    }
    return Math.max(1, Math.min(4, Math.round(raw)));
};

/** 判定轮播字段是否处于选择持久化模式。 */
export const isCarouselSelectable = (
    field: Pick<Extract<SettingField, {kind: "carousel";}>, "default" | "selectable">,
): boolean => field.selectable === true || (field.selectable !== false && typeof field.default === "string");

/** 归一化自由标签列表值：按规则去空白、去重并钳制上限。 */
export const normalizeTagsValue = (
    raw: readonly string[],
    field: Pick<Extract<SettingField, {kind: "tags";}>, "trim" | "allowDuplicates" | "maxItems">,
): string[] => {
    const trim = field.trim !== false;
    const allowDuplicates = field.allowDuplicates === true;
    const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
        Math.floor(field.maxItems) :
        undefined;
    const result: string[] = [];
    const seen = new Set<string>();
    for (const entry of raw) {
        if (typeof entry !== "string") {
            continue;
        }
        const value = trim ? entry.trim() : entry;
        if (!value) {
            continue;
        }
        if (!allowDuplicates && seen.has(value)) {
            continue;
        }
        if (maxItems !== undefined && result.length >= maxItems) {
            break;
        }
        seen.add(value);
        result.push(value);
    }
    return result;
};

/** 判定组合框是否处于多选模式。 */
export const isComboboxMultiple = (
    field: Pick<Extract<SettingField, {kind: "combobox";}>, "multiple" | "default">,
): boolean => field.multiple === true || (field.multiple !== false && Array.isArray(field.default));

/** 判定组合框是否允许清空值（用于存储归一化；内嵌清空按钮需显式开启 `clearable`/`allowClear`）。 */
export const isComboboxClearable = (
    field: Pick<Extract<SettingField, {kind: "combobox";}>, "multiple" | "default" | "clearable" | "allowClear">,
): boolean => {
    const explicit = field.clearable ?? field.allowClear;
    return explicit === true ||
        (explicit !== false && (isComboboxMultiple(field) || field.default === ""));
};

/** 归一化组合框单选/多选值。 */
export const normalizeComboboxValue = (
    raw: unknown,
    field: Pick<
        Extract<SettingField, {kind: "combobox";}>,
        "default" | "options" | "optionsProvider" | "multiple" | "allowCustom" | "clearable" | "allowClear" | "maxItems"
    >,
): {value: string | string[]; valid: boolean;} => {
    const allowed = field.options && !field.optionsProvider && !field.allowCustom ?
        new Set(field.options.map((option) => option.value)) :
        undefined;
    const allowClear = isComboboxClearable(field);
    if (isComboboxMultiple(field)) {
        const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
            Math.floor(field.maxItems) :
            undefined;
        const normalizeList = (input: readonly unknown[]): string[] => {
            const list: string[] = [];
            const seen = new Set<string>();
            for (const item of input) {
                if (typeof item !== "string" || item === "") {
                    continue;
                }
                if (seen.has(item)) {
                    continue;
                }
                if (allowed && !allowed.has(item)) {
                    continue;
                }
                if (maxItems !== undefined && list.length >= maxItems) {
                    break;
                }
                seen.add(item);
                list.push(item);
            }
            return list;
        };
        if (Array.isArray(raw) && raw.every((entry) => typeof entry === "string")) {
            return {value: normalizeList(raw), valid: true};
        }
        const fallback = Array.isArray(field.default) ? normalizeList(field.default) : [];
        return {value: fallback, valid: false};
    }
    const fallback = typeof field.default === "string" ? field.default : "";
    if (typeof raw === "string") {
        if (raw === "" && allowClear) {
            return {value: "", valid: true};
        }
        if (!allowed || allowed.has(raw)) {
            return {value: raw, valid: true};
        }
    }
    return {value: fallback, valid: false};
};

/** 归一化动态键值对列表：过滤非法条目、按需去重与钳制上限。 */
export const normalizeKeyValueList = (
    raw: readonly unknown[],
    field: Pick<
        Extract<SettingField, {kind: "kv-list";}>,
        "allowDuplicateKeys" | "allowEmptyValue" | "enableToggle" | "maxItems"
    >,
): KeyValueEntry[] => {
    const allowDup = field.allowDuplicateKeys === true;
    const allowEmptyValue = field.allowEmptyValue !== false;
    const enableToggle = field.enableToggle === true;
    const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
        Math.floor(field.maxItems) :
        undefined;
    const result: KeyValueEntry[] = [];
    const seen = new Set<string>();
    for (const entry of raw) {
        if (!isPlainObject(entry) || typeof entry.key !== "string" || typeof entry.value !== "string") {
            continue;
        }
        const key = entry.key.trim();
        if (!key) {
            continue;
        }
        if (!allowEmptyValue && entry.value === "") {
            continue;
        }
        if (!allowDup && seen.has(key)) {
            continue;
        }
        if (maxItems !== undefined && result.length >= maxItems) {
            break;
        }
        seen.add(key);
        const normalized: KeyValueEntry = enableToggle ?
            {key, value: entry.value, enabled: entry.enabled !== false} :
            {key, value: entry.value};
        result.push(normalized);
    }
    return result;
};

/** 根据字段 schema 归一化任意输入，非法字段自动回落默认值。 */
export const normalizeConfig = (
    settings: readonly SettingField[],
    input: unknown,
    warn?: (message: string) => void,
): ItemConfig => {
    const source: Record<string, unknown> = isPlainObject(input) ? input : {};
    const result: ItemConfig = {};

    for (const field of settings) {
        if (
            field.kind === "button" ||
            field.kind === "note" ||
            field.kind === "alert" ||
            field.kind === "heading" ||
            field.kind === "divider" ||
            field.kind === "status"
        ) {
            continue;
        }
        if (field.kind === "carousel") {
            if (!isCarouselSelectable(field)) {
                continue;
            }
            const fallback = field.default ?? field.slides?.[0]?.value ?? "";
            const value = hasOwn(source, field.key) ? source[field.key] : undefined;
            if (typeof value === "undefined") {
                result[field.key] = fallback;
                continue;
            }
            if (
                typeof value === "string" &&
                (!field.slides || field.slidesProvider || field.slides.some((slide) => slide.value === value))
            ) {
                result[field.key] = value;
            } else {
                warn?.(
                    `"${field.key}" should be one of ${(field.slides ?? []).map((s) => s.value).join("/")}, got ${
                        JSON.stringify(value)
                    }, falling back to default`,
                );
                result[field.key] = fallback;
            }
            continue;
        }
        if (field.kind === "custom") {
            if (field.default === undefined && !field.normalize) {
                continue;
            }
            const value = hasOwn(source, field.key) ? source[field.key] : undefined;
            if (typeof value === "undefined") {
                if (field.default !== undefined) {
                    result[field.key] = field.default;
                }
                continue;
            }
            if (field.normalize) {
                try {
                    result[field.key] = field.normalize(value);
                } catch (error) {
                    warn?.(
                        `"${field.key}" normalize() failed: ${
                            error instanceof Error ? error.message : String(error)
                        }, falling back to default`,
                    );
                    if (field.default !== undefined) {
                        result[field.key] = field.default;
                    }
                }
            } else {
                result[field.key] = value;
            }
            continue;
        }
        if (field.kind === "file" && !isFilePersisted(field)) {
            continue;
        }
        const value = hasOwn(source, field.key) ? source[field.key] : undefined;
        if (typeof value === "undefined") {
            if (field.kind === "chips") {
                result[field.key] = normalizeChipsValue(field.default, field);
            } else if (field.kind === "tags") {
                result[field.key] = normalizeTagsValue(field.default, field);
            } else if (field.kind === "hotkey") {
                result[field.key] = normalizeHotkey(field.default);
            } else if (field.kind === "combobox") {
                result[field.key] = normalizeComboboxValue(field.default, field).value;
            } else if (field.kind === "kv-list") {
                result[field.key] = normalizeKeyValueList(field.default, field);
            } else if (field.kind === "entity") {
                result[field.key] = normalizeEntityValue(field.default, field).value;
            } else if (field.kind === "icon") {
                result[field.key] = normalizeIconValue(field.default, field).value;
            } else if (field.kind === "file") {
                result[field.key] = normalizeFileValue(field.default, field).value;
            } else if (field.kind === "range") {
                result[field.key] = normalizeRangeValue(field.default, field).value;
            } else if (field.kind === "checkbox-group") {
                result[field.key] = normalizeCheckboxGroupValue(field.default, field).value;
            } else if (field.kind === "sortable-list") {
                result[field.key] = normalizeSortableListValue(field.default, field).value;
            } else if (field.kind === "object-list") {
                result[field.key] = normalizeObjectListValue(field.default, field).value;
            } else if (field.kind === "duration") {
                result[field.key] = normalizeDurationValue(field.default, field).value;
            } else if (field.kind === "date-range") {
                result[field.key] = normalizeDateRangeValue(field.default, field).value;
            } else if (field.kind === "schedule") {
                result[field.key] = normalizeScheduleValue(field.default, field).value;
            } else if (field.kind === "spacing") {
                result[field.key] = normalizeSpacingValue(field.default, field).value;
            } else if (field.kind === "color") {
                const allowEmpty = isColorClearable(field);
                result[field.key] = normalizeColorForField(field.default, field, allowEmpty) ??
                    (allowEmpty ? "" : normalizeColorForField("#3575f0", field, false) ?? "#3575f0");
            } else {
                result[field.key] = field.default;
            }
            continue;
        }
        switch (field.kind) {
            case "switch":
                if (typeof value === "boolean") {
                    result[field.key] = value;
                } else {
                    warn?.(`"${field.key}" should be boolean, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = field.default;
                }
                break;
            case "text":
            case "password":
            case "textarea":
                if (typeof value === "string") {
                    result[field.key] = value;
                } else {
                    warn?.(`"${field.key}" should be string, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = field.default;
                }
                break;
            case "number":
                if (typeof value === "number" && Number.isFinite(value)) {
                    result[field.key] = clampNumber(value, field);
                } else {
                    warn?.(`"${field.key}" should be number, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = field.default;
                }
                break;
            case "slider":
                if (typeof value === "number" && Number.isFinite(value)) {
                    result[field.key] = normalizeSliderValue(value, field);
                } else {
                    warn?.(`"${field.key}" should be number, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = field.default;
                }
                break;
            case "stepper":
                if (typeof value === "number" && Number.isFinite(value)) {
                    result[field.key] = normalizeStepperValue(value, field);
                } else {
                    warn?.(`"${field.key}" should be number, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = normalizeStepperValue(field.default, field);
                }
                break;
            case "select":
            case "segmented":
            case "wheel":
                if (
                    typeof value === "string" &&
                    (!field.options || field.optionsProvider || field.options.some((option) => option.value === value))
                ) {
                    result[field.key] = value;
                } else {
                    warn?.(
                        `"${field.key}" should be one of ${(field.options ?? []).map((o) => o.value).join("/")}, got ${
                            JSON.stringify(value)
                        }, falling back to default`,
                    );
                    result[field.key] = field.default;
                }
                break;
            case "radio": {
                const allowDeselect = field.allowDeselect === true;
                if (
                    typeof value === "string" &&
                    (
                        (allowDeselect && value === "") ||
                        !field.options ||
                        field.optionsProvider ||
                        field.options.some((option) => option.value === value)
                    )
                ) {
                    result[field.key] = value;
                } else {
                    warn?.(
                        `"${field.key}" should be one of ${(field.options ?? []).map((o) => o.value).join("/")}, got ${
                            JSON.stringify(value)
                        }, falling back to default`,
                    );
                    result[field.key] = field.default;
                }
                break;
            }
            case "range": {
                const checked = normalizeRangeValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" should be [number, number], got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "chips":
                if (Array.isArray(value) && value.every((entry) => typeof entry === "string")) {
                    result[field.key] = normalizeChipsValue(value, field);
                } else {
                    warn?.(`"${field.key}" should be string[], got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = normalizeChipsValue(field.default, field);
                }
                break;
            case "tags":
                if (Array.isArray(value) && value.every((entry) => typeof entry === "string")) {
                    result[field.key] = normalizeTagsValue(value, field);
                } else {
                    warn?.(`"${field.key}" should be string[], got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = normalizeTagsValue(field.default, field);
                }
                break;
            case "hotkey": {
                const fallback = normalizeHotkey(field.default);
                if (typeof value === "string") {
                    const trimmed = value.trim();
                    if (trimmed === "") {
                        result[field.key] = field.allowClear === false && fallback ? fallback : "";
                    } else {
                        const normalized = normalizeHotkey(trimmed);
                        if (normalized) {
                            result[field.key] = normalized;
                        } else {
                            warn?.(`"${field.key}" should be valid hotkey string, got ${JSON.stringify(value)}, falling back to default`);
                            result[field.key] = fallback;
                        }
                    }
                } else {
                    warn?.(`"${field.key}" should be string, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = fallback;
                }
                break;
            }
            case "combobox": {
                const checked = normalizeComboboxValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" has invalid combobox value ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "kv-list":
                if (
                    Array.isArray(value) &&
                    value.every((entry) =>
                        isPlainObject(entry) && typeof entry.key === "string" && typeof entry.value === "string"
                    )
                ) {
                    result[field.key] = normalizeKeyValueList(value, field);
                } else {
                    warn?.(`"${field.key}" should be KeyValueEntry[], got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = normalizeKeyValueList(field.default, field);
                }
                break;
            case "entity": {
                const checked = normalizeEntityValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" has invalid entity value ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "icon": {
                const checked = normalizeIconValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" has invalid icon value ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "file": {
                const checked = normalizeFileValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" has invalid file value ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "date": {
                const mode = field.mode ?? "date";
                const normalized = normalizeDateValue(value, mode);
                const fallback = normalizeDateValue(field.default, mode) ?? "";
                if (normalized !== undefined && (!field.required || normalized !== "" || fallback === "")) {
                    result[field.key] = normalized;
                } else {
                    warn?.(`"${field.key}" should be valid ${mode} string, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = fallback;
                }
                break;
            }
            case "color": {
                const allowEmpty = isColorClearable(field);
                const normalized = normalizeColorForField(value, field, allowEmpty);
                const fallback = normalizeColorForField(field.default, field, allowEmpty) ??
                    (allowEmpty ? "" : normalizeColorForField("#3575f0", field, false) ?? "#3575f0");
                if (normalized !== undefined) {
                    result[field.key] = normalized;
                } else {
                    const desc = isColorAlphaEnabled(field) ? "valid color with alpha" : "valid sRGB hex color";
                    warn?.(`"${field.key}" should be ${desc}, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = fallback;
                }
                break;
            }
            case "checkbox-group": {
                const checked = normalizeCheckboxGroupValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" should be string[], got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "sortable-list": {
                const checked = normalizeSortableListValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" has invalid sortable-list value ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "object-list": {
                const checked = normalizeObjectListValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" should be ObjectListRecord[], got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "duration": {
                const checked = normalizeDurationValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" should be non-negative duration number, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "date-range": {
                const checked = normalizeDateRangeValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" should be valid DateRangeValue, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "schedule": {
                const checked = normalizeScheduleValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" has invalid schedule value ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            case "spacing": {
                const checked = normalizeSpacingValue(value, field);
                if (checked.valid) {
                    result[field.key] = checked.value;
                } else {
                    warn?.(`"${field.key}" should be valid SpacingValue, got ${JSON.stringify(value)}, falling back to default`);
                    result[field.key] = checked.value;
                }
                break;
            }
            default:
                break;
        }
    }
    return result;
};

/** 仅按 schema 取默认值。 */
export const defaultConfig = (settings: readonly SettingField[]): ItemConfig => normalizeConfig(settings, {});

interface StoreEntry {
    item: NormalizedSettingsItem;
    config: ItemConfig;
}

/**
 * 单文件存储引擎：所有条目的配置以 `{ [itemId]: ItemConfig }` 形式存在同一个文件中。
 * 适合大多数思源插件（如 `settings` / `config.json`）。
 */
export class SingleFileConfigStore implements SettingsStoreAdapter {
    private readonly plugin: Plugin;
    private readonly storageName: string;
    private readonly verifyWrite: boolean;
    private readonly log: PanelLogger;
    private readonly entries = new Map<string, StoreEntry>();
    private readonly listeners = new Map<string, Set<() => void>>();
    /** 磁盘上存在但当前未注册的条目配置，保证保存/导出时不丢失历史或跨端配置。 */
    private foreignData: Record<string, ItemConfig> = {};
    private writeQueue: Promise<void> = Promise.resolve();
    private exclusive?: Promise<void>;

    constructor(plugin: Plugin, options: SingleFileStoreOptions = {}) {
        this.plugin = plugin;
        this.storageName = options.storageName ?? "settings";
        this.verifyWrite = options.verifyWrite !== false;
        this.log = createPanelLogger(`${plugin.name}:single-store`, options);
    }

    /** 一次性注册并加载全部条目配置（只执行一次 `loadData`）。 */
    async load(items: readonly SettingsItemInput[]): Promise<void> {
        const normalized = items.map(normalizeItem);
        const raw = await readStoredFile(this.plugin, this.storageName, this.log);
        const disk = isPlainObject(raw) ? raw : {};
        const knownIds = new Set<string>();

        for (const item of normalized) {
            knownIds.add(item.id);
            const warnings: string[] = [];
            const config = normalizeConfig(item.settings, disk[item.id], (msg) => warnings.push(msg));
            this.entries.set(item.id, {item, config});
            warnings.forEach((warning) => this.log.warn(`${item.id}: ${warning}`));
        }
        this.foreignData = {};
        for (const [id, value] of Object.entries(disk)) {
            if (!knownIds.has(id) && isSafeId(id) && isPlainObject(value)) {
                this.foreignData[id] = value;
            }
        }
        this.log.info(`loaded ${normalized.length} item(s) from ${this.storageName}`);
    }

    /** 单独注册一个条目（以内存已有或默认值初始化）。 */
    register(input: SettingsItemInput): ItemConfig {
        const item = normalizeItem(input);
        const existing = this.foreignData[item.id];
        if (existing) {
            delete this.foreignData[item.id];
        }
        const config = normalizeConfig(item.settings, existing ?? {});
        this.entries.set(item.id, {item, config});
        return config;
    }

    get(itemId: string): ItemConfig {
        const entry = this.entries.get(itemId);
        return entry ? {...entry.config} : {};
    }

    subscribe(itemId: string, listener: () => void): () => void {
        const set = this.listeners.get(itemId) ?? new Set<() => void>();
        set.add(listener);
        this.listeners.set(itemId, set);
        return () => set.delete(listener);
    }

    private notify(itemId: string): void {
        this.listeners.get(itemId)?.forEach((listener) => listener());
        if (itemId !== "*") {
            this.listeners.get("*")?.forEach((listener) => listener());
        }
    }

    async readRaw(itemId: string): Promise<unknown> {
        const raw = await readStoredFile(this.plugin, this.storageName, this.log);
        if (isPlainObject(raw) && hasOwn(raw, itemId)) {
            return raw[itemId];
        }
        return null;
    }

    private buildDocument(): Record<string, ItemConfig> {
        const doc: Record<string, ItemConfig> = {...this.foreignData};
        for (const [id, entry] of this.entries.entries()) {
            doc[id] = entry.config;
        }
        return doc;
    }

    private async persistDocument(doc: Record<string, ItemConfig>, verifyIds?: readonly string[]): Promise<void> {
        const status = await writeStoredFile(this.plugin, this.storageName, doc, this.log);
        if (!status.ok) {
            throw attachProblems([`${this.storageName}: ${status.detail}`]);
        }
        if (!this.verifyWrite) {
            return;
        }
        const readBack = await readStoredFile(this.plugin, this.storageName, this.log);
        if (!isPlainObject(readBack)) {
            throw attachProblems([`${this.storageName}: read back is not an object (${JSON.stringify(readBack)})`]);
        }
        const ids = verifyIds ?? Object.keys(doc);
        const problems: string[] = [];
        for (const id of ids) {
            const detail = describeMismatch(doc[id], readBack[id]);
            if (detail) {
                problems.push(`${this.storageName}[${id}]: ${detail}`);
            }
        }
        if (problems.length > 0) {
            throw attachProblems(problems);
        }
    }

    async patch(itemId: string, patch: ItemConfig): Promise<void> {
        if (this.exclusive) {
            this.log.warn(`${itemId}: store is in exclusive operation, dropping patch`, patch);
            return;
        }
        const queued = this.writeQueue.catch((): void => undefined).then(async () => {
            const entry = this.entries.get(itemId);
            if (!entry) {
                return;
            }
            const previous = entry.config;
            const warnings: string[] = [];
            const next = normalizeConfig(
                entry.item.settings,
                {...previous, ...patch},
                (warning) => warnings.push(warning),
            );
            warnings.forEach((warning) => this.log.warn(`${itemId}: ${warning}`));
            if (sameConfig(previous, next)) {
                return;
            }
            entry.config = next;
            try {
                await this.persistDocument(this.buildDocument(), [itemId]);
            } catch (error) {
                if (entry.config === next) {
                    entry.config = previous;
                }
                throw error;
            }
            this.notify(itemId);
        });
        this.writeQueue = queued;
        await queued;
    }

    async exportAll(): Promise<Record<string, ItemConfig>> {
        const raw = await readStoredFile(this.plugin, this.storageName, this.log);
        const result: Record<string, ItemConfig> = {};
        if (isPlainObject(raw)) {
            for (const [id, value] of Object.entries(raw)) {
                if (isSafeId(id) && isPlainObject(value)) {
                    result[id] = value;
                }
            }
        }
        return result;
    }

    async importMany(input: Record<string, unknown>): Promise<{applied: string[]; skipped: string[];}> {
        return this.withExclusive(async () => {
            await this.writeQueue.catch((): void => undefined);
            const applied: string[] = [];
            const skipped: string[] = [];
            const problems: string[] = [];
            const nextEntries = new Map<string, ItemConfig>();
            const nextForeign: Record<string, ItemConfig> = {...this.foreignData};

            for (const id of Object.keys(input)) {
                const rawValue = input[id];
                if (!isSafeId(id) || !isPlainObject(rawValue)) {
                    skipped.push(id);
                    continue;
                }
                const entry = this.entries.get(id);
                if (entry) {
                    const warnings: string[] = [];
                    const normalized = normalizeConfig(entry.item.settings, rawValue, (w) => warnings.push(w));
                    warnings.forEach((w) => problems.push(`${id}: ${w}`));
                    nextEntries.set(id, normalized);
                } else {
                    nextForeign[id] = rawValue;
                }
                applied.push(id);
            }
            if (problems.length > 0) {
                throw attachProblems(problems);
            }
            const nextDoc: Record<string, ItemConfig> = {...nextForeign};
            for (const [id, entry] of this.entries.entries()) {
                nextDoc[id] = nextEntries.get(id) ?? entry.config;
            }
            await this.persistDocument(nextDoc, applied);
            this.foreignData = nextForeign;
            for (const [id, value] of nextEntries.entries()) {
                const entry = this.entries.get(id);
                if (entry) {
                    entry.config = value;
                    this.notify(id);
                }
            }
            return {applied, skipped};
        });
    }

    async clearAll(): Promise<void> {
        return this.withExclusive(async () => {
            await this.writeQueue.catch((): void => undefined);
            const status = await removeStoredFile(this.plugin, this.storageName, this.log);
            if (!status.ok) {
                throw attachProblems([`${this.storageName}: ${status.detail}`]);
            }
            this.foreignData = {};
            for (const [id, entry] of this.entries.entries()) {
                entry.config = defaultConfig(entry.item.settings);
                this.notify(id);
            }
        });
    }

    private async withExclusive<T>(task: () => Promise<T>): Promise<T> {
        while (this.exclusive) {
            await this.exclusive;
        }
        const running = task();
        const gate = running.then((): void => undefined, (): void => undefined);
        this.exclusive = gate;
        void gate.then(() => {
            if (this.exclusive === gate) {
                this.exclusive = undefined;
            }
        });
        return running;
    }

    dispose(): void {
        this.listeners.clear();
    }
}

/**
 * 按条目分文件存储引擎：每个条目独立存储为 `${filePrefix}${itemId}`（默认 `feature-<id>`）。
 * 与 `some-settings-siyuan` 的 `ConfigStore` 语义完全一致，支持并发预读、写后读回校验与原子导入回滚。
 */
export class MultiFileConfigStore implements SettingsStoreAdapter {
    private readonly plugin: Plugin;
    private readonly filePrefix: string;
    private readonly verifyWrite: boolean;
    private readonly internalFiles: Set<string>;
    private readonly allItemsMap = new Map<string, NormalizedSettingsItem>();
    private readonly log: PanelLogger;
    private readonly entries = new Map<string, StoreEntry>();
    private readonly listeners = new Map<string, Set<() => void>>();
    private readonly patchQueues = new Map<string, Promise<void>>();
    private readonly prefetched = new Map<string, Promise<{stored?: unknown; error?: unknown;}>>();
    private exclusive?: Promise<void>;
    private clearing?: Promise<void>;

    constructor(plugin: Plugin, options: MultiFileStoreOptions = {}) {
        this.plugin = plugin;
        this.filePrefix = options.filePrefix ?? "feature-";
        this.verifyWrite = options.verifyWrite !== false;
        this.internalFiles = new Set(options.internalFiles ?? ["collapse-state", "panel-state"]);
        this.log = createPanelLogger(`${plugin.name}:multi-store`, options);
        for (const item of options.allItems ?? []) {
            const normalized = normalizeItem(item);
            this.allItemsMap.set(normalized.id, normalized);
        }
    }

    storageNameOf(itemId: string): string {
        return `${this.filePrefix}${itemId}`;
    }

    private idOfStoredFile(fileName: string): string | undefined {
        const base = fileName.endsWith(".json") ? fileName.slice(0, -".json".length) : fileName;
        const id = base.startsWith(this.filePrefix) ? base.slice(this.filePrefix.length) : "";
        return isSafeId(id) ? id : undefined;
    }

    /** 并发预读一批条目的配置文件。 */
    async prefetch(items: readonly SettingsItemInput[]): Promise<void> {
        const normalized = items.map(normalizeItem);
        const pending = new Map<string, (read: {stored?: unknown; error?: unknown;}) => void>();
        for (const item of normalized) {
            this.allItemsMap.set(item.id, item);
            let resolve: (read: {stored?: unknown; error?: unknown;}) => void = () => undefined;
            const promise = new Promise<{stored?: unknown; error?: unknown;}>((done) => {
                resolve = done;
            });
            pending.set(item.id, resolve);
            this.prefetched.set(item.id, promise);
        }
        void mapLimit(normalized, CONFIG_IO_CONCURRENCY, async (item) => {
            const done = pending.get(item.id);
            try {
                done?.({stored: await this.plugin.loadData(this.storageNameOf(item.id))});
            } catch (error) {
                done?.({error});
            }
        }).catch((error: unknown) => {
            pending.forEach((done) => done({error}));
        });
    }

    /** 批量并发预读并注册全部条目。 */
    async load(items: readonly SettingsItemInput[]): Promise<void> {
        await this.prefetch(items);
        for (const item of items) {
            await this.register(item);
        }
    }

    /** 注册单个条目并加载其磁盘配置。 */
    async register(input: SettingsItemInput): Promise<ItemConfig> {
        const item = normalizeItem(input);
        this.allItemsMap.set(item.id, item);
        const config = await this.readNormalizedConfig(item);
        const entry: StoreEntry = {item, config};
        this.entries.set(item.id, entry);
        return {...entry.config};
    }

    private async readNormalizedConfig(item: NormalizedSettingsItem): Promise<ItemConfig> {
        let stored: unknown = null;
        const prefetched = this.prefetched.get(item.id);
        this.prefetched.delete(item.id);
        if (prefetched) {
            const read = await prefetched;
            if ("error" in read) {
                this.log.warn(`cannot read ${this.storageNameOf(item.id)}; using defaults`, read.error);
            } else {
                stored = read.stored;
            }
        } else {
            try {
                stored = await this.plugin.loadData(this.storageNameOf(item.id));
            } catch (error) {
                this.log.warn(`cannot read ${this.storageNameOf(item.id)}; using defaults`, error);
            }
        }
        if (typeof stored === "string") {
            stored = null;
        }
        const warnings: string[] = [];
        const normalized = normalizeConfig(item.settings, stored, (msg) => warnings.push(msg));
        warnings.forEach((warning) => this.log.warn(`${item.id}: ${warning}`));
        return normalized;
    }

    get(itemId: string): ItemConfig {
        const entry = this.entries.get(itemId);
        return entry ? {...entry.config} : {};
    }

    subscribe(itemId: string, listener: () => void): () => void {
        const set = this.listeners.get(itemId) ?? new Set<() => void>();
        set.add(listener);
        this.listeners.set(itemId, set);
        return () => set.delete(listener);
    }

    private notify(itemId: string): void {
        this.listeners.get(itemId)?.forEach((listener) => listener());
        if (itemId !== "*") {
            this.listeners.get("*")?.forEach((listener) => listener());
        }
    }

    async readRaw(itemId: string): Promise<unknown> {
        return readStoredFile(this.plugin, this.storageNameOf(itemId), this.log);
    }

    private async storedFiles(): Promise<{id: string; storageName: string;}[]> {
        const files: {id: string; storageName: string;}[] = [];
        for (const storageName of await listStoredFiles(this.plugin, this.log)) {
            if (this.internalFiles.has(storageName)) {
                continue;
            }
            const id = this.idOfStoredFile(storageName);
            if (id === undefined) {
                continue;
            }
            files.push({id, storageName});
        }
        return files;
    }

    private itemOfAny(id: string): NormalizedSettingsItem | undefined {
        return this.entries.get(id)?.item ?? this.allItemsMap.get(id);
    }

    private async writeFiles(files: {storageName: string; value: ItemConfig;}[]): Promise<void> {
        const problems = await mapLimit(files, CONFIG_IO_CONCURRENCY, async ({storageName, value}) => {
            const status = await writeStoredFile(this.plugin, storageName, value, this.log);
            if (!status.ok) {
                return `${storageName}: ${status.detail}`;
            }
            if (!this.verifyWrite) {
                return "";
            }
            const readBack = await readStoredFile(this.plugin, storageName, this.log);
            const detail = describeMismatch(value, readBack);
            if (detail) {
                return `${storageName}: ${detail}`;
            }
            return "";
        });
        const failed = problems.filter(Boolean);
        if (failed.length > 0) {
            throw attachProblems(failed);
        }
    }

    async patch(itemId: string, patch: ItemConfig): Promise<void> {
        if (this.exclusive) {
            this.log.warn(`${itemId}: store is in exclusive operation, dropping patch`, patch);
            return;
        }
        const previousQueue = this.patchQueues.get(itemId) ?? Promise.resolve();
        const queued = previousQueue.catch((): void => undefined).then(() => this.applyPatch(itemId, patch));
        this.patchQueues.set(itemId, queued);
        try {
            await queued;
        } finally {
            if (this.patchQueues.get(itemId) === queued) {
                this.patchQueues.delete(itemId);
            }
        }
    }

    private async applyPatch(itemId: string, patch: ItemConfig): Promise<void> {
        const entry = this.entries.get(itemId);
        if (!entry) {
            return;
        }
        const previous = entry.config;
        const warnings: string[] = [];
        const next = normalizeConfig(
            entry.item.settings,
            {...previous, ...patch},
            (msg) => warnings.push(msg),
        );
        warnings.forEach((warning) => this.log.warn(`${itemId}: ${warning}`));
        if (sameConfig(previous, next)) {
            return;
        }
        entry.config = next;
        try {
            await this.writeFiles([{storageName: this.storageNameOf(itemId), value: next}]);
        } catch (error) {
            if (entry.config === next) {
                entry.config = previous;
            }
            throw error;
        }
        this.notify(itemId);
    }

    clearAll(): Promise<void> {
        if (this.clearing) {
            return this.clearing;
        }
        const running = this.withExclusive(() => this.runClearAll()).finally(() => {
            if (this.clearing === running) {
                this.clearing = undefined;
            }
        });
        this.clearing = running;
        return running;
    }

    private async runClearAll(): Promise<void> {
        await this.drainPatches();
        const files = await this.storedFiles();
        const outcomes = await mapLimit(
            files,
            CONFIG_IO_CONCURRENCY,
            async ({storageName}) => ({storageName, status: await removeStoredFile(this.plugin, storageName, this.log)}),
        );
        const failed: string[] = [];
        const cleared: string[] = [];
        outcomes.forEach(({storageName, status}, index) => {
            if (status.ok) {
                cleared.push(files[index].id);
                return;
            }
            failed.push(`${storageName}: ${status.detail}`);
        });
        for (const id of cleared) {
            const entry = this.entries.get(id);
            if (!entry) {
                continue;
            }
            entry.config = defaultConfig(entry.item.settings);
            this.notify(id);
        }
        if (failed.length > 0) {
            throw attachProblems(failed);
        }
    }

    async exportAll(): Promise<Record<string, ItemConfig>> {
        const result: Record<string, ItemConfig> = {};
        const files = await this.storedFiles();
        const reads = await mapLimit(
            files,
            CONFIG_IO_CONCURRENCY,
            async ({storageName}) => ({storageName, stored: await readStoredFile(this.plugin, storageName, this.log)}),
        );
        reads.forEach(({stored}, index) => {
            if (isPlainObject(stored)) {
                result[files[index].id] = stored;
            }
        });
        return result;
    }

    async importMany(input: Record<string, unknown>): Promise<{applied: string[]; skipped: string[];}> {
        return this.withExclusive(() => this.runImport(input));
    }

    private async runImport(input: Record<string, unknown>): Promise<{applied: string[]; skipped: string[];}> {
        await this.drainPatches();
        const applied: string[] = [];
        const skipped: string[] = [];
        const known: {id: string; value: ItemConfig;}[] = [];
        const foreign: {id: string; value: ItemConfig;}[] = [];
        for (const id of Object.keys(input)) {
            if (!isSafeId(id) || !isPlainObject(input[id])) {
                skipped.push(id);
                continue;
            }
            (this.itemOfAny(id) ? known : foreign).push({id, value: input[id] as ItemConfig});
            applied.push(id);
        }
        const prepared: {id: string; value: ItemConfig;}[] = [];
        const problems: string[] = [];
        for (const {id, value} of known) {
            const item = this.itemOfAny(id);
            if (!item) {
                continue;
            }
            const warnings: string[] = [];
            const config = normalizeConfig(item.settings, value, (msg) => warnings.push(msg));
            warnings.forEach((w) => problems.push(`${id}: ${w}`));
            prepared.push({id, value: config});
        }
        if (problems.length > 0) {
            throw attachProblems(problems);
        }
        const files = [...prepared, ...foreign].map(({id, value}) => ({
            storageName: this.storageNameOf(id),
            value,
        }));
        const snapshotReads = await mapLimit(files, CONFIG_IO_CONCURRENCY, async ({storageName}) => ({
            storageName,
            read: await readStoredFileChecked(this.plugin, storageName, this.log),
        }));
        const snapshotProblems = snapshotReads
            .filter((entry): entry is {storageName: string; read: {ok: false; error: unknown;};} => !entry.read.ok)
            .map(({storageName, read}) =>
                `${storageName}: cannot read previous state (${
                    read.error instanceof Error ? read.error.message : String(read.error)
                })`
            );
        if (snapshotProblems.length > 0) {
            throw attachProblems(snapshotProblems);
        }
        const snapshot = snapshotReads.map(({storageName, read}) => ({
            storageName,
            previous: read.ok ? read.value : null,
        }));
        try {
            await this.writeFiles(files);
        } catch (error) {
            const restoreProblems = await this.restoreFiles(snapshot);
            if (restoreProblems.length > 0) {
                const written = (error as {problems?: string[];}).problems ?? [String(error)];
                throw attachProblems([...written, ...restoreProblems]);
            }
            throw error;
        }
        for (const {id, value} of prepared) {
            const entry = this.entries.get(id);
            if (entry) {
                entry.config = value;
            }
            this.notify(id);
        }
        return {applied, skipped};
    }

    private async restoreFiles(snapshot: {storageName: string; previous: unknown;}[]): Promise<string[]> {
        const failed = await mapLimit(snapshot, CONFIG_IO_CONCURRENCY, async ({storageName, previous}) => {
            const status = previous === null ?
                await removeStoredFile(this.plugin, storageName, this.log) :
                await writeStoredFile(this.plugin, storageName, previous, this.log);
            return status.ok ? "" : `${storageName}: cannot restore (${status.detail})`;
        });
        return failed.filter(Boolean);
    }

    private async drainPatches(): Promise<void> {
        while (this.patchQueues.size > 0) {
            await Promise.all([...this.patchQueues.values()].map((p) => p.catch((): void => undefined)));
        }
    }

    private async withExclusive<T>(task: () => Promise<T>): Promise<T> {
        while (this.exclusive) {
            await this.exclusive;
        }
        const running = task();
        const gate = running.then((): void => undefined, (): void => undefined);
        this.exclusive = gate;
        void gate.then(() => {
            if (this.exclusive === gate) {
                this.exclusive = undefined;
            }
        });
        return running;
    }

    dispose(): void {
        this.listeners.clear();
        this.prefetched.clear();
    }
}
