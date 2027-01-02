# 设置面板开发参考示例

面向思源插件开发者的 [`@wmy2981/plugin-settings-panel-siyuan`](https://github.com/wmy2981/plugin-settings-panel-siyuan) 接入参考示例插件。插件内所有配置项仅用于演示控件 API 与交互效果，不承载真实业务功能。

## 参考演示内容

- **完整 37 种原生风格控件**（所有输入类控件统一使用思源原生 `.b3-text-field` 边框样式，内嵌式清空叉号默认关闭并支持通过 `clearable` 按需开启）：
  - **开关与文本输入**：`switch`、`text`（支持 `secret`/`copyable`/`clearable`/`monospace`/`trim`/`maxLength`、行内 `validate` 校验与模板占位符 `variables` 快捷插入）、`password`、`textarea`（纯文本与零依赖 `highlight` 代码高亮编辑：横向滚动 CSS、软换行 JSON、行内校验与模板占位符 `variables`）
  - **数值与滑块**：`number`（支持 `clearable` 与 `validate`）、`slider`（对照演示默认 `"smooth"` 丝滑版与 `"native"` 思源原生版）、`range`（双端区间滑块，支持最小/最大间距、触碰推动、拖动高亮区间平移、刻度标尺与双数值输入框）、`stepper`、`duration`（带单位换算与预设的时长控件）、`spacing`（支持等比/轴向联动与盒模型布局的四向间距盒子）
  - **选择、列表与标签**：`select`（异步 `optionsProvider` 与 `<optgroup>` 分组）、`radio`（带选项说明的单选组，支持卡片/列表外观、多列网格、图标徽章与异步加载）、`checkbox-group`（多选框组与大列表开关筛选模式，支持检索、全选/清空/反选、仅看已选、已选计数、限高滚动、`.b3-switch` 就地差量更新与行尾 `code`/`count`）、`sortable-list`（可排序勾选列表，支持拖拽手柄、上下移、锁定项、批量操作与重置）、`object-list`（结构化对象列表，支持多字段 Schema 弹窗/移动端抽屉编辑、行内开关、排序、复制、唯一校验与确认删除）、`segmented`、`chips`、`wheel`、`tags`、`combobox`
  - **快捷键与键值对**：`hotkey`（思源快捷键录制器）、`kv-list`（跨窗口弹窗编辑的动态键值对列表，完整保留思源原生开关动画与排序）
  - **思源实体、图标与文件**：`entity`（思源笔记本、树形/搜索文档、工作空间标签、模板 `template`、工作空间文件树 `workspace-file`、内容块 `block` 与数据库 `av` 选择器）、`icon`、`file`
  - **日期、周期、颜色与轮播**：`date`、`date-range`（日期/时间区间选择器，支持跨午夜时段与快捷预设）、`schedule`（可视化定时周期与 Cron 选择器，内置下次触发时间预览）、`color`、`carousel`
  - **结构、提示、状态与扩展**：`heading`、`divider`、`status`、`alert`（独立语义提示条，支持多色调/变体/关闭与内联动作）、`button`、`note`（富文本、Callout、可选语义配色 `tone` 与动作按钮）、`custom`
- **独立「新增与增强（#6）」示例分类**：在专属页签中集中展示 Issue #6 的全部新增与增量增强控件。
- **移动端原生抽屉与自动降级**：面板主窗口与所有内置弹窗在移动端均优先调用思源官方原生底部抽屉 API（`openMobileSheetDialog` 等），旧版宿主不支持时自动回退至 `Dialog` / `Setting`。
- **面板自身设置热更新**：通过 `createPanelSettingsItems()` 演示搜索、折叠模式、多页签/扁平布局、独立窗口打开方式、移动端新版页签、显示不可用设置与禁用文字选择的运行时热更新。
- **搜索栏渐变模糊背景开关**：在「面板设置」中提供桌面端专属开关（仅示例插件提供，库内通过 `search.backdropBlur` 与 `updateConfig` 热更新），演示搜索栏悬浮渐隐模糊效果及移动端自动忽略。
- **独立设置窗口支持**：在 `plugin.json` 声明 `"settingsWindow": true`，并在 `onload` / `onunload` 成对调用 `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`。
- **按需内置语言包与跨语言搜索**：从 `@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN` 按需导入简体中文内置词典并传入 `i18n.locales`（与主入口默认内置的 `en` 配合），同时通过 `search.locales` 联合索引 `zh-CN.json` 与 `en.json`。
- **单文件存储与写后校验**：使用 `SingleFileConfigStore`（默认 `verifyWrite: true`），演示 JSON 导入/导出、一键折叠/展开与二次确认重置。

## 安装方式

将 `package.zip` 解压到思源工作空间的 `data/plugins/plugin-settings-panel-example/` 目录中，刷新或重启思源后，在「设置 → 集市 → 已下载 → 插件」中启用 **设置面板开发参考示例** 即可。
