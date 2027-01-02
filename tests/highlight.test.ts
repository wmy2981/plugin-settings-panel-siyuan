import type {Plugin as SiyuanPlugin} from "siyuan";
import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {
    DEFAULT_HIGHLIGHT_MAX_LENGTH,
    DEFAULT_HIGHLIGHT_TAB_SIZE,
    ensureHostHljs,
    ensureHostHljsStyle,
    FALLBACK_HLJS_STYLE_ID,
    getHostHljs,
    highlightCodeHtml,
    HOST_HLJS_BASE_PATH,
    HOST_HLJS_SCRIPT_ID,
    HOST_HLJS_STYLE_ID,
    HOST_HLJS_THIRD_SCRIPT_ID,
    normalizeTextareaHighlight,
    resolveCodeBlockThemeHref,
    SettingsPanel,
    SingleFileConfigStore,
    type HostHljs,
    type SettingsItemInput,
} from "../src/index";
import {
    createMemoryPlugin,
    mobileAppUserAgent,
    mockState,
} from "./mocks/siyuan";

const flushMicrotasks = async (rounds = 6): Promise<void> => {
    for (let i = 0; i < rounds; i += 1) {
        await Promise.resolve();
    }
};

const createMockHljs = (languages: string[] = ["css", "json", "ts", "javascript"]): HostHljs => {
    const langSet = new Set(languages);
    return {
        getLanguage: (name: string) => (langSet.has(name) ? {name} : undefined),
        highlight: (code: string, options: {language: string; ignoreIllegals?: boolean;}) => {
            if (!langSet.has(options.language)) {
                throw new Error(`unknown language: ${options.language}`);
            }
            const escaped = code
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;");
            return {
                language: options.language,
                value: `<span class="hljs-keyword" data-lang="${options.language}">${escaped}</span>`,
            };
        },
    };
};

const setWindowHljs = (hljs: HostHljs | undefined): void => {
    const win = window as unknown as {hljs?: HostHljs;};
    if (hljs === undefined) {
        delete win.hljs;
    } else {
        win.hljs = hljs;
    }
};

const setAppearance = (appearance: {
    mode?: number;
    codeBlockThemeLight?: string;
    codeBlockThemeDark?: string;
}): void => {
    const config = window.siyuan.config as unknown as Record<string, unknown>;
    config.appearance = appearance;
};

describe("core highlight utilities", () => {
    it("normalizes string and object highlight configs with safe defaults", () => {
        expect(normalizeTextareaHighlight(undefined)).toBeUndefined();
        expect(normalizeTextareaHighlight("   ")).toBeUndefined();
        expect(normalizeTextareaHighlight({language: ""})).toBeUndefined();

        expect(normalizeTextareaHighlight(" css ")).toEqual({
            language: "css",
            wrap: false,
            maxLength: DEFAULT_HIGHLIGHT_MAX_LENGTH,
            tabSize: DEFAULT_HIGHLIGHT_TAB_SIZE,
        });

        expect(normalizeTextareaHighlight({
            language: "json",
            wrap: true,
            maxLength: 2048.9,
            tabSize: 2,
        })).toEqual({
            language: "json",
            wrap: true,
            maxLength: 2048,
            tabSize: 2,
        });

        expect(normalizeTextareaHighlight({
            language: "sql",
            maxLength: -10,
            tabSize: 99,
        })).toEqual({
            language: "sql",
            wrap: false,
            maxLength: DEFAULT_HIGHLIGHT_MAX_LENGTH,
            tabSize: 16,
        });
    });

    it("highlights safely, degrades on unknown language / maxLength / throw, and escapes XSS", () => {
        const hljs = createMockHljs(["css"]);
        setWindowHljs(hljs);

        const ok = highlightCodeHtml("body { color: red; }", "css");
        expect(ok.highlighted).toBe(true);
        expect(ok.exceededMaxLength).toBe(false);
        expect(ok.html).toContain('class="hljs-keyword"');

        const tooLong = highlightCodeHtml("body { color: red; }", "css", {maxLength: 5});
        expect(tooLong.highlighted).toBe(false);
        expect(tooLong.exceededMaxLength).toBe(true);
        expect(tooLong.html).toBe("body { color: red; }");

        const unknown = highlightCodeHtml("<script>alert(1)</script>", "unknown-lang");
        expect(unknown.highlighted).toBe(false);
        expect(unknown.html).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");

        const throwing: HostHljs = {
            getLanguage: () => ({name: "css"}),
            highlight: () => {
                throw new Error("boom");
            },
        };
        const failed = highlightCodeHtml("<b>x</b>", "css", {hljs: throwing});
        expect(failed.highlighted).toBe(false);
        expect(failed.html).toBe("&lt;b&gt;x&lt;/b&gt;");
    });

    it("lazy-loads highlight.min.js once with dedupe, loads third-languages.js only when missing, and handles errors", async () => {
        // Concurrent calls should inject only one <script> without prematurely claiming #protyleHljsScript
        const p1 = ensureHostHljs(document, "custom-third");
        const p2 = ensureHostHljs(document, "custom-third");

        const coreScripts = document.head.querySelectorAll('script[data-psp-hljs="core"]');
        expect(coreScripts.length).toBe(1);
        const coreScript = coreScripts[0] as HTMLScriptElement;
        expect(coreScript.getAttribute("src")).toBe(`${HOST_HLJS_BASE_PATH}/highlight.min.js`);
        expect(document.getElementById(HOST_HLJS_SCRIPT_ID)).toBeNull();

        const loadedLangs = new Set(["css"]);
        setWindowHljs({
            getLanguage: (name: string) => (loadedLangs.has(name) ? {name} : undefined),
            highlight: (code: string, options: {language: string;}) => ({
                value: `<span class="hljs-built_in">${options.language}:${code}</span>`,
            }),
        });
        coreScript.dispatchEvent(new Event("load"));
        await flushMicrotasks();

        // Core script now claims #protyleHljsScript and triggers third-languages.js for missing language
        expect(document.getElementById(HOST_HLJS_SCRIPT_ID)).toBe(coreScript);
        const thirdScripts = document.head.querySelectorAll('script[data-psp-hljs="third"]');
        expect(thirdScripts.length).toBe(1);
        const thirdScript = thirdScripts[0] as HTMLScriptElement;
        expect(thirdScript.getAttribute("src")).toBe(`${HOST_HLJS_BASE_PATH}/third-languages.js`);

        loadedLangs.add("custom-third");
        thirdScript.dispatchEvent(new Event("load"));
        const [res1, res2] = await Promise.all([p1, p2]);
        expect(res1).toBeDefined();
        expect(res2).toBe(res1);
        expect(document.getElementById(HOST_HLJS_THIRD_SCRIPT_ID)).toBe(thirdScript);

        // Error path removes failed script and resolves to undefined
        setWindowHljs(undefined);
        document.head.innerHTML = "";
        const errPromise = ensureHostHljs(document, "css");
        const retryScript = document.head.querySelector('script[data-psp-hljs="core"]') as HTMLScriptElement;
        expect(retryScript).toBeTruthy();
        retryScript.dispatchEvent(new Event("error"));
        expect(await errPromise).toBeUndefined();
        expect(document.head.querySelector('script[data-psp-hljs="core"]')).toBeNull();
    });

    it("resolves theme stylesheet without touching host #protyleHljsStyle and supports detached ownerDocument", () => {
        setAppearance({mode: 1, codeBlockThemeLight: "github", codeBlockThemeDark: "atom-one-dark"});
        expect(resolveCodeBlockThemeHref(document)).toBe(`${HOST_HLJS_BASE_PATH}/styles/atom-one-dark.min.css`);

        // Path traversal guard falls back to safe default
        setAppearance({mode: 0, codeBlockThemeLight: "../../etc/passwd"});
        expect(resolveCodeBlockThemeHref(document)).toBe(`${HOST_HLJS_BASE_PATH}/styles/default.min.css`);

        // Injects fallback #pspHljsStyle when host #protyleHljsStyle is absent
        setAppearance({mode: 0, codeBlockThemeLight: "github"});
        const fallback = ensureHostHljsStyle(document);
        expect(fallback?.id).toBe(FALLBACK_HLJS_STYLE_ID);
        expect(fallback?.getAttribute("href")).toBe(`${HOST_HLJS_BASE_PATH}/styles/github.min.css`);

        // Detached document copies main document #protyleHljsStyle.href without mutating main
        const hostLink = document.createElement("link");
        hostLink.id = HOST_HLJS_STYLE_ID;
        hostLink.rel = "stylesheet";
        hostLink.setAttribute("href", "/stage/protyle/js/highlight.js/styles/base16/dracula.min.css?v=11");
        document.head.append(hostLink);

        // Main document now reuses host link and removes stale fallback link
        const reused = ensureHostHljsStyle(document);
        expect(reused).toBe(hostLink);
        expect(document.getElementById(FALLBACK_HLJS_STYLE_ID)).toBeNull();

        const detachedDoc = document.implementation.createHTMLDocument("detached");
        const detachedLink = ensureHostHljsStyle(detachedDoc);
        expect(detachedLink?.id).toBe(FALLBACK_HLJS_STYLE_ID);
        expect(detachedLink?.getAttribute("href")).toBe(
            "/stage/protyle/js/highlight.js/styles/base16/dracula.min.css?v=11",
        );
        expect(detachedDoc.getElementById(HOST_HLJS_STYLE_ID)).toBeNull();

        // getHostHljs reuses main window.hljs from detached document
        const mainHljs = createMockHljs(["css"]);
        setWindowHljs(mainHljs);
        expect(getHostHljs(detachedDoc)).toBe(mainHljs);
    });
});

const asPlugin = (plugin: unknown): SiyuanPlugin => plugin as SiyuanPlugin;

const createPanelWithItems = async (
    items: SettingsItemInput[],
    options: Omit<ConstructorParameters<typeof SettingsPanel>[0], "plugin" | "store" | "items"> = {},
) => {
    const {plugin, files} = createMemoryPlugin();
    const typedPlugin = asPlugin(plugin);
    const store = new SingleFileConfigStore(typedPlugin);
    await store.load(items);
    const panel = new SettingsPanel({plugin: typedPlugin, store, items, ...options});
    return {plugin, files, store, panel};
};

describe("SettingsPanel textarea code highlight & rich-text code block integration", () => {
    it("keeps plain textarea untouched with zero hljs overhead when highlight is omitted", async () => {
        const items: SettingsItemInput[] = [{
            id: "plain",
            kind: "field",
            field: {
                kind: "textarea",
                key: "notes",
                title: "Plain Notes",
                default: "hello",
            },
        }];
        const {panel} = await createPanelWithItems(items);
        panel.open();

        expect(panel.root?.querySelector("[data-psp-code-editor]")).toBeNull();
        expect(panel.root?.querySelector("[data-psp-textarea]")).toBeTruthy();
        expect(document.getElementById(FALLBACK_HLJS_STYLE_ID)).toBeNull();
        expect(document.head.querySelector('script[data-psp-hljs="core"]')).toBeNull();
        panel.close();
    });

    it("renders overlay editor, syncs input/scroll/IME/maxLength/rollback, and skips backdrop in search highlights", async () => {
        vi.useFakeTimers();
        setWindowHljs(createMockHljs(["css", "json"]));
        setAppearance({mode: 1, codeBlockThemeDark: "github-dark"});

        const items: SettingsItemInput[] = [
            {
                id: "editor",
                title: "Code Editor",
                settings: [
                    {
                        kind: "textarea",
                        key: "customCss",
                        title: "Custom CSS",
                        default: "body {\n  color: red;\n}\n",
                        highlight: {
                            language: "css",
                            wrap: true,
                            maxLength: 40,
                            tabSize: 2,
                        },
                    },
                    {
                        kind: "note",
                        key: "snippet",
                        text: "```json\n{\"hello\": \"world\"}\n```",
                    },
                ],
            },
        ];
        const {plugin, panel} = await createPanelWithItems(items, {editing: {debounceMs: 50}});
        panel.open();

        const root = panel.root!;
        const container = root.querySelector<HTMLElement>("[data-psp-code-editor]")!;
        const backdrop = container.querySelector<HTMLElement>("[data-psp-code-backdrop]")!;
        const code = backdrop.querySelector<HTMLElement>("code")!;
        const textarea = container.querySelector<HTMLTextAreaElement>("[data-psp-textarea]")!;

        expect(container).toBeTruthy();
        expect(container.classList.contains(panel.classes.codeEditorWrap)).toBe(true);
        expect(container.classList.contains(panel.classes.codeEditorPlain)).toBe(false);
        expect(container.classList.contains("hljs")).toBe(true);
        expect(container.style.getPropertyValue("--psp-code-tab-size")).toBe("2");

        // Trailing newline adds zero-width sentinel so <pre> preserves bottom empty line height
        expect(code.innerHTML).toContain('class="hljs-keyword"');
        expect(code.innerHTML.endsWith("\u200b")).toBe(true);

        // Fallback stylesheet injected for active dark theme
        const styleLink = document.getElementById(FALLBACK_HLJS_STYLE_ID) as HTMLLinkElement;
        expect(styleLink?.getAttribute("href")).toBe(`${HOST_HLJS_BASE_PATH}/styles/github-dark.min.css`);

        // Scoped panel CSS includes alignment, native textarea background, & reduced-motion guards
        const panelCss = document.getElementById(`${panel.classes.root}-css-${panel.scopeId}`)?.textContent ?? "";
        expect(panelCss).toContain("font-weight: inherit !important;");
        expect(panelCss).toContain("font-style: inherit !important;");
        expect(panelCss).toContain("background-color: var(--psp-code-bg, var(--b3-theme-background)) !important;");
        expect(panelCss).toContain(`.${panel.classes.codeEditor},`);

        // Read-only rich-text fenced code block is highlighted synchronously
        const richPre = root.querySelector<HTMLElement>(`.${panel.classes.richText} pre.code-block[data-lang="json"]`)!;
        const richCode = richPre.querySelector<HTMLElement>("code.hljs")!;
        expect(richPre.classList.contains("hljs")).toBe(true);
        expect(richCode.dataset.pspHljsRendered).toBe("1");
        expect(richCode.innerHTML).toContain('class="hljs-keyword"');

        // Scroll syncs immediately without delay
        textarea.scrollTop = 42;
        textarea.scrollLeft = 18;
        textarea.dispatchEvent(new Event("scroll"));
        expect(backdrop.scrollTop).toBe(42);
        expect(backdrop.scrollLeft).toBe(18);

        // IME compositionupdate updates backdrop immediately without waiting for rAF
        textarea.value = ".ime { content: '中文'; }";
        textarea.dispatchEvent(new Event("compositionupdate"));
        expect(code.textContent).toBe(".ime { content: '中文'; }");

        // Exceeding maxLength degrades to plain mode and clears backdrop DOM; shrinking restores highlight
        textarea.value = "a".repeat(60);
        textarea.dispatchEvent(new Event("input", {bubbles: true}));
        vi.advanceTimersByTime(60);
        await flushMicrotasks();
        expect(container.classList.contains(panel.classes.codeEditorPlain)).toBe(true);
        expect(container.classList.contains("hljs")).toBe(false);
        expect(code.childNodes.length).toBe(0);

        textarea.value = "p { margin: 0; }";
        textarea.dispatchEvent(new Event("input", {bubbles: true}));
        vi.advanceTimersByTime(60);
        await flushMicrotasks();
        expect(container.classList.contains(panel.classes.codeEditorPlain)).toBe(false);
        expect(code.innerHTML).toContain("p { margin: 0; }");

        // External writeback via store.patch + panel sync updates textarea & backdrop immediately
        await panel.updateItemConfig("editor", {customCss: "h1 { color: blue; }"});
        expect(textarea.value).toBe("h1 { color: blue; }");
        expect(code.innerHTML).toContain("h1 { color: blue; }");

        // Write failure rollback restores both textarea value and highlight backdrop
        plugin.saveData.mockRejectedValueOnce(new Error("disk full"));
        textarea.value = "h2 { color: green; }";
        textarea.dispatchEvent(new Event("input", {bubbles: true}));
        vi.advanceTimersByTime(60);
        await flushMicrotasks(10);
        expect(textarea.value).toBe("h1 { color: blue; }");
        expect(code.innerHTML).toContain("h1 { color: blue; }");

        // Global search highlights never touch [data-psp-code-backdrop]
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "blue";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(backdrop.querySelector(`mark.${panel.classes.hit}`)).toBeNull();
        expect(code.querySelector(".hljs-keyword")).toBeTruthy();

        panel.close();
    });

    it("lazy-loads hljs on cold start and backfills both textarea overlay and rich-text code block", async () => {
        const items: SettingsItemInput[] = [
            {
                id: "lazy",
                title: "Lazy Highlight",
                settings: [
                    {
                        kind: "textarea",
                        key: "script",
                        title: "Script",
                        default: "const x = 1;",
                        highlight: "ts",
                    },
                    {
                        kind: "note",
                        key: "doc",
                        text: "```ts\nconst y = 2;\n```",
                    },
                ],
            },
        ];
        const {panel} = await createPanelWithItems(items);
        panel.open();

        const root = panel.root!;
        const container = root.querySelector<HTMLElement>("[data-psp-code-editor]")!;
        const code = container.querySelector<HTMLElement>("code")!;
        const richCode = root.querySelector<HTMLElement>(`.${panel.classes.richText} pre.code-block > code.hljs`)!;

        // Initially degraded to plain mode before host script loads
        expect(container.classList.contains(panel.classes.codeEditorPlain)).toBe(true);
        expect(richCode.dataset.pspHljsRendered).toBeUndefined();

        const coreScript = document.head.querySelector('script[data-psp-hljs="core"]') as HTMLScriptElement;
        expect(coreScript).toBeTruthy();

        setWindowHljs(createMockHljs(["ts"]));
        coreScript.dispatchEvent(new Event("load"));
        await flushMicrotasks(10);

        expect(container.classList.contains(panel.classes.codeEditorPlain)).toBe(false);
        expect(code.innerHTML).toContain('class="hljs-keyword"');
        expect(richCode.dataset.pspHljsRendered).toBe("1");
        expect(richCode.innerHTML).toContain('class="hljs-keyword"');

        panel.close();
    });

    it("reuses main window hljs and syncs theme link inside detached settings window ownerDocument", async () => {
        const detachedDoc = document.implementation.createHTMLDocument("settings-window");
        mockState.settingWindowDocument = detachedDoc;
        mockState.settingAsWindow = true;
        setWindowHljs(createMockHljs(["css"]));

        const mainStyle = document.createElement("link");
        mainStyle.id = HOST_HLJS_STYLE_ID;
        mainStyle.rel = "stylesheet";
        mainStyle.setAttribute("href", "/stage/protyle/js/highlight.js/styles/github.min.css");
        document.head.append(mainStyle);

        const items: SettingsItemInput[] = [{
            id: "win",
            kind: "field",
            field: {
                kind: "textarea",
                key: "style",
                title: "Style",
                default: ".a { display: flex; }",
                highlight: "css",
            },
        }];
        const {panel} = await createPanelWithItems(items, {windowMode: "window"});
        panel.open();

        const container = detachedDoc.querySelector<HTMLElement>("[data-psp-code-editor]")!;
        expect(container.classList.contains("hljs")).toBe(true);
        expect(container.querySelector("code")?.innerHTML).toContain('class="hljs-keyword"');

        const detachedStyle = detachedDoc.getElementById(FALLBACK_HLJS_STYLE_ID) as HTMLLinkElement;
        expect(detachedStyle?.getAttribute("href")).toBe("/stage/protyle/js/highlight.js/styles/github.min.css");

        // Switching theme in main window updates detached window fallback stylesheet via MutationObserver
        mainStyle.setAttribute("href", "/stage/protyle/js/highlight.js/styles/github-dark.min.css");
        await flushMicrotasks();
        expect(detachedStyle.getAttribute("href")).toBe("/stage/protyle/js/highlight.js/styles/github-dark.min.css");

        panel.close();
    });

    it("yields mobile swipe gesture when touching focused or horizontally scrollable code editor", async () => {
        mockState.frontend = "mobile";
        mockState.userAgent = mobileAppUserAgent;
        setWindowHljs(createMockHljs(["css"]));

        const categories = [
            {id: "tab1", label: "Tab 1"},
            {id: "tab2", label: "Tab 2"},
        ];
        const items: SettingsItemInput[] = [
            {
                id: "t1",
                category: "tab1",
                kind: "field",
                field: {
                    kind: "textarea",
                    key: "code",
                    title: "Code",
                    default: "const veryLongLine = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';",
                    highlight: "css",
                },
            },
            {
                id: "t2",
                category: "tab2",
                kind: "field",
                field: {
                    kind: "switch",
                    key: "flag",
                    title: "Flag",
                    default: false,
                },
            },
        ];
        const {panel} = await createPanelWithItems(items, {
            categories,
            mobile: {newTabBar: true, swipeToSwitch: true},
        });
        panel.open();

        const textarea = panel.root!.querySelector<HTMLTextAreaElement>("[data-psp-textarea]")!;
        Object.defineProperty(textarea, "clientWidth", {configurable: true, value: 200});
        Object.defineProperty(textarea, "scrollWidth", {configurable: true, value: 600});
        textarea.style.overflowX = "auto";

        const makeTouchEvent = (type: string, x: number, y: number): Event => {
            const event = new Event(type, {bubbles: true, cancelable: true});
            const touch = {clientX: x, clientY: y, identifier: 1, target: textarea};
            Object.defineProperty(event, "touches", {value: type === "touchend" ? [] : [touch]});
            Object.defineProperty(event, "changedTouches", {value: [touch]});
            return event;
        };

        // Even when unfocused, horizontal overflow inside code editor blocks tab swipe
        textarea.dispatchEvent(makeTouchEvent("touchstart", 240, 120));
        textarea.dispatchEvent(makeTouchEvent("touchmove", 80, 122));
        textarea.dispatchEvent(makeTouchEvent("touchend", 80, 122));

        expect(panel.currentTab).toBe("tab1");
        panel.close();
    });
});
