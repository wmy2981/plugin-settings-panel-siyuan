/**
 * 双端区间滑块（`kind: "range"`）纯逻辑：范围归一化、步长对齐、最小/最大间距约束、推动/交叉模式与刻度计算。
 */
import type {RangeTick, RangeValue, SettingField} from "../types";

export interface ResolvedRangeBounds {
    min: number;
    max: number;
    step: number;
    minGap: number;
    maxGap?: number;
}

export interface ResolvedRangeTick {
    value: number;
    label: string;
    progress: number;
}

export type RangeFieldBoundsLike = Pick<
    Extract<SettingField, {kind: "range";}>,
    "min" | "max" | "step" | "minGap" | "maxGap"
>;

export type RangeFieldMoveLike = Pick<
    Extract<SettingField, {kind: "range";}>,
    "min" | "max" | "step" | "minGap" | "maxGap" | "pushable" | "allowCross"
>;

const decimalPlaces = (value: number): number => {
    const text = String(value).toLowerCase();
    if (text.includes("e-")) {
        const [base, exp] = text.split("e-");
        const baseDecimals = base.includes(".") ? base.split(".")[1].length : 0;
        return baseDecimals + Number(exp);
    }
    return text.includes(".") ? text.split(".")[1].length : 0;
};

const roundPrecision = (value: number, decimals: number): number => {
    const rounded = Number(value.toFixed(decimals));
    return rounded === 0 ? 0 : rounded;
};

/** 解析双端区间滑块的有效边界、步长与间距限制。 */
export const resolveRangeBounds = (field: RangeFieldBoundsLike): ResolvedRangeBounds => {
    const min = typeof field.min === "number" && Number.isFinite(field.min) ? field.min : 0;
    const rawMax = typeof field.max === "number" && Number.isFinite(field.max) ? field.max : 100;
    const max = rawMax < min ? min : rawMax;
    const step = typeof field.step === "number" && Number.isFinite(field.step) && field.step > 0 ? field.step : 1;
    const span = max - min;
    const rawMinGap = typeof field.minGap === "number" && Number.isFinite(field.minGap) && field.minGap > 0 ?
        field.minGap :
        0;
    const minGap = Math.min(span, rawMinGap);
    const rawMaxGap = typeof field.maxGap === "number" && Number.isFinite(field.maxGap) && field.maxGap >= 0 ?
        field.maxGap :
        undefined;
    const maxGap = rawMaxGap !== undefined ? Math.min(span, Math.max(minGap, rawMaxGap)) : undefined;
    return {min, max, step, minGap, maxGap};
};

/** 将单个区间端点值钳制到 `[min, max]` 并按 `step` 对齐，消除浮点误差。 */
export const snapRangePoint = (value: number, bounds: Pick<ResolvedRangeBounds, "min" | "max" | "step">): number => {
    const {min, max, step} = bounds;
    const clamped = Math.min(max, Math.max(min, value));
    const steps = Math.round((clamped - min) / step);
    let snapped = min + steps * step;
    if (snapped > max + step * 1e-9) {
        snapped = min + Math.floor((max - min) / step + 1e-9) * step;
    }
    snapped = Math.min(max, Math.max(min, snapped));
    const decimals = Math.min(10, Math.max(decimalPlaces(min), decimalPlaces(step)));
    return roundPrecision(snapped, decimals);
};

/** 归一化双端区间值 `[start, end]`：排序、步长对齐并强制满足 `min <= start <= end <= max` 与 `minGap`/`maxGap`。 */
export const normalizeRangeValue = (
    raw: unknown,
    field: RangeFieldBoundsLike & {default?: RangeValue;},
): {value: [number, number]; valid: boolean;} => {
    const bounds = resolveRangeBounds(field);
    const {min, max, step, minGap, maxGap} = bounds;
    const decimals = Math.min(10, Math.max(decimalPlaces(min), decimalPlaces(step), decimalPlaces(minGap)));

    const normalizePair = (a: number, b: number): [number, number] => {
        let start = snapRangePoint(Math.min(a, b), bounds);
        let end = snapRangePoint(Math.max(a, b), bounds);
        if (end - start < minGap - 1e-9) {
            const expandedEnd = snapRangePoint(start + minGap, bounds);
            if (expandedEnd - start >= minGap - 1e-9) {
                end = expandedEnd;
            } else {
                end = max;
                start = snapRangePoint(Math.max(min, end - minGap), bounds);
                if (end - start < minGap - 1e-9) {
                    start = min;
                }
            }
        }
        if (maxGap !== undefined && end - start > maxGap + 1e-9) {
            end = snapRangePoint(start + maxGap, bounds);
            if (end < start) {
                end = start;
            }
        }
        return [roundPrecision(start, decimals), roundPrecision(end, decimals)];
    };

    const isValidTuple = Array.isArray(raw) &&
        raw.length === 2 &&
        typeof raw[0] === "number" &&
        Number.isFinite(raw[0]) &&
        typeof raw[1] === "number" &&
        Number.isFinite(raw[1]);

    if (isValidTuple) {
        return {value: normalizePair(raw[0], raw[1]), valid: true};
    }

    const fallbackRaw = field.default;
    if (
        Array.isArray(fallbackRaw) &&
        fallbackRaw.length === 2 &&
        typeof fallbackRaw[0] === "number" &&
        Number.isFinite(fallbackRaw[0]) &&
        typeof fallbackRaw[1] === "number" &&
        Number.isFinite(fallbackRaw[1])
    ) {
        return {value: normalizePair(fallbackRaw[0], fallbackRaw[1]), valid: false};
    }
    return {value: normalizePair(min, max), valid: false};
};

/** 拖动或键盘调整单个手柄（`start` 或 `end`），自动维护 `minGap`/`maxGap`/`pushable`/`allowCross` 约束。 */
export const updateRangeThumb = (
    current: RangeValue,
    thumb: "start" | "end",
    target: number,
    field: RangeFieldMoveLike,
): {value: [number, number]; activeThumb: "start" | "end";} => {
    const bounds = resolveRangeBounds(field);
    const {min, max, step, minGap, maxGap} = bounds;
    const decimals = Math.min(10, Math.max(decimalPlaces(min), decimalPlaces(step), decimalPlaces(minGap)));
    const pushable = field.pushable === true;
    const allowCross = field.allowCross === true && minGap <= 0;

    let [start, end] = normalizeRangeValue(current, bounds).value;
    const snapped = snapRangePoint(target, bounds);

    if (thumb === "start") {
        if (allowCross && snapped > end) {
            let newStart = end;
            let newEnd = snapped;
            if (maxGap !== undefined && newEnd - newStart > maxGap + 1e-9) {
                if (pushable) {
                    newStart = snapRangePoint(newEnd - maxGap, bounds);
                } else {
                    newEnd = snapRangePoint(newStart + maxGap, bounds);
                }
            }
            return {
                value: [roundPrecision(newStart, decimals), roundPrecision(newEnd, decimals)],
                activeThumb: "end",
            };
        }
        let nextStart = snapped;
        let nextEnd = end;
        if (nextStart > nextEnd - minGap + 1e-9) {
            if (pushable) {
                nextEnd = snapRangePoint(Math.min(max, nextStart + minGap), bounds);
                if (nextEnd - nextStart < minGap - 1e-9) {
                    nextStart = snapRangePoint(nextEnd - minGap, bounds);
                }
            } else {
                nextStart = snapRangePoint(nextEnd - minGap, bounds);
            }
        }
        if (maxGap !== undefined && nextEnd - nextStart > maxGap + 1e-9) {
            if (pushable) {
                nextEnd = snapRangePoint(nextStart + maxGap, bounds);
            } else {
                nextStart = snapRangePoint(nextEnd - maxGap, bounds);
            }
        }
        if (nextStart > nextEnd) {
            nextStart = nextEnd;
        }
        return {
            value: [roundPrecision(nextStart, decimals), roundPrecision(nextEnd, decimals)],
            activeThumb: "start",
        };
    }

    if (allowCross && snapped < start) {
        let newStart = snapped;
        let newEnd = start;
        if (maxGap !== undefined && newEnd - newStart > maxGap + 1e-9) {
            if (pushable) {
                newEnd = snapRangePoint(newStart + maxGap, bounds);
            } else {
                newStart = snapRangePoint(newEnd - maxGap, bounds);
            }
        }
        return {
            value: [roundPrecision(newStart, decimals), roundPrecision(newEnd, decimals)],
            activeThumb: "start",
        };
    }
    let nextStart = start;
    let nextEnd = snapped;
    if (nextEnd < nextStart + minGap - 1e-9) {
        if (pushable) {
            nextStart = snapRangePoint(Math.max(min, nextEnd - minGap), bounds);
            if (nextEnd - nextStart < minGap - 1e-9) {
                nextEnd = snapRangePoint(nextStart + minGap, bounds);
            }
        } else {
            nextEnd = snapRangePoint(nextStart + minGap, bounds);
        }
    }
    if (maxGap !== undefined && nextEnd - nextStart > maxGap + 1e-9) {
        if (pushable) {
            nextStart = snapRangePoint(nextEnd - maxGap, bounds);
        } else {
            nextEnd = snapRangePoint(nextStart + maxGap, bounds);
        }
    }
    if (nextEnd < nextStart) {
        nextEnd = nextStart;
    }
    return {
        value: [roundPrecision(nextStart, decimals), roundPrecision(nextEnd, decimals)],
        activeThumb: "end",
    };
};

export interface RangeProgressConstraints {
    minGapProgress: number;
    maxGapProgress?: number;
    pushable?: boolean;
    allowCross?: boolean;
}

/** 在归一化进度空间 `[0, 1]` 内连续更新手柄位置与边缘过冲量，用于拖动过程中的零顿挫跟手动画。 */
export const updateRangeProgress = (
    current: readonly [number, number],
    thumb: "start" | "end",
    rawProgress: number,
    constraints: RangeProgressConstraints,
): {progress: [number, number]; activeThumb: "start" | "end"; overshootProgress: number;} => {
    const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
    const minGap = Math.max(0, Math.min(1, constraints.minGapProgress));
    const maxGap = constraints.maxGapProgress !== undefined ?
        Math.max(minGap, Math.min(1, constraints.maxGapProgress)) :
        undefined;
    const pushable = constraints.pushable === true;
    const allowCross = constraints.allowCross === true && minGap <= 1e-9;
    const [pStart, pEnd] = current;

    if (thumb === "start") {
        if (allowCross && rawProgress > pEnd) {
            let newStart = pEnd;
            let newEnd = clamp01(rawProgress);
            const overshootProgress = rawProgress > 1 ? rawProgress - 1 : 0;
            if (maxGap !== undefined && newEnd - newStart > maxGap) {
                if (pushable) {
                    newStart = Math.max(0, newEnd - maxGap);
                } else {
                    newEnd = Math.min(1, newStart + maxGap);
                }
            }
            return {progress: [newStart, newEnd], activeThumb: "end", overshootProgress};
        }
        let overshootProgress = 0;
        if (rawProgress < 0) {
            overshootProgress = rawProgress;
        } else if (pushable && rawProgress > 1 - minGap) {
            overshootProgress = rawProgress - (1 - minGap);
        } else if (!pushable && rawProgress > 1) {
            overshootProgress = rawProgress - 1;
        }
        let nextStart = clamp01(rawProgress);
        let nextEnd = pEnd;
        if (nextEnd - nextStart < minGap) {
            if (pushable) {
                nextEnd = Math.min(1, nextStart + minGap);
                nextStart = Math.max(0, nextEnd - minGap);
            } else {
                nextStart = Math.max(0, nextEnd - minGap);
            }
        }
        if (maxGap !== undefined && nextEnd - nextStart > maxGap) {
            if (pushable) {
                nextEnd = Math.min(1, nextStart + maxGap);
            } else {
                nextStart = Math.max(0, nextEnd - maxGap);
            }
        }
        if (nextStart > nextEnd) {
            nextStart = nextEnd;
        }
        return {progress: [nextStart, nextEnd], activeThumb: "start", overshootProgress};
    }

    if (allowCross && rawProgress < pStart) {
        let newStart = clamp01(rawProgress);
        let newEnd = pStart;
        const overshootProgress = rawProgress < 0 ? rawProgress : 0;
        if (maxGap !== undefined && newEnd - newStart > maxGap) {
            if (pushable) {
                newEnd = Math.min(1, newStart + maxGap);
            } else {
                newStart = Math.max(0, newEnd - maxGap);
            }
        }
        return {progress: [newStart, newEnd], activeThumb: "start", overshootProgress};
    }
    let overshootProgress = 0;
    if (rawProgress > 1) {
        overshootProgress = rawProgress - 1;
    } else if (pushable && rawProgress < minGap) {
        overshootProgress = rawProgress - minGap;
    } else if (!pushable && rawProgress < 0) {
        overshootProgress = rawProgress;
    }
    let nextStart = pStart;
    let nextEnd = clamp01(rawProgress);
    if (nextEnd - nextStart < minGap) {
        if (pushable) {
            nextStart = Math.max(0, nextEnd - minGap);
            nextEnd = Math.min(1, nextStart + minGap);
        } else {
            nextEnd = Math.min(1, nextStart + minGap);
        }
    }
    if (maxGap !== undefined && nextEnd - nextStart > maxGap) {
        if (pushable) {
            nextStart = Math.max(0, nextEnd - maxGap);
        } else {
            nextEnd = Math.min(1, nextStart + maxGap);
        }
    }
    if (nextEnd < nextStart) {
        nextEnd = nextStart;
    }
    return {progress: [nextStart, nextEnd], activeThumb: "end", overshootProgress};
};

/** 整体平移选中区间 `[start, end]`（保持区间跨度不变，并在到达上下边界时停止）。 */
export const shiftRangeTrack = (
    current: RangeValue,
    delta: number,
    field: RangeFieldBoundsLike,
): [number, number] => {
    const bounds = resolveRangeBounds(field);
    const {min, max, step} = bounds;
    const decimals = Math.min(10, Math.max(decimalPlaces(min), decimalPlaces(step)));
    const [start, end] = normalizeRangeValue(current, bounds).value;
    const width = end - start;
    const clampedDelta = Math.max(min - start, Math.min(max - end, delta));
    const snappedStart = snapRangePoint(start + clampedDelta, bounds);
    let nextStart = snappedStart;
    let nextEnd = roundPrecision(nextStart + width, decimals);
    if (nextEnd > max + 1e-9) {
        nextEnd = max;
        nextStart = snapRangePoint(max - width, bounds);
    }
    if (nextStart < min - 1e-9) {
        nextStart = min;
        nextEnd = snapRangePoint(min + width, bounds);
    }
    return [roundPrecision(nextStart, decimals), roundPrecision(nextEnd, decimals)];
};

/** 解析双端区间滑块的刻度点列表（优先使用显式 `ticks`，否则在 `showTicks` 时按 `tickCount` 均匀生成）。 */
export const resolveRangeTicks = (
    field: Pick<Extract<SettingField, {kind: "range";}>, "min" | "max" | "step" | "showTicks" | "tickCount" | "ticks">,
    formatLabel?: (value: number) => string,
): ResolvedRangeTick[] => {
    const bounds = resolveRangeBounds(field);
    const {min, max, step} = bounds;
    const span = max - min;
    if (field.ticks && field.ticks.length > 0) {
        const result: ResolvedRangeTick[] = [];
        for (const tick of field.ticks as readonly RangeTick[]) {
            if (typeof tick.value !== "number" || !Number.isFinite(tick.value)) {
                continue;
            }
            if (tick.value < min - 1e-9 || tick.value > max + 1e-9) {
                continue;
            }
            const progress = span > 0 ? Math.max(0, Math.min(1, (tick.value - min) / span)) : 0;
            result.push({
                value: tick.value,
                label: tick.label ?? (formatLabel ? formatLabel(tick.value) : String(tick.value)),
                progress,
            });
        }
        return result;
    }
    if (field.showTicks !== true) {
        return [];
    }
    const rawCount = typeof field.tickCount === "number" && Number.isFinite(field.tickCount) ?
        Math.round(field.tickCount) :
        5;
    const count = Math.max(2, Math.min(11, rawCount));
    const decimals = Math.min(10, Math.max(decimalPlaces(min), decimalPlaces(step)));
    const result: ResolvedRangeTick[] = [];
    for (let i = 0; i < count; i++) {
        const ratio = count > 1 ? i / (count - 1) : 0;
        const val = roundPrecision(min + span * ratio, decimals);
        result.push({
            value: val,
            label: formatLabel ? formatLabel(val) : String(val),
            progress: ratio,
        });
    }
    return result;
};
