# 思源插件接入全流程指南

简体中文 | [English](./integration-guide.md)

本文面向使用 `@wmy2981/plugin-settings-panel-siyuan` 的思源笔记插件开发者，提供从安装配置到高级定制的完整接入手册。

## 1. 安装与前置条件

### 安装依赖

```bash
pnpm add @wmy2981/plugin-settings-panel-siyuan
```

- Peer 依赖：`siyuan >= 1.3.1`（在你的插件构建配置中，`siyuan` 必须保持为 external，由思源宿主运行时注入）。
- Node / 构建工具：提供 ESM（`dist/index.js`）、CJS（`dist/index.cjs`）和 TypeScript 类型声明（`dist/index.d.ts` / `dist/index.d.cts`），可直接配合 Vite / esbuild / Rollup 打包进插件的 `index.js`。

### 启用独立设置窗口支持（可选，推荐）

如果你希望插件支持思源 3.8.7+ 的「在独立窗口中打开设置界面」：

1. 在插件的 `plugin.json` 中声明：
   ```json
   {
     "settingsWindow": true
   }
   ```
2. 在插件入口的 `onload()` / `onunload()` 中调用跨窗口桥接（同时覆盖 toast 与弹窗）：
   ```ts
   import {
       registerSettingsWindowBridge,
       unregisterSettingsWindowBridge,
   } from "@wmy2981/plugin-settings-panel-siyuan";
   ```
   （原有的 `registerWindowShowMessage()` / `unregisterWindowShowMessage()` 保持完全兼容，并会自动一并登记弹窗桥接。）

## 2. 最小完整接入示例

```ts
import {Plugin} from "siyuan";
import {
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
    {id: "appearance", label: "外观", icon: "iconTheme"},
];

const items: SettingsItemInput[] = [
    // 分组型条目：主行内联开关 + 缩进子行（带树形引导线与折叠）
    defineGroupItem({
        id: "modal-blur",
        category: "appearance",
        title: "弹窗遮罩模糊",
        description: "为弹窗背景添加高斯模糊效果",
        settings: [
            {kind: "switch", key: "enabled", title: "启用", default: false},
            {kind: "number", key: "radius", title: "模糊半径", default: 8, min: 0, max: 40, unit: "px"},
        ],
    }),
    // 独立顶层行：不包主行、无子行缩进，直接渲染单行控件
    defineFieldItem({
        id: "api-endpoint",
        category: "general",
        field: {
            kind: "text",
            key: "url",
            title: "服务地址",
            description: "自定义后端接口 URL",
            placeholder: "https://example.com/api",
            default: "",
        },
    }),
];

export default class MySiYuanPlugin extends Plugin {
    private store!: SingleFileConfigStore;
    private panel!: SettingsPanel;

    async onload(): Promise<void> {
        registerSettingsWindowBridge();
        this.store = new SingleFileConfigStore(this, {storageName: "settings"});
        await this.store.load(items);

        this.panel = new SettingsPanel({
            plugin: this,
            store: this.store,
            categories,
            items,
            onChange: (itemId, config) => {
                // 任意配置通过面板落盘后即时响应
                this.applySetting(itemId, config);
            },
        });
    }

    openSetting(): void {
        this.panel.open();
    }

    onunload(): void {
        unregisterSettingsWindowBridge();
        this.panel?.dispose();
        this.store?.dispose();
    }

    private applySetting(_itemId: string, _config: Record<string, unknown>): void {
        // 按最新配置更新业务功能
    }
}
```

## 3. 选择存储策略

本库内置两种持久化引擎，并允许传入完全自定义的适配器：

### 3.1 单文件存储（`SingleFileConfigStore`）

所有条目配置以 `{ [itemId]: ItemConfig }` 形式存在单个文件（默认 `data/storage/petal/<插件名>/settings`），适合绝大多数思源插件。

```ts
const store = new SingleFileConfigStore(plugin, {
    storageName: "settings", // 默认 "settings"
    verifyWrite: true,       // 默认 true：写盘后立即读回核对，不一致自动回滚内存态
});
await store.load(items);
```

### 3.2 按条目分文件存储（`MultiFileConfigStore`）

每个条目独立落盘为 `${filePrefix}${itemId}`（默认 `feature-<id>`），适合功能众多、需独立重置或按文件同步的大型插件：

```ts
const store = new MultiFileConfigStore(plugin, {
    filePrefix: "feature-",
    verifyWrite: true,
    allItems: items, // 供 importMany 校验未在当前端加载的条目 schema
});
await store.load(items); // 内部先并发预读（并发上限 4），再按顺序注册归一化
```

### 3.3 自定义适配器（`SettingsStoreAdapter`）

若插件已有自己的配置管理、加密存储或内存态存储，只需实现最小接口即可无缝接入：

```ts
import type {SettingsStoreAdapter} from "@wmy2981/plugin-settings-panel-siyuan";

const customStore: SettingsStoreAdapter = {
    get: (itemId) => myConfigMap.get(itemId) ?? {},
    patch: async (itemId, patch) => {
        await mySave(itemId, patch);
    },
    subscribe: (itemId, listener) => mySubscribe(itemId, listener),
    readRaw: async (itemId) => myReadDiskRaw(itemId), // 可选：不可用条目只读回显磁盘旧值
    exportAll: async () => myExport(),                // 可选：ActionContext.exportConfigs
    importMany: async (data) => myImport(data),       // 可选：ActionContext.importConfigs
    clearAll: async () => myClearAll(),               // 可选：ActionContext.clearAllConfigs
};
```

## 4. 条目模型与 37 种控件写法

### 4.1 分组型条目 vs 独立顶层行

1. **分组型条目（`defineGroupItem` / `kind: "group"`）**：
   - `inlineControl: "auto"`（默认）：自动把 `key === "enabled"` 的 `switch` 提到主行右侧；若无此开关且声明了 `isEnabled`，则将首个 `select` 或行内 `segmented`（`layout: "row"`）提到主行右侧；其余字段自动作为带树形引导线的缩进子行并支持折叠。
   - `inlineControl: "none"`：所有字段均作为子行渲染，主行仅显示标题与说明。
   - `inlineControl: "<fieldKey>"`：指定某个 `switch`、`select`、`segmented`、`slider` 或 `stepper` 字段提到主行右侧。
   - `category` 支持传数组（如 `category: ["appearance", "editor"]`），同一条目会在多个页签同时渲染、共享一份配置与按钮防重锁。
2. **独立顶层行（`defineFieldItem` / `kind: "field"`）**：
   - 不渲染父主行，也不带子行缩进与引导线，适合扁平的参数行或单按钮/说明行。

### 4.2 37 种控件字段示例

```ts
const allFields: SettingField[] = [
    // 1. 开关
    {kind: "switch", key: "enabled", title: "启用", description: "功能总开关", default: false},
    // 2. 单行文本（支持可选 secret、copyable、clearable、monospace 与失焦触发的 validate 校验；报错固定显示在输入框下方且不引起位移）
    {
        kind: "text",
        key: "endpoint",
        title: "服务地址",
        placeholder: "https://api.example.com",
        default: "",
        copyable: true,
        clearable: true,
        monospace: true,
        validate: (v) => (!v || /^https?:\/\//.test(v) ? null : "URL 格式无效"),
    },
    // 3. 密钥/密码框（默认掩码、autocomplete="off"、显隐切换、一键复制、等宽字体与行内校验；内嵌清空叉号默认关闭）
    {
        kind: "password",
        key: "apiKey",
        title: "API 密钥",
        placeholder: "sk-...",
        clearable: true,
        default: "",
        validate: (v) => (!v || v.startsWith("sk-") ? null : "需以 sk- 开头"),
    },
    // 4. 多行文本（整行铺开；支持可选 copyable/clearable/monospace/validate 与零依赖宿主 `window.hljs` 代码高亮）
    {
        kind: "textarea",
        key: "rules",
        title: "规则列表",
        rows: 5,
        placeholder: "一行一条",
        default: "",
        copyable: true,
        clearable: true,
        // 可选：传语言名字符串（如 "css" / "json"）或 { language, wrap?, maxLength?, tabSize? }
        // 按需复用思源宿主 window.hljs 并自动跟随思源当前亮/暗代码块高亮主题；省略时渲染原生裸 <textarea> 零额外开销；
        // 可通过 CSS 变量 `--psp-code-bg` 覆写高亮区背景色。
        highlight: {language: "css", wrap: false, maxLength: 32768, tabSize: 4},
    },
    // 5. 数字（支持 min/max/step 与单位）
    {kind: "number", key: "timeout", title: "超时时间", default: 3000, min: 500, max: 30000, step: 100, unit: "ms"},
    // 6. 数值滑块（默认 appearance: "smooth" 丝滑优化版，亦可选 "native" 思源原生 .b3-slider；均内置防纵向滚动误触与禁用点击跳值的纯滑动手势）
    {
        kind: "slider",
        key: "opacity",
        title: "不透明度",
        description: "默认采用丝滑优化版数值滑块调整透明度",
        default: 90,
        min: 20,
        max: 100,
        step: 5,
        unit: "%",
        appearance: "smooth", // 可省略，默认 "smooth"；设为 "native" 使用思源原生 .b3-slider 样式
    },
    // 7. 步进器（原生 − / 数值 / + 步进控件，支持 min/max/step、unit、editable、formatValue、长按连发与方向键）
    {
        kind: "stepper",
        key: "edgeOffset",
        title: "角落边距",
        description: "按 4px 步长调整边距",
        default: 16,
        min: 8,
        max: 48,
        step: 4,
        unit: "px",
    },
    // 8. 下拉选择（静态 options 或同步/异步 optionsProvider，内置加载态与错误回退；option.group 渲染原生 <optgroup>）
    {
        kind: "select",
        key: "notebook",
        title: "目标笔记本",
        default: "",
        optionsProvider: async () => (await fetchNotebooks()).map((nb) => ({
            value: nb.id,
            label: nb.name,
            group: nb.closed ? "已关闭" : "已打开",
        })),
    },
    // 9. 分段滑块（复刻思源集市/代码片段页签栏风格，整体高度 28px 对齐 .b3-select，默认整行 layout: "block"，亦支持行内 layout: "row"、图标与同步/异步 optionsProvider）
    {
        kind: "segmented",
        key: "snippetType",
        title: "代码片段类型",
        description: "支持平滑滑块过渡动画与方向键导航",
        default: "css",
        options: [
            {value: "css", label: "CSS", icon: "iconCode"},
            {value: "js", label: "JS"},
        ],
    },
    // 10. 多选芯片 Filter Chip（复用思源原生 .b3-chips / .b3-chip，高度 28px 对齐 .b3-select；min 默认 0 允许全取消，max 省略/undefined/Infinity 表示不限；支持异步 optionsProvider 与重试）
    {
        kind: "chips",
        key: "visibleOn",
        title: "生效场景",
        description: "选择任意数量的生效场景",
        default: ["desktop"],
        min: 0,
        options: [
            {value: "desktop", label: "桌面端", icon: "iconLayout"},
            {value: "mobile", label: "移动端", icon: "iconPhone"},
            {value: "dock", label: "停靠栏", icon: "iconDock"},
        ],
    },
    // 11. 滚筒选择器（纵向滚动吸附滚轮，默认单项高度 itemHeight: 28 对齐 .b3-select，支持 visibleItems、同步/异步 optionsProvider、鼠标滚轮与键盘方向键）
    {
        kind: "wheel",
        key: "cadence",
        title: "刷新周期",
        default: "15m",
        visibleItems: 3,
        options: [
            {value: "5m", label: "每 5 分钟"},
            {value: "15m", label: "每 15 分钟"},
            {value: "60m", label: "每小时"},
        ],
    },
    // 12. 自由标签列表（自由输入新增、粘贴按行/逗号/分号或自定义分隔符批量拆分、去重、maxItems 与行内校验）
    {
        kind: "tags",
        key: "ignoreDomains",
        title: "忽略域名列表",
        placeholder: "输入域名后按回车添加...",
        default: ["localhost"],
        maxItems: 20,
    },
    // 13. 快捷键录制器（归一化为思源标准 ⌃⌥⇧⌘ 字符串，兼容独立设置窗口并避让全局搜索快捷键，支持清空与重置）
    {
        kind: "hotkey",
        key: "triggerHotkey",
        title: "触发快捷键",
        default: "⌥⇧P",
    },
    // 14. 可搜索下拉/组合框（桌面端传送挂载至 ownerDocument.body，移动端采用思源原生半屏底部抽屉；支持关键词过滤、分组、副标题说明、同步/异步 optionsProvider、单选/多选及上限灰态、allowCustom 自由输入与内嵌 clearable）
    {
        kind: "combobox",
        key: "model",
        title: "AI 模型",
        default: "gpt-4o",
        allowCustom: true,
        clearable: true,
        searchClearable: true,
        options: [
            {value: "gpt-4o", label: "GPT-4o", group: "OpenAI", description: "高速多模态"},
            {value: "claude-3.7", label: "Claude 3.7", group: "Anthropic", description: "深度推理"},
        ],
    },
    // 15. 动态键值对列表（复用跨窗口抽屉/弹窗增删改、就地更新保留原生开关动画，支持 enableToggle、sortable、secretValue、addable/editable/deletable 与 confirmDelete / confirmDeleteTitle / confirmDeleteText）
    {
        kind: "kv-list",
        key: "headers",
        title: "自定义请求头",
        enableToggle: true,
        sortable: true,
        default: [{key: "Accept", value: "application/json", enabled: true}],
    },
    // 16. 思源实体选择器（支持 notebook / 层级与检索 document / 工作空间 tag；默认图标自动跟随思源「使用 SVG 图标」设置、无闪烁刷新，支持单/多选 minItems/maxItems 灰态约束、includeClosed、notebookIds/excludeNotebooks、browseMode、maxDepth/maxListCount/searchLimit/searchDebounceMs、allowManualInput、自定义 loader/filter/resolveLabel/formatDisplay、clearable 与 validate）
    {
        kind: "entity",
        key: "targetDoc",
        title: "模板文档",
        entityType: "document",
        default: "",
        browseMode: "both",
        maxDepth: 4,
        searchLimit: 25,
        searchDebounceMs: 200,
        showPath: true,
        clearable: true,
    },
    // 17. 思源图标 / Emoji 选择器（扫描 ownerDocument 中 <symbol id="icon..."> 并对齐思源宿主全量 window.siyuan.emojis 及自定义图片表情；去重展示标签、严格校验自定义输入，支持 mode、defaultTab、symbolPrefix、symbols/excludeSymbols、自定义 emojis、正方形行内 presets、allowCustom、confirmOnSelect、columns/previewSize/maxGridHeight、showCode/showLabelInGrid、clearable 与 validate）
    {
        kind: "icon",
        key: "dockIcon",
        title: "停靠栏图标",
        default: "iconSparkles",
        mode: "both",
        presets: ["iconSparkles", "iconSettings", "🚀", "📚"],
        allowCustom: true,
        clearable: true,
        columns: 8,
        previewSize: 18,
    },
    // 18. 纯浏览器本地文件读取 / 导入控件（基于原生 <input type="file"> 与拖拽，零 Node/Electron API 依赖；支持 readAs: "text"|"dataURL"|"base64"|"json"|"none"、valueFormat: "content"|"object"、persist: false 动作模式、accept、multiple、maxSizeBytes/maxTotalSizeBytes/maxFiles、showPreview、copyable、downloadable、clearable、同步/异步 validate 与 onSelect）
    {
        kind: "file",
        key: "brandImage",
        title: "品牌图标",
        default: null,
        valueFormat: "object",
        readAs: "dataURL",
        accept: "image/png,image/jpeg,image/webp",
        maxSizeBytes: 512 * 1024,
        dragDrop: true,
        showPreview: true,
        clearable: true,
        layout: "block",
    },
    // 19. 日历/时间选择（统一原生 .b3-text-field 边框样式；优先调用思源 openDatePicker 插件 API，旧版自动降级；内嵌清空叉号默认关闭）
    {
        kind: "date",
        key: "startDate",
        title: "开始日期",
        default: "",
        mode: "date",
        clearable: true,
    },
    // 20. 颜色选择（统一原生 .b3-text-field 边框样式；支持预设色板、实时预览、可选 clearable/copyable、Alpha 透明度滑块与 HEX8/RGBA/HSLA 格式、原生 openColorPicker 及降级弹窗）
    {
        kind: "color",
        key: "accent",
        title: "强调色",
        default: "rgba(53, 117, 240, 0.5)",
        alpha: true,
        format: "rgba",
        alphaStep: 0.05,
        showAlphaSlider: true,
        showAlphaPercent: true,
        copyable: true,
        clearable: true,
        presets: ["rgba(53, 117, 240, 0.5)", "rgba(46, 158, 91, 0.8)", "rgba(224, 82, 82, 0.7)"],
    },
    // 21. 带选项说明的单选组（支持 card/list 外观、vertical/horizontal/grid 排列、网格列数、徽章、图标、单项禁用、allowDeselect 与异步 optionsProvider）
    {
        kind: "radio",
        key: "syncStrategy",
        title: "同步策略",
        default: "balanced",
        appearance: "card",
        direction: "grid",
        columns: 2,
        allowDeselect: false,
        options: [
            {value: "balanced", label: "均衡模式", description: "按间隔自动后台同步。", badge: "推荐", icon: "iconSparkles"},
            {value: "manual", label: "手动同步", description: "仅在手动触发时同步。"},
            {value: "legacy", label: "旧版引擎", description: "单项禁用态示例。", disabled: true},
        ],
    },
    // 22. 双端区间滑块（与单数字滑块一致的丝滑手势、GPU 合成跟手与边缘回弹；支持 min/max/step、minGap/maxGap、pushable、allowCross、draggableTrack、刻度标尺、双数值输入框与 formatValue/formatRange）
    {
        kind: "range",
        key: "wordRange",
        title: "目标字数区间",
        default: [200, 800],
        min: 0,
        max: 1000,
        step: 50,
        minGap: 100,
        pushable: true,
        draggableTrack: true,
        showValue: true,
        showInputs: true,
        showTicks: true,
        tickCount: 5,
        unit: " 字",
    },
    // 23. 分区标题（非持久化布局元素：支持 1/2/3 级视觉层级、图标、徽章及配色、对齐方式、分割线、紧凑模式与右侧快捷动作）
    {
        kind: "heading",
        key: "sectionDiag",
        title: "运行诊断",
        description: "服务连通性与缓存指标概览。",
        level: 2,
        icon: "iconSparkles",
        badge: "实时",
        badgeTone: "info",
        divider: true,
    },
    // 24. 分割线（非持久化分隔元素：支持可选内嵌文字、对齐方式、solid/dashed/dotted 线型、compact/normal/relaxed 留白与缩进）
    {
        kind: "divider",
        key: "sepRuntime",
        label: "运行指标",
        labelAlign: "center",
        variant: "dashed",
        spacing: "normal",
    },
    // 25. 只读状态行（非持久化展示元素：支持静态文案、同步函数或异步 statusProvider，含状态圆点/呼吸动效、徽章、详情、进度条、复制、一键刷新与配套动作）
    {
        kind: "status",
        key: "serviceHealth",
        title: "服务连通状态",
        tone: "success",
        pulse: true,
        copyable: true,
        refreshable: true,
        statusProvider: async () => ({
            value: "已连接（18 ms）",
            detail: "工作空间索引缓存就绪",
            tone: "success",
            badge: "在线",
            progress: 82,
            progressMax: 100,
        }),
    },
    // 26. 轮播（省略 default/selectable 为展示型，提供 default 或 selectable: true 为选择持久化型；loop 默认 true，设为 false 可关闭首尾循环并在边界禁用箭头；仅移动端支持触摸拖动切换，桌面端通过箭头/指示点/键盘切换；展示型支持 autoplay: true / autoplayMs（默认 5000ms）自动播放；支持 onSlideChange 回调）
    {
        kind: "carousel",
        key: "preset",
        title: "风格预设",
        default: "native",
        loop: true,
        slides: [
            {value: "native", title: "思源原生", badge: "默认", description: "遵循 `--b3-*` 主题令牌。"},
            {value: "minimal", title: "极简轻量", description: "适合**专注写作**场景。"},
        ],
        onSlideChange: (value, _index, ctx) => ctx.showMessage(`当前选中：${value}`),
    },
    // 展示型轮播启用自动播放（悬停/聚焦/触摸时自动暂停，并遵守系统减少动态效果设置）
    {
        kind: "carousel",
        key: "highlights",
        title: "功能亮点",
        loop: true,
        autoplay: true,
        autoplayMs: 4000,
        slides: [
            {value: "tip-1", title: "快捷提示", description: "支持**富文本**排版与卡片内动作按钮。"},
            {value: "tip-2", title: "自动暂停", description: "鼠标悬停或获得焦点时自动暂停，选择型模式不会自动切换。"},
        ],
    },
    // 27. 动作按钮（outline 默认 / block 块状 + primary / pink / danger + 图标 + 动态文案）
    {
        kind: "button",
        key: "export",
        title: "导出配置",
        description: "将当前全部设置导出为 JSON",
        label: (ctx) => ctx.i18n("导出"),
        appearance: "outline",
        onClick: async (ctx) => {
            const data = await ctx.exportConfigs();
            ctx.showMessage(`已导出 ${Object.keys(data).length} 项配置`);
        },
    },
    // 28. 只读说明块（支持安全展示型富文本：标题、Callout 提示块、列表、表格、代码块、{变量} 替换、自动链接、format: "rich" | "plain" 与配套 actions）
    {
        kind: "note",
        key: "about",
        text: "当前版本：**{version}**\n项目地址：{repo}\n\n> [!TIP] 提示\n> 按下 <kbd>Ctrl</kbd>+<kbd>F</kbd> 可快速搜索设置。",
        values: {version: "1.0.0", repo: "https://github.com/wmy2981/demo"},
        labels: {repo: "wmy2981/demo"},
        actions: [
            {
                key: "star",
                label: "GitHub 点星",
                appearance: "block",
                tone: "primary",
                icon: "iconGithub",
                onClick: () => openExternalLink("https://github.com/wmy2981/demo"),
            },
        ],
    },
    // 29. 自绘控件（支持行内右侧槽 layout: "row" 或整行自绘 layout: "block"，以及 update/destroy 生命周期）
    {
        kind: "custom",
        key: "accentColor",
        title: "强调色",
        description: "自定义主题强调色",
        default: "#3575f0",
        normalize: (raw) => (typeof raw === "string" && /^#[0-9a-f]{6}$/i.test(raw) ? raw : "#3575f0"),
        searchText: "颜色 配色 调色板",
        render: (ctx) => {
            const input = ctx.ownerDocument.createElement("input");
            input.type = "color";
            input.value = String(ctx.value ?? "#3575f0");
            input.disabled = ctx.disabled;
            const onInput = () => void ctx.setValue(input.value);
            input.addEventListener("input", onInput);
            ctx.container.append(input);
            return {
                update: (next) => {
                    input.value = String(next.value ?? "#3575f0");
                },
                destroy: () => input.removeEventListener("input", onInput),
            };
        },
    },
    // 30. 结构化对象列表（跨窗口弹窗/移动端抽屉多字段表单、行内开关、拖拽排序、复制、uniqueBy 与确认删除）
    {
        kind: "object-list",
        key: "providers",
        title: "AI 服务商列表",
        default: [{name: "OpenAI", endpoint: "https://api.openai.com/v1", enabled: true, timeout: 30_000}],
        titleField: "name",
        subtitleField: "endpoint",
        enabledField: "enabled",
        uniqueBy: "name",
        duplicatable: true,
        searchable: true,
        confirmDelete: true,
        fields: [
            {kind: "text", key: "name", label: "名称", required: true, width: "half"},
            {kind: "switch", key: "enabled", label: "启用", default: true, width: "half"},
            {kind: "text", key: "endpoint", label: "接口地址", inputType: "url"},
            {kind: "password", key: "apiKey", label: "API 密钥"},
            {kind: "duration", key: "timeout", label: "超时时长", storageUnit: "ms", default: 30_000},
        ],
    },
    // 31. 可排序勾选列表（支持 { id, enabled }[] 与 string[] 双格式、拖拽手柄、锁定固定项、批量操作与重置）
    {
        kind: "sortable-list",
        key: "toolbarOrder",
        title: "工具栏模块顺序",
        indicator: "switch",
        showEnabledCount: true,
        showReset: true,
        default: [{id: "search", enabled: true}, {id: "outline", enabled: true}, {id: "graph", enabled: false}],
        options: [
            {id: "search", label: "全局搜索", icon: "iconSearch", locked: true},
            {id: "outline", label: "文档大纲", icon: "iconAlignCenter"},
            {id: "graph", label: "关系图谱", icon: "iconGraph", code: "beta"},
        ],
    },
    // 32. 多选框组与大列表开关筛选（卡片/列表/网格、实时检索、全选/清空/反选、仅看已选、限高滚动、行尾 code/count 与就地差量更新）
    {
        kind: "checkbox-group",
        key: "iconSets",
        title: "图标集开关",
        appearance: "list",
        indicator: "switch",
        searchable: true,
        batchActions: true,
        showSelectedCount: true,
        showSelectedOnlyToggle: true,
        maxHeight: 240,
        default: ["lucide"],
        options: [
            {value: "lucide", label: "Lucide", code: "lucide", count: 1520},
            {value: "tabler", label: "Tabler Icons", code: "tabler", count: 5640},
        ],
    },
    // 33. 带单位换算的时长控件（ms / s / min / h / d 自由切换，内部统一按 storageUnit 持久化）
    {
        kind: "duration",
        key: "cacheTtl",
        title: "缓存 TTL",
        default: 300_000,
        storageUnit: "ms",
        units: ["ms", "s", "min", "h", "d"],
        min: 500,
        showConvertedHint: true,
        presets: [{value: 30, unit: "s"}, {value: 5, unit: "min"}],
    },
    // 34. 日期 / 时间区间选择器（内置起止先后校验，支持 time 模式跨午夜时段）
    {
        kind: "date-range",
        key: "quietHours",
        title: "免打扰时段",
        mode: "time",
        allowCrossMidnight: true,
        default: {start: "23:00", end: "07:00"},
    },
    // 35. 轻量周期 / 定时选择器（固定间隔 / 每天 / 每周 / 每月 / Cron，支持对象与 5 段 Cron 持久化及未来触发预览）
    {
        kind: "schedule",
        key: "autoBackup",
        title: "自动备份周期",
        default: {enabled: true, mode: "weekly", time: "09:00", weekdays: [1, 3, 5]},
        allowDisable: true,
        showCronPreview: true,
        showNextRuns: 3,
    },
    // 36. 独立语义提示条（支持 StatusTone、subtle/outlined/left-accent 变体、关闭按钮与内联动作；note 同样支持 tone/variant）
    {
        kind: "alert",
        key: "syncTip",
        title: "提示",
        text: "配置修改后将立即落盘生效。",
        tone: "info",
        variant: "left-accent",
        closable: true,
    },
    // 37. 四向间距盒子（inline/box 布局、全向/轴向联动、多单位切换、快捷预设与重置）
    {
        kind: "spacing",
        key: "cardPadding",
        title: "卡片内边距",
        default: {top: 12, right: 16, bottom: 12, left: 16, unit: "px"},
        units: ["px", "rem", "em", "%"],
        linkMode: "axis",
        layout: "box",
        showReset: true,
    },
];
```

> **既有控件增量增强说明**：
> - `entity`：`entityType` 新增 `"template"`（`/api/search/searchTemplate`）、`"workspace-file"`（`/api/file/readDir` 目录树）、`"block"`（`/api/search/fullTextSearchBlock`）与 `"av"`（`/api/av/searchAttributeView`）。
> - `text` / `textarea`：新增 `variables`、`variablesLabel`、`variablesPosition`、`variablesInsertMode` 与 `variablesMaxVisible`，支持点击占位符芯片在光标处插入（兼容 `textarea` 语法高亮叠层）。
> - `note`：新增可选 `tone`、`variant` 与 `icon`，可直接作为语义提示条使用。

### 4.3 条目可用性控制与自定义不可用原因

任意条目都可声明以下约束，不满足时默认隐藏；当面板开启 `unavailable.show` 后灰显在页签底部并逐条列出所有命中原因：

```ts
defineGroupItem({
    id: "desktop-only-feature",
    category: "general",
    title: "桌面端专属功能",
    enabled: true,                         // 设为 false -> 「已被开发者禁用」
    frontends: ["electron-desktop"],       // 适用端：desktop / electron-desktop / mobile / []
    minAppVersion: "3.8.7-alpha.2",        // 最低思源版本（闭区间）
    maxAppVersion: "3.9.9",                // 最高思源版本（闭区间）
    unavailableReason: () => (!isSyncOn() ? "请先开启思源同步" : null), // 自定义原因钩子
    settings: [{kind: "switch", key: "enabled", title: "启用", default: false}],
});
```

## 5. 开发者侧全量配置项与热更新 API

### 5.1 初始化配置总览（`SettingsPanelOptions`）

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `title` | `plugin.displayName \|\| plugin.name` | 弹窗标题（支持纯文本或 i18n key） |
| `categories` | `[]` | 分类页签列表；省略或为空时自动进入无分类单页模式 |
| `hideSingleTab` | `false` | 仅剩 1 个有内容的分类时是否隐藏页签导航 |
| `layout` | `"tabs"` | 布局模式：`"tabs"`（多页签）或 `"flat"`（扁平化） |
| `windowMode` | `"follow"` | 打开方式：`"follow"`（跟随思源设置）/ `"window"` / `"dialog"` |
| `windowDialogTimeoutMs` / `windowDialogPollMs` | `30000` / `50` | 独立窗口模式下等待宿主建出对话框的超时与轮询间隔（ms） |
| `desktopLayout` | `{ maxWidth: 900, minWidth: 280, narrowBreakpoint: 750, narrowGutter: 24, wideGutter: 48, viewportPollMs: 250 }` | 桌面端弹窗宽度策略与视口轮询间隔（设为 `0` 关闭轮询） |
| `mobile.newTabBar` | `true` | 是否启用新版移动端页签栏（自适应宽度、更强渐隐、左右箭头） |
| `mobile.swipeToSwitch` | `true` | 开启新版移动端页签时是否启用内容区左右滑动切页 |
| `mobile.preventInputAutoFocus` | `true` | 移动端打开面板时是否拦截自动聚焦输入框，防止顶起软键盘 |
| `search` | `true` | `boolean` 或 `{ enabled, placeholder, clearable, backdropBlur, shortcuts: { find, slash, escape }, locales }` |
| `collapse` | `{ mode: "expanded", animate: true, autoExpandOnEnable: true, persist: true, storageName: "collapse-state", verifyWrite: true }` | 设置项折叠模式、过渡动画、开启自动展开与持久化配置 |
| `unavailable` | `{ show: false, loadStoredConfig: true }` | 不可用条目灰显及是否按需只读回显磁盘旧配置 |
| `rememberTab` | `{ enabled: true, storageName: "panel-state", verifyWrite: true }` | 是否记住上次关闭时的页签 |
| `editing` | `{ debounceMs: 400, readonlyGuard: true, readonlyNotice: true }` | 输入防抖时长与只读/发布模式保护 |
| `preheatLayer` | `true` | 弹窗入场前预热 GPU 图层，避免移动端拆层闪烁 |
| `i18n` | 自动匹配 `window.siyuan.config.lang`（兜底 `en`） | `{ locale, locales, resolver, messages }` 语种覆盖、按需语言词典、自定义解析器与局部文案覆写 |
| `style` | `{ classPrefix: "siyuan-settings-panel", scopeId: plugin.name, injectCss: true, customCss: "", vars: {}, className: "", dialogClassName: "" }` | 类名前缀、多插件隔离作用域、是否自动注入样式、`--psp-*` CSS 变量覆写、自定义 CSS 与额外面板/弹窗类名 |
| `richText` | `true` | 是否默认启用展示型富文本渲染（对 `description` 与未显式指定 `format` 的 `note` 生效） |
| `disableTextSelection` | `false` | 是否禁用面板内文字选择（输入框、多行文本框与可编辑区域仍允许选中） |
| `logger` / `onError` / `onChange` | — | 实例级自定义日志器（详细日志输出开关由插件自行实现；未提供时默认仅输出 error）、错误回调与落盘变更回调 |
| `onOpen` / `onClose` / `onRender` / `onTabChange` | — | 面板打开、关闭、渲染完成与页签切换的扩展生命周期钩子 |

### 5.2 运行时热更新方法

面板打开期间调用以下方法均会立即生效（涉及重排前会自动冲刷未落盘的防抖输入）：

- `panel.setLayout("tabs" | "flat")`
- `panel.setWindowMode("follow" | "window" | "dialog")`（下次打开生效）
- `panel.setSearchEnabled(boolean)`
- `panel.setCollapseMode("disabled" | "expanded" | "collapsed")`
- `panel.setMobileNewTabBar(boolean)`
- `panel.setDisableTextSelection(boolean)`
- `panel.setShowUnavailable(boolean)`
- `panel.setAllCollapsed(collapsed, excludeIds?)`
- `panel.setItems(items)` / `panel.setCategories(categories)`
- `panel.refresh()`（冲刷待写输入并重绘已打开的面板）
- `panel.updateConfig(partialConfig)`（批量热更新）
- `panel.activateTab(categoryId)` / `panel.showMessage(text, timeout?, type?)`
- `panel.openDialog(options)` / `panel.openMobileSheetDialog(options)` / `panel.openInputDialog(options)` / `panel.confirm(...)`（自动在面板所属窗口中打开，兼容独立设置窗口）

> `search.backdropBlur` 可通过 `panel.updateConfig({ search: { backdropBlur: true } })` 运行时热更新；仅更新 `search` 的部分字段而省略 `enabled` 时，会保留当前搜索开关状态。

## 6. 按需暴露面板自身设置给终端用户

如果希望把「设置面板搜索 / 设置项折叠 / 面板布局 / 打开方式 / 移动端新版页签交互 / 显示不可用设置 / 禁用文字选择」中的任意几项暴露到你的插件设置页里，直接使用内置预设工厂（注意预设中 `collapse` 默认值为 `"collapsed"`）：

```ts
import {createPanelSettingsItems} from "@wmy2981/plugin-settings-panel-siyuan";

const builtin = createPanelSettingsItems({
    category: "plugin",
    include: ["search", "collapse", "layout", "windowMode", "mobileNewTabBar", "showUnavailable", "disableTextSelection"],
    defaults: {
        search: true,
        collapse: "collapsed",
        layout: "tabs",
        windowMode: "follow",
    },
});

const allItems = [...myItems, ...builtin.items];
await store.load(allItems);

const panel = new SettingsPanel({plugin: this, store, categories, items: allItems});
const unbind = builtin.bind(panel, store); // 同步初始值并监听后续修改，自动热更新面板
```

> 所有内置预设项的文案均已覆盖 23 种按需语言包（主入口默认仅内置 `en`），按需传入 `i18n.locales` 即可；如需调整个别词条，传入 `i18n.messages` 局部覆写。

> `search.backdropBlur` 属于开发者侧视觉能力，因此有意不纳入 `createPanelSettingsItems()`。如需向终端用户提供开关，请自行添加字段，并通过 `panel.updateConfig({ search: { backdropBlur } })` 转发变更（示例插件即采用此方式）。

## 7. 国际化与跨语言搜索

1. **文案解析顺序**：`i18n.messages` 局部覆写 → `i18n.resolver(key)` → `plugin.i18n[key]` → 按需注入的 `i18n.locales[locale][key]` → 默认内置 `en` 兜底 → 原字符串。因此开发者既可以直接写中文/英文纯文本，也可以写 i18n key。
2. **按需引入内置语言包**：主入口默认仅内置英文（`en`）以减小插件打包体积。需要其他语种时从 `@wmy2981/plugin-settings-panel-siyuan/locales/<code>` 按需导入并传入 `i18n.locales`（也可从 `@wmy2981/plugin-settings-panel-siyuan/locales` 一次导入全量 `BUILTIN_LOCALES`）：
   ```ts
   import zhCN from "@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN";

   new SettingsPanel({
       plugin: this,
       store,
       items,
       i18n: {
           locales: {"zh-CN": zhCN},
       },
   });
   ```
3. **跨语言联合搜索**：如果插件带有多份静态语言包（如 `en.json`、`zh-CN.json`），将其传入 `search.locales` 后，用户在中文界面输入英文关键词（或反之）同样可以命中：
   ```ts
   import enLocale from "./i18n/en.json";
   import zhCNLocale from "./i18n/zh-CN.json";

   new SettingsPanel({
       plugin: this,
       store,
       categories,
       items,
       search: {
           enabled: true,
           placeholder: "搜索...", // 可选自定义搜索占位提示（支持 i18n key 或纯文本）
           locales: [enLocale, zhCNLocale],
       },
   });
   ```
4. **桌面端搜索栏渐变模糊背景（可选）**：设置 `search.backdropBlur: true` 后，搜索栏会悬浮在滚动内容上方，采用单层 `backdrop-filter` + `mask-image` 渐隐过渡。该选项默认 `false`，移动端自动忽略（桌面端含 Electron 独立设置窗口均生效）。可通过 `panel.updateConfig({ search: { backdropBlur: true } })` 运行时热更新；渐隐底色默认取 `var(--b3-theme-surface, Canvas)`，动态匹配思源弹窗/设置窗口背景，无需写死色值。也可使用 `style.vars` 覆写视觉变量：
   ```ts
   new SettingsPanel({
       plugin: this,
       store,
       items,
       search: {
           backdropBlur: true,
       },
       style: {
           vars: {
               "--psp-search-blur-radius": "8px",
               "--psp-search-blur-bg": "var(--b3-theme-surface)",
               "--psp-search-blur-fade-height": "14px",
           },
       },
   });
   ```
   在 `prefers-reduced-transparency: reduce` 或不支持 `backdrop-filter` 的环境中，会自动降级为纯背景色线性渐变。

## 8. 配套工具函数

除面板本身外，本包还直接导出了动作行弹窗常用的宿主适配工具（在动作行 `onClick(ctx)` 中请优先使用 `ctx.openDialog` / `ctx.confirm` / `ctx.openMobileSheetDialog` / `ctx.openInputDialog`，确保独立设置窗口下弹窗不会错弹到主窗口）：

- `preheatDialogLayer(dialog, classPrefix?)`：在自建弹窗返回后同步调用，消除移动端入场拆层闪烁。
- `openExternalLink(href, event?)`：按思源事件顺序先 `emit("open-link")` 再打开外链。
- `showMessageInDocument(doc, text, timeout?, type?)`：向指定文档窗口弹出 toast。
- `openDialogInDocument(target, options)` / `openMobileSheetDialogInDocument(target, options)` / `openInputDialogInDocument(target, options)` / `confirmInDocument(target, ...)`：在指定对话框或文档所属窗口中打开思源弹窗；移动端下这些方法与 `SettingsPanel.show()`（可通过 `mobile.sheet` 配置）均自动优先调用思源官方原生底部抽屉 API，并在旧版宿主不支持时自动回退至 `Dialog` / `Setting`。
- `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`：成对登记/撤回独立设置窗口的 toast 与弹窗原生桥接（兼容 `registerWindowShowMessage()` / `unregisterWindowShowMessage()`）。
- `renderRichBlock(text, options?)` / `renderRichInline(text, options?)` / `stripRichText(text, options?)` / `escapeHtml(value)` / `isSafeLinkHref(raw)` / `isSafeImageSrc(raw)`：安全展示型富文本渲染及链接/图片协议校验工具。
- `fetchSiYuanNotebooks` / `fetchSiYuanDocsByPath` / `searchSiYuanDocs` / `fetchSiYuanTags` / `resolveSiYuanDocHPath` / `scanDocumentIconSymbols` / `BUILTIN_EMOJI_GROUPS` / `readBrowserFile` / `matchesFileAccept` / `formatFileSize` / `downloadStoredFile`：纯浏览器思源实体拉取/检索、SVG 图标与 Emoji 扫描及本地文件读取/导出工具。
- `parseColor` / `formatColor` / `normalizeColorForField` / `withColorAlpha` / `colorToAlpha` / `colorToCss` / `normalizeRangeValue` / `updateRangeThumb` / `shiftRangeTrack` / `resolveRangeTicks`：多格式 Alpha 颜色转换（`hex`/`hexa`/`rgba`/`hsla`）与双端区间约束纯逻辑工具。

## 9. 常见问题排查

1. **独立设置窗口打开后界面无样式，或 toast / 弹窗出现在主窗口**：
   - 检查是否误将 `style.injectCss` 设为了 `false`。
   - 检查 `plugin.json` 是否声明了 `"settingsWindow": true`，并在 `onload()` 中调用了 `registerSettingsWindowBridge()`（或 `registerWindowShowMessage()`）。
   - 在动作按钮回调中，请使用 `ctx.openDialog` / `ctx.confirm` / `ctx.openInputDialog` / `ctx.openMobileSheetDialog`（或 `panel.*` / `*InDocument` 助手），不要直接调用主窗口导入的 `new Dialog` / `confirm`。
2. **两个使用了本依赖的插件在同一个思源实例中互相影响样式**：
   - 默认已按 `plugin.name` 自动做 `[data-psp-scope]` 隔离；若在同一插件内创建了多个不同样式的 `SettingsPanel` 实例，请为它们分别传入不同的 `style.scopeId`。
3. **点击设置项修改后立刻报错并自动回弹**：
   - 默认开启了 `verifyWrite: true`（写后读回校验），回弹说明 `saveData` 返回非 0 错误码，或读回数据与写入值不一致（例如工作空间处于只读、权限异常或自定义适配器未真正落盘）。
4. **插件热重载后旧动作弹窗未关闭**：
   - 在动作行 `onClick(ctx)` 中打开自定义弹窗时，通过 `ctx.onUnload(() => dialog.destroy())` 注册清理回调，插件 `onunload()` 调用 `panel.dispose()` 时会自动回收。
