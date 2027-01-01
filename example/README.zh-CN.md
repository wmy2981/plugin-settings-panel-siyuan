# 设置面板示例插件

简体中文 | [English](./README.md)

一个演示如何基于 [`@wmy2981/plugin-settings-panel-siyuan`](https://www.npmjs.com/package/@wmy2981/plugin-settings-panel-siyuan) 开发思源笔记插件的完整示例（通过工作区本地包链接实时联调验证），并尽量复用主项目已有的构建与类型依赖（`vite`、`typescript`、`siyuan`、`@types/node`）。

## 示例覆盖内容

- **工作区本地包联调**：通过 `workspace:*` 链接根目录构建产物，并在构建 `index.js`（CommonJS）时将其打包、保持 `siyuan` 为 external。
- **全部 16 种字段、展示型富文本与两种条目模型**：
  - 分组条目（`defineGroupItem`）：包含默认内联主开关（`inlineControl: "auto"`）、主行下拉框（`inlineControl: "mode"` + `isEnabled`）、主行内联分段滑块（`inlineControl: "density"`）、原生数值滑块（`slider`）、步进器（`stepper`）、多选芯片（`chips`，复用 `.b3-chips` / `.b3-chip`，演示 `min: 0` 允许全取消与不设 `max` 不限数量）、通栏分段滑块（`segmented`）以及纯动作行分组（`inlineControl: "none"`）。
  - 独立顶层行（`defineFieldItem`）：完整演示滚筒选择器（`wheel`）、日历选择（`date`，调用 `openDatePicker` + 旧版降级）、颜色选择（`color`，调用 `openColorPicker` + 预设色板与旧版降级）、轮播（`carousel`，含 `loop: true` 选择型循环预设卡片与 `autoplay: true` 展示型自动播放能力卡片）、动态下拉选项（`optionsProvider` + `panel.refresh()`）、插件侧自管详细日志开关（`PanelLogger`）以及含 Callout、任务列表与占位符外链的展示型富文本 `note` 说明块。
  - 自绘控件（`kind: "custom"`）：同时演示行内右侧自绘控件（`layout: "row"`）以及整行实时角标预览卡片（`layout: "block"`）。
- **深度样式定制与生命周期钩子**：
  - 演示 `--psp-*` 样式变量（`style.vars`）实时热更新、面板/弹窗/分类/条目/字段级 `className` 钩子，以及自动注入独立设置窗口的 `style.customCss`。
  - 演示 `onOpen`、`onRender`、`onTabChange`、`onClose` 回调与 `store.subscribe("*")` 全量状态同步。
- **全部 7 项面板自身内置设置**：通过 `createPanelSettingsItems()` 与 `builtin.bind(panel, store)` 将搜索、折叠、布局、窗口模式、移动端新版页签交互（默认开启）、不可用条目灰显与禁用文字选择暴露给终端用户。
- **可用性约束**：演示 `frontends`、`minAppVersion`、`enabled: false` 与自定义 `unavailableReason()` 钩子。
- **独立设置窗口与思源原生抽屉 / 对话框桥接**：成对调用 `registerSettingsWindowBridge()` / `unregisterSettingsWindowBridge()`，实现 `onDataChanged()` 热重载同步，完整演示 `ctx.openMobileSheetDialog()`（JSON 导入导出与自适应配置摘要）、`ctx.openInputDialog({ mobileSheet: true })`（快捷改名与新增动态选项）与 `ctx.confirm({ mobileSheet: true })`（重置确认），移动端弹出思源原生底部抽屉，桌面端与独立设置窗口弹出原生对话框，并配合 `preheatDialogLayer()` + `ctx.onUnload()` 清理。
- **零额外构建依赖**：复用主项目的 `vite`、`typescript`、`siyuan` 与 `@types/node`，并使用 Node 24 内置 `node:zlib` 打包扁平 `package.zip`。

## 常用命令

在仓库根目录执行：

```bash
pnpm install
pnpm run build
pnpm --filter plugin-settings-panel-example run typecheck
pnpm --filter plugin-settings-panel-example run build
pnpm --filter plugin-settings-panel-example run verify:package
```

或在 `example/` 目录内执行：

```bash
cd example
pnpm run dev             # 开发监听模式，输出到 example/（index.js、index.css、i18n/）
pnpm run typecheck       # 严格 TypeScript 类型检查
pnpm run build           # 生产构建，生成 dist/ 与 package.zip
pnpm run verify:package  # 校验 package.zip 清单、结构与图标
```

## 许可证

[MIT](./LICENSE)
