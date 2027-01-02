/**
 * 轻量周期 / 定时选择器（`kind: "schedule"`）纯逻辑：
 * 标准 5 段 Cron 双向转换、合法性校验与未来触发时间计算（零外部依赖）。
 */
import type {
    ScheduleIntervalUnit,
    ScheduleMode,
    ScheduleValue,
    SettingField,
} from "../types";

export type ScheduleField = Extract<SettingField, {kind: "schedule";}>;

export const ALL_SCHEDULE_MODES: readonly ScheduleMode[] = [
    "interval",
    "daily",
    "weekly",
    "monthly",
    "cron",
];

const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** 判定 `schedule` 字段持久化格式是否为 Cron 字符串。 */
export const isScheduleCronFormat = (
    field: Pick<ScheduleField, "valueFormat" | "default">,
): boolean => field.valueFormat === "cron" || (field.valueFormat !== "object" && typeof field.default === "string");

/** 解析允许的调度模式列表。 */
export const resolveScheduleModes = (
    field: Pick<ScheduleField, "modes">,
): ScheduleMode[] => {
    const raw = Array.isArray(field.modes) && field.modes.length > 0 ? field.modes : ALL_SCHEDULE_MODES;
    const out: ScheduleMode[] = [];
    for (const mode of raw) {
        if ((ALL_SCHEDULE_MODES as readonly string[]).includes(mode) && !out.includes(mode)) {
            out.push(mode);
        }
    }
    return out.length > 0 ? out : ["interval", "daily", "weekly", "monthly", "cron"];
};

/** 解析固定间隔模式允许的单位。 */
export const resolveScheduleIntervalUnits = (
    field: Pick<ScheduleField, "intervalUnits">,
): ScheduleIntervalUnit[] => {
    const raw = Array.isArray(field.intervalUnits) && field.intervalUnits.length > 0 ?
        field.intervalUnits :
        (["minute", "hour"] as const);
    const out: ScheduleIntervalUnit[] = [];
    for (const unit of raw) {
        if ((unit === "minute" || unit === "hour") && !out.includes(unit)) {
            out.push(unit);
        }
    }
    return out.length > 0 ? out : ["minute", "hour"];
};

/** 解析并校验单个 5 段 Cron 字段（支持通配、步进、单值、区间与逗号列表）。 */
const parseCronField = (raw: string, min: number, max: number, mapSevenToZero = false): Set<number> | null => {
    const text = raw.trim();
    if (!text) {
        return null;
    }
    const result = new Set<number>();
    const parts = text.split(",");
    for (const part of parts) {
        const segment = part.trim();
        if (!segment) {
            return null;
        }
        const slashParts = segment.split("/");
        if (slashParts.length > 2) {
            return null;
        }
        let step = 1;
        if (slashParts.length === 2) {
            if (!/^\d+$/.test(slashParts[1])) {
                return null;
            }
            step = Number(slashParts[1]);
            if (!Number.isInteger(step) || step <= 0) {
                return null;
            }
        }
        const base = slashParts[0];
        let start = min;
        let end = max;
        if (base === "*") {
            start = min;
            end = max;
        } else if (base.includes("-")) {
            const rangeParts = base.split("-");
            if (rangeParts.length !== 2 || !/^\d+$/.test(rangeParts[0]) || !/^\d+$/.test(rangeParts[1])) {
                return null;
            }
            start = Number(rangeParts[0]);
            end = Number(rangeParts[1]);
            if (mapSevenToZero && end === 7 && start <= 7) {
                // 允许 1-7 / 5-7 表示含周日
                if (start > end || start < min || end > 7) {
                    return null;
                }
                for (let n = start; n <= end; n += step) {
                    result.add(n === 7 ? 0 : n);
                }
                continue;
            }
            if (start > end || start < min || end > max) {
                return null;
            }
        } else {
            if (!/^\d+$/.test(base)) {
                return null;
            }
            const num = Number(base);
            const normalized = mapSevenToZero && num === 7 ? 0 : num;
            if (normalized < min || normalized > max) {
                return null;
            }
            if (slashParts.length === 2) {
                start = normalized;
                end = max;
            } else {
                result.add(normalized);
                continue;
            }
        }
        for (let n = start; n <= end; n += step) {
            result.add(mapSevenToZero && n === 7 ? 0 : n);
        }
    }
    return result.size > 0 ? result : null;
};

interface ParsedCron {
    minutes: Set<number>;
    hours: Set<number>;
    doms: Set<number>;
    months: Set<number>;
    dows: Set<number>;
    domWildcard: boolean;
    dowWildcard: boolean;
}

/** 解析标准 5 段 Cron 表达式（`min hour dom month dow`）。 */
export const parseCronExpression = (cron: string): ParsedCron | null => {
    const tokens = cron.trim().split(/\s+/);
    if (tokens.length !== 5) {
        return null;
    }
    const minutes = parseCronField(tokens[0], 0, 59, false);
    const hours = parseCronField(tokens[1], 0, 23, false);
    const doms = parseCronField(tokens[2], 1, 31, false);
    const months = parseCronField(tokens[3], 1, 12, false);
    const dows = parseCronField(tokens[4], 0, 6, true);
    if (!minutes || !hours || !doms || !months || !dows) {
        return null;
    }
    return {
        minutes,
        hours,
        doms,
        months,
        dows,
        domWildcard: tokens[2].trim() === "*",
        dowWildcard: tokens[4].trim() === "*",
    };
};

/** 校验标准 5 段 Cron 表达式合法性。 */
export const validateCronExpression = (cron: string): boolean => parseCronExpression(cron) !== null;

const parseTimeHHMM = (raw?: string): {hour: number; minute: number;} => {
    const match = typeof raw === "string" ? TIME_HHMM_RE.exec(raw.trim()) : null;
    if (!match) {
        return {hour: 9, minute: 0};
    }
    return {hour: Number(match[1]), minute: Number(match[2])};
};

/** 将结构化 `ScheduleValue` 转换为标准 5 段 Cron 表达式。 */
export const scheduleToCron = (val: ScheduleValue): string => {
    if (val.mode === "cron") {
        return (val.cron ?? "").trim() || "0 9 * * *";
    }
    if (val.mode === "interval") {
        const unit = val.intervalUnit === "hour" ? "hour" : "minute";
        const rawInterval = typeof val.interval === "number" && Number.isFinite(val.interval) ?
            Math.max(1, Math.floor(val.interval)) :
            15;
        if (unit === "hour") {
            const h = Math.min(23, rawInterval);
            return h === 1 ? "0 * * * *" : `0 */${h} * * *`;
        }
        const m = Math.min(59, rawInterval);
        return m === 1 ? "* * * * *" : `*/${m} * * * *`;
    }
    const {hour, minute} = parseTimeHHMM(val.time);
    if (val.mode === "daily") {
        return `${minute} ${hour} * * *`;
    }
    if (val.mode === "weekly") {
        const days = Array.isArray(val.weekdays) ?
            [...new Set(val.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b) :
            [1];
        const dow = days.length > 0 ? days.join(",") : "1";
        return `${minute} ${hour} * * ${dow}`;
    }
    const dom = typeof val.monthDay === "number" && Number.isInteger(val.monthDay) ?
        Math.max(1, Math.min(31, val.monthDay)) :
        1;
    return `${minute} ${hour} ${dom} * *`;
};

/** 尝试将 5 段 Cron 表达式解析回可视化 `ScheduleValue`（无法映射时保留 `mode: "cron"`）。 */
export const cronToSchedule = (cron: string, allowedModes?: readonly ScheduleMode[]): ScheduleValue => {
    const clean = cron.trim().replace(/\s+/g, " ");
    const allow = (m: ScheduleMode): boolean => !allowedModes || allowedModes.includes(m);
    const tokens = clean.split(" ");
    if (tokens.length === 5) {
        const [minT, hourT, domT, monT, dowT] = tokens;
        if (monT === "*" && domT === "*" && dowT === "*") {
            if (allow("interval")) {
                if (minT === "*" && hourT === "*") {
                    return {mode: "interval", interval: 1, intervalUnit: "minute", cron: clean};
                }
                const minStep = /^\*\/(\d+)$/.exec(minT);
                if (minStep && hourT === "*") {
                    const n = Number(minStep[1]);
                    if (n >= 1 && n <= 59) {
                        return {mode: "interval", interval: n, intervalUnit: "minute", cron: clean};
                    }
                }
                if (minT === "0" && hourT === "*") {
                    return {mode: "interval", interval: 1, intervalUnit: "hour", cron: clean};
                }
                const hourStep = /^\*\/(\d+)$/.exec(hourT);
                if (minT === "0" && hourStep) {
                    const n = Number(hourStep[1]);
                    if (n >= 1 && n <= 23) {
                        return {mode: "interval", interval: n, intervalUnit: "hour", cron: clean};
                    }
                }
            }
            if (allow("daily") && /^\d+$/.test(minT) && /^\d+$/.test(hourT)) {
                const m = Number(minT);
                const h = Number(hourT);
                if (m >= 0 && m <= 59 && h >= 0 && h <= 23) {
                    return {mode: "daily", time: `${pad2(h)}:${pad2(m)}`, cron: clean};
                }
            }
        }
        if (allow("weekly") && monT === "*" && domT === "*" && dowT !== "*" && /^\d+$/.test(minT) && /^\d+$/.test(hourT)) {
            const m = Number(minT);
            const h = Number(hourT);
            const dowParts = dowT.split(",");
            if (m >= 0 && m <= 59 && h >= 0 && h <= 23 && dowParts.every((p) => /^[0-7]$/.test(p))) {
                const weekdays = [...new Set(dowParts.map((p) => (Number(p) === 7 ? 0 : Number(p))))].sort((a, b) => a - b);
                return {mode: "weekly", time: `${pad2(h)}:${pad2(m)}`, weekdays, cron: clean};
            }
        }
        if (allow("monthly") && monT === "*" && dowT === "*" && /^\d+$/.test(domT) && /^\d+$/.test(minT) && /^\d+$/.test(hourT)) {
            const m = Number(minT);
            const h = Number(hourT);
            const d = Number(domT);
            if (m >= 0 && m <= 59 && h >= 0 && h <= 23 && d >= 1 && d <= 31) {
                return {mode: "monthly", time: `${pad2(h)}:${pad2(m)}`, monthDay: d, cron: clean};
            }
        }
    }
    return {mode: "cron", cron: clean};
};

/** 归一化结构化 `ScheduleValue`（确保每类模式字段齐全且在允许范围内）。 */
export const normalizeScheduleObject = (
    input: Partial<ScheduleValue>,
    field: Pick<ScheduleField, "modes" | "intervalUnits" | "minInterval" | "maxInterval" | "allowDisable" | "allowMultipleWeekdays">,
): ScheduleValue => {
    const modes = resolveScheduleModes(field);
    const intervalUnits = resolveScheduleIntervalUnits(field);
    const minInterval = typeof field.minInterval === "number" && Number.isFinite(field.minInterval) && field.minInterval >= 1 ?
        Math.floor(field.minInterval) :
        1;
    const maxInterval = typeof field.maxInterval === "number" && Number.isFinite(field.maxInterval) && field.maxInterval >= minInterval ?
        Math.floor(field.maxInterval) :
        1440;

    const mode: ScheduleMode = input.mode && modes.includes(input.mode) ? input.mode : modes[0];
    const base: ScheduleValue = {mode};
    if (field.allowDisable) {
        base.enabled = input.enabled !== false;
    }

    if (mode === "interval") {
        const unit: ScheduleIntervalUnit = input.intervalUnit && intervalUnits.includes(input.intervalUnit) ?
            input.intervalUnit :
            intervalUnits[0];
        const rawN = typeof input.interval === "number" && Number.isFinite(input.interval) ?
            Math.floor(input.interval) :
            (unit === "hour" ? 1 : 15);
        const unitCap = unit === "hour" ? Math.min(maxInterval, 23) : Math.min(maxInterval, 59);
        const clamped = Math.max(minInterval, Math.min(Math.max(minInterval, unitCap), rawN));
        base.interval = clamped;
        base.intervalUnit = unit;
    } else if (mode === "daily") {
        const {hour, minute} = parseTimeHHMM(input.time);
        base.time = `${pad2(hour)}:${pad2(minute)}`;
    } else if (mode === "weekly") {
        const {hour, minute} = parseTimeHHMM(input.time);
        base.time = `${pad2(hour)}:${pad2(minute)}`;
        const rawDays = Array.isArray(input.weekdays) ?
            [...new Set(input.weekdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b) :
            [1];
        const validDays = rawDays.length > 0 ? rawDays : [1];
        base.weekdays = field.allowMultipleWeekdays === false ? [validDays[0]] : validDays;
    } else if (mode === "monthly") {
        const {hour, minute} = parseTimeHHMM(input.time);
        base.time = `${pad2(hour)}:${pad2(minute)}`;
        const rawDom = typeof input.monthDay === "number" && Number.isInteger(input.monthDay) ?
            input.monthDay :
            1;
        base.monthDay = Math.max(1, Math.min(31, rawDom));
    } else {
        const cronText = typeof input.cron === "string" && validateCronExpression(input.cron) ?
            input.cron.trim().replace(/\s+/g, " ") :
            "0 9 * * *";
        base.cron = cronText;
    }
    return base;
};

/** 归一化 `schedule` 字段持久化值（兼容 `"object"` 与 `"cron"` 双格式）。 */
export const normalizeScheduleValue = (
    raw: unknown,
    field: Pick<
        ScheduleField,
        "default" | "valueFormat" | "modes" | "intervalUnits" | "minInterval" | "maxInterval" | "allowDisable" | "allowMultipleWeekdays"
    >,
): {value: ScheduleValue | string; valid: boolean;} => {
    const cronFormat = isScheduleCronFormat(field);
    const modes = resolveScheduleModes(field);

    const resolveFallbackObj = (): ScheduleValue => {
        if (typeof field.default === "string") {
            return normalizeScheduleObject(cronToSchedule(field.default, modes), field);
        }
        return normalizeScheduleObject(field.default ?? {mode: modes[0]}, field);
    };

    if (cronFormat) {
        const fallbackCron = typeof field.default === "string" && validateCronExpression(field.default) ?
            field.default.trim().replace(/\s+/g, " ") :
            scheduleToCron(resolveFallbackObj());
        if (typeof raw === "string" && validateCronExpression(raw)) {
            return {value: raw.trim().replace(/\s+/g, " "), valid: true};
        }
        return {value: fallbackCron, valid: false};
    }

    const fallback = resolveFallbackObj();
    if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
        const obj = raw as Partial<ScheduleValue>;
        if (typeof obj.mode === "string" && (ALL_SCHEDULE_MODES as readonly string[]).includes(obj.mode)) {
            if (obj.mode === "cron" && (typeof obj.cron !== "string" || !validateCronExpression(obj.cron))) {
                return {value: fallback, valid: false};
            }
            return {value: normalizeScheduleObject(obj, field), valid: true};
        }
    }
    return {value: fallback, valid: false};
};

/**
 * 计算未来 `count` 次触发时间（基于本地时区）。
 * 对 `interval` 模式或任意标准 5 段 Cron 均精确计算，并设有安全步进上限避免死循环。
 */
export const computeNextScheduleRuns = (
    value: ScheduleValue | string,
    count = 3,
    fromDate: Date = new Date(),
): Date[] => {
    const limit = Math.max(0, Math.min(10, Math.floor(count)));
    if (limit === 0) {
        return [];
    }
    if (typeof value !== "string" && value.enabled === false) {
        return [];
    }
    const cron = typeof value === "string" ? value : scheduleToCron(value);
    const parsed = parseCronExpression(cron);
    if (!parsed) {
        return [];
    }

    const results: Date[] = [];
    const cursor = new Date(fromDate.getTime());
    cursor.setSeconds(0, 0);
    cursor.setMinutes(cursor.getMinutes() + 1);

    const maxYear = cursor.getFullYear() + 4;
    let guard = 0;
    const MAX_ITERATIONS = 400_000;

    while (results.length < limit && cursor.getFullYear() <= maxYear && guard < MAX_ITERATIONS) {
        guard += 1;
        const month = cursor.getMonth() + 1;
        if (!parsed.months.has(month)) {
            cursor.setMonth(cursor.getMonth() + 1, 1);
            cursor.setHours(0, 0, 0, 0);
            continue;
        }
        const dom = cursor.getDate();
        const dow = cursor.getDay();
        const dayMatch = parsed.domWildcard && parsed.dowWildcard ?
            true :
            (parsed.domWildcard ?
                parsed.dows.has(dow) :
                (parsed.dowWildcard ?
                    parsed.doms.has(dom) :
                    (parsed.doms.has(dom) || parsed.dows.has(dow))));
        if (!dayMatch) {
            cursor.setDate(cursor.getDate() + 1);
            cursor.setHours(0, 0, 0, 0);
            continue;
        }
        const hour = cursor.getHours();
        if (!parsed.hours.has(hour)) {
            cursor.setHours(hour + 1, 0, 0, 0);
            continue;
        }
        const minute = cursor.getMinutes();
        if (!parsed.minutes.has(minute)) {
            cursor.setMinutes(minute + 1, 0, 0);
            continue;
        }
        results.push(new Date(cursor.getTime()));
        cursor.setMinutes(minute + 1, 0, 0);
    }

    return results;
};

/** 将日期格式化为简洁的本地时间戳 `YYYY-MM-DD HH:mm`。 */
export const formatScheduleDate = (date: Date): string =>
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
