/**
 * 思源快捷键录制、归一化与跨平台展示纯逻辑（无全局单例，兼容独立设置窗口）。
 */

const MODIFIER_KEYS = new Set([
    "Control",
    "Shift",
    "Alt",
    "Meta",
    "OS",
    "AltGraph",
    "Dead",
    "Unidentified",
    "Process",
]);

const CODE_TO_KEY: Readonly<Record<string, string>> = {
    Backspace: "⌫",
    Delete: "⌦",
    Enter: "↩",
    NumpadEnter: "↩",
    Tab: "⇥",
    Space: "Space",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    PageUp: "PageUp",
    PageDown: "PageDown",
    Home: "Home",
    End: "End",
    Insert: "Insert",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Backquote: "`",
    Comma: ",",
    Period: ".",
    Slash: "/",
    NumpadAdd: "+",
    NumpadSubtract: "-",
    NumpadMultiply: "*",
    NumpadDivide: "/",
    NumpadDecimal: ".",
};

const KEY_NAME_MAP: Readonly<Record<string, string>> = {
    backspace: "⌫",
    "⌫": "⌫",
    delete: "⌦",
    del: "⌦",
    "⌦": "⌦",
    enter: "↩",
    return: "↩",
    "↩": "↩",
    tab: "⇥",
    "⇥": "⇥",
    space: "Space",
    " ": "Space",
    spacebar: "Space",
    arrowup: "↑",
    up: "↑",
    "↑": "↑",
    arrowdown: "↓",
    down: "↓",
    "↓": "↓",
    arrowleft: "←",
    left: "←",
    "←": "←",
    arrowright: "→",
    right: "→",
    "→": "→",
    pageup: "PageUp",
    pgup: "PageUp",
    pagedown: "PageDown",
    pgdn: "PageDown",
    home: "Home",
    end: "End",
    insert: "Insert",
    ins: "Insert",
    plus: "+",
};

const FUNCTION_KEY_PATTERN = /^F([1-9]|1\d|2[0-4])$/i;

/** 检测当前宿主是否处于 Apple 平台（macOS / iOS / iPadOS）。 */
export const isMacPlatform = (doc?: Document): boolean => {
    const nav = doc?.defaultView?.navigator ?? (typeof navigator !== "undefined" ? navigator : undefined);
    const platform = nav?.platform ?? "";
    const ua = nav?.userAgent ?? "";
    return /mac|iphone|ipad|ipod/i.test(platform || ua);
};

const canonicalizeKeyToken = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) {
        return "";
    }
    const lower = trimmed.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(KEY_NAME_MAP, lower)) {
        return KEY_NAME_MAP[lower];
    }
    if (FUNCTION_KEY_PATTERN.test(trimmed)) {
        return trimmed.toUpperCase();
    }
    if (trimmed.length === 1) {
        const ch = trimmed.toUpperCase();
        if (/^[A-Z0-9]$/.test(ch)) {
            return ch;
        }
        if (/^[-=[\]\\;',./`+*]$/.test(trimmed)) {
            return trimmed;
        }
    }
    return "";
};

const keyFromEvent = (event: KeyboardEvent): string => {
    const code = typeof event.code === "string" ? event.code : "";
    if (code) {
        if (/^Key[A-Z]$/.test(code)) {
            return code.slice(3);
        }
        if (/^Digit[0-9]$/.test(code)) {
            return code.slice(5);
        }
        if (/^Numpad[0-9]$/.test(code)) {
            return code.slice(6);
        }
        if (FUNCTION_KEY_PATTERN.test(code)) {
            return code.toUpperCase();
        }
        if (Object.prototype.hasOwnProperty.call(CODE_TO_KEY, code)) {
            return CODE_TO_KEY[code];
        }
    }
    if (typeof event.key === "string") {
        return canonicalizeKeyToken(event.key);
    }
    return "";
};

const assembleCanonical = (
    ctrl: boolean,
    alt: boolean,
    shift: boolean,
    cmd: boolean,
    mainKey: string,
): string => {
    if (!mainKey) {
        return "";
    }
    return `${ctrl ? "⌃" : ""}${alt ? "⌥" : ""}${shift ? "⇧" : ""}${cmd ? "⌘" : ""}${mainKey}`;
};

/**
 * 将思源符号快捷键（如 `"⌥⇧P"`、`"⌘K"`）或文本形式（如 `"Ctrl+Shift+P"`、`"Alt+K"`）
 * 归一化为思源标准顺序 `⌃⌥⇧⌘<Key>`；非法或空值返回 `""`。
 */
export const normalizeHotkey = (raw: string): string => {
    if (typeof raw !== "string") {
        return "";
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return "";
    }

    let ctrl = false;
    let alt = false;
    let shift = false;
    let cmd = false;

    // 1. 优先支持带 "+" 分隔的人类可读形式（例如 "Ctrl+Shift+P"、"Cmd+K"）
    if (trimmed.includes("+") && trimmed !== "+") {
        const parts = trimmed.split("+");
        const remaining: string[] = [];
        for (let i = 0; i < parts.length; i++) {
            const token = parts[i].trim();
            if (!token) {
                // 处理末尾为 "+" 的组合，如 "Ctrl++"
                if (i === parts.length - 1 && parts[i - 1] === "") {
                    remaining.push("+");
                }
                continue;
            }
            const lower = token.toLowerCase();
            if (lower === "ctrl" || lower === "control" || token === "⌘" || lower === "cmd" || lower === "command") {
                cmd = true;
            } else if (lower === "meta" || lower === "super" || lower === "win" || token === "⌃") {
                ctrl = true;
            } else if (lower === "alt" || lower === "option" || lower === "opt" || token === "⌥") {
                alt = true;
            } else if (lower === "shift" || token === "⇧") {
                shift = true;
            } else {
                remaining.push(token);
            }
        }
        if (remaining.length !== 1) {
            return "";
        }
        const mainKey = canonicalizeKeyToken(remaining[0]);
        return assembleCanonical(ctrl, alt, shift, cmd, mainKey);
    }

    // 2. 思源符号前缀形式（如 "⌃⌥⇧⌘P"、"⌥⇧P"、"F8"）
    let rest = trimmed;
    let consumed = true;
    while (consumed && rest.length > 0) {
        consumed = false;
        if (rest.startsWith("⌃")) {
            ctrl = true;
            rest = rest.slice(1);
            consumed = true;
        } else if (rest.startsWith("⌥")) {
            alt = true;
            rest = rest.slice(1);
            consumed = true;
        } else if (rest.startsWith("⇧")) {
            shift = true;
            rest = rest.slice(1);
            consumed = true;
        } else if (rest.startsWith("⌘")) {
            cmd = true;
            rest = rest.slice(1);
            consumed = true;
        }
    }
    const mainKey = canonicalizeKeyToken(rest);
    return assembleCanonical(ctrl, alt, shift, cmd, mainKey);
};

/** 判定归一化后的快捷键是否包含至少一个修饰键或功能键（F1–F24）。 */
export const hasHotkeyModifier = (hotkey: string): boolean => {
    if (!hotkey) {
        return false;
    }
    return /[⌃⌥⇧⌘]/.test(hotkey) || FUNCTION_KEY_PATTERN.test(hotkey);
};

/**
 * 将 `KeyboardEvent` 转为思源标准快捷键字符串。
 * 纯修饰键、IME 组合态或无法识别的按键返回 `null`。
 */
export const eventToHotkey = (event: KeyboardEvent, isMac?: boolean): string | null => {
    if (event.isComposing || event.keyCode === 229) {
        return null;
    }
    if (typeof event.key === "string" && MODIFIER_KEYS.has(event.key)) {
        return null;
    }
    if (event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        return null;
    }
    const mainKey = keyFromEvent(event);
    if (!mainKey) {
        return null;
    }
    const mac = isMac ?? isMacPlatform(
        (event.target as {ownerDocument?: Document;} | null)?.ownerDocument,
    );
    const ctrl = mac ? event.ctrlKey : (event.metaKey && !event.ctrlKey);
    const alt = event.altKey;
    const shift = event.shiftKey;
    const cmd = mac ? event.metaKey : event.ctrlKey;
    const result = assembleCanonical(ctrl, alt, shift, cmd, mainKey);
    return result || null;
};

/**
 * 将思源标准快捷键格式化为面向当前平台的展示文本（对齐思源 `adaptHotkey`）。
 */
export const formatHotkeyDisplay = (hotkey: string, isMac?: boolean): string => {
    const normalized = normalizeHotkey(hotkey);
    if (!normalized) {
        return "";
    }
    const mac = isMac ?? isMacPlatform();
    if (mac) {
        return normalized;
    }
    let rest = normalized;
    const parts: string[] = [];
    const hasCtrl = rest.includes("⌃");
    const hasAlt = rest.includes("⌥");
    const hasShift = rest.includes("⇧");
    const hasCmd = rest.includes("⌘");
    rest = rest.replace(/[⌃⌥⇧⌘]/g, "");

    if (hasCmd) {
        parts.push("Ctrl");
    }
    if (hasCtrl) {
        parts.push(hasCmd ? "Meta" : "Ctrl");
    }
    if (hasAlt) {
        parts.push("Alt");
    }
    if (hasShift) {
        parts.push("Shift");
    }

    const displayKey = rest === "⌫" ?
        "Backspace" :
        rest === "⌦" ?
        "Delete" :
        rest === "↩" ?
        "Enter" :
        rest === "⇥" ?
        "Tab" :
        rest;
    parts.push(displayKey);
    return parts.join("+");
};
