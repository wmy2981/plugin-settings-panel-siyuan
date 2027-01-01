import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {
    BUILTIN_LOCALES,
    compareVersion,
    currentFrontends,
    fieldOf,
    highlightSegments,
    hostRangeProblem,
    matchField,
    matchIndex,
    normalizeItem,
    openExternalLink,
    openSheetDialog,
    parseQuery,
    parseVersion,
    preheatDialogLayer,
    registerWindowShowMessage,
    resolveBuiltinLocale,
    showMessageInDocument,
    showSheetConfirm,
    supportsCurrentFrontend,
    TextResolver,
    unavailableReasons,
    unregisterWindowShowMessage,
    withoutMobileInputFocus,
} from "../src/index";
import {
    browserUserAgent,
    createMemoryPlugin,
    electronDesktopUserAgent,
    mobileAppUserAgent,
    mockState,
} from "./mocks/siyuan";

describe("version comparison and range checks", () => {
    it("orders prerelease identifiers correctly (alpha < beta < rc < stable)", () => {
        const ordered = [
            "3.8.6-alpha.1",
            "3.8.6-alpha.2",
            "3.8.6-alpha.10",
            "3.8.6-beta.1",
            "3.8.6-rc.1",
            "3.8.6",
            "3.8.7",
        ].map((v) => parseVersion(v)!);

        for (let i = 0; i < ordered.length - 1; i += 1) {
            expect(compareVersion(ordered[i], ordered[i + 1])).toBeLessThan(0);
            expect(compareVersion(ordered[i + 1], ordered[i])).toBeGreaterThan(0);
        }
        expect(parseVersion("not-a-version")).toBeUndefined();
    });

    it("detects minAppVersion and maxAppVersion violations", () => {
        window.siyuan.config!.system.kernelVersion = "3.8.7";
        expect(hostRangeProblem({id: "a", minAppVersion: "3.8.7", maxAppVersion: "3.8.7"})).toBeUndefined();
        expect(hostRangeProblem({id: "a", minAppVersion: "3.8.8"})).toBe("minAppVersion");
        expect(hostRangeProblem({id: "a", maxAppVersion: "3.8.6"})).toBe("maxAppVersion");
    });
});

describe("frontend detection and mobile focus guard", () => {
    it("distinguishes electron-desktop, browser desktop, and mobile", () => {
        mockState.frontend = "desktop";
        mockState.userAgent = electronDesktopUserAgent;
        expect(currentFrontends()).toEqual(["desktop", "electron-desktop"]);
        expect(supportsCurrentFrontend({frontends: ["electron-desktop"]})).toBe(true);
        expect(supportsCurrentFrontend({frontends: []})).toBe(false);

        mockState.userAgent = browserUserAgent;
        expect(currentFrontends()).toEqual(["desktop"]);
        expect(supportsCurrentFrontend({frontends: ["electron-desktop"]})).toBe(false);
        expect(supportsCurrentFrontend({frontends: ["desktop"]})).toBe(true);

        mockState.frontend = "mobile";
        mockState.userAgent = mobileAppUserAgent;
        expect(currentFrontends()).toEqual(["mobile"]);
        expect(supportsCurrentFrontend({frontends: ["mobile"]})).toBe(true);
    });

    it("suppresses input focus during synchronous mobile open while allowing non-input focus", () => {
        mockState.frontend = "mobile";
        const input = document.createElement("input");
        const box = document.createElement("div");
        box.tabIndex = -1;
        document.body.append(input, box);

        withoutMobileInputFocus(() => {
            input.focus();
            expect(document.activeElement).not.toBe(input);
            box.focus();
            expect(document.activeElement).toBe(box);
        });
        input.focus();
        expect(document.activeElement).toBe(input);
    });
});

describe("availability evaluation", () => {
    it("returns all matching reasons in deterministic order including custom reasons", () => {
        mockState.frontend = "desktop";
        window.siyuan.config!.system.kernelVersion = "3.8.5";
        const item = normalizeItem({
            id: "multi",
            title: "Multi",
            enabled: false,
            frontends: ["mobile"],
            minAppVersion: "3.9.0",
            unavailableReason: () => ["Requires sync", "Requires Pro"],
            settings: [],
        });
        expect(unavailableReasons(item)).toEqual([
            {kind: "disabled"},
            {kind: "frontend"},
            {kind: "minAppVersion"},
            {kind: "custom", message: "Requires sync"},
            {kind: "custom", message: "Requires Pro"},
        ]);
    });
});

describe("search pure engine", () => {
    it("matches multi-keyword queries within a single multi-locale field and merges highlights", () => {
        expect(parseQuery("  Blur\u3000半径  ")).toEqual(["blur", "半径"]);
        const field = fieldOf("Modal 遮罩模糊", "Modal Mask Blur", "Modal 遮罩模糊");
        expect(field).toEqual(["Modal 遮罩模糊", "Modal Mask Blur"]);
        expect(matchField(field, ["blur", "遮罩"])).toBe(true);
        // 跨语言边界不能拼出假命中
        expect(matchField(field, ["模糊modal"])).toBe(false);

        const hits = matchIndex(
            {
                categories: {appearance: fieldOf("外观", "Appearance")},
                items: [{id: "blur", fields: [field]}],
            },
            ["appear"],
        );
        expect(hits.categories.has("appearance")).toBe(true);
        expect(hits.items.size).toBe(0);

        expect(highlightSegments("Image compression", ["ima", "image", "comp"])).toEqual([
            {text: "Image", hit: true},
            {text: " ", hit: false},
            {text: "comp", hit: true},
            {text: "ression", hit: false},
        ]);
    });
});

describe("i18n and 23 built-in locales", () => {
    it("bundles all 23 locales and resolves locale codes with overrides and plain text passthrough", () => {
        expect(Object.keys(BUILTIN_LOCALES).length).toBe(23);
        expect(resolveBuiltinLocale("zh_CN")).toBe("zh-CN");
        expect(resolveBuiltinLocale("zh_CHT")).toBe("zh-TW");
        expect(resolveBuiltinLocale("zh-Hant")).toBe("zh-TW");
        expect(resolveBuiltinLocale("pt_PT")).toBe("pt-BR");
        expect(resolveBuiltinLocale("ja_JP")).toBe("ja");
        expect(resolveBuiltinLocale("xx-UNKNOWN")).toBe("en");

        const {plugin} = createMemoryPlugin({i18n: {"my.key": "Plugin Text"}});
        const resolver = new TextResolver(plugin as never, {
            locale: "zh-CN",
            messages: {"panel.search.placeholder": "自定义搜索..."},
        });
        expect(resolver.t("panel.search.placeholder")).toBe("自定义搜索...");
        expect(resolver.t("panel.search.empty")).toBe("无结果");
        expect(resolver.t("my.key")).toBe("Plugin Text");
        expect(resolver.t("纯文本标题")).toBe("纯文本标题");
    });
});

describe("auxiliary host utilities", () => {
    it("emits open-link before calling window.open and respects preventDefault veto", () => {
        const vetoEmit = vi.fn(() => false);
        window.siyuan.ws.app.plugins = [{eventBus: {emit: vetoEmit}}] as never;
        openExternalLink("https://example.com");
        expect(vetoEmit).toHaveBeenCalledTimes(1);
        expect(window.open).not.toHaveBeenCalled();

        window.siyuan.ws.app.plugins = [{eventBus: {emit: vi.fn(() => true)}}] as never;
        openExternalLink("https://example.com");
        expect(window.open).toHaveBeenCalledWith("https://example.com", "_blank");
    });

    it("wraps openSheetDialog, showSheetConfirm, preheatDialogLayer, and cross-window messages", () => {
        const dialog = openSheetDialog({content: "<p>hi</p>"});
        expect(mockState.sheetDialogs.length).toBe(1);

        preheatDialogLayer(dialog, "my-panel");
        expect(dialog.element.querySelector(".b3-dialog__container")?.classList.contains("my-panel-layer")).toBe(true);
        expect(document.getElementById("my-panel-layer-local-css")?.textContent).toContain("will-change: transform");

        const onConfirm = vi.fn();
        showSheetConfirm({title: "Confirm", text: "Sure?", confirm: onConfirm});
        expect(onConfirm).toHaveBeenCalledTimes(1);

        // 跨窗口 fallback 渲染到目标文档 #message
        const otherDoc = document.implementation.createHTMLDocument("settings-window");
        otherDoc.body.innerHTML = `<div id="message"><div class="b3-snackbars"></div></div>`;
        showMessageInDocument(otherDoc, "Window Toast", 3000, "info");
        expect(otherDoc.querySelector(".b3-snackbar__content")?.textContent).toBe("Window Toast");

        // 登记并撤回窗口桥接
        registerWindowShowMessage();
        showMessageInDocument(document, "Main Toast");
        expect(mockState.messages.some((m) => m.text === "Main Toast")).toBe(true);
        unregisterWindowShowMessage();
    });
});
