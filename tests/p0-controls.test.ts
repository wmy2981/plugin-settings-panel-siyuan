import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {BUILTIN_LOCALES} from "../src/i18n/locales/index";
import {
    confirmInDocument,
    defineFieldItem,
    defineGroupItem,
    eventToHotkey,
    formatHotkeyDisplay,
    hasHotkeyModifier,
    normalizeConfig,
    normalizeHotkey,
    openDialogInDocument,
    openInputDialogInDocument,
    openMobileSheetDialogInDocument,
    SettingsPanel,
    SingleFileConfigStore,
    type KeyValueEntry,
    type SettingsItemInput,
} from "../src/index";
import {
    createMemoryPlugin,
    mockState,
} from "./mocks/siyuan";

const flushMicrotasks = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("Issue #2 P0 pure logic & normalization", () => {
    it("normalizes, converts, and formats SiYuan hotkeys across platforms", () => {
        expect(normalizeHotkey("Ctrl+Shift+p")).toBe("⇧⌘P");
        expect(normalizeHotkey("Alt+Shift+P")).toBe("⌥⇧P");
        expect(normalizeHotkey("⌥⇧P")).toBe("⌥⇧P");
        expect(normalizeHotkey("⌘⇧⌥⌃K")).toBe("⌃⌥⇧⌘K");
        expect(normalizeHotkey("Ctrl+Enter")).toBe("⌘↩");
        expect(normalizeHotkey("F8")).toBe("F8");
        expect(normalizeHotkey("Ctrl+")).toBe("");
        expect(normalizeHotkey("")).toBe("");

        expect(hasHotkeyModifier("⌥⇧P")).toBe(true);
        expect(hasHotkeyModifier("F12")).toBe(true);
        expect(hasHotkeyModifier("A")).toBe(false);

        expect(formatHotkeyDisplay("⌥⇧P", true)).toBe("⌥⇧P");
        expect(formatHotkeyDisplay("⌥⇧P", false)).toBe("Alt+Shift+P");
        expect(formatHotkeyDisplay("⌘↩", false)).toBe("Ctrl+Enter");

        const winEvent = new KeyboardEvent("keydown", {key: "k", code: "KeyK", ctrlKey: true, shiftKey: true});
        expect(eventToHotkey(winEvent, false)).toBe("⇧⌘K");
        expect(eventToHotkey(winEvent, true)).toBe("⌃⇧K");

        const macEvent = new KeyboardEvent("keydown", {key: "π", code: "KeyP", altKey: true, shiftKey: true});
        expect(eventToHotkey(macEvent, true)).toBe("⌥⇧P");

        const bareMod = new KeyboardEvent("keydown", {key: "Control", ctrlKey: true});
        expect(eventToHotkey(bareMod, false)).toBeNull();
    });

    it("normalizes password, tags, hotkey, combobox, and kv-list schemas cleanly", () => {
        const item = defineGroupItem({
            id: "schema",
            title: "Schema",
            settings: [
                {kind: "password", key: "apiKey", title: "API Key", default: ""},
                {kind: "tags", key: "domains", title: "Domains", default: ["a.com", "a.com", " b.com "], maxItems: 3},
                {kind: "hotkey", key: "shortcut", title: "Shortcut", default: "Alt+Shift+P"},
                {
                    kind: "combobox",
                    key: "model",
                    title: "Model",
                    default: "gpt-4o",
                    options: [
                        {value: "gpt-4o", label: "GPT-4o"},
                        {value: "claude-3", label: "Claude 3"},
                    ],
                },
                {
                    kind: "combobox",
                    key: "models",
                    title: "Models",
                    multiple: true,
                    allowCustom: true,
                    maxItems: 2,
                    default: ["gpt-4o"],
                },
                {
                    kind: "kv-list",
                    key: "headers",
                    title: "Headers",
                    enableToggle: true,
                    maxItems: 2,
                    default: [{key: "Accept", value: "application/json"}],
                },
            ],
        });

        const defaults = normalizeConfig(item.settings, {});
        expect(defaults.apiKey).toBe("");
        expect(defaults.domains).toEqual(["a.com", "b.com"]);
        expect(defaults.shortcut).toBe("⌥⇧P");
        expect(defaults.model).toBe("gpt-4o");
        expect(defaults.models).toEqual(["gpt-4o"]);
        expect(defaults.headers).toEqual([{key: "Accept", value: "application/json", enabled: true}]);

        const warnings: string[] = [];
        const normalized = normalizeConfig(item.settings, {
            apiKey: 123,
            domains: [" x.com ", "x.com", "y.com", "z.com", "overflow.com"],
            shortcut: "Ctrl+K",
            model: "invalid-model",
            models: ["custom-1", "custom-1", "custom-2", "custom-3"],
            headers: [
                {key: " X-Token ", value: "abc", enabled: false},
                {key: "X-Token", value: "dup"},
                {key: "", value: "empty-key"},
                {key: "X-Env", value: "prod"},
                {key: "X-Extra", value: "overflow"},
            ],
        }, (w) => warnings.push(w));

        expect(normalized.apiKey).toBe("");
        expect(normalized.domains).toEqual(["x.com", "y.com", "z.com"]);
        expect(normalized.shortcut).toBe("⌘K");
        expect(normalized.model).toBe("gpt-4o");
        expect(normalized.models).toEqual(["custom-1", "custom-2"]);
        expect(normalized.headers).toEqual([
            {key: "X-Token", value: "abc", enabled: false},
            {key: "X-Env", value: "prod", enabled: true},
        ]);
        expect(warnings.length).toBeGreaterThanOrEqual(2);
    });

    it("maintains full 23-locale parity across all new P0 keys", () => {
        const enKeys = Object.keys(BUILTIN_LOCALES.en).sort();
        expect(enKeys).toContain("panel.options.loading");
        expect(enKeys).toContain("panel.hotkey.recording");
        expect(enKeys).toContain("panel.kvList.addTitle");
        for (const [locale, dict] of Object.entries(BUILTIN_LOCALES)) {
            expect(Object.keys(dict).sort(), `locale ${locale} key parity`).toEqual(enKeys);
        }
    });
});

describe("Issue #2 P0 panel controls", () => {
    it("renders select optgroups and handles async optionsProvider with loading, hydration, error fallback, and retry", async () => {
        let resolveSelect!: (opts: {value: string; label: string; group?: string;}[]) => void;
        let chipsAttempt = 0;
        let resolveWheel!: (opts: {value: string; label: string;}[]) => void;

        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "async-demo",
                title: "Async Demo",
                inlineControl: "none",
                settings: [
                    {
                        kind: "select",
                        key: "staticGrouped",
                        title: "Static Grouped",
                        default: "gpt-4o",
                        options: [
                            {value: "gpt-4o", label: "GPT-4o", group: "OpenAI"},
                            {value: "o3-mini", label: "o3-mini", group: "OpenAI"},
                            {value: "claude-sonnet", label: "Claude Sonnet", group: "Anthropic"},
                        ],
                    },
                    {
                        kind: "select",
                        key: "asyncSelect",
                        title: "Async Select",
                        default: "nb-2",
                        optionsProvider: () => new Promise((resolve) => {
                            resolveSelect = resolve;
                        }),
                    },
                    {
                        kind: "chips",
                        key: "asyncChips",
                        title: "Async Chips",
                        default: ["alpha"],
                        optionsProvider: () => {
                            chipsAttempt += 1;
                            if (chipsAttempt === 1) {
                                return Promise.reject(new Error("network timeout"));
                            }
                            return Promise.resolve([
                                {value: "alpha", label: "Alpha"},
                                {value: "beta", label: "Beta"},
                            ]);
                        },
                    },
                    {
                        kind: "wheel",
                        key: "asyncWheel",
                        title: "Async Wheel",
                        default: "w2",
                        optionsProvider: () => new Promise((resolve) => {
                            resolveWheel = resolve;
                        }),
                    },
                ],
            }),
        ];

        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items});
        panel.open();

        const root = panel.root!;
        // Static optgroups
        const staticSelect = root.querySelector<HTMLSelectElement>('[data-psp-select="async-demo::staticGrouped"]')!;
        const optgroups = [...staticSelect.querySelectorAll("optgroup")];
        expect(optgroups.map((g) => g.label)).toEqual(["OpenAI", "Anthropic"]);
        expect(optgroups[0].querySelectorAll("option").length).toBe(2);

        // Initial loading state for async select & wheel
        const asyncSelect = root.querySelector<HTMLSelectElement>('[data-psp-select="async-demo::asyncSelect"]')!;
        expect(asyncSelect.disabled).toBe(true);
        expect(asyncSelect.dataset.pspAsyncState).toBe("loading");

        const asyncWheel = root.querySelector<HTMLElement>('[data-psp-wheel="async-demo::asyncWheel"]')!;
        expect(asyncWheel.dataset.pspAsyncState).toBe("loading");

        // Resolve async select & wheel; let chips reject on attempt 1
        resolveSelect([
            {value: "nb-1", label: "Journal", group: "Personal"},
            {value: "nb-2", label: "Projects", group: "Work"},
        ]);
        resolveWheel([
            {value: "w1", label: "One"},
            {value: "w2", label: "Two"},
        ]);
        await flushMicrotasks();

        expect(asyncSelect.disabled).toBe(false);
        expect(asyncSelect.dataset.pspAsyncState).toBeUndefined();
        expect(asyncSelect.value).toBe("nb-2");
        expect(asyncSelect.querySelectorAll("optgroup").length).toBe(2);

        expect(asyncWheel.dataset.pspAsyncState).toBeUndefined();
        expect(asyncWheel.querySelectorAll("[data-psp-wheel-option]").length).toBe(2);

        // Chips failed -> error + retry button -> click retry -> loads options
        const asyncChips = root.querySelector<HTMLElement>('[data-psp-chips="async-demo::asyncChips"]')!;
        expect(asyncChips.dataset.pspAsyncState).toBe("error");
        const retryBtn = asyncChips.querySelector<HTMLButtonElement>("[data-psp-options-retry]")!;
        expect(retryBtn).toBeTruthy();
        retryBtn.click();
        await flushMicrotasks();

        expect(asyncChips.dataset.pspAsyncState).toBeUndefined();
        const chipBtns = [...asyncChips.querySelectorAll<HTMLButtonElement>("[data-psp-chip-option]")];
        expect(chipBtns.map((b) => b.dataset.pspChipOption)).toEqual(["alpha", "beta"]);
        expect(chipBtns[0].getAttribute("aria-checked")).toBe("true");

        panel.dispose();
    });

    it("supports password field, secret/copy/clear controls, and text/textarea inline validation", async () => {
        const writeText = vi.fn(async () => undefined);
        Object.defineProperty(navigator, "clipboard", {
            value: {writeText},
            configurable: true,
        });

        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "auth",
                title: "Auth",
                inlineControl: "none",
                settings: [
                    {
                        kind: "password",
                        key: "apiKey",
                        title: "API Key",
                        default: "sk-initial-123",
                        clearable: true,
                        validate: (v) => (v && !v.startsWith("sk-") ? "Must start with sk-" : null),
                    },
                    {
                        kind: "password",
                        key: "defaultNoClearPwd",
                        title: "Default Password",
                        default: "sk-default",
                    },
                    {
                        kind: "text",
                        key: "endpoint",
                        title: "Endpoint",
                        default: "https://api.example.com",
                        copyable: true,
                        clearable: true,
                        monospace: true,
                        validate: (v) => (!v || /^https?:\/\//.test(v) ? null : "Invalid URL"),
                    },
                    {
                        kind: "textarea",
                        key: "jsonCfg",
                        title: "JSON Config",
                        default: "{\"ok\":true}",
                        copyable: true,
                        clearable: true,
                        monospace: true,
                        validate: (v) => {
                            if (!v.trim()) {
                                return null;
                            }
                            try {
                                JSON.parse(v);
                                return null;
                            } catch {
                                return "Invalid JSON";
                            }
                        },
                    },
                ],
            }),
        ];

        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items, editing: {debounceMs: 0}});
        panel.open();

        const root = panel.root!;
        const pwdInput = root.querySelector<HTMLInputElement>('[data-psp-text="auth::apiKey"]')!;
        expect(pwdInput.type).toBe("password");
        expect(pwdInput.getAttribute("autocomplete")).toBe("off");

        // Reveal toggle
        const toggleBtn = root.querySelector<HTMLButtonElement>('[data-psp-secret-toggle="auth::apiKey"]')!;
        toggleBtn.click();
        expect(pwdInput.type).toBe("text");
        expect(toggleBtn.getAttribute("aria-pressed")).toBe("true");
        toggleBtn.click();
        expect(pwdInput.type).toBe("password");

        // Copy button
        const copyBtn = root.querySelector<HTMLButtonElement>('[data-psp-input-copy="auth::apiKey"]')!;
        copyBtn.click();
        await flushMicrotasks();
        expect(writeText).toHaveBeenCalledWith("sk-initial-123");

        // Typing does NOT eagerly trigger validation error; validation runs on blur / change
        pwdInput.value = "bad-key";
        pwdInput.dispatchEvent(new Event("input", {bubbles: true}));
        await flushMicrotasks();
        const pwdErr = root.querySelector<HTMLElement>('[data-psp-field-error="auth::apiKey"]')!;
        expect(pwdErr.classList.contains("fn__none")).toBe(true);
        expect(store.get("auth").apiKey).toBe("sk-initial-123");

        // Blurring (focusout) triggers validation and blocks invalid write
        pwdInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("auth").apiKey).toBe("sk-initial-123");
        expect(pwdErr.classList.contains("fn__none")).toBe(false);
        expect(pwdErr.textContent).toBe("Must start with sk-");
        expect(pwdErr.title).toBe("Must start with sk-");

        // Re-typing clears stale error immediately before next blur
        pwdInput.value = "sk-valid-999";
        pwdInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(pwdErr.classList.contains("fn__none")).toBe(true);

        // Blur commits valid value cleanly
        pwdInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("auth").apiKey).toBe("sk-valid-999");
        expect(pwdErr.classList.contains("fn__none")).toBe(true);

        // Default password omits clear button; opt-in clearable renders inside input inner wrapper
        expect(root.querySelector('[data-psp-input-clear="auth::defaultNoClearPwd"]')).toBeNull();
        const clearBtn = root.querySelector<HTMLButtonElement>('[data-psp-input-clear="auth::apiKey"]')!;
        expect(clearBtn.closest(`.${panel.classes.inputInner}`)).not.toBeNull();
        clearBtn.click();
        await flushMicrotasks();
        expect(pwdInput.value).toBe("");
        expect(store.get("auth").apiKey).toBe("");

        // Textarea validation does not fire mid-typing, and blocks invalid JSON on blur
        const ta = root.querySelector<HTMLTextAreaElement>('[data-psp-textarea="auth::jsonCfg"]')!;
        const taCopyBtn = root.querySelector<HTMLButtonElement>('[data-psp-input-copy="auth::jsonCfg"]')!;
        const taClearBtn = root.querySelector<HTMLButtonElement>('[data-psp-input-clear="auth::jsonCfg"]')!;
        const taToolbar = taCopyBtn.closest<HTMLElement>('[data-psp-textarea-actions="auth::jsonCfg"]')!;
        expect(taToolbar).not.toBeNull();
        expect(taToolbar.closest(`.${panel.classes.textareaField}`)).not.toBeNull();
        expect(taClearBtn.closest('[data-psp-textarea-actions="auth::jsonCfg"]')).toBe(taToolbar);
        expect(taCopyBtn.nextElementSibling).toBe(taClearBtn);
        ta.value = "{broken";
        ta.dispatchEvent(new Event("input", {bubbles: true}));
        await flushMicrotasks();
        const taErr = root.querySelector<HTMLElement>('[data-psp-field-error="auth::jsonCfg"]')!;
        expect(taErr.classList.contains("fn__none")).toBe(true);
        ta.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("auth").jsonCfg).toBe("{\"ok\":true}");
        expect(taErr.classList.contains("fn__none")).toBe(false);
        expect(taErr.textContent).toBe("Invalid JSON");

        ta.value = "{\"ok\":false}";
        ta.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("auth").jsonCfg).toBe("{\"ok\":false}");
        expect(taErr.classList.contains("fn__none")).toBe(true);

        panel.dispose();
    });

    it("supports tags control: add, batch paste split, dedupe, validate, maxItems, backspace and remove", async () => {
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "ignore-list",
                field: {
                    kind: "tags",
                    key: "words",
                    title: "Ignore Words",
                    default: ["foo"],
                    maxItems: 4,
                    validate: (tag) => (tag.length < 2 ? "Too short" : null),
                },
            }),
        ];

        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items});
        panel.open();

        const root = panel.root!;
        const input = root.querySelector<HTMLInputElement>('[data-psp-tags-input="ignore-list::words"]')!;

        // Add via Enter
        input.value = "bar";
        input.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("ignore-list").words).toEqual(["foo", "bar"]);
        expect(input.value).toBe("");

        // Validation failure
        input.value = "x";
        input.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("ignore-list").words).toEqual(["foo", "bar"]);
        expect(root.querySelector<HTMLElement>('[data-psp-field-error="ignore-list::words"]')?.textContent).toBe("Too short");

        // Batch paste split (with duplicate & overflow beyond maxItems=4)
        input.value = "";
        const pasteEvent = new Event("paste", {bubbles: true, cancelable: true}) as ClipboardEvent;
        Object.defineProperty(pasteEvent, "clipboardData", {
            value: {getData: () => "bar, baz\nqux；overflow"},
        });
        input.dispatchEvent(pasteEvent);
        await flushMicrotasks();
        expect(store.get("ignore-list").words).toEqual(["foo", "bar", "baz", "qux"]);
        const tagsAddBtn = root.querySelector<HTMLButtonElement>('[data-psp-tags-add="ignore-list::words"]')!;
        expect(tagsAddBtn.disabled).toBe(true);

        // Backspace on empty input removes last tag and re-enables add button
        input.value = "";
        input.dispatchEvent(new KeyboardEvent("keydown", {key: "Backspace", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("ignore-list").words).toEqual(["foo", "bar", "baz"]);
        expect(tagsAddBtn.disabled).toBe(false);

        // Click remove button removes specific index
        const removeFirst = root.querySelector<HTMLButtonElement>('[data-psp-tag-remove="0"]')!;
        removeFirst.click();
        await flushMicrotasks();
        expect(store.get("ignore-list").words).toEqual(["bar", "baz"]);

        panel.dispose();
    });

    it("supports hotkey recorder without clashing with global search shortcuts", async () => {
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "cmd-hotkey",
                field: {
                    kind: "hotkey",
                    key: "shortcut",
                    title: "Trigger Shortcut",
                    default: "⌥⇧P",
                    clearable: true,
                    validate: (hk) => (hk === "⌘Q" ? "Reserved hotkey" : null),
                },
            }),
        ];

        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items, search: true});
        panel.open();

        const root = panel.root!;
        const trigger = root.querySelector<HTMLButtonElement>('[data-psp-hotkey-trigger="cmd-hotkey::shortcut"]')!;
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-search]")!;

        // Start recording and press Ctrl+F — must record ⌘F instead of focusing search box!
        trigger.click();
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "f", code: "KeyF", ctrlKey: true, bubbles: true, cancelable: true}));
        await flushMicrotasks();
        expect(store.get("cmd-hotkey").shortcut).toBe("⌘F");
        expect(document.activeElement).not.toBe(searchInput);

        // Start recording, press bare 'a' -> rejected (modifier required), press Ctrl+Q -> rejected (validate)
        trigger.click();
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "a", code: "KeyA", bubbles: true, cancelable: true}));
        const errEl = root.querySelector<HTMLElement>('[data-psp-field-error="cmd-hotkey::shortcut"]')!;
        expect(errEl.classList.contains("fn__none")).toBe(false);
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "q", code: "KeyQ", ctrlKey: true, bubbles: true, cancelable: true}));
        expect(errEl.textContent).toBe("Reserved hotkey");

        // Escape cancels recording and preserves previous value
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true, cancelable: true}));
        expect(store.get("cmd-hotkey").shortcut).toBe("⌘F");
        expect(errEl.classList.contains("fn__none")).toBe(true);

        // Reset button restores default ⌥⇧P without jumping scroll or stealing focus on mousedown
        const resetBtn = root.querySelector<HTMLButtonElement>('[data-psp-hotkey-reset="cmd-hotkey::shortcut"]')!;
        expect(resetBtn.classList.contains("fn__none")).toBe(false);
        const mousedownEvent = new MouseEvent("mousedown", {bubbles: true, cancelable: true});
        resetBtn.dispatchEvent(mousedownEvent);
        expect(mousedownEvent.defaultPrevented).toBe(true);
        const scrollHost = root.closest<HTMLElement>(".b3-dialog__content");
        if (scrollHost) {
            scrollHost.scrollTop = 240;
        }
        resetBtn.focus();
        resetBtn.click();
        await flushMicrotasks();
        expect(store.get("cmd-hotkey").shortcut).toBe("⌥⇧P");
        expect(document.activeElement).not.toBe(resetBtn);
        if (scrollHost) {
            expect(scrollHost.scrollTop).toBe(240);
        }

        // Clear button sits inside inputInner wrapper and clears to ""
        const clearBtn = root.querySelector<HTMLButtonElement>('[data-psp-hotkey-clear="cmd-hotkey::shortcut"]')!;
        expect(clearBtn.closest(`.${panel.classes.inputInner}`)).not.toBeNull();
        clearBtn.click();
        await flushMicrotasks();
        expect(store.get("cmd-hotkey").shortcut).toBe("");

        panel.dispose();
    });

    it("supports combobox single-select with filtering/custom input and multi-select with pill removal", async () => {
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "ai-models",
                title: "AI Models",
                inlineControl: "none",
                settings: [
                    {
                        kind: "combobox",
                        key: "primary",
                        title: "Primary Model",
                        default: "gpt-4o",
                        allowCustom: true,
                        allowClear: true,
                        options: [
                            {value: "gpt-4o", label: "GPT-4o", group: "OpenAI", description: "Flagship multimodal"},
                            {value: "claude-3.7", label: "Claude 3.7", group: "Anthropic", description: "Reasoning"},
                        ],
                    },
                    {
                        kind: "combobox",
                        key: "fallbacks",
                        title: "Fallback Models",
                        multiple: true,
                        maxItems: 2,
                        default: ["gpt-4o"],
                        options: [
                            {value: "gpt-4o", label: "GPT-4o"},
                            {value: "claude-3.7", label: "Claude 3.7"},
                            {value: "gemini-2.5", label: "Gemini 2.5"},
                        ],
                    },
                ],
            }),
        ];

        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items});
        panel.open();

        const root = panel.root!;
        // Single-select: open -> menu portals to ownerDocument.body with scope attr -> filter & select via keyboard
        const trigger = root.querySelector<HTMLButtonElement>('[data-psp-combobox-trigger="ai-models::primary"]')!;
        trigger.click();
        const menu = document.querySelector<HTMLElement>('[data-psp-combobox-menu="ai-models::primary"]')!;
        expect(menu.parentElement).toBe(document.body);
        expect(menu.getAttribute("data-psp-scope")).toBe(panel.scopeId);
        const search = menu.querySelector<HTMLInputElement>('[data-psp-combobox-search="ai-models::primary"]')!;
        search.value = "reasoning";
        search.dispatchEvent(new Event("input", {bubbles: true}));
        const filteredOpts = menu.querySelectorAll('[data-psp-combobox-list="ai-models::primary"] [data-psp-combobox-option]');
        expect(filteredOpts.length).toBe(2); // custom option + Claude 3.7
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowDown", bubbles: true, cancelable: true}));
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowDown", bubbles: true, cancelable: true}));
        document.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true, cancelable: true}));
        await flushMicrotasks();
        expect(store.get("ai-models").primary).toBe("claude-3.7");
        // Closing menu restores it back to its combobox container
        expect(menu.parentElement).not.toBe(document.body);

        // Custom value entry via clicking portaled menu option
        trigger.click();
        expect(menu.parentElement).toBe(document.body);
        search.value = "my-local-llama";
        search.dispatchEvent(new Event("input", {bubbles: true}));
        const customOpt = menu.querySelector<HTMLButtonElement>('[data-psp-combobox-custom-option="1"]')!;
        customOpt.click();
        await flushMicrotasks();
        expect(store.get("ai-models").primary).toBe("my-local-llama");

        // Clear single-select (inside inputInner wrapper)
        const comboClear = root.querySelector<HTMLButtonElement>('[data-psp-combobox-clear="ai-models::primary"]')!;
        expect(comboClear.closest(`.${panel.classes.inputInner}`)).not.toBeNull();
        comboClear.click();
        await flushMicrotasks();
        expect(store.get("ai-models").primary).toBe("");

        // Multi-select: clear button omitted by default, add second item via portaled menu, respect maxItems=2, remove pill directly
        expect(root.querySelector('[data-psp-combobox-clear="ai-models::fallbacks"]')).toBeNull();
        const multiTrigger = root.querySelector<HTMLButtonElement>('[data-psp-combobox-trigger="ai-models::fallbacks"]')!;
        multiTrigger.click();
        const multiMenu = document.querySelector<HTMLElement>('[data-psp-combobox-menu="ai-models::fallbacks"]')!;
        expect(multiMenu.parentElement).toBe(document.body);
        multiMenu.querySelector<HTMLButtonElement>(
            '[data-psp-combobox-list="ai-models::fallbacks"] [data-psp-combobox-option="gemini-2.5"]',
        )!.click();
        await flushMicrotasks();
        expect(store.get("ai-models").fallbacks).toEqual(["gpt-4o", "gemini-2.5"]);

        // Third option is grayed out (disabled) and ignored because maxItems = 2
        const thirdOpt = multiMenu.querySelector<HTMLButtonElement>(
            '[data-psp-combobox-list="ai-models::fallbacks"] [data-psp-combobox-option="claude-3.7"]',
        )!;
        expect(thirdOpt.disabled).toBe(true);
        expect(thirdOpt.getAttribute("aria-disabled")).toBe("true");
        thirdOpt.click();
        await flushMicrotasks();
        expect(store.get("ai-models").fallbacks).toEqual(["gpt-4o", "gemini-2.5"]);

        // Remove pill directly
        root.querySelector<HTMLElement>('[data-psp-combobox="ai-models::fallbacks"] [data-psp-combobox-remove="gpt-4o"]')!.click();
        await flushMicrotasks();
        expect(store.get("ai-models").fallbacks).toEqual(["gemini-2.5"]);

        panel.dispose();
        // Dispose cleans up any portaled menu from document.body
        expect(document.body.querySelector('[data-psp-combobox-menu="ai-models::fallbacks"]')).toBeNull();
    });

    it("opens mobile combobox in native half-screen bottom sheet without auto-focusing search input", async () => {
        mockState.frontend = "mobile";
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "mobile-combo",
                title: "Mobile Combobox",
                inlineControl: "none",
                settings: [
                    {
                        kind: "combobox",
                        key: "model",
                        title: "Model",
                        default: "gpt-4o",
                        options: [
                            {value: "gpt-4o", label: "GPT-4o"},
                            {value: "claude-3.7", label: "Claude 3.7"},
                        ],
                    },
                ],
            }),
        ];
        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items});
        panel.show();
        await flushMicrotasks();

        const prevSheets = mockState.mobileSheetCalls.length;
        const trigger = panel.root!.querySelector<HTMLButtonElement>('[data-psp-combobox-trigger="mobile-combo::model"]')!;
        trigger.click();
        await flushMicrotasks();

        expect(mockState.mobileSheetCalls.length).toBe(prevSheets + 1);
        const sheetOpts = mockState.mobileSheetCalls[mockState.mobileSheetCalls.length - 1] as {initiallyExpanded?: boolean;};
        expect(sheetOpts.initiallyExpanded).toBeUndefined();

        const sheetEl = document.querySelector<HTMLElement>('[data-psp-combobox-modal="mobile-combo::model"]')!;
        expect(sheetEl).not.toBeNull();
        const searchInput = sheetEl.querySelector<HTMLInputElement>("[data-psp-combobox-search]")!;
        expect(document.activeElement).not.toBe(searchInput);

        // Filter and select option
        searchInput.value = "Claude";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        sheetEl.querySelector<HTMLButtonElement>('[data-psp-combobox-option="claude-3.7"]')!.click();
        await flushMicrotasks();
        expect(store.get("mobile-combo").model).toBe("claude-3.7");
        expect(document.querySelector('[data-psp-combobox-modal="mobile-combo::model"]')).toBeNull();

        panel.dispose();
    });

    it("supports kv-list CRUD, validation, toggle, reorder, secret masking, and delete via cross-window modal", async () => {
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "http-headers",
                field: {
                    kind: "kv-list",
                    key: "headers",
                    title: "HTTP Headers",
                    enableToggle: true,
                    sortable: true,
                    secretValue: true,
                    default: [
                        {key: "Authorization", value: "Bearer secret", enabled: true},
                    ],
                    validate: (entry) => (entry.key.includes(" ") ? "No spaces in header key" : null),
                },
            }),
        ];

        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items});
        panel.open();

        const root = panel.root!;
        // Secret value masked in display
        expect(root.querySelector('[data-psp-kv-row="0"]')?.textContent).toContain("••••••••");
        expect(root.querySelector('[data-psp-kv-row="0"]')?.textContent).not.toContain("Bearer secret");

        // Open Add modal
        root.querySelector<HTMLButtonElement>('[data-psp-kv-add="http-headers::headers"]')!.click();
        expect(mockState.mobileSheetCalls.length).toBe(1);

        const modalKey = document.querySelector<HTMLInputElement>("[data-psp-kv-modal-key]")!;
        const modalVal = document.querySelector<HTMLInputElement>("[data-psp-kv-modal-value]")!;
        const modalConfirm = document.querySelector<HTMLButtonElement>("[data-psp-kv-modal-confirm]")!;
        const modalErr = document.querySelector<HTMLElement>("[data-psp-kv-modal-error]")!;

        // Duplicate key rejected
        modalKey.value = "Authorization";
        modalVal.value = "dup";
        modalConfirm.click();
        expect(modalErr.classList.contains("fn__none")).toBe(false);

        // Custom validation rejected
        modalKey.value = "Bad Header";
        modalConfirm.click();
        expect(modalErr.textContent).toBe("No spaces in header key");

        // Valid entry added
        modalKey.value = "X-Client";
        modalVal.value = "siyuan";
        modalConfirm.click();
        await flushMicrotasks();

        expect(store.get("http-headers").headers).toEqual([
            {key: "Authorization", value: "Bearer secret", enabled: true},
            {key: "X-Client", value: "siyuan", enabled: true},
        ]);

        // Reorder: move second item up
        root.querySelector<HTMLButtonElement>('[data-psp-kv-move="-1"][data-psp-kv-index="1"]')!.click();
        await flushMicrotasks();
        expect((store.get("http-headers").headers as KeyValueEntry[]).map((e) => e.key)).toEqual([
            "X-Client",
            "Authorization",
        ]);

        // Toggle enabled switch off on row 0 — preserves <input class="b3-switch"> DOM node for native switch animation!
        const toggle = root.querySelector<HTMLInputElement>('[data-psp-kv-toggle="0"]')!;
        toggle.checked = false;
        toggle.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect((store.get("http-headers").headers as KeyValueEntry[])[0].enabled).toBe(false);
        expect(root.querySelector<HTMLInputElement>('[data-psp-kv-toggle="0"]')).toBe(toggle);
        expect(toggle.closest('[data-psp-kv-row="0"]')?.classList.contains(panel.classes.kvListItemDisabled)).toBe(true);

        // Delete row 1
        root.querySelector<HTMLButtonElement>('[data-psp-kv-delete="1"]')!.click();
        await flushMicrotasks();
        expect((store.get("http-headers").headers as KeyValueEntry[]).map((e) => e.key)).toEqual(["X-Client"]);

        panel.dispose();
    });

    it("supports configurable kv-list confirmDelete using desktop Dialog and mobile native sheet", async () => {
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "kv-confirm",
                title: "KV Confirm",
                inlineControl: "none",
                settings: [
                    {
                        kind: "kv-list",
                        key: "items",
                        title: "Headers",
                        default: [{key: "X-API-Key", value: "123"}],
                        confirmDelete: true,
                        confirmDeleteTitle: "Remove Header",
                        confirmDeleteText: "Confirm deleting {key}?",
                    },
                ],
            }),
        ];

        // Desktop: confirm opens with custom title & interpolated {key}
        mockState.frontend = "desktop";
        const {plugin: desktopPlugin} = createMemoryPlugin();
        const desktopStore = new SingleFileConfigStore(desktopPlugin as never);
        await desktopStore.load(items);
        const desktopPanel = new SettingsPanel({plugin: desktopPlugin as never, store: desktopStore, items});
        desktopPanel.open();

        type ConfirmCall = {title?: string; text?: string; isDelete?: boolean; mobileSheet?: boolean; confirm?: () => void;};
        mockState.confirmCalls.length = 0;
        desktopPanel.root!.querySelector<HTMLButtonElement>('[data-psp-kv-delete="0"]')!.click();
        expect(mockState.confirmCalls.length).toBe(1);
        const desktopCall = mockState.confirmCalls[0] as ConfirmCall;
        expect(desktopCall.title).toBe("Remove Header");
        expect(desktopCall.text).toBe("Confirm deleting X-API-Key?");
        expect(desktopCall.isDelete).toBe(true);
        // Not deleted until confirmed
        expect((desktopStore.get("kv-confirm").items as KeyValueEntry[]).length).toBe(1);
        desktopCall.confirm?.();
        await flushMicrotasks();
        expect((desktopStore.get("kv-confirm").items as KeyValueEntry[]).length).toBe(0);
        desktopPanel.dispose();

        // Mobile: confirm routes with mobileSheet: true
        mockState.frontend = "mobile";
        const {plugin: mobilePlugin} = createMemoryPlugin();
        const mobileStore = new SingleFileConfigStore(mobilePlugin as never);
        await mobileStore.load(items);
        const mobilePanel = new SettingsPanel({plugin: mobilePlugin as never, store: mobileStore, items});
        mobilePanel.open();

        mockState.confirmCalls.length = 0;
        mobilePanel.root!.querySelector<HTMLButtonElement>('[data-psp-kv-delete="0"]')!.click();
        expect(mockState.confirmCalls.length).toBe(1);
        const mobileCall = mockState.confirmCalls[0] as ConfirmCall;
        expect(mobileCall.mobileSheet).toBe(true);
        expect(mobileCall.text).toBe("Confirm deleting X-API-Key?");
        mobilePanel.dispose();
    });

    it("guards all P0 controls in readonly mode and supports hotkey recording in detached ownerDocument", async () => {
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "detached-p0",
                title: "Detached P0",
                inlineControl: "none",
                settings: [
                    {kind: "password", key: "secret", title: "Secret", default: "abc"},
                    {kind: "tags", key: "tags", title: "Tags", default: ["t1"]},
                    {kind: "hotkey", key: "hk", title: "Hotkey", default: "⌥⇧P"},
                    {
                        kind: "combobox",
                        key: "combo",
                        title: "Combo",
                        default: "a",
                        options: [{value: "a", label: "A"}],
                    },
                    {
                        kind: "kv-list",
                        key: "kv",
                        title: "KV",
                        default: [{key: "k", value: "v"}],
                    },
                ],
            }),
        ];

        // Detached window hotkey recording via ownerDocument
        const detachedDoc = document.implementation.createHTMLDocument("detached-settings");
        mockState.settingAsWindow = true;
        mockState.settingWindowDocument = detachedDoc;
        const {plugin} = createMemoryPlugin({name: "detached-p0-plugin"});
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items, windowMode: "window"});
        panel.open();

        const root = panel.root!;
        expect(root.ownerDocument).toBe(detachedDoc);
        const trigger = root.querySelector<HTMLButtonElement>('[data-psp-hotkey-trigger="detached-p0::hk"]')!;
        trigger.click();
        detachedDoc.dispatchEvent(new KeyboardEvent("keydown", {key: "m", code: "KeyM", altKey: true, bubbles: true, cancelable: true}));
        await flushMicrotasks();
        expect(store.get("detached-p0").hk).toBe("⌥M");
        panel.dispose();

        // Readonly mode locks all P0 controls
        mockState.settingAsWindow = false;
        mockState.settingWindowDocument = null;
        window.siyuan = {config: {readonly: true, lang: "en_US"}} as never;
        const roPanel = new SettingsPanel({plugin: plugin as never, store, items});
        roPanel.open();
        const roRoot = roPanel.root!;
        expect(roRoot.querySelector<HTMLInputElement>('[data-psp-text="detached-p0::secret"]')?.disabled).toBe(true);
        expect(roRoot.querySelector<HTMLInputElement>('[data-psp-tags-input="detached-p0::tags"]')?.disabled).toBe(true);
        expect(roRoot.querySelector<HTMLButtonElement>('[data-psp-hotkey-trigger="detached-p0::hk"]')?.disabled).toBe(true);
        expect(roRoot.querySelector<HTMLButtonElement>('[data-psp-combobox-trigger="detached-p0::combo"]')?.disabled).toBe(true);
        expect(roRoot.querySelector<HTMLButtonElement>('[data-psp-kv-add="detached-p0::kv"]')?.disabled).toBe(true);
        roPanel.dispose();
    });

    it("unifies input borders to native .b3-text-field, squares tags add button, keeps clear buttons opt-in inside inputs, and supports rich per-field configuration", async () => {
        let confirmedClicks = 0;
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "config-all",
                title: "Config All",
                inlineControl: "none",
                settings: [
                    {kind: "text", key: "plain", title: "Plain", default: "abc", trim: true, maxLength: 10, inputType: "url"},
                    {kind: "number", key: "port", title: "Port", default: 8080, clearable: true, validate: (v) => (v < 1024 ? "Port too low" : null)},
                    {kind: "stepper", key: "step", title: "Step", default: 10, pageStep: 5, repeatOnHold: false},
                    {kind: "slider", key: "vol", title: "Vol", default: 50, showTooltip: false},
                    {kind: "segmented", key: "seg", title: "Seg", default: "a", animated: false, options: [{value: "a", label: "A"}, {value: "b", label: "B"}]},
                    {kind: "tags", key: "tags", title: "Tags", default: ["x"], clearable: true, addOnBlur: true, backspaceToRemove: false, showAddButton: true},
                    {kind: "hotkey", key: "hk", title: "HK", default: "⌥A"},
                    {kind: "combobox", key: "cb", title: "CB", default: "a", searchable: false, closeOnSelect: false, options: [{value: "a", label: "A"}, {value: "b", label: "B"}]},
                    {kind: "kv-list", key: "kv", title: "KV", default: [{key: "k", value: "v"}], addable: false, editable: false, deletable: false},
                    {kind: "date", key: "dt", title: "DT", default: "2026-01-01", showIcon: false},
                    {kind: "color", key: "cl", title: "CL", default: "#3575f0", showCode: false},
                    {kind: "carousel", key: "cr", title: "CR", default: "s1", swipeable: false, slides: [{value: "s1", title: "S1"}]},
                    {kind: "button", key: "btn", title: "Danger", label: "Run", tone: "danger", confirm: "Are you sure?", onClick: () => { confirmedClicks += 1; }},
                    {kind: "switch", key: "locked", title: "Locked", default: false, disabled: true},
                ],
            }),
        ];
        const {plugin} = createMemoryPlugin({name: "config-all-plugin"});
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({plugin: plugin as never, store, items, editing: {debounceMs: 0}});
        panel.open();

        const root = panel.root!;
        // Unified .b3-text-field on stepper, date, color, hotkey, combobox
        expect(root.querySelector('[data-psp-stepper-wrap="config-all::step"]')?.classList.contains("b3-text-field")).toBe(true);
        expect(root.querySelector('[data-psp-date-trigger="config-all::dt"]')?.classList.contains("b3-text-field")).toBe(true);
        expect(root.querySelector('[data-psp-color-trigger="config-all::cl"]')?.classList.contains("b3-text-field")).toBe(true);
        expect(root.querySelector('[data-psp-hotkey-trigger="config-all::hk"]')?.classList.contains("b3-text-field")).toBe(true);
        expect(root.querySelector('[data-psp-combobox-trigger="config-all::cb"]')?.classList.contains("b3-text-field")).toBe(true);

        // Square tags add button with zero-margin centered svg, native combobox select arrow,
        // non-overlapping comboboxClear, right-aligned controls, and zero-shift absolute error positioning
        const css = document.getElementById(`${panel.classes.root}-css-${panel.scopeId}`)?.textContent ?? "";
        expect(css).toContain(`.${panel.classes.tagsAddBtn} {\n    flex: 0 0 28px;\n    width: 28px;`);
        expect(css).toContain(`.${panel.classes.tagsAddBtn} svg {\n    width: 14px;\n    height: 14px;\n    margin: 0;`);
        expect(css).toContain(`background: var(--b3-select-background);`);
        expect(css).toContain(`.${panel.classes.comboboxClear} {\n    inset-inline-end: 26px;`);
        expect(css).toContain(`.${panel.classes.fieldError} {\n    position: absolute;\n    top: calc(100% + 2px);`);
        expect(css).toContain(`margin-inline-start: auto;`);
        expect(root.querySelector(`.${panel.classes.comboboxChevron}`)).toBeNull();

        // Default-off clear buttons
        expect(root.querySelector('[data-psp-input-clear="config-all::plain"]')).toBeNull();
        expect(root.querySelector('[data-psp-hotkey-clear="config-all::hk"]')).toBeNull();
        expect(root.querySelector('[data-psp-combobox-clear="config-all::cb"]')).toBeNull();
        expect(root.querySelector('[data-psp-date-clear="config-all::dt"]')).toBeNull();
        expect(root.querySelector('[data-psp-color-clear="config-all::cl"]')).toBeNull();

        // Opt-in clearable on number & tags (inside inputInner)
        const numClear = root.querySelector<HTMLButtonElement>('[data-psp-input-clear="config-all::port"]')!;
        expect(numClear.closest(`.${panel.classes.inputInner}`)).not.toBeNull();
        const portInput = root.querySelector<HTMLInputElement>('[data-psp-number="config-all::port"]')!;
        // Typing an invalid number does not show error until blur
        portInput.value = "80";
        portInput.dispatchEvent(new Event("input", {bubbles: true}));
        await flushMicrotasks();
        expect(root.querySelector('[data-psp-field-error="config-all::port"]')?.classList.contains("fn__none")).toBe(true);
        portInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("config-all").port).toBe(8080); // blocked by validate
        expect(root.querySelector('[data-psp-field-error="config-all::port"]')?.textContent).toBe("Port too low");
        numClear.click();
        expect(portInput.value).toBe("");

        // text trim + inputType + maxLength
        const plainInput = root.querySelector<HTMLInputElement>('[data-psp-text="config-all::plain"]')!;
        expect(plainInput.type).toBe("url");
        expect(plainInput.maxLength).toBe(10);
        plainInput.value = "  hi  ";
        plainInput.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("config-all").plain).toBe("hi");

        // tags: clearable inside input, backspaceToRemove=false, addOnBlur=true
        const tagsInput = root.querySelector<HTMLInputElement>('[data-psp-tags-input="config-all::tags"]')!;
        tagsInput.dispatchEvent(new KeyboardEvent("keydown", {key: "Backspace", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("config-all").tags).toEqual(["x"]); // not removed!
        tagsInput.value = "blur-tag";
        tagsInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(root.querySelector('[data-psp-tags-clear="config-all::tags"]')?.classList.contains("fn__none")).toBe(false);
        tagsInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("config-all").tags).toEqual(["x", "blur-tag"]);

        // Other per-field toggles
        expect(root.querySelector('[data-psp-slider-wrap="config-all::vol"] .b3-tooltips')).toBeNull();
        expect(root.querySelector('[data-psp-segmented="config-all::seg"]')?.getAttribute("data-psp-segmented-animated")).toBe("0");
        expect(root.querySelector('[data-psp-kv-add="config-all::kv"]')).toBeNull();
        expect(root.querySelector('[data-psp-kv-edit]')).toBeNull();
        expect(root.querySelector('[data-psp-kv-delete]')).toBeNull();
        expect(root.querySelector('[data-psp-date-trigger="config-all::dt"] svg')).toBeNull();
        expect(root.querySelector('[data-psp-color-code="config-all::cl"]')).toBeNull();
        expect(root.querySelector('[data-psp-carousel="config-all::cr"]')?.getAttribute("data-psp-carousel-swipeable")).toBe("0");
        expect(root.querySelector<HTMLInputElement>('[data-psp-switch="config-all::locked"]')?.disabled).toBe(true);

        // Button confirm prompts before executing onClick
        root.querySelector<HTMLButtonElement>('[data-psp-button="config-all::btn"]')!.click();
        expect(confirmedClicks).toBe(0);
        expect(mockState.confirmCalls.length).toBe(1);
        const confirmArg = mockState.confirmCalls[0] as {confirm?: () => void;};
        confirmArg.confirm?.();
        await flushMicrotasks();
        expect(confirmedClicks).toBe(1);

        panel.dispose();
    });

    it("uses official SiYuan mobile sheet drawer API on mobile for all windows and falls back to Dialog when unsupported", async () => {
        mockState.frontend = "mobile";
        const items: SettingsItemInput[] = [
            defineFieldItem({id: "m", field: {kind: "switch", key: "enabled", title: "Enable", default: true}}),
        ];
        const {plugin} = createMemoryPlugin({name: "mobile-sheet-plugin"});
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        // 1. Mobile SettingsPanel opens via official openMobileSheetDialog API
        const panel = new SettingsPanel({plugin: plugin as never, store, items});
        panel.open();
        expect(panel.isOpen).toBe(true);
        expect(mockState.mobileSheetCalls.length).toBe(1);
        expect(mockState.settings.length).toBe(0);
        panel.close();
        expect(panel.isOpen).toBe(false);

        // 2. Helper modal APIs on mobile route to official native mobile sheet APIs
        openDialogInDocument(document, {content: "<p>dlg</p>"}).destroy();
        expect(mockState.mobileSheetCalls.length).toBe(2);

        openInputDialogInDocument(document, {title: "In", value: "x", onConfirm: () => {}}).destroy();
        expect(mockState.inputDialogCalls.length).toBe(1);
        expect((mockState.inputDialogCalls[0] as {mobileSheet?: unknown;}).mobileSheet).toBe(true);

        confirmInDocument(document, {title: "C1", text: "t1"})?.destroy();
        confirmInDocument(document, "C2", "t2");
        expect(mockState.confirmCalls.length).toBe(2);
        expect((mockState.confirmCalls[0] as {mobileSheet?: unknown;}).mobileSheet).toBe(true);
        expect((mockState.confirmCalls[1] as {mobileSheet?: unknown;}).mobileSheet).toBe(true);

        // 3. When host does NOT support mobile sheet / modern APIs, gracefully falls back to Dialog / Setting
        mockState.disableMobileSheet = true;
        mockState.disableNativeInputDialog = true;
        mockState.disableNativeConfirm = true;
        const dialogCountBefore = mockState.dialogCalls.length;

        const fallbackPanel = new SettingsPanel({plugin: plugin as never, store, items});
        fallbackPanel.open();
        expect(fallbackPanel.isOpen).toBe(true);
        expect(mockState.settings.length).toBe(1);
        fallbackPanel.dispose();

        const fbSheet = openMobileSheetDialogInDocument(document, {content: "<p>fb-sheet</p>"});
        expect(mockState.dialogCalls.length).toBe(dialogCountBefore + 1);
        fbSheet.destroy();

        const fbDialog = openDialogInDocument(document, {content: "<p>fb-dlg</p>"});
        expect(mockState.dialogCalls.length).toBe(dialogCountBefore + 2);
        fbDialog.destroy();

        const fbInput = openInputDialogInDocument(document, {title: "FB In", value: "v", onConfirm: () => {}});
        expect(fbInput.element.querySelector("[data-dialog-input]")).not.toBeNull();
        fbInput.destroy();

        const fbConfirm = confirmInDocument(document, {title: "FB Confirm", text: "ok"});
        expect(fbConfirm.element.querySelector("#confirmDialogConfirmBtn")).not.toBeNull();
        fbConfirm.destroy();
    });

    it("supports custom search placeholder and concise built-in placeholders without initial validation noise", async () => {
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "init-invalid",
                title: "Init",
                inlineControl: "none",
                settings: [
                    {
                        kind: "text",
                        key: "token",
                        title: "Token",
                        default: "bad",
                        validate: (v) => (v.startsWith("ok-") ? null : "Must start with ok-"),
                    },
                    {kind: "hotkey", key: "hk", title: "Hotkey", default: ""},
                ],
            }),
        ];
        const {plugin} = createMemoryPlugin({name: "placeholder-plugin"});
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            items,
            search: {enabled: true, placeholder: "Find setting..."},
            i18n: {locales: {"zh-CN": BUILTIN_LOCALES["zh-CN"]}},
        });
        panel.open();

        const root = panel.root!;
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-search]")!;
        expect(searchInput.placeholder).toBe("Find setting...");

        // Initial render does NOT eagerly flash validation error
        const errEl = root.querySelector<HTMLElement>('[data-psp-field-error="init-invalid::token"]')!;
        expect(errEl.classList.contains("fn__none")).toBe(true);

        // Concise default hotkey placeholder (test mock locale defaults to zh_CN)
        const hkText = root.querySelector<HTMLElement>('[data-psp-hotkey-trigger="init-invalid::hk"] [data-psp-hotkey-text]')!;
        expect(hkText.textContent).toBe("点击录制");

        // Blur triggers validation on untouched invalid input
        const tokenInput = root.querySelector<HTMLInputElement>('[data-psp-text="init-invalid::token"]')!;
        tokenInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(errEl.classList.contains("fn__none")).toBe(false);
        expect(errEl.textContent).toBe("Must start with ok-");

        panel.dispose();
    });
});
