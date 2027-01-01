# 设置面板示例插件

简体中文 | [English](./README.md)

一个演示如何直接依赖 npm 上的 [`@wmy2981/plugin-settings-panel-siyuan`](https://www.npmjs.com/package/@wmy2981/plugin-settings-panel-siyuan) 开发思源笔记插件的完整示例，并尽量复用主项目已有的构建与类型依赖（`vite`、`typescript`、`siyuan`、`@types/node`）。

## 示例覆盖内容

- **直接依赖 npm 包**：通过工作区配置 `linkWorkspacePackages: false`，使示例直接从 npm 安装 `@wmy2981/plugin-settings-panel-siyuan`，并在构建 `index.js`（CommonJS）时将其打包、保持 `siyuan` 为 external。
- **7 种字段与两种条目模型**：
  - 分组条目（`defineGroupItem`）：包含默认内联主开关（`inlineControl: "auto"`）、主行下拉框（`inlineControl: "mode"` + `isEnabled`）以及纯动作行分组（`inlineControl: "none"`）。
  - 独立顶层行（`defineFieldItem`）：包含动态下拉选项（`optionsProvider`）、调试开关以及带占位符、短链接与外链按钮（`openExternalLink`）的 `note` 说明块。
- **面板自身设置**：通过 `createPanelSettingsItems()` 与 `builtin.bind(panel, store)` 将搜索、折叠、布局、窗口模式、移动端页签与不可用条目灰显暴露给终端用户。
- **可用性约束**：演示 `frontends`、`minAppVersion`、`enabled: false` 与自定义 `unavailableReason()` 钩子。
- **独立设置窗口与思源原生对话框**：成对调用 `registerWindowShowMessage()` / `unregisterWindowShowMessage()`，实现 `onDataChanged()` 热重载同步，通过 `Dialog` + `preheatDialogLayer()` + `ctx.onUnload()` 实现配置 JSON 导入导出，并通过原生 `confirm()` 实现重置确认。
- **零额外构建依赖**：复用主项目的 `vite`、`typescript`、`siyuan` 与 `@types/node`，并使用 Node 24 内置 `node:zlib` 打包扁平 `package.zip`。

## 常用命令

在仓库根目录执行：

```bash
pnpm install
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
