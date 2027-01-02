/**
 * Issue #2 P1 思源生态专属控件（`entity`、`icon`、`file`）纯逻辑、DOM 交互、独立窗口安全与边界测试。
 */
import type {Plugin as SiYuanPlugin} from "siyuan";
import {describe, expect, it, vi} from "vitest";
import {BUILTIN_LOCALES} from "../src/i18n/locales/index";
import {
    BUILTIN_EMOJIS,
    classifySiYuanIcon,
    decodeSiYuanIcon,
    defineFieldItem,
    defineGroupItem,
    formatFileSize,
    isEntityMultiple,
    isFileMultiple,
    isFileObjectFormat,
    isFilePersisted,
    isPreviewableImageDataUrl,
    isSiYuanIconSymbol,
    matchesFileAccept,
    normalizeConfig,
    normalizeEntityValue,
    normalizeFileValue,
    normalizeIconValue,
    readBrowserFile,
    registerSettingsWindowBridge,
    resolveEmojiOptions,
    resolveIconColumns,
    resolveIconPreviewSize,
    scanDocumentIconSymbols,
    SettingsPanel,
    SingleFileConfigStore,
    stripDataUrlPrefix,
    stripSearchHighlights,
    stripSyExtension,
    unregisterSettingsWindowBridge,
    type FileFieldValue,
    type SettingField,
} from "../src/index";
import {createMemoryPlugin, mockState} from "./mocks/siyuan";

const flushMicrotasks = async (): Promise<void> => {
    for (let i = 0; i < 6; i++) {
        await Promise.resolve();
    }
};

const waitMs = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe("Issue #2 P1 pure logic & normalization", () => {
    it("normalizes entity single/multi values, limits, icons, and search highlight strings", () => {
        const singleField: Extract<SettingField, {kind: "entity";}> = {
            kind: "entity",
            key: "nb",
            title: "Notebook",
            entityType: "notebook",
            default: "nb-default",
            clearable: false,
        };
        expect(isEntityMultiple(singleField)).toBe(false);
        expect(normalizeEntityValue("  nb-1  ", singleField)).toEqual({value: "nb-1", valid: true});
        expect(normalizeEntityValue("", singleField)).toEqual({value: "nb-default", valid: false});
        expect(normalizeEntityValue(123, singleField)).toEqual({value: "nb-default", valid: false});

        const clearableSingle: Extract<SettingField, {kind: "entity";}> = {
            ...singleField,
            clearable: true,
        };
        expect(normalizeEntityValue("", clearableSingle)).toEqual({value: "", valid: true});

        const multiField: Extract<SettingField, {kind: "entity";}> = {
            kind: "entity",
            key: "docs",
            title: "Docs",
            entityType: "document",
            default: ["d1"],
            multiple: true,
            maxItems: 2,
        };
        expect(isEntityMultiple(multiField)).toBe(true);
        expect(normalizeEntityValue(["d1", "d1", " d2 ", "d3"], multiField)).toEqual({
            value: ["d1", "d2"],
            valid: true,
        });
        expect(normalizeEntityValue("not-array", multiField)).toEqual({
            value: ["d1"],
            valid: false,
        });

        expect(stripSearchHighlights("<mark>Project</mark> &amp; <b>Plan</b>")).toBe("Project & Plan");
        expect(stripSyExtension("20250101-abc.sy")).toBe("20250101-abc");
        expect(stripSyExtension("plain")).toBe("plain");
        expect(decodeSiYuanIcon("1f4d3")).toBe("📓");
        expect(decodeSiYuanIcon("🚀")).toBe("🚀");
        expect(decodeSiYuanIcon("")).toBe("");
        expect(classifySiYuanIcon("api/icon/getDynamicIcon?type=8&content=Hi")).toEqual({
            kind: "image",
            src: "/api/icon/getDynamicIcon?type=8&content=Hi",
        });
        expect(classifySiYuanIcon("custom/logo.png")).toEqual({
            kind: "image",
            src: "/emojis/custom/logo.png",
        });
        expect(classifySiYuanIcon("d23f3")).toEqual({kind: "none"});
        expect(classifySiYuanIcon("iconSparkles")).toEqual({kind: "symbol", symbol: "iconSparkles"});
    });

    it("scans ownerDocument icon symbols, resolves emoji sets, and normalizes icon values", () => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.innerHTML = `<symbol id="iconAlpha"></symbol><symbol id="iconBeta"></symbol><symbol id="otherSkip"></symbol>`;
        document.body.append(svg);

        expect(scanDocumentIconSymbols(document, {
            symbols: ["iconGamma", "iconAlpha"],
            excludeSymbols: ["iconBeta"],
        })).toEqual(["iconAlpha", "iconGamma"]);

        expect(scanDocumentIconSymbols(document, {
            symbols: ["iconOnly"],
            replaceScannedSymbols: true,
        })).toEqual(["iconOnly"]);

        // Detached document without SVG sprite falls back to main document by default
        const detached = document.implementation.createHTMLDocument("detached");
        expect(scanDocumentIconSymbols(detached)).toContain("iconAlpha");
        expect(scanDocumentIconSymbols(detached, {fallbackMainDocument: false})).toEqual([]);

        expect(isSiYuanIconSymbol("iconSparkles")).toBe(true);
        expect(isSiYuanIconSymbol("🚀")).toBe(false);
        expect(resolveIconColumns(2)).toBe(3);
        expect(resolveIconColumns(20)).toBe(12);
        expect(resolveIconColumns(undefined)).toBe(8);
        expect(resolveIconPreviewSize(8)).toBe(14);
        expect(resolveIconPreviewSize(64)).toBe(36);

        const emojis = resolveEmojiOptions({
            emojis: [{value: "🦊", label: "fox", keywords: ["animal"]}],
        });
        expect(emojis[0].value).toBe("🦊");
        expect(emojis.length).toBeGreaterThan(BUILTIN_EMOJIS.length);

        const replaced = resolveEmojiOptions({
            emojis: ["🦊", "🐼"],
            replaceBuiltinEmojis: true,
        });
        expect(replaced.map((e) => e.value)).toEqual(["🦊", "🐼"]);

        const siyuanOnly: Extract<SettingField, {kind: "icon";}> = {
            kind: "icon",
            key: "ic",
            title: "Icon",
            default: "iconSparkles",
            mode: "siyuan",
        };
        expect(normalizeIconValue("🚀", siyuanOnly)).toEqual({value: "iconSparkles", valid: false});
        expect(normalizeIconValue("iconSettings", siyuanOnly)).toEqual({value: "iconSettings", valid: true});
    });

    it("normalizes file values across content/object/single/multi/action modes and validates accept/size", async () => {
        const textField: Extract<SettingField, {kind: "file";}> = {
            kind: "file",
            key: "css",
            title: "CSS",
            default: "",
            readAs: "text",
        };
        expect(isFilePersisted(textField)).toBe(true);
        expect(isFileMultiple(textField)).toBe(false);
        expect(isFileObjectFormat(textField)).toBe(false);
        expect(normalizeFileValue("body {}", textField)).toEqual({value: "body {}", valid: true});
        expect(normalizeFileValue(42, textField)).toEqual({value: "", valid: false});

        const objectMultiField: Extract<SettingField, {kind: "file";}> = {
            kind: "file",
            key: "assets",
            title: "Assets",
            default: [],
            multiple: true,
            valueFormat: "object",
            maxFiles: 2,
        };
        expect(isFileMultiple(objectMultiField)).toBe(true);
        expect(isFileObjectFormat(objectMultiField)).toBe(true);
        const filesIn: FileFieldValue[] = [
            {name: "a.css", type: "text/css", size: 10, content: "a"},
            {name: "b.css", type: "text/css", size: 20, content: "b"},
            {name: "c.css", type: "text/css", size: 30, content: "c"},
        ];
        expect(normalizeFileValue(filesIn, objectMultiField)).toEqual({
            value: filesIn.slice(0, 2),
            valid: true,
        });

        const actionOnlyField: Extract<SettingField, {kind: "file";}> = {
            kind: "file",
            key: "importOnce",
            title: "Import",
            persist: false,
            readAs: "json",
        };
        expect(isFilePersisted(actionOnlyField)).toBe(false);
        expect(normalizeConfig([actionOnlyField], {importOnce: "ignored"})).toEqual({});

        expect(matchesFileAccept({name: "theme.CSS", type: "text/css"}, ".css,.json")).toBe(true);
        expect(matchesFileAccept({name: "pic.png", type: "image/png"}, "image/*")).toBe(true);
        expect(matchesFileAccept({name: "notes.md", type: "text/markdown"}, ".json,image/*")).toBe(false);

        expect(formatFileSize(512)).toBe("512 B");
        expect(formatFileSize(1536)).toBe("1.5 KB");
        expect(formatFileSize(2 * 1024 * 1024)).toBe("2 MB");
        expect(stripDataUrlPrefix("data:text/plain;base64,SGVsbG8=")).toBe("SGVsbG8=");
        expect(isPreviewableImageDataUrl("data:image/png;base64,AAAA")).toBe(true);
        expect(isPreviewableImageDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);

        const jsonFile = new File(['{"ok":true}'], "cfg.json", {type: "application/json"});
        const readJson = await readBrowserFile(jsonFile, {readAs: "json"});
        expect(readJson.content).toEqual({ok: true});
        const readB64 = await readBrowserFile(new File(["hi"], "a.txt", {type: "text/plain"}), {readAs: "base64"});
        expect(readB64.content).toBe("aGk=");
    });

    it("maintains full 23-locale parity for all P1 built-in i18n keys", () => {
        const localeCodes = Object.keys(BUILTIN_LOCALES) as Array<keyof typeof BUILTIN_LOCALES>;
        expect(localeCodes.length).toBe(23);
        const enKeys = Object.keys(BUILTIN_LOCALES.en).sort();
        for (const code of localeCodes) {
            expect(Object.keys(BUILTIN_LOCALES[code]).sort()).toEqual(enKeys);
            expect(BUILTIN_LOCALES[code]["panel.entity.placeholderNotebook"]).toBeTruthy();
            expect(BUILTIN_LOCALES[code]["panel.icon.tabSiYuan"]).toBeTruthy();
            expect(BUILTIN_LOCALES[code]["panel.file.dropHint"]).toBeTruthy();
        }
    });
});

describe("Issue #2 P1 panel controls", () => {
    it("renders entity notebook/document/tag pickers with tree expand, doc search, hydration, manual input, min/max, and clearable", async () => {
        const {plugin: rawPlugin} = createMemoryPlugin();
        const plugin = rawPlugin as unknown as SiYuanPlugin;
        mockState.fetchSyncPost.mockImplementation(async (url: unknown, data: unknown) => {
            if (url === "/api/notebook/lsNotebooks") {
                return {
                    code: 0,
                    data: {
                        notebooks: [
                            {id: "nb-open", name: "Knowledge Base", icon: "1f4da", closed: false},
                            {id: "nb-closed", name: "Archive", icon: "1f4e6", closed: true},
                            {id: "nb-hidden", name: "Secret", closed: false},
                        ],
                    },
                };
            }
            if (url === "/api/filetree/listDocsByPath") {
                const req = data as {notebook: string; path: string;};
                if (req.notebook === "nb-open" && req.path === "/") {
                    return {
                        code: 0,
                        data: {
                            files: [
                                {id: "doc-root", name: "Roadmap.sy", path: "/doc-root.sy", subFileCount: 1, icon: "1f5fa"},
                                {id: "doc-leaf", name: "Notes.sy", path: "/doc-leaf.sy", subFileCount: 0},
                            ],
                        },
                    };
                }
                if (req.notebook === "nb-open" && req.path === "/doc-root.sy") {
                    return {
                        code: 0,
                        data: {
                            files: [
                                {id: "doc-child", name: "P1 Spec.sy", path: "/doc-root/doc-child.sy", subFileCount: 0},
                            ],
                        },
                    };
                }
                return {code: 0, data: {files: []}};
            }
            if (url === "/api/search/fullTextSearchBlock") {
                return {
                    code: 0,
                    data: {
                        blocks: [
                            {
                                id: "doc-found",
                                rootID: "doc-found",
                                box: "nb-open",
                                hPath: "/Specs/Alpha",
                                fContent: "<mark>Alpha</mark> Spec",
                            },
                        ],
                    },
                };
            }
            if (url === "/api/filetree/getHPathByID") {
                const req = data as {id: string;};
                if (req.id === "doc-initial") {
                    return {code: 0, data: "/Inbox/Daily"};
                }
                return {code: 0, data: ""};
            }
            if (url === "/api/tag/getTag") {
                return {
                    code: 0,
                    data: [
                        {label: "project", count: 5, children: [{label: "project/p1", count: 2}]},
                        {label: "inbox", count: 3},
                    ],
                };
            }
            return {code: 0, data: []};
        });

        const items = [
            defineGroupItem({
                id: "entities",
                title: "SiYuan Entities",
                settings: [
                    {
                        kind: "entity",
                        key: "targetNotebook",
                        title: "Target Notebook",
                        entityType: "notebook",
                        default: "nb-open",
                        includeClosed: true,
                        excludeNotebooks: ["nb-hidden"],
                        clearable: true,
                        showId: true,
                    },
                    {
                        kind: "entity",
                        key: "templateDoc",
                        title: "Template Document",
                        entityType: "document",
                        default: "doc-initial",
                        searchDebounceMs: 0,
                        clearable: true,
                    },
                    {
                        kind: "entity",
                        key: "watchTags",
                        title: "Watch Tags",
                        entityType: "tag",
                        default: ["project"],
                        multiple: true,
                        minItems: 1,
                        maxItems: 2,
                        allowManualInput: true,
                        clearable: true,
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin);
        await store.load(items);
        const panel = new SettingsPanel({plugin, store, items, i18n: {locale: "en"}});
        panel.show();
        await flushMicrotasks();

        // Hydration resolved notebook name & doc hPath automatically
        const nbTrigger = panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-trigger="entities::targetNotebook"]')!;
        expect(nbTrigger.textContent).toContain("Knowledge Base");

        const docTrigger = panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-trigger="entities::templateDoc"]')!;
        expect(docTrigger.textContent).toContain("Daily");

        // Open notebook picker: closed notebook shown, excluded hidden
        nbTrigger.click();
        await flushMicrotasks();
        const nbModal = document.querySelector<HTMLElement>("[data-psp-entity-modal]")!;
        expect(nbModal).not.toBeNull();
        expect(nbModal.textContent).toContain("Knowledge Base");
        expect(nbModal.textContent).toContain("Archive");
        expect(nbModal.textContent).not.toContain("Secret");

        // Pick Archive notebook (single select instant commit)
        nbModal.querySelector<HTMLElement>('[data-psp-ep-pick="nb-closed"]')!.click();
        await flushMicrotasks();
        expect(store.get("entities").targetNotebook).toBe("nb-closed");
        expect(document.querySelector("[data-psp-entity-modal]")).toBeNull();

        // Clear notebook via inline clear button
        panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-clear="entities::targetNotebook"]')!.click();
        await flushMicrotasks();
        expect(store.get("entities").targetNotebook).toBe("");

        // Open document picker -> expand notebook -> expand parent doc -> search -> pick found doc
        docTrigger.click();
        await flushMicrotasks();
        const docModal = document.querySelector<HTMLElement>("[data-psp-entity-modal]")!;
        docModal.querySelector<HTMLElement>('[data-psp-ep-expand="nb-open::/"]')!.click();
        await flushMicrotasks();
        expect(docModal.textContent).toContain("Roadmap");

        docModal.querySelector<HTMLElement>('[data-psp-ep-expand="nb-open::/doc-root.sy"]')!.click();
        await flushMicrotasks();
        expect(docModal.textContent).toContain("P1 Spec");

        const docSearch = docModal.querySelector<HTMLInputElement>("[data-psp-ep-search]")!;
        docSearch.value = "Alpha";
        docSearch.dispatchEvent(new Event("input", {bubbles: true}));
        await flushMicrotasks();
        expect(docModal.textContent).toContain("Alpha Spec");
        docModal.querySelector<HTMLElement>('[data-psp-ep-pick="doc-found"]')!.click();
        await flushMicrotasks();
        expect(store.get("entities").templateDoc).toBe("doc-found");

        // Open multi-select tag picker: test manual input, maxItems=2, confirm, and minItems=1 on remove
        const tagTrigger = panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-trigger="entities::watchTags"]')!;
        tagTrigger.click();
        await flushMicrotasks();
        const tagModal = document.querySelector<HTMLElement>("[data-psp-entity-modal]")!;
        expect(tagModal.textContent).toContain("#project/p1");
        expect(tagModal.textContent).toContain("#inbox");

        // Select second tag
        tagModal.querySelector<HTMLElement>('[data-psp-ep-pick="project/p1"]')!.click();
        // Attempt third tag -> unselected row is marked aria-disabled="true" & manual add disabled at maxItems: 2
        const thirdTagRow = tagModal.querySelector<HTMLElement>('[data-psp-ep-pick="inbox"]')!;
        expect(thirdTagRow.getAttribute("aria-disabled")).toBe("true");
        expect(tagModal.querySelector<HTMLButtonElement>("[data-psp-ep-manual-add]")!.disabled).toBe(true);
        thirdTagRow.click();
        expect(tagModal.querySelector<HTMLElement>("[data-psp-ep-error]")!.textContent).toContain("2");

        // Deselect project/p1 and add manual tag
        tagModal.querySelector<HTMLElement>('[data-psp-ep-pick="project/p1"]')!.click();
        expect(tagModal.querySelector<HTMLButtonElement>("[data-psp-ep-manual-add]")!.disabled).toBe(false);
        const manualInput = tagModal.querySelector<HTMLInputElement>("[data-psp-ep-manual-input]")!;
        manualInput.value = "#custom-tag";
        tagModal.querySelector<HTMLButtonElement>("[data-psp-ep-manual-add]")!.click();
        tagModal.querySelector<HTMLButtonElement>("[data-psp-ep-confirm]")!.click();
        await flushMicrotasks();
        expect(store.get("entities").watchTags).toEqual(["project", "custom-tag"]);

        // Remove one tag inline -> ok (1 left)
        const removeFirst = panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-remove="custom-tag"]')!;
        removeFirst.click();
        await flushMicrotasks();
        expect(store.get("entities").watchTags).toEqual(["project"]);

        // Remove last tag button is disabled (grayed out) at minItems: 1
        const removeLast = panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-remove="project"]')!;
        expect(removeLast.disabled).toBe(true);
        removeLast.click();
        await flushMicrotasks();
        expect(store.get("entities").watchTags).toEqual(["project"]);

        panel.dispose();
    });

    it("renders icon/emoji picker with SVG symbol scanning, presets, tabs, search, custom input, confirmOnSelect, and validation", async () => {
        const sprite = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        sprite.innerHTML = `<symbol id="iconSparkles"></symbol><symbol id="iconSettings"></symbol><symbol id="iconRocket"></symbol>`;
        document.body.append(sprite);

        const {plugin: rawPlugin} = createMemoryPlugin();
        const plugin = rawPlugin as unknown as SiYuanPlugin;
        const items = [
            defineFieldItem({
                id: "dockIcon",
                field: {
                    kind: "icon",
                    key: "icon",
                    title: "Dock Icon",
                    default: "iconSparkles",
                    mode: "both",
                    presets: ["iconSparkles", "🚀", "✨"],
                    clearable: true,
                    allowCustom: true,
                    confirmOnSelect: true,
                    columns: 6,
                    previewSize: 20,
                    showLabelInGrid: true,
                    validate: (val) => (val === "iconForbidden" ? "Blocked icon" : null),
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin);
        await store.load(items);
        const panel = new SettingsPanel({plugin, store, items, i18n: {locale: "en"}});
        panel.show();
        await flushMicrotasks();

        // Click inline preset & verify non-duplicate display (label instead of repeating 🚀)
        const rocketPreset = panel.root!.querySelector<HTMLButtonElement>('[data-psp-icon-preset="🚀"]')!;
        rocketPreset.click();
        await flushMicrotasks();
        expect(store.get("dockIcon").icon).toBe("🚀");
        const iconCodeEl = panel.root!.querySelector<HTMLElement>('[data-psp-icon-code="dockIcon::icon"]')!;
        expect(iconCodeEl.textContent).toBe("rocket");
        expect(iconCodeEl.textContent).not.toBe("🚀");

        // Open icon modal (auto-selects emoji tab because current value is emoji!)
        panel.root!.querySelector<HTMLButtonElement>('[data-psp-icon-trigger="dockIcon::icon"]')!.click();
        await flushMicrotasks();
        const modal = document.querySelector<HTMLElement>("[data-psp-icon-modal]")!;
        expect(modal).not.toBeNull();
        expect(modal.querySelector('[data-psp-ip-tab="emoji"]')?.getAttribute("aria-selected")).toBe("true");
        expect(modal.querySelector<HTMLElement>("[data-psp-ip-preview-text]")!.textContent).toBe("rocket");
        const body = modal.querySelector<HTMLElement>("[data-psp-ip-body]")!;
        expect(body.style.getPropertyValue("--psp-icon-cols")).toBe("6");
        expect(body.style.getPropertyValue("--psp-icon-size")).toBe("20px");

        // Switch to SiYuan Icons tab, filter, pick iconSettings, confirm
        modal.querySelector<HTMLButtonElement>('[data-psp-ip-tab="siyuan"]')!.click();
        const search = modal.querySelector<HTMLInputElement>("[data-psp-ip-search]")!;
        search.value = "Set";
        search.dispatchEvent(new Event("input", {bubbles: true}));
        const tiles = modal.querySelectorAll<HTMLButtonElement>("[data-psp-ip-pick]");
        expect(tiles.length).toBe(1);
        expect(tiles[0].dataset.pspIpPick).toBe("iconSettings");

        // Reject arbitrary plain text and multiple emojis in custom input
        const customInput = modal.querySelector<HTMLInputElement>("[data-psp-ip-custom-input]")!;
        const customApply = modal.querySelector<HTMLButtonElement>("[data-psp-ip-custom-apply]")!;
        const errEl = modal.querySelector<HTMLElement>("[data-psp-ip-error]")!;
        customInput.value = "plain-text";
        customApply.click();
        expect(errEl.classList.contains("fn__none")).toBe(false);
        expect(errEl.textContent).toContain("single emoji");

        customInput.value = "🚀🔥";
        customApply.click();
        expect(errEl.classList.contains("fn__none")).toBe(false);
        expect(errEl.textContent).toContain("Only one emoji");

        // Try blocked valid symbol -> field.validate error prevents close
        customInput.value = "iconForbidden";
        customApply.click();
        modal.querySelector<HTMLButtonElement>("[data-psp-ip-confirm]")!.click();
        expect(errEl.textContent).toBe("Blocked icon");

        // Pick valid iconSettings & confirm
        tiles[0].click();
        modal.querySelector<HTMLButtonElement>("[data-psp-ip-confirm]")!.click();
        await flushMicrotasks();
        expect(store.get("dockIcon").icon).toBe("iconSettings");
        expect(document.querySelector("[data-psp-icon-modal]")).toBeNull();

        // Clear via inline clear button
        panel.root!.querySelector<HTMLButtonElement>('[data-psp-icon-clear="dockIcon::icon"]')!.click();
        await flushMicrotasks();
        expect(store.get("dockIcon").icon).toBe("");

        panel.dispose();
    });

    it("loads full SiYuan host window.siyuan.emojis (including custom images and localized labels)", async () => {
        const win = window as unknown as {siyuan?: Record<string, unknown>;};
        const prevSiyuan = win.siyuan;
        win.siyuan = {
            ...(prevSiyuan ?? {}),
            config: {lang: "zh_CN"},
            emojis: [
                {
                    id: "custom",
                    title: "Custom",
                    title_zh_cn: "自定义表情",
                    items: [
                        {unicode: "cat.png", description: "cat", description_zh_cn: "小猫", keywords: "cat meow"},
                    ],
                },
                {
                    id: "people",
                    title: "Smileys & Emotion",
                    title_zh_cn: "表情与情感",
                    items: [
                        {unicode: "1f600", description: "grinning face", description_zh_cn: "笑脸", keywords: "smile happy"},
                        {unicode: "1f680", description: "rocket", description_zh_cn: "火箭", keywords: "rocket ship"},
                    ],
                },
            ],
        };
        try {
            const {plugin: rawPlugin} = createMemoryPlugin();
            const plugin = rawPlugin as unknown as SiYuanPlugin;
            const items = [
                defineFieldItem({
                    id: "hostEmoji",
                    field: {
                        kind: "icon",
                        key: "icon",
                        title: "Host Emoji",
                        default: "🚀",
                        mode: "emoji",
                    },
                }),
            ];
            const store = new SingleFileConfigStore(plugin);
            await store.load(items);
            const panel = new SettingsPanel({plugin, store, items, i18n: {locale: "zh-CN"}});
            panel.show();
            await flushMicrotasks();

            // Trigger displays localized Chinese label "火箭" instead of duplicate "🚀"
            expect(panel.root!.querySelector<HTMLElement>('[data-psp-icon-code="hostEmoji::icon"]')!.textContent).toBe("火箭");

            panel.root!.querySelector<HTMLButtonElement>('[data-psp-icon-trigger="hostEmoji::icon"]')!.click();
            await flushMicrotasks();
            const modal = document.querySelector<HTMLElement>("[data-psp-icon-modal]")!;
            expect(modal.textContent).toContain("自定义表情");
            expect(modal.textContent).toContain("表情与情感");
            expect(modal.querySelector<HTMLImageElement>('img[src="/emojis/cat.png"]')).not.toBeNull();
            expect(modal.querySelector<HTMLButtonElement>('[data-psp-ip-pick="😀"]')).not.toBeNull();

            // Selecting custom image emoji saves "cat.png" and renders <img>
            modal.querySelector<HTMLButtonElement>('[data-psp-ip-pick="cat.png"]')!.click();
            await flushMicrotasks();
            expect(store.get("hostEmoji").icon).toBe("cat.png");
            expect(panel.root!.querySelector<HTMLImageElement>('[data-psp-icon-preview="hostEmoji::icon"] img[src="/emojis/cat.png"]')).not.toBeNull();

            panel.dispose();
        } finally {
            win.siyuan = prevSiyuan;
        }
    });

    it("renders file controls for text/object/multi/action modes, drag-drop, accept/size/json validation, copy, download, and clear", async () => {
        const onImportSpy = vi.fn();
        const {plugin: rawPlugin} = createMemoryPlugin();
        const plugin = rawPlugin as unknown as SiYuanPlugin;
        const items = [
            defineGroupItem({
                id: "files",
                title: "Local Files",
                settings: [
                    {
                        kind: "file",
                        key: "customCss",
                        title: "Custom CSS",
                        default: "",
                        accept: ".css,text/css",
                        readAs: "text",
                        maxSizeBytes: 64,
                        copyable: true,
                        downloadable: true,
                        clearable: true,
                    },
                    {
                        kind: "file",
                        key: "templates",
                        title: "Templates",
                        default: [],
                        multiple: true,
                        valueFormat: "object",
                        readAs: "text",
                        dragDrop: true,
                        maxFiles: 2,
                        clearable: true,
                        showPreview: true,
                        previewMaxLength: 40,
                    },
                    {
                        kind: "file",
                        key: "importJson",
                        title: "Import Config JSON",
                        persist: false,
                        accept: ".json,application/json",
                        readAs: "json",
                        onSelect: (payloads) => {
                            onImportSpy(payloads.map((p) => ({name: p.name, content: p.content})));
                        },
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin);
        await store.load(items);
        const panel = new SettingsPanel({plugin, store, items, i18n: {locale: "en"}});
        panel.show();
        await flushMicrotasks();

        const setInputFiles = (input: HTMLInputElement, files: File[]): void => {
            Object.defineProperty(input, "files", {
                configurable: true,
                value: files,
            });
            input.dispatchEvent(new Event("change", {bubbles: true}));
        };

        // 1. Single CSS file: reject wrong type, reject oversized, accept valid
        const cssInput = panel.root!.querySelector<HTMLInputElement>('[data-psp-file-input="files::customCss"]')!;
        setInputFiles(cssInput, [new File(["hi"], "bad.txt", {type: "text/plain"})]);
        await waitMs(20);
        const cssErr = panel.root!.querySelector<HTMLElement>('[data-psp-field-error="files::customCss"]')!;
        expect(cssErr.textContent).toBe("Unsupported file type");
        expect(store.get("files").customCss).toBe("");

        setInputFiles(cssInput, [new File(["x".repeat(100)], "big.css", {type: "text/css"})]);
        await waitMs(20);
        expect(cssErr.textContent).toContain("64 B");

        setInputFiles(cssInput, [new File(["body { color: red; }"], "ok.css", {type: "text/css"})]);
        await waitMs(30);
        expect(cssErr.classList.contains("fn__none")).toBe(true);
        expect(store.get("files").customCss).toBe("body { color: red; }");

        // Clear CSS file
        panel.root!.querySelector<HTMLButtonElement>('[data-psp-file-clear="files::customCss"]')!.click();
        await flushMicrotasks();
        expect(store.get("files").customCss).toBe("");

        // 2. Multi-file object dropzone: drop 2 files -> persisted, remove 1 -> updated
        const dropzone = panel.root!.querySelector<HTMLElement>('[data-psp-file-dropzone="files::templates"]')!;
        const dropEvent = new Event("drop", {bubbles: true, cancelable: true}) as DragEvent;
        Object.defineProperty(dropEvent, "dataTransfer", {
            value: {
                files: [
                    new File(["# Template A"], "a.md", {type: "text/markdown"}),
                    new File(["# Template B"], "b.md", {type: "text/markdown"}),
                ],
            },
        });
        dropzone.dispatchEvent(dropEvent);
        await waitMs(40);
        const savedTemplates = store.get("files").templates as FileFieldValue[];
        expect(savedTemplates).toHaveLength(2);
        expect(savedTemplates[0]).toMatchObject({name: "a.md", content: "# Template A"});
        expect(panel.root!.querySelectorAll('[data-psp-file-list="files::templates"] [data-psp-file-item]').length).toBe(2);

        // Remove first template item
        panel.root!.querySelector<HTMLButtonElement>('[data-psp-file-remove="files::templates"][data-psp-file-index="0"]')!.click();
        await flushMicrotasks();
        expect((store.get("files").templates as FileFieldValue[]).map((f) => f.name)).toEqual(["b.md"]);

        // 3. Action-only JSON importer: invalid JSON -> inline error; valid JSON -> calls onSelect without persisting
        const jsonInput = panel.root!.querySelector<HTMLInputElement>('[data-psp-file-input="files::importJson"]')!;
        setInputFiles(jsonInput, [new File(["{broken"], "bad.json", {type: "application/json"})]);
        await waitMs(30);
        expect(panel.root!.querySelector<HTMLElement>('[data-psp-field-error="files::importJson"]')!.textContent).toBe("Invalid JSON");
        expect(onImportSpy).not.toHaveBeenCalled();

        setInputFiles(jsonInput, [new File(['{"theme":"dark"}'], "cfg.json", {type: "application/json"})]);
        await waitMs(30);
        expect(onImportSpy).toHaveBeenCalledWith([{name: "cfg.json", content: {theme: "dark"}}]);
        expect("importJson" in store.get("files")).toBe(false);

        panel.dispose();
    });

    it("supports custom entity loader, detached window ownerDocument isolation, and global search indexing", async () => {
        const detachedDoc = document.implementation.createHTMLDocument("detached-settings");
        mockState.settingWindowDocument = detachedDoc;

        const {plugin: rawPlugin} = createMemoryPlugin();
        const plugin = rawPlugin as unknown as SiYuanPlugin;
        const items = [
            defineGroupItem({
                id: "eco",
                title: "Ecosystem",
                settings: [
                    {
                        kind: "entity",
                        key: "customNb",
                        title: "Workspace Target",
                        entityType: "notebook",
                        default: "",
                        placeholder: "Pick Custom Space",
                        loader: async () => [{id: "nb-custom", label: "Custom Space"}],
                    },
                    {
                        kind: "file",
                        key: "tpl",
                        title: "Template Upload",
                        default: "",
                        buttonLabel: "Load Snippet",
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin);
        await store.load(items);
        const panel = new SettingsPanel({plugin, store, items, i18n: {locale: "en"}});
        panel.show();
        await flushMicrotasks();

        // Global search indexes entity placeholder & file buttonLabel
        const searchInput = detachedDoc.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "Load Snippet";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        await flushMicrotasks();
        const row = detachedDoc.querySelector<HTMLElement>('[data-psp-row="eco::tpl"]')!;
        expect(row.classList.contains("fn__none")).toBe(false);

        // Opening entity picker in detached window mounts modal in detachedDoc, NOT main document!
        detachedDoc.querySelector<HTMLButtonElement>('[data-psp-entity-trigger="eco::customNb"]')!.click();
        await flushMicrotasks();
        const modalInDetached = detachedDoc.querySelector<HTMLElement>("[data-psp-entity-modal]");
        expect(modalInDetached).not.toBeNull();
        expect(document.querySelector("[data-psp-entity-modal]")).toBeNull();
        expect(modalInDetached!.textContent).toContain("Custom Space");

        modalInDetached!.querySelector<HTMLElement>('[data-psp-ep-pick="nb-custom"]')!.click();
        await flushMicrotasks();
        expect(store.get("eco").customNb).toBe("nb-custom");

        panel.dispose();
    });

    it("uses custom checkmark SVG instead of #iconCheck while keeping other icons on SiYuan host SVGs, scopes picker modal icons, and uses mobile sheet API with Dialog fallback", async () => {
        mockState.frontend = "mobile";
        registerSettingsWindowBridge();
        try {
            const {plugin: rawPlugin} = createMemoryPlugin();
            const plugin = rawPlugin as unknown as SiYuanPlugin;
            mockState.fetchSyncPost.mockImplementation(async (url: unknown) => {
                if (url === "/api/notebook/lsNotebooks") {
                    return {
                        code: 0,
                        data: {
                            notebooks: [
                                {id: "nb-dyn", name: "Dynamic", icon: "api/icon/getDynamicIcon?type=8&content=D", closed: false},
                                {id: "nb-bad", name: "Fallback", icon: "d23f3", closed: false},
                            ],
                        },
                    };
                }
                return {code: 0, data: []};
            });

            const items = [
                defineGroupItem({
                    id: "visual",
                    title: "Visual",
                    settings: [
                        {kind: "password", key: "pwd", title: "Secret", default: "abc"},
                        {kind: "chips", key: "ch", title: "Chips", default: ["a"], options: [{value: "a", label: "A"}]},
                        {kind: "combobox", key: "cb", title: "Combo", default: "x", options: [{value: "x", label: "X"}]},
                        {kind: "entity", key: "nb", title: "Notebook", entityType: "notebook", multiple: true, default: ["nb-dyn"], clearable: true},
                        {kind: "icon", key: "ic", title: "Icon", default: "iconSparkles", clearable: true},
                    ],
                }),
            ];
            const store = new SingleFileConfigStore(plugin);
            await store.load(items);
            const panel = new SettingsPanel({plugin, store, items, i18n: {locale: "en"}});
            panel.show();
            await flushMicrotasks();

            // Main panel opened via official mobile sheet API
            expect(mockState.mobileSheetCalls.length).toBeGreaterThanOrEqual(1);

            // Project custom checkmark SVG replaces #iconCheck; all other icons stay on SiYuan host symbols
            const CHECK_PATH_D = "M3.2 8.4L6.5 11.6L12.8 4.8";
            const css = document.getElementById(`${panel.classes.root}-css-${panel.scopeId}`)?.textContent ?? "";
            expect(css).not.toContain("data:image/svg+xml");
            expect(css).toContain(`[data-psp-modal-scope="${panel.scopeId}"] .${panel.classes.inputActionBtn}`);
            expect(css).toContain(`[data-psp-modal-scope="${panel.scopeId}"] .${panel.classes.comboboxOptionCheck}`);
            expect(css).toMatch(/icon-preset\s*\{[^}]*width:\s*28px;[^}]*height:\s*28px;[^}]*border-radius:\s*var\(--b3-border-radius,\s*6px\);/);
            expect(css).toMatch(/b3-dialog__body:has\(>\s*\.[^)]*picker-modal\)\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*overflow:\s*hidden;/);
            expect(css).toMatch(/picker-body\s*\{[^}]*flex:\s*1 1 auto;[^}]*overflow-y:\s*auto;/);
            const inlineShapes = Array.from(panel.root!.querySelectorAll("svg path, svg circle, svg rect, svg line"));
            expect(inlineShapes.length).toBeGreaterThanOrEqual(1);
            expect(inlineShapes.every((el) => el.tagName.toLowerCase() === "path" && el.getAttribute("d") === CHECK_PATH_D)).toBe(true);
            expect(panel.root!.innerHTML).toContain('xlink:href="#iconEye"');
            expect(panel.root!.innerHTML).toContain('xlink:href="#iconCopy"');
            expect(panel.root!.innerHTML).not.toContain('xlink:href="#iconCheck"');

            // Combobox selected option renders the custom checkmark SVG
            panel.root!.querySelector<HTMLButtonElement>('[data-psp-combobox-trigger="visual::cb"]')!.click();
            await flushMicrotasks();
            const comboSheet = document.querySelector<HTMLElement>('[data-psp-combobox-modal="visual::cb"]')!;
            const comboCheck = comboSheet.querySelector<SVGPathElement>(`.${panel.classes.comboboxOptionCheck} svg path`);
            expect(comboCheck?.getAttribute("d")).toBe(CHECK_PATH_D);
            expect(comboSheet.innerHTML).not.toContain('xlink:href="#iconCheck"');
            comboSheet.querySelector<HTMLButtonElement>('[data-psp-combobox-option="x"]')!.click();
            await flushMicrotasks();

            // Entity dynamic icon renders as <img> (not raw text), invalid icon falls back to host SVG,
            // and multi-select entity checkmark uses the custom checkmark SVG
            const prevSheetCount = mockState.mobileSheetCalls.length;
            panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-trigger="visual::nb"]')!.click();
            await flushMicrotasks();
            expect(mockState.mobileSheetCalls.length).toBe(prevSheetCount + 1);
            const entityModal = document.querySelector<HTMLElement>("[data-psp-entity-modal]")!;
            expect(entityModal.getAttribute("data-psp-modal-scope")).toBe(panel.scopeId);
            expect(document.activeElement).not.toBe(entityModal.querySelector("[data-psp-ep-search]"));
            const entityCheck = entityModal.querySelector<SVGPathElement>(`.${panel.classes.comboboxOptionCheck} svg path`);
            expect(entityCheck?.getAttribute("d")).toBe(CHECK_PATH_D);
            expect(entityModal.innerHTML).not.toContain('xlink:href="#iconCheck"');
            const dynImg = entityModal.querySelector<HTMLImageElement>('img[src="/api/icon/getDynamicIcon?type=8&content=D"]');
            expect(dynImg).not.toBeNull();
            expect(entityModal.textContent).not.toContain("api/icon/getDynamicIcon");
            expect(entityModal.textContent).not.toContain("d23f3");

            // Fallback to Dialog when mobile sheet API is unavailable
            mockState.disableMobileSheet = true;
            const prevDialogCount = mockState.dialogCalls.length;
            panel.root!.querySelector<HTMLButtonElement>('[data-psp-icon-trigger="visual::ic"]')!.click();
            await flushMicrotasks();
            expect(mockState.dialogCalls.length).toBe(prevDialogCount + 1);
            const iconModal = document.querySelector<HTMLElement>("[data-psp-icon-modal]")!;
            expect(iconModal).not.toBeNull();
            expect(document.activeElement).not.toBe(iconModal.querySelector("[data-psp-ip-search]"));

            panel.dispose();
        } finally {
            unregisterSettingsWindowBridge();
        }
    });

    it("preserves entity list without collapsing on refresh and follows SiYuan useSVGDefaultIcon setting", async () => {
        const win = window as unknown as {siyuan?: Record<string, unknown>;};
        const prevSiyuan = win.siyuan;
        win.siyuan = {
            ...(prevSiyuan ?? {}),
            config: {fileTree: {useSVGDefaultIcon: false}},
            storage: {"local-images": {note: "1f5c3", folder: "1f4d1", file: "1f4c4"}},
        };
        try {
            let resolveRefresh!: (val: {code: number; data: {notebooks: Array<{id: string; name: string; icon: string; closed: boolean;}>;};}) => void;
            let callCount = 0;
            const {plugin: rawPlugin} = createMemoryPlugin();
            mockState.fetchSyncPost.mockImplementation(async (url: unknown) => {
                if (url === "/api/notebook/lsNotebooks") {
                    callCount++;
                    if (callCount === 1) {
                        return {code: 0, data: {notebooks: [{id: "nb-1", name: "Daily", icon: "", closed: false}]}};
                    }
                    return await new Promise((resolve) => {
                        resolveRefresh = resolve;
                    });
                }
                if (url === "/api/filetree/listDocsByPath") {
                    return {
                        code: 0,
                        data: {
                            files: [
                                {id: "doc-parent", name: "Folder.sy", path: "/doc-parent.sy", icon: "", subFileCount: 2},
                                {id: "doc-leaf", name: "Leaf.sy", path: "/doc-leaf.sy", icon: "", subFileCount: 0},
                            ],
                        },
                    };
                }
                return {code: 0, data: []};
            });
            const plugin = rawPlugin as unknown as SiYuanPlugin;
            const items = [
                defineFieldItem({
                    id: "docPick",
                    field: {
                        kind: "entity",
                        key: "doc",
                        title: "Target Doc",
                        entityType: "document",
                        default: "",
                    },
                }),
            ];
            const store = new SingleFileConfigStore(plugin);
            await store.load(items);
            const panel = new SettingsPanel({plugin, store, items, i18n: {locale: "en"}});
            panel.show();
            await flushMicrotasks();

            // Trigger shows default emoji 📄 when useSVGDefaultIcon === false
            expect(panel.root!.querySelector('[data-psp-entity-trigger="docPick::doc"]')!.textContent).toContain("📄");

            // Open modal and expand notebook to inspect folder/file default emojis
            panel.root!.querySelector<HTMLButtonElement>('[data-psp-entity-trigger="docPick::doc"]')!.click();
            await flushMicrotasks();
            const modal = document.querySelector<HTMLElement>("[data-psp-entity-modal]")!;
            const body = modal.querySelector<HTMLElement>("[data-psp-ep-body]")!;
            expect(body.textContent).toContain("🗃");
            modal.querySelector<HTMLButtonElement>('[data-psp-ep-expand="nb-1::/"]')!.click();
            await flushMicrotasks();
            expect(body.textContent).toContain("📑");
            expect(body.textContent).toContain("📄");

            // Click refresh: list stays rendered (no collapse to loading placeholder) while data-psp-loading="1"
            const refreshBtn = modal.querySelector<HTMLButtonElement>("[data-psp-ep-refresh]")!;
            refreshBtn.click();
            expect(body.getAttribute("data-psp-loading")).toBe("1");
            expect(refreshBtn.disabled).toBe(true);
            expect(body.textContent).toContain("Daily");

            // Resolve refresh -> smoothly updates and clears loading state
            resolveRefresh({code: 0, data: {notebooks: [{id: "nb-1", name: "Daily Updated", icon: "", closed: false}]}});
            await flushMicrotasks();
            expect(body.getAttribute("data-psp-loading")).toBeNull();
            expect(refreshBtn.disabled).toBe(false);
            expect(body.textContent).toContain("Daily Updated");

            // Switch to useSVGDefaultIcon = true -> uses SVG <use> icons
            win.siyuan = {
                ...(prevSiyuan ?? {}),
                config: {fileTree: {useSVGDefaultIcon: true}},
            };
            panel.dispose();
            const panelSvg = new SettingsPanel({plugin, store, items, i18n: {locale: "en"}});
            panelSvg.show();
            await flushMicrotasks();
            expect(panelSvg.root!.querySelector('[data-psp-entity-trigger="docPick::doc"] svg use')?.getAttribute("xlink:href")).toBe("#iconFile");
            panelSvg.dispose();
        } finally {
            win.siyuan = prevSiyuan;
        }
    });
});
