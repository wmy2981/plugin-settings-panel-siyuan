/**
 * 带单位换算的时长控件（`kind: "duration"`）纯逻辑与归一化工具。
 */
import type {DurationPreset, DurationUnit, SettingField} from "../types";

export type DurationField = Extract<SettingField, {kind: "duration";}>;

/** 标准时长单位顺序（从小到大）。 */
export const DURATION_UNITS: readonly DurationUnit[] = ["ms", "s", "min", "h", "d"];

/** 各单位对应的毫秒换算倍率。 */
export const DURATION_UNIT_MS: Readonly<Record<DurationUnit, number>> = {
    ms: 1,
    s: 1000,
    min: 60_000,
    h: 3_600_000,
    d: 86_400_000,
};

const roundClean = (value: number): number => {
    if (!Number.isFinite(value)) {
        return 0;
    }
    const rounded = Math.round(value * 1_000_000) / 1_000_000;
    return Object.is(rounded, -0) ? 0 : rounded;
};

/** 判定是否为合法的时长单位。 */
export const isDurationUnit = (value: unknown): value is DurationUnit =>
    typeof value === "string" && (DURATION_UNITS as readonly string[]).includes(value);

/** 解析字段允许切换的单位列表（保证非空且去重）。 */
export const resolveDurationUnits = (
    field: Pick<DurationField, "units" | "storageUnit">,
): DurationUnit[] => {
    const storageUnit = isDurationUnit(field.storageUnit) ? field.storageUnit : "ms";
    const list: DurationUnit[] = [];
    const seen = new Set<DurationUnit>();
    const raw = Array.isArray(field.units) && field.units.length > 0 ? field.units : DURATION_UNITS;
    for (const entry of raw) {
        if (isDurationUnit(entry) && !seen.has(entry)) {
            seen.add(entry);
            list.push(entry);
        }
    }
    if (list.length === 0) {
        list.push(storageUnit);
    }
    return list;
};

/** 在两个时长单位之间换算数值。 */
export const convertDuration = (value: number, from: DurationUnit, to: DurationUnit): number => {
    if (!Number.isFinite(value)) {
        return 0;
    }
    if (from === to) {
        return roundClean(value);
    }
    const ms = value * DURATION_UNIT_MS[from];
    return roundClean(ms / DURATION_UNIT_MS[to]);
};

/**
 * 为给定的持久化时长挑选最整洁的展示单位：
 * - 若关闭 `autoUnit` 且提供了合法的 `defaultDisplayUnit`，直接返回该单位；
 * - 否则从大到小优先寻找能整除当前值的单位，找不到则退回首个不小于 1 的单位或 `defaultDisplayUnit`/`storageUnit`。
 */
export const pickBestDurationUnit = (
    storageValue: number,
    field: Pick<DurationField, "units" | "storageUnit" | "defaultDisplayUnit" | "autoUnit">,
): DurationUnit => {
    const units = resolveDurationUnits(field);
    const storageUnit = isDurationUnit(field.storageUnit) ? field.storageUnit : "ms";
    const preferred = field.defaultDisplayUnit && units.includes(field.defaultDisplayUnit) ?
        field.defaultDisplayUnit :
        (units.includes(storageUnit) ? storageUnit : units[0]);

    if (field.autoUnit === false) {
        return preferred;
    }
    if (!Number.isFinite(storageValue) || storageValue === 0) {
        return preferred;
    }
    const absMs = Math.abs(storageValue * DURATION_UNIT_MS[storageUnit]);
    const sortedDesc = [...units].sort((a, b) => DURATION_UNIT_MS[b] - DURATION_UNIT_MS[a]);
    for (const unit of sortedDesc) {
        const converted = absMs / DURATION_UNIT_MS[unit];
        if (converted >= 1 && Math.abs(converted - Math.round(converted)) < 1e-6) {
            return unit;
        }
    }
    for (const unit of sortedDesc) {
        if (absMs >= DURATION_UNIT_MS[unit]) {
            return unit;
        }
    }
    return sortedDesc[sortedDesc.length - 1] ?? preferred;
};

/** 解析时长的有效边界（按 `storageUnit` 计）。 */
export const resolveDurationBounds = (
    field: Pick<DurationField, "min" | "max" | "allowZero">,
): {min: number; max?: number;} => {
    const allowZero = field.allowZero !== false;
    let min = typeof field.min === "number" && Number.isFinite(field.min) ?
        Math.max(0, field.min) :
        0;
    if (!allowZero && min <= 0) {
        min = 1;
    }
    const rawMax = typeof field.max === "number" && Number.isFinite(field.max) ?
        Math.max(0, field.max) :
        undefined;
    const max = rawMax !== undefined && rawMax < min ? min : rawMax;
    return {min, max};
};

/** 归一化时长持久化值（按 `storageUnit` 计）。 */
export const normalizeDurationValue = (
    raw: unknown,
    field: Pick<DurationField, "default" | "storageUnit" | "min" | "max" | "allowZero" | "allowDecimal">,
): {value: number; valid: boolean;} => {
    const storageUnit = isDurationUnit(field.storageUnit) ? field.storageUnit : "ms";
    const {min, max} = resolveDurationBounds(field);
    const coerce = (input: number): number => {
        let clamped = Math.max(min, input);
        if (max !== undefined) {
            clamped = Math.min(max, clamped);
        }
        if (storageUnit === "ms" || field.allowDecimal === false) {
            clamped = Math.round(clamped);
            clamped = Math.max(min, clamped);
            if (max !== undefined) {
                clamped = Math.min(max, clamped);
            }
        }
        return roundClean(clamped);
    };

    const fallback = typeof field.default === "number" && Number.isFinite(field.default) ?
        coerce(field.default) :
        min;

    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
        return {value: fallback, valid: false};
    }
    return {value: coerce(raw), valid: true};
};

/** 解析预设项为按 `storageUnit` 计的标准数值与展示文案。 */
export const resolveDurationPreset = (
    preset: DurationPreset,
    storageUnit: DurationUnit,
    formatUnit: (unit: DurationUnit) => string,
): {storageValue: number; displayUnit: DurationUnit; label: string;} => {
    if (typeof preset === "number") {
        const displayUnit = pickBestDurationUnit(preset, {storageUnit});
        const shown = convertDuration(preset, storageUnit, displayUnit);
        return {
            storageValue: roundClean(preset),
            displayUnit,
            label: `${shown} ${formatUnit(displayUnit)}`,
        };
    }
    const unit = isDurationUnit(preset.unit) ? preset.unit : storageUnit;
    const storageValue = convertDuration(preset.value, unit, storageUnit);
    const displayUnit = preset.unit && isDurationUnit(preset.unit) ?
        preset.unit :
        pickBestDurationUnit(storageValue, {storageUnit});
    const shown = convertDuration(storageValue, storageUnit, displayUnit);
    return {
        storageValue,
        displayUnit,
        label: preset.label ?? `${shown} ${formatUnit(displayUnit)}`,
    };
};

/** 将持久化数值格式化为可读数字串（去掉浮点尾巴）。 */
export const formatDurationNumber = (value: number): string => {
    const clean = roundClean(value);
    return String(clean);
};
