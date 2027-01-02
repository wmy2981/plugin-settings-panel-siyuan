/**
 * 颜色解析、Alpha 透明度转换与多格式输出纯逻辑（零依赖，全端可用）。
 * 支持 `#rgb` / `#rgba` / `#rrggbb` / `#rrggbbaa` / `rgb()` / `rgba()` / `hsl()` / `hsla()`。
 */
import type {ColorFormat, SettingField} from "../types";

export interface ParsedColor {
    /** 红色通道（`0..255` 整数）。 */
    r: number;
    /** 绿色通道（`0..255` 整数）。 */
    g: number;
    /** 蓝色通道（`0..255` 整数）。 */
    b: number;
    /** 透明度通道（`0..1`）。 */
    a: number;
}

export type ColorFieldLike = Pick<
    Extract<SettingField, {kind: "color";}>,
    "default" | "clearable" | "allowClear" | "alpha" | "format" | "alphaStep" | "omitOpaqueAlpha"
>;

const HEX_3_RE = /^#?([0-9a-f]{3})$/i;
const HEX_4_RE = /^#?([0-9a-f]{4})$/i;
const HEX_6_RE = /^#?([0-9a-f]{6})$/i;
const HEX_8_RE = /^#?([0-9a-f]{8})$/i;
const RGB_FN_RE = /^rgba?\(\s*([^)]+)\s*\)$/i;
const HSL_FN_RE = /^hsla?\(\s*([^)]+)\s*\)$/i;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const roundAlpha = (alpha: number): number => {
    const clamped = clamp(alpha, 0, 1);
    const rounded = Math.round(clamped * 10000) / 10000;
    return rounded === 0 ? 0 : rounded;
};

const toHexByte = (value: number): string => clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");

const parseChannel255 = (token: string): number | undefined => {
    const trimmed = token.trim();
    if (!trimmed) {
        return undefined;
    }
    if (trimmed.endsWith("%")) {
        const pct = Number(trimmed.slice(0, -1));
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            return undefined;
        }
        return Math.round((pct / 100) * 255);
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 255) {
        return undefined;
    }
    return Math.round(num);
};

const parsePercent = (token: string): number | undefined => {
    const trimmed = token.trim();
    if (!trimmed.endsWith("%")) {
        return undefined;
    }
    const num = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(num) || num < 0 || num > 100) {
        return undefined;
    }
    return num;
};

const parseHueDegrees = (token: string): number | undefined => {
    const trimmed = token.trim().toLowerCase();
    if (!trimmed) {
        return undefined;
    }
    let deg: number;
    if (trimmed.endsWith("deg")) {
        deg = Number(trimmed.slice(0, -3));
    } else if (trimmed.endsWith("turn")) {
        deg = Number(trimmed.slice(0, -4)) * 360;
    } else if (trimmed.endsWith("rad")) {
        deg = (Number(trimmed.slice(0, -3)) * 180) / Math.PI;
    } else if (trimmed.endsWith("grad")) {
        deg = Number(trimmed.slice(0, -4)) * 0.9;
    } else {
        deg = Number(trimmed);
    }
    if (!Number.isFinite(deg)) {
        return undefined;
    }
    return ((deg % 360) + 360) % 360;
};

const parseAlphaToken = (token: string): number | undefined => {
    const trimmed = token.trim();
    if (!trimmed) {
        return undefined;
    }
    if (trimmed.endsWith("%")) {
        const pct = Number(trimmed.slice(0, -1));
        if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
            return undefined;
        }
        return roundAlpha(pct / 100);
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 1) {
        return undefined;
    }
    return roundAlpha(num);
};

const splitColorArgs = (inner: string): {channels: string[]; alpha?: string;} | undefined => {
    if (inner.includes(",")) {
        if (inner.includes("/")) {
            return undefined;
        }
        const parts = inner.split(",").map((part) => part.trim()).filter(Boolean);
        if (parts.length !== 3 && parts.length !== 4) {
            return undefined;
        }
        return {channels: parts.slice(0, 3), alpha: parts[3]};
    }
    const slashParts = inner.split("/");
    if (slashParts.length > 2) {
        return undefined;
    }
    const channels = slashParts[0].trim().split(/\s+/).filter(Boolean);
    if (channels.length !== 3) {
        return undefined;
    }
    const alpha = slashParts[1]?.trim();
    if (slashParts.length === 2 && !alpha) {
        return undefined;
    }
    return {channels, alpha};
};

/** 将 RGB (`0..255`) 转换为 HSL（`h: 0..360`, `s: 0..100`, `l: 0..100`）。 */
export const rgbToHsl = (r: number, g: number, b: number): {h: number; s: number; l: number;} => {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (delta > 0) {
        s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
        if (max === rn) {
            h = (gn - bn) / delta + (gn < bn ? 6 : 0);
        } else if (max === gn) {
            h = (bn - rn) / delta + 2;
        } else {
            h = (rn - gn) / delta + 4;
        }
        h *= 60;
    }
    return {
        h: Math.round(h) % 360,
        s: Math.round(s * 100),
        l: Math.round(l * 100),
    };
};

/** 将 HSL（`h: 0..360`, `s: 0..100`, `l: 0..100`）转换为 RGB (`0..255`)。 */
export const hslToRgb = (h: number, s: number, l: number): {r: number; g: number; b: number;} => {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;
    if (sn === 0) {
        const gray = Math.round(ln * 255);
        return {r: gray, g: gray, b: gray};
    }
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    const hue2rgb = (t: number): number => {
        let tt = t;
        if (tt < 0) {
            tt += 1;
        }
        if (tt > 1) {
            tt -= 1;
        }
        if (tt < 1 / 6) {
            return p + (q - p) * 6 * tt;
        }
        if (tt < 1 / 2) {
            return q;
        }
        if (tt < 2 / 3) {
            return p + (q - p) * (2 / 3 - tt) * 6;
        }
        return p;
    };
    return {
        r: Math.round(hue2rgb(hn + 1 / 3) * 255),
        g: Math.round(hue2rgb(hn) * 255),
        b: Math.round(hue2rgb(hn - 1 / 3) * 255),
    };
};

/** 解析任意合法 CSS 颜色（HEX3/4/6/8、RGB/RGBA、HSL/HSLA）；非法输入返回 `undefined`。 */
export const parseColor = (raw: unknown): ParsedColor | undefined => {
    if (typeof raw !== "string") {
        return undefined;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return undefined;
    }
    const hex6 = HEX_6_RE.exec(trimmed);
    if (hex6) {
        const hex = hex6[1];
        return {
            r: Number.parseInt(hex.slice(0, 2), 16),
            g: Number.parseInt(hex.slice(2, 4), 16),
            b: Number.parseInt(hex.slice(4, 6), 16),
            a: 1,
        };
    }
    const hex8 = HEX_8_RE.exec(trimmed);
    if (hex8) {
        const hex = hex8[1];
        return {
            r: Number.parseInt(hex.slice(0, 2), 16),
            g: Number.parseInt(hex.slice(2, 4), 16),
            b: Number.parseInt(hex.slice(4, 6), 16),
            a: roundAlpha(Number.parseInt(hex.slice(6, 8), 16) / 255),
        };
    }
    const hex3 = HEX_3_RE.exec(trimmed);
    if (hex3) {
        const [r, g, b] = hex3[1];
        return {
            r: Number.parseInt(`${r}${r}`, 16),
            g: Number.parseInt(`${g}${g}`, 16),
            b: Number.parseInt(`${b}${b}`, 16),
            a: 1,
        };
    }
    const hex4 = HEX_4_RE.exec(trimmed);
    if (hex4) {
        const [r, g, b, a] = hex4[1];
        return {
            r: Number.parseInt(`${r}${r}`, 16),
            g: Number.parseInt(`${g}${g}`, 16),
            b: Number.parseInt(`${b}${b}`, 16),
            a: roundAlpha(Number.parseInt(`${a}${a}`, 16) / 255),
        };
    }
    const rgbMatch = RGB_FN_RE.exec(trimmed);
    if (rgbMatch) {
        const split = splitColorArgs(rgbMatch[1]);
        if (!split) {
            return undefined;
        }
        const r = parseChannel255(split.channels[0]);
        const g = parseChannel255(split.channels[1]);
        const b = parseChannel255(split.channels[2]);
        const a = split.alpha !== undefined ? parseAlphaToken(split.alpha) : 1;
        if (r === undefined || g === undefined || b === undefined || a === undefined) {
            return undefined;
        }
        return {r, g, b, a};
    }
    const hslMatch = HSL_FN_RE.exec(trimmed);
    if (hslMatch) {
        const split = splitColorArgs(hslMatch[1]);
        if (!split) {
            return undefined;
        }
        const h = parseHueDegrees(split.channels[0]);
        const s = parsePercent(split.channels[1]);
        const l = parsePercent(split.channels[2]);
        const a = split.alpha !== undefined ? parseAlphaToken(split.alpha) : 1;
        if (h === undefined || s === undefined || l === undefined || a === undefined) {
            return undefined;
        }
        const rgb = hslToRgb(h, s, l);
        return {...rgb, a};
    }
    return undefined;
};

/** 格式化透明度小数（去除尾随零，最多保留两位小数，除非需要第三位精度）。 */
export const formatAlphaNumber = (alpha: number): string => {
    const clamped = clamp(alpha, 0, 1);
    const two = Math.round(clamped * 100) / 100;
    if (Math.abs(clamped - two) < 0.002) {
        return String(two === 0 ? 0 : two);
    }
    const three = Math.round(clamped * 1000) / 1000;
    return String(three === 0 ? 0 : three);
};

/** 将解析后的颜色按指定格式输出为规范字符串。 */
export const formatColor = (
    color: ParsedColor,
    format: ColorFormat = "hex",
    options?: {omitOpaqueAlpha?: boolean;},
): string => {
    const r = clamp(Math.round(color.r), 0, 255);
    const g = clamp(Math.round(color.g), 0, 255);
    const b = clamp(Math.round(color.b), 0, 255);
    const a = roundAlpha(color.a);
    const omitOpaque = options?.omitOpaqueAlpha === true;
    const hexRgb = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;

    if (format === "hex") {
        return hexRgb;
    }
    if (format === "hexa") {
        const alphaByte = clamp(Math.round(a * 255), 0, 255);
        if (omitOpaque && alphaByte === 255) {
            return hexRgb;
        }
        return `${hexRgb}${toHexByte(alphaByte)}`;
    }
    if (format === "rgba") {
        if (omitOpaque && a >= 1) {
            return `rgb(${r}, ${g}, ${b})`;
        }
        return `rgba(${r}, ${g}, ${b}, ${formatAlphaNumber(a)})`;
    }
    const {h, s, l} = rgbToHsl(r, g, b);
    if (omitOpaque && a >= 1) {
        return `hsl(${h}, ${s}%, ${l}%)`;
    }
    return `hsla(${h}, ${s}%, ${l}%, ${formatAlphaNumber(a)})`;
};

/** 判定颜色字段是否启用透明度（Alpha）支持。 */
export const isColorAlphaEnabled = (field: Pick<ColorFieldLike, "alpha" | "format">): boolean =>
    field.alpha === true ||
    (field.alpha !== false && (field.format === "hexa" || field.format === "rgba" || field.format === "hsla"));

/** 解析颜色字段的持久化输出格式。 */
export const resolveColorFormat = (field: Pick<ColorFieldLike, "alpha" | "format">): ColorFormat =>
    field.format ?? (isColorAlphaEnabled(field) ? "hexa" : "hex");

/** 解析透明度滑块步长（`0.001..1`，默认 `0.01`）。 */
export const resolveColorAlphaStep = (field: Pick<ColorFieldLike, "alphaStep">): number => {
    const raw = field.alphaStep;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0 && raw <= 1) {
        return Math.max(0.001, Math.min(1, raw));
    }
    return 0.01;
};

/** 按颜色字段配置校验并格式化颜色字符串（未开启 Alpha 且格式为 `hex` 时仅接受 3/6 位 HEX 以保持向后兼容）。 */
export const normalizeColorForField = (
    raw: unknown,
    field: Pick<ColorFieldLike, "alpha" | "format" | "omitOpaqueAlpha">,
    allowEmpty = false,
): string | undefined => {
    if (typeof raw !== "string") {
        return undefined;
    }
    const trimmed = raw.trim();
    if (trimmed === "") {
        return allowEmpty ? "" : undefined;
    }
    const alphaEnabled = isColorAlphaEnabled(field);
    const format = resolveColorFormat(field);
    if (!alphaEnabled && format === "hex") {
        if (!HEX_6_RE.test(trimmed) && !HEX_3_RE.test(trimmed)) {
            return undefined;
        }
    }
    const parsed = parseColor(trimmed);
    if (!parsed) {
        return undefined;
    }
    const normalized: ParsedColor = alphaEnabled ? parsed : {...parsed, a: 1};
    return formatColor(normalized, format, {omitOpaqueAlpha: field.omitOpaqueAlpha});
};

/** 提取颜色的 6 位不透明 RGB HEX（用于 `<input type="color">` 与思源原生取色器）。 */
export const colorToHexRgb = (raw: unknown, fallback = "#3575f0"): string => {
    const parsed = parseColor(raw);
    if (parsed) {
        return formatColor({...parsed, a: 1}, "hex");
    }
    const fb = parseColor(fallback);
    return fb ? formatColor({...fb, a: 1}, "hex") : "#3575f0";
};

/** 提取颜色的透明度通道（`0..1`，解析失败时返回 `1`）。 */
export const colorToAlpha = (raw: unknown, fallback = 1): number => {
    const parsed = parseColor(raw);
    return parsed ? parsed.a : roundAlpha(fallback);
};

/** 将任意颜色转换为浏览器与 jsdom 均兼容的 CSS 颜色值（不透明输出 `#rrggbb`，半透明输出 `rgba(...)`）。 */
export const colorToCss = (raw: unknown): string => {
    const parsed = parseColor(raw);
    if (!parsed) {
        return "";
    }
    if (parsed.a >= 1) {
        return formatColor(parsed, "hex");
    }
    return formatColor(parsed, "rgba");
};

/** 替换已有颜色的透明度并按指定格式重新输出。 */
export const withColorAlpha = (
    raw: unknown,
    alpha: number,
    format: ColorFormat = "hexa",
    options?: {fallback?: string; omitOpaqueAlpha?: boolean;},
): string => {
    const parsed = parseColor(raw) ?? parseColor(options?.fallback ?? "#3575f0") ?? {r: 53, g: 117, b: 240, a: 1};
    return formatColor({...parsed, a: roundAlpha(alpha)}, format, {omitOpaqueAlpha: options?.omitOpaqueAlpha});
};

/** 比较两个颜色在色值（RGBA）语义上是否相等。 */
export const sameColorValue = (left: unknown, right: unknown): boolean => {
    if (left === right) {
        return true;
    }
    const a = parseColor(left);
    const b = parseColor(right);
    if (!a || !b) {
        return false;
    }
    return a.r === b.r && a.g === b.g && a.b === b.b && Math.round(a.a * 255) === Math.round(b.a * 255);
};
