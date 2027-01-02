# 设置面板开发参考示例

面向思源插件开发者的 [`@wmy2981/plugin-settings-panel-siyuan`](https://github.com/wmy2981/plugin-settings-panel-siyuan) 接入参考示例插件。插件内所有配置项仅用于演示控件 API 与交互效果，不承载真实业务功能。

## 参考演示内容

- **完整 16 种原生风格控件**：`switch`、`text`、`textarea`（同时演示纯文本与零依赖 `highlight` 代码高亮编辑：横向滚动 CSS + 软换行 JSON）、`number`、`slider`（对照演示默认 `"smooth"` 丝滑版与 `"native"` 思源原生版）、`stepper`、`select`（动态 `optionsProvider`）、`segmented`、`chips`、`wheel`、`date`（日期与时间）、`color`（预设色板与取色实时预览）、`carousel`（选择持久化型 + 自动轮播展示型）、`button`、`note`（富文本、Callout、代码高亮围栏块与动作按钮）及 `custom`（完整 `normalize` / `render` / `update` / `destroy` 生命周期）。
- **面板自身设置热更新**：通过 `createPanelSettingsItems()` 演示搜索、折叠模式、多页签/扁平布局、独立窗口打开方式、移动端新版页签、显示不可用设置与禁用文字选择的运行时热更新。
- **独立设置窗口支持**：在 `plugin.json` 声明 `"settingsWindow": true`，并在 `onload` / `onunload` 成对调用 `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`。
- **中英跨语言搜索**：通过 `search.locales` 联合索引 `zh-CN.json` 与 `en.json`。
- **单文件存储与写后校验**：使用 `SingleFileConfigStore`（默认 `verifyWrite: true`），演示 JSON 导入/导出、一键折叠/展开与二次确认重置。

## 安装方式

将 `package.zip` 解压到思源工作空间的 `data/plugins/plugin-settings-panel-example/` 目录中，刷新或重启思源后，在「设置 → 集市 → 已下载 → 插件」中启用 **设置面板开发参考示例** 即可。
