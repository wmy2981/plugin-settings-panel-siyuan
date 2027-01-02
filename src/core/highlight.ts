/**
 * 零外部依赖的思源宿主 `window.hljs` 按需加载器、语法高亮与代码块主题样式兜底模块。
 *
 * 设计红线：
 * - 零全局可变单例状态（通过宿主/目标文档 DOM 节点状态协调去重，多插件与多版本共存安全）
 * - 纯浏览器运行时（无 Node / Electron API），绝不修改或覆写宿主 `#protyleHljsStyle`
 * - 未知语言、超长文本或宿主脚本不可用时自动静默降级为转义纯文本，杜绝 XSS
 */
import type {TextareaHighlightOptions} from "../types";

/** 思源宿主内置 highlight.js 资源根路径。 */
export const HOST_HLJS_BASE_PATH = "/stage/protyle/js/highlight.js";
/** 思源宿主主引擎脚本节点 ID（对齐 `highlightRender.ts`）。 */
export const HOST_HLJS_SCRIPT_ID = "protyleHljsScript";
/** 思源宿主扩展语言包脚本节点 ID（对齐 `highlightRender.ts`）。 */
export const HOST_HLJS_THIRD_SCRIPT_ID = "protyleHljsThirdScript";
/** 思源宿主代码块高亮主题样式节点 ID（对齐 `setCodeTheme()`）。 */
export const HOST_HLJS_STYLE_ID = "protyleHljsStyle";
/** 本库在宿主未注入样式时使用的独立兜底 `<link>` ID（绝不覆写 `#protyleHljsStyle`）。 */
export const FALLBACK_HLJS_STYLE_ID = "pspHljsStyle";
/** 默认触发语法高亮的最大字符数上限（32 KB，参考思源预览保护机制）。 */
export const DEFAULT_HIGHLIGHT_MAX_LENGTH = 32768;
/** 默认制表符显示宽度（CSS `tab-size`）。 */
export const DEFAULT_HIGHLIGHT_TAB_SIZE = 4;

const SAFE_THEME_NAME_PATTERN = /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?$/;

const HTML_ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

const HTML_ESCAPE_PATTERN = /[&"'<>]/g;

const escapePlainCode = (value: string): string =>
    value.replace(HTML_ESCAPE_PATTERN, (char) => HTML_ESCAPES[char]);

/** 宿主 `window.hljs.highlight()` 返回值最小结构。 */
export interface HostHljsResult {
    value: string;
    language?: string;
}

/** 宿主 `window.hljs` 最小能力契约。 */
export interface HostHljs {
    highlight(code: string, options: {language: string; ignoreIllegals?: boolean;}): HostHljsResult;
    getLanguage?(languageName: string): unknown;
}

/** 归一化后的 `textarea` 代码高亮配置。 */
export interface NormalizedTextareaHighlight {
    readonly language: string;
    readonly wrap: boolean;
    readonly maxLength: number;
    readonly tabSize: number;
}

/** 单次代码高亮计算结果。 */
export interface HighlightCodeResult {
    /** 渲染到 `<code>` 内的安全 HTML（未高亮或降级时为转义后的纯文本）。 */
    readonly html: string;
    /** 是否实际命中了宿主 `hljs` 语法着色。 */
    readonly highlighted: boolean;
    /** 是否因超过 `maxLength` 而主动降级纯文本。 */
    readonly exceededMaxLength: boolean;
}

interface HljsWindowLike {
    hljs?: unknown;
    siyuan?: {
        config?: {
            appearance?: {
                mode?: number;
                codeBlockThemeLight?: string;
                codeBlockThemeDark?: string;
            };
        };
    };
}

const isHostHljs = (candidate: unknown): candidate is HostHljs =>
    typeof candidate === "object" &&
    candidate !== null &&
    typeof (candidate as HostHljs).highlight === "function";

const globalWindow = (): (Window & HljsWindowLike) | undefined =>
    typeof window !== "undefined" ? (window as Window & HljsWindowLike) : undefined;

const globalDocument = (): Document | undefined =>
    typeof document !== "undefined" ? document : undefined;

/** 归一化 `textarea.highlight` 配置；未配置或语言为空时返回 `undefined`。 */
export const normalizeTextareaHighlight = (
    raw?: string | TextareaHighlightOptions,
): NormalizedTextareaHighlight | undefined => {
    if (raw === undefined) {
        return undefined;
    }
    if (typeof raw === "string") {
        const language = raw.trim();
        if (!language) {
            return undefined;
        }
        return {
            language,
            wrap: false,
            maxLength: DEFAULT_HIGHLIGHT_MAX_LENGTH,
            tabSize: DEFAULT_HIGHLIGHT_TAB_SIZE,
        };
    }
    const language = typeof raw.language === "string" ? raw.language.trim() : "";
    if (!language) {
        return undefined;
    }
    const maxLength = typeof raw.maxLength === "number" && Number.isFinite(raw.maxLength) && raw.maxLength > 0 ?
        Math.floor(raw.maxLength) :
        DEFAULT_HIGHLIGHT_MAX_LENGTH;
    const tabSize = typeof raw.tabSize === "number" && Number.isFinite(raw.tabSize) && raw.tabSize > 0 ?
        Math.min(16, Math.floor(raw.tabSize)) :
        DEFAULT_HIGHLIGHT_TAB_SIZE;
    return {
        language,
        wrap: raw.wrap === true,
        maxLength,
        tabSize,
    };
};

/** 检测宿主 `hljs` 是否支持指定语言（若 mock/精简实现未提供 `getLanguage`，交由 `highlight()` 尝试）。 */
export const hasHljsLanguage = (hljs: HostHljs, language: string): boolean => {
    const lang = language.trim();
    if (!lang) {
        return false;
    }
    if (typeof hljs.getLanguage !== "function") {
        return true;
    }
    try {
        return Boolean(hljs.getLanguage(lang));
    } catch {
        return false;
    }
};

/** 优先从目标 `ownerDocument.defaultView` 读取 `hljs`，不存在时复用主窗口 `window.hljs`。 */
export const getHostHljs = (ownerDocument?: Document): HostHljs | undefined => {
    const ownerWin = ownerDocument?.defaultView as (Window & HljsWindowLike) | null | undefined;
    if (ownerWin && isHostHljs(ownerWin.hljs)) {
        return ownerWin.hljs;
    }
    const mainWin = globalWindow();
    if (mainWin && isHostHljs(mainWin.hljs)) {
        return mainWin.hljs;
    }
    return undefined;
};

/** 定位持有当前 `hljs` 的文档（确保 `third-languages.js` 注入到同一运行上下文）。 */
const resolveHljsScriptDocument = (ownerDocument?: Document): Document | undefined => {
    const ownerWin = ownerDocument?.defaultView as (Window & HljsWindowLike) | null | undefined;
    if (ownerWin && isHostHljs(ownerWin.hljs) && ownerDocument) {
        return ownerDocument;
    }
    return globalDocument() ?? ownerDocument;
};

/**
 * 向目标文档按需注入宿主脚本（无模块级单例状态，遵循思源 `addScript` 约定：
 * 仅在加载完成后设置宿主 ID，避免宿主在加载中误判脚本已就绪）。
 */
const loadHostScript = (
    doc: Document,
    src: string,
    hostId: string,
    kind: "core" | "third",
): Promise<boolean> => {
    if (doc.getElementById(hostId)) {
        return Promise.resolve(true);
    }
    const existing = doc.querySelector<HTMLScriptElement>(
        `script[data-psp-hljs="${kind}"][data-psp-hljs-state="loading"]`,
    );
    if (existing) {
        return new Promise<boolean>((resolve) => {
            const onLoad = (): void => {
                existing.removeEventListener("error", onError);
                resolve(true);
            };
            const onError = (): void => {
                existing.removeEventListener("load", onLoad);
                resolve(false);
            };
            existing.addEventListener("load", onLoad, {once: true});
            existing.addEventListener("error", onError, {once: true});
        });
    }
    if (!doc.head) {
        return Promise.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
        const script = doc.createElement("script");
        script.src = src;
        script.async = true;
        script.dataset.pspHljs = kind;
        script.dataset.pspHljsState = "loading";
        const onLoad = (): void => {
            script.removeEventListener("error", onError);
            script.dataset.pspHljsState = "loaded";
            if (!doc.getElementById(hostId)) {
                script.id = hostId;
            }
            resolve(true);
        };
        const onError = (): void => {
            script.removeEventListener("load", onLoad);
            script.dataset.pspHljsState = "failed";
            script.remove();
            resolve(false);
        };
        script.addEventListener("load", onLoad, {once: true});
        script.addEventListener("error", onError, {once: true});
        doc.head.append(script);
    });
};

/**
 * 按需获取并加载思源宿主 `window.hljs`：
 * 1. 优先复用 `ownerDocument.defaultView.hljs ?? window.hljs`；
 * 2. 若未加载，按需注入 `/stage/protyle/js/highlight.js/highlight.min.js`（先检查 `#protyleHljsScript`）；
 * 3. 若指定了 `language` 且 `hljs.getLanguage(language)` 缺失，再按需追加加载 `third-languages.js`。
 */
export const ensureHostHljs = async (
    ownerDocument?: Document,
    language?: string,
): Promise<HostHljs | undefined> => {
    let hljs = getHostHljs(ownerDocument);
    if (!hljs) {
        const scriptDoc = resolveHljsScriptDocument(ownerDocument);
        if (!scriptDoc) {
            return undefined;
        }
        const loaded = await loadHostScript(
            scriptDoc,
            `${HOST_HLJS_BASE_PATH}/highlight.min.js`,
            HOST_HLJS_SCRIPT_ID,
            "core",
        );
        if (!loaded) {
            return undefined;
        }
        hljs = getHostHljs(ownerDocument);
        if (!hljs) {
            return undefined;
        }
    }
    const lang = language?.trim();
    if (lang && typeof hljs.getLanguage === "function" && !hasHljsLanguage(hljs, lang)) {
        const scriptDoc = resolveHljsScriptDocument(ownerDocument);
        if (scriptDoc && !scriptDoc.getElementById(HOST_HLJS_THIRD_SCRIPT_ID)) {
            await loadHostScript(
                scriptDoc,
                `${HOST_HLJS_BASE_PATH}/third-languages.js`,
                HOST_HLJS_THIRD_SCRIPT_ID,
                "third",
            );
        }
    }
    return getHostHljs(ownerDocument) ?? hljs;
};

/** 根据宿主 `#protyleHljsStyle` 或 `window.siyuan.config.appearance` 推导代码块高亮主题 CSS 路径。 */
export const resolveCodeBlockThemeHref = (ownerDocument?: Document): string => {
    const mainDoc = globalDocument();
    if (mainDoc && mainDoc !== ownerDocument) {
        const mainLink = mainDoc.getElementById(HOST_HLJS_STYLE_ID) as HTMLLinkElement | null;
        const mainHref = mainLink?.getAttribute("href")?.trim() || mainLink?.href?.trim();
        if (mainHref) {
            return mainHref;
        }
    }
    const ownerWin = ownerDocument?.defaultView as (Window & HljsWindowLike) | null | undefined;
    const appearance = ownerWin?.siyuan?.config?.appearance ?? globalWindow()?.siyuan?.config?.appearance;
    const isDark = typeof appearance?.mode === "number" ?
        appearance.mode !== 0 :
        ownerDocument?.documentElement?.getAttribute("data-theme-mode") === "dark";
    const rawTheme = isDark ? appearance?.codeBlockThemeDark : appearance?.codeBlockThemeLight;
    const trimmed = typeof rawTheme === "string" ? rawTheme.trim() : "";
    const theme = trimmed && SAFE_THEME_NAME_PATTERN.test(trimmed) && !trimmed.includes("..") ?
        trimmed :
        (isDark ? "github-dark" : "default");
    return `${HOST_HLJS_BASE_PATH}/styles/${theme}.min.css`;
};

/**
 * 确保目标 `ownerDocument` 中加载了与思源当前亮/暗模式匹配的代码块高亮样式：
 * - 若目标文档已存在宿主 `#protyleHljsStyle`，直接复用并清理旧兜底 `<link>`，绝不修改宿主节点；
 * - 否则按主窗口 `#protyleHljsStyle.href` 或 `appearance` 配置维护独立 ID 的兜底 `<link id="pspHljsStyle">`。
 */
export const ensureHostHljsStyle = (ownerDocument?: Document): HTMLLinkElement | null => {
    const doc = ownerDocument ?? globalDocument();
    if (!doc?.head) {
        return null;
    }
    const hostLink = doc.getElementById(HOST_HLJS_STYLE_ID) as HTMLLinkElement | null;
    if (hostLink) {
        doc.getElementById(FALLBACK_HLJS_STYLE_ID)?.remove();
        return hostLink;
    }
    const href = resolveCodeBlockThemeHref(doc);
    let fallbackLink = doc.getElementById(FALLBACK_HLJS_STYLE_ID) as HTMLLinkElement | null;
    if (!fallbackLink) {
        fallbackLink = doc.createElement("link");
        fallbackLink.id = FALLBACK_HLJS_STYLE_ID;
        fallbackLink.rel = "stylesheet";
        fallbackLink.dataset.pspHljsStyle = "1";
        fallbackLink.setAttribute("href", href);
        doc.head.append(fallbackLink);
    } else if (fallbackLink.getAttribute("href") !== href) {
        fallbackLink.setAttribute("href", href);
    }
    return fallbackLink;
};

/**
 * 使用宿主 `hljs` 对代码做同步语法高亮（纯字符串变换，可直接跨窗口复用主窗口 `window.hljs`）。
 * 超出 `maxLength`、语言缺失、宿主未就绪或抛出异常时均静默降级为转义纯文本，不启用 `highlightAuto()`。
 */
export const highlightCodeHtml = (
    code: string,
    language: string,
    options: {
        hljs?: HostHljs;
        ownerDocument?: Document;
        maxLength?: number;
    } = {},
): HighlightCodeResult => {
    const maxLength = typeof options.maxLength === "number" &&
        Number.isFinite(options.maxLength) &&
        options.maxLength > 0 ?
        Math.floor(options.maxLength) :
        DEFAULT_HIGHLIGHT_MAX_LENGTH;
    if (code.length > maxLength) {
        return {
            html: escapePlainCode(code),
            highlighted: false,
            exceededMaxLength: true,
        };
    }
    const lang = language.trim();
    if (!lang) {
        return {
            html: escapePlainCode(code),
            highlighted: false,
            exceededMaxLength: false,
        };
    }
    const hljs = options.hljs ?? getHostHljs(options.ownerDocument);
    if (!hljs || !hasHljsLanguage(hljs, lang)) {
        return {
            html: escapePlainCode(code),
            highlighted: false,
            exceededMaxLength: false,
        };
    }
    try {
        const result = hljs.highlight(code, {language: lang, ignoreIllegals: true});
        if (typeof result?.value === "string") {
            return {
                html: result.value,
                highlighted: true,
                exceededMaxLength: false,
            };
        }
    } catch {
        // 静默降级为转义纯文本
    }
    return {
        html: escapePlainCode(code),
        highlighted: false,
        exceededMaxLength: false,
    };
};
