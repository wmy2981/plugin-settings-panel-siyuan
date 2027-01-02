# @wmy2981/plugin-settings-panel-siyuan

简体中文 | [English](./README.md)

面向思源笔记插件的可复用原生风格设置面板引擎与可插拔配置存储层。

## 核心特性

- **思源原生 UI 体系与移动端原生抽屉**：基于思源 `--b3-*` 主题变量与原生控件类构建，所有输入类控件统一采用原生 `.b3-text-field` 边框样式，内嵌式清空叉号均默认关闭并支持通过 `clearable` 按需开启。桌面端适配原生弹窗与 Electron 独立设置窗口（`openInWindow`），移动端主面板与所有内置窗口均优先调用思源官方原生底部抽屉 API（`openMobileSheetDialog` 等），旧版不支持时自动回退至 `Dialog` / `Setting`。
- **灵活数据模型与 24 种高度可配置控件**：同时支持**分组型条目**（主行标题 + 可选内联 `switch`/`select`/`segmented`/`slider`/`stepper` + 缩进子行、树形引导线与折叠）与**独立顶层行**（直出单行控件）。全部控件均支持单字段 `disabled`、`richText` 及细粒度特性/参数开关：`switch`、`text`（`inputType`、`secret`、`revealable`、`copyable`、`clearable`、`monospace`、`maxLength`、`autocomplete`、`spellcheck`、`trim`、`validate`）、`password`（`revealable`、`copyable`、`clearable` 默认 `false`、`monospace`、`maxLength`、`trim`、`validate`）、`textarea`（`rows`、`resize`、`maxLength`、`spellcheck`、`copyable`、`clearable`、`monospace`、`validate` 与零依赖 `highlight` 代码语法高亮）、`number`（`min`/`max`/`step`、`unit`、`placeholder`、`clearable`、`monospace`、`validate`）、`slider`（`min`/`max`/`step`、`unit`、`formatValue`、`showValue`、`showTooltip`、`appearance`: `"smooth"` / `"native"`）、`stepper`（`min`/`max`/`step`、`unit`、`editable`、`repeatOnHold`、`pageStep`、`formatValue`）、`select`（静态与同步/异步 `optionsProvider`、`loadingText`/`errorText`、`group` 原生 `<optgroup>`）、`segmented`（`layout`、`animated`、图标、同步/异步 `optionsProvider`）、`chips`（`min`/`max`、`layout`、`showCheckIcon`、同步/异步 `optionsProvider`、`retryable`）、`wheel`（`visibleItems`、`itemHeight`、`layout`、同步/异步 `optionsProvider`、`retryable`）、`tags`（`placeholder`、`separators`、`trim`、`allowDuplicates`、`maxItems`、`clearable`、`showAddButton`、`addOnBlur`、`backspaceToRemove`、`pasteSplit`、`validate`、`layout`）、`hotkey`（`placeholder`、`recordingPlaceholder`、`allowSingleKey`、`clearable` 默认 `false`、`allowReset`、`validate`，兼容独立设置窗口并避让全局搜索快捷键）、`combobox`（展开时传送挂载至 `ownerDocument.body` 避免被滚动/裁切容器截断；支持 `optionsProvider`、`multiple`、`allowCustom`、`clearable` 默认 `false`、`searchable`、`searchPlaceholder`、`searchClearable`、`closeOnSelect`、`maxMenuHeight`、`emptyText`、`maxItems`、`layout`）、`kv-list`（就地 DOM 差量更新完整保留思源原生 `.b3-switch` 过渡动画，复用跨窗口抽屉/弹窗增删改，支持 `enableToggle`、`sortable`、`secretValue`、`addable`/`editable`/`deletable`、`confirmDelete`、`emptyText`、`modalTitleAdd`/`modalTitleEdit`、`maxItems`、`validate`）、`entity`（基于思源内核 HTTP API 的 `notebook` / `document` / `tag` 选择器，支持层级文档树展开、防抖全文检索、自动标题回显、单/多选 `minItems`/`maxItems`、`includeClosed`、`notebookIds`/`excludeNotebooks`、`browseMode`、`maxDepth`/`maxListCount`/`searchLimit`、`allowManualInput`、自定义 `loader`/`filter`/`resolveLabel`/`formatDisplay`、`clearable` 与 `validate`）、`icon`（自动扫描 `ownerDocument` 中 `<symbol id="icon...">` 并支持独立窗口回退 + 分组 Unicode Emoji，支持 `mode`、`defaultTab`、`symbolPrefix`、`symbols`/`excludeSymbols`、自定义 `emojis`、行内 `presets`、`allowCustom`、`confirmOnSelect`、`columns`/`previewSize`/`maxGridHeight`、`showCode`/`showLabelInGrid`、`clearable` 与 `validate`）、`file`（纯浏览器 `<input type="file">` 与拖拽读取/导入控件，支持 `readAs`: `"text"`/`"dataURL"`/`"base64"`/`"json"`/`"none"`、`valueFormat`: `"content"`/`"object"`、`persist: false` 动作模式、`accept`、`multiple`、`maxSizeBytes`/`maxTotalSizeBytes`/`maxFiles`、`encoding`、`showPreview`/`previewMaxLength`、`copyable`/`downloadable`/`clearable`、异步 `validate` 与 `onSelect`）、`date`（`mode`、`min`/`max`/`step`、`required`、`clearable` 默认 `false`、`showIcon`、`pickerTitle`、`locale`、`placeholder`、`formatValue`，优先调用 `openDatePicker` 并兼容旧版降级）、`color`（`clearable` 默认 `false`、`showCode`、`fallbackColor`、`presets`、`pickerTitle`、`placeholder`、`onPreview`/`onPreviewEnd`，优先调用 `openColorPicker` 并兼容旧版降级）、`carousel`（展示/选择双模式、`loop`、`showArrows`、`showIndicators`、`swipeable`、`autoplay`/`autoplayMs`、`onSlideChange`）、`button`（`appearance`、`tone`、`icon`/`iconSvg`、动态文案、内置 `confirm` 二次确认与防重点击）、`note`（安全展示型富文本、`format`、`actions`、`actionsLayout`）与 `custom`（`normalize`、`layout`、`searchText`、`render`/`update`/`destroy`）。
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
- `normalizeHotkey(raw)`、`eventToHotkey(event, isMac?)`、`formatHotkeyDisplay(hotkey, isMac?)`、`hasHotkeyModifier(hotkey)`、`isMacPlatform(doc?)` 与 `copyTextToClipboard(text, ownerDocument?)`：跨平台思源快捷键归一化/展示格式化与独立窗口安全剪贴板写入工具。
- `fetchSiYuanNotebooks`、`fetchSiYuanDocsByPath`、`searchSiYuanDocs`、`fetchSiYuanTags`、`resolveSiYuanDocHPath`、`scanDocumentIconSymbols`、`BUILTIN_EMOJI_GROUPS`、`readBrowserFile`、`matchesFileAccept`、`formatFileSize` 与 `downloadStoredFile`：纯浏览器思源实体拉取/检索、SVG 图标与 Emoji 扫描及本地文件读取/导出工具。

## 完整文档

- [文档导航](./docs/README.zh-CN.md)
- [思源插件接入全流程指南](./docs/integration-guide.zh-CN.md)
- [开发全流程指南](./docs/development.zh-CN.md)
- [架构与内部机制详解](./docs/architecture.zh-CN.md)
- [示例思源插件](./example/README.zh-CN.md)

## 许可证

[MIT](./LICENSE)
