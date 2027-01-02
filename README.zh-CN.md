# @wmy2981/plugin-settings-panel-siyuan

简体中文 | [English](./README.md)

面向思源笔记插件的可复用原生风格设置面板引擎与可插拔配置存储层。

## 核心特性

- **思源原生 UI 体系与移动端原生抽屉**：基于思源 `--b3-*` 主题变量与原生控件类构建，所有输入类控件统一采用原生 `.b3-text-field` 边框样式，内嵌式清空叉号均默认关闭并支持通过 `clearable` 按需开启。桌面端适配原生弹窗与 Electron 独立设置窗口（`openInWindow`），移动端主面板与所有内置窗口均优先调用思源官方原生底部抽屉 API（`openMobileSheetDialog` 等），旧版不支持时自动回退至 `Dialog` / `Setting`。
- **灵活数据模型与 29 种原生风格控件**：同时支持**分组型条目**（主行标题 + 可选内联 `switch`/`select`/`segmented`/`slider`/`stepper` + 缩进子行、树形引导线与折叠）与**独立顶层行**（直出单行控件）；所有控件均支持单字段 `disabled`、`richText` 及细粒度参数配置（完整选项见 [接入指南](./docs/integration-guide.zh-CN.md)）：
  - **开关与文本输入**：`switch`、`text`（支持 `secret`/`copyable`/`clearable`/`monospace`/`trim` 与行内 `validate`）、`password`（可显隐、复制与校验）、`textarea`（多行输入与零依赖 `highlight` 代码语法高亮）
  - **数值与滑块**：`number`（范围/步进、单位与校验）、`slider`（`"smooth"` 丝滑与 `"native"` 原生双外观、数值格式化与悬浮提示）、`range`（双端区间滑块，支持最小/最大间距、触碰推动、交叉交换、拖动高亮区间平移、刻度标尺与双数值输入框）、`stepper`（可编辑、长按连发与大步进）
  - **选择与标签**：`select`（同步/异步 `optionsProvider` 与 `<optgroup>` 分组）、`radio`（带选项说明的单选组，支持卡片/列表外观、多列网格、图标徽章、`allowDeselect` 与异步加载）、`segmented`、`chips`、`wheel`、`tags`（自由标签、粘贴批量拆分、去重与校验）、`combobox`（菜单挂载至 `ownerDocument.body` 防裁切，支持搜索、多选、自由输入与异步选项）
  - **快捷键与键值对**：`hotkey`（跨平台录制，兼容独立窗口并避让全局搜索快捷键）、`kv-list`（就地差量更新保留原生开关动画，支持跨窗口弹窗增删改、排序、可选 `confirmDelete` 确认与密钥脱敏）
  - **思源实体、图标与文件**：`entity`（基于内核 API 的笔记本、树形/检索文档与工作空间标签选择器）、`icon`（扫描 `ownerDocument` 思源内置 SVG 图标与分组 Unicode Emoji，支持预设与自定义）、`file`（纯浏览器本地文件读取与拖拽导入，支持多格式读取、预览、复制与下载）
  - **日期、颜色与轮播**：`date`（日期/时间选择，优先调用原生 `openDatePicker` 并兼容降级）、`color`（预设色板、取色实时预览、行内 Alpha 透明度滑块与 HEX8/RGBA/HSLA 格式、一键复制，优先调用原生 `openColorPicker`）、`carousel`（展示与选择双模式，支持循环、滑动与自动轮播）
  - **结构、状态与扩展**：`heading`（多级分区标题、图标、徽章、分割线与快捷动作）、`divider`（实线/虚线/点线与可选文字标签分割线）、`status`（静态/异步只读状态行，支持呼吸圆点、进度条、复制、一键刷新与配套动作）、`button`（样式/语气、图标、内置 `confirm` 二次确认与防重点击）、`note`（安全展示型富文本与动作按钮）、`custom`（完整 `normalize`/`render`/`update`/`destroy` 自定义生命周期）
- **双内置存储 + 自定义适配**：内置 `SingleFileConfigStore`（单文件存储）与 `MultiFileConfigStore`（按条目分文件存储），均默认开启写后读回校验（可关闭）、失败自动回滚、导入/导出/清空，并开放 `SettingsStoreAdapter` 供任意自定义持久化接入。
- **开发者侧全量可配置与热更新**：无全局单例，全部面板自身功能均支持初始化配置与运行时热更新（`setLayout`、`setWindowMode`、`setSearchEnabled`、`setCollapseMode`、`setMobileNewTabBar`、`setDisableTextSelection`、`setShowUnavailable`、`refresh`、`updateConfig` 等）：
  - 多页签 / 扁平化 / 无分类单页布局（含 `hideSingleTab`）
  - 全局搜索（`Ctrl/Cmd+F`、`/`、`Esc` 快捷键、多语联合索引、防 XSS `<mark>` 高亮、搜索前后滚动位置恢复，以及默认关闭、仅桌面端生效的搜索栏渐变模糊背景 `search.backdropBlur`）
  - 设置项折叠（高度/透明度平滑过渡、RTL 左右方向键、从关到开自动展开、单文件持久化、批量折叠/展开）
  - 移动端新版页签交互（自适应宽度、边缘渐隐、左右快捷滚动箭头、内容区左右滑动切换页签）
  - 不可用设置灰显（`enabled`、`frontends`、`minAppVersion`、`maxAppVersion`、自定义 `unavailableReason`、按需只读回显磁盘旧配置、搜索末尾独立分组）
  - 改完即落盘（可配防抖时长、在途输入保护、写盘失败回滚控件、只读/发布模式保护）
  - 可选 `createPanelSettingsItems()` 工厂：按需把面板自身任意几项开关暴露到指定分类中给终端用户切换
- **23 种按需语言包**：主入口默认仅内置英文 `en` 兜底词典；其他 22 种语言可通过 `@wmy2981/plugin-settings-panel-siyuan/locales/<code>` 按需引入并传入 `i18n.locales`（也可从 `/locales` 一次导入全部）。自动跟随思源语言并支持局部覆写；所有条目与字段文案同时兼容纯文本与 i18n key 自动解析。
- **多插件样式隔离与深度自定义**：运行时自动向 `dialog.element.ownerDocument` 注入样式（天然支持独立设置窗口与插件热重载），并按插件名自动作用域隔离，开放 `--psp-*` CSS 设计变量（`style.vars`）、`classPrefix`、`customCss`、面板/分类/条目/字段 `className` 钩子与 `onOpen`/`onRender`/`onTabChange`/`onClose` 生命周期回调。

## 安装

```bash
pnpm add @wmy2981/plugin-settings-panel-siyuan
```

Peer 依赖：`siyuan >= 1.3.1`。

快速上手、完整接入示例与开发说明请参阅 [文档导航](./docs/README.zh-CN.md)（[思源插件接入全流程指南](./docs/integration-guide.zh-CN.md) / [开发全流程指南](./docs/development.zh-CN.md)）。

## 配套工具导出

- `openExternalLink(href, event?)`：跳转前向已加载插件派发 `open-link` 事件，未被拦截再打开外链。
- `preheatDialogLayer(dialog, classPrefix?)`：在弹窗入场过渡前预热图层，避免移动端拆层闪烁。
- `showMessageInDocument(doc, text, timeout?, type?)`、`openDialogInDocument(target, options)`、`openMobileSheetDialogInDocument(target, options)`、`openInputDialogInDocument(target, options)`、`confirmInDocument(target, ...)` 与 `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`（兼容既有 `registerWindowShowMessage()` / `unregisterWindowShowMessage()`）：支持 Electron 独立设置窗口的跨窗口 toast 与弹窗路由。
- `renderRichBlock(text, options?)`、`renderRichInline(text, options?)`、`stripRichText(text, options?)`、`escapeHtml(value)`、`isSafeLinkHref(raw)` 与 `isSafeImageSrc(raw)`：安全展示型富文本渲染及链接/图片协议校验工具。
- `normalizeHotkey(raw)`、`eventToHotkey(event, isMac?)`、`formatHotkeyDisplay(hotkey, isMac?)`、`hasHotkeyModifier(hotkey)`、`isMacPlatform(doc?)` 与 `copyTextToClipboard(text, ownerDocument?)`：跨平台思源快捷键归一化/展示格式化与独立窗口安全剪贴板写入工具。
- `fetchSiYuanNotebooks`、`fetchSiYuanDocsByPath`、`searchSiYuanDocs`、`fetchSiYuanTags`、`resolveSiYuanDocHPath`、`scanDocumentIconSymbols`、`BUILTIN_EMOJI_GROUPS`、`readBrowserFile`、`matchesFileAccept`、`formatFileSize` 与 `downloadStoredFile`：纯浏览器思源实体拉取/检索、SVG 图标与 Emoji 扫描及本地文件读取/导出工具。
- `parseColor`、`formatColor`、`normalizeColorForField`、`withColorAlpha`、`colorToAlpha`、`colorToCss`、`normalizeRangeValue`、`updateRangeThumb`、`shiftRangeTrack` 与 `resolveRangeTicks`：多格式 Alpha 颜色转换（`hex`/`hexa`/`rgba`/`hsla`）与双端区间约束纯逻辑工具。

## 完整文档

- [文档导航](./docs/README.zh-CN.md)
- [思源插件接入全流程指南](./docs/integration-guide.zh-CN.md)
- [开发全流程指南](./docs/development.zh-CN.md)
- [架构与内部机制详解](./docs/architecture.zh-CN.md)
- [示例思源插件](./example/README.zh-CN.md)
- [更新日志](./CHANGELOG.md)

## 许可证

[MIT](./LICENSE)
