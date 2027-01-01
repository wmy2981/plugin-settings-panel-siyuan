import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {
    CollapseStateStore,
    defaultConfig,
    describeMismatch,
    MultiFileConfigStore,
    normalizeConfig,
    normalizeItem,
    resolveInlineField,
    sameConfig,
    SingleFileConfigStore,
    type SettingField,
    type SettingsItemInput,
} from "../src/index";
import {createMemoryPlugin} from "./mocks/siyuan";

const sampleItems: SettingsItemInput[] = [
    {
        id: "blur",
        category: "appearance",
        title: "Blur",
        settings: [
            {kind: "switch", key: "enabled", title: "Enable", default: false},
            {kind: "number", key: "radius", title: "Radius", default: 8, min: 0, max: 30},
            {kind: "slider", key: "opacity", title: "Opacity", default: 90, min: 20, max: 100, step: 5},
            {kind: "slider", key: "scale", title: "Scale", default: 1, min: 0.1, max: 2, step: 0.1},
            {
                kind: "select",
                key: "mode",
                title: "Mode",
                default: "soft",
                options: [
                    {value: "soft", label: "Soft"},
                    {value: "hard", label: "Hard"},
                ],
            },
            {
                kind: "segmented",
                key: "preset",
                title: "Preset",
                default: "css",
                options: [
                    {value: "css", label: "CSS"},
                    {value: "js", label: "JS"},
                ],
            },
            {kind: "text", key: "selector", title: "Selector", default: ""},
            {kind: "textarea", key: "notes", title: "Notes", default: ""},
            {kind: "button", key: "reset", title: "Reset", label: "Reset", onClick: () => undefined},
            {kind: "note", key: "info", text: "Info"},
        ],
    },
    {
        kind: "field",
        id: "endpoint",
        category: "connection",
        field: {kind: "text", key: "url", title: "URL", default: "https://example.com"},
    },
];

describe("config normalization helpers", () => {
    it("normalizes invalid types, clamps numbers, and skips button/note fields", () => {
        const warnings: string[] = [];
        const settings = sampleItems[0].kind === "field" ? [sampleItems[0].field] : sampleItems[0].settings;
        const result = normalizeConfig(
            settings,
            {
                enabled: "yes",
                radius: 99,
                opacity: 87,
                scale: 0.30000000000000004,
                mode: "unknown",
                preset: "invalid",
                selector: 123,
                notes: "ok",
                reset: "ignored",
                info: "ignored",
            },
            (msg) => warnings.push(msg),
        );
        expect(result).toEqual({
            enabled: false,
            radius: 30,
            opacity: 85,
            scale: 0.3,
            mode: "soft",
            preset: "css",
            selector: "",
            notes: "ok",
        });
        expect(warnings.length).toBe(4);
        expect(defaultConfig(settings)).toEqual({
            enabled: false,
            radius: 8,
            opacity: 90,
            scale: 1,
            mode: "soft",
            preset: "css",
            selector: "",
            notes: "",
        });
    });

    it("clamps, snaps, and validates slider fields with default and custom bounds", () => {
        const warnings: string[] = [];
        const normalized = normalizeConfig(
            [
                {kind: "slider", key: "plain", title: "Plain", default: 50},
                {kind: "slider", key: "stepped", title: "Stepped", default: 0, min: 0, max: 10, step: 3},
                {kind: "slider", key: "invalid", title: "Invalid", default: 40, min: 10, max: 90, step: 10},
            ],
            {plain: -15, stepped: 10, invalid: "bad"},
            (msg) => warnings.push(msg),
        );
        expect(normalized).toEqual({plain: 0, stepped: 9, invalid: 40});
        expect(warnings).toHaveLength(1);
    });

    it("resolves inlineControl for slider fields only when explicitly specified", () => {
        const autoSlider = normalizeItem({
            id: "slider-auto",
            title: "Auto Slider",
            isEnabled: (cfg) => Number(cfg.level) > 0,
            settings: [
                {kind: "slider", key: "level", title: "Level", default: 0, min: 0, max: 100, step: 10},
            ],
        });
        expect(resolveInlineField(autoSlider)).toBeUndefined();

        const explicitSlider = normalizeItem({
            id: "slider-explicit",
            title: "Explicit Slider",
            inlineControl: "level",
            settings: [
                {kind: "slider", key: "level", title: "Level", default: 50, min: 0, max: 100, step: 10},
            ],
        });
        expect(resolveInlineField(explicitSlider)?.key).toBe("level");
    });

    it("resolves inlineControl for segmented fields (explicit key or auto row layout)", () => {
        const blockAuto = normalizeItem({
            id: "seg-block",
            title: "Block",
            isEnabled: (cfg) => cfg.tab !== "off",
            settings: [
                {
                    kind: "segmented",
                    key: "tab",
                    title: "Tab",
                    default: "off",
                    options: [{value: "off", label: "Off"}, {value: "on", label: "On"}],
                },
            ],
        });
        expect(resolveInlineField(blockAuto)).toBeUndefined();

        const rowAuto = normalizeItem({
            id: "seg-row",
            title: "Row",
            isEnabled: (cfg) => cfg.tab !== "off",
            settings: [
                {
                    kind: "segmented",
                    key: "tab",
                    title: "Tab",
                    layout: "row",
                    default: "off",
                    options: [{value: "off", label: "Off"}, {value: "on", label: "On"}],
                },
            ],
        });
        expect(resolveInlineField(rowAuto)?.key).toBe("tab");

        const explicit = normalizeItem({
            id: "seg-explicit",
            title: "Explicit",
            inlineControl: "tab",
            settings: [
                {
                    kind: "segmented",
                    key: "tab",
                    title: "Tab",
                    default: "css",
                    options: [{value: "css", label: "CSS"}, {value: "js", label: "JS"}],
                },
            ],
        });
        expect(resolveInlineField(explicit)?.key).toBe("tab");
    });

    it("compares configs and describes read-back mismatches", () => {
        expect(sameConfig({a: 1, b: "x"}, {b: "x", a: 1})).toBe(true);
        expect(sameConfig({a: 1}, {a: 2})).toBe(false);
        expect(describeMismatch({a: 1}, {a: 1, extra: true})).toBe("");
        expect(describeMismatch({a: 1}, {a: 2})).toContain("a: wrote 1 / read back 2");
        expect(describeMismatch({a: 1}, null)).toContain("not an object");
    });
});

describe("SingleFileConfigStore", () => {
    it("loads, patches, preserves foreign keys, exports, imports, and clears", async () => {
        const {plugin, files} = createMemoryPlugin();
        files.set("my-settings", {
            blur: {enabled: true, radius: 12},
            legacy: {foo: "bar"},
        });

        const store = new SingleFileConfigStore(plugin as never, {storageName: "my-settings"});
        await store.load(sampleItems);

        expect(store.get("blur")).toEqual({
            enabled: true,
            radius: 12,
            opacity: 90,
            scale: 1,
            mode: "soft",
            preset: "css",
            selector: "",
            notes: "",
        });
        expect(store.get("endpoint")).toEqual({url: "https://example.com"});

        const specific = vi.fn();
        const wildcard = vi.fn();
        store.subscribe("blur", specific);
        store.subscribe("*", wildcard);

        await store.patch("blur", {radius: 20});
        expect(store.get("blur").radius).toBe(20);
        expect(specific).toHaveBeenCalledTimes(1);
        expect(wildcard).toHaveBeenCalledTimes(1);
        // 保留未注册的 foreign 条目
        expect((files.get("my-settings") as Record<string, unknown>).legacy).toEqual({foo: "bar"});

        // 无变更的 patch 不触发写入
        const saveCalls = plugin.saveData.mock.calls.length;
        await store.patch("blur", {radius: 20});
        expect(plugin.saveData.mock.calls.length).toBe(saveCalls);

        const exported = await store.exportAll();
        expect(exported.blur).toMatchObject({enabled: true, radius: 20});
        expect(exported.legacy).toEqual({foo: "bar"});

        const outcome = await store.importMany({
            blur: {enabled: false, radius: 5},
            "bad/id": {x: 1},
            future: {k: "v"},
        });
        expect(outcome.applied).toEqual(["blur", "future"]);
        expect(outcome.skipped).toEqual(["bad/id"]);
        expect(store.get("blur")).toMatchObject({enabled: false, radius: 5});

        await store.clearAll();
        expect(files.has("my-settings")).toBe(false);
        expect(store.get("blur")).toMatchObject({enabled: false, radius: 8});
    });

    it("rolls back memory state when read-back verification fails", async () => {
        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never);
        await store.load(sampleItems);

        // 模拟 saveData 返回成功，但读回内容不一致
        plugin.loadData.mockResolvedValueOnce({blur: {enabled: false, radius: 8}});
        await expect(store.patch("blur", {enabled: true})).rejects.toThrow(/read back/);
        expect(store.get("blur").enabled).toBe(false);
    });

    it("skips read-back verification when verifyWrite is false", async () => {
        const {plugin} = createMemoryPlugin();
        const store = new SingleFileConfigStore(plugin as never, {verifyWrite: false});
        await store.load(sampleItems);

        const loadCallsBefore = plugin.loadData.mock.calls.length;
        await store.patch("blur", {enabled: true});
        expect(plugin.loadData.mock.calls.length).toBe(loadCallsBefore);
        expect(store.get("blur").enabled).toBe(true);
    });
});

describe("MultiFileConfigStore", () => {
    it("stores each item in its own file with custom prefix and supports export/import/clear", async () => {
        const {plugin, files} = createMemoryPlugin();
        files.set("item-blur", {enabled: true, radius: 15});
        files.set("collapse-state", {blur: true});

        const store = new MultiFileConfigStore(plugin as never, {
            filePrefix: "item-",
            allItems: sampleItems,
        });
        await store.load(sampleItems);
        expect(store.get("blur")).toMatchObject({enabled: true, radius: 15});

        await store.patch("blur", {mode: "hard"});
        expect(files.get("item-blur")).toMatchObject({enabled: true, radius: 15, mode: "hard"});

        const exported = await store.exportAll();
        expect(Object.keys(exported)).toEqual(["blur"]);
        expect(exported.blur).toMatchObject({mode: "hard"});

        const imported = await store.importMany({
            blur: {enabled: false, radius: 4, mode: "soft"},
            retired: {legacy: 1},
            "bad id": {a: 1},
        });
        expect(imported.applied).toEqual(["blur", "retired"]);
        expect(imported.skipped).toEqual(["bad id"]);
        expect(files.get("item-retired")).toEqual({legacy: 1});
        expect(store.get("blur")).toMatchObject({enabled: false, radius: 4});

        await store.clearAll();
        expect(files.has("item-blur")).toBe(false);
        expect(files.has("item-retired")).toBe(false);
        // 内部状态文件不应被误删
        expect(files.has("collapse-state")).toBe(true);
        expect(store.get("blur")).toMatchObject({enabled: false, radius: 8});
    });

    it("restores previous files when import fails mid-way", async () => {
        const {plugin, files} = createMemoryPlugin();
        files.set("feature-blur", {enabled: true, radius: 10, mode: "soft", selector: "", notes: ""});
        const store = new MultiFileConfigStore(plugin as never, {allItems: sampleItems});
        await store.load(sampleItems);

        const origSave = plugin.saveData.getMockImplementation()!;
        plugin.saveData.mockImplementation(async (name: string, val: unknown) => {
            if (name === "feature-endpoint") {
                return {code: -1, msg: "disk full"};
            }
            return origSave(name, val);
        });

        await expect(store.importMany({
            blur: {enabled: false, radius: 1},
            endpoint: {url: "https://fail.test"},
        })).rejects.toThrow(/disk full/);

        // blur 应被回滚到导入前快照
        expect(files.get("feature-blur")).toMatchObject({enabled: true, radius: 10});
        expect(store.get("blur")).toMatchObject({enabled: true, radius: 10});
    });
});

describe("CollapseStateStore", () => {
    it("isolates state per instance, supports modes, and rolls back failed writes", async () => {
        const {plugin: p1} = createMemoryPlugin({name: "plugin-a"});
        const {plugin: p2} = createMemoryPlugin({name: "plugin-b"});

        const s1 = new CollapseStateStore(p1 as never, {mode: "collapsed"});
        const s2 = new CollapseStateStore(p2 as never, {mode: "expanded"});

        expect(s1.isCollapsed("a")).toBe(true);
        expect(s2.isCollapsed("a")).toBe(false);

        await s1.setCollapsed("a", false);
        expect(s1.isCollapsed("a")).toBe(false);

        s1.setMode("disabled");
        expect(s1.isEnabled()).toBe(false);
        expect(s1.isCollapsed("a")).toBe(false);
        expect(s1.isCollapsed("unrecorded")).toBe(false);

        // 重新启用后保留之前记录
        s1.setMode("collapsed");
        expect(s1.isCollapsed("a")).toBe(false);
        expect(s1.isCollapsed("unrecorded")).toBe(true);

        // 写盘失败回滚
        p1.saveData.mockResolvedValueOnce({code: -1, msg: "denied"});
        await expect(s1.setCollapsed("a", true)).rejects.toThrow(/denied/);
        expect(s1.isCollapsed("a")).toBe(false);

        // 内存模式（persist: false）不触发任何存储 IO
        const memStore = new CollapseStateStore(p2 as never, {persist: false, mode: "expanded"});
        await memStore.setCollapsed("x", true);
        expect(memStore.isCollapsed("x")).toBe(true);
        expect(p2.saveData).not.toHaveBeenCalled();
    });

    it("normalizes stepper fields with bounds, decimal precision, and fallback defaults", () => {
        const settings: SettingField[] = [
            {kind: "stepper", key: "count", title: "Count", default: 2, min: 1, max: 5, step: 1},
            {kind: "stepper", key: "scale", title: "Scale", default: 1, min: 0.5, max: 2, step: 0.1},
        ];
        const warnings: string[] = [];
        expect(normalizeConfig(settings, {count: 10, scale: 0.3}, (w) => warnings.push(w))).toEqual({
            count: 5,
            scale: 0.5,
        });
        expect(normalizeConfig(settings, {count: "bad", scale: Number.NaN}, (w) => warnings.push(w))).toEqual({
            count: 2,
            scale: 1,
        });
        expect(warnings.length).toBe(2);
    });

    it("normalizes chips fields with deduplication, option filtering, and min/max constraints", () => {
        const settings: SettingField[] = [
            {
                kind: "chips",
                key: "tags",
                title: "Tags",
                default: ["a"],
                min: 1,
                max: 2,
                options: [
                    {value: "a", label: "A"},
                    {value: "b", label: "B"},
                    {value: "c", label: "C"},
                ],
            },
        ];
        const warnings: string[] = [];
        expect(normalizeConfig(settings, {tags: ["b", "b", "unknown", "c", "a"]}, (w) => warnings.push(w))).toEqual({
            tags: ["b", "c"],
        });
        expect(normalizeConfig(settings, {tags: []}, (w) => warnings.push(w))).toEqual({
            tags: ["a"],
        });
        expect(normalizeConfig(settings, {tags: "not-array"}, (w) => warnings.push(w))).toEqual({
            tags: ["a"],
        });
        expect(warnings.length).toBe(1);

        // min: 0 允许清空；省略或 Infinity 的 max 表示无数量上限
        const unlimitedChips: SettingField[] = [
            {
                kind: "chips",
                key: "tags",
                title: "Tags",
                default: ["a"],
                min: 0,
                options: [
                    {value: "a", label: "A"},
                    {value: "b", label: "B"},
                    {value: "c", label: "C"},
                ],
            },
            {
                kind: "chips",
                key: "infTags",
                title: "Inf Tags",
                default: [],
                min: 0,
                max: Number.POSITIVE_INFINITY,
                options: [
                    {value: "a", label: "A"},
                    {value: "b", label: "B"},
                    {value: "c", label: "C"},
                ],
            },
        ];
        expect(normalizeConfig(unlimitedChips, {tags: [], infTags: ["a", "b", "c"]})).toEqual({
            tags: [],
            infTags: ["a", "b", "c"],
        });
        expect(normalizeConfig(unlimitedChips, {tags: ["a", "b", "c"], infTags: []})).toEqual({
            tags: ["a", "b", "c"],
            infTags: [],
        });
    });

    it("normalizes wheel fields against static options and falls back to default", () => {
        const settings: SettingField[] = [
            {
                kind: "wheel",
                key: "interval",
                title: "Interval",
                default: "15m",
                options: [
                    {value: "5m", label: "5 min"},
                    {value: "15m", label: "15 min"},
                    {value: "60m", label: "1 hour"},
                ],
            },
        ];
        const warnings: string[] = [];
        expect(normalizeConfig(settings, {interval: "60m"}, (w) => warnings.push(w))).toEqual({interval: "60m"});
        expect(normalizeConfig(settings, {interval: "invalid"}, (w) => warnings.push(w))).toEqual({interval: "15m"});
        expect(warnings.length).toBe(1);
    });

    it("normalizes date/time/datetime-local fields and rejects invalid civil dates", () => {
        const settings: SettingField[] = [
            {kind: "date", key: "day", title: "Day", default: "2026-01-01", mode: "date"},
            {kind: "date", key: "at", title: "At", default: "", mode: "datetime-local"},
            {kind: "date", key: "clock", title: "Clock", default: "09:00", mode: "time", required: true},
        ];
        const warnings: string[] = [];
        expect(normalizeConfig(settings, {
            day: "2026-02-28",
            at: "2026-02-28 14:30",
            clock: "18:45",
        }, (w) => warnings.push(w))).toEqual({
            day: "2026-02-28",
            at: "2026-02-28T14:30",
            clock: "18:45",
        });
        expect(normalizeConfig(settings, {
            day: "2026-02-30",
            at: "bad",
            clock: "",
        }, (w) => warnings.push(w))).toEqual({
            day: "2026-01-01",
            at: "",
            clock: "09:00",
        });
        expect(warnings.length).toBe(3);
    });

    it("normalizes color fields (3/6-digit hex, optional clear) and falls back on invalid values", () => {
        const settings: SettingField[] = [
            {kind: "color", key: "primary", title: "Primary", default: "#3575f0"},
            {kind: "color", key: "optional", title: "Optional", default: "", allowClear: true},
        ];
        const warnings: string[] = [];
        expect(normalizeConfig(settings, {primary: "ABC", optional: "#0F8"}, (w) => warnings.push(w))).toEqual({
            primary: "#aabbcc",
            optional: "#00ff88",
        });
        expect(normalizeConfig(settings, {primary: "", optional: "not-a-color"}, (w) => warnings.push(w))).toEqual({
            primary: "#3575f0",
            optional: "",
        });
        expect(warnings.length).toBe(2);
    });

    it("normalizes selectable carousel fields and skips display-only carousel fields", () => {
        const settings: SettingField[] = [
            {
                kind: "carousel",
                key: "showcase",
                title: "Showcase",
                slides: [{value: "s1", title: "Slide 1"}, {value: "s2", title: "Slide 2"}],
            },
            {
                kind: "carousel",
                key: "preset",
                title: "Preset",
                default: "minimal",
                slides: [
                    {value: "minimal", title: "Minimal"},
                    {value: "glass", title: "Glass"},
                ],
            },
        ];
        const warnings: string[] = [];
        expect(normalizeConfig(settings, {showcase: "s2", preset: "glass"}, (w) => warnings.push(w))).toEqual({
            preset: "glass",
        });
        expect(normalizeConfig(settings, {preset: "unknown"}, (w) => warnings.push(w))).toEqual({
            preset: "minimal",
        });
        expect(warnings.length).toBe(1);
    });
});
