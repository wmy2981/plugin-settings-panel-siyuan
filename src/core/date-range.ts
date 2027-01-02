/**
 * 日期 / 时间区间选择器（`kind: "date-range"`）纯逻辑与校验工具。
 */
import type {DatePickerMode, DateRangePreset, DateRangeValue, SettingField} from "../types";

export type DateRangeField = Extract<SettingField, {kind: "date-range";}>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}(?::\d{2})?$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;

const isValidSingleDateString = (raw: string, mode: DatePickerMode): boolean => {
    if (raw === "") {
        return true;
    }
    if (mode === "time") {
        if (!TIME_RE.test(raw)) {
            return false;
        }
        const [h, m, s = "0"] = raw.split(":");
        const hh = Number(h);
        const mm = Number(m);
        const ss = Number(s);
        return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59;
    }
    if (mode === "datetime-local") {
        if (!DATETIME_RE.test(raw)) {
            return false;
        }
        const [datePart, timePart] = raw.split("T");
        return isValidSingleDateString(datePart, "date") && isValidSingleDateString(timePart, "time");
    }
    if (!DATE_RE.test(raw)) {
        return false;
    }
    const [y, m, d] = raw.split("-").map(Number);
    const probe = new Date(Date.UTC(y, m - 1, d));
    return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
};

/** 将同一 `mode` 下的日期/时间字符串转为可比较的数值键（无时区漂移）。 */
const comparableDateKey = (value: string, mode: DatePickerMode): string => {
    if (mode === "time") {
        return value.length === 5 ? `${value}:00` : value;
    }
    if (mode === "datetime-local") {
        return value.length === 16 ? `${value}:00` : value;
    }
    return value;
};

export type DateRangeValidationError =
    | "required"
    | "partial"
    | "order"
    | "same"
    | "min"
    | "max"
    | null;

/** 校验日期/时间区间合法性，返回结构化错误码或 `null`。 */
export const validateDateRangeBounds = (
    value: DateRangeValue,
    field: Pick<
        DateRangeField,
        "mode" | "min" | "max" | "allowCrossMidnight" | "allowSame" | "allowEmpty" | "required" | "allowPartial"
    >,
): DateRangeValidationError => {
    const mode = field.mode ?? "date";
    const start = value.start.trim();
    const end = value.end.trim();
    const required = field.required === true || field.allowEmpty === false;
    const allowPartial = field.allowPartial === true;
    const allowSame = field.allowSame !== false;
    const allowCrossMidnight = mode === "time" && field.allowCrossMidnight === true;

    if (start === "" && end === "") {
        return required ? "required" : null;
    }
    if ((start === "" || end === "") && !allowPartial) {
        return "partial";
    }
    const min = field.min?.trim() || "";
    const max = field.max?.trim() || "";
    if (min && start && comparableDateKey(start, mode) < comparableDateKey(min, mode)) {
        return "min";
    }
    if (min && end && comparableDateKey(end, mode) < comparableDateKey(min, mode)) {
        return "min";
    }
    if (max && start && comparableDateKey(start, mode) > comparableDateKey(max, mode)) {
        return "max";
    }
    if (max && end && comparableDateKey(end, mode) > comparableDateKey(max, mode)) {
        return "max";
    }
    if (start && end) {
        const sKey = comparableDateKey(start, mode);
        const eKey = comparableDateKey(end, mode);
        if (sKey === eKey && !allowSame) {
            return "same";
        }
        if (sKey > eKey && !allowCrossMidnight) {
            return "order";
        }
    }
    return null;
};

/** 判定日期/时间区间控件是否允许清空。 */
export const isDateRangeClearable = (
    field: Pick<DateRangeField, "clearable" | "required" | "allowEmpty">,
): boolean => {
    if (field.required === true || field.allowEmpty === false) {
        return false;
    }
    return field.clearable !== false;
};

/** 归一化日期/时间区间持久化值 `{ start, end }`。 */
export const normalizeDateRangeValue = (
    raw: unknown,
    field: Pick<
        DateRangeField,
        "default" | "mode" | "min" | "max" | "allowCrossMidnight" | "allowSame" | "allowEmpty" | "required" | "allowPartial"
    >,
): {value: DateRangeValue; valid: boolean;} => {
    const mode = field.mode ?? "date";
    const sanitize = (input: unknown): DateRangeValue | undefined => {
        if (typeof input !== "object" || input === null || Array.isArray(input)) {
            return undefined;
        }
        const obj = input as Record<string, unknown>;
        if (typeof obj.start !== "string" || typeof obj.end !== "string") {
            return undefined;
        }
        const start = obj.start.trim();
        const end = obj.end.trim();
        if (!isValidSingleDateString(start, mode) || !isValidSingleDateString(end, mode)) {
            return undefined;
        }
        return {start, end};
    };

    const fallbackRaw = sanitize(field.default) ?? {start: "", end: ""};
    const parsed = sanitize(raw);
    if (!parsed) {
        return {value: fallbackRaw, valid: false};
    }
    const err = validateDateRangeBounds(parsed, field);
    if (err !== null) {
        // 允许空默认值回落，避免非法起止入库
        return {value: fallbackRaw, valid: false};
    }
    return {value: parsed, valid: true};
};

/** 解析快捷预设项的实时区间值。 */
export const resolveDateRangePreset = (preset: DateRangePreset): DateRangeValue => {
    if ("resolve" in preset) {
        const val = preset.resolve();
        return {
            start: typeof val?.start === "string" ? val.start.trim() : "",
            end: typeof val?.end === "string" ? val.end.trim() : "",
        };
    }
    return {
        start: preset.start.trim(),
        end: preset.end.trim(),
    };
};

/** 判断两个区间值是否一致。 */
export const sameDateRangeValue = (a: DateRangeValue, b: DateRangeValue): boolean =>
    a.start === b.start && a.end === b.end;
