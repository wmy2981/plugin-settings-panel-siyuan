# @wmy2981/plugin-settings-panel-siyuan

简体中文 | [English](./README.md)

面向思源笔记插件的可复用原生风格设置面板引擎与可插拔配置存储层。

## 核心特性

- **思源原生 UI 体系**：基于思源原生 `Setting` 对话框、`--b3-*` 主题变量与原生控件类构建，自动适配桌面端弹窗、移动端底部抽屉（`AdaptiveDialog`）以及 Electron 独立设置窗口（`openInWindow`）。
- **灵活数据模型与 16 种控件**：同时支持**分组型条目**（主行标题 + 可选内联 `switch`/`select`/`segmented`/`slider`/`stepper` + 缩进子行、树形引导线与折叠）与**独立顶层行**（直出单行控件），完整支持 `switch`、`text`、`textarea`（支持可选零依赖 `highlight` 代码语法高亮，按需复用思源宿主 `window.hljs` 并跟随当前亮/暗代码块主题，可配 `wrap`/`maxLength`/`tabSize` 且兼容中文 IME 与独立设置窗口）、`number`（带单位）、`slider`（数值滑块，支持 `min`/`max`/`step`、`unit`、`formatValue`、`showValue` 及防纵向滚动误触、禁用点击跳值的纯滑动交互；通过 `appearance` 可选默认 `"smooth"` 丝滑优化版——GPU 合成自定义轨道与圆点、连续跟手无顿挫、松手平滑落位与边缘阻尼回弹——或 `"native"` 思源原生 `.b3-slider` 样式）、`stepper`（原生思源风格 `−` / 数值 / `+` 步进器，支持 `min`/`max`/`step`、`unit`、`editable`、`formatValue`、长按连发与键盘方向键）、`select`（静态与动态 `optionsProvider`）、`segmented`（复刻思源集市/代码片段页签栏风格的分段滑块，支持 `block`/`row` 布局、可选图标、平滑滑块过渡动画与键盘导航）、`chips`（复用思源原生 `.b3-chips` / `.b3-chip` 的多选芯片 Filter Chip，支持可设为 `0` 的 `min` 与可省略/不限的 `max` 数量限制、图标、勾选态与键盘导航）、`wheel`（原生思源风格滚筒选择器，默认单项高度 `28px` 对齐 `.b3-select`，支持纵向滚动吸附、渐隐遮罩、鼠标滚轮与键盘方向键）、`date`（高度与视觉样式对齐 `.b3-select` 的日历/日期时间/时间选择控件，优先调用思源官方 `openDatePicker` 插件 API，旧版思源自动降级）、`color`（高度与视觉样式对齐 `.b3-select` 的颜色选择控件，优先调用思源官方 `openColorPicker` 插件 API，支持实时预览、快捷预设色板、清空与旧版降级）、`carousel`（展示与选择双模式轮播卡片，支持富文本内容、可配置 `loop` 循环切换、左右箭头、圆点指示器、移动端触摸滑动手势且桌面端禁用拖动切换、键盘导航与展示型可配置 `autoplay` / `autoplayMs` 自动轮播）、`button`（`outline`/`block`、`primary`/`pink`/`danger`、`icon`/`iconSvg`、动态文案、多分类防重点击）、`note`（完整展示型富文本：标题、列表、任务列表、思源风格 Callout 提示块、代码块、表格、占位符、自动链接与短写、配套动作按钮，可用 `format: "plain"` 回退纯文本）与 `custom`（自绘控件与整行自定义区域，内置 `render`/`update`/`destroy` 生命周期）；条目与字段的 `description` 同样内置安全行内富文本渲染（粗体、斜体、高亮、代码、`<kbd>`、安全链接等）。
- **双内置存储 + 自定义适配**：内置 `SingleFileConfigStore`（单文件存储）与 `MultiFileConfigStore`（按条目分文件存储），均默认开启写后读回校验（可关闭）、失败自动回滚、导入/导出/清空，并开放 `SettingsStoreAdapter` 供任意自定义持久化接入。
- **开发者侧全量可配置与热更新**：无全局单例，全部面板自身功能均支持初始化配置与运行时热更新（`setLayout`、`setWindowMode`、`setSearchEnabled`、`setCollapseMode`、`setMobileNewTabBar`、`setDisableTextSelection`、`setShowUnavailable`、`refresh`、`updateConfig` 等）：
  - 多页签 / 扁平化 / 无分类单页布局（含 `hideSingleTab`）
  - 全局搜索（`Ctrl/Cmd+F`、`/`、`Esc` 快捷键、多语联合索引、防 XSS `<mark>` 高亮、搜索前后滚动位置恢复）
  - 设置项折叠（高度/透明度平滑过渡、RTL 左右方向键、从关到开自动展开、单文件持久化、批量折叠/展开）
  - 移动端新版页签交互（自适应宽度、边缘渐隐、左右快捷滚动箭头、内容区左右滑动切换页签）
  - 不可用设置灰显（`enabled`、`frontends`、`minAppVersion`、`maxAppVersion`、自定义 `unavailableReason`、按需只读回显磁盘旧配置、搜索末尾独立分组）
  - 改完即落盘（可配防抖时长、在途输入保护、写盘失败回滚控件、只读/发布模式保护）
  - 可选 `createPanelSettingsItems()` 工厂：按需把面板自身任意几项开关暴露到指定分类中给终端用户切换
- **内置 23 种语言包**：随包内置完整 23 语种面板文案，自动跟随思源语言并支持局部覆写；所有条目与字段文案同时兼容纯文本与 i18n key 自动解析。
- **多插件样式隔离与深度自定义**：运行时自动向 `dialog.element.ownerDocument` 注入样式（天然支持独立设置窗口与插件热重载），并按插件名自动作用域隔离，开放 `--psp-*` CSS 设计变量（`style.vars`）、`classPrefix`、`customCss`、面板/分类/条目/字段 `className` 钩子与 `onOpen`/`onRender`/`onTabChange`/`onClose` 生命周期回调。

## 安装

```bash
pnpm add @wmy2981/plugin-settings-panel-siyuan
```

Peer 依赖：`siyuan >= 1.3.1`。

## 快速开始

```ts
import {Plugin} from "siyuan";
import {
    createPanelSettingsItems,
    defineFieldItem,
    defineGroupItem,
    registerSettingsWindowBridge,
    SettingsPanel,
    SingleFileConfigStore,
    unregisterSettingsWindowBridge,
    type PanelCategory,
    type SettingsItemInput,
} from "@wmy2981/plugin-settings-panel-siyuan";

const categories: PanelCategory[] = [
    {id: "general", label: "常规", icon: "iconSettings"},
    {id: "panel", label: "插件自身", icon: "iconPlugin"},
];

export default class MyPlugin extends Plugin {
    private store!: SingleFileConfigStore;
    private panel!: SettingsPanel;
    private unbindBuiltin?: () => void;

    async onload(): Promise<void> {
        registerSettingsWindowBridge();

        // 可选：把面板自身功能按需暴露给终端用户
        const builtin = createPanelSettingsItems({
            category: "panel",
            include: ["search", "collapse", "layout", "windowMode", "mobileNewTabBar", "showUnavailable", "disableTextSelection"],
        });

        const items: SettingsItemInput[] = [
            defineGroupItem({
                id: "blur",
                category: "general",
                title: "Modal 遮罩模糊",
                description: "给弹窗遮罩添加高斯模糊",
                settings: [
                    {kind: "switch", key: "enabled", title: "启用", default: false},
                    {kind: "number", key: "radius", title: "模糊半径", default: 8, min: 0, max: 40, unit: "px"},
                ],
            }),
            defineFieldItem({
                id: "endpoint",
                category: "general",
                field: {
                    kind: "text",
                    key: "url",
                    title: "服务地址",
                    default: "https://example.com",
                },
            }),
            ...builtin.items,
        ];

        this.store = new SingleFileConfigStore(this, {storageName: "settings"});
        await this.store.load(items);

        this.panel = new SettingsPanel({
            plugin: this,
            store: this.store,
            categories,
            items,
            layout: "tabs",
            search: {enabled: true},
            collapse: {mode: "collapsed"},
            rememberTab: true,
        });
        this.unbindBuiltin = builtin.bind(this.panel, this.store);
    }

    openSetting(): void {
        this.panel.open();
    }

    onunload(): void {
        unregisterSettingsWindowBridge();
        this.unbindBuiltin?.();
        this.panel?.dispose();
        this.store?.dispose();
    }
}
```

## 配套工具导出

- `openExternalLink(href, event?)`：跳转前向已加载插件派发 `open-link` 事件，未被拦截再打开外链。
- `preheatDialogLayer(dialog, classPrefix?)`：在弹窗入场过渡前预热图层，避免移动端拆层闪烁。
- `showMessageInDocument(doc, text, timeout?, type?)`、`openDialogInDocument(target, options)`、`openMobileSheetDialogInDocument(target, options)`、`openInputDialogInDocument(target, options)`、`confirmInDocument(target, ...)` 与 `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`（兼容既有 `registerWindowShowMessage()` / `unregisterWindowShowMessage()`）：支持 Electron 独立设置窗口的跨窗口 toast 与弹窗路由。
- `renderRichBlock(text, options?)`、`renderRichInline(text, options?)`、`stripRichText(text, options?)`、`escapeHtml(value)`、`isSafeLinkHref(raw)` 与 `isSafeImageSrc(raw)`：安全展示型富文本渲染及链接/图片协议校验工具。

## 完整文档

- [文档导航](./docs/README.zh-CN.md)
- [思源插件接入全流程指南](./docs/integration-guide.zh-CN.md)
- [开发全流程指南](./docs/development.zh-CN.md)
- [架构与内部机制详解](./docs/architecture.zh-CN.md)
- [示例思源插件](./example/README.zh-CN.md)

## 许可证

[MIT](./LICENSE)
