import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {
    CollapseStateStore,
    defineFieldItem,
    MultiFileConfigStore,
    openExternalLink,
    openInputDialogInDocument,
    renderRichInline,
    SettingsPanel,
    SingleFileConfigStore,
    type SettingsItemInput,
} from "../src/index";
import {createPanelClasses} from "../src/panel/classes";
import {buttonRowHtml} from "../src/panel/html";
import {
    createMemoryPlugin,
    mockState,
} from "./mocks/siyuan";

const flushMicrotasks = async (): Promise<void> => {
    for (let i = 0; i < 8; i++) {
        await Promise.resolve();
    }
};

describe("code review regression tests", () => {
    it("does not duplicate delegated control listeners across refresh() and setLayout() calls", async () => {
        const {plugin} = createMemoryPlugin();
        const clicks = vi.fn();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "action-item",
                category: "general",
                field: {
                    kind: "button",
                    key: "run",
                    title: "Run",
                    label: "Run Now",
                    onClick: clicks,
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();
        await flushMicrotasks();

        panel.refresh();
        panel.setLayout("flat");
        panel.setLayout("tabs");
        panel.refresh();
        await flushMicrotasks();

        const button = panel.root!.querySelector<HTMLButtonElement>('[data-psp-button="action-item::run"]')!;
        expect(button).not.toBeNull();
        button.click();
        await flushMicrotasks();

        expect(clicks).toHaveBeenCalledTimes(1);
    });

    it("escapes button className and preserves custom className on button rows", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "btn-xss",
                category: "general",
                field: {
                    kind: "button",
                    key: "go",
                    title: "Go",
                    label: "Go",
                    className: 'custom-cls" data-injected="1',
                    onClick: () => undefined,
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();
        await flushMicrotasks();

        const row = panel.root!.querySelector<HTMLElement>('[data-psp-item="btn-xss"]')!;
        expect(row).not.toBeNull();
        expect(row.hasAttribute("data-injected")).toBe(false);
        expect(row.className).toContain("custom-cls");

        const html = buttonRowHtml(createPanelClasses("psp-test"), "k", "Title", "Label", {
            className: 'btn-extra" data-injected="1',
        });
        const holder = document.createElement("div");
        holder.innerHTML = html;
        const btn = holder.querySelector("button")!;
        expect(btn.hasAttribute("data-injected")).toBe(false);
        expect(btn.className).toContain("fn__size200");
        expect(btn.className).toContain("btn-extra");
    });

    it("reverts empty or non-finite numeric input instead of committing 0 or NaN", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "num-item",
                category: "general",
                field: {
                    kind: "number",
                    key: "count",
                    title: "Count",
                    default: 12,
                    min: 0,
                    max: 100,
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();
        await flushMicrotasks();

        const input = panel.root!.querySelector<HTMLInputElement>('input[type="number"]')!;
        expect(input.value).toBe("12");

        input.value = "";
        input.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();

        expect(store.get("num-item").count).toBe(12);
        expect(input.value).toBe("12");
    });

    it("notifies onChange listeners during clearAllConfigs and importConfigs", async () => {
        const {plugin} = createMemoryPlugin();
        const changes: {itemId: string; enabled: unknown;}[] = [];
        let done!: () => void;
        const finished = new Promise<void>((resolve) => {
            done = resolve;
        });
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "flag",
                category: "general",
                field: {kind: "switch", key: "enabled", title: "Enabled", default: false},
            }),
            defineFieldItem({
                id: "ops",
                category: "general",
                field: {
                    kind: "button",
                    key: "runImport",
                    title: "Import",
                    label: "Import",
                    onClick: async (ctx) => {
                        await ctx.importConfigs({flag: {enabled: true}});
                        await ctx.clearAllConfigs();
                        done();
                    },
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: [{id: "general", label: "General"}],
            items,
            onChange: (itemId, config) => {
                if (itemId === "flag") {
                    changes.push({itemId, enabled: config.enabled});
                }
            },
        });
        panel.open();
        await flushMicrotasks();

        panel.root!.querySelector<HTMLButtonElement>('[data-psp-button="ops::runImport"]')!.click();
        await finished;

        expect(changes).toEqual([
            {itemId: "flag", enabled: true},
            {itemId: "flag", enabled: false},
        ]);
    });

    it("drains already-queued patch before exclusive importMany starts", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "a",
                category: "general",
                field: {kind: "text", key: "val", title: "A", default: "init"},
            }),
            defineFieldItem({
                id: "b",
                category: "general",
                field: {kind: "text", key: "val", title: "B", default: "init"},
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const patchPromise = store.patch("a", {val: "patched"});
        const importPromise = store.importMany({b: {val: "imported"}});
        await Promise.all([patchPromise, importPromise]);

        expect(store.get("a").val).toBe("patched");
        expect(store.get("b").val).toBe("imported");
    });

    it("aborts MultiFileConfigStore.importMany when snapshot read fails without deleting existing files", async () => {
        const {plugin, files} = createMemoryPlugin();
        files.set("cfg-alpha", {val: "keep-me"});
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "alpha",
                category: "general",
                field: {kind: "text", key: "val", title: "Alpha", default: "init"},
            }),
        ];
        const store = new MultiFileConfigStore(plugin as never, {filePrefix: "cfg-"});
        await store.load(items);

        const origLoad = plugin.loadData;
        plugin.loadData = vi.fn(async (name: string) => {
            if (name === "cfg-alpha") {
                throw new Error("disk read failure");
            }
            return origLoad(name);
        });

        await expect(store.importMany({alpha: {val: "new"}})).rejects.toThrow("disk read failure");
        expect(files.get("cfg-alpha")).toEqual({val: "keep-me"});
    });

    it("blocks unsafe URLs in openExternalLink and neutralizes window.opener for safe links", () => {
        const emit = vi.fn();
        window.siyuan.ws.app.plugins = [{eventBus: {emit}} as never];

        openExternalLink("javascript:alert(1)");
        expect(emit).not.toHaveBeenCalled();
        expect(window.open).not.toHaveBeenCalled();

        openExternalLink("https://example.com/docs");
        expect(emit).toHaveBeenCalledWith("open-link", expect.objectContaining({href: "https://example.com/docs"}));
        expect(window.open).toHaveBeenCalledWith("https://example.com/docs", "_blank");
    });

    it("rejects prototype-polluting keys and returns shallow copies from store.get()", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "safe",
                category: "general",
                field: {kind: "text", key: "name", title: "Name", default: "orig"},
            }),
        ];
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        const imported = await store.importMany(
            JSON.parse('{"__proto__":{"polluted":true},"constructor":{"bad":1},"safe":{"name":"ok"}}'),
        );
        expect(imported.applied).toEqual(["safe"]);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();

        const copy = store.get("safe");
        copy.name = "mutated";
        expect(store.get("safe").name).toBe("ok");

        const collapseStore = new CollapseStateStore(plugin as never);
        await collapseStore.setAllCollapsed(["__proto__", "constructor", "safe"], true);
        expect(collapseStore.isCollapsed("safe")).toBe(true);
        expect(({} as Record<string, unknown>).safe).toBeUndefined();
    });

    it("closes stacked fallback dialogs topmost-first on Escape and validates textarea resize", () => {
        const foreignDoc = document.implementation.createHTMLDocument("settings-window");
        const first = openInputDialogInDocument(foreignDoc, {
            title: "First",
            value: "",
            mobileSheet: false,
            awaitConfirm: false,
            onConfirm: () => undefined,
            multiline: true,
            resize: "vertical; background: red" as never,
        });
        const second = openInputDialogInDocument(foreignDoc, {
            title: "Second",
            value: "",
            mobileSheet: false,
            awaitConfirm: false,
            onConfirm: () => undefined,
        });

        const textarea = first.element.querySelector("textarea");
        expect(textarea?.getAttribute("style")).not.toContain("background");

        foreignDoc.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
        expect(second.element.isConnected).toBe(false);
        expect(first.element.isConnected).toBe(true);

        foreignDoc.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
        expect(first.element.isConnected).toBe(false);
        expect(mockState.inputDialogCalls.length).toBe(0);
    });

    it("preserves backslashes inside inline code and handles raw private-use placeholders in renderRichInline", () => {
        const codeHtml = renderRichInline("path `C:\\*temp\\n` and \\*literal\\*");
        expect(codeHtml).toContain("<code>C:\\*temp\\n</code>");
        expect(codeHtml).toContain("*literal*");
        expect(codeHtml).not.toContain("<em>");

        const puaHtml = renderRichInline("raw \uE0000\uE001 and **bold**");
        expect(puaHtml).toContain("\uE0000\uE001");
        expect(puaHtml).toContain("<strong>bold</strong>");
    });
});
