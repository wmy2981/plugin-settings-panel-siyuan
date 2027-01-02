/**
 * `siyuan` 宿主模块测试替身。
 */
import {vi} from "vitest";

export interface MessageCall {
    text: string;
    timeout?: number;
    type?: string;
}

export const electronDesktopUserAgent =
    "SiYuan/3.8.7 https://b3log.org/siyuan Electron Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";

export const mobileAppUserAgent =
    "SiYuan/3.8.7 https://b3log.org/siyuan Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36";

export const browserUserAgent =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";

export const mockState = {
    frontend: "desktop",
    userAgent: electronDesktopUserAgent,
    messages: [] as MessageCall[],
    dialogCalls: [] as unknown[],
    mobileSheetCalls: [] as unknown[],
    inputDialogCalls: [] as unknown[],
    confirmCalls: [] as unknown[],
    datePickerCalls: [] as Record<string, unknown>[],
    datePickerHandler: null as ((options: Record<string, unknown>) => {
        result: Promise<unknown>;
        destroy(): void;
    }) | null,
    disableNativeDatePicker: false,
    disableMobileSheet: false,
    disableNativeInputDialog: false,
    disableNativeConfirm: false,
    colorPickerCalls: [] as Record<string, unknown>[],
    colorPickerHandler: null as ((options: Record<string, unknown>) => {
        result: Promise<unknown>;
        destroy(): void;
    }) | null,
    disableNativeColorPicker: false,
    settings: [] as Setting[],
    settingTitles: [] as (string | undefined)[],
    settingOpenError: null as Error | null,
    settingDialogMissing: false,
    settingBodyMissing: false,
    settingRegionsMissing: false,
    settingAsWindow: false,
    settingWindowPending: false,
    settingWindowDocument: null as Document | null,
    showMessageError: null as Error | null,
    fetchSyncPost: vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({code: 0, data: []})),
    fetchPost: vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({code: 0, data: null})),
};

export const closeOpenSettings = (): void => {
    const open = mockState.settings.filter((setting) => setting.dialog !== undefined || setting.pendingWindow);
    mockState.settings = [];
    open.forEach((setting) => {
        try {
            setting.close();
        } catch {
            // ignore teardown error
        }
    });
};

export const resetMockState = (): void => {
    mockState.frontend = "desktop";
    mockState.userAgent = electronDesktopUserAgent;
    mockState.messages = [];
    mockState.dialogCalls = [];
    mockState.mobileSheetCalls = [];
    mockState.inputDialogCalls = [];
    mockState.confirmCalls = [];
    mockState.datePickerCalls = [];
    mockState.datePickerHandler = null;
    mockState.disableNativeDatePicker = false;
    mockState.disableMobileSheet = false;
    mockState.disableNativeInputDialog = false;
    mockState.disableNativeConfirm = false;
    mockState.colorPickerCalls = [];
    mockState.colorPickerHandler = null;
    mockState.disableNativeColorPicker = false;
    mockState.settings = [];
    mockState.settingTitles = [];
    mockState.settingOpenError = null;
    mockState.settingDialogMissing = false;
    mockState.settingBodyMissing = false;
    mockState.settingRegionsMissing = false;
    mockState.settingAsWindow = false;
    mockState.settingWindowPending = false;
    mockState.settingWindowDocument = null;
    mockState.showMessageError = null;
    mockState.fetchSyncPost.mockReset();
    mockState.fetchSyncPost.mockResolvedValue({code: 0, data: []});
    mockState.fetchPost.mockReset();
    mockState.fetchPost.mockResolvedValue({code: 0, data: null});
};

export const dialogMarkup = (
    options: {asWindow?: boolean; withBody?: boolean; withRegions?: boolean;} = {},
): string => {
    const regions = options.withRegions === false ? "" : `<div class="b3-dialog__content"></div>
        <div class="b3-dialog__action fn__none"></div>`;
    const body = options.withBody === false ? "" : `<div class="b3-dialog__body">${regions}</div>`;
    return `<div class="b3-dialog${options.asWindow ? " b3-dialog--window" : ""}">
        <div class="b3-dialog__container">
            <div class="b3-dialog__header"></div>
            ${body}
        </div>
    </div>`;
};

export class Dialog {
    element: HTMLElement;
    editors: Record<string, unknown> = {};
    data: unknown;
    destroyed = false;
    private destroyCallback?: (options?: Record<string, unknown>) => void;

    constructor(options: {content?: string; destroyCallback?: (options?: Record<string, unknown>) => void;} = {}) {
        mockState.dialogCalls.push(options);
        this.destroyCallback = options.destroyCallback;
        const wrapper = document.createElement("div");
        wrapper.innerHTML = dialogMarkup();
        this.element = wrapper;
        if (options.content) {
            const content = this.element.querySelector(".b3-dialog__content");
            if (content) {
                content.innerHTML = options.content;
            }
        }
        document.body.append(this.element);
    }

    resize(): void {
        // noop in mock
    }

    bindInput(
        inputElement: HTMLInputElement | HTMLTextAreaElement,
        enterEvent?: () => void,
        bindEnter = true,
    ): void {
        inputElement.focus();
        inputElement.addEventListener("keydown", (rawEvent: Event) => {
            const event = rawEvent as KeyboardEvent;
            if (event.key === "Enter" && bindEnter) {
                enterEvent?.();
            }
        });
    }

    destroy(options?: Record<string, unknown>): void {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.element.remove();
        this.destroyCallback?.(options);
    }
}

export const openMobileSheetDialog = (options: {content?: string;} = {}): Dialog => {
    if (mockState.disableMobileSheet) {
        throw new Error("openMobileSheetDialog unavailable in mock legacy host");
    }
    mockState.mobileSheetCalls.push(options);
    return new Dialog(options);
};

const escapeMockAttr = (value: string): string =>
    value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const openInputDialog = (options: Record<string, unknown>): Dialog => {
    if (mockState.disableNativeInputDialog) {
        throw new Error("openInputDialog unavailable in mock legacy host");
    }
    mockState.inputDialogCalls.push(options);
    return new Dialog({content: `<input data-dialog-input value="${escapeMockAttr(String(options.value ?? ""))}">`});
};

export const openDatePicker = (options: Record<string, unknown>): {result: Promise<unknown>; destroy(): void;} => {
    if (mockState.disableNativeDatePicker) {
        throw new Error("openDatePicker unavailable in mock legacy host");
    }
    mockState.datePickerCalls.push(options);
    if (mockState.datePickerHandler) {
        return mockState.datePickerHandler(options);
    }
    return {
        result: Promise.resolve({type: "cancel", reason: "cancel"}),
        destroy: () => undefined,
    };
};

export const openColorPicker = (options: Record<string, unknown>): {result: Promise<unknown>; destroy(): void;} => {
    if (mockState.disableNativeColorPicker) {
        throw new Error("openColorPicker unavailable in mock legacy host");
    }
    mockState.colorPickerCalls.push(options);
    if (mockState.colorPickerHandler) {
        return mockState.colorPickerHandler(options);
    }
    return {
        result: Promise.resolve({type: "cancel", reason: "cancel"}),
        destroy: () => undefined,
    };
};

export const confirm = (
    optionsOrTitle: Record<string, unknown> | string,
    text?: string,
    ...rest: unknown[]
): Dialog | void => {
    if (mockState.disableNativeConfirm) {
        throw new Error("confirm unavailable in mock legacy host");
    }
    mockState.confirmCalls.push(typeof optionsOrTitle === "string" ? [optionsOrTitle, text, ...rest] : optionsOrTitle);
    if (typeof optionsOrTitle === "string") {
        return;
    }
    return new Dialog({content: String(optionsOrTitle.text ?? "")});
};

export class Setting {
    dialog?: Dialog;
    closed = false;
    destroyCallback?: () => void;
    openInWindow = false;
    pendingWindow = false;

    constructor(options: {destroyCallback?: () => void; openInWindow?: boolean;} = {}) {
        this.destroyCallback = options.destroyCallback;
        this.openInWindow = options.openInWindow === true;
        mockState.settings.push(this);
    }

    open(title?: string): void {
        mockState.settingTitles.push(title);
        if (mockState.settingOpenError) {
            throw mockState.settingOpenError;
        }
        if (mockState.settingWindowPending) {
            this.pendingWindow = true;
            return;
        }
        if (mockState.settingDialogMissing) {
            return;
        }
        this.createDialog();
    }

    releaseDialog(): void {
        this.pendingWindow = false;
        this.createDialog();
    }

    close(): void {
        this.closed = true;
        this.pendingWindow = false;
        this.dialog?.element.remove();
        this.dialog = undefined as unknown as Dialog | undefined;
        this.destroyCallback?.();
    }

    private createDialog(): void {
        const ownerDoc = mockState.settingWindowDocument ?? document;
        const wrapper = ownerDoc.createElement("div");
        wrapper.innerHTML = dialogMarkup({
            asWindow: mockState.settingAsWindow,
            withBody: !mockState.settingBodyMissing,
            withRegions: !mockState.settingRegionsMissing,
        });
        ownerDoc.body.append(wrapper);
        this.dialog = {element: wrapper} as unknown as Dialog;
    }
}

export class Plugin {
    name = "demo-plugin";
    displayName = "Demo Plugin";
    i18n: Record<string, string> = {};
    eventBus = {on: vi.fn(), off: vi.fn(), emit: vi.fn()};

    constructor(options: Record<string, unknown> = {}) {
        Object.assign(this, options);
    }

    loadData = vi.fn(async (_name: string): Promise<unknown> => "");
    saveData = vi.fn(async (_name: string, _data: unknown): Promise<unknown> => ({code: 0}));
    removeData = vi.fn(async (_name: string): Promise<unknown> => ({code: 0}));
}

export const getFrontend = (): string => mockState.frontend;

export const showMessage = (text: string, timeout?: number, type?: string): void => {
    if (mockState.showMessageError) {
        throw mockState.showMessageError;
    }
    mockState.messages.push({text, timeout, type});
};

export const fetchSyncPost = (...args: unknown[]): Promise<unknown> => mockState.fetchSyncPost(...args);
export const fetchPost = (...args: unknown[]): Promise<unknown> => mockState.fetchPost(...args);

/** 创建一个基于内存 Map 的 `Plugin` 替身（真实模拟 `loadData`/`saveData`/`removeData` 与 `/api/file/readDir`）。 */
export const createMemoryPlugin = (
    overrides: Partial<Pick<Plugin, "name" | "displayName" | "i18n">> = {},
): {plugin: Plugin; files: Map<string, unknown>;} => {
    const files = new Map<string, unknown>();
    const plugin = new Plugin(overrides);
    plugin.loadData.mockImplementation(async (name: string) => {
        if (!files.has(name)) {
            return "";
        }
        const value = files.get(name);
        return typeof value === "object" && value !== null ? JSON.parse(JSON.stringify(value)) : value;
    });
    plugin.saveData.mockImplementation(async (name: string, value: unknown) => {
        files.set(name, typeof value === "object" && value !== null ? JSON.parse(JSON.stringify(value)) : value);
        return {code: 0};
    });
    plugin.removeData.mockImplementation(async (name: string) => {
        if (!files.has(name)) {
            return {code: 404};
        }
        files.delete(name);
        return {code: 0};
    });
    mockState.fetchSyncPost.mockImplementation(async (url: unknown) => {
        if (url === "/api/file/readDir") {
            return {
                code: 0,
                data: [...files.keys()].map((name) => ({name, isDir: false})),
            };
        }
        return {code: 0, data: []};
    });
    return {plugin, files};
};
