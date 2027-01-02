/**
 * `textarea` 语法高亮叠层控制器与富文本只读代码块异步补绘协调器。
 *
 * 核心保障：
 * - 实例级状态，零全局单例；完整支持 Electron 独立设置窗口（`ownerDocument` 样式与 rAF 隔离）
 * - 编辑期通过 `requestAnimationFrame` 合并重绘，滚动同步零延迟；中文 IME 组合态实时同步底层内容
 * - 通过 `ResizeObserver` 锁定 `<pre>` 可视盒与 `<textarea>` `clientWidth/clientHeight` 对齐（含 RTL 滚动条偏移），
 *   配合末尾换行符零宽占位 `\u200b` 彻底规避 Windows 经典滚动条与软换行错位
 * - 超出 `maxLength`、未知语言或宿主脚本加载失败时自动切入纯文本态并释放底层 DOM
 */
import {
    DEFAULT_HIGHLIGHT_MAX_LENGTH,
    ensureHostHljs,
    ensureHostHljsStyle,
    highlightCodeHtml,
    HOST_HLJS_STYLE_ID,
} from "../core/highlight";
import type {PanelClasses} from "./classes";

export interface PanelCodeEditorHost {
    readonly classes: PanelClasses;
    readonly root: HTMLElement | undefined;
}

interface CodeEditorEntry {
    readonly container: HTMLElement;
    readonly backdrop: HTMLElement;
    readonly code: HTMLElement;
    readonly textarea: HTMLTextAreaElement;
    readonly language: string;
    readonly maxLength: number;
    rafId?: number;
    lastValue?: string;
    lastHighlighted?: boolean;
    lastWidth?: number;
    lastHeight?: number;
    lastOffsetLeft?: number;
    cleanup: () => void;
}

const TRAILING_NEWLINE_SENTINEL = "\u200b";

const parsePositiveInt = (raw: string | undefined, fallback: number): number => {
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

const isTransparentColor = (color: string): boolean => {
    const normalized = color.trim().toLowerCase();
    return !normalized || normalized === "transparent" || normalized === "rgba(0, 0, 0, 0)";
};

export class PanelCodeEditor {
    private readonly entries = new Set<CodeEditorEntry>();
    private readonly entriesByTextarea = new Map<HTMLTextAreaElement, CodeEditorEntry>();
    private resizeObserver?: ResizeObserver;
    private themeObservers: MutationObserver[] = [];
    private boundPanel?: HTMLElement;
    private bindGeneration = 0;

    constructor(private readonly host: PanelCodeEditorHost) {}

    /** 绑定面板内所有代码高亮编辑器与只读富文本围栏代码块。 */
    bind(panel: HTMLElement): void {
        this.dispose();
        this.boundPanel = panel;
        const generation = ++this.bindGeneration;
        const ownerDoc = panel.ownerDocument;
        const ownerWin = ownerDoc.defaultView;
        const c = this.host.classes;

        const editorNodes = Array.from(panel.querySelectorAll<HTMLElement>("[data-psp-code-editor]"));
        const richCodeNodes = Array.from(
            panel.querySelectorAll<HTMLElement>(`.${c.richText} pre.code-block[data-lang] > code.hljs`),
        );

        if (editorNodes.length === 0 && richCodeNodes.length === 0) {
            return;
        }

        ensureHostHljsStyle(ownerDoc);
        this.watchHostTheme(ownerDoc);

        const ResizeObserverCtor = ownerWin?.ResizeObserver ??
            (typeof ResizeObserver !== "undefined" ? ResizeObserver : undefined);
        if (ResizeObserverCtor && editorNodes.length > 0) {
            this.resizeObserver = new ResizeObserverCtor((records) => {
                for (const record of records) {
                    const entry = this.entriesByTextarea.get(record.target as HTMLTextAreaElement);
                    if (entry) {
                        this.syncMetrics(entry);
                        this.syncScroll(entry);
                    }
                }
            });
        }

        const pendingLanguages = new Set<string>();

        for (const container of editorNodes) {
            const backdrop = container.querySelector<HTMLElement>("[data-psp-code-backdrop]");
            const code = backdrop?.querySelector<HTMLElement>("code");
            const textarea = container.querySelector<HTMLTextAreaElement>("[data-psp-textarea]");
            const language = (container.dataset.pspCodeLang ?? "").trim();
            if (!backdrop || !code || !textarea || !language) {
                continue;
            }
            const maxLength = parsePositiveInt(container.dataset.pspCodeMaxLength, DEFAULT_HIGHLIGHT_MAX_LENGTH);

            const entry: CodeEditorEntry = {
                container,
                backdrop,
                code,
                textarea,
                language,
                maxLength,
                cleanup: () => undefined,
            };

            const onInput = (): void => {
                this.syncMetrics(entry);
                this.syncScroll(entry);
                this.scheduleHighlight(entry);
            };
            const onScroll = (): void => {
                this.syncMetrics(entry);
                this.syncScroll(entry);
            };
            const onComposition = (): void => {
                this.cancelFrame(entry);
                this.renderEntry(entry, true);
            };

            textarea.addEventListener("input", onInput);
            textarea.addEventListener("scroll", onScroll, {passive: true});
            textarea.addEventListener("compositionupdate", onComposition);
            textarea.addEventListener("compositionend", onComposition);
            entry.cleanup = () => {
                this.cancelFrame(entry);
                textarea.removeEventListener("input", onInput);
                textarea.removeEventListener("scroll", onScroll);
                textarea.removeEventListener("compositionupdate", onComposition);
                textarea.removeEventListener("compositionend", onComposition);
            };

            this.entries.add(entry);
            this.entriesByTextarea.set(textarea, entry);
            this.resizeObserver?.observe(textarea);

            const highlighted = this.renderEntry(entry, true);
            if (!highlighted && textarea.value.length <= maxLength) {
                pendingLanguages.add(language);
            }
        }

        for (const codeEl of richCodeNodes) {
            if (codeEl.dataset.pspHljsRendered === "1") {
                continue;
            }
            const lang = (codeEl.parentElement?.getAttribute("data-lang") ?? "").trim();
            if (!lang) {
                continue;
            }
            const highlighted = this.renderRichCodeBlock(codeEl, lang, ownerDoc);
            if (!highlighted && (codeEl.textContent ?? "").length <= DEFAULT_HIGHLIGHT_MAX_LENGTH) {
                pendingLanguages.add(lang);
            }
        }

        if (pendingLanguages.size > 0) {
            void this.loadPendingLanguages(ownerDoc, [...pendingLanguages], generation);
        }
    }

    /** 外部热更新或写盘失败回滚修改 `textarea.value` 后，立即同步其高亮叠层。 */
    syncTextarea(textarea: HTMLTextAreaElement): void {
        const entry = this.entriesByTextarea.get(textarea);
        if (!entry) {
            return;
        }
        this.cancelFrame(entry);
        this.renderEntry(entry, true);
    }

    /** 面板页签切换、布局变化或样式更新后重新对齐全部叠层盒模型与光标颜色。 */
    syncAll(): void {
        for (const entry of this.entries) {
            this.syncMetrics(entry);
            this.syncScroll(entry);
            this.syncCaretColor(entry);
        }
    }

    /** 释放全部观察器、动画帧与事件监听。 */
    dispose(): void {
        this.bindGeneration += 1;
        this.boundPanel = undefined;
        for (const entry of this.entries) {
            entry.cleanup();
        }
        this.entries.clear();
        this.entriesByTextarea.clear();
        this.resizeObserver?.disconnect();
        this.resizeObserver = undefined;
        for (const observer of this.themeObservers) {
            observer.disconnect();
        }
        this.themeObservers = [];
    }

    private cancelFrame(entry: CodeEditorEntry): void {
        if (entry.rafId === undefined) {
            return;
        }
        const ownerWin = entry.container.ownerDocument.defaultView;
        ownerWin?.cancelAnimationFrame?.(entry.rafId);
        entry.rafId = undefined;
    }

    private scheduleHighlight(entry: CodeEditorEntry): void {
        if (entry.rafId !== undefined) {
            return;
        }
        const ownerWin = entry.container.ownerDocument.defaultView;
        if (typeof ownerWin?.requestAnimationFrame !== "function") {
            this.renderEntry(entry, false);
            return;
        }
        entry.rafId = ownerWin.requestAnimationFrame(() => {
            entry.rafId = undefined;
            if (!this.entries.has(entry) || !entry.textarea.isConnected) {
                return;
            }
            this.renderEntry(entry, false);
        });
    }

    private renderEntry(entry: CodeEditorEntry, force: boolean): boolean {
        const c = this.host.classes;
        const value = entry.textarea.value;
        if (!force && value === entry.lastValue && entry.lastHighlighted !== undefined) {
            this.syncMetrics(entry);
            this.syncScroll(entry);
            return entry.lastHighlighted;
        }

        const result = highlightCodeHtml(value, entry.language, {
            ownerDocument: entry.container.ownerDocument,
            maxLength: entry.maxLength,
        });

        entry.lastValue = value;
        entry.lastHighlighted = result.highlighted;

        if (result.highlighted) {
            entry.container.classList.remove(c.codeEditorPlain);
            entry.container.classList.add("hljs");
            entry.code.innerHTML = value.endsWith("\n") ? `${result.html}${TRAILING_NEWLINE_SENTINEL}` : result.html;
            this.syncMetrics(entry);
            this.syncScroll(entry);
            this.syncCaretColor(entry);
            return true;
        }

        entry.container.classList.add(c.codeEditorPlain);
        entry.container.classList.remove("hljs");
        if (entry.code.childNodes.length > 0) {
            entry.code.textContent = "";
        }
        entry.textarea.style.removeProperty("--psp-code-caret");
        return false;
    }

    private renderRichCodeBlock(codeEl: HTMLElement, lang: string, ownerDoc: Document): boolean {
        const c = this.host.classes;
        // 避免破坏正在展示中的全局搜索 <mark> 高亮节点
        if (codeEl.querySelector(`mark.${c.hit}`)) {
            return false;
        }
        const rawCode = codeEl.textContent ?? "";
        const result = highlightCodeHtml(rawCode, lang, {ownerDocument: ownerDoc});
        if (!result.highlighted) {
            return false;
        }
        codeEl.innerHTML = result.html;
        codeEl.dataset.pspHljsRendered = "1";
        codeEl.parentElement?.classList.add("hljs");
        return true;
    }

    private syncMetrics(entry: CodeEditorEntry): void {
        const {textarea, backdrop} = entry;
        const width = textarea.clientWidth;
        const height = textarea.clientHeight;
        if (width <= 0 || height <= 0) {
            return;
        }
        const ownerWin = textarea.ownerDocument.defaultView;
        let isRtl = false;
        try {
            isRtl = ownerWin?.getComputedStyle?.(textarea)?.direction === "rtl";
        } catch {
            // fallback to LTR
        }
        const offsetLeft = isRtl ?
            Math.max(0, textarea.offsetWidth - width - textarea.clientLeft) :
            textarea.clientLeft;

        if (width !== entry.lastWidth) {
            backdrop.style.width = `${width}px`;
            entry.lastWidth = width;
        }
        if (height !== entry.lastHeight) {
            backdrop.style.height = `${height}px`;
            entry.lastHeight = height;
        }
        if (offsetLeft !== entry.lastOffsetLeft) {
            backdrop.style.left = `${offsetLeft}px`;
            backdrop.style.right = "auto";
            backdrop.style.bottom = "auto";
            entry.lastOffsetLeft = offsetLeft;
        }
    }

    private syncScroll(entry: CodeEditorEntry): void {
        if (entry.backdrop.scrollTop !== entry.textarea.scrollTop) {
            entry.backdrop.scrollTop = entry.textarea.scrollTop;
        }
        if (entry.backdrop.scrollLeft !== entry.textarea.scrollLeft) {
            entry.backdrop.scrollLeft = entry.textarea.scrollLeft;
        }
    }

    private syncCaretColor(entry: CodeEditorEntry): void {
        const c = this.host.classes;
        if (entry.container.classList.contains(c.codeEditorPlain)) {
            entry.textarea.style.removeProperty("--psp-code-caret");
            return;
        }
        const ownerWin = entry.container.ownerDocument.defaultView;
        let color = "";
        try {
            color = ownerWin?.getComputedStyle?.(entry.container)?.color ?? "";
        } catch {
            color = "";
        }
        if (!isTransparentColor(color)) {
            entry.textarea.style.setProperty("--psp-code-caret", color);
        } else {
            entry.textarea.style.removeProperty("--psp-code-caret");
        }
    }

    private async loadPendingLanguages(
        ownerDoc: Document,
        languages: readonly string[],
        generation: number,
    ): Promise<void> {
        let anyLoaded = false;
        for (const lang of languages) {
            const hljs = await ensureHostHljs(ownerDoc, lang);
            if (generation !== this.bindGeneration || !this.boundPanel?.isConnected) {
                return;
            }
            if (hljs) {
                anyLoaded = true;
            } else {
                // 主引擎不可用时无需继续尝试其余语言
                break;
            }
        }
        if (!anyLoaded || generation !== this.bindGeneration || !this.boundPanel?.isConnected) {
            return;
        }
        ensureHostHljsStyle(ownerDoc);
        for (const entry of this.entries) {
            if (!entry.lastHighlighted && entry.textarea.isConnected) {
                this.renderEntry(entry, true);
            }
        }
        const c = this.host.classes;
        this.boundPanel
            .querySelectorAll<HTMLElement>(`.${c.richText} pre.code-block[data-lang] > code.hljs`)
            .forEach((codeEl) => {
                if (codeEl.dataset.pspHljsRendered === "1") {
                    return;
                }
                const lang = (codeEl.parentElement?.getAttribute("data-lang") ?? "").trim();
                if (lang) {
                    this.renderRichCodeBlock(codeEl, lang, ownerDoc);
                }
            });
    }

    private watchHostTheme(ownerDoc: Document): void {
        const MutationObserverCtor = ownerDoc.defaultView?.MutationObserver ??
            (typeof MutationObserver !== "undefined" ? MutationObserver : undefined);
        if (!MutationObserverCtor) {
            return;
        }
        const syncTheme = (): void => {
            ensureHostHljsStyle(ownerDoc);
            for (const entry of this.entries) {
                this.syncCaretColor(entry);
            }
        };
        const isRelevantStyleMutation = (mutations: MutationRecord[]): boolean =>
            mutations.some((record) => {
                if (record.type === "attributes") {
                    const target = record.target as Element | null;
                    if (!target) {
                        return false;
                    }
                    if (record.attributeName === "data-theme-mode") {
                        return true;
                    }
                    return target.id === HOST_HLJS_STYLE_ID;
                }
                for (const node of [...record.addedNodes, ...record.removedNodes]) {
                    if ((node as Element)?.id === HOST_HLJS_STYLE_ID) {
                        return true;
                    }
                }
                return false;
            });

        const observeDoc = (doc: Document): void => {
            const headObserver = new MutationObserverCtor((mutations) => {
                if (isRelevantStyleMutation(mutations)) {
                    syncTheme();
                }
            });
            if (doc.head) {
                headObserver.observe(doc.head, {
                    childList: true,
                    subtree: true,
                    attributes: true,
                    attributeFilter: ["href"],
                });
                this.themeObservers.push(headObserver);
            }
            if (doc.documentElement) {
                const rootObserver = new MutationObserverCtor((mutations) => {
                    if (isRelevantStyleMutation(mutations)) {
                        syncTheme();
                    }
                });
                rootObserver.observe(doc.documentElement, {
                    attributes: true,
                    attributeFilter: ["data-theme-mode"],
                });
                this.themeObservers.push(rootObserver);
            }
        };

        observeDoc(ownerDoc);
        if (typeof document !== "undefined" && document !== ownerDoc) {
            observeDoc(document);
        }
    }
}
