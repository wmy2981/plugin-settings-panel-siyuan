# 开发全流程指南

简体中文 | [English](./development.md)

本文面向 `@wmy2981/plugin-settings-panel-siyuan` 的维护者与贡献者，覆盖从本地环境初始化、日常编码、单元测试、跨仓库本地联调到打包发布 npm 的完整工程流程。

## 1. 环境与工具链要求

| 工具 | 版本要求 | 说明 |
| --- | --- | --- |
| Node.js | `>= 24.0.0` | 与 `package.json` 的 `engines.node` 对齐 |
| pnpm | `12.x`（由 `packageManager` 指定） | 统一包管理器，提交 `pnpm-lock.yaml` |
| TypeScript | `6.x` | 启用 `strict`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax` |
| Vite | `8.x` | 库模式构建双格式产物（ESM `dist/index.js` + CJS `dist/index.cjs`） |
| Vitest | `5.x` + `jsdom` | 单元测试与 DOM 交互验证 |

### 首次拉取与安装

```bash
git clone https://github.com/wmy2981/plugin-settings-panel-siyuan.git
cd plugin-settings-panel-siyuan
pnpm install
```

> 说明：pnpm 12 默认禁止未显式放行的依赖构建脚本，如需新增带安装脚本的依赖，请在 [pnpm-workspace.yaml](../pnpm-workspace.yaml) 的 `allowBuilds` 中按包名显式声明，不要全局放开。

### 常用命令速查

| 命令 | 作用 |
| --- | --- |
| `pnpm run typecheck` | 对源码（`src/`）与构建配置执行严格类型检查 |
| `pnpm run typecheck:test` | 对测试代码（`tests/`）执行严格类型检查 |
| `pnpm test` | 运行全量 Vitest 单元测试（单次退出） |
| `pnpm run test:watch` | 监听模式运行 Vitest，适合日常开发 |
| `pnpm run build` | 执行 `vite build`（ESM + CJS + sourcemap）与 `vite build --mode dts`（单文件 `.d.ts` + `.d.cts`） |
| `pnpm run check:changelog` | 校验双语 `CHANGELOG.md` 的格式规范、锚点与语言跳转链接 |
| `pnpm run release:notes` | 按版本号提取双语 GitHub Release 发行说明（`--version <x.y.z>`） |
| `pnpm run check:pkg` | 通过 `publint --strict` 与 `attw` 校验导出配置及多模式 TypeScript 类型解析 |
| `pnpm pack --dry-run` | 预览 npm 发布包内实际包含的文件清单 |

## 2. Git 分支模型与提交规范

1. **双分支约定**：
   - `dev`：日常开发分支，所有功能开发、缺陷修复与重构均在此分支进行。
   - `main`：稳定发布分支，只合并经过完整静态检查、测试与构建验收的提交。
2. **提交粒度与格式**：
   - 一个独立小改动对应一个 commit，避免混杂无关修改。
   - 统一采用英文祈使句 Conventional Commits，描述首字母小写，例如：
     - `feat(panel): add custom unavailable reason hook`
     - `fix(store): rollback memory snapshot on read-back mismatch`
     - `docs: add full development workflow documentation`
     - `test(swipe): cover rtl rubber-band edge cases`
3. **产物不入库**：`dist/`、`node_modules/`、`coverage/` 均已在 `.gitignore` 忽略，禁止手动提交构建产物。

## 3. 仓库目录与代码分层

```text
plugin-settings-panel-siyuan/
├── docs/                         # 全流程开发、架构与接入文档
├── example/                      # 示例思源插件工作区（通过 workspace:* 本地联调）
├── src/
│   ├── index.ts                  # 唯一公开导出入口（树摇友好）
│   ├── types.ts                  # 全部公开类型与条目归一化函数
│   ├── i18n/
│   │   ├── codes.ts              # 23 种内置语言码清单与类型
│   │   ├── locales/              # 按需拆分的单语言词典（`<code>.ts`）与 `index.ts` 汇总入口
│   │   └── index.ts              # 语言码映射（兼容 zh_CN/zh_CHT）与 TextResolver（主入口仅内置 en 兜底）
│   ├── core/                     # 无 DOM 或轻量宿主适配的通用机制层
│   │   ├── availability.ts       # 可用性判定（enabled/frontends/version/custom）
│   │   ├── click.ts              # 实例级 PendingClickGuard（多分类按钮防重）
│   │   ├── clipboard.ts          # 独立窗口安全剪贴板写入工具（Async API + execCommand 降级）
│   │   ├── collapse-store.ts     # 实例级折叠状态存储与持久化
│   │   ├── color.ts              # 多格式颜色解析、Alpha 透明度转换与 HEX/HEXA/RGBA/HSLA 输出
│   │   ├── date-range.ts         # 日期/时间区间边界与跨午夜校验归一化
│   │   ├── dialog.ts             # 跨独立窗口弹窗路由（Dialog / confirm / input / mobile sheet）
│   │   ├── duration.ts           # 时长单位换算（ms/s/min/h/d）、最优展示单位选择与归一化
│   │   ├── entity.ts             # 思源笔记本 / 文档 / 标签 / 模板 / 工作空间文件 / 块 / 数据库内核 HTTP API 适配
│   │   ├── error.ts              # 实例级 ErrorReporter
│   │   ├── file.ts               # 纯浏览器本地文件读取、类型/体积校验与 Blob 导出工具
│   │   ├── frontend.ts           # 前端判别与移动端防软键盘自动聚焦
│   │   ├── highlight.ts          # 思源宿主 window.hljs 按需加载器、语法高亮与代码块主题样式兜底
│   │   ├── hotkey.ts             # 思源标准快捷键归一化、键盘事件转换与跨平台展示格式化
│   │   ├── icon.ts               # ownerDocument <symbol id="icon..."> 扫描与内置分组 Emoji 词表
│   │   ├── layer.ts              # 弹窗入场图层预热
│   │   ├── link.ts               # 外链安全打开（先派发 open-link）
│   │   ├── list-controls.ts      # checkbox-group / sortable-list / object-list 纯逻辑与归一化工具
│   │   ├── logger.ts             # 实例级分级日志器
│   │   ├── message.ts            # 跨独立窗口 toast 路由与桥接
│   │   ├── pickers.ts            # 原生 openDatePicker / openColorPicker 桥接（含 Alpha 支持与旧版弹窗降级）
│   │   ├── range.ts              # 双端区间滑块边界、minGap/maxGap、推动/交叉、区间平移与刻度计算
│   │   ├── rich-text.ts          # 安全展示型富文本渲染、链接/图片协议校验与 escapeHtml
│   │   ├── schedule.ts           # 定时周期与 5 段 Cron 双向转换、校验及未来触发时间计算
│   │   ├── search.ts             # 全局搜索纯算法（解析、同字段多语匹配、安全高亮分段）
│   │   ├── spacing.ts            # 四向间距归一化、全向/轴向联动与预设解析
│   │   ├── storage-io.ts         # 低层 petal 存储 IO 与并发限流 mapLimit
│   │   ├── store.ts              # normalizeConfig + SingleFileConfigStore + MultiFileConfigStore
│   │   ├── version.ts            # SemVer 解析比较与区间校验
│   │   └── window-bridge.ts      # 跨独立窗口 toast 与弹窗桥接注册（Symbol.for）
│   └── panel/                    # 设置面板 UI 编排与交互子模块
│       ├── classes.ts            # 参数化类名工厂与作用域属性常量
│       ├── css.ts                # 按插件名隔离的 CSS 生成器与 ownerDocument 注入
│       ├── html.ts               # 思源原生风格 HTML 构造器（含转义与 37 种控件）
│       ├── issue6-css.ts         # Issue #6 控件作用域样式片段（并入 buildPanelCss 统一生成）
│       ├── issue6-html.ts        # Issue #6 控件 HTML 构造器（object-list/sortable-list/checkbox-group/duration/date-range/schedule/spacing/alert/variables）
│       ├── issue6-controls.ts    # Issue #6 控件交互控制器（就地差量更新、拖拽排序、多字段弹窗、时间选择与变量插入）
│       ├── rows.ts               # 行标记、缓存分组、最后一行与 └ 引导线重算
│       ├── layout.ts             # 桌面端宽度测量/视口轮询、独立窗口、移动端布局与搜索栏悬浮高度同步
│       ├── edits.ts              # 即改即存、防抖合并、在途输入保护与失败回滚
│       ├── tabs.ts               # 页签切换、滚入可见范围、渐隐箭头与页签记忆
│       ├── swipe.ts              # 移动端内容区左右滑动双页舞台与橡皮筋回弹
│       ├── collapse-dom.ts       # 折叠 DOM 过渡动画、RTL 方向键与状态同步
│       ├── search-dom.ts         # 搜索 DOM 显隐、安全 <mark> 高亮、快捷键与滚动恢复
│       ├── segmented.ts          # 分段滑块 DOM 控制器、平滑滑块定位动画与尺寸监听
│       ├── wheel.ts              # 滚筒选择器 DOM 控制器、滚动吸附、鼠标滚轮与键盘导航
│       ├── carousel.ts           # 轮播卡片控制器、移动端触摸滑动、指示器与展示型遵守减少动态效果的自动轮播
│       ├── code-editor.ts        # textarea 语法高亮叠层控制器（rAF、IME、ResizeObserver、独立窗口与只读代码块补绘）
│       ├── hotkey.ts             # 快捷键录制 DOM 控制器（ownerDocument 捕获、搜索热键避让与重置）
│       ├── combobox.ts           # 可搜索组合框下拉控制器（过滤、单/多选、自由输入与视口定位）
│       ├── p1-pickers.ts         # P1 思源生态控件控制器（实体弹窗/标题回显、图标网格弹窗、本地文件读取/拖拽）
│       ├── actions.ts            # 控件事件委托、kv-list 弹窗 CRUD 与 PanelActionContext 构造
│       ├── render.ts             # 多页签/扁平化/无分类单页与分组/顶层行渲染
│       ├── settings-panel.ts     # SettingsPanel 主编排类与热更新配置 API
│       └── builtin-items.ts      # 可选的面板自身内置设置项预设工厂
└── tests/
    ├── mocks/siyuan.ts           # siyuan 宿主替身与内存存储插件工厂
    ├── setup.ts                  # 测试全局复位（DOM、window.siyuan、未关闭面板清理）
    ├── store.test.ts             # 归一化、双内置存储与折叠存储测试
    ├── core-utils.test.ts        # 版本、前端、可用性、搜索算法、23 语种与配套工具测试
    ├── rich-text.test.ts         # 展示型富文本渲染与 XSS 安全防护测试
    ├── p0-controls.test.ts       # P0 控件测试（异步选项、分组下拉、密钥、自由标签、快捷键、组合框、键值对、行内校验）
    ├── p1-controls.test.ts       # P1 思源生态控件测试（笔记本/文档/标签实体、图标/Emoji、本地文件读取导入）
    ├── p2-controls.test.ts       # P2 控件测试（单选组、双端区间滑块、颜色 Alpha、分区标题、分割线与只读状态行）
    ├── issue6-controls.test.ts   # Issue #6 新增与增强控件测试（object-list、sortable-list、checkbox-group、entity 扩展、variables、duration、date-range、schedule、alert、spacing）
    └── settings-panel.test.ts    # 面板完整交互、隔离、独立窗口与内置预设项集成测试
```

### 分层铁律

1. `src/core/` **不得反向依赖** `src/panel/`。
2. `src/panel/` 各子模块（`layout.ts`、`edits.ts`、`tabs.ts`、`swipe.ts`、`collapse-dom.ts`、`search-dom.ts`、`segmented.ts`、`wheel.ts`、`carousel.ts`、`actions.ts`、`render.ts`）之间尽量不互相强耦合，只通过窄 `Host` 接口访问 `SettingsPanel` 的能力。
3. 公开 API 统一收口在 `src/index.ts`，调整导出时同步检查 `.d.ts` 生成结果与 `README*` / `docs/integration-guide*.md`。

## 4. 必须遵守的编码与运行时红线

1. **零全局单例**：本包可能在同一思源工作空间中被多个插件（甚至不同版本）同时引入。所有运行态（布局模式、搜索开关、折叠状态、不可用显隐、点击防重集合、日志器、错误上报）必须挂在实例上，严禁使用模块级可变全局变量（`window-bridge.ts` 的跨窗口桥接除外，它显式按 `Symbol.for` 协调主/子窗口）。
2. **严禁使用 Node / Electron API**：不得引入 `node:fs`、`require("electron")` 等非浏览器运行期 API；一切持久化只能经由 `plugin.loadData` / `saveData` / `removeData` 及内核 `/api/file/*`。
3. **`siyuan` 必须保持 external 且不污染全局声明**：
   - `vite.config.ts` 已配置 `rolldownOptions.external: ["siyuan"]`，禁止将 `siyuan` 打进产物。
   - 不得在包内使用 `declare module "siyuan"` 扩展宿主类型，以免与使用方插件不同版本的 `siyuan` 类型产生冲突；直接使用 `siyuan >= 1.3.1` 原生导出的类型与 API（如 `Setting({openInWindow})`、`window.siyuan.config.system.settingsWindow`、`openMobileSheetDialog`、`confirm`）。
4. **独立设置窗口 `ownerDocument` 意识**：
   - Electron 独立设置窗口模式下，对话框挂载在另一个 `BrowserWindow` 的文档中。
   - 样式注入（`ensurePanelCss`、`preheatDialogLayer`）、节点创建（`createElement` / `createTextNode`）、事件监听（`keydown` 捕获）与定时器/动画帧（`defaultView.requestAnimationFrame`）都必须基于 `dialog.element.ownerDocument`，不得假定等于主窗口 `document`。
   - 跨文档判断节点类型时避免 `target instanceof Element` 误判或做好兜底。
5. **样式与 DOM 安全**：
   - 原生 TypeScript + 原生 DOM，不引入 React/Vue/第三方 UI 库。
   - 严禁复用 `.config__tab-container`、`.config__side`、`.config__tab-wrap` 等会被思源内核查询并触发销毁的结构类。
   - 所有用户输入与文案进入 HTML 字符串前必须经过 `escapeHtml`；搜索高亮只通过 `createTextNode` 与 `mark.textContent` 构建，严禁字符串拼 HTML。
   - 每次打开面板都核对并按需重写 `<style>` 的 `textContent`，保证插件禁用/重载无需刷新页面即可生效。
6. **代码风格**：4 空格缩进、双引号、分号、中文注释，严格通过 `tsconfig.json`（含 `verbatimModuleSyntax`、`noUnusedLocals`、`noUnusedParameters`）。

## 5. 常见开发任务的标准流程

### 5.1 新增一个开发者配置项

1. **定义类型**：在 `src/types.ts` 对应的 `Panel*Options` 与 `SettingsPanelConfig` 中补充字段及 JSDoc 说明。
2. **解析默认值**：在 `src/panel/settings-panel.ts` 的 `ResolvedConfig` 和 `resolveConfig()` 中给出明确默认值。
3. **接入运行时热更新**：在 `SettingsPanel.updateConfig()` 以及按需提供的专用 setter（如 `setXxx()`）中处理打开状态下的就地生效或安全重绘。
4. **同步消费端**：在对应的 `src/panel/*.ts` 子模块 Host 接口中暴露只读 getter 并接入逻辑。
5. **补齐测试与文档**：在 `tests/settings-panel.test.ts` 验证初始配置与热更新行为，同步更新 `docs/integration-guide.zh-CN.md` 与 `docs/integration-guide.md`。

### 5.2 新增一种控件字段类型

1. 在 `src/types.ts` 的 `SettingField` 联合类型中新增分支。
2. 若该控件具有持久化取值，在 `src/core/store.ts` 的 `normalizeConfig()` 中补充类型校验与默认值回落；无持久化取值则显式跳过。
3. 在 `src/panel/html.ts` 编写行构造器（支持 `isChild: boolean` 以同时兼容分组子行与独立顶层行），必要时在 `src/panel/css.ts` 补齐桌面端与 `<= narrowBreakpoint` 窄屏规则。
4. 在 `src/panel/render.ts` 的 `fieldHtml()` 分发渲染；在 `src/panel/actions.ts` 与 `src/panel/edits.ts` 接入事件委托、提交与 `applyConfig()` 回显。
5. 在 `src/panel/search-dom.ts` 的 `searchRecordOf()` 决定是否索引新控件的可见文案。
6. 在 `tests/store.test.ts` 与 `tests/settings-panel.test.ts` 补充归一化、渲染、编辑、失败回滚与搜索用例。

### 5.3 新增或修改内置文案

1. 所有内置键集中在 `src/i18n/locales/<code>.ts` 的 23 个语言文件中；新增键必须同时补齐全部 23 种语言（至少保证 `en` 与 `zh-CN` / `zh-TW` 准确无误，其余语种同步补齐，禁止缺失键导致多语退化）。
2. 在 `tests/core-utils.test.ts` 校验语言数与解析结果。

### 5.4 修改样式规则

1. 样式统一在 `src/panel/css.ts` 的 `buildPanelCss()` 中维护。
2. 每条面板规则必须挂在 `${R}`（即 `.${c.root}[data-psp-scope="${scopeId}"]`）下，确保多插件隔离；涉及窄屏断点一律使用参数 `${narrowBreakpoint}px` 而非写死 `750px`。
3. 遵循统一的思源原生控件样式规范：单行控件高度 `28px`、默认定宽响应 `var(--psp-control-width, 200px)`；主容器圆角 `var(--b3-border-radius, 6px)`、小按钮与高亮统一 `var(--b3-border-radius-s, 4px)`；主控件文字 `14px` / 行高 `20px`（单位/辅助文案与颜色色值代码 `12px`）；外框边框统一 `var(--b3-border-color)`，输入/选择主容器使用思源原生柔光聚焦环，内部小按钮与芯片使用 `2px solid var(--b3-theme-primary)`；禁用态统一 `opacity: .6` 与 `cursor: default`；微交互使用 `var(--psp-transition-fast)`，位移/展开动效使用 `var(--psp-transition-motion)`。
4. 如涉及动效，必须在 `@media (prefers-reduced-motion: reduce)` 中同步关闭。

## 6. 测试编写与运行规范

### 6.1 测试环境设计

- 测试运行在 Vitest `vmThreads` + `jsdom` 环境下，通过 `vitest.config.mts` 将 `siyuan` 模块别名为 `tests/mocks/siyuan.ts`。
- `tests/setup.ts` 会在每个用例前重置 `document`、`window.siyuan`、`mockState`，在每个用例后自动调用 `closeOpenSettings()` 回收遗留弹窗与定时器，防止定时器泄漏。
- 涉及持久化读写的测试优先使用 `createMemoryPlugin()`，它会完整模拟 `loadData` / `saveData` / `removeData` 及 `/api/file/readDir`，能真实触发写后读回校验与回滚分支。

### 6.2 推荐覆盖维度

每次提交至少覆盖以下受影响维度：

1. **纯逻辑**：版本比较、前端判别、可用性多原因排序、搜索匹配与安全高亮分段。
2. **存储可靠性**：单文件与分文件读写、写后读回不一致回滚、并发/独占锁、导入失败快照回滚。
3. **面板交互**：24 种控件渲染与提交、异步 `optionsProvider` 加载/回退/重试、行内校验、独立顶层行与分组主子行、防抖与关窗补写、只读禁用与提示。
4. **可配置性与热更新**：布局切换、搜索启停/快捷键与桌面端搜索栏渐变模糊背景、折叠模式与批量折叠、不可用显隐与懒读磁盘旧值、页签记忆。
5. **边界与隔离**：Electron 独立设置窗口异步轮询与 `ownerDocument` 样式/提示路由、多插件同文档 CSS 作用域隔离。

## 7. 本地联调与交付验收

### 7.1 本地交付闸门（缺一不可）

```bash
pnpm run typecheck
pnpm run typecheck:test
pnpm test
pnpm run build
pnpm run check:pkg
pnpm pack --dry-run
```

检查要点：

1. `dist/index.js`（ESM）、`dist/index.cjs`（CJS）、`dist/index.d.ts` 与 `dist/index.d.cts` 均已生成，且 `pnpm run check:pkg`（`publint --strict` + `attw`）零警告零错误通过。
2. `dist/index.js` 与 `dist/index.cjs` 中仍保留对 `"siyuan"` 的外部引用，未将 `siyuan` 打入包内。
3. `pnpm pack --dry-run` 仅包含 `dist/`、`docs/integration-guide.md`、`docs/integration-guide.zh-CN.md`（以及 npm 自动带入的 `docs/README.md`、`docs/README.zh-CN.md`）、`LICENSE`、`package.json`、`README.md`、`README.zh-CN.md`，无测试文件、源码冗余或临时文件。

### 7.2 在真实思源插件仓库中本地联调

1. 在本仓库执行 `pnpm run build && pnpm pack`，生成 `wmy2981-plugin-settings-panel-siyuan-<version>.tgz`（或使用 `pnpm link`）。
2. 在目标思源插件仓库中安装该本地 tarball：
   ```bash
   pnpm add file:../plugin-settings-panel-siyuan/wmy2981-plugin-settings-panel-siyuan-<version>.tgz
   ```
3. 运行目标插件的 `pnpm run typecheck && pnpm run build`，验证 CJS 插件产物能正常打包并保留 `siyuan` 为 external。
4. 如需在真实思源内核上做端到端验证，务必使用**全新的临时工作空间目录与独立端口**启动隔离内核实例，绝不触碰日常工作空间数据。

## 8. 版本发布全流程（npm & GitHub Actions OIDC 自动发行）

> 未经明确授权不得擅自修改版本号、推送标签或执行发布。

本仓库通过 [`.github/workflows/release.yml`](../.github/workflows/release.yml) 使用 **npm Trusted Publishing（OIDC）** 实现免长期 `NPM_TOKEN` 的自动发行，并自动附带 Sigstore Provenance 溯源证明。

1. 在 `dev` 分支完成全部改动并通过第 7.1 节全部检查，确保 `git status` 工作树干净。
2. 更新 `CHANGELOG.md`（将 `[Unreleased]` 下的变更归档至新的 `## [<version>] - YYYY-MM-DD` 双语版本节，确保包含 `### English` 与 `### 简体中文`、版本内语言跳转链接与锚点及底部对比链接），并同步更新 `README.md`、`README.zh-CN.md` 及 `docs/` 中与本次变更相关的说明。
3. 按 SemVer 规范提升 `package.json` 的 `version`（破坏性变更升 major，向后兼容新功能升 minor，问题修复升 patch）。
4. 合并 `dev` 到 `main` 并推送 `main`。
5. 为 `main` 对应提交打 `v<version>` Git tag 并推送标签：
   ```bash
   git tag v<version>
   git push origin v<version>
   ```
6. GitHub Actions 将自动校验 tag 与 `package.json` 版本一致，通过 `scripts/release-notes.mjs` 校验 `CHANGELOG.md` 中对应版本的双语发行说明，执行类型检查、单元测试、构建、`publint --strict` 与 `attw` 校验，通过 OIDC 自动发布到 npm（`--provenance --access public`，预发布版本自动匹配对应 dist-tag），并自动提取双语发行说明（含发行说明内语言跳转链接）创建 GitHub Release。
