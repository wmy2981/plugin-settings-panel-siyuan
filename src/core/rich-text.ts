/**
 * 思源原生风格的展示型富文本安全渲染引擎（零外部依赖、浏览器纯文本实现）。
 *
 * 支持：
 * - 行内格式：粗体、斜体、删除线、高亮、下划线、行内代码、快捷键 `<kbd>`、上下标、安全链接、自动链接、安全图片、换行与 `{key}` 占位符
 * - 块级结构（用于 `note` 与卡片正文）：标题、引用、思源/GitHub 风格 Callout 提示块（NOTE/TIP/IMPORTANT/WARNING/CAUTION）、
 *   无序/有序/任务列表、围栏代码块、GFM 表格与分隔线
 * - 安全约束：默认先转义全部原始 HTML，严格校验链接与图片协议白名单，杜绝 XSS
 * - 搜索配合：提供 `stripRichText()` 提取纯文本用于全局搜索索引
 */

import {highlightCodeHtml} from "./highlight";

const HTML_ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

const HTML_ESCAPE_PATTERN = /[&"'<>]/g;

/** 转义 HTML 特殊字符。 */
export const escapeHtml = (value: string): string =>
    value.replace(HTML_ESCAPE_PATTERN, (char) => HTML_ESCAPES[char]);

/** 展示型富文本渲染选项。 */
export interface RichTextOptions {
    /** 占位符替换值（`{key}`；若值为 `http(s)://` 链接则自动渲染为安全外链）。 */
    values?: Record<string, string>;
    /** 链接型占位符的显示文案映射。 */
    labels?: Record<string, string>;
    /** 解析模式：`"rich"`（默认，启用安全富文本排版）或 `"plain"`（仅纯文本转义与占位符外链）。 */
    format?: "rich" | "plain";
    /** 表格外层容器类名（用于面板内横向滚动与样式隔离）。 */
    tableWrapperClass?: string;
    /** 是否尝试复用宿主 `window.hljs` 对围栏代码块进行语法高亮（默认 `true`；宿主未就绪时自动降级纯文本）。 */
    highlight?: boolean;
    /** 目标文档（用于独立设置窗口优先查找当前窗口或主窗口的 `hljs`）。 */
    ownerDocument?: Document;
}

const SAFE_LINK_SCHEME = /^(?:https?:|mailto:|siyuan:)/i;
const SAFE_IMAGE_HTTP = /^https?:\/\//i;
const SAFE_IMAGE_ASSET = /^(?:\.?\/)?assets\/[^\s"'<>]+$/i;
const SAFE_IMAGE_DATA = /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i;

/** 校验链接地址是否属于安全协议白名单（仅允许 `http:` / `https:` / `mailto:` / `siyuan:`）。 */
export const isSafeLinkHref = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) {
        return false;
    }
    return SAFE_LINK_SCHEME.test(trimmed);
};

/** 校验图片地址是否安全（仅允许 `http(s)://`、思源 `assets/` 路径与非 SVG 的 base64 图片）。 */
export const isSafeImageSrc = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) {
        return false;
    }
    return SAFE_IMAGE_HTTP.test(trimmed) || SAFE_IMAGE_ASSET.test(trimmed) || SAFE_IMAGE_DATA.test(trimmed);
};

const TOKEN_START = "\uE000";
const TOKEN_END = "\uE001";
const TOKEN_PATTERN = /\uE000(\d+)\uE001/g;

const applyPlainPlaceholders = (
    text: string,
    values: Record<string, string> = {},
    labels: Record<string, string> = {},
): string =>
    escapeHtml(text).replace(/\{(\w+)\}/g, (placeholder: string, name: string) => {
        if (!Object.prototype.hasOwnProperty.call(values, name)) {
            return placeholder;
        }
        const value = values[name];
        if (typeof value !== "string") {
            return placeholder;
        }
        const safe = escapeHtml(value);
        return /^https?:\/\//i.test(value) ?
            `<a href="${safe}" target="_blank" rel="noopener noreferrer">${escapeHtml(labels[name] ?? value)}</a>` :
            safe;
    });

const renderInlineCore = (
    input: string,
    options: RichTextOptions = {},
    allowLinks = true,
): string => {
    if (!input) {
        return "";
    }
    const values = options.values ?? {};
    const labels = options.labels ?? {};
    const tokens: string[] = [];
    const stash = (html: string): string => {
        const index = tokens.length;
        tokens.push(html);
        return `${TOKEN_START}${index}${TOKEN_END}`;
    };

    // 避免原始文本中的私用区字符与内部占位令牌冲突
    let work = input.replace(/[\uE000\uE001]/g, (ch) => stash(ch));

    // 1. 行内代码（先保护内部文本与字面反斜杠，避免触发反斜杠转义、Markdown 或占位符解析）
    work = work.replace(/(`+)([^\n`]+?)\1/g, (_m, _ticks: string, code: string) => {
        const trimmed = code.length >= 2 && code.startsWith(" ") && code.endsWith(" ") && code.trim() !== "" ?
            code.slice(1, -1) :
            code;
        return stash(`<code>${escapeHtml(trimmed)}</code>`);
    });

    // 2. 反斜杠转义（允许输出字面量标记字符）
    work = work.replace(/\\([\\`*_{}[\]()#+\-.!~=<>&|])/g, (_m, ch: string) => stash(escapeHtml(ch)));

    // 3. 占位符替换 `{key}`（保留对已有 note 占位符外链的完全兼容）
    if (Object.keys(values).length > 0) {
        work = work.replace(/\{(\w+)\}/g, (placeholder: string, name: string) => {
            if (!Object.prototype.hasOwnProperty.call(values, name)) {
                return placeholder;
            }
            const value = values[name];
            if (typeof value !== "string") {
                return placeholder;
            }
            const safe = escapeHtml(value);
            if (allowLinks && /^https?:\/\//i.test(value)) {
                return stash(
                    `<a href="${safe}" target="_blank" rel="noopener noreferrer">${
                        escapeHtml(labels[name] ?? value)
                    }</a>`,
                );
            }
            return stash(safe);
        });
    }

    // 4. 安全图片 `![alt](src)`
    work = work.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (full, alt: string, src: string, title?: string) => {
        if (!isSafeImageSrc(src)) {
            return full;
        }
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        return stash(
            `<img src="${escapeHtml(src.trim())}" alt="${escapeHtml(alt)}"${titleAttr} loading="lazy"/>`,
        );
    });

    // 5. Markdown 链接 `[label](href)`（仅允许安全协议，label 支持嵌套行内格式）
    if (allowLinks) {
        work = work.replace(
            /\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
            (full, label: string, href: string, title?: string) => {
                if (!isSafeLinkHref(href)) {
                    return full;
                }
                const inner = renderInlineCore(label, options, false);
                const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
                return stash(
                    `<a href="${escapeHtml(href.trim())}"${titleAttr} target="_blank" rel="noopener noreferrer">${inner}</a>`,
                );
            },
        );

        // 6. 裸露外链自动识别（`https://...` / `http://...`）
        work = work.replace(/(^|[\s(（[【:;，。、])(https?:\/\/[^\s<>"'\uE000\uE001]+)/gi, (full, prefix: string, rawUrl: string) => {
            let url = rawUrl;
            let suffix = "";
            while (url.length > 0 && /[.,;:!?，。；：！？)）\]】]$/.test(url)) {
                const tail = url[url.length - 1];
                if (tail === ")" && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) {
                    break;
                }
                suffix = tail + suffix;
                url = url.slice(0, -1);
            }
            if (!isSafeLinkHref(url)) {
                return full;
            }
            const safe = escapeHtml(url);
            return `${prefix}${stash(`<a href="${safe}" target="_blank" rel="noopener noreferrer">${safe}</a>`)}${suffix}`;
        });
    }

    // 7. 转义全部剩余原始 HTML（彻底杜绝 XSS）
    work = escapeHtml(work);

    // 8. 恢复受控白名单安全行内标签（内部内容已完成 HTML 转义）
    work = work.replace(/&lt;br\s*\/?&gt;/gi, "<br/>");
    work = work.replace(/&lt;kbd&gt;([\s\S]+?)&lt;\/kbd&gt;/gi, "<kbd>$1</kbd>");
    work = work.replace(/&lt;u&gt;([\s\S]+?)&lt;\/u&gt;/gi, "<u>$1</u>");
    work = work.replace(/&lt;sup&gt;([\s\S]+?)&lt;\/sup&gt;/gi, "<sup>$1</sup>");
    work = work.replace(/&lt;sub&gt;([\s\S]+?)&lt;\/sub&gt;/gi, "<sub>$1</sub>");

    // 9. 行内 Markdown 强调语法（不解析单下划线，避免误伤 `snake_case` 键名）
    work = work.replace(/\*\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*\*/g, "<strong><em>$1</em></strong>");
    work = work.replace(/\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*/g, "<strong>$1</strong>");
    work = work.replace(/~~([^\s~](?:[\s\S]*?[^\s~])?)~~/g, "<s>$1</s>");
    work = work.replace(/==([^\s=](?:[\s\S]*?[^\s=])?)==/g, "<mark>$1</mark>");
    work = work.replace(/(^|[^*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g, "$1<em>$2</em>");

    // 10. 还原被保护的令牌
    work = work.replace(TOKEN_PATTERN, (_m, idx: string) => tokens[Number(idx)] ?? "");

    return work;
};

/** 渲染行内富文本（适用于条目与字段的 `description`、卡片副标题等）。 */
export const renderRichInline = (text: string, options: RichTextOptions = {}): string => {
    if (!text) {
        return "";
    }
    const normalized = text.replace(/\r\n?/g, "\n");
    if (options.format === "plain") {
        return applyPlainPlaceholders(normalized, options.values, options.labels).replace(/\n/g, "<br/>");
    }
    return normalized
        .split("\n")
        .map((line) => renderInlineCore(line, options, true))
        .join("<br/>");
};

const CALLOUT_LABELS: Record<string, string> = {
    NOTE: "NOTE",
    TIP: "TIP",
    IMPORTANT: "IMPORTANT",
    WARNING: "WARNING",
    CAUTION: "CAUTION",
};

const CALLOUT_HEADER_PATTERN = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s+(.*))?$/i;
const FENCE_START_PATTERN = /^(`{3,}|~{3,})\s*([^\s`~]*)\s*$/;
const HEADING_PATTERN = /^(#{1,6})\s+(.+?)\s*#*$/;
const HR_PATTERN = /^\s*(?:---+|\*\*\*+|___+)\s*$/;
const UL_ITEM_PATTERN = /^[-*+]\s+(.*)$/;
const OL_ITEM_PATTERN = /^(\d+)\.\s+(.*)$/;
const TASK_PREFIX_PATTERN = /^\[([ xX])\]\s+(.*)$/;
const TABLE_SEP_CELL_PATTERN = /^:?-{3,}:?$/;

const splitTableCells = (line: string): string[] => {
    let trimmed = line.trim();
    if (trimmed.startsWith("|")) {
        trimmed = trimmed.slice(1);
    }
    if (trimmed.endsWith("|")) {
        trimmed = trimmed.slice(0, -1);
    }
    const cells: string[] = [];
    let current = "";
    let escaped = false;
    for (let i = 0; i < trimmed.length; i++) {
        const ch = trimmed[i];
        if (escaped) {
            current += ch;
            escaped = false;
            continue;
        }
        if (ch === "\\") {
            escaped = true;
            current += ch;
            continue;
        }
        if (ch === "|") {
            cells.push(current.trim());
            current = "";
            continue;
        }
        current += ch;
    }
    cells.push(current.trim());
    return cells;
};

const parseTableAlignments = (separatorLine: string): ("" | "left" | "center" | "right")[] | null => {
    if (!separatorLine.includes("|")) {
        return null;
    }
    const cells = splitTableCells(separatorLine);
    if (cells.length === 0 || !cells.every((cell) => TABLE_SEP_CELL_PATTERN.test(cell))) {
        return null;
    }
    return cells.map((cell) => {
        const left = cell.startsWith(":");
        const right = cell.endsWith(":");
        if (left && right) {
            return "center";
        }
        if (right) {
            return "right";
        }
        if (left) {
            return "left";
        }
        return "";
    });
};

const isBlockBoundary = (lines: readonly string[], index: number): boolean => {
    const line = lines[index];
    if (line === undefined || line.trim() === "") {
        return true;
    }
    const trimmed = line.trim();
    if (
        FENCE_START_PATTERN.test(trimmed) ||
        HEADING_PATTERN.test(trimmed) ||
        HR_PATTERN.test(trimmed) ||
        trimmed.startsWith(">") ||
        UL_ITEM_PATTERN.test(trimmed) ||
        OL_ITEM_PATTERN.test(trimmed)
    ) {
        return true;
    }
    if (trimmed.includes("|") && index + 1 < lines.length && parseTableAlignments(lines[index + 1]) !== null) {
        return true;
    }
    return false;
};

const renderBlocks = (lines: readonly string[], options: RichTextOptions): string => {
    const blocks: string[] = [];
    let i = 0;

    while (i < lines.length) {
        const rawLine = lines[i];
        const trimmed = rawLine.trim();
        if (trimmed === "") {
            i++;
            continue;
        }

        // 1. 围栏代码块
        const fenceMatch = FENCE_START_PATTERN.exec(trimmed);
        if (fenceMatch) {
            const fenceChar = fenceMatch[1][0];
            const fenceLen = fenceMatch[1].length;
            const lang = fenceMatch[2] ?? "";
            const codeLines: string[] = [];
            i++;
            while (i < lines.length) {
                const closeTrimmed = lines[i].trim();
                if (
                    closeTrimmed.startsWith(fenceChar.repeat(fenceLen)) &&
                    closeTrimmed.slice(fenceLen).replace(new RegExp(`^${fenceChar}+`), "").trim() === ""
                ) {
                    i++;
                    break;
                }
                codeLines.push(lines[i]);
                i++;
            }
            const rawCode = codeLines.join("\n");
            const langAttr = lang ? ` data-lang="${escapeHtml(lang)}"` : "";
            const langBadge = lang ? `<span class="psp-rich-code-lang">${escapeHtml(lang)}</span>` : "";
            const highlighted = lang && options.highlight !== false ?
                highlightCodeHtml(rawCode, lang, {ownerDocument: options.ownerDocument}) :
                undefined;
            const codeHtml = highlighted?.highlighted ? highlighted.html : escapeHtml(rawCode);
            const preClass = highlighted?.highlighted ? "code-block hljs" : "code-block";
            const renderedAttr = highlighted?.highlighted ? ' data-psp-hljs-rendered="1"' : "";
            blocks.push(
                `<pre class="${preClass}"${langAttr}>${langBadge}<code class="hljs"${renderedAttr}>${codeHtml}</code></pre>`,
            );
            continue;
        }

        // 2. 分隔线
        if (HR_PATTERN.test(trimmed)) {
            blocks.push("<hr/>");
            i++;
            continue;
        }

        // 3. 标题 `#` ~ `######`
        const headingMatch = HEADING_PATTERN.exec(trimmed);
        if (headingMatch) {
            const level = headingMatch[1].length;
            blocks.push(`<h${level}>${renderInlineCore(headingMatch[2], options, true)}</h${level}>`);
            i++;
            continue;
        }

        // 4. 引用块 / 思源 Callout 提示块
        if (trimmed.startsWith(">")) {
            const quoteLines: string[] = [];
            while (i < lines.length && lines[i].trim().startsWith(">")) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
                i++;
            }
            const calloutMatch = quoteLines.length > 0 ? CALLOUT_HEADER_PATTERN.exec(quoteLines[0].trim()) : null;
            if (calloutMatch) {
                const subtype = calloutMatch[1].toUpperCase();
                const customTitle = calloutMatch[2]?.trim();
                const titleHtml = customTitle ?
                    renderInlineCore(customTitle, options, true) :
                    escapeHtml(CALLOUT_LABELS[subtype] ?? subtype);
                const bodyHtml = renderBlocks(quoteLines.slice(1), options);
                blocks.push(
                    `<div class="callout" data-subtype="${subtype}"><div class="callout-info"><span class="callout-title">${titleHtml}</span></div>${
                        bodyHtml ? `<div class="callout-body">${bodyHtml}</div>` : ""
                    }</div>`,
                );
            } else {
                blocks.push(`<blockquote>${renderBlocks(quoteLines, options)}</blockquote>`);
            }
            continue;
        }

        // 5. GFM 表格
        if (trimmed.includes("|") && i + 1 < lines.length) {
            const alignments = parseTableAlignments(lines[i + 1]);
            if (alignments) {
                const headerCells = splitTableCells(rawLine);
                i += 2;
                const bodyRows: string[][] = [];
                while (i < lines.length) {
                    const rowTrimmed = lines[i].trim();
                    if (!rowTrimmed || !rowTrimmed.includes("|")) {
                        break;
                    }
                    bodyRows.push(splitTableCells(lines[i]));
                    i++;
                }
                const colCount = Math.max(headerCells.length, alignments.length);
                const alignAttr = (col: number): string => {
                    const align = alignments[col];
                    return align ? ` align="${align}"` : "";
                };
                const thead = `<thead><tr>${
                    Array.from({length: colCount}, (_v, col) =>
                        `<th${alignAttr(col)}>${renderInlineCore(headerCells[col] ?? "", options, true)}</th>`
                    ).join("")
                }</tr></thead>`;
                const tbody = bodyRows.length > 0 ?
                    `<tbody>${
                        bodyRows.map((row) =>
                            `<tr>${
                                Array.from({length: colCount}, (_v, col) =>
                                    `<td${alignAttr(col)}>${renderInlineCore(row[col] ?? "", options, true)}</td>`
                                ).join("")
                            }</tr>`
                        ).join("")
                    }</tbody>` :
                    "";
                const wrapClass = options.tableWrapperClass ? ` class="${escapeHtml(options.tableWrapperClass)}"` : "";
                blocks.push(`<div${wrapClass}><table>${thead}${tbody}</table></div>`);
                continue;
            }
        }

        // 6. 无序 / 任务列表
        if (UL_ITEM_PATTERN.test(trimmed)) {
            const listItems: string[] = [];
            let hasTask = false;
            while (i < lines.length) {
                const match = UL_ITEM_PATTERN.exec(lines[i].trim());
                if (!match) {
                    break;
                }
                const taskMatch = TASK_PREFIX_PATTERN.exec(match[1]);
                if (taskMatch) {
                    hasTask = true;
                    const checked = taskMatch[1].toLowerCase() === "x";
                    listItems.push(
                        `<li data-task="1"><input type="checkbox" disabled${checked ? " checked" : ""}/><span>${
                            renderInlineCore(taskMatch[2], options, true)
                        }</span></li>`,
                    );
                } else {
                    listItems.push(`<li>${renderInlineCore(match[1], options, true)}</li>`);
                }
                i++;
            }
            blocks.push(`<ul${hasTask ? ' data-task-list="1"' : ""}>${listItems.join("")}</ul>`);
            continue;
        }

        // 7. 有序列表
        const olFirst = OL_ITEM_PATTERN.exec(trimmed);
        if (olFirst) {
            const start = Number(olFirst[1]);
            const listItems: string[] = [];
            while (i < lines.length) {
                const match = OL_ITEM_PATTERN.exec(lines[i].trim());
                if (!match) {
                    break;
                }
                listItems.push(`<li>${renderInlineCore(match[2], options, true)}</li>`);
                i++;
            }
            const startAttr = Number.isFinite(start) && start !== 1 ? ` start="${start}"` : "";
            blocks.push(`<ol${startAttr}>${listItems.join("")}</ol>`);
            continue;
        }

        // 8. 普通段落行（保持与历史 noteBodyHtml 逐行 `<div class="b3-label__text">` 的结构兼容）
        while (i < lines.length && !isBlockBoundary(lines, i)) {
            blocks.push(`<div class="b3-label__text">${renderInlineCore(lines[i], options, true)}</div>`);
            i++;
        }
    }

    return blocks.join("");
};

/** 渲染块级富文本（适用于 `kind: "note"` 说明块、轮播卡片正文等）。 */
export const renderRichBlock = (text: string, options: RichTextOptions = {}): string => {
    if (!text) {
        return "";
    }
    const normalized = text.replace(/\r\n?/g, "\n");
    if (options.format === "plain") {
        return applyPlainPlaceholders(normalized, options.values, options.labels)
            .split("\n")
            .filter((line) => line.trim() !== "")
            .map((line) => `<div class="b3-label__text">${line}</div>`)
            .join("");
    }
    return renderBlocks(normalized.split("\n"), options);
};

/** 提取富文本渲染后的纯文本（供全局搜索索引使用，剥离 Markdown 标记与安全标签）。 */
export const stripRichText = (text: string, options: RichTextOptions = {}): string => {
    if (!text) {
        return "";
    }
    const values = options.values ?? {};
    const labels = options.labels ?? {};
    let work = text.replace(/\r\n?/g, "\n");

    // 解析占位符
    if (Object.keys(values).length > 0) {
        work = work.replace(/\{(\w+)\}/g, (placeholder: string, name: string) => {
            if (!Object.prototype.hasOwnProperty.call(values, name)) {
                return placeholder;
            }
            const value = values[name];
            if (typeof value !== "string") {
                return placeholder;
            }
            if (/^https?:\/\//i.test(value)) {
                const label = labels[name];
                return label && label !== value ? `${label} ${value}` : value;
            }
            return value;
        });
    }

    if (options.format === "plain") {
        return work.replace(/\s+/g, " ").trim();
    }

    // 剥离块级语法前缀（保留正文与代码内容）
    work = work
        .replace(/^[ \t]*(?:`{3,}|~{3,})[^\n]*$/gm, "")
        .replace(/^[ \t]*>[ \t]*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*/gim, "")
        .replace(/^[ \t]*>[ \t]?/gm, "")
        .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
        .replace(/^[ \t]*(?:[-*+][ \t]+(?:\[[ xX]\][ \t]+)?|\d+\.[ \t]+)/gm, "")
        .replace(/^[ \t]*(?:---+|\*\*\*+|___+)[ \t]*$/gm, "")
        .replace(/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)+\|?[ \t]*$/gm, "")
        .replace(/\|/g, " ");

    // 剥离行内语法标记
    work = work
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
        .replace(/`+([^`\n]+?)`+/g, "$1")
        .replace(/<\/?(?:kbd|u|sup|sub|br\s*\/?)>/gi, " ")
        .replace(/\*\*\*([\s\S]+?)\*\*\*/g, "$1")
        .replace(/\*\*([\s\S]+?)\*\*/g, "$1")
        .replace(/~~([\s\S]+?)~~/g, "$1")
        .replace(/==([\s\S]+?)==/g, "$1")
        .replace(/(^|[^*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g, "$1$2")
        .replace(/\\([\\`*_{}[\]()#+\-.!~=<>&|])/g, "$1");

    return work.replace(/\s+/g, " ").trim();
};
