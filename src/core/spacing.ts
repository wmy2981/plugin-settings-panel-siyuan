/**
 * 四向间距盒子（`kind: "spacing"`）纯逻辑与归一化工具。
 */
import type {SettingField, SpacingPreset, SpacingSide, SpacingValue} from "../types";

export type SpacingField = Extract<SettingField, {kind: "spacing";}>;

export const SPACING_SIDES: readonly SpacingSide[] = ["top", "right", "bottom", "left"];

const roundClean = (value: number): number => {
    const rounded = Math.round(value * 10_000) / 10_000;
    return Object.is(rounded, -0) ? 0 : rounded;
};

/** 解析四向间距字段的数值上下界。 */
export const resolveSpacingBounds = (
    field: Pick<SpacingField, "min" | "max" | "allowNegative">,
): {min?: number; max?: number;} => {
    const allowNegative = field.allowNegative === true;
    const min = typeof field.min === "number" && Number.isFinite(field.min) ?
        (allowNegative ? field.min : Math.max(0, field.min)) :
        (allowNegative ? undefined : 0);
    const rawMax = typeof field.max === "number" && Number.isFinite(field.max) ? field.max : undefined;
    const max = rawMax !== undefined && min !== undefined && rawMax < min ? min : rawMax;
    return {min, max};
};

/** 判定四向间距是否持久化 `unit` 字段。 */
export const shouldStoreSpacingUnit = (
    field: Pick<SpacingField, "storeUnit" | "units" | "default">,
): boolean => {
    if (field.storeUnit !== undefined) {
        return field.storeUnit;
    }
    return (Array.isArray(field.units) && field.units.length > 0) || typeof field.default?.unit === "string";
};

/** 判定四向间距是否持久化 `linked` 字段。 */
export const shouldStoreSpacingLinked = (
    field: Pick<SpacingField, "storeLinked" | "default">,
): boolean => {
    if (field.storeLinked !== undefined) {
        return field.storeLinked;
    }
    return typeof field.default?.linked === "boolean";
};

/** 解析四向间距字段允许的单位列表。 */
export const resolveSpacingUnits = (
    field: Pick<SpacingField, "units" | "unit" | "default">,
): string[] => {
    if (Array.isArray(field.units) && field.units.length > 0) {
        const out: string[] = [];
        for (const u of field.units) {
            const clean = u.trim();
            if (clean && !out.includes(clean)) {
                out.push(clean);
            }
        }
        if (out.length > 0) {
            return out;
        }
    }
    const fallback = (field.unit ?? field.default?.unit ?? "").trim();
    return fallback ? [fallback] : [];
};

/** 对单边数值进行边界与整数约束。 */
export const clampSpacingNumber = (
    value: number,
    field: Pick<SpacingField, "min" | "max" | "allowNegative" | "allowDecimal">,
): number => {
    const {min, max} = resolveSpacingBounds(field);
    let num = Number.isFinite(value) ? value : 0;
    if (min !== undefined) {
        num = Math.max(min, num);
    }
    if (max !== undefined) {
        num = Math.min(max, num);
    }
    if (field.allowDecimal !== true) {
        num = Math.round(num);
        if (min !== undefined) {
            num = Math.max(min, num);
        }
        if (max !== undefined) {
            num = Math.min(max, num);
        }
    }
    return roundClean(num);
};

/** 归一化四向间距持久化值。 */
export const normalizeSpacingValue = (
    raw: unknown,
    field: Pick<
        SpacingField,
        "default" | "min" | "max" | "allowNegative" | "allowDecimal" | "unit" | "units" | "storeUnit" | "storeLinked" | "defaultLinked"
    >,
): {value: SpacingValue; valid: boolean;} => {
    const storeUnit = shouldStoreSpacingUnit(field);
    const storeLinked = shouldStoreSpacingLinked(field);
    const allowedUnits = resolveSpacingUnits(field);
    const defaultUnit = (field.default?.unit ?? field.unit ?? allowedUnits[0] ?? "").trim();

    const build = (source: Partial<SpacingValue>): SpacingValue => {
        const out: SpacingValue = {
            top: clampSpacingNumber(typeof source.top === "number" ? source.top : 0, field),
            right: clampSpacingNumber(typeof source.right === "number" ? source.right : 0, field),
            bottom: clampSpacingNumber(typeof source.bottom === "number" ? source.bottom : 0, field),
            left: clampSpacingNumber(typeof source.left === "number" ? source.left : 0, field),
        };
        if (storeUnit) {
            const rawUnit = typeof source.unit === "string" ? source.unit.trim() : "";
            out.unit = rawUnit && (allowedUnits.length === 0 || allowedUnits.includes(rawUnit)) ?
                rawUnit :
                defaultUnit;
        }
        if (storeLinked) {
            out.linked = typeof source.linked === "boolean" ?
                source.linked :
                (field.default?.linked ?? field.defaultLinked === true);
        }
        return out;
    };

    const fallback = build(field.default ?? {top: 0, right: 0, bottom: 0, left: 0});
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        return {value: fallback, valid: false};
    }
    const rec = raw as Record<string, unknown>;
    const allFinite = SPACING_SIDES.every((side) => typeof rec[side] === "number" && Number.isFinite(rec[side]));
    if (!allFinite) {
        return {value: fallback, valid: false};
    }
    return {
        value: build({
            top: rec.top as number,
            right: rec.right as number,
            bottom: rec.bottom as number,
            left: rec.left as number,
            unit: typeof rec.unit === "string" ? rec.unit : undefined,
            linked: typeof rec.linked === "boolean" ? rec.linked : undefined,
        }),
        valid: true,
    };
};

/** 在联动模式下按修改边推导新的四向数值。 */
export const applySpacingSideChange = (
    current: SpacingValue,
    side: SpacingSide,
    nextNumber: number,
    linked: boolean,
    linkMode: "all" | "axis" = "all",
): SpacingValue => {
    if (!linked) {
        return {...current, [side]: nextNumber};
    }
    if (linkMode === "axis") {
        if (side === "top" || side === "bottom") {
            return {...current, top: nextNumber, bottom: nextNumber};
        }
        return {...current, right: nextNumber, left: nextNumber};
    }
    return {...current, top: nextNumber, right: nextNumber, bottom: nextNumber, left: nextNumber};
};

/** 将预设项展开为完整 `SpacingValue`。 */
export const resolveSpacingPreset = (
    preset: SpacingPreset,
    current: SpacingValue,
    field: Pick<
        SpacingField,
        "default" | "min" | "max" | "allowNegative" | "allowDecimal" | "unit" | "units" | "storeUnit" | "storeLinked" | "defaultLinked"
    >,
): SpacingValue => {
    if (typeof preset.value === "number") {
        const n = clampSpacingNumber(preset.value, field);
        return normalizeSpacingValue(
            {...current, top: n, right: n, bottom: n, left: n},
            field,
        ).value;
    }
    return normalizeSpacingValue({...current, ...preset.value}, field).value;
};

/** 判断四向间距四边是否全部相等。 */
export const isSpacingUniform = (value: SpacingValue): boolean =>
    value.top === value.right && value.right === value.bottom && value.bottom === value.left;
