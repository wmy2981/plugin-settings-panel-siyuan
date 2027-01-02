# Changelog / 更新日志

All notable changes to `@wmy2981/plugin-settings-panel-siyuan` are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Each release section contains both **English** and **简体中文** release notes and is used by `.github/workflows/release.yml` to automatically generate GitHub Release notes.

本文件记录 `@wmy2981/plugin-settings-panel-siyuan` 的所有重要变更。
格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 与 [语义化版本（SemVer）](https://semver.org/lang/zh-CN/)。
每个版本小节均包含 **English** 与 **简体中文** 双语发行说明，`.github/workflows/release.yml` 会在发布时自动校验并提取对应版本内容生成 GitHub Release。

## [Unreleased]

[English](#unreleased-en) | [简体中文](#unreleased-zh-cn)

<a id="unreleased-en"></a>
### English

- Added opt-in desktop search bar backdrop blur via `search.backdropBlur` (default `false`): a single-layer `backdrop-filter` + `mask-image` fade, `--psp-search-overlay-height` scroll avoidance, `--psp-search-blur-radius` / `--psp-search-blur-bg` (defaults to `var(--b3-theme-surface, Canvas)` to match the SiYuan dialog/window background) / `--psp-search-blur-fade-height` tokens, automatic mobile ignore, and reduced-transparency / unsupported `backdrop-filter` fallbacks.
- `updateConfig({ search: ... })` now preserves the current search toggle unless `enabled` is explicitly provided.
- Added 8 new native-style controls (37 total) and 3 control enhancements from #6:
  - `object-list`: structured multi-field object list with schema-driven cross-window modal/mobile-sheet editor (13 sub-field kinds), inline enable switch, drag & button reordering, duplicate, `uniqueBy`, `confirmDelete`, search, and `maxHeight` scroll.
  - `sortable-list`: checkable & reorderable list supporting `{ id, enabled }[]` and `string[]` persistence formats, checkbox/switch indicators, drag handles, move buttons, locked items, batch actions, search, and reset.
  - `checkbox-group`: multi-select card/list/grid group with large-list switch mode (`indicator: "switch"`), real-time search, batch actions (`all`/`clear`/`invert` with visible/all scope), selected-only toggle, dynamic selected count, `maxHeight` scroll with mobile swipe guard, trailing `code`/`count` metadata, and in-place differential DOM updates preserving `.b3-switch` transitions.
  - `entity`: extended `entityType` with `template` (`/api/search/searchTemplate`), `workspace-file` (`/api/file/readDir` tree), `block` (`/api/search/fullTextSearchBlock`), and `av` (`/api/av/searchAttributeView`).
  - `text` / `textarea`: added clickable template placeholder `variables` chips (cursor/append/replace insertion, overflow collapse, and code-editor highlight sync).
  - `duration`: unit-converting duration picker (`ms`/`s`/`min`/`h`/`d`) with normalized storage unit, bounds, presets, and converted hint.
  - `date-range`: date/time/datetime range picker with start/end validation, `allowCrossMidnight` overnight time windows, and presets.
  - `schedule`: visual interval/daily/weekly/monthly/Cron scheduler supporting object or 5-field Cron persistence, live Cron preview, and next-runs calculation.
  - `alert` & `note`: added standalone semantic banner `alert` (`StatusTone`, `subtle`/`outlined`/`left-accent`, closable, inline actions) and extended `note` with optional `tone`/`variant`/`icon`.
  - `spacing`: 4-side spacing box supporting `inline`/`box` layouts, `all`/`axis` link toggle, multi-unit switcher, presets, and reset.
- Added all 81 new built-in i18n keys across all 23 locales and added a dedicated `#6` showcase category in the example plugin.

<a id="unreleased-zh-cn"></a>
### 简体中文

- 新增可选的桌面端搜索栏渐变模糊背景 `search.backdropBlur`（默认 `false`）：单层 `backdrop-filter` + `mask-image` 渐隐背板、`--psp-search-overlay-height` 滚动避让、`--psp-search-blur-radius` / `--psp-search-blur-bg`（默认 `var(--b3-theme-surface, Canvas)`，动态匹配思源弹窗/窗口背景）/ `--psp-search-blur-fade-height` 变量、移动端自动忽略，以及 `prefers-reduced-transparency` / 不支持 `backdrop-filter` 时自动降级。
- `updateConfig({ search: ... })` 未显式传入 `enabled` 时不再重置当前搜索开关状态。
- 落地 #6 全部 8 种全新原生风格控件（总计 37 种）与 3 项既有控件增量增强：
  - `object-list`：结构化对象列表，支持 13 种 Schema 子字段的跨窗口弹窗/移动端抽屉编辑、行内启用开关、拖拽/按钮排序、复制、`uniqueBy` 唯一校验、`confirmDelete` 确认删除、搜索与限高滚动。
  - `sortable-list`：可排序勾选列表，支持 `{ id, enabled }[]` 与 `string[]` 双持久化格式、复选框/开关指示器、拖拽手柄、上下移、锁定项、批量操作、搜索与重置。
  - `checkbox-group`：多选框组与大列表开关筛选控件，支持卡片/列表/网格外观、`.b3-switch` 开关指示器、实时搜索、全选/清空/反选（默认作用于当前可见项）、仅看已选、已选计数、限高滚动与移动端滑动避让、行尾 `code`/`count` 元信息及就地差量 DOM 更新。
  - `entity`：扩展 `entityType` 支持工作空间模板 `template`、工作空间文件树 `workspace-file`、特定内容块 `block` 与思源数据库 `av`。
  - `text` / `textarea`：新增模板占位符快捷插入芯片 `variables`（支持光标/追加/替换插入、溢出折叠及代码高亮叠层联动）。
  - `duration`：带单位换算的时长控件（`ms`/`s`/`min`/`h`/`d`），统一按 `storageUnit` 归一化持久化，支持预设与换算提示。
  - `date-range`：日期/时间区间选择器，内置起止校验、`allowCrossMidnight` 跨午夜时段支持与快捷预设。
  - `schedule`：轻量周期/定时选择器，支持固定间隔/每天/每周/每月/Cron 可视化配置、对象与 5 段 Cron 双格式持久化及下次触发时间预览。
  - `alert` 与 `note`：新增独立语义提示条 `alert`（支持多色调、外观变体、关闭与内联动作），并为 `note` 扩展可选 `tone`/`variant`/`icon`。
  - `spacing`：四向间距盒子，支持 `inline`/`box` 双布局、全向/轴向联动、多单位切换、快捷预设与重置。
- 全量补齐 23 种内置语言包的 81 个新增词条，并在示例插件中新增专属「新增与增强（#6）」分类展示。

## [0.4.0] - 2027-01-02

[English](#v0-4-0-en) | [简体中文](#v0-4-0-zh-cn)

<a id="v0-4-0-en"></a>
### English

#### Breaking Changes

Built-in 23-language dictionaries have been split into on-demand subpath exports to reduce bundle size (`dist/index.js`: 927.3 KB → 686.2 KB, gzip 199.5 KB → 143.5 KB).

1. **Removed `BUILTIN_LOCALES` from the main entry**: Import it from `@wmy2981/plugin-settings-panel-siyuan/locales` instead.
2. **Main entry now bundles `en` only as fallback**: Without passing `i18n.locales`, built-in panel texts (such as `"Record"`, `"No results"`, and readonly notices) will fall back to English regardless of `window.siyuan.config.lang`. Plugin-provided `plugin.i18n`, `i18n.messages`, `i18n.resolver`, and plain text are unaffected.
3. **`getBuiltinMessages(locale, locales?)`**: Still accepts a single argument, but returns `en` when the requested locale is not provided in `locales`.

##### Migration Guide

Pass only the locales your plugin needs via `i18n.locales`:

```ts
import {SettingsPanel} from "@wmy2981/plugin-settings-panel-siyuan";
import zhCN from "@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN";

const panel = new SettingsPanel({
    plugin,
    store,
    items,
    i18n: {
        locales: {"zh-CN": zhCN},
    },
});
```

If you need all 23 built-in locales:

```ts
import {BUILTIN_LOCALES} from "@wmy2981/plugin-settings-panel-siyuan/locales";

const panel = new SettingsPanel({
    plugin,
    store,
    items,
    i18n: {
        locales: BUILTIN_LOCALES,
    },
});
```

#### Added

- **Input, Selection & Validation Controls** ([#2](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/2)): Added `password`, `tags`, `hotkey`, `combobox` (portaled to `ownerDocument.body` on desktop and native half-screen bottom sheet on mobile), and `kv-list` (in-place DOM sync, cross-window modal CRUD, reordering, optional `confirmDelete`, and secret values), along with async `optionsProvider` and `<optgroup>` support for `select`, blur-only inline `validate` with zero-shift errors, and configurable search placeholders.
- **SiYuan Ecosystem Controls** ([#2](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/2)): Added `entity` (`notebook` / `document` / `tag` pickers via SiYuan kernel HTTP APIs), `icon` (host `ownerDocument` `<symbol>` scanning + SiYuan native emoji catalog), and `file` (pure-browser file picker and drag-and-drop reader).
- **Radio, Range, Layout & Color Alpha** ([#2](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/2)): Added `radio` (card/list radio group), `range` (dual-thumb range slider with smooth drag parity), `color` Alpha opacity slider and HEX8/RGBA/HSLA formatting, `heading`, `divider`, and `status` (static/async telemetry rows).
- **Syntax Highlighting** ([#1](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/1)): Added zero-dependency host `window.hljs` code syntax highlighting for `textarea`.
- **Disabled Option States**: Added grayed disabled styling for non-interactive and min/max-locked options across all controls.

#### Changed

- Unified border-radius and control heights with SiYuan native UI tokens.
- Shortened built-in placeholders and validation error messages across all 23 locales.
- Updated bilingual READMEs, integration guides, and example plugin showcases to cover all 29 field kinds.

#### Fixed

- Restored custom v0.3.1 checkmark SVG and circular 20px color preset swatches.
- Prevented auto-focusing inputs when opening mobile picker or `kv-list` drawers, prevented scroll jumps when resetting or clearing hotkeys on mobile, and kept the mobile tab bar above content stacking contexts.
- Fixed `textarea` copy button placement, `entity` refresh collapse flicker, `combobox` native select arrow / clear overlap, and square icon preset alignment.

<a id="v0-4-0-zh-cn"></a>
### 简体中文

#### 破坏性变更

内置 23 种语言包已拆分为按需子路径导出，以减小插件产物体积（`dist/index.js`：927.3 KB → 686.2 KB，gzip 199.5 KB → 143.5 KB）。

1. **主入口不再导出 `BUILTIN_LOCALES`**：如需全量词典，请改为从 `@wmy2981/plugin-settings-panel-siyuan/locales` 导入。
2. **主入口默认仅内置英文（`en`）兜底**：未传入 `i18n.locales` 时，面板内置文案会回落为英文；插件自身的 `plugin.i18n`、`i18n.messages`、`i18n.resolver` 及纯文本不受影响。
3. **`getBuiltinMessages(locale, locales?)`**：兼容单参数调用，但未在 `locales` 中传入对应语种时返回英文词典。

##### 迁移方式

按需引入所需语言包并传入 `i18n.locales`：

```ts
import {SettingsPanel} from "@wmy2981/plugin-settings-panel-siyuan";
import zhCN from "@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN";

const panel = new SettingsPanel({
    plugin,
    store,
    items,
    i18n: {
        locales: {"zh-CN": zhCN},
    },
});
```

如需保留全部 23 种语言：

```ts
import {BUILTIN_LOCALES} from "@wmy2981/plugin-settings-panel-siyuan/locales";

const panel = new SettingsPanel({
    plugin,
    store,
    items,
    i18n: {
        locales: BUILTIN_LOCALES,
    },
});
```

#### 新增

- **输入、选择与校验控件**（[#2](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/2)）：新增 `password`、`tags`、`hotkey`、`combobox`（桌面端挂载至 `ownerDocument.body` 防裁切、移动端采用思源原生半屏底部抽屉）与 `kv-list`（就地差量更新、跨窗口弹窗增删改、排序、可选 `confirmDelete` 确认与密钥脱敏）；为 `select` 增加异步 `optionsProvider` 与 `<optgroup>` 分组；支持失焦触发且无布局抖动的行内 `validate` 校验与可配置搜索占位文案。
- **思源生态控件**（[#2](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/2)）：新增 `entity`（基于内核 HTTP API 的笔记本 / 文档 / 标签选择器）、`icon`（扫描宿主 `ownerDocument` `<symbol>` 图标与思源原生 Emoji 目录）与 `file`（纯浏览器本地文件读取与拖拽导入）。
- **单选、区间、布局与颜色透明度**（[#2](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/2)）：新增 `radio`（卡片/列表单选组）、`range`（支持丝滑拖拽的双端区间滑块）、`color` Alpha 透明度滑块及 HEX8/RGBA/HSLA 格式、`heading`、`divider` 与 `status`（静态/异步只读状态行）。
- **代码高亮**（[#1](https://github.com/wmy2981/plugin-settings-panel-siyuan/issues/1)）：为 `textarea` 新增零依赖宿主 `window.hljs` 语法高亮支持。
- **禁用态展示**：所有控件统一为不可交互项及达到 min/max 锁定的选项提供灰显禁用状态。

#### 变更

- 统一面板圆角与控件高度以对齐思源原生 UI 规范。
- 精简 23 种内置语言的占位符与校验错误文案。
- 同步更新中英文 README、接入指南与示例插件，完整覆盖全部 29 种控件。

#### 修复

- 恢复 v0.3.1 自定义勾选 SVG 图标与 20px 圆形颜色预设色块。
- 避免移动端打开选择器或 `kv-list` 抽屉时自动聚焦输入框，修复移动端重置/清空快捷键时的滚动跳动，并确保移动端页签栏层级高于内容区。
- 修复 `textarea` 复制按钮位置、`entity` 刷新时的折叠闪烁、`combobox` 原生下拉箭头与清空按钮重叠，以及方形图标预设对齐问题。

## [0.3.1] - 2027-01-01

[English](#v0-3-1-en) | [简体中文](#v0-3-1-zh-cn)

<a id="v0-3-1-en"></a>
### English

#### Added

- Added `SliderAppearance` (`"smooth"` / `"native"`) with continuous drag progress, edge rubber-band damping, snap-to-step settling, and GPU-composited track/thumb animations.
- Exported `ButtonTone` with `"danger"` tone support styled with SiYuan's error theme for outline and block buttons.
- Added CI artifact upload for the example plugin `package.zip` and dynamically resolved the example plugin version from root `package.json`.

#### Fixed

- Enforced slide-only gestures on numeric sliders to prevent accidental triggers during vertical scrolling and excluded sliders from mobile tab swipes.
- Hardened storage I/O, store exclusivity, import rollback, key safety, external link validation, layer prefix sanitization, rich-text escaping, LIFO Escape handling for stacked fallback dialogs, delegated listener cleanup, dynamic selector escaping, re-entrant freeze handling, and timer scoping.
- Hardened GitHub Actions release workflow permissions and fixed example packaging and i18n copy.

<a id="v0-3-1-zh-cn"></a>
### 简体中文

#### 新增

- 新增 `SliderAppearance`（`"smooth"` / `"native"`），支持连续拖拽进度、边缘阻尼回弹、松手步进吸附与 GPU 合成轨道/滑块动画。
- 导出 `ButtonTone` 并支持 `"danger"` 危险按钮语气，适配思源错误主题色（含描边与块级按钮）。
- CI 新增示例插件 `package.zip` 构建产物上传，示例插件版本号改为从根 `package.json` 动态解析。

#### 修复

- 数值滑块强制采用滑动手势并防误触纵向滚动，同时将其排除出移动端页签左右滑动切换。
- 加固存储读写、存储互斥、导入回滚、键名安全、外链校验、图层前缀净化、富文本转义、多层降级弹窗 Esc 栈式关闭、事件委托解绑、动态属性选择器转义、可重入冻结与定时器作用域管理。
- 收紧 GitHub Actions 发布工作流权限并修复示例插件打包与多语言文案问题。

## [0.3.0] - 2027-01-01

[English](#v0-3-0-en) | [简体中文](#v0-3-0-zh-cn)

<a id="v0-3-0-en"></a>
### English

#### Added

- Added 8 new native-style controls: `segmented`, `slider`, `stepper`, `chips`, `wheel`, `date` (using SiYuan `openDatePicker`), `color` (using SiYuan `openColorPicker`), and `carousel` (display & selectable modes with loop, swipe, and autoplay).
- Added safe display rich-text support (`renderRichBlock` / `renderRichInline`) for notes and item descriptions.
- Included bilingual integration guides (`docs/integration-guide*.md`) in the published npm tarball.

#### Changed

- Unified control heights (`wheel`, `chips`, `segmented`, `slider`, `stepper`) to 28px and aligned styling tokens across panel controls, including `b3-select` parity for date/color triggers and flat SiYuan chip styling.
- Disabled desktop carousel drag and added display-mode autoplay toggle.

#### Fixed

- Prevented mobile scroll jumps when clearing date or color pickers.
- Resolved carousel swipe conflicts, scaled down native number input spin buttons, proportionally widened mobile stepper buttons, and kept stepper outer borders above press backgrounds.

<a id="v0-3-0-zh-cn"></a>
### 简体中文

#### 新增

- 新增 8 种原生风格控件：`segmented`、`slider`、`stepper`、`chips`、`wheel`、`date`（调用思源 `openDatePicker`）、`color`（调用思源 `openColorPicker`）与 `carousel`（支持展示/选择双模式、循环、滑动与自动轮播）。
- 为 `note` 与设置项描述新增安全展示型富文本渲染支持（`renderRichBlock` / `renderRichInline`）。
- npm 发布包内附带中英文接入指南（`docs/integration-guide*.md`）。

#### 变更

- 统一 `wheel`、`chips`、`segmented`、`slider`、`stepper` 等控件高度为 28px 并对齐思源视觉 Token，日期与颜色选择器触发器对齐 `b3-select`，标签芯片改为思源扁平风格。
- 禁用桌面端轮播图拖拽并为展示模式增加自动轮播开关。

#### 修复

- 修复移动端清空日期或颜色选择器时的滚动跳动问题。
- 修复轮播图手势滑动冲突、缩放原生数字输入框微调箭头、按比例加宽移动端步进器按钮，并保持步进器外边框位于按压背景之上。

## [0.2.0] - 2027-01-01

[English](#v0-2-0-en) | [简体中文](#v0-2-0-zh-cn)

<a id="v0-2-0-en"></a>
### English

#### Added

- Added independent settings window dialog bridge (`registerSettingsWindowBridge`, `openDialogInDocument`, `showMessageInDocument`, etc.) and action context helpers for Electron detached windows.
- Added `custom` field renderer (`normalize`, `render`, `update`, `destroy`), `--psp-*` CSS design tokens, `className` hooks, and panel lifecycle callbacks (`onOpen`, `onRender`, `onTabChange`, `onClose`).
- Added `disableTextSelection` option and built-in toggle.
- Added the example SiYuan plugin (`example/`) and repository `AGENTS.md` guidance.

#### Changed

- Enabled the mobile new tab bar interaction by default.
- Removed the built-in debug toggle and delegated verbose logging to the host plugin logger.
- Optimized collapse animation, control synchronization, and search indexing performance.

#### Fixed

- Prevented layout shift when scrollbars appear or disappear during collapse animations.
- Kept the mobile search bar collapsible on short tabs without sudden jumps.
- Unfroze and resynced open controls after bulk clear or import operations.

<a id="v0-2-0-zh-cn"></a>
### 简体中文

#### 新增

- 新增 Electron 独立设置窗口弹窗桥接工具（`registerSettingsWindowBridge`、`openDialogInDocument`、`showMessageInDocument` 等）与动作上下文辅助函数。
- 新增 `custom` 自定义字段渲染器（`normalize` / `render` / `update` / `destroy`）、`--psp-*` CSS 设计变量、`className` 钩子与面板生命周期回调（`onOpen` / `onRender` / `onTabChange` / `onClose`）。
- 新增 `disableTextSelection` 选项与内置开关。
- 新增示例思源插件（`example/`）与仓库 `AGENTS.md` 工程规范文档。

#### 变更

- 移动端默认启用新版页签栏交互。
- 移除内置调试开关，将详细日志委派给宿主插件日志器。
- 优化折叠动画、控件状态同步与搜索索引性能。

#### 修复

- 修复折叠展开过程中滚动条出现/消失引起的布局抖动。
- 修复移动端内容较短页签下搜索栏收起时的位置跳动。
- 修复批量清空或导入配置后已打开控件未解冻与未同步的问题。

## [0.1.1] - 2027-01-01

[English](#v0-1-1-en) | [简体中文](#v0-1-1-zh-cn)

<a id="v0-1-1-en"></a>
### English

#### Added

- Initial public release of `@wmy2981/plugin-settings-panel-siyuan`, a reusable SiYuan Note native-style settings panel engine and pluggable storage layer.
- Shipped dual built-in storage adapters (`SingleFileConfigStore` and `MultiFileConfigStore`) with write-then-readback verification, rollback, export/import, and clear-all.
- Shipped Tabs / Flat / Single-page layouts, global multi-locale search with safe `<mark>` highlighting, collapsible sections, unavailable item handling, and 23 built-in locales.
- Configured dual ESM/CJS + bundled `.d.ts`/`.d.cts` builds (`siyuan >= 1.3.1` peer dependency), `publint` / `attw` validation, bilingual documentation, and GitHub Actions OIDC Trusted Publishing.

<a id="v0-1-1-zh-cn"></a>
### 简体中文

#### 新增

- `@wmy2981/plugin-settings-panel-siyuan` 首个公开版本发布，提供面向思源笔记插件的可复用原生风格设置面板引擎与可插拔配置存储层。
- 内置 `SingleFileConfigStore`（单文件）与 `MultiFileConfigStore`（按条目分文件）双存储适配器，支持写后读回校验、失败回滚、导入/导出与清空。
- 内置多页签 / 扁平化 / 单页布局、支持安全 `<mark>` 高亮的全局多语搜索、分组折叠、不可用项灰显与 23 种内置语言包。
- 配置 ESM/CJS 双产物与单文件 `.d.ts`/`.d.cts` 类型打包（`siyuan >= 1.3.1` peer 依赖）、`publint` / `attw` 校验、双语文档与 GitHub Actions OIDC 自动发布流程。

[Unreleased]: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/wmy2981/plugin-settings-panel-siyuan/releases/tag/v0.1.1
