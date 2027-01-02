/**
 * Issue #2 P2 细分交互与展示结构控件（`radio`、`range`、`color` Alpha 透明度、`heading`、`divider`、`status`）
 * 纯逻辑归一化、DOM 交互、键盘/拖拽、异步加载/刷新、搜索高亮、只读/禁用、独立窗口与 23 语种回归测试。
 */
import type {Plugin as SiYuanPlugin} from "siyuan";
import {describe, expect, it, vi} from "vitest";
import {BUILTIN_LOCALES} from "../src/i18n/locales/index";
import {
    colorToAlpha,
    colorToCss,
    colorToHexRgb,
    defineFieldItem,
    defineGroupItem,
    formatColor,
    hslToRgb,
    isColorAlphaEnabled,
    normalizeColorForField,
    normalizeConfig,
    normalizeRangeValue,
    parseColor,
    resolveColorAlphaStep,
    resolveColorFormat,
    resolveRadioColumns,
    resolveRangeBounds,
    resolveRangeTicks,
    rgbToHsl,
    sameColorValue,
    SettingsPanel,
    shiftRangeTrack,
    SingleFileConfigStore,
    snapRangePoint,
    updateRangeThumb,
    withColorAlpha,
    type SettingField,
} from "../src/index";
import {createMemoryPlugin, mockState} from "./mocks/siyuan";

const flushMicrotasks = async (): Promise<void> => {
    for (let i = 0; i < 6; i++) {
        await Promise.resolve();
    }
};

describe("Issue #2 P2 pure logic & normalization", () => {
    it("parses, formats, and normalizes colors across HEX3/4/6/8, RGB(A), and HSL(A) with alpha", () => {
        expect(parseColor("#3575f0")).toEqual({r: 53, g: 117, b: 240, a: 1});
        expect(parseColor("#f0a8")).toEqual({r: 255, g: 0, b: 170, a: 0.5333});
        expect(parseColor("#3575f080")).toEqual({r: 53, g: 117, b: 240, a: 0.502});
        expect(parseColor("rgba(53, 117, 240, 0.5)")).toEqual({r: 53, g: 117, b: 240, a: 0.5});
        expect(parseColor("rgb(53 117 240 / 25%)")).toEqual({r: 53, g: 117, b: 240, a: 0.25});
        expect(parseColor("hsla(219, 86%, 57%, 0.75)")).toBeDefined();
        expect(parseColor("not-a-color")).toBeUndefined();

        const hsl = rgbToHsl(53, 117, 240);
        const rgb = hslToRgb(hsl.h, hsl.s, hsl.l);
        expect(Math.abs(rgb.r - 53)).toBeLessThanOrEqual(3);
        expect(Math.abs(rgb.g - 117)).toBeLessThanOrEqual(3);
        expect(Math.abs(rgb.b - 240)).toBeLessThanOrEqual(3);

        expect(formatColor({r: 53, g: 117, b: 240, a: 0.5}, "hexa")).toBe("#3575f080");
        expect(formatColor({r: 53, g: 117, b: 240, a: 1}, "hexa", {omitOpaqueAlpha: true})).toBe("#3575f0");
        expect(formatColor({r: 53, g: 117, b: 240, a: 0.5}, "rgba")).toBe("rgba(53, 117, 240, 0.5)");
        expect(formatColor({r: 53, g: 117, b: 240, a: 1}, "rgba", {omitOpaqueAlpha: true})).toBe("rgb(53, 117, 240)");
        expect(formatColor({r: 53, g: 117, b: 240, a: 0.5}, "hsla")).toMatch(/^hsla\(\d+, \d+%, \d+%, 0\.5\)$/);

        expect(colorToHexRgb("rgba(53, 117, 240, 0.4)")).toBe("#3575f0");
        expect(colorToAlpha("#3575f080")).toBeCloseTo(0.502, 2);
        expect(colorToCss("#3575f0")).toBe("#3575f0");
        expect(colorToCss("#3575f080")).toBe("rgba(53, 117, 240, 0.502)");
        expect(withColorAlpha("#3575f0", 0.5, "rgba")).toBe("rgba(53, 117, 240, 0.5)");
        expect(sameColorValue("#3575f080", "rgba(53, 117, 240, 0.502)")).toBe(true);

        // Backwards compatibility: alpha disabled rejects 8-digit hex & rgba
        expect(isColorAlphaEnabled({alpha: undefined, format: undefined})).toBe(false);
        expect(isColorAlphaEnabled({alpha: true})).toBe(true);
        expect(isColorAlphaEnabled({format: "rgba"})).toBe(true);
        expect(resolveColorFormat({alpha: true})).toBe("hexa");
        expect(resolveColorFormat({alpha: undefined})).toBe("hex");
        expect(resolveColorAlphaStep({alphaStep: 0.05})).toBe(0.05);
        expect(resolveColorAlphaStep({alphaStep: -1})).toBe(0.01);

        expect(normalizeColorForField("#3575f080", {}, false)).toBeUndefined();
        expect(normalizeColorForField("#3575f080", {alpha: true}, false)).toBe("#3575f080");
        expect(normalizeColorForField("#3575f080", {alpha: true, format: "rgba"}, false)).toBe("rgba(53, 117, 240, 0.502)");
    });

    it("normalizes range bounds, snaps points, enforces minGap/maxGap/pushable/allowCross, and shifts track", () => {
        const bounds = resolveRangeBounds({min: 0, max: 100, step: 5, minGap: 10, maxGap: 50});
        expect(bounds).toEqual({min: 0, max: 100, step: 5, minGap: 10, maxGap: 50});
        expect(snapRangePoint(23, bounds)).toBe(25);

        // Swaps inverted tuples and enforces minGap / maxGap
        expect(normalizeRangeValue([80, 20], bounds)).toEqual({value: [20, 70], valid: true});
        expect(normalizeRangeValue([40, 42], bounds)).toEqual({value: [40, 50], valid: true});
        expect(normalizeRangeValue("bad", {...bounds, default: [10, 40]})).toEqual({value: [10, 40], valid: false});

        // Non-pushable clamps at minGap boundary
        expect(updateRangeThumb([20, 40], "start", 50, bounds)).toEqual({value: [30, 40], activeThumb: "start"});
        // Pushable pushes other thumb when hitting minGap or maxGap
        expect(updateRangeThumb([20, 40], "start", 50, {...bounds, pushable: true})).toEqual({
            value: [50, 60],
            activeThumb: "start",
        });
        expect(updateRangeThumb([20, 60], "end", 90, {...bounds, pushable: true})).toEqual({
            value: [40, 90],
            activeThumb: "end",
        });

        // allowCross flips active thumb when minGap === 0
        expect(updateRangeThumb([20, 50], "start", 70, {min: 0, max: 100, step: 5, allowCross: true})).toEqual({
            value: [50, 70],
            activeThumb: "end",
        });

        // shiftRangeTrack preserves span and clamps at edges
        expect(shiftRangeTrack([20, 50], 15, {min: 0, max: 100, step: 5})).toEqual([35, 65]);
        expect(shiftRangeTrack([20, 50], 80, {min: 0, max: 100, step: 5})).toEqual([70, 100]);
        expect(shiftRangeTrack([20, 50], -40, {min: 0, max: 100, step: 5})).toEqual([0, 30]);

        // Ticks resolution
        const autoTicks = resolveRangeTicks({min: 0, max: 100, step: 10, showTicks: true, tickCount: 3});
        expect(autoTicks.map((t) => t.value)).toEqual([0, 50, 100]);
        const customTicks = resolveRangeTicks({
            min: 0,
            max: 100,
            ticks: [{value: 0, label: "Low"}, {value: 100, label: "High"}, {value: 999, label: "OOB"}],
        });
        expect(customTicks).toHaveLength(2);
        expect(customTicks[0].label).toBe("Low");
    });

    it("normalizes radio values, resolves columns, and skips non-persisted heading/divider/status in config", () => {
        expect(resolveRadioColumns(undefined)).toBe(2);
        expect(resolveRadioColumns(0)).toBe(1);
        expect(resolveRadioColumns(8)).toBe(4);

        const settings: SettingField[] = [
            {kind: "heading", key: "sec", title: "Section"},
            {kind: "divider", key: "sep", label: "Split"},
            {kind: "status", key: "stat", title: "State", value: "Ready"},
            {
                kind: "radio",
                key: "strategy",
                title: "Strategy",
                default: "balanced",
                allowDeselect: true,
                options: [
                    {value: "fast", label: "Fast", description: "Speed first"},
                    {value: "balanced", label: "Balanced", description: "Default"},
                ],
            },
            {
                kind: "range",
                key: "words",
                title: "Word range",
                default: [100, 500],
                min: 0,
                max: 1000,
                step: 50,
            },
            {
                kind: "color",
                key: "overlay",
                title: "Overlay",
                default: "#3575f080",
                alpha: true,
                format: "rgba",
            },
        ];

        const cfg = normalizeConfig(settings, {
            strategy: "",
            words: [200, 600],
            overlay: "rgba(255, 0, 0, 0.5)",
        });
        expect(cfg).toEqual({
            strategy: "",
            words: [200, 600],
            overlay: "rgba(255, 0, 0, 0.5)",
        });
        expect("sec" in cfg).toBe(false);
        expect("sep" in cfg).toBe(false);
        expect("stat" in cfg).toBe(false);
    });

    it("keeps all 23 built-in locales in complete key parity including P2 keys", () => {
        const expectedKeys = [
            "panel.color.alpha",
            "panel.range.min",
            "panel.range.max",
            "panel.status.loading",
            "panel.status.loadFailed",
        ];
        const enKeys = Object.keys(BUILTIN_LOCALES.en).sort();
        for (const key of expectedKeys) {
            expect(BUILTIN_LOCALES.en[key]).toBeTruthy();
        }
        for (const [locale, dict] of Object.entries(BUILTIN_LOCALES)) {
            expect(Object.keys(dict).sort(), `locale ${locale} key mismatch`).toEqual(enKeys);
            for (const key of expectedKeys) {
                expect(dict[key]?.trim().length, `empty ${key} in ${locale}`).toBeGreaterThan(0);
            }
        }
    });
});

describe("Issue #2 P2 panel controls", () => {
    it("renders radio group with descriptions, badges, grid/list options, allowDeselect, keyboard nav, and async provider", async () => {
        const {plugin} = createMemoryPlugin();
        let resolveAsync!: (opts: {value: string; label: string; description?: string;}[]) => void;
        const asyncProvider = vi.fn(
            () =>
                new Promise<{value: string; label: string; description?: string;}[]>((resolve) => {
                    resolveAsync = resolve;
                }),
        );

        const items = [
            defineGroupItem({
                id: "radio-demo",
                category: "general",
                title: "Radio Demo",
                settings: [
                    {
                        kind: "radio",
                        key: "mode",
                        title: "Sync Mode",
                        default: "auto",
                        appearance: "card",
                        direction: "grid",
                        columns: 2,
                        allowDeselect: true,
                        options: [
                            {value: "auto", label: "Auto", description: "Sync automatically", badge: "Recommended"},
                            {value: "manual", label: "Manual", description: "Only on demand"},
                            {value: "locked", label: "Locked", description: "Unavailable option", disabled: true},
                        ],
                    },
                    {
                        kind: "radio",
                        key: "remote",
                        title: "Remote Profile",
                        default: "eu",
                        appearance: "list",
                        optionsProvider: asyncProvider,
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();

        const root = panel.root!;
        const radioEl = root.querySelector<HTMLElement>('[data-psp-radio="radio-demo::mode"]')!;
        expect(radioEl.getAttribute("role")).toBe("radiogroup");
        expect(radioEl.style.getPropertyValue("--psp-radio-cols")).toBe("2");

        const autoBtn = radioEl.querySelector<HTMLButtonElement>('[data-psp-radio-option="auto"]')!;
        const manualBtn = radioEl.querySelector<HTMLButtonElement>('[data-psp-radio-option="manual"]')!;
        const lockedBtn = radioEl.querySelector<HTMLButtonElement>('[data-psp-radio-option="locked"]')!;
        expect(autoBtn.getAttribute("aria-checked")).toBe("true");
        expect(autoBtn.textContent).toContain("Recommended");
        expect(autoBtn.textContent).toContain("Sync automatically");
        expect(lockedBtn.disabled).toBe(true);

        // Click to select manual
        manualBtn.click();
        await flushMicrotasks();
        expect(store.get("radio-demo").mode).toBe("manual");
        expect(manualBtn.getAttribute("aria-checked")).toBe("true");
        expect(autoBtn.getAttribute("aria-checked")).toBe("false");

        // Keyboard ArrowRight skips disabled option and wraps to auto
        manualBtn.focus();
        manualBtn.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("radio-demo").mode).toBe("auto");
        expect(autoBtn.getAttribute("aria-checked")).toBe("true");

        // allowDeselect: clicking active option deselects to ""
        autoBtn.click();
        await flushMicrotasks();
        expect(store.get("radio-demo").mode).toBe("");
        expect(autoBtn.getAttribute("aria-checked")).toBe("false");

        // Async radio options hydrate when resolved
        const remoteEl = root.querySelector<HTMLElement>('[data-psp-radio="radio-demo::remote"]')!;
        expect(remoteEl.dataset.pspAsyncState).toBe("loading");
        resolveAsync([
            {value: "us", label: "US East", description: "Virginia"},
            {value: "eu", label: "EU Central", description: "Frankfurt"},
        ]);
        await flushMicrotasks();
        expect(remoteEl.dataset.pspAsyncState).toBeUndefined();
        expect(remoteEl.querySelector('[data-psp-radio-option="eu"]')?.getAttribute("aria-checked")).toBe("true");

        panel.dispose();
    });

    it("renders dual-thumb range slider with ticks, dual inputs, keyboard nav, pushable drag, and track drag", async () => {
        const {plugin} = createMemoryPlugin();
        const items = [
            defineGroupItem({
                id: "range-demo",
                category: "general",
                title: "Range Demo",
                settings: [
                    {
                        kind: "range",
                        key: "window",
                        title: "Score Window",
                        default: [20, 60],
                        min: 0,
                        max: 100,
                        step: 10,
                        minGap: 10,
                        pushable: true,
                        draggableTrack: true,
                        showValue: true,
                        showInputs: true,
                        showTicks: true,
                        tickCount: 5,
                        unit: "%",
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();

        const root = panel.root!;
        const wrap = root.querySelector<HTMLElement>('[data-psp-range-wrap="range-demo::window"]')!;
        const output = wrap.querySelector<HTMLElement>("[data-psp-range-value]")!;
        const startThumb = wrap.querySelector<HTMLButtonElement>('[data-psp-range-thumb="start"]')!;
        const endThumb = wrap.querySelector<HTMLButtonElement>('[data-psp-range-thumb="end"]')!;
        const startInput = wrap.querySelector<HTMLInputElement>('[data-psp-range-input="start"]')!;
        const endInput = wrap.querySelector<HTMLInputElement>('[data-psp-range-input="end"]')!;

        expect(output.textContent).toBe("20% – 60%");
        expect(wrap.querySelectorAll(".siyuan-settings-panel__range-tick")).toHaveLength(5);

        // Keyboard ArrowRight on start thumb moves 20 -> 30
        startThumb.focus();
        startThumb.dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true}));
        await flushMicrotasks();
        expect(store.get("range-demo").window).toEqual([30, 60]);
        expect(output.textContent).toBe("30% – 60%");

        // Numeric input change with pushable pushes end thumb when start exceeds end - minGap
        startInput.value = "70";
        startInput.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("range-demo").window).toEqual([70, 80]);
        expect(endInput.value).toBe("80");

        // Mouse drag on fill shifts whole range
        const control = wrap.querySelector<HTMLElement>("[data-psp-range-control]")!;
        const track = wrap.querySelector<HTMLElement>("[data-psp-range-track]")!;
        const fill = wrap.querySelector<HTMLElement>("[data-psp-range-fill]")!;
        vi.spyOn(track, "getBoundingClientRect").mockReturnValue({
            left: 0,
            right: 200,
            width: 200,
            top: 0,
            bottom: 10,
            height: 10,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        });

        // Click without horizontal drag does NOT jump value (matches single slider slide-only gesture)
        control.dispatchEvent(new MouseEvent("mousedown", {button: 0, clientX: 20, clientY: 5, bubbles: true, cancelable: true}));
        document.dispatchEvent(new MouseEvent("mouseup", {button: 0, clientX: 20, clientY: 5, bubbles: true}));
        await flushMicrotasks();
        expect(store.get("range-demo").window).toEqual([70, 80]);

        // Vertical touch scroll does NOT hijack scroll or change value
        const makeTouch = (clientX: number, clientY: number, identifier = 1) => ({clientX, clientY, identifier}) as Touch;
        const makeTouchEvent = (type: string, touches: Touch[], changedTouches: Touch[] = touches): TouchEvent => {
            const ev = new Event(type, {bubbles: true, cancelable: true}) as unknown as TouchEvent;
            Object.defineProperty(ev, "touches", {value: touches});
            Object.defineProperty(ev, "changedTouches", {value: changedTouches});
            return ev;
        };
        control.dispatchEvent(makeTouchEvent("touchstart", [makeTouch(140, 100)]));
        const verticalMove = makeTouchEvent("touchmove", [makeTouch(142, 130)]);
        document.dispatchEvent(verticalMove);
        document.dispatchEvent(makeTouchEvent("touchend", [], [makeTouch(142, 130)]));
        await flushMicrotasks();
        expect(verticalMove.defaultPrevented).toBe(false);
        expect(store.get("range-demo").window).toEqual([70, 80]);

        // Advance time past touch-mouse suppression window
        const nowSpy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);

        // Mouse drag on fill shifts whole range smoothly with continuous visual progress and release snap-settle
        fill.dispatchEvent(new MouseEvent("mousedown", {button: 0, clientX: 150, clientY: 5, bubbles: true, cancelable: true}));
        // Move -37px (-0.185 progress): continuous visual follows to [0.515, 0.615], logical snaps to [50, 60]
        document.dispatchEvent(new MouseEvent("mousemove", {buttons: 1, clientX: 113, clientY: 5, bubbles: true, cancelable: true}));
        expect(wrap.dataset.pspRangeDragging).toBe("true");
        expect(Number(wrap.style.getPropertyValue("--psp-range-start"))).toBeCloseTo(0.515, 3);
        expect(Number(wrap.style.getPropertyValue("--psp-range-end"))).toBeCloseTo(0.615, 3);
        expect(endThumb.getAttribute("aria-valuenow")).toBe("60");
        // Mid-drag config sync (e.g. debounce flush) MUST NOT snap visual progress back to discrete steps
        await panel.updateItemConfig("range-demo", {window: [50, 60]});
        expect(Number(wrap.style.getPropertyValue("--psp-range-start"))).toBeCloseTo(0.515, 3);
        expect(Number(wrap.style.getPropertyValue("--psp-range-end"))).toBeCloseTo(0.615, 3);
        // Release settles smoothly onto exact step-snapped [0.5, 0.6]
        document.dispatchEvent(new MouseEvent("mouseup", {button: 0, clientX: 113, clientY: 5, bubbles: true}));
        await flushMicrotasks();
        expect(wrap.dataset.pspRangeDragging).toBeUndefined();
        expect(wrap.style.getPropertyValue("--psp-range-start")).toBe("0.5");
        expect(wrap.style.getPropertyValue("--psp-range-end")).toBe("0.6");
        expect(store.get("range-demo").window).toEqual([50, 60]);
        expect(output.style.minWidth).toMatch(/^\d+ch$/);

        // Dragging a thumb past edge applies damped rubber-band overshoot and clears cleanly on release
        startThumb.dispatchEvent(new MouseEvent("mousedown", {button: 0, clientX: 100, clientY: 5, bubbles: true, cancelable: true}));
        document.dispatchEvent(new MouseEvent("mousemove", {buttons: 1, clientX: -100, clientY: 5, bubbles: true, cancelable: true}));
        expect(wrap.style.getPropertyValue("--psp-range-start")).toBe("0");
        expect(parseFloat(wrap.style.getPropertyValue("--psp-range-overshoot"))).toBeLessThan(0);
        expect(Math.abs(parseFloat(wrap.style.getPropertyValue("--psp-range-overshoot")))).toBeLessThanOrEqual(4);
        document.dispatchEvent(new MouseEvent("mouseup", {button: 0, clientX: -100, clientY: 5, bubbles: true}));
        await flushMicrotasks();
        expect(wrap.style.getPropertyValue("--psp-range-overshoot")).toBe("");
        expect(store.get("range-demo").window).toEqual([0, 60]);
        nowSpy.mockRestore();

        panel.dispose();
    });

    it("supports color alpha slider, live preview, copy, presets, and fallback alpha picker dialog", async () => {
        const {plugin} = createMemoryPlugin();
        const previews: string[] = [];
        const onPreviewEnd = vi.fn();
        const items = [
            defineGroupItem({
                id: "color-alpha-demo",
                category: "general",
                title: "Color Alpha",
                settings: [
                    {
                        kind: "color",
                        key: "highlight",
                        title: "Highlight Fill",
                        default: "#3575f080",
                        alpha: true,
                        format: "rgba",
                        alphaStep: 0.05,
                        copyable: true,
                        clearable: true,
                        useNativePicker: false,
                        presets: ["rgba(53, 117, 240, 0.5)", "rgba(46, 158, 91, 0.8)"],
                        onPreview: (color) => previews.push(color),
                        onPreviewEnd,
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();

        const root = panel.root!;
        const wrap = root.querySelector<HTMLElement>('[data-psp-color-wrap="color-alpha-demo::highlight"]')!;
        const alphaInput = wrap.querySelector<HTMLInputElement>("[data-psp-color-alpha]")!;
        const alphaPct = wrap.querySelector<HTMLElement>("[data-psp-color-alpha-value]")!;
        const codeEl = wrap.querySelector<HTMLElement>("[data-psp-color-code]")!;

        expect(wrap.dataset.pspColorAlphaEnabled).toBe("1");
        expect(codeEl.textContent).toBe("rgba(53, 117, 240, 0.502)");
        expect(alphaPct.textContent).toBe("50%");

        // Inline alpha slider input previews and change commits
        alphaInput.value = "0.25";
        alphaInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(previews[previews.length - 1]).toBe("rgba(53, 117, 240, 0.25)");
        expect(alphaPct.textContent).toBe("25%");

        alphaInput.dispatchEvent(new Event("change", {bubbles: true}));
        await flushMicrotasks();
        expect(store.get("color-alpha-demo").highlight).toBe("rgba(53, 117, 240, 0.25)");
        expect(onPreviewEnd).toHaveBeenCalledTimes(1);

        // Smooth single-slider-parity gesture on color alpha slider
        const alphaWrap = wrap.querySelector<HTMLElement>("[data-psp-color-alpha-wrap]")!;
        const alphaControl = alphaWrap.querySelector<HTMLElement>("[data-psp-color-alpha-control]")!;
        const alphaTrack = alphaWrap.querySelector<HTMLElement>(".siyuan-settings-panel__color-alpha-track")!;
        expect(alphaWrap.querySelector(".siyuan-settings-panel__color-alpha-thumb")).not.toBeNull();
        vi.spyOn(alphaTrack, "getBoundingClientRect").mockReturnValue({
            left: 0,
            right: 200,
            width: 200,
            top: 0,
            bottom: 28,
            height: 28,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        });

        // 1. Click without horizontal drag does NOT jump alpha
        alphaControl.dispatchEvent(new MouseEvent("mousedown", {button: 0, clientX: 180, clientY: 14, bubbles: true, cancelable: true}));
        document.dispatchEvent(new MouseEvent("mouseup", {button: 0, clientX: 180, clientY: 14, bubbles: true}));
        await flushMicrotasks();
        expect(store.get("color-alpha-demo").highlight).toBe("rgba(53, 117, 240, 0.25)");

        // 2. Vertical touch scroll does NOT hijack scroll or change alpha
        const makeTouch = (clientX: number, clientY: number, identifier = 1) => ({clientX, clientY, identifier}) as Touch;
        const makeTouchEvent = (type: string, touches: Touch[], changedTouches: Touch[] = touches): TouchEvent => {
            const ev = new Event(type, {bubbles: true, cancelable: true}) as unknown as TouchEvent;
            Object.defineProperty(ev, "touches", {value: touches});
            Object.defineProperty(ev, "changedTouches", {value: changedTouches});
            return ev;
        };
        alphaControl.dispatchEvent(makeTouchEvent("touchstart", [makeTouch(50, 100)]));
        const vertMove = makeTouchEvent("touchmove", [makeTouch(52, 130)]);
        document.dispatchEvent(vertMove);
        document.dispatchEvent(makeTouchEvent("touchend", [], [makeTouch(52, 130)]));
        await flushMicrotasks();
        expect(vertMove.defaultPrevented).toBe(false);
        expect(store.get("color-alpha-demo").highlight).toBe("rgba(53, 117, 240, 0.25)");

        // 3. Horizontal drag follows continuously, resists mid-drag sync, supports edge overshoot, and settles smoothly on release
        const nowSpy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
        alphaControl.dispatchEvent(new MouseEvent("mousedown", {button: 0, clientX: 50, clientY: 14, bubbles: true, cancelable: true}));
        // Current alpha is 0.25; drag +7px (+0.035 -> continuous 0.285, snapped to 0.3 with alphaStep 0.05)
        document.dispatchEvent(new MouseEvent("mousemove", {buttons: 1, clientX: 57, clientY: 14, bubbles: true, cancelable: true}));
        expect(alphaWrap.dataset.pspColorAlphaDragging).toBe("true");
        expect(Number(alphaWrap.style.getPropertyValue("--psp-color-alpha"))).toBeCloseTo(0.285, 3);
        expect(alphaPct.textContent).toBe("30%");
        expect(alphaControl.getAttribute("aria-label")).toBe("30%");
        // Mid-drag config sync MUST NOT snap continuous visual alpha back
        await panel.updateItemConfig("color-alpha-demo", {highlight: "rgba(53, 117, 240, 0.3)"});
        expect(Number(alphaWrap.style.getPropertyValue("--psp-color-alpha"))).toBeCloseTo(0.285, 3);
        // Drag past right edge -> damped rubber-band overshoot <= 4px
        document.dispatchEvent(new MouseEvent("mousemove", {buttons: 1, clientX: 400, clientY: 14, bubbles: true, cancelable: true}));
        expect(alphaWrap.style.getPropertyValue("--psp-color-alpha")).toBe("1");
        expect(parseFloat(alphaWrap.style.getPropertyValue("--psp-color-alpha-overshoot"))).toBeGreaterThan(0);
        expect(parseFloat(alphaWrap.style.getPropertyValue("--psp-color-alpha-overshoot"))).toBeLessThanOrEqual(4);
        // Drag back to 0.285 and release -> clears dragging/overshoot and settles cleanly to 0.3
        document.dispatchEvent(new MouseEvent("mousemove", {buttons: 1, clientX: 57, clientY: 14, bubbles: true, cancelable: true}));
        expect(alphaWrap.style.getPropertyValue("--psp-color-alpha-overshoot")).toBe("");
        document.dispatchEvent(new MouseEvent("mouseup", {button: 0, clientX: 57, clientY: 14, bubbles: true}));
        await flushMicrotasks();
        expect(alphaWrap.dataset.pspColorAlphaDragging).toBeUndefined();
        expect(alphaWrap.style.getPropertyValue("--psp-color-alpha")).toBe("0.3");
        expect(store.get("color-alpha-demo").highlight).toBe("rgba(53, 117, 240, 0.3)");
        expect(onPreviewEnd).toHaveBeenCalledTimes(2);
        nowSpy.mockRestore();

        // Fallback modal with alpha slider (useNativePicker: false)
        const trigger = wrap.querySelector<HTMLButtonElement>("[data-psp-color-trigger]")!;
        trigger.click();
        await flushMicrotasks();
        const modalHex = document.querySelector<HTMLInputElement>("[data-psp-color-fb-hex]")!;
        const modalAlpha = document.querySelector<HTMLInputElement>("[data-psp-color-fb-alpha]")!;
        const modalConfirm = document.querySelector<HTMLButtonElement>("[data-psp-color-fb-confirm]")!;
        expect(modalAlpha).toBeTruthy();
        modalAlpha.value = "0.75";
        modalAlpha.dispatchEvent(new Event("input", {bubbles: true}));
        expect(modalHex.value).toBe("rgba(53, 117, 240, 0.75)");
        modalConfirm.click();
        await flushMicrotasks();
        expect(store.get("color-alpha-demo").highlight).toBe("rgba(53, 117, 240, 0.75)");

        panel.dispose();
    });

    it("renders heading, divider, and static/async status rows with progress, refresh, copy, actions, and search", async () => {
        const {plugin} = createMemoryPlugin();
        const onHeadingAction = vi.fn();
        let refreshCount = 0;
        const statusProvider = vi.fn(async () => {
            refreshCount += 1;
            return {
                value: `Connected #${refreshCount}`,
                detail: "Latency 18ms",
                tone: "success" as const,
                badge: "Online",
                progress: 65,
                progressMax: 100,
                copyText: `diag-token-${refreshCount}`,
            };
        });

        const items = [
            defineFieldItem({
                id: "sec-heading",
                category: "general",
                field: {
                    kind: "heading",
                    key: "h1",
                    title: "Diagnostics Section",
                    description: "Health & telemetry overview",
                    level: 1,
                    badge: "Live",
                    badgeTone: "info",
                    actions: [{key: "ping", label: "Ping", onClick: onHeadingAction}],
                },
            }),
            defineFieldItem({
                id: "sec-divider",
                category: "general",
                field: {
                    kind: "divider",
                    key: "div1",
                    label: "Runtime Metrics",
                    variant: "dashed",
                    spacing: "relaxed",
                },
            }),
            defineFieldItem({
                id: "sec-status",
                category: "general",
                field: {
                    kind: "status",
                    key: "conn",
                    title: "Service Connection",
                    description: "Remote endpoint status",
                    statusProvider,
                    copyable: true,
                    pulse: true,
                },
            }),
        ];

        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();

        const root = panel.root!;
        // Heading & divider
        const headingRow = root.querySelector<HTMLElement>('[data-psp-heading="sec-heading::h1"]')!;
        expect(headingRow.textContent).toContain("Diagnostics Section");
        expect(headingRow.textContent).toContain("Live");
        headingRow.querySelector<HTMLButtonElement>('[data-psp-button="sec-heading::ping"]')!.click();
        await flushMicrotasks();
        expect(onHeadingAction).toHaveBeenCalledTimes(1);

        const dividerRow = root.querySelector<HTMLElement>('[data-psp-divider="sec-divider::div1"]')!;
        expect(dividerRow.getAttribute("role")).toBe("separator");
        expect(dividerRow.textContent).toContain("Runtime Metrics");

        // Async status hydrates and supports refresh
        await flushMicrotasks();
        const statusEl = root.querySelector<HTMLElement>('[data-psp-status="sec-status::conn"]')!;
        expect(statusEl.textContent).toContain("Connected #1");
        expect(statusEl.textContent).toContain("Latency 18ms");
        expect(statusEl.textContent).toContain("Online");
        expect(statusEl.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("65");

        const refreshBtn = statusEl.querySelector<HTMLButtonElement>("[data-psp-status-refresh]")!;
        refreshBtn.click();
        await flushMicrotasks();
        const refreshedStatus = root.querySelector<HTMLElement>('[data-psp-status="sec-status::conn"]')!;
        expect(refreshedStatus.textContent).toContain("Connected #2");
        expect(statusProvider).toHaveBeenCalledTimes(2);

        // Global search matches heading, divider label, and status title
        const searchInput = root.querySelector<HTMLInputElement>("[data-psp-search]")!;
        searchInput.value = "Runtime Metrics";
        searchInput.dispatchEvent(new Event("input", {bubbles: true}));
        expect(dividerRow.classList.contains("fn__none")).toBe(false);
        expect(headingRow.classList.contains("fn__none")).toBe(true);
        expect([...dividerRow.querySelectorAll("mark")].map((m) => m.textContent)).toEqual(["Runtime", "Metrics"]);

        panel.dispose();
    });

    it("guards readonly mode and injects P2 CSS into detached settings window", async () => {
        window.siyuan = {config: {readonly: true, system: {}}} as unknown as typeof window.siyuan;
        const {plugin} = createMemoryPlugin();
        const items = [
            defineGroupItem({
                id: "ro-p2",
                category: "general",
                title: "Readonly P2",
                settings: [
                    {
                        kind: "radio",
                        key: "r",
                        title: "Choice",
                        default: "a",
                        options: [{value: "a", label: "A"}, {value: "b", label: "B"}],
                    },
                    {
                        kind: "range",
                        key: "rg",
                        title: "Bounds",
                        default: [10, 90],
                        showInputs: true,
                    },
                ],
            }),
        ];
        const store = new SingleFileConfigStore(plugin as unknown as SiYuanPlugin);
        await store.load(items);
        const panel = new SettingsPanel({
            plugin: plugin as unknown as SiYuanPlugin,
            store,
            categories: [{id: "general", label: "General"}],
            items,
        });
        panel.open();

        const root = panel.root!;
        expect(root.querySelector<HTMLButtonElement>('[data-psp-radio-option="b"]')?.disabled).toBe(true);
        expect(root.querySelector<HTMLButtonElement>('[data-psp-range-thumb="start"]')?.disabled).toBe(true);
        expect(root.querySelector<HTMLInputElement>('[data-psp-range-input="start"]')?.disabled).toBe(true);

        const css = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`)?.textContent ?? "";
        expect(css).toContain("radio-option");
        expect(css).toContain("range-thumb");
        expect(css).toContain("color-alpha");
        expect(css).toContain("status-dot");

        panel.dispose();
        expect(mockState).toBeDefined();
    });
});
