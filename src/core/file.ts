/**
 * 纯浏览器本地文件读取 / 导入控件核心工具。
 *
 * 严格基于浏览器原生 `<input type="file">` 与 `FileReader`，不依赖任何 Node 或 Electron 文件系统 API，
 * 完整支持桌面端、移动端与 Electron 独立设置窗口。
 */
import type {
    FileFieldValue,
    FileReadMode,
    ReadFilePayload,
    SettingField,
} from "../types";

export type FileField = Extract<SettingField, {kind: "file";}>;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** 判定文件字段是否为多选模式。 */
export const isFileMultiple = (
    field: Pick<FileField, "multiple" | "default">,
): boolean => field.multiple === true || (field.multiple !== false && Array.isArray(field.default));

/** 判定文件字段是否持久化配置值（设为 `persist: false` 或无默认值且 `readAs: "none"` 时为纯动作导入模式）。 */
export const isFilePersisted = (
    field: Pick<FileField, "persist" | "readAs" | "default">,
): boolean => {
    if (field.persist === false) {
        return false;
    }
    if (field.persist === true) {
        return true;
    }
    if (field.readAs === "none" && field.default === undefined) {
        return false;
    }
    return field.default !== undefined;
};

/** 判定文件字段是否以结构化元数据对象（`FileFieldValue`）格式持久化。 */
export const isFileObjectFormat = (
    field: Pick<FileField, "valueFormat" | "default">,
): boolean => {
    if (field.valueFormat === "object") {
        return true;
    }
    if (field.valueFormat === "content") {
        return false;
    }
    if (field.default === null) {
        return true;
    }
    if (Array.isArray(field.default)) {
        const first = field.default[0];
        return isPlainObject(first) && typeof first.name === "string";
    }
    return isPlainObject(field.default) && typeof field.default.name === "string";
};

/** 判定文件字段是否处于有效读取模式。 */
export const resolveFileReadMode = (field: Pick<FileField, "readAs">): FileReadMode =>
    field.readAs ?? "text";

/** 归一化单个 `FileFieldValue` 对象；非法返回 `undefined`。 */
export const normalizeFileEntry = (raw: unknown): FileFieldValue | undefined => {
    if (!isPlainObject(raw) || typeof raw.name !== "string") {
        return undefined;
    }
    const name = raw.name.trim();
    if (!name) {
        return undefined;
    }
    const type = typeof raw.type === "string" ? raw.type : "";
    const size = typeof raw.size === "number" && Number.isFinite(raw.size) && raw.size >= 0 ? Math.floor(raw.size) : 0;
    const entry: FileFieldValue = {name, type, size};
    if (typeof raw.lastModified === "number" && Number.isFinite(raw.lastModified)) {
        entry.lastModified = raw.lastModified;
    }
    if ("content" in raw && raw.content !== undefined) {
        entry.content = raw.content;
    }
    return entry;
};

/** 归一化文件字段持久化值（支持单/多文件与 `content` / `object` 两种存储格式）。 */
export const normalizeFileValue = (
    raw: unknown,
    field: Pick<FileField, "default" | "multiple" | "valueFormat" | "readAs" | "maxFiles">,
): {value: unknown; valid: boolean;} => {
    const multiple = isFileMultiple(field);
    const objectFormat = isFileObjectFormat(field);
    const readMode = resolveFileReadMode(field);
    const maxFiles = typeof field.maxFiles === "number" && Number.isFinite(field.maxFiles) && field.maxFiles >= 0 ?
        Math.floor(field.maxFiles) :
        undefined;

    if (multiple) {
        const normalizeList = (input: readonly unknown[]): unknown[] => {
            const list: unknown[] = [];
            for (const entry of input) {
                if (maxFiles !== undefined && list.length >= maxFiles) {
                    break;
                }
                if (objectFormat) {
                    const normalized = normalizeFileEntry(entry);
                    if (normalized) {
                        list.push(normalized);
                    }
                } else if (readMode === "json") {
                    if (entry !== undefined) {
                        list.push(entry);
                    }
                } else if (typeof entry === "string") {
                    list.push(entry);
                }
            }
            return list;
        };
        const fallback = Array.isArray(field.default) ? normalizeList(field.default) : [];
        if (Array.isArray(raw)) {
            if (objectFormat) {
                const allValid = raw.every((item) => normalizeFileEntry(item) !== undefined);
                return {value: normalizeList(raw), valid: allValid};
            }
            if (readMode === "json") {
                return {value: normalizeList(raw), valid: true};
            }
            if (raw.every((item) => typeof item === "string")) {
                return {value: normalizeList(raw), valid: true};
            }
        }
        return {value: fallback, valid: false};
    }

    if (objectFormat) {
        const fallback = field.default === null || field.default === undefined ?
            null :
            (normalizeFileEntry(field.default) ?? null);
        if (raw === null || raw === "") {
            return {value: null, valid: true};
        }
        const normalized = normalizeFileEntry(raw);
        if (normalized) {
            return {value: normalized, valid: true};
        }
        return {value: fallback, valid: false};
    }

    if (readMode === "json") {
        if (raw === undefined) {
            return {value: field.default ?? null, valid: false};
        }
        return {value: raw, valid: true};
    }

    const fallback = typeof field.default === "string" ? field.default : "";
    if (typeof raw === "string") {
        return {value: raw, valid: true};
    }
    return {value: fallback, valid: false};
};

/** 归一化 `accept` 属性字符串。 */
export const normalizeAcceptAttr = (accept?: string | readonly string[]): string => {
    if (!accept) {
        return "";
    }
    if (typeof accept === "string") {
        return accept.trim();
    }
    return accept.map((item) => item.trim()).filter(Boolean).join(",");
};

/** 校验浏览器 `File` 对象是否符合 `accept` 规则（支持后缀 `.json`、通配 MIME `image/*`、精确 MIME `text/css`）。 */
export const matchesFileAccept = (
    file: Pick<File, "name" | "type">,
    accept?: string | readonly string[],
): boolean => {
    const attr = normalizeAcceptAttr(accept);
    if (!attr) {
        return true;
    }
    const tokens = attr.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
    if (tokens.length === 0) {
        return true;
    }
    const name = (file.name || "").toLowerCase();
    const mime = (file.type || "").toLowerCase();
    return tokens.some((token) => {
        if (token === "*" || token === "*/*") {
            return true;
        }
        if (token.startsWith(".")) {
            return name.endsWith(token);
        }
        if (token.endsWith("/*")) {
            const prefix = token.slice(0, -1);
            return mime.startsWith(prefix);
        }
        return mime === token;
    });
};

/** 将字节数格式化为简洁可读体积字符串（如 `512 B`、`12.4 KB`、`2.5 MB`）。 */
export const formatFileSize = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes < 0) {
        return "0 B";
    }
    if (bytes < 1024) {
        return `${Math.round(bytes)} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1).replace(/\.0$/, "")} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, "")} MB`;
};

const readAsTextOrDataUrl = (
    file: File,
    kind: "text" | "dataURL",
    encoding: string,
    win?: Window | null,
): Promise<string> =>
    new Promise<string>((resolve, reject) => {
        const ReaderCtor = (win as {FileReader?: typeof FileReader;} | null | undefined)?.FileReader ?? FileReader;
        const reader = new ReaderCtor();
        reader.onload = () => {
            resolve(typeof reader.result === "string" ? reader.result : "");
        };
        reader.onerror = () => {
            reject(reader.error ?? new Error("Failed to read file"));
        };
        if (kind === "dataURL") {
            reader.readAsDataURL(file);
        } else {
            reader.readAsText(file, encoding);
        }
    });

/** 从 Data URL 中剥离 `data:...;base64,` 前缀，提取纯 Base64 字符串。 */
export const stripDataUrlPrefix = (dataUrl: string): string => {
    const comma = dataUrl.indexOf(",");
    return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
};

/** 按指定 `readAs` 模式读取浏览器 `File` 对象为 `ReadFilePayload`。 */
export const readBrowserFile = async (
    file: File,
    options: {
        readAs?: FileReadMode;
        encoding?: string;
        window?: Window | null;
    } = {},
): Promise<ReadFilePayload> => {
    const readAs = options.readAs ?? "text";
    const encoding = options.encoding || "utf-8";
    const base: ReadFilePayload = {
        name: file.name,
        type: file.type || "",
        size: file.size,
        lastModified: typeof file.lastModified === "number" ? file.lastModified : undefined,
        file,
    };
    if (readAs === "none") {
        return base;
    }
    if (readAs === "dataURL") {
        const content = await readAsTextOrDataUrl(file, "dataURL", encoding, options.window);
        return {...base, content};
    }
    if (readAs === "base64") {
        const dataUrl = await readAsTextOrDataUrl(file, "dataURL", encoding, options.window);
        return {...base, content: stripDataUrlPrefix(dataUrl)};
    }
    const text = await readAsTextOrDataUrl(file, "text", encoding, options.window);
    if (readAs === "json") {
        const parsed: unknown = JSON.parse(text);
        return {...base, content: parsed};
    }
    return {...base, content: text};
};

/** 将 `ReadFilePayload` 转为可持久化的纯 JSON 值。 */
export const toStoredFileValue = (
    payload: ReadFilePayload,
    objectFormat: boolean,
): unknown => {
    if (!objectFormat) {
        return payload.content ?? "";
    }
    const stored: FileFieldValue = {
        name: payload.name,
        type: payload.type,
        size: payload.size,
    };
    if (payload.lastModified !== undefined) {
        stored.lastModified = payload.lastModified;
    }
    if (payload.content !== undefined) {
        stored.content = payload.content;
    }
    return stored;
};

/** 判断字符串是否为可安全内联预览的图片 Data URL（排除 SVG 脚本注入风险，仅允许光栅图）。 */
export const isPreviewableImageDataUrl = (value: unknown): value is string =>
    typeof value === "string" && /^data:image\/(png|jpeg|jpg|gif|webp|avif|bmp|x-icon);base64,/i.test(value.trim());

/** 将已存储的文件内容导出下载到本地（纯浏览器 Blob URL，支持 `ownerDocument`）。 */
export const downloadStoredFile = (
    doc: Document,
    stored: unknown,
    fallbackFilename = "download.txt",
): boolean => {
    const win = doc.defaultView;
    const UrlApi = (win as {URL?: typeof URL;} | null | undefined)?.URL ?? URL;
    const BlobCtor = (win as {Blob?: typeof Blob;} | null | undefined)?.Blob ?? Blob;
    if (typeof UrlApi?.createObjectURL !== "function" || typeof BlobCtor !== "function") {
        return false;
    }
    let filename = fallbackFilename;
    let mime = "text/plain;charset=utf-8";
    let content: unknown = stored;

    const entry = normalizeFileEntry(stored);
    if (entry) {
        filename = entry.name || fallbackFilename;
        if (entry.type) {
            mime = entry.type;
        }
        content = entry.content ?? "";
    }

    let href = "";
    let shouldRevoke = false;
    if (typeof content === "string" && /^data:[^;]+;base64,/i.test(content.trim())) {
        href = content.trim();
    } else {
        const text = typeof content === "string" ? content : JSON.stringify(content, null, 2);
        const blob = new BlobCtor([text], {type: mime});
        href = UrlApi.createObjectURL(blob);
        shouldRevoke = true;
    }
    const anchor = doc.createElement("a");
    anchor.href = href;
    anchor.download = filename;
    anchor.style.display = "none";
    doc.body.append(anchor);
    try {
        anchor.click();
    } finally {
        anchor.remove();
        if (shouldRevoke && typeof UrlApi.revokeObjectURL === "function") {
            UrlApi.revokeObjectURL(href);
        }
    }
    return true;
};
