# 设置面板开发参考示例

面向思源插件开发者的 [`@wmy2981/plugin-settings-panel-siyuan`](https://github.com/wmy2981/plugin-settings-panel-siyuan) 接入参考示例插件。插件内所有配置项仅用于演示控件 API 与交互效果，不承载真实业务功能。

## 参考演示内容

- **完整 29 种原生风格控件**（所有输入类控件统一使用思源原生 `.b3-text-field` 边框样式，内嵌式清空叉号默认关闭并支持通过 `clearable` 按需开启）：
  - **开关与文本输入**：`switch`、`text`（支持 `secret`/`copyable`/`clearable`/`monospace`/`trim`/`maxLength` 与行内 `validate` 校验）、`password`、`textarea`（纯文本与零依赖 `highlight` 代码高亮编辑：横向滚动 CSS、软换行 JSON 与行内校验）
  - **数值与滑块**：`number`（支持 `clearable` 与 `validate`）、`slider`（对照演示默认 `"smooth"` 丝滑版与 `"native"` 思源原生版）、`range`（双端区间滑块，支持最小/最大间距、触碰推动、拖动高亮区间平移、刻度标尺与双数值输入框）、`stepper`
  - **选择与标签**：`select`（异步 `optionsProvider` 与 `<optgroup>` 分组）、`radio`（带选项说明的单选组，支持卡片/列表外观、多列网格、图标徽章与异步加载）、`segmented`、`chips`、`wheel`、`tags`（自由标签输入、正方形居中 `+` 按钮、粘贴批量拆分、`addOnBlur` 与去重）、`combobox`（挂载至 `ownerDocument.body` 的可搜索单/多选组合框，支持自由输入与异步选项）
  - **快捷键与键值对**：`hotkey`（思源快捷键录制器）、`kv-list`（跨窗口弹窗编辑的动态键值对列表，完整保留思源原生开关动画与排序）
  - **思源实体、图标与文件**：`entity`（思源笔记本、树形/搜索文档与工作空间标签选择器）、`icon`（扫描 `ownerDocument` 思源内置 `<symbol id="icon...">` 与分组 Unicode Emoji 选择器，支持预设与自定义输入）、`file`（纯浏览器本地文件读取与导入，支持 `text`/`dataURL`/`base64`/`json`/`none`、拖拽上传、图片预览、复制与下载）
  - **日期、颜色与轮播**：`date`（日期与时间）、`color`（预设色板、实时预览与 Alpha 透明度支持：行内透明度滑块、HEX8/RGBA/HSLA 格式与一键复制）、`carousel`（选择持久化型 + 自动轮播展示型）
  - **结构、状态与扩展**：`heading`（多级分区标题、图标、徽章与快捷动作）、`divider`（实线/虚线/点线与可选文字标签分割线）、`status`（静态/异步只读状态行，支持呼吸圆点、进度条、复制与一键刷新）、`button`（支持内置二次确认 `confirm`）、`note`（富文本、Callout、代码高亮围栏块与动作按钮）、`custom`（完整 `normalize` / `render` / `update` / `destroy` 生命周期）
- **移动端原生抽屉与自动降级**：面板主窗口与所有内置弹窗在移动端均优先调用思源官方原生底部抽屉 API（`openMobileSheetDialog` 等），旧版宿主不支持时自动回退至 `Dialog` / `Setting`。
- **面板自身设置热更新**：通过 `createPanelSettingsItems()` 演示搜索、折叠模式、多页签/扁平布局、独立窗口打开方式、移动端新版页签、显示不可用设置与禁用文字选择的运行时热更新。
- **搜索栏渐变模糊背景开关**：在「面板设置」中提供桌面端专属开关（仅示例插件提供，库内通过 `search.backdropBlur` 与 `updateConfig` 热更新），演示搜索栏悬浮渐隐模糊效果及移动端自动忽略。
- **独立设置窗口支持**：在 `plugin.json` 声明 `"settingsWindow": true`，并在 `onload` / `onunload` 成对调用 `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`。
- **按需内置语言包与跨语言搜索**：从 `@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN` 按需导入简体中文内置词典并传入 `i18n.locales`（与主入口默认内置的 `en` 配合），同时通过 `search.locales` 联合索引 `zh-CN.json` 与 `en.json`。
- **单文件存储与写后校验**：使用 `SingleFileConfigStore`（默认 `verifyWrite: true`），演示 JSON 导入/导出、一键折叠/展开与二次确认重置。

## 安装方式

将 `package.zip` 解压到思源工作空间的 `data/plugins/plugin-settings-panel-example/` 目录中，刷新或重启思源后，在「设置 → 集市 → 已下载 → 插件」中启用 **设置面板开发参考示例** 即可。
