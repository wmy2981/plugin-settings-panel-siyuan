import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {
    buildPanelCss,
    createPanelClasses,
    createPanelSettingsItems,
    defineFieldItem,
    defineGroupItem,
    MultiFileConfigStore,
    SettingsPanel,
    SingleFileConfigStore,
    type PanelCategory,
    type SettingsItemInput,
} from "../src/index";
import zhCN from "../src/i18n/locales/zh-CN";
import {
    createMemoryPlugin,
    mockState,
} from "./mocks/siyuan";

const flushMicrotasks = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const flushAnimationFrame = (): Promise<void> => new Promise((resolve) => {
    if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(() => resolve());
        return;
    }
    window.setTimeout(resolve, 0);
});

const baseCategories: PanelCategory[] = [
    {id: "appearance", label: "外观", icon: "iconTheme"},
    {id: "editor", label: "编辑器", icon: "iconEdit"},
    {id: "plugin", label: "插件自身", icon: "iconPlugin"},
];

const createBaseItems = (onAction?: () => void | Promise<void>): SettingsItemInput[] => [
    defineGroupItem({
        id: "modal-blur",
        category: "appearance",
        title: "遮罩模糊",
        description: "弹窗背景高斯模糊",
        settings: [
            {kind: "switch", key: "enabled", title: "启用", default: false},
            {kind: "number", key: "radius", title: "模糊半径", default: 8, min: 0, max: 40, unit: "px"},
            {kind: "text", key: "selector", title: "选择器", default: "", placeholder: ".b3-dialog"},
            {kind: "textarea", key: "exclude", title: "排除列表", default: "", rows: 4, placeholder: "一行一个"},
            {
                kind: "select",
                key: "preset",
                title: "预设",
                default: "standard",
                options: [
                    {value: "standard", label: "标准"},
                    {value: "strong", label: "强效"},
                ],
            },
            {
                kind: "button",
                key: "preview",
                title: "预览动作",
                label: () => "动态预览",
                appearance: "block",
                tone: "primary",
                icon: "iconEye",
                onClick: () => onAction?.(),
            },
            {
                kind: "note",
                key: "about",
                text: "版本 {version}\n仓库 {repo}",
                values: {version: "1.0.0", repo: "https://github.com/wmy2981/demo"},
                labels: {repo: "wmy2981/demo"},
                actions: [
                    {
                        key: "star",
                        label: "点星",
                        appearance: "block",
                        tone: "pink",
                        onClick: () => onAction?.(),
                    },
                ],
            },
        ],
    }),
    defineFieldItem({
        id: "standalone-token",
        category: "editor",
        field: {
            kind: "text",
            key: "token",
            title: "独立顶层文本框",
            description: "不包主行、无子行缩进",
            default: "init",
        },
    }),
    defineGroupItem({
        id: "select-as-toggle",
        category: ["appearance", "editor"],
        title: "下拉主控项",
        isEnabled: (cfg) => cfg.mode !== "off",
        settings: [
            {
                kind: "select",
                key: "mode",
                title: "模式",
                default: "off",
                optionsProvider: () => [
                    {value: "off", label: "关闭"},
                    {value: "auto", label: "自动"},
                ],
            },
            {
                kind: "button",
                key: "sharedBtn",
                title: "多分类共享动作",
                label: "执行",
                onClick: () => onAction?.(),
            },
        ],
    }),
    defineGroupItem({
        id: "mobile-only",
        category: "appearance",
        title: "移动端专有功能",
        frontends: ["mobile"],
        unavailableReason: () => "需要启用同步",
        settings: [
            {kind: "switch", key: "enabled", title: "启用", default: false},
            {kind: "number", key: "size", title: "尺寸", default: 12},
        ],
    }),
    defineGroupItem({
        id: "dev-disabled",
        category: "editor",
        title: "已禁用条目",
        enabled: false,
        settings: [{kind: "switch", key: "enabled", title: "启用", default: false}],
    }),
];

describe("SettingsPanel core rendering, controls, and persistence", () => {
    it("renders all 7 field kinds, grouped items, and standalone top-level rows with instant save and rollback", async () => {
        vi.useFakeTimers();
        try {
            const {plugin} = createMemoryPlugin();
            const actionSpy = vi.fn();
            const changeSpy = vi.fn();
            const items = createBaseItems(actionSpy);
            const store = new SingleFileConfigStore(plugin as never);
            await store.load(items);

            const panel = new SettingsPanel({
                plugin: plugin as never,
                store,
                categories: baseCategories,
                items,
                editing: {debounceMs: 200},
                onChange: changeSpy,
            });
            panel.open();

            expect(panel.isOpen).toBe(true);
            const root = panel.root!;
            expect(root.querySelectorAll("[data-psp-tab]").length).toBe(2);
            expect(root.querySelector(".b3-dialog__action")?.classList.contains("fn__none")).toBe(true);

            // 分组主行 + 缩进子行（含最后一个子行标记）
            const blurSub = root.querySelector<HTMLElement>('[data-psp-item="modal-blur"].siyuan-settings-panel__sub');
            expect(blurSub).not.toBeNull();
            const blurChildren = root.querySelectorAll('[data-psp-item="modal-blur"].siyuan-settings-panel__child');
            expect(blurChildren.length).toBe(6);
            expect(blurChildren[blurChildren.length - 1].classList.contains("siyuan-settings-panel__child--last"))
                .toBe(true);

            // 说明块占位符与短写链接、动态按钮文案
            const noteLink = root.querySelector<HTMLAnchorElement>(".siyuan-settings-panel__note a");
            expect(noteLink?.getAttribute("href")).toBe("https://github.com/wmy2981/demo");
            expect(noteLink?.textContent).toBe("wmy2981/demo");
            expect(root.querySelector('[data-psp-button="modal-blur::preview"]')?.textContent).toContain("动态预览");

            // 独立顶层行：无父主行、无子行缩进类
            const standalone = root.querySelector<HTMLElement>('[data-psp-item="standalone-token"]');
            expect(standalone).not.toBeNull();
            expect(standalone?.classList.contains("siyuan-settings-panel__child")).toBe(false);
            expect(standalone?.classList.contains("siyuan-settings-panel__sub")).toBe(false);

            // 开关即时落盘
            const toggle = root.querySelector<HTMLInputElement>('[data-psp-switch="modal-blur::enabled"]')!;
            toggle.checked = true;
            toggle.dispatchEvent(new Event("change", {bubbles: true}));
            await vi.advanceTimersByTimeAsync(10);
            expect(store.get("modal-blur").enabled).toBe(true);
            expect(changeSpy).toHaveBeenCalledWith("modal-blur", expect.objectContaining({enabled: true}));

            // 文本输入防抖合并写盘
            const textInput = root.querySelector<HTMLInputElement>('[data-psp-text="modal-blur::selector"]')!;
            textInput.value = ".foo";
            textInput.dispatchEvent(new Event("input", {bubbles: true}));
            expect(store.get("modal-blur").selector).toBe("");
            await vi.advanceTimersByTimeAsync(220);
            expect(store.get("modal-blur").selector).toBe(".foo");

            // 数字超范围写盘后按归一化值回显
            const numInput = root.querySelector<HTMLInputElement>('[data-psp-number="modal-blur::radius"]')!;
            numInput.value = "999";
            numInput.dispatchEvent(new Event("change", {bubbles: true}));
            await vi.advanceTimersByTimeAsync(10);
            expect(store.get("modal-blur").radius).toBe(40);
            expect(numInput.value).toBe("40");

            // 写盘失败时回滚控件到磁盘旧值
            plugin.saveData.mockResolvedValueOnce({code: -1, msg: "write error"});
            toggle.checked = false;
            toggle.dispatchEvent(new Event("change", {bubbles: true}));
            await vi.advanceTimersByTimeAsync(10);
            expect(store.get("modal-blur").enabled).toBe(true);
            expect(toggle.checked).toBe(true);
            expect(mockState.messages.some((m) => m.type === "error")).toBe(true);

            // 动作按钮防重（多分类共享按钮执行期间两份同时禁用）
            let resolveAction!: () => void;
            actionSpy.mockImplementationOnce(() => new Promise<void>((resolve) => {
                resolveAction = resolve;
            }));
            const sharedButtons = [...root.querySelectorAll<HTMLButtonElement>(
                '[data-psp-button="select-as-toggle::sharedBtn"]',
            )];
            expect(sharedButtons.length).toBe(2);
            sharedButtons[0].click();
            expect(sharedButtons.every((b) => b.disabled)).toBe(true);
            sharedButtons[1].click();
            expect(actionSpy).toHaveBeenCalledTimes(1);
            resolveAction();
            await vi.advanceTimersByTimeAsync(10);
            expect(sharedButtons.every((b) => !b.disabled)).toBe(true);
        } finally {
            vi.useRealTimers();
        }
    });

    it("supports no-category single page, hideSingleTab, and flat/tabs hot switching", async () => {
        const {plugin} = createMemoryPlugin();
        const items = createBaseItems();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        // 无分类单页模式
        const noCatPanel = new SettingsPanel({
            plugin: plugin as never,
            store,
            items,
        });
        noCatPanel.open();
        expect(noCatPanel.root?.querySelectorAll("[data-psp-tab]").length).toBe(0);
        expect(noCatPanel.root?.querySelectorAll("[data-psp-search-group]:not(.fn__none)").length).toBe(0);
        expect(noCatPanel.root?.querySelector('[data-psp-item="modal-blur"]')).not.toBeNull();
        noCatPanel.close();

        // 多页签 <-> 扁平化热切换，并恢复切换前页签
        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();
        panel.activateTab("editor");
        expect(panel.currentTab).toBe("editor");

        panel.setLayout("flat");
        await flushMicrotasks();
        expect(panel.root?.querySelector(".siyuan-settings-panel")?.classList.contains("siyuan-settings-panel--flat"))
            .toBe(true);
        expect(panel.root?.querySelectorAll("[data-psp-tab]").length).toBe(0);
        expect(panel.root?.querySelector('[data-psp-search-group="editor"]')?.classList.contains("fn__none"))
            .toBe(false);

        panel.setLayout("tabs");
        await flushMicrotasks();
        expect(panel.currentTab).toBe("editor");
        expect(panel.root?.querySelectorAll("[data-psp-tab]").length).toBe(2);
    });
});

describe("SettingsPanel search, collapse, and unavailable items", () => {
    it("filters with multi-locale index, highlights safely without XSS, handles shortcuts, and toggles search", async () => {
        const {plugin} = createMemoryPlugin();
        const items = createBaseItems();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            search: {
                enabled: true,
                locales: [{"遮罩模糊": "Gaussian Mask Blur"}],
            },
        });
        panel.open();
        const root = panel.root!;
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-search]")!;

        // 跨语言关键词搜索 + 高亮
        searchInput.value = "模糊";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(panel.isSearchActive()).toBe(true);
        expect(root.querySelectorAll("mark.siyuan-settings-panel__hit").length).toBeGreaterThan(0);
        expect(root.querySelector('[data-psp-tab-panel="editor"]')?.classList.contains("fn__none")).toBe(true);

        // Esc 清空搜索并退出搜索视图
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true, cancelable: true}));
        expect(panel.isSearchActive()).toBe(false);
        expect(searchInput.value).toBe("");
        expect(root.querySelectorAll("mark.siyuan-settings-panel__hit").length).toBe(0);

        // XSS 安全：输入 HTML 标签不会注入节点
        searchInput.value = "<img onerror=alert(1)>";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(root.querySelector("img")).toBeNull();
        expect(root.querySelector(".siyuan-settings-panel__search-empty")?.classList.contains("fn__none")).toBe(false);

        // 运行时关闭搜索
        panel.setSearchEnabled(false);
        expect(root.querySelector(".siyuan-settings-panel__search")?.classList.contains("fn__none")).toBe(true);
        expect(panel.isSearchActive()).toBe(false);
    });

    it("supports collapse modes, auto-expand on enable, RTL arrow keys, and batch collapse", async () => {
        const {plugin} = createMemoryPlugin();
        const items = createBaseItems();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            collapse: {mode: "collapsed", animate: false, persist: false},
        });
        panel.open();
        const root = panel.root!;

        expect(panel.isItemCollapsedInDom("modal-blur")).toBe(true);

        // 从关拨到开时自动展开子项
        const toggle = root.querySelector<HTMLInputElement>('[data-psp-switch="modal-blur::enabled"]')!;
        toggle.checked = true;
        toggle.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(panel.isItemCollapsedInDom("modal-blur")).toBe(false);

        // 键盘 ArrowLeft 收起、ArrowRight 展开
        const collapseBtn = root.querySelector<HTMLButtonElement>('[data-psp-collapse-toggle="modal-blur"]')!;
        collapseBtn.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowLeft", bubbles: true, cancelable: true}));
        expect(panel.isItemCollapsedInDom("modal-blur")).toBe(true);
        collapseBtn.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true, cancelable: true}));
        expect(panel.isItemCollapsedInDom("modal-blur")).toBe(false);

        // 批量折叠与禁用折叠模式
        const count = await panel.setAllCollapsed(true);
        expect(count).toBeGreaterThanOrEqual(2);
        expect(panel.isItemCollapsedInDom("modal-blur")).toBe(true);

        panel.setCollapseMode("disabled");
        expect(root.querySelector(".siyuan-settings-panel")?.classList.contains("siyuan-settings-panel--collapse-disabled"))
            .toBe(true);
        expect(panel.isItemCollapsedInDom("modal-blur")).toBe(false);
    });

    it("shows unavailable items with custom reasons, lazy-loads stored config, and searches dedicated group", async () => {
        const {plugin, files} = createMemoryPlugin();
        files.set("feature-mobile-only", {enabled: true, size: 28});
        const items = createBaseItems();
        const store = new MultiFileConfigStore(plugin as never, {allItems: items});
        await store.load(items.filter((i) => i.id !== "mobile-only" && i.id !== "dev-disabled"));

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            unavailable: {show: false, loadStoredConfig: true},
        });
        panel.open();
        const root = panel.root!;

        const unavailRows = () =>
            root.querySelectorAll('[data-psp-tab-panel="appearance"] [data-psp-unavailable="1"]');
        expect([...unavailRows()].every((r) => r.classList.contains("fn__none"))).toBe(true);

        panel.setShowUnavailable(true);
        await flushMicrotasks();
        expect([...unavailRows()].every((r) => !r.classList.contains("fn__none"))).toBe(true);

        // 不可用项原因包含平台与自定义原因，且已读回磁盘旧值（只读 disabled）
        const reasonText = root.querySelector('[data-psp-tab-panel="appearance"] .siyuan-settings-panel__unavailable-reason')
            ?.textContent;
        expect(reasonText).toContain("需要启用同步");
        const sizeInput = root.querySelector<HTMLInputElement>('[data-psp-number="mobile-only::size"]')!;
        expect(sizeInput.disabled).toBe(true);
        expect(sizeInput.value).toBe("28");

        // 搜索不可用分组
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "移动端专有";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        const unavailPane = root.querySelector<HTMLElement>('[data-psp-tab-panel="__unavailable"]')!;
        expect(unavailPane.classList.contains("fn__none")).toBe(false);
    });
});

describe("SettingsPanel desktop search backdrop blur", () => {
    it("generates opt-in desktop overlay styles with single-layer blur and graceful fallbacks", () => {
        const classes = createPanelClasses();
        const css = buildPanelCss(classes, "search-blur-css");

        expect(classes.searchBlur).toBe("siyuan-settings-panel--search-blur");
        expect(css).toContain("--psp-search-blur-radius: 8px;");
        expect(css).toContain("--psp-search-blur-bg: var(--b3-theme-surface, Canvas);");
        expect(css).not.toContain("--psp-search-blur-bg, var(--b3-theme-background))");
        expect(css).toContain("--psp-search-blur-fade-height: 14px;");
        expect(css).toContain(
            ".siyuan-settings-panel--search-blur:not(.siyuan-settings-panel--mobile) .siyuan-settings-panel__search::before",
        );
        expect(css).toContain("backdrop-filter: blur(var(--psp-search-blur-radius, 8px));");
        expect(css).toContain("mask-image: linear-gradient(to bottom, #000 0%, #000 68%, transparent 100%);");
        expect(css).toContain("pointer-events: none;");
        expect(css).toContain("scroll-padding-top: calc(var(--psp-search-overlay-height, 56px) + 8px);");
        expect(css).toContain(
            "@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))",
        );
        expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
    });

    it("enables desktop blur on demand, syncs overlay height, and cleans up on toggle changes", async () => {
        const {plugin} = createMemoryPlugin();
        const items = createBaseItems();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();
        const root = panel.root!;
        const panelEl = root.querySelector<HTMLElement>(".siyuan-settings-panel")!;
        const search = root.querySelector<HTMLElement>(".siyuan-settings-panel__search")!;

        // 默认关闭
        expect(panel.isSearchBackdropBlurEnabled()).toBe(false);
        expect(panelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(false);
        expect(panelEl.style.getPropertyValue("--psp-search-overlay-height")).toBe("");

        // 运行时热更新开启
        panel.updateConfig({search: {backdropBlur: true}});
        expect(panel.isSearchBackdropBlurEnabled()).toBe(true);
        expect(panelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(true);
        await flushAnimationFrame();

        // 尺寸监听同步搜索栏实测高度
        search.getBoundingClientRect = () => ({height: 62} as DOMRect);
        window.dispatchEvent(new Event("resize"));
        await flushAnimationFrame();
        expect(panelEl.style.getPropertyValue("--psp-search-overlay-height")).toBe("62px");

        // 停用搜索后移除修饰类与高度变量
        panel.setSearchEnabled(false);
        expect(panelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(false);
        expect(panelEl.style.getPropertyValue("--psp-search-overlay-height")).toBe("");

        // 仅热更新 backdropBlur 不应意外重新启用搜索
        panel.updateConfig({search: {backdropBlur: true}});
        expect(panel.isSearchEnabled()).toBe(false);
        expect(panelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(false);

        // 重新启用搜索后恢复模糊与高度同步
        panel.setSearchEnabled(true);
        expect(panelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(true);
        await flushAnimationFrame();
        expect(panelEl.style.getPropertyValue("--psp-search-overlay-height")).toBe("62px");

        // 关闭 backdropBlur 后移除修饰类与高度变量
        panel.updateConfig({search: {backdropBlur: false}});
        expect(panelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(false);
        expect(panelEl.style.getPropertyValue("--psp-search-overlay-height")).toBe("");
        panel.dispose();
    });

    it("applies initial backdropBlur config on desktop and ignores it on mobile", async () => {
        const {plugin} = createMemoryPlugin();
        const items = createBaseItems();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            search: {enabled: true, backdropBlur: true},
        });
        panel.open();
        const panelEl = panel.root!.querySelector<HTMLElement>(".siyuan-settings-panel")!;
        expect(panelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(true);
        panel.dispose();

        mockState.frontend = "mobile";
        const mobileStore = new SingleFileConfigStore(plugin as never);
        await mobileStore.load(items);
        const mobilePanel = new SettingsPanel({
            plugin: plugin as never,
            store: mobileStore,
            categories: baseCategories,
            items,
            search: {enabled: true, backdropBlur: true},
        });
        mobilePanel.open();
        const mobilePanelEl = mobilePanel.root!.querySelector<HTMLElement>(".siyuan-settings-panel")!;
        expect(mobilePanel.isSearchBackdropBlurEnabled()).toBe(true);
        expect(mobilePanelEl.classList.contains("siyuan-settings-panel--mobile")).toBe(true);
        expect(mobilePanelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(false);
        expect(mobilePanelEl.style.getPropertyValue("--psp-search-overlay-height")).toBe("");
        mobilePanel.updateConfig({search: {backdropBlur: true}});
        expect(mobilePanelEl.classList.contains("siyuan-settings-panel--search-blur")).toBe(false);
        mobilePanel.dispose();
    });

    it("observes the search bar via the ownerDocument ResizeObserver and disconnects on cleanup", async () => {
        const fakeObservers: {observed: Element[]; disconnected: boolean;}[] = [];
        class FakeResizeObserver {
            observed: Element[] = [];
            disconnected = false;

            constructor(_callback: ResizeObserverCallback) {}

            observe(target: Element): void {
                this.observed.push(target);
                fakeObservers.push(this);
            }

            unobserve(target: Element): void {
                this.observed = this.observed.filter((element) => element !== target);
            }

            disconnect(): void {
                this.disconnected = true;
            }
        }

        const view = window as unknown as {ResizeObserver?: unknown;};
        const original = view.ResizeObserver;
        view.ResizeObserver = FakeResizeObserver;
        try {
            const {plugin} = createMemoryPlugin();
            const items = createBaseItems();
            const store = new SingleFileConfigStore(plugin as never);
            await store.load(items);

            const panel = new SettingsPanel({
                plugin: plugin as never,
                store,
                categories: baseCategories,
                items,
            });
            panel.open();
            const search = panel.root!.querySelector<HTMLElement>(".siyuan-settings-panel__search")!;

            panel.updateConfig({search: {backdropBlur: true}});
            await flushAnimationFrame();
            expect(fakeObservers).toHaveLength(1);
            expect(fakeObservers[0].observed).toContain(search);
            expect(fakeObservers[0].disconnected).toBe(false);

            panel.setSearchEnabled(false);
            expect(fakeObservers[0].disconnected).toBe(true);

            panel.setSearchEnabled(true);
            await flushAnimationFrame();
            expect(fakeObservers).toHaveLength(2);
            expect(fakeObservers[1].disconnected).toBe(false);

            panel.updateConfig({search: {backdropBlur: false}});
            expect(fakeObservers[1].disconnected).toBe(true);
            panel.dispose();
        } finally {
            view.ResizeObserver = original;
        }
    });
});

describe("SettingsPanel independent window, mobile swipe, isolation, and builtin items", () => {
    it("polls for async independent window dialog and injects scoped CSS into ownerDocument", async () => {
        vi.useFakeTimers();
        try {
            const {plugin} = createMemoryPlugin({name: "win-plugin"});
            const otherDoc = document.implementation.createHTMLDocument("settings-win");
            otherDoc.body.innerHTML = `<div id="message"><div class="b3-snackbars"></div></div>`;
            mockState.settingAsWindow = true;
            mockState.settingWindowPending = true;
            mockState.settingWindowDocument = otherDoc;

            const items = createBaseItems();
            const store = new SingleFileConfigStore(plugin as never);
            await store.load(items);

            const panel = new SettingsPanel({
                plugin: plugin as never,
                store,
                categories: baseCategories,
                items,
                windowMode: "window",
                windowDialogPollMs: 20,
            });
            panel.open();
            panel.showMessage("Queued toast");
            expect(panel.root).toBeUndefined();

            mockState.settings[0].releaseDialog();
            await vi.advanceTimersByTimeAsync(30);
            expect(panel.root).toBeDefined();
            expect(panel.root?.ownerDocument).toBe(otherDoc);
            expect(otherDoc.getElementById("siyuan-settings-panel-css-win-plugin")).not.toBeNull();
            expect(otherDoc.querySelector(".b3-snackbar__content")?.textContent).toBe("Queued toast");
        } finally {
            vi.useRealTimers();
        }
    });

    it("opens action modals inside the independent settings window instead of the main window", async () => {
        const {plugin} = createMemoryPlugin({name: "win-modal-plugin"});
        const otherDoc = document.implementation.createHTMLDocument("settings-modal-win");
        otherDoc.body.innerHTML = `<div id="message"><div class="b3-snackbars"></div></div>`;
        mockState.settingAsWindow = true;
        mockState.settingWindowDocument = otherDoc;

        let capturedDoc: Document | undefined;
        let openedDialogDoc: Document | undefined;
        let confirmed = false;

        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "tools",
                category: "appearance",
                title: "工具",
                inlineControl: "none",
                settings: [
                    {
                        kind: "button",
                        key: "export",
                        title: "导出",
                        label: "导出 JSON",
                        onClick: (ctx) => {
                            capturedDoc = ctx.ownerDocument;
                            const dlg = ctx.openDialog({
                                title: "导出 JSON",
                                content: `<div class="export-modal-content">{}</div>`,
                                width: "480px",
                            });
                            openedDialogDoc = dlg.element.ownerDocument;
                        },
                    },
                    {
                        kind: "button",
                        key: "reset",
                        title: "重置",
                        label: "重置配置",
                        onClick: (ctx) => {
                            ctx.confirm({
                                title: "确认重置",
                                text: "将重置全部设置",
                                isDelete: true,
                                confirm: () => {
                                    confirmed = true;
                                },
                            });
                        },
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            windowMode: "window",
        });
        panel.open();

        expect(panel.root?.ownerDocument).toBe(otherDoc);
        expect(mockState.dialogCalls.length).toBe(0);
        expect(mockState.confirmCalls.length).toBe(0);

        // 点击「导出 JSON」按钮，弹窗必须打开在独立设置窗口 otherDoc 内而非主窗口 document
        const exportBtn = panel.root!.querySelector<HTMLButtonElement>('[data-psp-button="tools::export"]')!;
        exportBtn.click();
        await flushMicrotasks();

        expect(capturedDoc).toBe(otherDoc);
        expect(openedDialogDoc).toBe(otherDoc);
        expect(otherDoc.querySelector(".export-modal-content")?.textContent).toBe("{}");
        expect(document.querySelector(".export-modal-content")).toBeNull();
        expect(mockState.dialogCalls.length).toBe(0);

        // 点击「重置配置」按钮，确认框同样必须打开在独立设置窗口 otherDoc 内
        const resetBtn = panel.root!.querySelector<HTMLButtonElement>('[data-psp-button="tools::reset"]')!;
        resetBtn.click();
        await flushMicrotasks();

        const confirmBtn = otherDoc.querySelector<HTMLButtonElement>("#confirmDialogConfirmBtn");
        expect(confirmBtn).not.toBeNull();
        expect(document.querySelector("#confirmDialogConfirmBtn")).toBeNull();
        expect(mockState.confirmCalls.length).toBe(0);

        confirmBtn!.click();
        await flushMicrotasks();
        expect(confirmed).toBe(true);

        // 直接调用 panel.openInputDialog / panel.openMobileSheetDialog 也路由到独立设置窗口
        const sheetDlg = panel.openMobileSheetDialog({content: `<div class="sheet-in-win">ok</div>`});
        expect(sheetDlg.element.ownerDocument).toBe(otherDoc);
        const inputDlg = panel.openInputDialog({title: "输入", value: "abc", onConfirm: () => {}});
        expect(inputDlg.element.ownerDocument).toBe(otherDoc);
        expect(mockState.dialogCalls.length).toBe(0);
        expect(mockState.mobileSheetCalls.length).toBe(0);
        expect(mockState.inputDialogCalls.length).toBe(0);

        sheetDlg.destroy();
        inputDlg.destroy();
        panel.dispose();
    });

    it("isolates CSS styles and class prefixes across multiple plugins in the same document", async () => {
        const {plugin: pA} = createMemoryPlugin({name: "plugin-alpha"});
        const {plugin: pB} = createMemoryPlugin({name: "plugin-beta"});
        const items = createBaseItems();
        const storeA = new SingleFileConfigStore(pA as never);
        const storeB = new SingleFileConfigStore(pB as never);
        await storeA.load(items);
        await storeB.load(items);

        const panelA = new SettingsPanel({
            plugin: pA as never,
            store: storeA,
            categories: baseCategories,
            items,
            style: {classPrefix: "alpha-panel", customCss: ".alpha-custom { color: red; }"},
        });
        const panelB = new SettingsPanel({
            plugin: pB as never,
            store: storeB,
            categories: baseCategories,
            items,
        });

        panelA.open();
        panelB.open();

        const styleA = document.getElementById("alpha-panel-css-plugin-alpha");
        const styleB = document.getElementById("siyuan-settings-panel-css-plugin-beta");
        expect(styleA?.textContent).toContain('[data-psp-scope="plugin-alpha"]');
        expect(styleA?.textContent).toContain(".alpha-custom");
        expect(styleB?.textContent).toContain('[data-psp-scope="plugin-beta"]');
        expect(styleB?.textContent).not.toContain(".alpha-custom");
    });

    it("switches mobile tabbar style and binds built-in panel settings items with live updates", async () => {
        mockState.frontend = "mobile";
        const {plugin} = createMemoryPlugin();
        const builtin = createPanelSettingsItems({
            category: "plugin",
            include: ["search", "collapse", "layout", "windowMode", "mobileNewTabBar", "showUnavailable"],
            layoutFrontends: null,
        });
        const items: SettingsItemInput[] = [...createBaseItems(), ...builtin.items];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            collapse: {animate: false, persist: false},
        });
        const unbind = builtin.bind(panel, store);
        panel.open();

        const root = panel.root!;
        expect(root.querySelector(".siyuan-settings-panel")?.classList.contains("siyuan-settings-panel--mobile"))
            .toBe(true);
        // 新版移动端页签交互默认开启
        expect(root.querySelector(".siyuan-settings-panel")?.classList.contains("siyuan-settings-panel--mobile-new-tabbar"))
            .toBe(true);

        // 在面板中关闭再重新开启新版移动端页签交互，实时同步类名
        const mobileSwitch = root.querySelector<HTMLInputElement>(
            `[data-psp-switch="${builtin.ids.mobileNewTabBar}::enabled"]`,
        )!;
        expect(mobileSwitch.checked).toBe(true);
        mobileSwitch.checked = false;
        mobileSwitch.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(root.querySelector(".siyuan-settings-panel")?.classList.contains("siyuan-settings-panel--mobile-new-tabbar"))
            .toBe(false);

        mobileSwitch.checked = true;
        mobileSwitch.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(root.querySelector(".siyuan-settings-panel")?.classList.contains("siyuan-settings-panel--mobile-new-tabbar"))
            .toBe(true);

        // 切换内置搜索开关实时隐藏搜索框
        const searchSwitch = root.querySelector<HTMLInputElement>(
            `[data-psp-switch="${builtin.ids.search}::enabled"]`,
        )!;
        searchSwitch.checked = false;
        searchSwitch.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(root.querySelector(".siyuan-settings-panel__search")?.classList.contains("fn__none")).toBe(true);

        unbind();
        panel.dispose();
    });

    it("remembers active tab across open/close and guards readonly mode", async () => {
        const {plugin, files} = createMemoryPlugin();
        const items = createBaseItems();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            rememberTab: {enabled: true, storageName: "my-tab-state"},
            i18n: {locales: {"zh-CN": zhCN}},
        });
        panel.open();
        panel.activateTab("editor");
        panel.close();
        await flushMicrotasks();

        expect(files.get("my-tab-state")).toEqual({tab: "editor"});

        panel.open();
        await flushMicrotasks();
        expect(panel.currentTab).toBe("editor");
        panel.close();

        // 只读模式下禁用全部控件并弹出只读提示
        window.siyuan.config!.readonly = true;
        panel.open();
        await flushMicrotasks();
        const inputs = [...panel.root!.querySelectorAll<HTMLInputElement>("[data-psp-switch], [data-psp-text]")];
        expect(inputs.length).toBeGreaterThan(0);
        expect(inputs.every((el) => el.disabled)).toBe(true);
        expect(mockState.messages.some((m) => m.text.includes("只读"))).toBe(true);
    });

    it("reserves stable scrollbar gutter on desktop scrollable views to prevent collapse/expand shift", () => {
        const classes = createPanelClasses();
        const css = buildPanelCss(classes, "gutter-test");
        expect(css).toContain("scrollbar-gutter: stable;");
        expect(css).toContain("scrollbar-gutter: auto;");
    });

    it("scales native number input spin buttons to stay proportional with input typography", () => {
        const classes = createPanelClasses();
        const css = buildPanelCss(classes, "number-spin-test");
        expect(css).toContain('input.b3-text-field[type="number"]::-webkit-inner-spin-button');
        expect(css).toContain("transform: scale(0.7);");
    });

    it("gives mobile stepper +/- buttons a wider proportional width with safe inline fallback", () => {
        const classes = createPanelClasses();
        const css = buildPanelCss(classes, "mobile-stepper-test");
        expect(css).toContain("flex: 0 0 clamp(36px, 24%, 72px);");
        expect(css).toContain("min-width: 36px;");
    });

    it("keeps mobile search collapsible on short tabs and preserves tucked scroll on tab switch", async () => {
        mockState.frontend = "mobile";
        const {plugin} = createMemoryPlugin();
        const items = createBaseItems();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        const root = panel.root!;
        const content = root.querySelector<HTMLElement>(".b3-dialog__content")!;
        const panelEl = root.querySelector<HTMLElement>(".siyuan-settings-panel")!;
        const search = root.querySelector<HTMLElement>(".siyuan-settings-panel__search")!;
        const tabBar = root.querySelector<HTMLElement>(".layout-tab-bar")!;
        const panes = root.querySelector<HTMLElement>(".siyuan-settings-panel__panes")!;

        Object.defineProperty(content, "clientHeight", {configurable: true, value: 640});
        Object.defineProperty(search, "offsetHeight", {configurable: true, value: 48});
        Object.defineProperty(tabBar, "offsetHeight", {configurable: true, value: 42});
        content.getBoundingClientRect = () => ({top: 0, height: 640} as DOMRect);
        tabBar.getBoundingClientRect = () => ({top: Math.max(0, 48 - content.scrollTop), height: 42} as DOMRect);
        panes.getBoundingClientRect = () => ({top: 90 - content.scrollTop, height: 120} as DOMRect);

        // 触发视口尺寸变化同步最小高度：640 - 42 = 598px（允许未满屏时向上滚动收起搜索框）
        window.dispatchEvent(new Event("resize"));
        expect(panelEl.style.getPropertyValue("--psp-mobile-views-min-height")).toBe("598px");

        // 模拟深滚后切页，滚动位置应停留在搜索框恰好收起的吸顶临界点 48px，而非跳回 0 突现搜索框
        content.scrollTop = 260;
        panel.activateTab("editor");
        expect(content.scrollTop).toBe(48);

        // 停用搜索后清除收起占位高度
        panel.setSearchEnabled(false);
        expect(panelEl.style.getPropertyValue("--psp-mobile-views-min-height")).toBe("");

        // 重新启用搜索后恢复收起占位高度
        panel.setSearchEnabled(true);
        expect(panelEl.style.getPropertyValue("--psp-mobile-views-min-height")).toBe("598px");

        panel.dispose();
    });

    it("supports disableTextSelection option, runtime toggle, CSS input exception, and builtin switch", async () => {
        const {plugin} = createMemoryPlugin();
        const builtin = createPanelSettingsItems({
            category: "plugin",
            include: ["disableTextSelection"],
        });
        const items: SettingsItemInput[] = [...createBaseItems(), ...builtin.items];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        const unbind = builtin.bind(panel, store);
        panel.open();

        const panelEl = panel.root!.querySelector<HTMLElement>(".siyuan-settings-panel")!;
        expect(panel.isTextSelectionDisabled()).toBe(false);
        expect(panelEl.classList.contains("siyuan-settings-panel--no-select")).toBe(false);

        const toggle = panel.root!.querySelector<HTMLInputElement>(
            `[data-psp-switch="${builtin.ids.disableTextSelection}::enabled"]`,
        )!;
        expect(toggle.checked).toBe(false);
        toggle.checked = true;
        toggle.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(panel.isTextSelectionDisabled()).toBe(true);
        expect(panelEl.classList.contains("siyuan-settings-panel--no-select")).toBe(true);

        panel.updateConfig({disableTextSelection: false});
        expect(panelEl.classList.contains("siyuan-settings-panel--no-select")).toBe(false);

        const css = buildPanelCss(createPanelClasses(), "noselect-test");
        expect(css).toContain(".siyuan-settings-panel--no-select");
        expect(css).toContain("user-select: none;");
        expect(css).toContain("user-select: text;");

        unbind();
        panel.dispose();
    });

    it("supports custom field renderer, CSS tokens, className hooks, and lifecycle callbacks", async () => {
        const {plugin} = createMemoryPlugin();
        const updates: unknown[] = [];
        const destroys: string[] = [];
        const onOpen = vi.fn();
        const onRender = vi.fn();
        const onClose = vi.fn();
        const onTabChange = vi.fn();
        const onChange = vi.fn();

        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "theme-custom",
                category: "appearance",
                className: "my-item-class",
                title: "自定义主题",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: true},
                    {
                        kind: "custom",
                        key: "accent",
                        title: "强调色",
                        description: "自绘颜色控件",
                        default: "#3575f0",
                        className: "my-custom-row",
                        searchText: "palette hexcolor",
                        normalize: (raw) =>
                            typeof raw === "string" && /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : "#3575f0",
                        render: (ctx) => {
                            const btn = ctx.ownerDocument.createElement("button");
                            btn.type = "button";
                            btn.className = "my-accent-btn";
                            btn.textContent = String(ctx.value);
                            btn.addEventListener("click", () => {
                                void ctx.setValue("#ff00aa");
                            });
                            ctx.container.append(btn);
                            return {
                                update: (next) => {
                                    updates.push(next.value);
                                    btn.textContent = String(next.value);
                                },
                                destroy: () => {
                                    destroys.push("accent");
                                },
                            };
                        },
                    },
                ],
            }),
            defineFieldItem({
                id: "banner-slot",
                category: "editor",
                field: {
                    kind: "custom",
                    key: "banner",
                    layout: "block",
                    className: "my-banner-block",
                    render: (ctx) => {
                        const div = ctx.ownerDocument.createElement("div");
                        div.className = "my-banner-content";
                        div.textContent = "Custom Banner";
                        return div;
                    },
                },
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        expect(store.get("theme-custom").accent).toBe("#3575f0");

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: [
                {id: "appearance", label: "外观", className: "tab-appearance"},
                {id: "editor", label: "编辑器", className: "tab-editor"},
            ],
            items,
            style: {
                vars: {"--psp-side-width": "260px", "--psp-view-padding": "12px"},
                className: "custom-panel-root",
                dialogClassName: "custom-dialog-shell",
            },
            onOpen,
            onRender,
            onClose,
            onTabChange,
            onChange,
        });

        panel.open();
        expect(onOpen).toHaveBeenCalledTimes(1);
        expect(onRender).toHaveBeenCalledTimes(1);

        const panelEl = panel.panelElement!;
        const dialogContainer = panel.root!.querySelector<HTMLElement>(".b3-dialog__container")!;
        expect(panelEl.classList.contains("custom-panel-root")).toBe(true);
        expect(dialogContainer.classList.contains("custom-dialog-shell")).toBe(true);
        expect(panelEl.style.getPropertyValue("--psp-side-width")).toBe("260px");
        expect(panelEl.querySelector('[data-psp-tab="appearance"]')?.classList.contains("tab-appearance")).toBe(true);
        expect(panelEl.querySelector('[data-psp-tab-panel="appearance"]')?.classList.contains("tab-appearance")).toBe(true);

        const customRow = panelEl.querySelector<HTMLElement>('[data-psp-custom="theme-custom::accent"]')!;
        expect(customRow.classList.contains("my-item-class")).toBe(true);
        expect(customRow.classList.contains("my-custom-row")).toBe(true);

        const accentBtn = customRow.querySelector<HTMLButtonElement>(".my-accent-btn")!;
        expect(accentBtn.textContent).toBe("#3575f0");

        // 点击自绘控件触发 setValue -> 写盘 + onChange + handle.update
        accentBtn.click();
        await flushMicrotasks();
        expect(store.get("theme-custom").accent).toBe("#ff00aa");
        expect(onChange).toHaveBeenCalledWith("theme-custom", expect.objectContaining({accent: "#ff00aa"}));
        expect(updates).toContain("#ff00aa");
        expect(accentBtn.textContent).toBe("#ff00aa");

        // 整行自定义块（返回值直接为 DOM 节点）
        const bannerRow = panelEl.querySelector<HTMLElement>('[data-psp-custom="banner-slot::banner"]')!;
        expect(bannerRow.classList.contains("my-banner-block")).toBe(true);
        expect(bannerRow.querySelector(".my-banner-content")?.textContent).toBe("Custom Banner");

        // 自定义 searchText 可被全局搜索命中
        const searchInput = panelEl.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "hexcolor";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(customRow.classList.contains("fn__none")).toBe(false);
        searchInput.value = "";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));

        // 热更新样式变量与类名时自动清理旧值
        panel.updateConfig({
            style: {
                vars: {"--psp-side-width": "280px"},
                className: "custom-panel-v2",
                dialogClassName: "custom-dialog-v2",
            },
        });
        expect(panelEl.style.getPropertyValue("--psp-side-width")).toBe("280px");
        expect(panelEl.style.getPropertyValue("--psp-view-padding")).toBe("");
        expect(panelEl.classList.contains("custom-panel-root")).toBe(false);
        expect(panelEl.classList.contains("custom-panel-v2")).toBe(true);
        expect(dialogContainer.classList.contains("custom-dialog-shell")).toBe(false);
        expect(dialogContainer.classList.contains("custom-dialog-v2")).toBe(true);

        // 页签切换触发 onTabChange
        panel.activateTab("editor");
        expect(onTabChange).toHaveBeenCalledWith("editor", "appearance");

        // refresh() 先销毁旧自绘实例再重新挂载并触发 onRender
        panel.refresh();
        await flushMicrotasks();
        expect(destroys).toEqual(["accent"]);
        expect(onRender).toHaveBeenCalledTimes(2);

        // 关闭面板触发 destroy 与 onClose
        panel.close();
        expect(destroys).toEqual(["accent", "accent"]);
        expect(onClose).toHaveBeenCalledTimes(1);

        panel.dispose();
    });

    it("handles rapid animated collapse/expand toggles cleanly and avoids scanning unrelated items on control edits", async () => {
        const {plugin} = createMemoryPlugin();
        const unrelatedHook = vi.fn(() => null);
        const items: SettingsItemInput[] = [
            ...createBaseItems(),
            defineGroupItem({
                id: "unrelated-item",
                category: "editor",
                title: "无关项",
                unavailableReason: unrelatedHook,
                settings: [{kind: "switch", key: "enabled", title: "启用", default: false}],
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            collapse: {mode: "expanded", animate: true, persist: false},
        });
        panel.open();

        // 渲染后重置计数，切换 modal-blur 的开关不应触发无关条目的 unavailableReason
        unrelatedHook.mockClear();
        const blurSwitch = panel.root!.querySelector<HTMLInputElement>('[data-psp-switch="modal-blur::enabled"]')!;
        blurSwitch.checked = true;
        blurSwitch.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(unrelatedHook).not.toHaveBeenCalled();

        // 模拟带高度的子行，快速连续折叠->展开->折叠，通过 transitionend 正常收尾无残留内联样式
        const blurChildren = [
            ...panel.root!.querySelectorAll<HTMLElement>('[data-psp-item="modal-blur"].siyuan-settings-panel__child'),
        ];
        blurChildren.forEach((el) => {
            Object.defineProperty(el, "offsetHeight", {configurable: true, value: 40});
        });

        const toggleBtn = panel.root!.querySelector<HTMLButtonElement>('[data-psp-collapse-toggle="modal-blur"]')!;
        toggleBtn.click(); // collapse
        toggleBtn.click(); // expand mid-animation
        toggleBtn.click(); // collapse again
        await new Promise((resolve) => setTimeout(resolve, 30));

        const lastChild = blurChildren[blurChildren.length - 1];
        const transitionEnd = new Event("transitionend", {bubbles: true}) as TransitionEvent;
        Object.defineProperty(transitionEnd, "propertyName", {value: "height"});
        lastChild.dispatchEvent(transitionEnd);

        expect(blurChildren.every((el) => el.classList.contains("siyuan-settings-panel__child--collapsed"))).toBe(true);
        expect(blurChildren.every((el) => el.style.height === "")).toBe(true);

        panel.dispose();
    });

    it("unfreezes and resyncs open panel controls after importConfigs and clearAllConfigs", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            ...createBaseItems(),
            defineFieldItem({
                id: "bulk-tools",
                category: "appearance",
                field: {
                    kind: "button",
                    key: "do-import",
                    title: "导入",
                    label: "导入",
                    onClick: async (ctx) => {
                        await ctx.importConfigs({"modal-blur": {enabled: true, radius: 14}});
                    },
                },
            }),
            defineFieldItem({
                id: "bulk-clear",
                category: "appearance",
                field: {
                    kind: "button",
                    key: "do-clear",
                    title: "清空",
                    label: "清空",
                    onClick: async (ctx) => {
                        await ctx.clearAllConfigs();
                    },
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        const blurSwitch = panel.root!.querySelector<HTMLInputElement>('[data-psp-switch="modal-blur::enabled"]')!;
        const blurNum = panel.root!.querySelector<HTMLInputElement>('[data-psp-number="modal-blur::radius"]')!;
        expect(blurSwitch.checked).toBe(false);

        // 点击导入后，打开中的面板控件应立即同步且继续可编辑
        panel.root!.querySelector<HTMLButtonElement>('[data-psp-button="bulk-tools::do-import"]')!.click();
        await flushMicrotasks();
        expect(blurSwitch.checked).toBe(true);
        expect(blurNum.value).toBe("14");
        expect(panel.isFrozen()).toBe(false);

        // 点击清空后，打开中的面板控件应立即恢复默认值且继续可编辑
        panel.root!.querySelector<HTMLButtonElement>('[data-psp-button="bulk-clear::do-clear"]')!.click();
        await flushMicrotasks();
        expect(blurSwitch.checked).toBe(false);
        expect(blurNum.value).toBe("8");
        expect(panel.isFrozen()).toBe(false);

        // 清空后仍可正常通过面板修改配置
        blurSwitch.checked = true;
        blurSwitch.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("modal-blur").enabled).toBe(true);

        panel.dispose();
    });

    it("renders segmented control (block, row, inline header), animates thumb, handles keyboard/RTL/rollback/search/readonly", async () => {
        const {plugin} = createMemoryPlugin();
        const onChange = vi.fn();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "snippet-bar",
                category: "appearance",
                title: "代码片段切换",
                inlineControl: "density",
                isEnabled: (cfg) => cfg.density !== "compact",
                settings: [
                    {
                        kind: "segmented",
                        key: "density",
                        title: "密度",
                        layout: "row",
                        default: "compact",
                        options: [
                            {value: "compact", label: "紧凑"},
                            {value: "comfortable", label: "舒适"},
                            {value: "spacious", label: "宽松"},
                        ],
                    },
                    {
                        kind: "segmented",
                        key: "lang",
                        title: "语言页签",
                        description: "复用思源代码片段页签样式",
                        default: "css",
                        options: [
                            {value: "css", label: "CSS", icon: "iconCode"},
                            {value: "js", label: "JS"},
                        ],
                    },
                ],
            }),
            defineFieldItem({
                id: "bazaar-tab",
                category: "editor",
                field: {
                    kind: "segmented",
                    key: "section",
                    title: "集市分类",
                    default: "downloaded",
                    optionsProvider: () => [
                        {value: "downloaded", label: "已下载"},
                        {value: "plugin", label: "插件"},
                        {value: "theme", label: "主题"},
                    ],
                },
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            collapse: {mode: "collapsed", animate: false, persist: false},
            onChange,
        });
        panel.open();

        // 验证注入的样式包含滑块规则与 prefers-reduced-motion 关闭过渡
        const styleEl = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`);
        expect(styleEl?.textContent).toContain("--psp-segmented-duration");
        expect(styleEl?.textContent).toContain("siyuan-settings-panel__segmented-thumb");
        expect(styleEl?.textContent).toContain("siyuan-settings-panel__segmented--animated");
        expect(styleEl?.textContent).toContain("-webkit-tap-highlight-color: transparent;");

        // 1. 主行内联 segmented 渲染在分组主行，且初始子行处于折叠态
        const densityGroup = panel.root!.querySelector<HTMLElement>('[data-psp-segmented="snippet-bar::density"]')!;
        expect(densityGroup.getAttribute("role")).toBe("radiogroup");
        expect(densityGroup.closest(".siyuan-settings-panel__sub")).not.toBeNull();
        const langRow = panel.root!.querySelector<HTMLElement>('[data-psp-row="snippet-bar::lang"]')!;
        expect(langRow.classList.contains("siyuan-settings-panel__segmented-block")).toBe(true);
        expect(langRow.classList.contains("siyuan-settings-panel__child--collapsed")).toBe(true);

        // 模拟真实布局尺寸以验证滑块定位与切换动画类名
        const densityTrack = densityGroup.querySelector<HTMLElement>(".siyuan-settings-panel__segmented-track")!;
        const densityThumb = densityGroup.querySelector<HTMLElement>(".siyuan-settings-panel__segmented-thumb")!;
        const densityBtns = [
            ...densityGroup.querySelectorAll<HTMLButtonElement>("[data-psp-segmented-option]"),
        ];
        densityBtns.forEach((btn, idx) => {
            Object.defineProperty(btn, "offsetLeft", {configurable: true, value: idx * 80});
            Object.defineProperty(btn, "offsetTop", {configurable: true, value: 0});
            Object.defineProperty(btn, "offsetWidth", {configurable: true, value: 76});
            Object.defineProperty(btn, "offsetHeight", {configurable: true, value: 29});
        });

        // 首次同步定位（通过样式更新触发无动画定位）
        panel.updateConfig({style: {vars: {"--psp-segmented-duration": ".22s"}}});
        expect(densityTrack.dataset.pspThumbReady).toBe("1");
        expect(densityTrack.classList.contains("siyuan-settings-panel__segmented--animated")).toBe(false);
        expect(densityThumb.style.transform).toMatch(/^translate3d\(0px, 0px, 0(px)?\)$/);
        expect(densityThumb.style.width).toBe("76px");

        // 点击切换至「舒适」：触发平滑滑块动画、提交配置、且因 isEnabled 由 false->true 自动展开子行
        densityBtns[1].click();
        await flushMicrotasks();
        expect(densityTrack.classList.contains("siyuan-settings-panel__segmented--animated")).toBe(true);
        expect(densityThumb.style.transform).toMatch(/^translate3d\(80px, 0px, 0(px)?\)$/);
        expect(densityBtns[1].getAttribute("aria-checked")).toBe("true");
        expect(densityBtns[0].getAttribute("aria-checked")).toBe("false");
        expect(store.get("snippet-bar").density).toBe("comfortable");
        expect(onChange).toHaveBeenCalledWith("snippet-bar", expect.objectContaining({density: "comfortable"}));
        expect(langRow.classList.contains("siyuan-settings-panel__child--collapsed")).toBe(false);

        // 2. 键盘方向键、Home/End 与 RTL 导航
        densityBtns[1].focus();
        densityBtns[1].dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("snippet-bar").density).toBe("spacious");
        expect(densityThumb.style.transform).toMatch(/^translate3d\(160px, 0px, 0(px)?\)$/);

        densityBtns[2].dispatchEvent(new KeyboardEvent("keydown", {key: "Home", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("snippet-bar").density).toBe("compact");

        densityBtns[0].dispatchEvent(new KeyboardEvent("keydown", {key: "End", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("snippet-bar").density).toBe("spacious");

        // RTL 模式下 ArrowLeft 向下一项循环（spacious -> compact）
        document.documentElement.setAttribute("dir", "rtl");
        densityBtns[2].dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowLeft", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("snippet-bar").density).toBe("compact");
        document.documentElement.removeAttribute("dir");

        // 3. 写盘失败时自动回滚选中态
        const patchSpy = vi.spyOn(store, "patch").mockRejectedValueOnce(new Error("disk full"));
        const langGroup = panel.root!.querySelector<HTMLElement>('[data-psp-segmented="snippet-bar::lang"]')!;
        const langBtns = [...langGroup.querySelectorAll<HTMLButtonElement>("[data-psp-segmented-option]")];
        expect(langBtns[0].querySelector("svg use")?.getAttribute("xlink:href")).toBe("#iconCode");
        langBtns[1].click();
        await flushMicrotasks();
        expect(store.get("snippet-bar").lang).toBe("css");
        expect(langBtns[0].getAttribute("aria-checked")).toBe("true");
        expect(langBtns[1].getAttribute("aria-checked")).toBe("false");
        patchSpy.mockRestore();

        // 4. 全局搜索可命中动态 optionsProvider 的分段滑块选项并高亮标签文本
        const searchInput = panel.root!.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "主题";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        const bazaarRow = panel.root!.querySelector<HTMLElement>('[data-psp-row="bazaar-tab::section"]')!;
        expect(bazaarRow.classList.contains("fn__none")).toBe(false);
        expect(bazaarRow.querySelector("mark.siyuan-settings-panel__hit")?.textContent).toBe("主题");

        panel.dispose();

        // 5. 只读模式下禁用全部选项且忽略点击
        window.siyuan.config!.readonly = true;
        const readonlyPanel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        readonlyPanel.open();
        const roGroup = readonlyPanel.root!.querySelector<HTMLElement>('[data-psp-segmented="snippet-bar::lang"]')!;
        const roBtns = [...roGroup.querySelectorAll<HTMLButtonElement>("[data-psp-segmented-option]")];
        expect(roGroup.getAttribute("aria-disabled")).toBe("true");
        expect(roBtns.every((btn) => btn.disabled)).toBe(true);
        roBtns[1].click();
        await flushMicrotasks();
        expect(store.get("snippet-bar").lang).toBe("css");
        readonlyPanel.dispose();
    });

    it("renders native SiYuan slider control (child, inline header, top-level), syncs tooltip/output, handles debounce/rollback/search/readonly", async () => {
        const {plugin, files} = createMemoryPlugin();
        files.set("settings", {
            "unavailable-slider": {strength: 75},
        });
        const onChange = vi.fn();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "font-scale",
                category: "appearance",
                title: "字体与缩放",
                inlineControl: "scale",
                isEnabled: (cfg) => Number(cfg.scale) > 0,
                settings: [
                    {
                        kind: "slider",
                        key: "scale",
                        title: "缩放比例",
                        default: 0,
                        min: 0,
                        max: 200,
                        step: 10,
                        formatValue: (v) => (v === 0 ? "默认" : `${v}%`),
                    },
                    {
                        kind: "slider",
                        key: "opacity",
                        title: "不透明度",
                        description: "使用思源原生滑块调整透明度",
                        default: 90,
                        min: 20,
                        max: 100,
                        step: 5,
                        unit: "%",
                    },
                ],
            }),
            defineFieldItem({
                id: "zoom-level",
                category: "editor",
                field: {
                    kind: "slider",
                    key: "zoom",
                    title: "编辑器缩放",
                    default: 1,
                    min: 0.5,
                    max: 2,
                    step: 0.1,
                    unit: "x",
                    showValue: true,
                },
            }),
            defineFieldItem({
                id: "unavailable-slider",
                category: "editor",
                enabled: false,
                field: {
                    kind: "slider",
                    key: "strength",
                    title: "不可用强度",
                    default: 50,
                    min: 0,
                    max: 100,
                    step: 5,
                    unit: "%",
                },
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
            collapse: {mode: "collapsed", animate: false, persist: false},
            unavailable: {show: true, loadStoredConfig: true},
            editing: {debounceMs: 200},
            onChange,
        });
        panel.open();
        await flushMicrotasks();

        // 验证样式包含原生 b3-slider 布局、移动端触控高度与窄屏同行显示数值（不带 fn__flex 避免被宿主响应规则折行）
        const styleEl = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`);
        expect(styleEl?.textContent).toContain(".siyuan-settings-panel__slider-control > .b3-slider");
        expect(styleEl?.textContent).toContain(".siyuan-settings-panel__slider--show-value");
        expect(styleEl?.textContent).toContain(".siyuan-settings-panel__slider--hide-value");
        expect(styleEl?.textContent).toContain("height: 24px;");
        expect(styleEl?.textContent).toContain("flex-wrap: nowrap;");

        // 1. 主行内联 slider 复用 b3-slider 与 b3-tooltips，且自定义 formatValue 生效
        const scaleWrap = panel.root!.querySelector<HTMLElement>('[data-psp-slider-wrap="font-scale::scale"]')!;
        const scaleTooltip = scaleWrap.querySelector<HTMLElement>(".b3-tooltips.b3-tooltips__n")!;
        const scaleInput = scaleWrap.querySelector<HTMLInputElement>('input.b3-slider[type="range"]')!;
        const scaleOutput = scaleWrap.querySelector<HTMLElement>("[data-psp-slider-value]")!;
        expect(scaleWrap.classList.contains("fn__flex")).toBe(false);
        expect(scaleWrap.closest(".siyuan-settings-panel__sub")).not.toBeNull();
        expect(scaleInput.value).toBe("0");
        expect(scaleTooltip.getAttribute("aria-label")).toBe("默认");
        expect(scaleInput.getAttribute("aria-valuetext")).toBe("默认");
        expect(scaleOutput.textContent).toBe("默认");

        const opacityRow = panel.root!.querySelector<HTMLElement>('[data-psp-row="font-scale::opacity"]')!;
        expect(opacityRow.classList.contains("siyuan-settings-panel__child--collapsed")).toBe(true);

        // 点击滑块外包容器不应误触发分组折叠展开
        scaleWrap.click();
        expect(opacityRow.classList.contains("siyuan-settings-panel__child--collapsed")).toBe(true);

        // 2. 拖动 input 立即刷新提示气泡与 output；change 立即提交并因 isEnabled(0->120) 自动展开子行；指针释放后自动失焦避免气泡常驻
        scaleInput.focus();
        expect(document.activeElement).toBe(scaleInput);
        scaleInput.dispatchEvent(new MouseEvent("mousedown", {bubbles: true}));
        scaleInput.value = "120";
        scaleInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(scaleTooltip.getAttribute("aria-label")).toBe("120%");
        expect(scaleInput.getAttribute("aria-valuetext")).toBe("120%");
        expect(scaleOutput.textContent).toBe("120%");
        expect(store.get("font-scale").scale).toBe(0);

        scaleInput.dispatchEvent(new Event("change", {bubbles: true}));
        document.dispatchEvent(new MouseEvent("mouseup", {bubbles: true}));
        await flushMicrotasks();
        expect(document.activeElement).not.toBe(scaleInput);
        expect(store.get("font-scale").scale).toBe(120);
        expect(onChange).toHaveBeenCalledWith("font-scale", expect.objectContaining({scale: 120}));
        expect(opacityRow.classList.contains("siyuan-settings-panel__child--collapsed")).toBe(false);

        // 3. 子行 slider（带 unit）防抖提交与写盘失败自动回滚（含 tooltip 与 output）
        const opacityInput = panel.root!.querySelector<HTMLInputElement>('[data-psp-slider="font-scale::opacity"]')!;
        const opacityTooltip = opacityInput.closest<HTMLElement>(".b3-tooltips")!;
        const opacityOutput = opacityRow.querySelector<HTMLElement>("[data-psp-slider-value]")!;
        expect(opacityTooltip.getAttribute("aria-label")).toBe("90%");
        expect(opacityOutput.textContent).toBe("90%");

        vi.useFakeTimers();
        opacityInput.value = "65";
        opacityInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(opacityTooltip.getAttribute("aria-label")).toBe("65%");
        expect(opacityOutput.textContent).toBe("65%");
        expect(store.get("font-scale").opacity).toBe(90);
        await vi.advanceTimersByTimeAsync(220);
        expect(store.get("font-scale").opacity).toBe(65);
        vi.useRealTimers();

        const patchSpy = vi.spyOn(store, "patch").mockRejectedValueOnce(new Error("disk full"));
        opacityInput.value = "40";
        opacityInput.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("font-scale").opacity).toBe(65);
        expect(opacityInput.value).toBe("65");
        expect(opacityTooltip.getAttribute("aria-label")).toBe("65%");
        expect(opacityInput.getAttribute("aria-valuetext")).toBe("65%");
        expect(opacityOutput.textContent).toBe("65%");
        patchSpy.mockRestore();

        // 4. 独立顶层 slider（showValue: true）与不可用项懒读磁盘旧值回显
        const zoomWrap = panel.root!.querySelector<HTMLElement>('[data-psp-slider-wrap="zoom-level::zoom"]')!;
        expect(zoomWrap.classList.contains("siyuan-settings-panel__slider--show-value")).toBe(true);
        expect(zoomWrap.querySelector("[data-psp-slider-value]")?.textContent).toBe("1x");

        const unavailableInput = panel.root!.querySelector<HTMLInputElement>(
            '[data-psp-slider="unavailable-slider::strength"]',
        )!;
        expect(unavailableInput.disabled).toBe(true);
        expect(unavailableInput.value).toBe("75");
        expect(unavailableInput.closest(".b3-tooltips")?.getAttribute("aria-label")).toBe("75%");

        // 5. 全局搜索命中滑块标题并高亮
        const searchInput = panel.root!.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "编辑器缩放";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        const zoomRow = panel.root!.querySelector<HTMLElement>('[data-psp-row="zoom-level::zoom"]')!;
        expect(zoomRow.classList.contains("fn__none")).toBe(false);
        expect(zoomRow.querySelector("mark.siyuan-settings-panel__hit")?.textContent).toBe("编辑器缩放");

        panel.dispose();

        // 6. 只读模式下禁用滑块并标记 aria-disabled
        window.siyuan.config!.readonly = true;
        const readonlyPanel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        readonlyPanel.open();
        const roWrap = readonlyPanel.root!.querySelector<HTMLElement>('[data-psp-slider-wrap="font-scale::opacity"]')!;
        const roInput = roWrap.querySelector<HTMLInputElement>("[data-psp-slider]")!;
        expect(roWrap.getAttribute("aria-disabled")).toBe("true");
        expect(roInput.disabled).toBe(true);
        readonlyPanel.dispose();
    });

    it("renders rich text in descriptions and notes, supports format: 'plain', richText toggle, link clicks, and search", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "rich-demo",
                category: "appearance",
                title: "富文本展示",
                description: "支持 **粗体**、`code`、<kbd>Ctrl</kbd> 与 [在线文档](https://example.com/guide)",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: false},
                    {
                        kind: "switch",
                        key: "highlight",
                        title: "启用高亮",
                        description: "启用后高亮 ==关键项==，避免 <script>alert(1)</script> 注入",
                        default: false,
                    },
                    {
                        kind: "note",
                        key: "rich-note",
                        text: [
                            "> [!TIP] 使用提示",
                            "> 请参阅 {repo} 并检查：",
                            "- 第一条 **说明**",
                            "- 第二条 `命令`",
                        ].join("\n"),
                        values: {repo: "https://github.com/wmy2981/demo"},
                        labels: {repo: "示例仓库"},
                    },
                    {
                        kind: "note",
                        key: "plain-note",
                        format: "plain",
                        text: "**按纯文本保留**",
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        // 1. 描述行与富文本说明块均正确渲染且转义危险脚本
        const root = panel.root!;
        expect(root.querySelector(".siyuan-settings-panel__sub .b3-label__text strong")?.textContent).toBe("粗体");
        expect(root.querySelector(".siyuan-settings-panel__sub .b3-label__text kbd")?.textContent).toBe("Ctrl");
        const descLink = root.querySelector<HTMLAnchorElement>(".siyuan-settings-panel__sub .b3-label__text a")!;
        expect(descLink.href).toBe("https://example.com/guide");

        const switchRow = root.querySelector<HTMLElement>('[data-psp-row="rich-demo::highlight"]')!;
        expect(switchRow.querySelector("mark")?.textContent).toBe("关键项");
        expect(switchRow.innerHTML).not.toContain("<script>");

        const richNote = root.querySelector<HTMLElement>('[data-psp-row="rich-demo::rich-note"]')!;
        expect(richNote.querySelector('.callout[data-subtype="TIP"] .callout-title')?.textContent).toBe("使用提示");
        expect(richNote.querySelectorAll("ul li").length).toBe(2);

        const plainNote = root.querySelector<HTMLElement>('[data-psp-row="rich-demo::plain-note"]')!;
        expect(plainNote.querySelector("strong")).toBeNull();
        expect(plainNote.textContent).toContain("**按纯文本保留**");

        // 2. 点击描述中的外链会触发 open-link 而不触发分组折叠或开关切换
        const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
        descLink.click();
        expect(openSpy).toHaveBeenCalledWith("https://example.com/guide", "_blank");
        openSpy.mockRestore();

        // 3. 全局搜索跨富文本标记匹配并安全高亮，清空后无残留
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "在线文档";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(root.querySelector("mark.siyuan-settings-panel__hit")?.textContent).toBe("在线文档");
        searchInput.value = "";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(root.querySelector("mark.siyuan-settings-panel__hit")).toBeNull();

        // 4. 运行时关闭 richText 会热重排为纯文本模式
        panel.updateConfig({richText: false});
        await flushMicrotasks();
        expect(panel.root!.querySelector(".siyuan-settings-panel__sub .b3-label__text strong")).toBeNull();
        expect(panel.root!.querySelector(".siyuan-settings-panel__sub .b3-label__text")?.textContent).toContain("**粗体**");

        panel.dispose();
    });

    it("renders stepper control (editable, readonly, inline header), handles buttons/keyboard/bounds/rollback/readonly", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "badge-spacing",
                category: "appearance",
                title: "角标间距",
                inlineControl: "offset",
                isEnabled: (cfg) => Number(cfg.offset ?? 0) > 0,
                settings: [
                    {
                        kind: "stepper",
                        key: "offset",
                        title: "边距偏移",
                        default: 12,
                        min: 8,
                        max: 16,
                        step: 2,
                        unit: "px",
                    },
                    {
                        kind: "stepper",
                        key: "scale",
                        title: "倍率",
                        default: 1,
                        min: 0.5,
                        max: 2,
                        step: 0.5,
                        editable: false,
                        formatValue: (v) => `${v}x`,
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        // 1. 主行内联可编辑步进器：点击 + / - 精确步进并在边界禁用按钮
        const offsetWrap = panel.root!.querySelector<HTMLElement>('[data-psp-stepper-wrap="badge-spacing::offset"]')!;
        const offsetInput = offsetWrap.querySelector<HTMLInputElement>("[data-psp-stepper]")!;
        const decBtn = offsetWrap.querySelector<HTMLButtonElement>('[data-psp-stepper-step="-1"]')!;
        const incBtn = offsetWrap.querySelector<HTMLButtonElement>('[data-psp-stepper-step="1"]')!;
        expect(offsetInput.value).toBe("12");
        expect(decBtn.disabled).toBe(false);
        expect(incBtn.disabled).toBe(false);

        incBtn.click();
        await flushMicrotasks();
        expect(store.get("badge-spacing").offset).toBe(14);
        expect(offsetInput.value).toBe("14");

        incBtn.click();
        await flushMicrotasks();
        expect(store.get("badge-spacing").offset).toBe(16);
        expect(incBtn.disabled).toBe(true);

        // 2. 非直接编辑模式（editable: false）：支持方向键与 Home/End，并应用 formatValue
        const scaleWrap = panel.root!.querySelector<HTMLElement>('[data-psp-stepper-wrap="badge-spacing::scale"]')!;
        const scaleDisplay = scaleWrap.querySelector<HTMLElement>("[data-psp-stepper-display]")!;
        expect(scaleDisplay.textContent).toBe("1x");

        scaleDisplay.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowUp", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("badge-spacing").scale).toBe(1.5);
        expect(scaleDisplay.textContent).toBe("1.5x");

        scaleDisplay.dispatchEvent(new KeyboardEvent("keydown", {key: "Home", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("badge-spacing").scale).toBe(0.5);
        expect(scaleDisplay.textContent).toBe("0.5x");
        expect(scaleWrap.querySelector<HTMLButtonElement>('[data-psp-stepper-step="-1"]')?.disabled).toBe(true);

        // 3. 写盘失败自动回滚控件展示与边界状态
        const patchSpy = vi.spyOn(store, "patch").mockRejectedValueOnce(new Error("io error"));
        decBtn.click();
        await flushMicrotasks();
        expect(store.get("badge-spacing").offset).toBe(16);
        expect(offsetInput.value).toBe("16");
        expect(incBtn.disabled).toBe(true);
        patchSpy.mockRestore();

        panel.dispose();

        // 4. 只读模式禁用全部按钮与输入框
        window.siyuan.config!.readonly = true;
        const readonlyPanel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        readonlyPanel.open();
        const roWrap = readonlyPanel.root!.querySelector<HTMLElement>('[data-psp-stepper-wrap="badge-spacing::offset"]')!;
        expect(roWrap.getAttribute("aria-disabled")).toBe("true");
        expect(roWrap.querySelector<HTMLInputElement>("[data-psp-stepper]")?.disabled).toBe(true);
        expect(roWrap.querySelector<HTMLButtonElement>('[data-psp-stepper-step="1"]')?.disabled).toBe(true);
        readonlyPanel.dispose();
    });

    it("renders filter chips control using native .b3-chips/.b3-chip, enforces min/max, keyboard, rollback, search, and readonly", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "filter-demo",
                category: "appearance",
                title: "多选筛选",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: true},
                    {
                        kind: "chips",
                        key: "channels",
                        title: "筛选通道",
                        default: ["editor"],
                        min: 1,
                        max: 2,
                        options: [
                            {value: "editor", label: "编辑器", icon: "iconEdit"},
                            {value: "search", label: "全局搜索", icon: "iconSearch"},
                            {value: "dock", label: "停靠栏", icon: "iconDock"},
                        ],
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        const container = panel.root!.querySelector<HTMLElement>('[data-psp-chips="filter-demo::channels"]')!;
        expect(container.classList.contains("b3-chips")).toBe(true);
        const editorChip = container.querySelector<HTMLButtonElement>('[data-psp-chip-option="editor"]')!;
        const searchChip = container.querySelector<HTMLButtonElement>('[data-psp-chip-option="search"]')!;
        const dockChip = container.querySelector<HTMLButtonElement>('[data-psp-chip-option="dock"]')!;
        expect(editorChip.classList.contains("b3-chip")).toBe(true);
        expect(editorChip.classList.contains("b3-chip--primary")).toBe(true);
        expect(editorChip.classList.contains("b3-chip--hover")).toBe(false);
        expect(editorChip.classList.contains("b3-chip--pointer")).toBe(true);
        expect(editorChip.getAttribute("aria-checked")).toBe("true");

        // 1. min: 1 约束：唯一已选项处于不可点击灰态（disabled），点击保持选中
        expect(editorChip.disabled).toBe(true);
        expect(searchChip.disabled).toBe(false);
        editorChip.click();
        await flushMicrotasks();
        expect(store.get("filter-demo").channels).toEqual(["editor"]);
        expect(editorChip.getAttribute("aria-checked")).toBe("true");

        // 2. 选中第二项后解除 min 锁定，并触发 max: 2 上限将未选中的第三项置灰禁用
        searchChip.click();
        await flushMicrotasks();
        expect(store.get("filter-demo").channels).toEqual(["editor", "search"]);
        expect(searchChip.classList.contains("b3-chip--primary")).toBe(true);
        expect(editorChip.disabled).toBe(false);
        expect(searchChip.disabled).toBe(false);
        expect(dockChip.disabled).toBe(true);
        expect(dockChip.getAttribute("aria-disabled")).toBe("true");

        dockChip.click();
        await flushMicrotasks();
        expect(store.get("filter-demo").channels).toEqual(["editor", "search"]);
        expect(dockChip.getAttribute("aria-checked")).toBe("false");

        // 3. 方向键移动焦点
        editorChip.focus();
        editorChip.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true}));
        expect(document.activeElement).toBe(searchChip);

        // 4. 写盘失败自动回滚芯片状态
        const patchSpy = vi.spyOn(store, "patch").mockRejectedValueOnce(new Error("save failed"));
        searchChip.click();
        await flushMicrotasks();
        expect(store.get("filter-demo").channels).toEqual(["editor", "search"]);
        expect(searchChip.getAttribute("aria-checked")).toBe("true");
        patchSpy.mockRestore();

        // 5. 全局搜索命中芯片标签并高亮
        const searchInput = panel.root!.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "停靠栏";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(dockChip.querySelector("mark.siyuan-settings-panel__hit")?.textContent).toBe("停靠栏");

        panel.dispose();
    });

    it("allows chips with min: 0 and unlimited max to select all and clear to empty", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "unlimited-chips",
                category: "appearance",
                field: {
                    kind: "chips",
                    key: "tags",
                    title: "自由标签",
                    default: ["a"],
                    min: 0,
                    options: [
                        {value: "a", label: "A"},
                        {value: "b", label: "B"},
                        {value: "c", label: "C"},
                    ],
                },
            }),
            defineFieldItem({
                id: "default-wheel",
                category: "appearance",
                field: {
                    kind: "wheel",
                    key: "pick",
                    title: "默认高度滚筒",
                    default: "x",
                    options: [
                        {value: "x", label: "X"},
                        {value: "y", label: "Y"},
                    ],
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        const chipA = panel.root!.querySelector<HTMLButtonElement>('[data-psp-chip-option="a"]')!;
        const chipB = panel.root!.querySelector<HTMLButtonElement>('[data-psp-chip-option="b"]')!;
        const chipC = panel.root!.querySelector<HTMLButtonElement>('[data-psp-chip-option="c"]')!;

        // 选中全部三项（无数量上限）
        chipB.click();
        await flushMicrotasks();
        chipC.click();
        await flushMicrotasks();
        expect(store.get("unlimited-chips").tags).toEqual(["a", "b", "c"]);

        // 全部取消选中（min: 0 允许为空数组）
        chipA.click();
        await flushMicrotasks();
        chipB.click();
        await flushMicrotasks();
        chipC.click();
        await flushMicrotasks();
        expect(store.get("unlimited-chips").tags).toEqual([]);

        // 验证控件高度统一为 28px（滚筒默认单项、芯片、分段滑块、数值滑块、步进器）及整体样式规范统一
        const wheel = panel.root!.querySelector<HTMLElement>('[data-psp-wheel="default-wheel::pick"]')!;
        expect(wheel.dataset.pspWheelItemHeight).toBe("28");
        const styleEl = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`)!;
        const css = styleEl.textContent ?? "";
        expect(css).toContain("--psp-segmented-min-height: 24px;");
        expect(css).toContain("--psp-transition-fast: .15s cubic-bezier(.2, 0, 0, 1);");
        expect(css).toContain("--psp-transition-motion: .22s cubic-bezier(.22, 1, .36, 1);");
        expect(css).toContain("var(--psp-wheel-item-height, 28px)");
        expect(css).not.toContain("var(--psp-wheel-item-height, 32px)");
        expect(css).not.toMatch(/stepper\s*\{[^}]*height:\s*36px/);
        expect(css).toContain("border: 1px solid var(--b3-border-color);");
        expect(css).not.toMatch(/stepper\s*\{[^}]*box-shadow:\s*inset/);
        expect(css).not.toMatch(/chip\s*\{[^}]*min-height:\s*30px/);
        expect(css).not.toContain("cursor: not-allowed;");
        expect(css).not.toContain("font-size: .8125rem;");
        expect(css).not.toContain("font-size: 13px;");
        expect(css).not.toContain("font-size: .85em;");
        expect(css).not.toContain("var(--b3-border-radius-s, 3px)");
        expect(css).toContain("box-shadow: 0 0 0 1px var(--b3-border-color) inset;");
        expect(css).toContain(".siyuan-settings-panel__date[aria-disabled=\"true\"]");
        expect(css).toContain(".siyuan-settings-panel__color[aria-disabled=\"true\"]");
        expect(css).toContain(".siyuan-settings-panel__slider[aria-disabled=\"true\"]");
        expect(css).toContain(".siyuan-settings-panel__custom-block::after");
        expect(css).toContain("[data-psp-color-field]");
        expect(css).toMatch(/\.siyuan-settings-panel--mobile\s*>\s*\.layout-tab-bar\s*\{[^}]*z-index:\s*20;/);
        expect(css).toMatch(/\.siyuan-settings-panel--mobile\s*>\s*\.siyuan-settings-panel__views\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*0;[^}]*isolation:\s*isolate;/);
        expect(css).toMatch(/color-preset\s*\{[^}]*width:\s*20px;[^}]*height:\s*20px;[^}]*border-radius:\s*50%;/);
        expect(css).toMatch(/carousel-nav\s*\{[^}]*width:\s*28px;[^}]*height:\s*28px;[^}]*border-radius:\s*var\(--b3-border-radius,\s*6px\);/);

        panel.dispose();
    });

    it("renders wheel picker control, handles click/wheel/keyboard/scroll snap, rollback, search, and readonly", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "wheel-demo",
                category: "appearance",
                title: "滚筒选择演示",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: true},
                    {
                        kind: "wheel",
                        key: "interval",
                        title: "提醒周期",
                        default: "15m",
                        visibleItems: 3,
                        itemHeight: 32,
                        options: [
                            {value: "5m", label: "每 5 分钟"},
                            {value: "15m", label: "每 15 分钟"},
                            {value: "30m", label: "每 30 分钟"},
                            {value: "60m", label: "每小时"},
                        ],
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        const container = panel.root!.querySelector<HTMLElement>('[data-psp-wheel="wheel-demo::interval"]')!;
        const viewport = container.querySelector<HTMLElement>("[data-psp-wheel-viewport]")!;
        const opt15 = container.querySelector<HTMLButtonElement>('[data-psp-wheel-option="15m"]')!;
        const opt30 = container.querySelector<HTMLButtonElement>('[data-psp-wheel-option="30m"]')!;
        const opt60 = container.querySelector<HTMLButtonElement>('[data-psp-wheel-option="60m"]')!;
        expect(opt15.getAttribute("aria-selected")).toBe("true");
        expect(viewport.scrollTop).toBe(32);

        // 1. 点击选项切换选中态并落盘
        opt30.click();
        await flushMicrotasks();
        expect(store.get("wheel-demo").interval).toBe("30m");
        expect(opt30.getAttribute("aria-selected")).toBe("true");
        expect(viewport.scrollTop).toBe(64);

        // 2. 键盘方向键与 Home/End 切换
        container.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowDown", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("wheel-demo").interval).toBe("60m");
        expect(opt60.getAttribute("aria-selected")).toBe("true");

        container.dispatchEvent(new KeyboardEvent("keydown", {key: "Home", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("wheel-demo").interval).toBe("5m");

        // 3. 鼠标滚轮步进
        viewport.dispatchEvent(new WheelEvent("wheel", {deltaY: 100, bubbles: true, cancelable: true}));
        await flushMicrotasks();
        expect(store.get("wheel-demo").interval).toBe("15m");

        // 4. 写盘失败自动回滚滚筒选项
        const patchSpy = vi.spyOn(store, "patch").mockRejectedValueOnce(new Error("io fail"));
        opt60.click();
        await flushMicrotasks();
        expect(store.get("wheel-demo").interval).toBe("15m");
        expect(opt15.getAttribute("aria-selected")).toBe("true");
        patchSpy.mockRestore();

        // 5. 全局搜索命中滚筒选项文案并高亮
        const searchInput = panel.root!.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "每小时";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(opt60.querySelector("mark.siyuan-settings-panel__hit")?.textContent).toBe("每小时");

        panel.dispose();
    });

    it("renders date picker control, calls native SiYuan openDatePicker API, falls back gracefully on legacy host, and supports clear/rollback", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "schedule-demo",
                category: "appearance",
                title: "定时计划",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: true},
                    {
                        kind: "date",
                        key: "startDate",
                        title: "开始日期",
                        default: "2026-05-01",
                        mode: "date",
                        clearable: true,
                        min: "2026-01-01",
                        max: "2026-12-31",
                    },
                    {
                        kind: "date",
                        key: "defaultNoClearDate",
                        title: "默认无清空日期",
                        default: "2026-05-02",
                        mode: "date",
                    },
                    {
                        kind: "date",
                        key: "reminderTime",
                        title: "提醒时间",
                        default: "09:30",
                        mode: "time",
                        required: true,
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        const wrap = panel.root!.querySelector<HTMLElement>('[data-psp-date-wrap="schedule-demo::startDate"]')!;
        const trigger = wrap.querySelector<HTMLButtonElement>("[data-psp-date-trigger]")!;
        const clearBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-date-clear]")!;
        const textEl = wrap.querySelector<HTMLElement>("[data-psp-date-text]")!;
        expect(textEl.textContent).toBe("2026-05-01");
        expect(clearBtn.classList.contains("fn__none")).toBe(false);
        expect(trigger.classList.contains("b3-text-field")).toBe(true);
        // 未显式开启 clearable 时默认不渲染内嵌清空叉号
        const defaultNoClearWrap = panel.root!.querySelector<HTMLElement>(
            '[data-psp-date-wrap="schedule-demo::defaultNoClearDate"]',
        )!;
        expect(defaultNoClearWrap.querySelector("[data-psp-date-clear]")).toBeNull();
        const dateStyleEl = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`)!;
        expect(dateStyleEl.textContent).toContain("height: 28px;");
        expect(dateStyleEl.textContent).not.toMatch(/date-trigger\s*\{[^}]*min-height:\s*36px/);
        expect(dateStyleEl.textContent).not.toMatch(/color-trigger\s*\{[^}]*min-height:\s*36px/);

        // 1. 优先调用思源官方 openDatePicker 插件 API
        mockState.datePickerHandler = () => ({
            result: Promise.resolve({type: "confirm", value: "2026-06-15", changed: true}),
            destroy: () => undefined,
        });
        trigger.click();
        await flushMicrotasks();
        expect(mockState.datePickerCalls.length).toBe(1);
        expect(mockState.datePickerCalls[0]).toMatchObject({
            type: "date",
            value: "2026-05-01",
            min: "2026-01-01",
            max: "2026-12-31",
            ownerPlugin: plugin,
            ownerElement: trigger,
        });
        expect(store.get("schedule-demo").startDate).toBe("2026-06-15");
        expect(textEl.textContent).toBe("2026-06-15");

        // 2. 点击清空按钮立即清空并隐藏清空按钮（若清空按钮正处于聚焦态，安全回焦到触发按钮）；required 字段不渲染清空按钮
        const contentEl = panel.root!.querySelector<HTMLElement>(".b3-dialog__content")!;
        contentEl.scrollTop = 240;
        const dateMousedown = new MouseEvent("mousedown", {bubbles: true, cancelable: true});
        clearBtn.dispatchEvent(dateMousedown);
        expect(dateMousedown.defaultPrevented).toBe(true);
        clearBtn.focus();
        clearBtn.click();
        await flushMicrotasks();
        expect(store.get("schedule-demo").startDate).toBe("");
        expect(clearBtn.classList.contains("fn__none")).toBe(true);
        expect(document.activeElement).toBe(trigger);
        expect(contentEl.scrollTop).toBe(240);
        const timeWrap = panel.root!.querySelector<HTMLElement>('[data-psp-date-wrap="schedule-demo::reminderTime"]')!;
        expect(timeWrap.querySelector("[data-psp-date-clear]")).toBeNull();

        // 3. 旧版思源无 openDatePicker 时自动降级到原生对话框内 <input>
        mockState.disableNativeDatePicker = true;
        trigger.click();
        await flushMicrotasks();
        const fallbackInput = document.querySelector<HTMLInputElement>("[data-psp-date-fallback]")!;
        const fallbackConfirm = document.querySelector<HTMLButtonElement>("[data-psp-date-fb-confirm]")!;
        expect(fallbackInput).not.toBeNull();
        expect(fallbackInput.type).toBe("date");
        fallbackInput.value = "2026-07-20";
        fallbackConfirm.click();
        await flushMicrotasks();
        expect(store.get("schedule-demo").startDate).toBe("2026-07-20");
        expect(textEl.textContent).toBe("2026-07-20");

        // 4. 写盘失败自动回滚展示值
        mockState.disableNativeDatePicker = false;
        const patchSpy = vi.spyOn(store, "patch").mockRejectedValueOnce(new Error("io err"));
        clearBtn.click();
        await flushMicrotasks();
        expect(store.get("schedule-demo").startDate).toBe("2026-07-20");
        expect(textEl.textContent).toBe("2026-07-20");
        patchSpy.mockRestore();

        panel.dispose();
    });

    it("renders color picker control, calls native SiYuan openColorPicker API with live preview, supports presets/clear/fallback/rollback", async () => {
        const {plugin} = createMemoryPlugin();
        const previews: string[] = [];
        let previewEnded = 0;
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "color-demo",
                category: "appearance",
                title: "颜色定制",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: true},
                    {
                        kind: "color",
                        key: "tint",
                        title: "强调色",
                        default: "",
                        allowClear: true,
                        fallbackColor: "#3575f0",
                        presets: ["#3575f0", "#2e9e5b", "#e05252"],
                        onPreview: (hex) => previews.push(hex),
                        onPreviewEnd: () => {
                            previewEnded += 1;
                        },
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        const wrap = panel.root!.querySelector<HTMLElement>('[data-psp-color-wrap="color-demo::tint"]')!;
        const trigger = wrap.querySelector<HTMLButtonElement>("[data-psp-color-trigger]")!;
        const codeEl = wrap.querySelector<HTMLElement>("[data-psp-color-code]")!;
        const clearBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-color-clear]")!;
        const presetGreen = wrap.querySelector<HTMLButtonElement>('[data-psp-color-preset="#2e9e5b"]')!;
        expect(clearBtn.classList.contains("fn__none")).toBe(true);
        expect(trigger.classList.contains("b3-text-field")).toBe(true);

        // 1. 点击预设色板直接生效
        presetGreen.click();
        await flushMicrotasks();
        expect(store.get("color-demo").tint).toBe("#2e9e5b");
        expect(codeEl.textContent).toBe("#2e9e5b");
        expect(clearBtn.classList.contains("fn__none")).toBe(false);

        // 2. 优先调用思源官方 openColorPicker 插件 API 并触发实时预览与确认
        mockState.colorPickerHandler = (options) => {
            const onPreview = options.onPreview as ((v: {hex: string; rgb: {r: number; g: number; b: number};}) => void) | undefined;
            const onPreviewEnd = options.onPreviewEnd as (() => void) | undefined;
            onPreview?.({hex: "#8b5cf6", rgb: {r: 139, g: 92, b: 246}});
            onPreviewEnd?.();
            return {
                result: Promise.resolve({
                    type: "confirm",
                    value: {hex: "#8b5cf6", rgb: {r: 139, g: 92, b: 246}},
                    changed: true,
                }),
                destroy: () => undefined,
            };
        };
        trigger.click();
        await flushMicrotasks();
        expect(mockState.colorPickerCalls.length).toBe(1);
        expect(mockState.colorPickerCalls[0]).toMatchObject({
            value: "#2e9e5b",
            ownerPlugin: plugin,
            ownerElement: trigger,
        });
        expect(previews).toContain("#8b5cf6");
        expect(previewEnded).toBe(1);
        expect(store.get("color-demo").tint).toBe("#8b5cf6");
        expect(codeEl.textContent).toBe("#8b5cf6");

        // 3. 点击清空按钮恢复为空值（若清空按钮正处于聚焦态，安全回焦到触发按钮并保持滚动位置）
        const colorContentEl = panel.root!.querySelector<HTMLElement>(".b3-dialog__content")!;
        colorContentEl.scrollTop = 300;
        const colorMousedown = new MouseEvent("mousedown", {bubbles: true, cancelable: true});
        clearBtn.dispatchEvent(colorMousedown);
        expect(colorMousedown.defaultPrevented).toBe(true);
        clearBtn.focus();
        clearBtn.click();
        await flushMicrotasks();
        expect(store.get("color-demo").tint).toBe("");
        expect(clearBtn.classList.contains("fn__none")).toBe(true);
        expect(document.activeElement).toBe(trigger);
        expect(colorContentEl.scrollTop).toBe(300);

        // 4. 旧版思源无 openColorPicker 时自动降级到原生对话框内取色器 + HEX 输入
        mockState.disableNativeColorPicker = true;
        trigger.click();
        await flushMicrotasks();
        const fbHex = document.querySelector<HTMLInputElement>("[data-psp-color-fb-hex]")!;
        const fbConfirm = document.querySelector<HTMLButtonElement>("[data-psp-color-fb-confirm]")!;
        expect(fbHex).not.toBeNull();
        fbHex.value = "#d97706";
        fbHex.dispatchEvent(new Event("input", {bubbles: true}));
        fbConfirm.click();
        await flushMicrotasks();
        expect(store.get("color-demo").tint).toBe("#d97706");
        expect(codeEl.textContent).toBe("#d97706");

        panel.dispose();
    });

    it("renders carousel control in both display and selectable modes, supports nav/dots/keyboard/action/rollback/search", async () => {
        const {plugin} = createMemoryPlugin();
        const slideActionSpy = vi.fn();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "carousel-demo",
                category: "appearance",
                title: "轮播演示",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: true},
                    {
                        kind: "carousel",
                        key: "preset",
                        title: "样式卡片选择",
                        default: "classic",
                        loop: true,
                        slides: [
                            {value: "classic", title: "经典卡片", badge: "推荐", description: "使用 **思源默认** 视觉层级。"},
                            {value: "compact", title: "紧凑卡片", description: "适合高密度信息展示。"},
                            {value: "vivid", title: "醒目卡片", description: "强化主题强调色边框。"},
                        ],
                    },
                    {
                        kind: "carousel",
                        key: "tips",
                        title: "引导展示",
                        loop: false,
                        slides: [
                            {
                                value: "tip-1",
                                title: "第一条提示",
                                description: "支持 `富文本` 与动作按钮。",
                                action: {
                                    label: "执行动作",
                                    onClick: () => {
                                        slideActionSpy();
                                    },
                                },
                            },
                            {value: "tip-2", title: "第二条提示", description: "最后一页自动禁用下一页按钮。"},
                        ],
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        // 1. 选择型轮播：箭头、指示点、键盘与循环切换均会持久化当前卡片值
        const selectable = panel.root!.querySelector<HTMLElement>('[data-psp-carousel="carousel-demo::preset"]')!;
        const nextBtn = selectable.querySelector<HTMLButtonElement>('[data-psp-carousel-nav="1"]')!;
        const dot2 = selectable.querySelector<HTMLButtonElement>('[data-psp-carousel-dot="2"]')!;
        expect(selectable.dataset.pspCarouselIndex).toBe("0");
        expect(selectable.dataset.pspCarouselLoop).toBe("1");
        expect(selectable.querySelector(".siyuan-settings-panel__carousel-body strong")?.textContent).toBe("思源默认");

        nextBtn.click();
        await flushMicrotasks();
        expect(store.get("carousel-demo").preset).toBe("compact");
        expect(selectable.dataset.pspCarouselIndex).toBe("1");

        dot2.click();
        await flushMicrotasks();
        expect(store.get("carousel-demo").preset).toBe("vivid");
        expect(selectable.dataset.pspCarouselIndex).toBe("2");

        // 循环切换回到第一页
        selectable.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("carousel-demo").preset).toBe("classic");
        expect(selectable.dataset.pspCarouselIndex).toBe("0");

        // 2. 写盘失败自动回滚轮播位置
        const patchSpy = vi.spyOn(store, "patch").mockRejectedValueOnce(new Error("save failed"));
        nextBtn.click();
        await flushMicrotasks();
        expect(store.get("carousel-demo").preset).toBe("classic");
        expect(selectable.dataset.pspCarouselIndex).toBe("0");
        patchSpy.mockRestore();

        // 3. 展示型轮播：非循环边界禁用按钮、触发卡片动作按钮且不写入 store
        const display = panel.root!.querySelector<HTMLElement>('[data-psp-carousel="carousel-demo::tips"]')!;
        const tipPrev = display.querySelector<HTMLButtonElement>('[data-psp-carousel-nav="-1"]')!;
        const tipNext = display.querySelector<HTMLButtonElement>('[data-psp-carousel-nav="1"]')!;
        expect(tipPrev.disabled).toBe(true);
        expect(tipNext.disabled).toBe(false);
        expect(display.dataset.pspCarouselLoop).toBe("0");

        display.querySelector<HTMLButtonElement>("[data-psp-button]")!.click();
        await flushMicrotasks();
        expect(slideActionSpy).toHaveBeenCalledTimes(1);

        tipNext.click();
        await flushMicrotasks();
        expect(display.dataset.pspCarouselIndex).toBe("1");
        expect(tipNext.disabled).toBe(true);
        expect("tips" in store.get("carousel-demo")).toBe(false);

        // 4. 全局搜索命中卡片正文并高亮
        const searchInput = panel.root!.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "高密度";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(selectable.querySelector("mark.siyuan-settings-panel__hit")?.textContent).toBe("高密度");

        panel.dispose();
    });

    it("prevents carousel horizontal swipe from triggering mobile tab swipe, fires onSlideChange, and enforces native chip & mobile wheel CSS", async () => {
        mockState.frontend = "mobile";
        const {plugin} = createMemoryPlugin();
        const slideChanges: {value: string; index: number;}[] = [];
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "mobile-carousel",
                category: "appearance",
                field: {
                    kind: "carousel",
                    key: "preset",
                    title: "预设轮播",
                    default: "one",
                    slides: [
                        {value: "one", title: "第一项"},
                        {value: "two", title: "第二项"},
                    ],
                    onSlideChange: (value, index) => {
                        slideChanges.push({value, index});
                    },
                },
            }),
            defineFieldItem({
                id: "mobile-wheel",
                category: "appearance",
                field: {
                    kind: "wheel",
                    key: "pick",
                    title: "滚筒",
                    default: "a",
                    options: [{value: "a", label: "A"}, {value: "b", label: "B"}],
                },
            }),
            defineFieldItem({
                id: "second-tab-item",
                category: "editor",
                field: {kind: "switch", key: "enabled", title: "开关", default: false},
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();

        expect(panel.currentTab).toBe("appearance");
        const carousel = panel.root!.querySelector<HTMLElement>('[data-psp-carousel="mobile-carousel::preset"]')!;
        const viewport = carousel.querySelector<HTMLElement>("[data-psp-carousel-viewport]")!;

        const makeTouch = (clientX: number, clientY: number) => ({clientX, clientY}) as Touch;
        const startEv = new Event("touchstart", {bubbles: true, cancelable: true}) as unknown as TouchEvent;
        Object.defineProperty(startEv, "touches", {value: [makeTouch(220, 100)]});
        const moveEv = new Event("touchmove", {bubbles: true, cancelable: true}) as unknown as TouchEvent;
        Object.defineProperty(moveEv, "touches", {value: [makeTouch(120, 102)]});
        const endEv = new Event("touchend", {bubbles: true, cancelable: true}) as unknown as TouchEvent;
        Object.defineProperty(endEv, "changedTouches", {value: [makeTouch(120, 102)]});

        viewport.dispatchEvent(startEv);
        viewport.dispatchEvent(moveEv);
        viewport.dispatchEvent(endEv);
        await flushMicrotasks();

        // 轮播成功切到第二项并触发 onSlideChange，且父级页签未发生误切换
        expect(panel.currentTab).toBe("appearance");
        expect(carousel.dataset.pspCarouselIndex).toBe("1");
        expect(store.get("mobile-carousel").preset).toBe("two");
        expect(slideChanges).toEqual([{value: "two", index: 1}]);

        // 检查注入样式：滚筒选中项无 font-weight 加粗，移动端滚筒占满 100%，芯片与其它控件底色一致且无大阴影
        const styleEl = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`)!;
        expect(styleEl.textContent).not.toMatch(/wheel-option--active\s*\{[^}]*font-weight/);
        expect(styleEl.textContent).toContain("flex: 1 1 100%");
        expect(styleEl.textContent).toMatch(/chip\s*\{[^}]*background-color:\s*var\(--b3-theme-background\)/);
        expect(styleEl.textContent).toMatch(/chip\s*\{[^}]*border:\s*1px solid var\(--b3-border-color\)/);
        expect(styleEl.textContent).not.toMatch(/chip:hover:not\(:disabled\)\s*\{[^}]*button-shadow/);

        panel.dispose();
    });

    it("disables desktop carousel drag switching and supports display-only carousel autoplay configuration", async () => {
        vi.useFakeTimers();
        try {
            const {plugin} = createMemoryPlugin();
            const items: SettingsItemInput[] = [
                defineGroupItem({
                    id: "carousel-autoplay-demo",
                    category: "appearance",
                    title: "轮播自动播放与桌面交互",
                    settings: [
                        {
                            kind: "carousel",
                            key: "selectableAuto",
                            title: "选择型轮播",
                            default: "a",
                            autoplay: true,
                            autoplayMs: 1500,
                            slides: [
                                {value: "a", title: "A"},
                                {value: "b", title: "B"},
                            ],
                        },
                        {
                            kind: "carousel",
                            key: "displayDefaultMs",
                            title: "展示型默认间隔自动播放",
                            autoplay: true,
                            slides: [
                                {value: "s1", title: "第一张"},
                                {value: "s2", title: "第二张"},
                            ],
                        },
                        {
                            kind: "carousel",
                            key: "displayCustomMs",
                            title: "展示型自定义间隔自动播放",
                            autoplay: true,
                            autoplayMs: 1500,
                            slides: [
                                {value: "c1", title: "卡片一"},
                                {value: "c2", title: "卡片二"},
                                {value: "c3", title: "卡片三"},
                            ],
                        },
                        {
                            kind: "carousel",
                            key: "displayDisabledAuto",
                            title: "显式关闭自动播放",
                            autoplay: false,
                            autoplayMs: 1500,
                            slides: [
                                {value: "d1", title: "一"},
                                {value: "d2", title: "二"},
                            ],
                        },
                    ],
                }),
            ];

            const store = new SingleFileConfigStore(plugin as never);
            await store.load(items);

            const panel = new SettingsPanel({
                plugin: plugin as never,
                store,
                categories: baseCategories,
                items,
            });
            panel.open();

            const selectable = panel.root!.querySelector<HTMLElement>(
                '[data-psp-carousel="carousel-autoplay-demo::selectableAuto"]',
            )!;
            const displayDefault = panel.root!.querySelector<HTMLElement>(
                '[data-psp-carousel="carousel-autoplay-demo::displayDefaultMs"]',
            )!;
            const displayCustom = panel.root!.querySelector<HTMLElement>(
                '[data-psp-carousel="carousel-autoplay-demo::displayCustomMs"]',
            )!;
            const displayOff = panel.root!.querySelector<HTMLElement>(
                '[data-psp-carousel="carousel-autoplay-demo::displayDisabledAuto"]',
            )!;

            // 1. 选择型轮播与 autoplay: false 均不写入自动播放属性；autoplay: true 默认 5000ms
            expect(selectable.dataset.pspCarouselAutoplay).toBeUndefined();
            expect(displayOff.dataset.pspCarouselAutoplay).toBeUndefined();
            expect(displayDefault.dataset.pspCarouselAutoplay).toBe("5000");
            expect(displayCustom.dataset.pspCarouselAutoplay).toBe("1500");

            // 2. 桌面端禁用鼠标与触摸拖动切换
            const viewport = selectable.querySelector<HTMLElement>("[data-psp-carousel-viewport]")!;
            const dispatchMousePointer = (type: string, clientX: number, clientY: number) => {
                const ev = new Event(type, {bubbles: true, cancelable: true});
                Object.defineProperty(ev, "pointerType", {value: "mouse"});
                Object.defineProperty(ev, "pointerId", {value: 1});
                Object.defineProperty(ev, "button", {value: 0});
                Object.defineProperty(ev, "clientX", {value: clientX});
                Object.defineProperty(ev, "clientY", {value: clientY});
                viewport.dispatchEvent(ev);
            };
            dispatchMousePointer("pointerdown", 240, 100);
            dispatchMousePointer("pointermove", 120, 100);
            dispatchMousePointer("pointerup", 120, 100);
            expect(selectable.dataset.pspCarouselIndex).toBe("0");

            const makeTouch = (clientX: number, clientY: number) => ({clientX, clientY}) as Touch;
            const touchStart = new Event("touchstart", {bubbles: true, cancelable: true}) as unknown as TouchEvent;
            Object.defineProperty(touchStart, "touches", {value: [makeTouch(240, 100)]});
            const touchMove = new Event("touchmove", {bubbles: true, cancelable: true}) as unknown as TouchEvent;
            Object.defineProperty(touchMove, "touches", {value: [makeTouch(120, 100)]});
            const touchEnd = new Event("touchend", {bubbles: true, cancelable: true}) as unknown as TouchEvent;
            Object.defineProperty(touchEnd, "changedTouches", {value: [makeTouch(120, 100)]});
            viewport.dispatchEvent(touchStart);
            viewport.dispatchEvent(touchMove);
            viewport.dispatchEvent(touchEnd);
            expect(selectable.dataset.pspCarouselIndex).toBe("0");
            expect(store.get("carousel-autoplay-demo").selectableAuto).toBe("a");

            // 3. 展示型轮播按配置自动播放，悬停暂停，移出恢复；选择型与 autoplay: false 保持不动
            vi.advanceTimersByTime(1500);
            expect(displayCustom.dataset.pspCarouselIndex).toBe("1");
            expect(displayDefault.dataset.pspCarouselIndex).toBe("0");
            expect(displayOff.dataset.pspCarouselIndex).toBe("0");
            expect(selectable.dataset.pspCarouselIndex).toBe("0");

            displayCustom.dispatchEvent(new Event("mouseenter"));
            vi.advanceTimersByTime(3500);
            expect(displayCustom.dataset.pspCarouselIndex).toBe("1");
            expect(displayDefault.dataset.pspCarouselIndex).toBe("1");

            displayCustom.dispatchEvent(new Event("mouseleave"));
            vi.advanceTimersByTime(1500);
            expect(displayCustom.dataset.pspCarouselIndex).toBe("2");

            panel.dispose();
        } finally {
            vi.useRealTimers();
        }
    });
});
