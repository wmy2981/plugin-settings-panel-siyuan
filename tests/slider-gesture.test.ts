import {
    describe,
    expect,
    it,
    vi,
} from "vitest";
import {
    defineFieldItem,
    SettingsPanel,
    SingleFileConfigStore,
    type PanelCategory,
    type SettingsItemInput,
} from "../src";
import {createMemoryPlugin} from "./mocks/siyuan";

const flushMicrotasks = async (): Promise<void> => {
    for (let i = 0; i < 6; i++) {
        await Promise.resolve();
    }
};

const baseCategories: PanelCategory[] = [
    {id: "appearance", label: "外观"},
    {id: "editor", label: "编辑器"},
];

describe("SettingsPanel slider slide-only gesture", () => {
    it("disables click-to-jump, ignores vertical page scroll, and allows horizontal sliding anywhere on the control", async () => {
        const {plugin} = createMemoryPlugin();
        const items: SettingsItemInput[] = [
            defineFieldItem({
                id: "opacity-slider",
                category: "appearance",
                field: {
                    kind: "slider",
                    key: "opacity",
                    title: "不透明度",
                    default: 50,
                    min: 0,
                    max: 100,
                    step: 5,
                    unit: "%",
                    showValue: true,
                },
            }),
            defineFieldItem({
                id: "other-tab-item",
                category: "editor",
                field: {
                    kind: "switch",
                    key: "enabled",
                    title: "编辑器开关",
                    default: false,
                },
            }),
        ];

        const store = new SingleFileConfigStore(plugin as never);
        await store.load(items);

        window.siyuan.config!.system!.os = "android";
        document.body.classList.add("body--mobile");
        const panel = new SettingsPanel({
            plugin: plugin as never,
            store,
            categories: baseCategories,
            items,
        });
        panel.open();
        await flushMicrotasks();

        const styleEl = document.getElementById(`siyuan-settings-panel-css-${panel.scopeId}`);
        expect(styleEl?.textContent).toContain("pointer-events: none;");
        expect(styleEl?.textContent).toContain("touch-action: pan-y;");

        const wrap = panel.root!.querySelector<HTMLElement>('[data-psp-slider-wrap="opacity-slider::opacity"]')!;
        const control = wrap.querySelector<HTMLElement>(".siyuan-settings-panel__slider-control")!;
        const input = wrap.querySelector<HTMLInputElement>('[data-psp-slider="opacity-slider::opacity"]')!;
        const output = wrap.querySelector<HTMLElement>("[data-psp-slider-value]")!;

        vi.spyOn(input, "getBoundingClientRect").mockReturnValue({
            left: 0,
            top: 0,
            right: 200,
            bottom: 28,
            width: 200,
            height: 28,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        });

        const makeTouch = (clientX: number, clientY: number, identifier = 1) => ({clientX, clientY, identifier}) as Touch;
        const makeTouchEvent = (type: string, touches: Touch[], changedTouches: Touch[] = touches): TouchEvent => {
            const ev = new Event(type, {bubbles: true, cancelable: true}) as unknown as TouchEvent;
            Object.defineProperty(ev, "touches", {value: touches});
            Object.defineProperty(ev, "changedTouches", {value: changedTouches});
            return ev;
        };

        // 1. 桌面端点击滑块轨道（无横向滑动）不会改变数值
        control.dispatchEvent(new MouseEvent("mousedown", {bubbles: true, cancelable: true, button: 0, clientX: 20, clientY: 14}));
        document.dispatchEvent(new MouseEvent("mouseup", {bubbles: true, clientX: 20, clientY: 14}));
        control.dispatchEvent(new MouseEvent("click", {bubbles: true, clientX: 20, clientY: 14}));
        await flushMicrotasks();
        expect(input.value).toBe("50");
        expect(store.get("opacity-slider").opacity).toBe(50);

        // 2. 移动端轻点轨道也不会改变数值
        control.dispatchEvent(makeTouchEvent("touchstart", [makeTouch(180, 14)]));
        document.dispatchEvent(makeTouchEvent("touchend", [], [makeTouch(180, 14)]));
        await flushMicrotasks();
        expect(input.value).toBe("50");
        expect(store.get("opacity-slider").opacity).toBe(50);

        // 3. 在滑块上上下滑动页面：锁定纵向，不阻止默认滚动且不改变数值
        control.dispatchEvent(makeTouchEvent("touchstart", [makeTouch(30, 100)]));
        const verticalMove = makeTouchEvent("touchmove", [makeTouch(32, 130)]);
        document.dispatchEvent(verticalMove);
        const subsequentHorizontal = makeTouchEvent("touchmove", [makeTouch(120, 130)]);
        document.dispatchEvent(subsequentHorizontal);
        document.dispatchEvent(makeTouchEvent("touchend", [], [makeTouch(120, 130)]));
        await flushMicrotasks();
        expect(verticalMove.defaultPrevented).toBe(false);
        expect(input.value).toBe("50");
        expect(store.get("opacity-slider").opacity).toBe(50);

        // 4. 在控件任意位置（非圆点）横向触摸滑动：相对起始值平滑调整并提交，且不触发页签切换
        expect(panel.currentTab).toBe("appearance");
        control.dispatchEvent(makeTouchEvent("touchstart", [makeTouch(20, 14)]));
        const horizMove = makeTouchEvent("touchmove", [makeTouch(70, 16)]);
        document.dispatchEvent(horizMove);
        expect(horizMove.defaultPrevented).toBe(true);
        expect(wrap.dataset.pspSliderDragging).toBe("true");
        expect(input.value).toBe("75");
        expect(output.textContent).toBe("75%");
        expect(control.getAttribute("aria-label")).toBe("75%");
        document.dispatchEvent(makeTouchEvent("touchend", [], [makeTouch(70, 16)]));
        await flushMicrotasks();
        expect(wrap.dataset.pspSliderDragging).toBeUndefined();
        expect(store.get("opacity-slider").opacity).toBe(75);
        expect(panel.currentTab).toBe("appearance");

        // 5. 桌面端鼠标在控件任意位置横向拖动：超过阈值后相对起始值平滑调整并提交
        const nowSpy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
        control.dispatchEvent(new MouseEvent("mousedown", {bubbles: true, cancelable: true, button: 0, clientX: 160, clientY: 14}));
        document.dispatchEvent(new MouseEvent("mousemove", {bubbles: true, cancelable: true, buttons: 1, clientX: 120, clientY: 15}));
        expect(input.value).toBe("55");
        expect(output.textContent).toBe("55%");
        document.dispatchEvent(new MouseEvent("mouseup", {bubbles: true, clientX: 120, clientY: 15}));
        await flushMicrotasks();
        expect(store.get("opacity-slider").opacity).toBe(55);
        nowSpy.mockRestore();

        panel.dispose();
        document.body.classList.remove("body--mobile");
    });
});
