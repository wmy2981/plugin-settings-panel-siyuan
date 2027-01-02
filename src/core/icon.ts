/**
 * 思源图标（`<symbol id="icon...">`）与 Unicode Emoji 纯逻辑扫描、归一化与检索工具。
 *
 * 零外部依赖，兼容 Electron 独立设置窗口（优先扫描 `ownerDocument`，必要时回退主文档）。
 */
import type {
    IconEmojiOption,
    IconPickerMode,
    SettingField,
} from "../types";

export type IconField = Extract<SettingField, {kind: "icon";}>;

export interface EmojiGroupDefinition {
    readonly id: string;
    readonly items: readonly IconEmojiOption[];
}

export interface ResolvedEmojiCatalog {
    readonly options: IconEmojiOption[];
    readonly groupLabels: Record<string, string>;
    readonly fromHost: boolean;
}

export type IconInputInvalidReason =
    | "empty"
    | "invalidSymbol"
    | "invalidEmoji"
    | "multipleEmojis"
    | "invalidInput";

export interface IconInputValidationResult {
    readonly valid: boolean;
    readonly value: string;
    readonly reason?: IconInputInvalidReason;
}

interface HostEmojiItem {
    readonly unicode?: unknown;
    readonly description?: unknown;
    readonly description_zh_cn?: unknown;
    readonly description_ja_jp?: unknown;
    readonly keywords?: unknown;
}

interface HostEmojiGroup {
    readonly id?: unknown;
    readonly title?: unknown;
    readonly title_zh_cn?: unknown;
    readonly title_ja_jp?: unknown;
    readonly items?: unknown;
}

/** 轻量内置常用 Emoji 分组表（精选思源笔记与插件配置高频符号，零外部依赖）。 */
export const BUILTIN_EMOJI_GROUPS: readonly EmojiGroupDefinition[] = [
    {
        id: "common",
        items: [
            {value: "✨", label: "sparkles", keywords: ["star", "magic", "ai", "sparkle"]},
            {value: "🚀", label: "rocket", keywords: ["launch", "fast", "boost", "ship"]},
            {value: "⚡", label: "zap", keywords: ["lightning", "fast", "flash", "quick"]},
            {value: "🔥", label: "fire", keywords: ["hot", "flame", "trend"]},
            {value: "💡", label: "bulb", keywords: ["idea", "tip", "light", "hint"]},
            {value: "⭐", label: "star", keywords: ["favorite", "bookmark", "rate"]},
            {value: "❤️", label: "heart", keywords: ["love", "like", "sponsor"]},
            {value: "🎯", label: "target", keywords: ["goal", "focus", "aim"]},
            {value: "📌", label: "pin", keywords: ["pushpin", "sticky", "fix"]},
            {value: "🔔", label: "bell", keywords: ["notify", "alert", "reminder"]},
            {value: "🔍", label: "search", keywords: ["find", "magnifier", "lookup"]},
            {value: "⚙️", label: "gear", keywords: ["settings", "config", "cog"]},
            {value: "🛠️", label: "tools", keywords: ["wrench", "hammer", "build", "dev"]},
            {value: "🧩", label: "puzzle", keywords: ["plugin", "extension", "addon"]},
            {value: "🎨", label: "palette", keywords: ["theme", "color", "design", "art"]},
            {value: "🌈", label: "rainbow", keywords: ["color", "spectrum"]},
            {value: "🎉", label: "party", keywords: ["celebrate", "tada", "release"]},
            {value: "🏆", label: "trophy", keywords: ["award", "win", "top"]},
            {value: "💎", label: "gem", keywords: ["diamond", "pro", "premium"]},
            {value: "🔑", label: "key", keywords: ["token", "secret", "auth", "password"]},
            {value: "🔒", label: "lock", keywords: ["private", "security", "safe"]},
            {value: "🛡️", label: "shield", keywords: ["protect", "guard", "security"]},
            {value: "🌐", label: "globe", keywords: ["web", "i18n", "world", "network"]},
            {value: "☁️", label: "cloud", keywords: ["sync", "storage", "remote"]},
        ],
    },
    {
        id: "notes",
        items: [
            {value: "📝", label: "memo", keywords: ["note", "edit", "write", "doc"]},
            {value: "📄", label: "page", keywords: ["document", "file", "paper"]},
            {value: "📚", label: "books", keywords: ["notebook", "library", "knowledge"]},
            {value: "📖", label: "open-book", keywords: ["read", "docs", "manual"]},
            {value: "📓", label: "notebook", keywords: ["journal", "diary", "note"]},
            {value: "🗂️", label: "dividers", keywords: ["archive", "category", "index"]},
            {value: "📁", label: "folder", keywords: ["directory", "group"]},
            {value: "📂", label: "open-folder", keywords: ["directory", "files"]},
            {value: "🏷️", label: "label", keywords: ["tag", "bookmark"]},
            {value: "🔖", label: "bookmark", keywords: ["save", "mark"]},
            {value: "📎", label: "paperclip", keywords: ["attach", "attachment", "file"]},
            {value: "🔗", label: "link", keywords: ["url", "ref", "chain"]},
            {value: "📋", label: "clipboard", keywords: ["copy", "paste", "list"]},
            {value: "📅", label: "calendar", keywords: ["date", "daily", "schedule"]},
            {value: "⏰", label: "alarm", keywords: ["time", "clock", "timer"]},
            {value: "⏳", label: "hourglass", keywords: ["wait", "loading", "time"]},
            {value: "📊", label: "chart", keywords: ["stats", "graph", "data"]},
            {value: "📈", label: "trend-up", keywords: ["growth", "analytics"]},
            {value: "🗃️", label: "card-box", keywords: ["database", "archive"]},
            {value: "📥", label: "inbox", keywords: ["import", "receive", "download"]},
            {value: "📤", label: "outbox", keywords: ["export", "send", "upload"]},
            {value: "🗑️", label: "trash", keywords: ["delete", "remove", "clean"]},
            {value: "✏️", label: "pencil", keywords: ["edit", "write", "draft"]},
            {value: "🖋️", label: "pen", keywords: ["sign", "author"]},
        ],
    },
    {
        id: "tech",
        items: [
            {value: "🤖", label: "robot", keywords: ["ai", "bot", "llm", "agent"]},
            {value: "🧠", label: "brain", keywords: ["ai", "think", "smart", "memory"]},
            {value: "💻", label: "laptop", keywords: ["code", "desktop", "computer"]},
            {value: "🖥️", label: "desktop", keywords: ["screen", "monitor", "pc"]},
            {value: "📱", label: "mobile", keywords: ["phone", "android", "ios"]},
            {value: "⌨️", label: "keyboard", keywords: ["hotkey", "shortcut", "type"]},
            {value: "🖱️", label: "mouse", keywords: ["click", "pointer"]},
            {value: "🔌", label: "plug", keywords: ["api", "connect", "plugin"]},
            {value: "📡", label: "satellite", keywords: ["sync", "webhook", "signal"]},
            {value: "🧪", label: "test-tube", keywords: ["beta", "experiment", "lab"]},
            {value: "🐛", label: "bug", keywords: ["debug", "issue", "fix"]},
            {value: "📦", label: "package", keywords: ["bundle", "npm", "box", "backup"]},
            {value: "🗜️", label: "clamp", keywords: ["compress", "zip"]},
            {value: "🧭", label: "compass", keywords: ["navigate", "explore", "guide"]},
            {value: "🪄", label: "wand", keywords: ["magic", "auto", "format"]},
            {value: "🎛️", label: "knobs", keywords: ["control", "tune", "panel"]},
        ],
    },
    {
        id: "status",
        items: [
            {value: "✅", label: "check", keywords: ["done", "ok", "success", "yes"]},
            {value: "❌", label: "cross", keywords: ["error", "no", "fail", "cancel"]},
            {value: "⚠️", label: "warning", keywords: ["warn", "caution", "alert"]},
            {value: "ℹ️", label: "info", keywords: ["information", "help"]},
            {value: "❓", label: "question", keywords: ["help", "faq"]},
            {value: "❗", label: "exclamation", keywords: ["important", "alert"]},
            {value: "🟢", label: "green-circle", keywords: ["online", "ok", "active"]},
            {value: "🟡", label: "yellow-circle", keywords: ["pending", "warn"]},
            {value: "🔴", label: "red-circle", keywords: ["offline", "error", "stop"]},
            {value: "🔵", label: "blue-circle", keywords: ["info", "blue"]},
            {value: "🟣", label: "purple-circle", keywords: ["purple", "tag"]},
            {value: "⚪", label: "white-circle", keywords: ["neutral", "empty"]},
            {value: "➕", label: "plus", keywords: ["add", "new"]},
            {value: "➖", label: "minus", keywords: ["remove", "sub"]},
            {value: "🔄", label: "refresh", keywords: ["sync", "reload", "loop"]},
            {value: "➡️", label: "arrow-right", keywords: ["next", "forward"]},
        ],
    },
    {
        id: "nature",
        items: [
            {value: "☀️", label: "sun", keywords: ["light", "day", "bright"]},
            {value: "🌙", label: "moon", keywords: ["dark", "night", "sleep"]},
            {value: "🌟", label: "glowing-star", keywords: ["shine", "highlight"]},
            {value: "🌱", label: "seedling", keywords: ["grow", "new", "plant", "garden"]},
            {value: "🌿", label: "herb", keywords: ["leaf", "green", "nature"]},
            {value: "🍀", label: "clover", keywords: ["luck", "green"]},
            {value: "🌸", label: "blossom", keywords: ["flower", "pink", "spring"]},
            {value: "🌊", label: "wave", keywords: ["ocean", "flow", "water"]},
            {value: "☕", label: "coffee", keywords: ["break", "cafe", "sponsor"]},
            {value: "🍵", label: "tea", keywords: ["matcha", "relax"]},
            {value: "🎵", label: "music", keywords: ["audio", "sound", "note"]},
            {value: "🎬", label: "clapper", keywords: ["video", "media", "film"]},
            {value: "📷", label: "camera", keywords: ["photo", "image", "capture"]},
            {value: "🗺️", label: "map", keywords: ["graph", "location", "mindmap"]},
            {value: "🏠", label: "home", keywords: ["workspace", "main", "start"]},
            {value: "💬", label: "speech", keywords: ["chat", "comment", "message"]},
        ],
    },
];

/** 扁平化的全部内置 Emoji 列表。 */
export const BUILTIN_EMOJIS: readonly IconEmojiOption[] = BUILTIN_EMOJI_GROUPS.flatMap((group) =>
    group.items.map((item) => ({...item, group: group.id})),
);

/** 合法的思源 SVG symbol ID 格式（默认匹配 `icon...`，或自定义前缀）。 */
export const isSiYuanIconSymbol = (value: string, prefix = "icon"): boolean => {
    const trimmed = value.trim();
    if (!trimmed) {
        return false;
    }
    if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(trimmed)) {
        return false;
    }
    return prefix ? trimmed.startsWith(prefix) : true;
};

const CUSTOM_EMOJI_EXT_RE = /\.(?:png|jpe?g|gif|svg|webp)$/i;
const URL_SCHEME_RE = /^[a-zA-Z][a-zA-Z\d+.-]*:/;

/** 判断是否为思源自定义表情图片相对路径（例如 `custom.png`、`pack/logo.svg`）。 */
export const isCustomEmojiImagePath = (value: string): boolean => {
    const trimmed = value.trim();
    if (!trimmed || trimmed.startsWith("/") || trimmed.includes("..") || trimmed.includes("\\")) {
        return false;
    }
    if (URL_SCHEME_RE.test(trimmed)) {
        return false;
    }
    return CUSTOM_EMOJI_EXT_RE.test(trimmed);
};

/** 将思源 `emojis` 中的十六进制码点（如 `1f600`、`1f3dd-fe0f`）解码为 Emoji 字符串。 */
export const decodeSiYuanEmojiUnicode = (unicode: string): string => {
    const clean = unicode.trim();
    if (!clean) {
        return "";
    }
    if (isCustomEmojiImagePath(clean)) {
        return clean;
    }
    const parts = clean.split("-");
    if (parts.some((part) => !/^[0-9a-fA-F]{2,6}$/.test(part))) {
        return "";
    }
    const codePoints: number[] = [];
    for (const part of parts) {
        const cp = Number.parseInt(part, 16);
        if (!Number.isFinite(cp) || cp < 0x20 || cp > 0x10ffff) {
            return "";
        }
        codePoints.push(cp);
    }
    try {
        return String.fromCodePoint(...codePoints);
    } catch {
        return "";
    }
};

const splitGraphemes = (value: string): string[] => {
    const IntlObj = globalThis.Intl as unknown as {
        Segmenter?: new (
            locale?: string,
            options?: {granularity: "grapheme";},
        ) => {segment(input: string): Iterable<{segment: string;}>;};
    } | undefined;
    if (IntlObj && typeof IntlObj.Segmenter === "function") {
        const segmenter = new IntlObj.Segmenter(undefined, {granularity: "grapheme"});
        return Array.from(segmenter.segment(value), (entry) => entry.segment);
    }
    return Array.from(value);
};

const EMOJI_GRAPHEME_RE = /\p{Extended_Pictographic}/u;
const FLAG_GRAPHEME_RE = /^\p{Regional_Indicator}{2}$/u;
const KEYCAP_GRAPHEME_RE = /^[#*0-9]\uFE0F?\u20E3$/u;

const isEmojiGrapheme = (grapheme: string): boolean => {
    if (!grapheme) {
        return false;
    }
    if (EMOJI_GRAPHEME_RE.test(grapheme)) {
        return true;
    }
    if (FLAG_GRAPHEME_RE.test(grapheme)) {
        return true;
    }
    if (KEYCAP_GRAPHEME_RE.test(grapheme)) {
        return true;
    }
    return false;
};

/** 严格判断输入是否为单个合法 Unicode Emoji（支持 ZWJ 组合、肤色修饰符、国旗与键帽表情）。 */
export const isSingleEmoji = (value: string): boolean => {
    const trimmed = value.trim();
    if (!trimmed) {
        return false;
    }
    const segments = splitGraphemes(trimmed);
    return segments.length === 1 && isEmojiGrapheme(segments[0]);
};

/**
 * 校验图标/Emoji 选择器自定义输入：
 * - 拒绝空白、任意普通文本（如 `"abc"`、`"中文"`）或多个 Emoji（如 `"🚀🔥"`）
 * - 依据 `mode` 允许单个合法 Emoji、思源 SVG symbol ID 或已注册自定义表情图片路径
 */
export const validateIconInput = (
    raw: string,
    options: {
        mode?: IconPickerMode;
        symbolPrefix?: string;
        customEmojiPaths?: ReadonlySet<string>;
    } = {},
): IconInputValidationResult => {
    const trimmed = raw.trim();
    if (!trimmed) {
        return {valid: false, value: "", reason: "empty"};
    }
    const mode: IconPickerMode = options.mode ?? "both";
    const prefix = options.symbolPrefix ?? "icon";

    if (mode === "siyuan") {
        if (isSiYuanIconSymbol(trimmed, prefix)) {
            return {valid: true, value: trimmed};
        }
        return {valid: false, value: trimmed, reason: "invalidSymbol"};
    }

    if (mode === "both" && isSiYuanIconSymbol(trimmed, prefix)) {
        return {valid: true, value: trimmed};
    }

    if (isCustomEmojiImagePath(trimmed) && (!options.customEmojiPaths || options.customEmojiPaths.has(trimmed))) {
        return {valid: true, value: trimmed};
    }

    const segments = splitGraphemes(trimmed);
    if (segments.length === 1 && isEmojiGrapheme(segments[0])) {
        return {valid: true, value: trimmed};
    }
    if (segments.length > 1 && segments.every((seg) => isEmojiGrapheme(seg))) {
        return {valid: false, value: trimmed, reason: "multipleEmojis"};
    }
    return {
        valid: false,
        value: trimmed,
        reason: mode === "emoji" ? "invalidEmoji" : "invalidInput",
    };
};

const stripVariationSelector = (value: string): string => value.replace(/\uFE0F/g, "");

const resolveHostLang = (doc?: Document | null): string => {
    const win = (doc?.defaultView ?? (typeof window !== "undefined" ? window : undefined)) as
        | (Window & {siyuan?: {config?: {lang?: string;};};})
        | undefined;
    const hostLang = win?.siyuan?.config?.lang;
    if (typeof hostLang === "string" && hostLang.trim()) {
        return hostLang.trim().toLowerCase();
    }
    const docLang = doc?.documentElement?.lang;
    if (typeof docLang === "string" && docLang.trim()) {
        return docLang.trim().toLowerCase();
    }
    return "";
};

const pickLocalizedText = (
    lang: string,
    en: string,
    zhCn: string,
    jaJp: string,
): string => {
    if (lang.startsWith("zh")) {
        return zhCn || en || jaJp;
    }
    if (lang.startsWith("ja")) {
        return jaJp || en || zhCn;
    }
    return en || zhCn || jaJp;
};

/**
 * 从思源宿主 `window.siyuan.emojis` 采集完整原生 Emoji 目录（含用户自定义图片表情与全部官方分组）。
 * 在 Electron 独立设置窗口中优先读取 `doc.defaultView.siyuan.emojis`，缺失时回退主窗口。
 */
export const collectSiYuanHostEmojis = (
    doc?: Document | null,
): {options: IconEmojiOption[]; groupLabels: Record<string, string>;} => {
    const docWin = doc?.defaultView as (Window & {siyuan?: {emojis?: unknown;};}) | null | undefined;
    const mainWin = (typeof window !== "undefined" ? window : undefined) as
        | (Window & {siyuan?: {emojis?: unknown;};})
        | undefined;
    const rawGroups = Array.isArray(docWin?.siyuan?.emojis) ?
        docWin.siyuan.emojis :
        (Array.isArray(mainWin?.siyuan?.emojis) ? mainWin.siyuan.emojis : []);
    if (rawGroups.length === 0) {
        return {options: [], groupLabels: {}};
    }

    const lang = resolveHostLang(doc);
    const options: IconEmojiOption[] = [];
    const groupLabels: Record<string, string> = {};
    const seen = new Set<string>();

    for (const rawGroup of rawGroups) {
        if (!rawGroup || typeof rawGroup !== "object") {
            continue;
        }
        const group = rawGroup as HostEmojiGroup;
        const groupId = typeof group.id === "string" && group.id.trim() ? group.id.trim() : "other";
        const groupTitle = pickLocalizedText(
            lang,
            typeof group.title === "string" ? group.title.trim() : "",
            typeof group.title_zh_cn === "string" ? group.title_zh_cn.trim() : "",
            typeof group.title_ja_jp === "string" ? group.title_ja_jp.trim() : "",
        );
        if (groupTitle) {
            groupLabels[groupId] = groupTitle;
        }
        if (!Array.isArray(group.items)) {
            continue;
        }
        for (const rawItem of group.items) {
            if (!rawItem || typeof rawItem !== "object") {
                continue;
            }
            const item = rawItem as HostEmojiItem;
            const unicode = typeof item.unicode === "string" ? item.unicode.trim() : "";
            if (!unicode) {
                continue;
            }
            const decoded = decodeSiYuanEmojiUnicode(unicode);
            if (!decoded || seen.has(decoded)) {
                continue;
            }
            seen.add(decoded);
            const descEn = typeof item.description === "string" ? item.description.trim() : "";
            const descZh = typeof item.description_zh_cn === "string" ? item.description_zh_cn.trim() : "";
            const descJa = typeof item.description_ja_jp === "string" ? item.description_ja_jp.trim() : "";
            const label = pickLocalizedText(lang, descEn, descZh, descJa);
            const rawKeywords = typeof item.keywords === "string" ? item.keywords.trim() : "";
            const kwList: string[] = [];
            if (rawKeywords) {
                kwList.push(rawKeywords);
            }
            if (descEn && descEn !== label) {
                kwList.push(descEn);
            }
            if (descZh && descZh !== label) {
                kwList.push(descZh);
            }
            if (descJa && descJa !== label) {
                kwList.push(descJa);
            }
            kwList.push(unicode);
            options.push({
                value: decoded,
                label: label || undefined,
                keywords: kwList,
                group: groupId,
            });
        }
    }

    return {options, groupLabels};
};

/** 归一化自定义 Emoji 列表，并与思源宿主原生全量目录（或内置回退列表）合并。 */
export const resolveEmojiCatalog = (
    options: {
        emojis?: readonly (string | IconEmojiOption)[];
        replaceBuiltinEmojis?: boolean;
        doc?: Document | null;
    } = {},
): ResolvedEmojiCatalog => {
    const seen = new Set<string>();
    const result: IconEmojiOption[] = [];
    const push = (entry: string | IconEmojiOption): void => {
        const normalized: IconEmojiOption = typeof entry === "string" ?
            {value: entry.trim()} :
            {
                value: entry.value.trim(),
                label: entry.label,
                keywords: entry.keywords,
                group: entry.group,
            };
        if (!normalized.value || seen.has(normalized.value)) {
            return;
        }
        seen.add(normalized.value);
        result.push(normalized);
    };
    if (options.emojis) {
        options.emojis.forEach(push);
    }
    if (options.replaceBuiltinEmojis) {
        return {options: result, groupLabels: {}, fromHost: false};
    }
    const hostCatalog = collectSiYuanHostEmojis(options.doc);
    if (hostCatalog.options.length > 0) {
        hostCatalog.options.forEach(push);
        return {options: result, groupLabels: hostCatalog.groupLabels, fromHost: true};
    }
    BUILTIN_EMOJIS.forEach(push);
    return {options: result, groupLabels: {}, fromHost: false};
};

/**
 * 解析图标/Emoji 的可读展示标签，避免 Emoji 同时在预览槽和文本区重复出现（如 `🚀 🚀`）。
 * - 思源 SVG symbol：原样返回 symbol ID（如 `iconSparkles`）
 * - 自定义图片表情：返回无扩展名路径/名称（如 `cat`）
 * - Unicode Emoji：优先返回宿主/内置目录的本地化描述（如 `火箭` / `rocket`），缺失时返回标准码点（如 `U+1F680`）
 */
export const resolveIconDisplayLabel = (
    value: string,
    options: {
        symbolPrefix?: string;
        emojis?: readonly IconEmojiOption[];
        doc?: Document | null;
    } = {},
): string => {
    const clean = value.trim();
    if (!clean) {
        return "";
    }
    const prefix = options.symbolPrefix ?? "icon";
    if (isSiYuanIconSymbol(clean, prefix)) {
        return clean;
    }
    const normalizedKey = stripVariationSelector(clean);
    const findInList = (list: readonly IconEmojiOption[] | undefined): string | undefined => {
        if (!list) {
            return undefined;
        }
        for (const entry of list) {
            if (
                (entry.value === clean || stripVariationSelector(entry.value) === normalizedKey) &&
                entry.label &&
                entry.label.trim()
            ) {
                return entry.label.trim();
            }
        }
        return undefined;
    };

    const direct = findInList(options.emojis);
    if (direct) {
        return direct;
    }
    const host = collectSiYuanHostEmojis(options.doc);
    const fromHost = findInList(host.options);
    if (fromHost) {
        return fromHost;
    }
    const fromBuiltin = findInList(BUILTIN_EMOJIS);
    if (fromBuiltin) {
        return fromBuiltin;
    }
    if (isCustomEmojiImagePath(clean)) {
        const noExt = clean.replace(CUSTOM_EMOJI_EXT_RE, "");
        return noExt.split("/").pop() || noExt || clean;
    }
    const codePoints = Array.from(clean)
        .map((ch) => ch.codePointAt(0))
        .filter((cp): cp is number => cp !== undefined && cp !== 0xfe0f)
        .map((cp) => `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`);
    return codePoints.length > 0 ? codePoints.join(" ") : clean;
};

/** 判定图标字段是否允许清空值。 */
export const isIconClearable = (
    field: Pick<IconField, "default" | "clearable">,
): boolean => field.clearable === true || (field.clearable !== false && field.default.trim() === "");

/** 归一化图标字段持久化值。 */
export const normalizeIconValue = (
    raw: unknown,
    field: Pick<IconField, "default" | "mode" | "clearable" | "symbolPrefix">,
): {value: string; valid: boolean;} => {
    const fallback = typeof field.default === "string" ? field.default.trim() : "";
    if (typeof raw !== "string") {
        return {value: fallback, valid: false};
    }
    const trimmed = raw.trim();
    if (trimmed === "") {
        if (isIconClearable(field) || fallback === "") {
            return {value: "", valid: true};
        }
        return {value: fallback, valid: false};
    }
    const mode: IconPickerMode = field.mode ?? "both";
    const prefix = field.symbolPrefix ?? "icon";
    if (mode === "siyuan" && !isSiYuanIconSymbol(trimmed, prefix)) {
        return {value: fallback, valid: false};
    }
    return {value: trimmed, valid: true};
};

/**
 * 扫描当前 `ownerDocument` 中思源已注册的 `<symbol id="icon...">`。
 * 在 Electron 独立设置窗口中，若目标文档尚未注入 symbol sprite，按需回退扫描主文档。
 */
export const scanDocumentIconSymbols = (
    doc: Document | null | undefined,
    options: {
        prefix?: string;
        symbols?: readonly string[];
        replaceScannedSymbols?: boolean;
        excludeSymbols?: readonly string[];
        fallbackMainDocument?: boolean;
    } = {},
): string[] => {
    const prefix = options.prefix ?? "icon";
    const exclude = new Set(options.excludeSymbols ?? []);
    const seen = new Set<string>();
    const result: string[] = [];

    const push = (id: string): void => {
        const clean = id.trim();
        if (!clean || seen.has(clean) || exclude.has(clean)) {
            return;
        }
        if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(clean)) {
            return;
        }
        if (prefix && !clean.startsWith(prefix)) {
            return;
        }
        seen.add(clean);
        result.push(clean);
    };

    if (options.replaceScannedSymbols && options.symbols) {
        options.symbols.forEach(push);
        return result;
    }

    const collectFromDoc = (targetDoc: Document | null | undefined): number => {
        if (!targetDoc || typeof targetDoc.querySelectorAll !== "function") {
            return 0;
        }
        let found = 0;
        targetDoc.querySelectorAll("symbol[id]").forEach((el) => {
            const id = el.getAttribute("id") ?? "";
            if (id && (!prefix || id.startsWith(prefix))) {
                found++;
                push(id);
            }
        });
        return found;
    };

    const primaryCount = collectFromDoc(doc);
    if (
        primaryCount === 0 &&
        options.fallbackMainDocument !== false &&
        typeof document !== "undefined" &&
        document !== doc
    ) {
        collectFromDoc(document);
    }

    if (options.symbols) {
        options.symbols.forEach(push);
    }

    return result;
};

/** 归一化自定义 Emoji 列表并与思源宿主/内置列表合并。 */
export const resolveEmojiOptions = (
    options: {
        emojis?: readonly (string | IconEmojiOption)[];
        replaceBuiltinEmojis?: boolean;
        doc?: Document | null;
    } = {},
): IconEmojiOption[] => resolveEmojiCatalog(options).options;

/** 格式化图标网格列数（钳制在 `3`..`12`，默认 `8`）。 */
export const resolveIconColumns = (raw?: number): number => {
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return 8;
    }
    return Math.min(12, Math.max(3, Math.floor(raw)));
};

/** 格式化图标预览像素尺寸（钳制在 `14`..`36`，默认 `18`）。 */
export const resolveIconPreviewSize = (raw?: number): number => {
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return 18;
    }
    return Math.min(36, Math.max(14, Math.round(raw)));
};
