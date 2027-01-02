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

/** 归一化自定义 Emoji 列表并与内置列表合并。 */
export const resolveEmojiOptions = (
    options: {
        emojis?: readonly (string | IconEmojiOption)[];
        replaceBuiltinEmojis?: boolean;
    } = {},
): IconEmojiOption[] => {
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
    if (!options.replaceBuiltinEmojis) {
        BUILTIN_EMOJIS.forEach(push);
    }
    return result;
};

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
