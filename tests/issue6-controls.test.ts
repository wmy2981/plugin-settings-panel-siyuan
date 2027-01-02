/**
 * Issue #6 全部新增与增强控件测试：
 * - P0: `object-list`, `sortable-list`, `checkbox-group`（含大列表开关模式与就地差量更新）
 * - P1: `entity` 扩展 (`template`, `workspace-file`, `block`, `av`), `text`/`textarea` `variables`, `duration`
 * - P2: `date-range`, `schedule`, `alert` + `note` tone 扩展, `spacing`
 * - 23 语种全量键一致性校验
 */
import type {Plugin as SiYuanPlugin} from "siyuan";
import {describe, expect, it, vi} from "vitest";
import {BUILTIN_LOCALES} from "../src/i18n/locales/index";
import {
    applySpacingSideChange,
    computeNextScheduleRuns,
    convertDuration,
    cronToSchedule,
    defineFieldItem,
    defineGroupItem,
    fetchSiYuanTemplates,
    fetchSiYuanWorkspaceFiles,
    normalizeCheckboxGroupValue,
    normalizeConfig,
    normalizeDateRangeValue,
    normalizeDurationValue,
    normalizeObjectListValue,
    normalizeScheduleValue,
    normalizeSortableListValue,
    normalizeSpacingValue,
    pickBestDurationUnit,
    scheduleToCron,
    searchSiYuanAttributeViews,
    searchSiYuanBlocks,
    SettingsPanel,
    SingleFileConfigStore,
    validateCronExpression,
    validateDateRangeBounds,
    type CheckboxGroupOption,
    type ScheduleValue,
    type SettingField,
    type SettingsItemInput,
    type SpacingValue,
} from "../src/index";
import {createMemoryPlugin, mockState} from "./mocks/siyuan";

const flushMicrotasks = async (): Promise<void> => {
    for (let i = 0; i < 8; i++) {
        await Promise.resolve();
    }
};

describe("Issue #6 pure logic & normalization", () => {
    it("normalizes and converts duration values cleanly across units", () => {
        expect(convertDuration(2, "min", "ms")).toBe(120_000);
        expect(convertDuration(90, "s", "min")).toBe(1.5);
        expect(pickBestDurationUnit(300_000, {storageUnit: "ms"})).toBe("min");
        expect(pickBestDurationUnit(7_200_000, {storageUnit: "ms"})).toBe("h");
        expect(pickBestDurationUnit(86_400_000, {storageUnit: "ms"})).toBe("d");

        const field: Extract<SettingField, {kind: "duration";}> = {
            kind: "duration",
            key: "ttl",
            title: "TTL",
            default: 5000,
            storageUnit: "ms",
            min: 1000,
            max: 60_000,
        };
        expect(normalizeDurationValue(500, field)).toEqual({value: 1000, valid: true});
        expect(normalizeDurationValue(999_999, field)).toEqual({value: 60_000, valid: true});
        expect(normalizeDurationValue("bad", field)).toEqual({value: 5000, valid: false});
    });

    it("validates date-range bounds including cross-midnight time windows", () => {
        const dateField: Extract<SettingField, {kind: "date-range";}> = {
            kind: "date-range",
            key: "window",
            title: "Window",
            mode: "date",
            default: {start: "2027-01-01", end: "2027-01-07"},
            allowSame: false,
        };
        expect(validateDateRangeBounds({start: "2027-01-10", end: "2027-01-05"}, dateField)).toBe("order");
        expect(validateDateRangeBounds({start: "2027-01-05", end: "2027-01-05"}, dateField)).toBe("same");
        expect(validateDateRangeBounds({start: "2027-01-05", end: ""}, dateField)).toBe("partial");
        expect(normalizeDateRangeValue({start: "2027-01-02", end: "2027-01-05"}, dateField)).toEqual({
            value: {start: "2027-01-02", end: "2027-01-05"},
            valid: true,
        });

        const dndField: Extract<SettingField, {kind: "date-range";}> = {
            kind: "date-range",
            key: "dnd",
            title: "DND",
            mode: "time",
            allowCrossMidnight: true,
            default: {start: "23:00", end: "07:00"},
        };
        expect(validateDateRangeBounds({start: "23:00", end: "07:00"}, dndField)).toBeNull();
        expect(normalizeDateRangeValue({start: "23:30", end: "06:30"}, dndField).valid).toBe(true);
    });

    it("converts schedule <-> 5-field cron, validates expressions, and computes next runs", () => {
        const weekly: ScheduleValue = {mode: "weekly", time: "08:30", weekdays: [1, 3, 5]};
        expect(scheduleToCron(weekly)).toBe("30 8 * * 1,3,5");
        expect(cronToSchedule("30 8 * * 1,3,5")).toMatchObject({mode: "weekly", time: "08:30", weekdays: [1, 3, 5]});
        expect(cronToSchedule("*/15 * * * *")).toMatchObject({mode: "interval", interval: 15, intervalUnit: "minute"});
        expect(cronToSchedule("0 */2 * * *")).toMatchObject({mode: "interval", interval: 2, intervalUnit: "hour"});
        expect(validateCronExpression("0 9 * * 1-5")).toBe(true);
        expect(validateCronExpression("99 * * * *")).toBe(false);
        expect(validateCronExpression("not a cron")).toBe(false);

        const base = new Date(2027, 0, 2, 10, 0, 0, 0);
        const runs = computeNextScheduleRuns("*/15 * * * *", 3, base);
        expect(runs).toHaveLength(3);
        expect(runs[0].getHours()).toBe(10);
        expect(runs[0].getMinutes()).toBe(15);
        expect(runs[1].getMinutes()).toBe(30);
        expect(runs[2].getMinutes()).toBe(45);

        const cronField: Extract<SettingField, {kind: "schedule";}> = {
            kind: "schedule",
            key: "syncCron",
            title: "Sync Cron",
            default: "0 9 * * *",
            valueFormat: "cron",
        };
        expect(normalizeScheduleValue("*/10 * * * *", cronField)).toEqual({value: "*/10 * * * *", valid: true});
        expect(normalizeScheduleValue("bad", cronField)).toEqual({value: "0 9 * * *", valid: false});
    });

    it("normalizes spacing values and applies all/axis link rules", () => {
        const base: SpacingValue = {top: 8, right: 12, bottom: 8, left: 12, unit: "px"};
        expect(applySpacingSideChange(base, "top", 16, true, "all")).toEqual({
            top: 16,
            right: 16,
            bottom: 16,
            left: 16,
            unit: "px",
        });
        expect(applySpacingSideChange(base, "top", 20, true, "axis")).toEqual({
            top: 20,
            right: 12,
            bottom: 20,
            left: 12,
            unit: "px",
        });
        const field: Extract<SettingField, {kind: "spacing";}> = {
            kind: "spacing",
            key: "padding",
            title: "Padding",
            default: {top: 8, right: 8, bottom: 8, left: 8, unit: "px"},
            units: ["px", "rem"],
            min: 0,
            max: 64,
        };
        expect(normalizeSpacingValue({top: -5, right: 100, bottom: 12, left: 4, unit: "rem"}, field)).toEqual({
            value: {top: 0, right: 64, bottom: 12, left: 4, unit: "rem"},
            valid: true,
        });
    });

    it("normalizes checkbox-group, sortable-list (objects & ids), and object-list values", () => {
        const cbField: Extract<SettingField, {kind: "checkbox-group";}> = {
            kind: "checkbox-group",
            key: "sets",
            title: "Sets",
            default: ["a"],
            options: [{value: "a", label: "A"}, {value: "b", label: "B"}, {value: "c", label: "C"}],
            max: 2,
        };
        expect(normalizeCheckboxGroupValue(["a", "b", "c", "a", "unknown"], cbField)).toEqual({
            value: ["a", "b"],
            valid: true,
        });

        const slObjects: Extract<SettingField, {kind: "sortable-list";}> = {
            kind: "sortable-list",
            key: "cols",
            title: "Cols",
            default: [{id: "title", enabled: true}, {id: "date", enabled: false}],
            options: [
                {id: "title", label: "Title", locked: true},
                {id: "date", label: "Date"},
                {id: "tags", label: "Tags", defaultEnabled: true},
            ],
        };
        const normSl = normalizeSortableListValue([{id: "date", enabled: true}, {id: "title", enabled: false}], slObjects);
        expect(normSl.valid).toBe(true);
        // title is locked -> forced enabled=true; new option "tags" appended at end
        expect(normSl.value).toEqual([
            {id: "date", enabled: true},
            {id: "title", enabled: true},
            {id: "tags", enabled: true},
        ]);

        const slIds: Extract<SettingField, {kind: "sortable-list";}> = {
            kind: "sortable-list",
            key: "order",
            title: "Order",
            valueFormat: "ids",
            default: ["b", "a"],
            options: [{id: "a", label: "A"}, {id: "b", label: "B"}, {id: "c", label: "C"}],
        };
        expect(normalizeSortableListValue(["c", "a"], slIds)).toEqual({value: ["c", "a"], valid: true});

        const olField: Extract<SettingField, {kind: "object-list";}> = {
            kind: "object-list",
            key: "providers",
            title: "Providers",
            default: [],
            uniqueBy: "name",
            maxItems: 2,
            fields: [
                {kind: "text", key: "name", label: "Name", trim: true, default: ""},
                {kind: "switch", key: "enabled", label: "Enabled", default: true},
                {kind: "number", key: "timeout", label: "Timeout", min: 1, max: 60, default: 15},
            ],
        };
        const normOl = normalizeObjectListValue(
            [
                {name: " OpenAI ", enabled: true, timeout: 120},
                {name: "OpenAI", enabled: false, timeout: 10},
                {name: "Claude", timeout: 20},
                {name: "Gemini", timeout: 20},
            ],
            olField,
        );
        expect(normOl.valid).toBe(true);
        expect(normOl.value).toEqual([
            {name: "OpenAI", enabled: true, timeout: 60},
            {name: "Claude", enabled: true, timeout: 20},
        ]);

        // alert is display-only and skipped by normalizeConfig
        const cfg = normalizeConfig(
            [
                {kind: "alert", key: "tip", title: "Tip", text: "Hello", tone: "info"},
                olField,
            ],
            {},
        );
        expect("tip" in cfg).toBe(false);
        expect(cfg.providers).toEqual([]);
    });

    it("loads SiYuan entity extensions (template, workspace-file, block, av)", async () => {
        mockState.fetchSyncPost.mockImplementation(async (url: unknown, data?: unknown) => {
            if (url === "/api/search/searchTemplate") {
                return {
                    code: 0,
                    data: {
                        templates: [
                            {path: "/data/templates/daily.md", relativePath: "daily.md", content: "<mark>daily</mark>.md"},
                            {path: "/data/templates/notes/meeting.md", relativePath: "notes/meeting.md", content: "meeting.md"},
                        ],
                    },
                };
            }
            if (url === "/api/file/readDir") {
                const reqPath = (data as {path?: string})?.path;
                if (reqPath === "/data/snippets") {
                    return {
                        code: 0,
                        data: [
                            {name: ".hidden", isDir: false},
                            {name: "themes", isDir: true},
                            {name: "custom.css", isDir: false},
                            {name: "notes.txt", isDir: false},
                        ],
                    };
                }
                return {code: 0, data: []};
            }
            if (url === "/api/search/fullTextSearchBlock") {
                return {
                    code: 0,
                    data: {
                        blocks: [
                            {
                                id: "20270102120000-abc1234",
                                rootID: "20270102110000-doc1111",
                                box: "nb-1",
                                hPath: "/Inbox/Daily",
                                content: "<mark>Todo</mark> list block",
                                type: "h",
                            },
                        ],
                    },
                };
            }
            if (url === "/api/av/searchAttributeView") {
                return {
                    code: 0,
                    data: {
                        results: [
                            {
                                avID: "20270102-av0001",
                                avName: "Tasks DB",
                                viewName: "Board",
                                viewLayout: "kanban",
                                blockID: "20270102-blk001",
                                hPath: "/Projects/Tasks",
                            },
                        ],
                    },
                };
            }
            return {code: 0, data: null};
        });

        const templates = await fetchSiYuanTemplates({query: "daily", extensions: [".md"]});
        expect(templates).toHaveLength(2);
        expect(templates[0].id).toBe("daily.md");
        expect(templates[0].label).toBe("daily.md");

        const files = await fetchSiYuanWorkspaceFiles({rootPath: "/data/snippets", extensions: [".css"]});
        expect(files.map((f) => f.label)).toEqual(["themes", "custom.css"]);
        expect(files[0].isDirectory).toBe(true);
        expect(files[1].id).toBe("/data/snippets/custom.css");

        const blocks = await searchSiYuanBlocks({query: "Todo", blockTypes: ["heading"]});
        expect(blocks).toHaveLength(1);
        expect(blocks[0].id).toBe("20270102120000-abc1234");
        expect(blocks[0].badge).toBe("heading");
        expect(blocks[0].icon).toBe("iconHeadings");

        const avs = await searchSiYuanAttributeViews({query: "Tasks"});
        expect(avs).toHaveLength(1);
        expect(avs[0].id).toBe("20270102-av0001");
        expect(avs[0].badge).toBe("kanban");
    });

    it("keeps 100% key parity across all 23 built-in locales", () => {
        const codes = Object.keys(BUILTIN_LOCALES) as Array<keyof typeof BUILTIN_LOCALES>;
        expect(codes).toHaveLength(23);
        const enKeys = Object.keys(BUILTIN_LOCALES.en).sort();
        for (const code of codes) {
            expect(Object.keys(BUILTIN_LOCALES[code]).sort()).toEqual(enKeys);
        }
    });
});

describe("Issue #6 DOM interactions & persistence", () => {
    it("supports checkbox-group large switch list with in-place diff updates, search, batch actions, and selected count", async () => {
        const {plugin} = createMemoryPlugin();
        const bigOptions: CheckboxGroupOption[] = Array.from({length: 120}, (_, idx) => ({
            value: `set-${idx + 1}`,
            label: idx < 5 ? `Lucide Pack ${idx + 1}` : `Icon Set ${idx + 1}`,
            code: idx < 5 ? `lucide-${idx + 1}` : `ic-${idx + 1}`,
            count: (idx + 1) * 10,
        }));
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "icon-sets",
                category: "general",
                field: {
                    kind: "checkbox-group",
                    key: "sets",
                    title: "Icon Sets",
                    default: ["set-1", "set-2"],
                    options: bigOptions,
                    appearance: "list",
                    indicator: "switch",
                    searchable: true,
                    batchActions: true,
                    showSelectedCount: true,
                    showSelectedOnlyToggle: true,
                    maxHeight: 240,
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            items,
            categories: [{id: "general", label: "General"}],
        });
        panel.open();

        const root = panel.root!;
        const scrollWrap = root.querySelector<HTMLElement>("[data-psp-scroll-lock='1']");
        expect(scrollWrap?.style.maxHeight).toBe("240px");

        // Verify in-place differential update: toggling switch does NOT recreate the DOM <input>
        const switch3 = root.querySelector<HTMLInputElement>('input[data-psp-cbgroup-input="set-3"]')!;
        expect(switch3.checked).toBe(false);
        switch3.checked = true;
        switch3.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();

        expect(store.get("icon-sets").sets).toEqual(["set-1", "set-2", "set-3"]);
        const switch3After = root.querySelector<HTMLInputElement>('input[data-psp-cbgroup-input="set-3"]');
        expect(switch3After).toBe(switch3); // Same DOM node preserved!
        expect(root.querySelector("[data-psp-cbgroup-count]")?.textContent).toContain("3 / 120");

        // Search filter + batch "all" acts only on visible items (5 Lucide packs)
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-cbgroup-search]")!;
        searchInput.value = "lucide";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(root.querySelectorAll("[data-psp-cbgroup-option]").length).toBe(5);

        const selectAllBtn = root.querySelector<HTMLButtonElement>('[data-psp-batch-action="all"]')!;
        selectAllBtn.click();
        await flushMicrotasks();
        expect(store.get("icon-sets").sets).toEqual(["set-1", "set-2", "set-3", "set-4", "set-5"]);

        panel.dispose();
    });

    it("supports sortable-list toggle, locked protection, move up/down, and reset", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "toolbar",
                category: "general",
                field: {
                    kind: "sortable-list",
                    key: "buttons",
                    title: "Toolbar Buttons",
                    default: [
                        {id: "bold", enabled: true},
                        {id: "italic", enabled: true},
                        {id: "code", enabled: false},
                    ],
                    options: [
                        {id: "bold", label: "Bold", locked: true},
                        {id: "italic", label: "Italic"},
                        {id: "code", label: "Code"},
                    ],
                    showEnabledCount: true,
                    showReset: true,
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            items,
            categories: [{id: "general", label: "General"}],
        });
        panel.open();

        const root = panel.root!;
        // Move italic (index 1) up to index 0
        const upBtn = root.querySelector<HTMLButtonElement>('[data-psp-slist-up][data-psp-index="1"]')!;
        upBtn.click();
        await flushMicrotasks();
        expect(store.get("toolbar").buttons).toEqual([
            {id: "italic", enabled: true},
            {id: "bold", enabled: true},
            {id: "code", enabled: false},
        ]);

        // Toggle code (index 2) to enabled
        const toggleCode = root.querySelector<HTMLButtonElement>('[data-psp-slist-toggle][data-psp-index="2"]')!;
        toggleCode.click();
        await flushMicrotasks();
        expect((store.get("toolbar").buttons as Array<{id: string; enabled: boolean}>)[2].enabled).toBe(true);

        // Reset restores default order & states
        root.querySelector<HTMLButtonElement>("[data-psp-slist-reset]")!.click();
        await flushMicrotasks();
        expect(store.get("toolbar").buttons).toEqual([
            {id: "bold", enabled: true},
            {id: "italic", enabled: true},
            {id: "code", enabled: false},
        ]);

        panel.dispose();
    });

    it("supports object-list inline toggle, modal add/edit, duplicate, uniqueBy validation, and delete", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "ai-providers",
                category: "general",
                field: {
                    kind: "object-list",
                    key: "providers",
                    title: "AI Providers",
                    default: [{name: "OpenAI", endpoint: "https://api.openai.com", enabled: true, timeout: 30_000}],
                    titleField: "name",
                    subtitleField: "endpoint",
                    enabledField: "enabled",
                    uniqueBy: "name",
                    duplicatable: true,
                    showCount: true,
                    fields: [
                        {kind: "text", key: "name", label: "Name", required: true},
                        {kind: "text", key: "endpoint", label: "Endpoint", inputType: "url"},
                        {kind: "switch", key: "enabled", label: "Enabled", default: true},
                        {kind: "duration", key: "timeout", label: "Timeout", storageUnit: "ms", default: 15_000},
                    ],
                },
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            items,
            categories: [{id: "general", label: "General"}],
        });
        panel.open();

        const root = panel.root!;
        // Inline enabled toggle
        const inlineSwitch = root.querySelector<HTMLInputElement>('[data-psp-olist-toggle][data-psp-index="0"]')!;
        inlineSwitch.checked = false;
        inlineSwitch.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect((store.get("ai-providers").providers as Array<Record<string, unknown>>)[0].enabled).toBe(false);

        // Open Add modal and submit new record
        root.querySelector<HTMLButtonElement>("[data-psp-olist-add]")!.click();
        const modal = document.querySelector<HTMLElement>("[data-psp-object-modal='1']")!;
        expect(modal).toBeTruthy();

        const nameInput = modal.querySelector<HTMLInputElement>('[data-psp-om-field="name"]')!;
        const endpointInput = modal.querySelector<HTMLInputElement>('[data-psp-om-field="endpoint"]')!;
        nameInput.value = "Claude";
        endpointInput.value = "https://api.anthropic.com";
        modal.querySelector<HTMLButtonElement>("[data-psp-om-save]")!.click();
        await flushMicrotasks();

        const saved = store.get("ai-providers").providers as Array<Record<string, unknown>>;
        expect(saved).toHaveLength(2);
        expect(saved[1].name).toBe("Claude");
        expect(saved[1].timeout).toBe(15_000);

        // Duplicate first item (auto-suffixes unique name)
        root.querySelector<HTMLButtonElement>('[data-psp-olist-dup][data-psp-index="0"]')!.click();
        await flushMicrotasks();
        const afterDup = store.get("ai-providers").providers as Array<Record<string, unknown>>;
        expect(afterDup).toHaveLength(3);
        expect(afterDup[1].name).toBe("OpenAI (copy)");

        // Delete duplicated item
        root.querySelector<HTMLButtonElement>('[data-psp-olist-del][data-psp-index="1"]')!.click();
        await flushMicrotasks();
        expect((store.get("ai-providers").providers as unknown[]).length).toBe(2);

        panel.dispose();
    });

    it("supports template variables insertion, duration, date-range, schedule, spacing, and alert", async () => {
        const {plugin} = createMemoryPlugin();
        const onAlertAction = vi.fn();
        const onAlertClose = vi.fn();

        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "extras",
                category: "general",
                title: "Extras",
                settings: [
                    {
                        kind: "alert",
                        key: "banner",
                        title: "Heads up",
                        text: "Remember to test **templates**.",
                        tone: "warning",
                        variant: "left-accent",
                        closable: true,
                        onClose: onAlertClose,
                        actions: [{key: "act", label: "Run check", onClick: onAlertAction}],
                    },
                    {
                        kind: "text",
                        key: "naming",
                        title: "Naming template",
                        default: "Note-",
                        variables: ["{{date}}", {token: "{{title}}", label: "Title"}],
                    },
                    {
                        kind: "duration",
                        key: "cacheTtl",
                        title: "Cache TTL",
                        default: 30_000,
                        storageUnit: "ms",
                        presets: [5_000, {value: 5, unit: "min", label: "5 min"}],
                        showConvertedHint: true,
                    },
                    {
                        kind: "date-range",
                        key: "quietHours",
                        title: "Quiet Hours",
                        mode: "time",
                        allowCrossMidnight: true,
                        default: {start: "23:00", end: "07:00"},
                        presets: [{label: "Night", start: "22:00", end: "08:00"}],
                    },
                    {
                        kind: "schedule",
                        key: "backup",
                        title: "Auto Backup",
                        default: {mode: "daily", time: "09:00"},
                        allowDisable: true,
                        presets: [{label: "Every 30m", value: "*/30 * * * *"}],
                    },
                    {
                        kind: "spacing",
                        key: "cardPadding",
                        title: "Card Padding",
                        default: {top: 12, right: 12, bottom: 12, left: 12, unit: "px"},
                        units: ["px", "rem"],
                        defaultLinked: true,
                        layout: "box",
                        presets: [{label: "Compact", value: 8}],
                    },
                ],
            }),
        ];

        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            items,
            categories: [{id: "general", label: "General"}],
            editing: {debounceMs: 0},
        });
        panel.open();

        const root = panel.root!;

        // 1. Alert action + close
        root.querySelector<HTMLButtonElement>('[data-psp-button="extras::act"]')!.click();
        await flushMicrotasks();
        expect(onAlertAction).toHaveBeenCalledTimes(1);

        root.querySelector<HTMLButtonElement>('[data-psp-alert-close="extras::banner"]')!.click();
        expect(onAlertClose).toHaveBeenCalledTimes(1);
        expect(root.querySelector('[data-psp-row="extras::banner"]')?.classList.contains("fn__none")).toBe(true);

        // 2. Template variable chip insertion at cursor
        const textInput = root.querySelector<HTMLInputElement>('[data-psp-text="extras::naming"]')!;
        textInput.setSelectionRange(5, 5);
        root.querySelector<HTMLButtonElement>('[data-psp-var-token="{{date}}"]')!.click();
        await flushMicrotasks();
        expect(textInput.value).toBe("Note-{{date}}");

        // 3. Duration preset
        const durPreset = root.querySelector<HTMLButtonElement>('[data-psp-duration-value="300000"]')!;
        durPreset.click();
        await flushMicrotasks();
        expect(store.get("extras").cacheTtl).toBe(300_000);

        // 4. Date-range preset
        root.querySelector<HTMLButtonElement>('[data-psp-daterange-preset="extras::quietHours"]')!.click();
        await flushMicrotasks();
        expect(store.get("extras").quietHours).toEqual({start: "22:00", end: "08:00"});

        // 5. Schedule preset & mode switch
        root.querySelector<HTMLButtonElement>('[data-psp-schedule-preset="extras::backup"]')!.click();
        await flushMicrotasks();
        expect(store.get("extras").backup).toMatchObject({mode: "interval", interval: 30, intervalUnit: "minute"});

        // 6. Spacing linked input previews siblings on input and commits/validates on blur
        const topInput = root.querySelector<HTMLInputElement>('[data-psp-spacing-input="extras::cardPadding"][data-psp-side="top"]')!;
        topInput.value = "20";
        topInput.dispatchEvent(new Event("input", {bubbles: true}));
        topInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("extras").cardPadding).toEqual({top: 20, right: 20, bottom: 20, left: 20, unit: "px"});

        panel.dispose();
    });

    it("renders SVG icons properly, preserves .b3-switch DOM nodes on toggle, uses native openDatePicker & mobile half-screen sheet, and enforces native style tokens", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "reg-alert",
                category: "general",
                field: {
                    kind: "alert",
                    key: "banner",
                    title: "Alert Demo",
                    text: "Banner body",
                    tone: "info",
                    icon: "iconInfo",
                },
            }),
            defineFieldItem({
                id: "reg-note",
                category: "general",
                field: {
                    kind: "note",
                    key: "tonedNote",
                    text: "Toned note body",
                    tone: "warning",
                },
            }),
            defineFieldItem({
                id: "reg-sortable",
                category: "general",
                field: {
                    kind: "sortable-list",
                    key: "order",
                    title: "Sortable",
                    indicator: "switch",
                    default: [
                        {id: "a", enabled: true},
                        {id: "b", enabled: false},
                    ],
                    options: [
                        {id: "a", label: "Item A", icon: "iconSearch", locked: true},
                        {id: "b", label: "Item B", icon: "iconBookmark"},
                    ],
                },
            }),
            defineFieldItem({
                id: "reg-cb",
                category: "general",
                field: {
                    kind: "checkbox-group",
                    key: "cards",
                    title: "Cards",
                    appearance: "card",
                    default: ["c1"],
                    options: [
                        {value: "c1", label: "Card 1", icon: "iconFile"},
                        {value: "c2", label: "Card 2", icon: "iconImage", disabled: true},
                    ],
                },
            }),
            defineFieldItem({
                id: "reg-obj",
                category: "general",
                field: {
                    kind: "object-list",
                    key: "list",
                    title: "Objects",
                    default: [{name: "Row 1", enabled: true, due: "2027-01-10"}],
                    titleField: "name",
                    enabledField: "enabled",
                    confirmDelete: true,
                    fields: [
                        {kind: "text", key: "name", label: "Name", required: true},
                        {kind: "date", key: "due", label: "Due Date", mode: "date"},
                        {kind: "switch", key: "enabled", label: "Enabled", default: true},
                    ],
                },
            }),
            defineFieldItem({
                id: "reg-sched",
                category: "general",
                field: {
                    kind: "schedule",
                    key: "job",
                    title: "Schedule",
                    default: {enabled: true, mode: "weekly", time: "09:00", weekdays: [1, 3, 5]},
                    allowDisable: true,
                },
            }),
        ];

        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            items,
            categories: [{id: "general", label: "General"}],
        });
        panel.open();

        const root = panel.root!;

        // 1. All icons render <svg><use xlink:href="#icon..."></use></svg>, never literal "icon..." text
        const alertIconUse = root.querySelector('[data-psp-alert="reg-alert::banner"] svg use');
        expect(alertIconUse?.getAttribute("xlink:href")).toBe("#iconInfo");
        expect(root.querySelector('[data-psp-alert="reg-alert::banner"]')?.textContent).not.toContain("iconInfo");

        const noteIconUse = root.querySelector('[data-psp-row="reg-note::tonedNote"] svg use');
        expect(noteIconUse?.getAttribute("xlink:href")).toBe("#iconWarning");
        expect(root.querySelector('[data-psp-row="reg-note::tonedNote"]')?.textContent).not.toContain("iconWarning");

        const sortIconUse = root.querySelector('[data-psp-slist-item="reg-sortable::order"][data-psp-id="a"] svg use');
        expect(sortIconUse?.getAttribute("xlink:href")).toBe("#iconSearch");
        expect(root.querySelector('[data-psp-slist="reg-sortable::order"]')?.textContent).not.toContain("iconSearch");

        const cbIconUse = root.querySelector('[data-psp-cbgroup-option="c1"] svg use');
        expect(cbIconUse?.getAttribute("xlink:href")).toBe("#iconFile");
        expect(root.querySelector('[data-psp-cbgroup="reg-cb::cards"]')?.textContent).not.toContain("iconFile");

        // 2. .b3-switch DOM nodes are preserved on toggle for sortable-list, object-list, and schedule
        const sortSw = root.querySelector<HTMLInputElement>('input[data-psp-slist-toggle="reg-sortable::order"][data-psp-index="1"]')!;
        sortSw.checked = true;
        sortSw.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(root.querySelector<HTMLInputElement>('input[data-psp-slist-toggle="reg-sortable::order"][data-psp-index="1"]')).toBe(sortSw);

        const objSw = root.querySelector<HTMLInputElement>('input[data-psp-olist-toggle="reg-obj::list"][data-psp-index="0"]')!;
        objSw.checked = false;
        objSw.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(root.querySelector<HTMLInputElement>('input[data-psp-olist-toggle="reg-obj::list"][data-psp-index="0"]')).toBe(objSw);

        const schedSw = root.querySelector<HTMLInputElement>('input[data-psp-schedule-enable="reg-sched::job"]')!;
        schedSw.checked = false;
        schedSw.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(root.querySelector<HTMLInputElement>('input[data-psp-schedule-enable="reg-sched::job"]')).toBe(schedSw);
        expect(root.querySelector<HTMLElement>('[data-psp-schedule-wrap="reg-sched::job"]')?.dataset.pspSchedulePaused).toBe("1");

        // Re-enable schedule and switch mode — switch node still preserved!
        schedSw.checked = true;
        schedSw.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        root.querySelector<HTMLButtonElement>('[data-psp-schedule-mode="reg-sched::job"][data-psp-mode="daily"]')!.click();
        await flushMicrotasks();
        expect(root.querySelector<HTMLInputElement>('input[data-psp-schedule-enable="reg-sched::job"]')).toBe(schedSw);

        // 3. object-list modal uses mobileSheet half-screen default and native openDatePicker (no <input type="date">)
        const prevSheets = mockState.mobileSheetCalls.length;
        root.querySelector<HTMLButtonElement>('[data-psp-olist-edit="reg-obj::list"][data-psp-index="0"]')!.click();
        expect(mockState.mobileSheetCalls.length).toBe(prevSheets + 1);
        const sheetOpts = mockState.mobileSheetCalls[mockState.mobileSheetCalls.length - 1] as {mobileSheet?: {initiallyExpanded?: boolean;};};
        expect(sheetOpts.mobileSheet).toEqual({initiallyExpanded: false});

        const modal = document.querySelector<HTMLElement>('[data-psp-object-modal="1"]')!;
        expect(modal.querySelector('input[type="date"]')).toBeNull();
        const dateTrigger = modal.querySelector<HTMLButtonElement>('[data-psp-om-date-trigger="due"]')!;
        expect(dateTrigger).toBeTruthy();

        const prevDateCalls = mockState.datePickerCalls.length;
        mockState.datePickerHandler = () => ({
            result: Promise.resolve({type: "confirm" as const, value: "2027-03-20", changed: true}),
            destroy: () => undefined,
        });
        dateTrigger.click();
        await flushMicrotasks();
        expect(mockState.datePickerCalls.length).toBe(prevDateCalls + 1);
        modal.querySelector<HTMLButtonElement>("[data-psp-om-save]")!.click();
        await flushMicrotasks();
        expect((store.get("reg-obj").list as Array<Record<string, unknown>>)[0].due).toBe("2027-03-20");

        // 4. Verify Issue #6 CSS design tokens & fieldError layout positioning
        const styleEl = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`)!;
        const css = styleEl.textContent ?? "";
        expect(css).not.toContain("font-size: 13px;");
        expect(css).not.toContain("cursor: not-allowed;");
        expect(css).not.toContain("var(--b3-border-radius-s, 3px)");
        expect(css).toContain(":hover:not(:disabled):not(.siyuan-settings-panel__schedule-weekday--active)");
        expect(css).toContain("filter: grayscale(.85);");
        expect(css).toContain("position: relative;");
        expect(css).toContain("position: static;");
        expect(css).toContain(".config-item .siyuan-settings-panel__date-range-trigger");

        panel.dispose();
    });

    it("defers validation to blur (focusout) for duration, cron, spacing, and partial date-range to avoid premature errors", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "blur-val",
                category: "general",
                title: "Blur Validation",
                settings: [
                    {
                        kind: "duration",
                        key: "ttl",
                        title: "TTL",
                        default: 5000,
                        storageUnit: "ms",
                        min: 1000,
                    },
                    {
                        kind: "schedule",
                        key: "cronJob",
                        title: "Cron Job",
                        default: {mode: "cron", cron: "0 9 * * *"},
                        modes: ["cron"],
                    },
                    {
                        kind: "date-range",
                        key: "range",
                        title: "Range",
                        mode: "date",
                        default: {start: "", end: ""},
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            items,
            categories: [{id: "general", label: "General"}],
        });
        panel.open();

        const root = panel.root!;

        // 1. duration: invalid input while typing does NOT show error; blur triggers error
        const durInput = root.querySelector<HTMLInputElement>('[data-psp-duration-input="blur-val::ttl"]')!;
        const durErr = root.querySelector<HTMLElement>('[data-psp-field-error="blur-val::ttl"]')!;
        durInput.value = "";
        durInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(durErr.classList.contains("fn__none")).toBe(true);
        durInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        expect(durErr.classList.contains("fn__none")).toBe(false);
        // Typing again immediately clears error
        durInput.value = "5";
        durInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(durErr.classList.contains("fn__none")).toBe(true);

        // 2. schedule cron: invalid cron while typing does NOT show error; blur triggers error
        const cronInput = root.querySelector<HTMLInputElement>('[data-psp-schedule-cron="blur-val::cronJob"]')!;
        const cronErr = root.querySelector<HTMLElement>('[data-psp-field-error="blur-val::cronJob"]')!;
        cronInput.value = "invalid";
        cronInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(cronErr.classList.contains("fn__none")).toBe(true);
        cronInput.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
        expect(cronErr.classList.contains("fn__none")).toBe(false);

        // 3. date-range: picking only start does NOT immediately flash partial error; leaving control on focusout triggers it
        const startTrigger = root.querySelector<HTMLButtonElement>('[data-psp-daterange-trigger="blur-val::range"][data-psp-dr-bound="start"]')!;
        const drErr = root.querySelector<HTMLElement>('[data-psp-field-error="blur-val::range"]')!;
        mockState.datePickerHandler = () => ({
            result: Promise.resolve({type: "confirm" as const, value: "2027-01-05", changed: true}),
            destroy: () => undefined,
        });
        startTrigger.click();
        await flushMicrotasks();
        expect(drErr.classList.contains("fn__none")).toBe(true);

        // Focus leaves date-range wrapper -> partial error shown on blur
        startTrigger.dispatchEvent(new FocusEvent("focusout", {bubbles: true, relatedTarget: document.body}));
        expect(drErr.classList.contains("fn__none")).toBe(false);

        // Re-opening end picker immediately clears stale error while editing
        const endTrigger = root.querySelector<HTMLButtonElement>('[data-psp-daterange-trigger="blur-val::range"][data-psp-dr-bound="end"]')!;
        let resolveEndPicker!: (v: {type: "confirm"; value: string; changed: boolean;}) => void;
        mockState.datePickerHandler = () => ({
            result: new Promise((resolve) => {
                resolveEndPicker = resolve;
            }),
            destroy: () => undefined,
        });
        endTrigger.click();
        expect(drErr.classList.contains("fn__none")).toBe(true);

        // Confirming end commits valid range
        resolveEndPicker({type: "confirm", value: "2027-01-10", changed: true});
        await flushMicrotasks();
        expect(drErr.classList.contains("fn__none")).toBe(true);
        expect(store.get("blur-val").range).toEqual({start: "2027-01-05", end: "2027-01-10"});

        panel.dispose();
    });
});
