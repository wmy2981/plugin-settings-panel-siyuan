/**
 * 思源生态实体选择器（笔记本 / 文档 / 标签）纯逻辑与内核 HTTP API 适配。
 *
 * 严格零 Node / Electron 依赖，仅使用思源前端 `fetchSyncPost` 与浏览器运行时，
 * 在桌面端、移动端与 Electron 独立设置窗口中均可通用。
 */
import {fetchSyncPost} from "siyuan";
import type {
    EntityLoaderContext,
    EntityOption,
    SettingField,
    SiYuanBlockType,
    SiYuanEntityType,
} from "../types";

export type EntityField = Extract<SettingField, {kind: "entity";}>;

/** 判定实体选择器是否处于多选模式。 */
export const isEntityMultiple = (
    field: Pick<EntityField, "multiple" | "default">,
): boolean => field.multiple === true || (field.multiple !== false && Array.isArray(field.default));

/** 判定实体选择器是否允许空值。 */
export const isEntityClearable = (
    field: Pick<EntityField, "multiple" | "default" | "clearable">,
): boolean => field.clearable === true || (field.clearable !== false && (isEntityMultiple(field) || field.default === ""));

/** 解析实体多选数量上下限。 */
export const resolveEntityLimits = (
    field: Pick<EntityField, "minItems" | "maxItems">,
): {min: number; max?: number;} => {
    const min = typeof field.minItems === "number" && Number.isFinite(field.minItems) && field.minItems > 0 ?
        Math.floor(field.minItems) :
        0;
    const rawMax = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
        Math.floor(field.maxItems) :
        undefined;
    const max = rawMax !== undefined && rawMax < min ? min : rawMax;
    return {min, max};
};

/** 归一化实体选择器单选/多选持久化值（标准 ID / 标签名或去重后的 `string[]`）。 */
export const normalizeEntityValue = (
    raw: unknown,
    field: Pick<EntityField, "default" | "multiple" | "clearable" | "maxItems">,
): {value: string | string[]; valid: boolean;} => {
    if (isEntityMultiple(field)) {
        const max = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
            Math.floor(field.maxItems) :
            undefined;
        const normalizeList = (input: readonly unknown[]): string[] => {
            const list: string[] = [];
            const seen = new Set<string>();
            for (const entry of input) {
                if (typeof entry !== "string") {
                    continue;
                }
                const trimmed = entry.trim();
                if (!trimmed || seen.has(trimmed)) {
                    continue;
                }
                if (max !== undefined && list.length >= max) {
                    break;
                }
                seen.add(trimmed);
                list.push(trimmed);
            }
            return list;
        };
        if (Array.isArray(raw) && raw.every((entry) => typeof entry === "string")) {
            return {value: normalizeList(raw), valid: true};
        }
        const fallback = Array.isArray(field.default) ? normalizeList(field.default) : [];
        return {value: fallback, valid: false};
    }
    const fallback = typeof field.default === "string" ? field.default.trim() : "";
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed === "" && !isEntityClearable(field) && fallback !== "") {
            return {value: fallback, valid: false};
        }
        return {value: trimmed, valid: true};
    }
    return {value: fallback, valid: false};
};

/** 去除思源全文检索返回的 `<mark>` 高亮标签与常见 HTML 实体，提取纯文本标题。 */
export const stripSearchHighlights = (raw: string): string =>
    raw
        .replace(/<\/?mark\b[^>]*>/gi, "")
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, "&")
        .trim();

/** 规范化思源文档文件名（去掉 `.sy` 后缀）。 */
export const stripSyExtension = (name: string): string =>
    name.endsWith(".sy") ? name.slice(0, -3) : name;

/** 分类解析后的思源实体图标（兼容动态图标 API、自定义图片、宿主 SVG symbol 与 Unicode Emoji）。 */
export type ResolvedEntityIcon =
    | {kind: "none";}
    | {kind: "image"; src: string;}
    | {kind: "symbol"; symbol: string;}
    | {kind: "emoji"; text: string;};

const DYNAMIC_ICON_PATH = /^\/?api\/icon\/getDynamicIcon\?/i;
const EMOJI_ASSET_PATH = /^\/?emojis\/[^\s]+$/i;
const CUSTOM_IMAGE_FILE = /^[^:/?#\s][^?#\s]*\.(?:png|jpe?g|gif|webp|svg|ico|avif)$/i;
const HOST_SVG_SYMBOL = /^icon[A-Za-z0-9_-]+$/;
const HEX_CODEPOINT_SEQ = /^[0-9a-f]{2,6}(?:-[0-9a-f]{2,6})*$/i;

const isValidEmojiCodepointSequence = (cps: readonly number[]): boolean => {
    if (cps.length === 0) {
        return false;
    }
    const first = cps[0];
    // 允许键帽序列（0023 / 002a / 0030-0039 后接 20e3 或 fe0f-20e3）
    const isKeycap = (first === 0x23 || first === 0x2a || (first >= 0x30 && first <= 0x39)) &&
        (cps.includes(0x20e3));
    if (!isKeycap && (first < 0xa9 || first > 0x1ffff)) {
        return false;
    }
    return cps.every((cp) => {
        if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) {
            return false;
        }
        if (cp >= 0xd800 && cp <= 0xdfff) {
            return false;
        }
        // 仅允许常规 BMP/SMP 码点，或旗帜/地区标签序列（E0020..E007F）
        return cp <= 0x1ffff || (cp >= 0xe0020 && cp <= 0xe007f);
    });
};

/** 严格分类思源笔记本/文档图标字符串，避免把动态图标路径、图片名或非法十六进制串渲染为纯文本。 */
export const classifySiYuanIcon = (raw?: string): ResolvedEntityIcon => {
    const trimmed = (raw ?? "").trim();
    if (!trimmed) {
        return {kind: "none"};
    }
    if (DYNAMIC_ICON_PATH.test(trimmed)) {
        return {kind: "image", src: `/${trimmed.replace(/^\/+/, "")}`};
    }
    if (EMOJI_ASSET_PATH.test(trimmed) && !trimmed.includes("..")) {
        return {kind: "image", src: `/${trimmed.replace(/^\/+/, "")}`};
    }
    if (CUSTOM_IMAGE_FILE.test(trimmed) && !trimmed.includes("..")) {
        return {kind: "image", src: `/emojis/${trimmed.replace(/^\/+/, "")}`};
    }
    if (HOST_SVG_SYMBOL.test(trimmed)) {
        return {kind: "symbol", symbol: trimmed};
    }
    if (HEX_CODEPOINT_SEQ.test(trimmed)) {
        try {
            const cps = trimmed.split("-").map((hex) => Number.parseInt(hex, 16));
            if (isValidEmojiCodepointSequence(cps)) {
                return {kind: "emoji", text: String.fromCodePoint(...cps)};
            }
        } catch {
            // ignore invalid codepoint
        }
        return {kind: "none"};
    }
    // 仅允许已解码的真实 Unicode 非 ASCII 符号，禁止把任意 ASCII 哈希/路径原样输出
    if (/[^\x00-\x7f]/.test(trimmed) && !/[/?]/.test(trimmed) && trimmed.length <= 16) {
        return {kind: "emoji", text: trimmed};
    }
    return {kind: "none"};
};

/** 将思源返回码点（如 `"1f4d3"`）转换为 Unicode 字符，动态图标/自定义图片路径归一化为安全 URL，非法串返回空串。 */
export const decodeSiYuanIcon = (raw?: string): string => {
    const resolved = classifySiYuanIcon(raw);
    if (resolved.kind === "image") {
        return resolved.src;
    }
    if (resolved.kind === "symbol") {
        return resolved.symbol;
    }
    if (resolved.kind === "emoji") {
        return resolved.text;
    }
    return "";
};

interface ApiResponse<T> {
    code?: number;
    msg?: string;
    data?: T;
}

interface RawNotebook {
    id?: string;
    name?: string;
    icon?: string;
    closed?: boolean;
    sort?: number;
}

interface RawDocItem {
    id?: string;
    name?: string;
    path?: string;
    icon?: string;
    subFileCount?: number;
    hCtime?: string;
    hMtime?: string;
}

interface RawSearchBlock {
    id?: string;
    rootID?: string;
    box?: string;
    path?: string;
    hPath?: string;
    content?: string;
    fContent?: string;
    fcontent?: string;
    markdown?: string;
    name?: string;
    type?: string;
    subType?: string;
    ial?: Record<string, string>;
}

interface RawSearchTemplate {
    path?: string;
    relativePath?: string;
    content?: string;
}

interface RawDirEntry {
    name?: string;
    isDir?: boolean;
    isSymlink?: boolean;
    updated?: number;
}

interface RawAvSearchResult {
    avID?: string;
    avName?: string;
    viewName?: string;
    viewID?: string;
    viewLayout?: string;
    blockID?: string;
    hPath?: string;
    children?: RawAvSearchResult[];
}

interface RawTagNode {
    name?: string;
    label?: string;
    count?: number;
    children?: RawTagNode[];
}

const isSuccessResponse = <T>(res: unknown): res is ApiResponse<T> =>
    typeof res === "object" && res !== null && ((res as ApiResponse<T>).code === 0 || (res as ApiResponse<T>).code === undefined);

const readWindowNotebooks = (): RawNotebook[] => {
    const g = typeof window !== "undefined" ?
        (window as unknown as {siyuan?: {notebooks?: RawNotebook[];};}) :
        undefined;
    return Array.isArray(g?.siyuan?.notebooks) ? g.siyuan.notebooks : [];
};

/** 从思源内核拉取笔记本列表（失败时自动回退至 `window.siyuan.notebooks`）。 */
export const fetchSiYuanNotebooks = async (options: {
    includeClosed?: boolean;
    notebookIds?: readonly string[];
    excludeNotebooks?: readonly string[];
} = {}): Promise<EntityOption[]> => {
    let rawList: RawNotebook[] = [];
    try {
        const res = await fetchSyncPost("/api/notebook/lsNotebooks", {});
        if (isSuccessResponse<{notebooks?: RawNotebook[];}>(res) && Array.isArray(res.data?.notebooks)) {
            rawList = res.data.notebooks;
        }
    } catch {
        // 回退读取运行时缓存
    }
    if (rawList.length === 0) {
        rawList = readWindowNotebooks();
    }
    const includeClosed = options.includeClosed === true;
    const allowSet = options.notebookIds && options.notebookIds.length > 0 ? new Set(options.notebookIds) : undefined;
    const excludeSet = options.excludeNotebooks && options.excludeNotebooks.length > 0 ?
        new Set(options.excludeNotebooks) :
        undefined;

    return rawList
        .filter((nb): nb is RawNotebook & {id: string;} => typeof nb.id === "string" && nb.id.trim() !== "")
        .filter((nb) => includeClosed || nb.closed !== true)
        .filter((nb) => (!allowSet || allowSet.has(nb.id)) && (!excludeSet || !excludeSet.has(nb.id)))
        .map((nb) => ({
            id: nb.id,
            label: (nb.name ?? "").trim() || nb.id,
            icon: decodeSiYuanIcon(nb.icon),
            closed: nb.closed === true,
            notebookId: nb.id,
            path: "/",
            hasChildren: true,
        }));
};

/** 按笔记本与路径列出下一级思源文档节点。 */
export const fetchSiYuanDocsByPath = async (options: {
    notebook: string;
    path?: string;
    notebookName?: string;
    maxListCount?: number;
}): Promise<EntityOption[]> => {
    const payload: {notebook: string; path: string; maxListCount?: number;} = {
        notebook: options.notebook,
        path: options.path && options.path.trim() ? options.path : "/",
    };
    if (typeof options.maxListCount === "number" && Number.isFinite(options.maxListCount) && options.maxListCount > 0) {
        payload.maxListCount = Math.floor(options.maxListCount);
    }
    const res = await fetchSyncPost("/api/filetree/listDocsByPath", payload);
    if (!isSuccessResponse<{files?: RawDocItem[];}>(res)) {
        throw new Error((res as ApiResponse<unknown> | null)?.msg || "Failed to list documents");
    }
    const files = Array.isArray(res.data?.files) ? res.data.files : [];
    return files
        .filter((file): file is RawDocItem & {id: string;} => typeof file.id === "string" && file.id.trim() !== "")
        .map((file) => {
            const label = stripSyExtension((file.name ?? "").trim()) || file.id;
            return {
                id: file.id,
                label,
                icon: decodeSiYuanIcon(file.icon),
                notebookId: options.notebook,
                path: typeof file.path === "string" ? file.path : undefined,
                description: options.notebookName,
                hasChildren: typeof file.subFileCount === "number" ? file.subFileCount > 0 : false,
            };
        });
};

/** 按关键字检索思源文档。 */
export const searchSiYuanDocs = async (options: {
    query: string;
    notebookIds?: readonly string[];
    notebookNames?: ReadonlyMap<string, string>;
    limit?: number;
}): Promise<EntityOption[]> => {
    const query = options.query.trim();
    if (!query) {
        return [];
    }
    const pageSize = typeof options.limit === "number" && Number.isFinite(options.limit) && options.limit > 0 ?
        Math.floor(options.limit) :
        30;
    const payload: Record<string, unknown> = {
        query,
        method: 0,
        types: {
            document: true,
            heading: false,
            list: false,
            listItem: false,
            codeBlock: false,
            htmlBlock: false,
            mathBlock: false,
            table: false,
            blockquote: false,
            superBlock: false,
            paragraph: false,
            embedBlock: false,
            databaseBlock: false,
        },
        paths: options.notebookIds && options.notebookIds.length > 0 ? [...options.notebookIds] : [],
        groupBy: 0,
        orderBy: 0,
        page: 1,
        pageSize,
    };
    const res = await fetchSyncPost("/api/search/fullTextSearchBlock", payload);
    if (!isSuccessResponse<{blocks?: RawSearchBlock[];}>(res)) {
        throw new Error((res as ApiResponse<unknown> | null)?.msg || "Failed to search documents");
    }
    const blocks = Array.isArray(res.data?.blocks) ? res.data.blocks : [];
    const seen = new Set<string>();
    const results: EntityOption[] = [];
    for (const block of blocks) {
        const id = (block.rootID || block.id || "").trim();
        if (!id || seen.has(id)) {
            continue;
        }
        seen.add(id);
        const hPath = (block.hPath ?? "").trim();
        const titleFromPath = hPath ? hPath.split("/").filter(Boolean).pop() ?? "" : "";
        const label = stripSearchHighlights(block.fContent || block.content || "") ||
            titleFromPath ||
            id;
        const nbName = block.box ? options.notebookNames?.get(block.box) : undefined;
        const descParts = [nbName, hPath].filter(Boolean);
        results.push({
            id,
            label,
            icon: decodeSiYuanIcon(block.ial?.icon),
            notebookId: block.box,
            path: block.path,
            description: descParts.join(" · ") || undefined,
            hasChildren: false,
        });
    }
    return results;
};

/** 按文档 ID 解析思源人类可读路径（用于已选 ID 的标签回显）。 */
export const resolveSiYuanDocHPath = async (docId: string): Promise<string | undefined> => {
    const clean = docId.trim();
    if (!clean) {
        return undefined;
    }
    try {
        const res = await fetchSyncPost("/api/filetree/getHPathByID", {id: clean});
        if (isSuccessResponse<string>(res) && typeof res.data === "string" && res.data.trim()) {
            return res.data.trim();
        }
    } catch {
        // 忽略网络或权限异常，回退展示原 ID
    }
    return undefined;
};

const flattenTagNodes = (nodes: readonly RawTagNode[], out: EntityOption[], seen: Set<string>): void => {
    for (const node of nodes) {
        const tag = (node.label || node.name || "").trim();
        if (tag && !seen.has(tag)) {
            seen.add(tag);
            out.push({
                id: tag,
                label: `#${tag}`,
                count: typeof node.count === "number" && Number.isFinite(node.count) ? node.count : undefined,
            });
        }
        if (Array.isArray(node.children) && node.children.length > 0) {
            flattenTagNodes(node.children, out, seen);
        }
    }
};

/** 从思源内核拉取工作空间全部标签。 */
export const fetchSiYuanTags = async (options: {sort?: number;} = {}): Promise<EntityOption[]> => {
    const sort = typeof options.sort === "number" && Number.isFinite(options.sort) ? Math.floor(options.sort) : 0;
    const res = await fetchSyncPost("/api/tag/getTag", {sort});
    if (!isSuccessResponse<RawTagNode[]>(res)) {
        throw new Error((res as ApiResponse<unknown> | null)?.msg || "Failed to load tags");
    }
    const data = Array.isArray(res.data) ? res.data : [];
    const out: EntityOption[] = [];
    flattenTagNodes(data, out, new Set<string>());
    return out;
};

const normalizeWorkspacePath = (raw: string, fallback = "/data"): string => {
    const normalized = raw.trim().replace(/\\/g, "/").replace(/\/+/g, "/");
    if (!normalized) {
        return fallback;
    }
    const withLeading = normalized.startsWith("/") ? normalized : `/${normalized}`;
    return withLeading.length > 1 ? withLeading.replace(/\/+$/, "") : withLeading;
};

const matchesExtensions = (fileName: string, extensions?: readonly string[]): boolean => {
    if (!extensions || extensions.length === 0) {
        return true;
    }
    const lower = fileName.toLowerCase();
    return extensions.some((ext) => {
        const clean = ext.trim().toLowerCase();
        if (!clean) {
            return false;
        }
        const suffix = clean.startsWith(".") ? clean : `.${clean}`;
        return lower.endsWith(suffix);
    });
};

/** 从思源内核检索工作空间模板（基于 `/api/search/searchTemplate`）。 */
export const fetchSiYuanTemplates = async (options: {
    query?: string;
    extensions?: readonly string[];
    pathFormat?: "relative" | "full";
} = {}): Promise<EntityOption[]> => {
    const query = (options.query ?? "").trim();
    const res = await fetchSyncPost("/api/search/searchTemplate", {k: query});
    if (!isSuccessResponse<{templates?: RawSearchTemplate[];}>(res)) {
        throw new Error((res as ApiResponse<unknown> | null)?.msg || "Failed to load templates");
    }
    const templates = Array.isArray(res.data?.templates) ? res.data.templates : [];
    const pathFormat = options.pathFormat ?? "relative";
    const out: EntityOption[] = [];
    const seen = new Set<string>();
    for (const tpl of templates) {
        const relRaw = (tpl.relativePath ?? "").trim().replace(/\\/g, "/");
        const fullRaw = (tpl.path ?? "").trim().replace(/\\/g, "/");
        const displayName = stripSearchHighlights(tpl.content || "") ||
            (relRaw.split("/").filter(Boolean).pop() ?? fullRaw.split("/").filter(Boolean).pop() ?? "");
        const id = pathFormat === "full" ? (fullRaw || relRaw) : (relRaw || fullRaw);
        if (!id || seen.has(id)) {
            continue;
        }
        if (!matchesExtensions(relRaw || fullRaw || displayName, options.extensions)) {
            continue;
        }
        seen.add(id);
        const dirParts = (relRaw || id).split("/").filter(Boolean);
        dirParts.pop();
        out.push({
            id,
            label: displayName || id,
            description: dirParts.length > 0 ? dirParts.join("/") : (relRaw || fullRaw),
            icon: "iconMarkdown",
            path: relRaw || fullRaw,
            hasChildren: false,
        });
    }
    return out;
};

/** 通过思源内核 `/api/file/readDir` 浏览工作空间目录及文件。 */
export const fetchSiYuanWorkspaceFiles = async (options: {
    rootPath?: string;
    path?: string;
    extensions?: readonly string[];
    allowDirectory?: boolean;
    includeHidden?: boolean;
} = {}): Promise<EntityOption[]> => {
    const rootPath = normalizeWorkspacePath(options.rootPath ?? "/data", "/data");
    const targetPath = options.path ? normalizeWorkspacePath(options.path, rootPath) : rootPath;
    const res = await fetchSyncPost("/api/file/readDir", {path: targetPath});
    if (!isSuccessResponse<RawDirEntry[]>(res)) {
        throw new Error((res as ApiResponse<unknown> | null)?.msg || "Failed to read workspace directory");
    }
    const entries = Array.isArray(res.data) ? res.data : [];
    const includeHidden = options.includeHidden === true;
    const out: EntityOption[] = [];
    for (const entry of entries) {
        const name = (entry.name ?? "").trim();
        if (!name || (!includeHidden && name.startsWith("."))) {
            continue;
        }
        const isDir = entry.isDir === true;
        if (!isDir && !matchesExtensions(name, options.extensions)) {
            continue;
        }
        const fullPath = targetPath === "/" ? `/${name}` : `${targetPath}/${name}`;
        const ext = !isDir && name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : undefined;
        out.push({
            id: fullPath,
            label: name,
            description: fullPath,
            icon: isDir ? "iconFolder" : "iconFile",
            badge: isDir ? undefined : ext,
            path: fullPath,
            hasChildren: isDir,
            isDirectory: isDir,
        });
    }
    out.sort((a, b) => {
        const aDir = a.isDirectory ? 0 : 1;
        const bDir = b.isDirectory ? 0 : 1;
        if (aDir !== bDir) {
            return aDir - bDir;
        }
        return a.label.localeCompare(b.label);
    });
    return out;
};

const ALL_SIYUAN_BLOCK_TYPE_KEYS: readonly SiYuanBlockType[] = [
    "document",
    "heading",
    "list",
    "listItem",
    "codeBlock",
    "htmlBlock",
    "mathBlock",
    "table",
    "blockquote",
    "superBlock",
    "paragraph",
    "embedBlock",
    "databaseBlock",
];

const DEFAULT_BLOCK_TYPE_SELECTION: readonly SiYuanBlockType[] = [
    "heading",
    "paragraph",
    "list",
    "listItem",
    "codeBlock",
    "table",
    "blockquote",
    "superBlock",
    "mathBlock",
    "htmlBlock",
    "embedBlock",
    "databaseBlock",
];

const BLOCK_TYPE_ICON_MAP: Readonly<Record<string, string>> = {
    d: "iconFile",
    h: "iconHeadings",
    p: "iconParagraph",
    l: "iconList",
    i: "iconListItem",
    c: "iconCode",
    t: "iconTable",
    b: "iconQuote",
    s: "iconSuper",
    m: "iconMath",
    html: "iconHTML5",
    query_embed: "iconSQL",
    av: "iconDatabase",
    NodeDocument: "iconFile",
    NodeHeading: "iconHeadings",
    NodeParagraph: "iconParagraph",
    NodeList: "iconList",
    NodeListItem: "iconListItem",
    NodeCodeBlock: "iconCode",
    NodeTable: "iconTable",
    NodeBlockquote: "iconQuote",
    NodeSuperBlock: "iconSuper",
    NodeMathBlock: "iconMath",
    NodeHTMLBlock: "iconHTML5",
    NodeBlockQueryEmbed: "iconSQL",
    NodeAttributeView: "iconDatabase",
};

const BLOCK_TYPE_SHORT_LABEL: Readonly<Record<string, string>> = {
    d: "doc",
    h: "heading",
    p: "paragraph",
    l: "list",
    i: "item",
    c: "code",
    t: "table",
    b: "quote",
    s: "super",
    m: "math",
    html: "html",
    query_embed: "embed",
    av: "av",
    NodeDocument: "doc",
    NodeHeading: "heading",
    NodeParagraph: "paragraph",
    NodeList: "list",
    NodeListItem: "item",
    NodeCodeBlock: "code",
    NodeTable: "table",
    NodeBlockquote: "quote",
    NodeSuperBlock: "super",
    NodeMathBlock: "math",
    NodeHTMLBlock: "html",
    NodeBlockQueryEmbed: "embed",
    NodeAttributeView: "av",
};

/** 检索思源内容块（基于 `/api/search/fullTextSearchBlock`，支持块类型筛选与笔记本限定）。 */
export const searchSiYuanBlocks = async (options: {
    query?: string;
    blockTypes?: readonly SiYuanBlockType[];
    notebookIds?: readonly string[];
    notebookNames?: ReadonlyMap<string, string>;
    limit?: number;
    method?: 0 | 1 | 2 | 3;
    showBlockType?: boolean;
} = {}): Promise<EntityOption[]> => {
    const query = (options.query ?? "").trim();
    const pageSize = typeof options.limit === "number" && Number.isFinite(options.limit) && options.limit > 0 ?
        Math.floor(options.limit) :
        30;
    const enabledTypes = new Set(
        options.blockTypes && options.blockTypes.length > 0 ? options.blockTypes : DEFAULT_BLOCK_TYPE_SELECTION,
    );
    const types: Record<string, boolean> = {};
    for (const key of ALL_SIYUAN_BLOCK_TYPE_KEYS) {
        types[key] = enabledTypes.has(key);
    }
    const payload: Record<string, unknown> = {
        query,
        method: options.method ?? 0,
        types,
        paths: options.notebookIds && options.notebookIds.length > 0 ? [...options.notebookIds] : [],
        groupBy: 0,
        orderBy: query ? 0 : 7,
        page: 1,
        pageSize,
    };
    const res = await fetchSyncPost("/api/search/fullTextSearchBlock", payload);
    if (!isSuccessResponse<{blocks?: RawSearchBlock[];}>(res)) {
        throw new Error((res as ApiResponse<unknown> | null)?.msg || "Failed to search blocks");
    }
    const blocks = Array.isArray(res.data?.blocks) ? res.data.blocks : [];
    const seen = new Set<string>();
    const results: EntityOption[] = [];
    for (const block of blocks) {
        const id = (block.id || "").trim();
        if (!id || seen.has(id)) {
            continue;
        }
        seen.add(id);
        const rawText = stripSearchHighlights(block.fContent || block.fcontent || block.content || block.markdown || "");
        const label = rawText.length > 96 ? `${rawText.slice(0, 96)}…` : (rawText || block.name?.trim() || id);
        const hPath = (block.hPath ?? "").trim();
        const nbName = block.box ? options.notebookNames?.get(block.box) : undefined;
        const descParts = [nbName, hPath].filter(Boolean);
        const blockType = (block.type ?? "").trim();
        results.push({
            id,
            label,
            icon: BLOCK_TYPE_ICON_MAP[blockType] ?? "iconParagraph",
            badge: options.showBlockType !== false ? (BLOCK_TYPE_SHORT_LABEL[blockType] || blockType || undefined) : undefined,
            notebookId: block.box,
            path: block.path,
            description: descParts.join(" · ") || undefined,
            blockType: blockType || undefined,
            hasChildren: false,
        });
    }
    return results;
};

/** 检索思源属性视图 / 数据库（基于 `/api/av/searchAttributeView`）。 */
export const searchSiYuanAttributeViews = async (options: {
    query?: string;
    excludes?: readonly string[];
    includeViewMatches?: boolean;
    valueField?: "avID" | "blockID";
} = {}): Promise<EntityOption[]> => {
    const payload: {
        keyword: string;
        includeViewMatches: boolean;
        excludes?: string[];
    } = {
        keyword: (options.query ?? "").trim(),
        includeViewMatches: options.includeViewMatches === true,
    };
    if (options.excludes && options.excludes.length > 0) {
        payload.excludes = [...options.excludes];
    }
    const res = await fetchSyncPost("/api/av/searchAttributeView", payload);
    if (!isSuccessResponse<{results?: RawAvSearchResult[];}>(res)) {
        throw new Error((res as ApiResponse<unknown> | null)?.msg || "Failed to search attribute views");
    }
    const rawResults = Array.isArray(res.data?.results) ? res.data.results : [];
    const valueField = options.valueField ?? "avID";
    const out: EntityOption[] = [];
    const seen = new Set<string>();
    const visit = (list: readonly RawAvSearchResult[]): void => {
        for (const item of list) {
            const rawId = valueField === "blockID" ?
                (item.blockID || item.avID || "") :
                (item.avID || item.blockID || "");
            const id = rawId.trim();
            if (id && !seen.has(id)) {
                seen.add(id);
                const avName = (item.avName ?? "").trim();
                const viewName = (item.viewName ?? "").trim();
                const label = avName || viewName || id;
                const descParts = [item.hPath?.trim(), viewName && viewName !== label ? viewName : ""].filter(Boolean);
                out.push({
                    id,
                    label,
                    description: descParts.join(" · ") || undefined,
                    badge: item.viewLayout?.trim() || undefined,
                    icon: "iconDatabase",
                    hasChildren: false,
                });
            }
            if (Array.isArray(item.children) && item.children.length > 0) {
                visit(item.children);
            }
        }
    };
    visit(rawResults);
    return out;
};

/** 统一实体数据加载分发（支持开发者 `loader` 覆写与 `filter` 过滤）。 */
export const loadEntityOptions = async (
    field: Pick<
        EntityField,
        | "entityType"
        | "includeClosed"
        | "notebookIds"
        | "excludeNotebooks"
        | "maxListCount"
        | "searchLimit"
        | "tagSort"
        | "rootPath"
        | "extensions"
        | "allowDirectory"
        | "includeHidden"
        | "templatePathFormat"
        | "blockTypes"
        | "searchMethod"
        | "showBlockType"
        | "avValueField"
        | "includeViewMatches"
        | "excludeAvIds"
        | "loader"
        | "filter"
    >,
    context: EntityLoaderContext,
    notebookNames?: ReadonlyMap<string, string>,
): Promise<EntityOption[]> => {
    let raw: EntityOption[];
    if (field.loader) {
        raw = await field.loader(context);
    } else if (context.entityType === "notebook") {
        raw = await fetchSiYuanNotebooks({
            includeClosed: field.includeClosed,
            notebookIds: field.notebookIds,
            excludeNotebooks: field.excludeNotebooks,
        });
    } else if (context.entityType === "tag") {
        raw = await fetchSiYuanTags({sort: field.tagSort});
    } else if (context.entityType === "template") {
        raw = await fetchSiYuanTemplates({
            query: context.query,
            extensions: field.extensions,
            pathFormat: field.templatePathFormat,
        });
    } else if (context.entityType === "workspace-file") {
        raw = await fetchSiYuanWorkspaceFiles({
            rootPath: field.rootPath,
            path: context.path,
            extensions: field.extensions,
            allowDirectory: field.allowDirectory,
            includeHidden: field.includeHidden,
        });
    } else if (context.entityType === "block") {
        raw = await searchSiYuanBlocks({
            query: context.query,
            blockTypes: field.blockTypes,
            notebookIds: field.notebookIds,
            notebookNames,
            limit: field.searchLimit,
            method: field.searchMethod,
            showBlockType: field.showBlockType,
        });
    } else if (context.entityType === "av") {
        raw = await searchSiYuanAttributeViews({
            query: context.query,
            excludes: field.excludeAvIds,
            includeViewMatches: field.includeViewMatches,
            valueField: field.avValueField,
        });
    } else if (context.query && context.query.trim()) {
        raw = await searchSiYuanDocs({
            query: context.query,
            notebookIds: field.notebookIds,
            notebookNames,
            limit: field.searchLimit,
        });
    } else if (context.notebookId) {
        raw = await fetchSiYuanDocsByPath({
            notebook: context.notebookId,
            path: context.path ?? "/",
            notebookName: notebookNames?.get(context.notebookId),
            maxListCount: field.maxListCount,
        });
    } else {
        raw = await fetchSiYuanNotebooks({
            includeClosed: field.includeClosed,
            notebookIds: field.notebookIds,
            excludeNotebooks: field.excludeNotebooks,
        });
    }
    const filtered = field.filter ? raw.filter((entry) => field.filter!(entry)) : raw;
    return filtered;
};

export type SiYuanDefaultIconRole = "notebook" | "folder" | "file" | "tag";

const DEFAULT_LOCAL_IMAGES: Readonly<Record<"note" | "folder" | "file", string>> = {
    note: "1f5c3",
    folder: "1f4d1",
    file: "1f4c4",
};

interface HostSiYuanFileTreeEnv {
    readonly config?: {
        readonly fileTree?: {
            readonly useSVGDefaultIcon?: boolean;
        };
    };
    readonly storage?: Readonly<Record<string, unknown>>;
}

const readHostSiYuanEnv = (doc?: Document | null): HostSiYuanFileTreeEnv | undefined => {
    const docWin = doc?.defaultView as (Window & {siyuan?: HostSiYuanFileTreeEnv;}) | null | undefined;
    if (docWin?.siyuan) {
        return docWin.siyuan;
    }
    if (typeof window !== "undefined") {
        return (window as unknown as {siyuan?: HostSiYuanFileTreeEnv;}).siyuan;
    }
    return undefined;
};

const hasSymbolInDoc = (doc: Document | null | undefined, symbolId: string): boolean => {
    if (doc && typeof doc.getElementById === "function" && doc.getElementById(symbolId)) {
        return true;
    }
    if (typeof document !== "undefined" && document !== doc && document.getElementById(symbolId)) {
        return true;
    }
    return false;
};

/**
 * 读取思源「设置 → 其他 → 使用 SVG 图标」（`window.siyuan.config.fileTree.useSVGDefaultIcon`）。
 * 若宿主未暴露 `config.fileTree`（如非思源单测环境），默认回退为 `true`。
 */
export const isSiYuanUseSvgDefaultIcon = (doc?: Document | null): boolean => {
    const fileTree = readHostSiYuanEnv(doc)?.config?.fileTree;
    if (!fileTree || typeof fileTree !== "object") {
        return true;
    }
    return fileTree.useSVGDefaultIcon === true;
};

/**
 * 按思源原生 `fileTreeIcon.ts` 规则解析未自定义图标的笔记本/文档默认图标：
 * - 开启 SVG 图标时：笔记本 `#iconNotebook`（缺失时回退 `#iconFilesRoot`）、父文档 `#iconFileText`（缺失时 `#iconFile`）、普通文档 `#iconFile`
 * - 关闭 SVG 图标时：读取 `window.siyuan.storage["local-images"]`（默认 `1f5c3` / `1f4d1` / `1f4c4`）并解码为 Emoji 或自定义图片
 */
export const resolveSiYuanDefaultEntityIcon = (
    role: SiYuanDefaultIconRole,
    doc?: Document | null,
): string => {
    if (role === "tag") {
        return "iconTags";
    }
    if (isSiYuanUseSvgDefaultIcon(doc)) {
        if (role === "notebook") {
            return hasSymbolInDoc(doc, "iconNotebook") ? "iconNotebook" : "iconFilesRoot";
        }
        if (role === "folder") {
            return hasSymbolInDoc(doc, "iconFileText") ? "iconFileText" : "iconFile";
        }
        return "iconFile";
    }
    const storage = readHostSiYuanEnv(doc)?.storage;
    const rawImages = storage && typeof storage["local-images"] === "object" && storage["local-images"] !== null ?
        (storage["local-images"] as Readonly<Record<string, unknown>>) :
        undefined;
    const key = role === "notebook" ? "note" : role;
    const rawCode = typeof rawImages?.[key] === "string" && rawImages[key].trim() ?
        rawImages[key].trim() :
        DEFAULT_LOCAL_IMAGES[key];
    return decodeSiYuanIcon(rawCode) || decodeSiYuanIcon(DEFAULT_LOCAL_IMAGES[key]) || defaultEntityIconName(role === "notebook" ? "notebook" : "document");
};

/** 获取实体类型的默认图标 symbol 名。 */
export const defaultEntityIconName = (entityType: SiYuanEntityType): string => {
    if (entityType === "notebook") {
        return "iconFilesRoot";
    }
    if (entityType === "document") {
        return "iconFile";
    }
    if (entityType === "template") {
        return "iconMarkdown";
    }
    if (entityType === "workspace-file") {
        return "iconFolder";
    }
    if (entityType === "block") {
        return "iconParagraph";
    }
    if (entityType === "av") {
        return "iconDatabase";
    }
    return "iconTags";
};
