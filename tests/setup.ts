import {webcrypto} from "node:crypto";
import {ReadableStream as NodeReadableStream} from "node:stream/web";
import {
    afterEach,
    beforeEach,
    vi,
} from "vitest";
import {
    closeOpenSettings,
    mockState,
    resetMockState,
} from "./mocks/siyuan";

const runtime = globalThis as unknown as Record<string, unknown>;
runtime.window ??= runtime;
runtime.ReadableStream ??= NodeReadableStream;
runtime.crypto ??= webcrypto;
if (typeof window.crypto?.subtle === "undefined") {
    Object.defineProperty(window, "crypto", {configurable: true, value: webcrypto});
}
Object.defineProperty(window.navigator, "userAgent", {configurable: true, get: () => mockState.userAgent});

const baseSiyuan = () => ({
    config: {
        readonly: false,
        lang: "zh_CN",
        system: {
            kernelVersion: "3.8.7",
            container: "",
            settingsWindow: false,
        },
    },
    isPublish: false,
    languages: {
        cancel: "Cancel",
        save: "Save",
    },
    ws: {
        app: {
            plugins: [] as unknown[],
        },
    },
});

beforeEach(() => {
    if (typeof document !== "undefined") {
        document.head.innerHTML = "";
        document.body.innerHTML = "";
        document.body.className = "";
        document.documentElement.removeAttribute("dir");
    }
    window.siyuan = baseSiyuan() as unknown as typeof window.siyuan;
    delete (window as unknown as {hljs?: unknown;}).hljs;
    window.open = vi.fn() as unknown as typeof window.open;
    resetMockState();
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
    closeOpenSettings();
    vi.useRealTimers();
    vi.restoreAllMocks();
});
