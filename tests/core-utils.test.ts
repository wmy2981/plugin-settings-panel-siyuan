import {Dialog} from "siyuan";
import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {createPanelLogger} from "../src/core/logger";
import {BUILTIN_LOCALES} from "../src/i18n/locales/index";
import zhCN from "../src/i18n/locales/zh-CN";
import {
    compareVersion,
    confirmInDocument,
    currentFrontends,
    fieldOf,
    highlightSegments,
    hostRangeProblem,
    matchField,
    matchIndex,
    normalizeItem,
    openDialogInDocument,
    openExternalLink,
    openInputDialogInDocument,
    openMobileSheetDialogInDocument,
    parseQuery,
    parseVersion,
    preheatDialogLayer,
    registerSettingsWindowBridge,
    registerWindowDialogBridge,
    registerWindowShowMessage,
    resolveBuiltinLocale,
    showMessageInDocument,
    supportsCurrentFrontend,
    TextResolver,
    unavailableReasons,
    unregisterSettingsWindowBridge,
    unregisterWindowDialogBridge,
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
        const enOnlyResolver = new TextResolver(plugin as never, {
            locale: "zh-CN",
            messages: {"panel.search.placeholder": "自定义搜索..."},
        });
        expect(enOnlyResolver.t("panel.search.placeholder")).toBe("自定义搜索...");
        expect(enOnlyResolver.t("panel.search.empty")).toBe("No results");
        expect(enOnlyResolver.t("my.key")).toBe("Plugin Text");
        expect(enOnlyResolver.t("纯文本标题")).toBe("纯文本标题");

        const zhResolver = new TextResolver(plugin as never, {
            locale: "zh-CN",
            locales: {"zh-CN": zhCN},
            messages: {"panel.search.placeholder": "自定义搜索..."},
        });
        expect(zhResolver.t("panel.search.placeholder")).toBe("自定义搜索...");
        expect(zhResolver.t("panel.search.empty")).toBe("无结果");
        expect(zhResolver.variantsOf("panel.search.empty")).toContain("No results");
        expect(zhResolver.variantsOf("panel.search.empty")).toContain("无结果");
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

    it("handles preheatDialogLayer and cross-window messages", () => {
        const dialog = new Dialog({content: "<p>hi</p>"});

        preheatDialogLayer(dialog, "my-panel");
        expect(dialog.element.querySelector(".b3-dialog__container")?.classList.contains("my-panel-layer")).toBe(true);
        expect(document.getElementById("my-panel-layer-local-css")?.textContent).toContain("will-change: transform");

        // 跨窗口 fallback 渲染到目标文档 #message
        const otherDoc = document.implementation.createHTMLDocument("settings-window");
        otherDoc.body.innerHTML = `<div id="message"><div class="b3-snackbars"></div></div>`;
        showMessageInDocument(otherDoc, "Window Toast", 3000, "info");
        expect(otherDoc.querySelector(".b3-snackbar__content")?.textContent).toBe("Window Toast");

        // 登记并撤回窗口桥接（含兼容引用计数）
        registerWindowShowMessage();
        registerSettingsWindowBridge();
        const bridgeSym = Symbol.for("plugin-settings-panel-siyuan:dialogBridge");
        const msgSym = Symbol.for("plugin-settings-panel-siyuan:showMessage");
        expect((window as unknown as Record<symbol, unknown>)[msgSym]).toBeTypeOf("function");
        expect((window as unknown as Record<symbol, unknown>)[bridgeSym]).toBeDefined();
        showMessageInDocument(document, "Main Toast");
        expect(mockState.messages.some((m) => m.text === "Main Toast")).toBe(true);

        unregisterWindowShowMessage();
        // 尚有 registerSettingsWindowBridge 的引用，桥接应保持存活
        expect((window as unknown as Record<symbol, unknown>)[bridgeSym]).toBeDefined();
        unregisterSettingsWindowBridge();
        expect((window as unknown as Record<symbol, unknown>)[msgSym]).toBeUndefined();
        expect((window as unknown as Record<symbol, unknown>)[bridgeSym]).toBeUndefined();

        registerWindowDialogBridge();
        expect((window as unknown as Record<symbol, unknown>)[bridgeSym]).toBeDefined();
        unregisterWindowDialogBridge();
        expect((window as unknown as Record<symbol, unknown>)[bridgeSym]).toBeUndefined();
    });

    it("routes Dialog, confirm, mobile sheet, and input dialogs to the target independent window", async () => {
        const dialogBridgeSym = Symbol.for("plugin-settings-panel-siyuan:dialogBridge");

        // 1. 主窗口文档直接走原生 siyuan API
        const mainDlg = openDialogInDocument(document, {content: "<p>main</p>"});
        expect(mainDlg.element.ownerDocument).toBe(document);
        expect(mockState.dialogCalls.length).toBe(1);
        mainDlg.destroy();

        openMobileSheetDialogInDocument(document, {content: "<p>sheet</p>"}).destroy();
        expect(mockState.mobileSheetCalls.length).toBe(1);

        openInputDialogInDocument(document, {title: "Main Input", value: "v", onConfirm: () => {}}).destroy();
        expect(mockState.inputDialogCalls.length).toBe(1);

        confirmInDocument(document, {title: "Main Confirm", text: "ok"})?.destroy();
        confirmInDocument(document, "Main Confirm 2", "ok");
        expect(mockState.confirmCalls.length).toBe(2);

        const mainCallsBefore = {
            dialog: mockState.dialogCalls.length,
            sheet: mockState.mobileSheetCalls.length,
            input: mockState.inputDialogCalls.length,
            confirm: mockState.confirmCalls.length,
        };

        // 2. 目标窗口已注册 bridge 时，优先走目标窗口原生桥接，不触发主窗口 API
        const bridgedDoc = document.implementation.createHTMLDocument("bridged-win");
        const bridgedOpenDialog = vi.fn((opts: {content: string;}) => {
            const el = bridgedDoc.createElement("div");
            el.innerHTML = opts.content;
            bridgedDoc.body.append(el);
            return {element: el, editors: {}, data: undefined, resize() {}, destroy() { el.remove(); }, bindInput() {}} as unknown as Dialog;
        });
        const bridgedSheet = vi.fn((opts: {content: string;}) => bridgedOpenDialog(opts));
        const bridgedInput = vi.fn(() => bridgedOpenDialog({content: "<input />"}));
        const bridgedConfirm = vi.fn(() => bridgedOpenDialog({content: "<p>confirm</p>"}));
        const fakeWin = {
            [dialogBridgeSym]: {
                openDialog: bridgedOpenDialog,
                openMobileSheetDialog: bridgedSheet,
                openInputDialog: bridgedInput,
                confirm: bridgedConfirm,
            },
        };
        Object.defineProperty(bridgedDoc, "defaultView", {value: fakeWin, configurable: true});

        const bridgedDlg = openDialogInDocument(bridgedDoc, {content: "<p>via-bridge</p>"});
        expect(bridgedDlg.element.ownerDocument).toBe(bridgedDoc);
        expect(bridgedOpenDialog).toHaveBeenCalledTimes(1);

        openMobileSheetDialogInDocument(bridgedDoc, {content: "<p>sheet-bridge</p>"});
        expect(bridgedSheet).toHaveBeenCalledTimes(1);

        openInputDialogInDocument(bridgedDoc, {title: "In", value: "x", onConfirm: () => {}});
        expect(bridgedInput).toHaveBeenCalledTimes(1);

        confirmInDocument(bridgedDoc, {title: "Confirm", text: "Body"});
        confirmInDocument(bridgedDoc, "Confirm 2", "Body 2");
        expect(bridgedConfirm).toHaveBeenCalledTimes(2);

        // 主窗口完全未被触发
        expect(mockState.dialogCalls.length).toBe(mainCallsBefore.dialog);
        expect(mockState.mobileSheetCalls.length).toBe(mainCallsBefore.sheet);
        expect(mockState.inputDialogCalls.length).toBe(mainCallsBefore.input);
        expect(mockState.confirmCalls.length).toBe(mainCallsBefore.confirm);

        // 3. 目标窗口未注册 bridge 但存在宿主弹窗原型链（模拟跨 realm AdaptiveDialog extends Dialog）
        const protoDoc = document.implementation.createHTMLDocument("proto-win");
        const remoteDialogInstances: unknown[] = [];
        class RemoteDialog {
            element: HTMLElement;
            editors: Record<string, unknown> = {};
            data: unknown;
            constructor(opts: {content: string;}) {
                const el = protoDoc.createElement("div");
                el.className = "remote-dialog";
                el.innerHTML = opts.content;
                protoDoc.body.append(el);
                this.element = el;
                remoteDialogInstances.push(this);
            }
            resize(): void {}
            destroy(): void {
                this.element.remove();
            }
            bindInput(): void {}
        }
        class RemoteAdaptiveDialog extends RemoteDialog {}
        const hostSettingsDialog = new RemoteAdaptiveDialog({content: "<div class='host'></div>"});
        const createdFromProto = openDialogInDocument(hostSettingsDialog as unknown as Dialog, {
            content: "<p>via-proto</p>",
        });
        expect(createdFromProto).toBeInstanceOf(RemoteDialog);
        expect(createdFromProto).not.toBeInstanceOf(RemoteAdaptiveDialog);
        expect(createdFromProto.element.ownerDocument).toBe(protoDoc);
        expect(mockState.dialogCalls.length).toBe(mainCallsBefore.dialog);

        // 4. 目标窗口既无 bridge 也无原生构造器 -> 在目标文档 body 上构建原生风格 fallback，绝不回落主窗口
        const fallbackDoc = document.implementation.createHTMLDocument("fallback-win");
        fallbackDoc.body.innerHTML = `<div id="message"><div class="b3-snackbars"></div></div>`;

        const onDestroy = vi.fn();
        const fbDlg = openDialogInDocument(fallbackDoc, {
            title: "Fallback Dialog",
            content: "<p class='fb-body'>Hello</p>",
            width: "480px",
            destroyCallback: onDestroy,
        });
        expect(fbDlg.element.ownerDocument).toBe(fallbackDoc);
        expect(fallbackDoc.querySelector(".fb-body")?.textContent).toBe("Hello");
        expect(mockState.dialogCalls.length).toBe(mainCallsBefore.dialog);
        fallbackDoc.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
        expect(onDestroy).toHaveBeenCalledTimes(1);
        expect(fallbackDoc.querySelector(".fb-body")).toBeNull();

        // 4a. confirmInDocument fallback：返回 false 保留、抛错在目标文档弹出 toast、确认成功销毁
        let attempt = 0;
        const onCancel = vi.fn();
        const confirmDlg = confirmInDocument(fallbackDoc, {
            title: "Reset",
            text: "Sure?",
            isDelete: true,
            confirm: async () => {
                attempt++;
                if (attempt === 1) {
                    return false;
                }
                if (attempt === 2) {
                    throw new Error("boom");
                }
                return true;
            },
            cancel: onCancel,
        });
        expect(confirmDlg.element.ownerDocument).toBe(fallbackDoc);
        const confirmBtn = confirmDlg.element.querySelector<HTMLButtonElement>("#confirmDialogConfirmBtn")!;
        expect(confirmBtn.classList.contains("b3-button--remove")).toBe(true);

        confirmBtn.click();
        await Promise.resolve();
        await Promise.resolve();
        expect(confirmDlg.element.isConnected).toBe(true);

        confirmBtn.click();
        await Promise.resolve();
        await Promise.resolve();
        expect(confirmDlg.element.isConnected).toBe(true);
        expect(fallbackDoc.querySelector(".b3-snackbar--error")).not.toBeNull();

        confirmBtn.click();
        await Promise.resolve();
        await Promise.resolve();
        expect(confirmDlg.element.isConnected).toBe(false);
        expect(onCancel).not.toHaveBeenCalled();

        // 4b. openInputDialogInDocument fallback：跨文档输入、额外动作按钮与提交
        const onInputConfirm = vi.fn((_val: string, d: Dialog) => d.destroy());
        const onExtra = vi.fn();
        const inputDlg = openInputDialogInDocument(fallbackDoc, {
            title: "Edit",
            label: "Name",
            value: "initial",
            actions: [{text: "Clear", onClick: onExtra}],
            onConfirm: onInputConfirm,
        });
        expect(inputDlg.element.ownerDocument).toBe(fallbackDoc);
        const inputEl = inputDlg.element.querySelector<HTMLInputElement>("[data-dialog-input]")!;
        expect(inputEl.value).toBe("initial");
        inputEl.value = "updated";
        inputDlg.element.querySelector<HTMLButtonElement>("[data-input-action='0']")!.click();
        expect(onExtra).toHaveBeenCalledWith("updated", inputDlg);
        inputDlg.element.querySelector<HTMLButtonElement>("[data-input-confirm]")!.click();
        expect(onInputConfirm).toHaveBeenCalledWith("updated", inputDlg);
        expect(inputDlg.element.isConnected).toBe(false);
        expect(mockState.dialogCalls.length).toBe(mainCallsBefore.dialog);
    });

    it("delegates verbose logging to custom logger and defaults to error-only console output", () => {
        const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
        try {
            const defaultLogger = createPanelLogger("my-plugin");
            defaultLogger.info("hidden info", {a: 1});
            defaultLogger.warn("hidden warn");
            defaultLogger.error("visible error", {code: 500});
            expect(logSpy).not.toHaveBeenCalled();
            expect(warnSpy).not.toHaveBeenCalled();
            expect(errorSpy).toHaveBeenCalledWith("[my-plugin] visible error", {code: 500});

            const custom = {
                info: vi.fn(),
                warn: vi.fn(),
                error: vi.fn(),
            };
            const wrapped = createPanelLogger("my-plugin", {logger: custom});
            wrapped.info("hello", {x: 1});
            wrapped.warn("careful");
            wrapped.error("boom", new Error("fail"));
            expect(custom.info).toHaveBeenCalledWith("[my-plugin] hello", {x: 1});
            expect(custom.warn).toHaveBeenCalledWith("[my-plugin] careful", undefined);
            expect(custom.error).toHaveBeenCalledWith("[my-plugin] boom", expect.any(Error));
        } finally {
            logSpy.mockRestore();
            warnSpy.mockRestore();
            errorSpy.mockRestore();
        }
    });
});
