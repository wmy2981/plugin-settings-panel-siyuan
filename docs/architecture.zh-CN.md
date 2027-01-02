# 架构与内部机制详解

简体中文 | [English](./architecture.md)

本文系统阐述 `@wmy2981/plugin-settings-panel-siyuan` 的模块架构、生命周期、样式隔离与核心交互机制，帮助维护者与深度定制者快速定位问题与演进设计。

## 1. 整体分层与依赖关系

```mermaid
flowchart TD
    Entry["src/index.ts（公开导出）"] --> Panel["SettingsPanel（主编排）"]
    Entry --> Builtin["createPanelSettingsItems（内置设置项工厂）"]
    Entry --> Stores["SingleFileConfigStore / MultiFileConfigStore"]
    Entry --> Utils["配套宿主工具（link / layer / window-bridge / message / dialog / click / rich-text）"]

    Panel --> Render["panel/render.ts"]
    Panel --> Actions["panel/actions.ts"]
    Panel --> Edits["panel/edits.ts"]
    Panel --> Tabs["panel/tabs.ts"]
    Panel --> Swipe["panel/swipe.ts"]
    Panel --> SearchDom["panel/search-dom.ts"]
    Panel --> CollapseDom["panel/collapse-dom.ts"]
    Panel --> Layout["panel/layout.ts"]
    Panel --> Segmented["panel/segmented.ts"]
    Panel --> Wheel["panel/wheel.ts"]
    Panel --> Carousel["panel/carousel.ts"]
    Panel --> Css["panel/css.ts"]

    Render --> Html["panel/html.ts"]
    Render --> Rows["panel/rows.ts"]
    Html --> RichText["core/rich-text.ts"]
    Actions --> Pickers["core/pickers.ts"]
    SearchDom --> SearchCore["core/search.ts"]
    SearchDom --> RichText
    CollapseDom --> CollapseStore["core/collapse-store.ts"]
    Panel --> Availability["core/availability.ts"]
    Availability --> Frontend["core/frontend.ts"]
    Availability --> Version["core/version.ts"]
    Panel --> I18n["i18n/index.ts（en 兜底 + 按需语言包）"]
    Stores --> StorageIO["core/storage-io.ts"]
    CollapseStore --> StorageIO
    Tabs --> StorageIO
```

### 核心设计原则

1. **宿主能力收口**：所有 `src/panel/*` 子模块不直接依赖 `SettingsPanel` 类本身，而是各自声明窄 `Panel*Host` 接口，消除循环依赖，方便单独单测与局部替换。
2. **完全实例级隔离**：每个 `SettingsPanel` 拥有独立的配置快照、类名对象、样式作用域 `scopeId`、`CollapseStateStore`、`PendingClickGuard`、`TextResolver`、`PanelLogger` 与 `ErrorReporter`，多插件同屏并存互不干扰。

## 2. 面板生命周期与独立设置窗口

```mermaid
sequenceDiagram
    participant Caller as 插件代码
    participant Panel as SettingsPanel
    participant Host as 思源 Setting API
    participant Doc as ownerDocument

    Caller->>Panel: open() / show()
    Panel->>Panel: 判定 windowMode（follow / window / dialog）
    Panel->>Host: new Setting({ openInWindow, destroyCallback })
    Panel->>Host: withoutMobileInputFocus(() => setting.open(title))
    alt 普通弹窗 / 移动端抽屉（同步）
        Host-->>Panel: setting.dialog 立即就绪
        Panel->>Doc: attachDialog()
    else Electron 独立设置窗口（异步）
        Panel->>Panel: waitForWindowDialog() 轮询（默认 50ms，30s 超时）
        Host-->>Panel: 独立窗口启动完成，挂出 setting.dialog
        Panel->>Doc: attachDialog()
    end
    Doc->>Doc: 注入作用域 <style> + 预热图层 + 渲染 DOM + 绑定委托与快捷键
    Panel->>Doc: 异步恢复上次页签 / 折叠状态 / 不可用条目磁盘值
    Caller->>Panel: close() 或用户关闭窗口
    Host-->>Panel: destroyCallback()
    Panel->>Panel: 冲刷防抖写盘 + 持久化当前页签 + 清理全部监听与定时器
```

### 独立设置窗口的 4 个关键处理点

1. **异步等待与超时兜底**：`Setting.open()` 走独立窗口时只发送开窗请求，`setting.dialog` 稍后才出现。面板通过 `showGeneration` 代数标记与定时器轮询等待，面板提前关闭或超时（默认 30s）自动清理并报错。
2. **`ownerDocument` 样式与快捷键隔离**：样式表（`ensurePanelCss`、`preheatDialogLayer`）、搜索快捷键监听（捕获阶段 `keydown`）、滚动恢复 `requestAnimationFrame` 与临时 DOM 节点全部绑定在 `dialog.element.ownerDocument` 上，而非主窗口 `document`。
3. **跨窗口 toast、弹窗与移动端抽屉路由**：通过 `showMessageInDocument(ownerDoc, ...)` 路由提示，通过 `openDialogInDocument` / `openMobileSheetDialogInDocument` / `openInputDialogInDocument` / `confirmInDocument`（并直接挂载为 `panel.*` 与 `ctx.*` 方法）路由各类弹窗，优先走目标窗口注册的 `registerSettingsWindowBridge()` 桥接，未注册桥接时提取独立设置窗口宿主对话框原型链上的原生 `Dialog` 构造器，最后回落至目标文档内的原生风格 `.b3-dialog` / `.b3-snackbar` 节点。移动端下 `SettingsPanel.show()`（可通过 `mobile.sheet` 配置）及全部内置弹窗助手均优先调用思源官方原生底部抽屉 API（`openMobileSheetDialog` / `mobileSheet: true`），旧版宿主不支持时自动回退至 `Dialog` / `Setting`。对话框尚未建出前调用的 `panel.showMessage()` 会先暂存在 `pendingMessages`，就绪后立即弹出。
4. **窗口宽度交还宿主**：当检测到 `.b3-dialog--window` 时，`PanelLayout.applyDesktopLayout()` 仅清零内容区内边距并禁止容器滚动，不再测量视口强写宽度或启动视口轮询。

## 3. 多插件样式隔离与原生视觉对齐

### 3.1 作用域隔离机制

- 每个面板实例根据 `style.classPrefix`（默认 `"siyuan-settings-panel"`）和 `style.scopeId`（默认由 `plugin.name` 归一化）生成独立 `<style id="${classPrefix}-css-${scopeId}">`。
- 面板根元素写入 `data-psp-scope="${scopeId}"`，弹窗容器写入 `data-psp-dialog-scope="${scopeId}"`。
- `buildPanelCss()` 生成的全部选择器均锚定在 `.${classPrefix}[data-psp-scope="${scopeId}"]`（展开时传送挂载至 `ownerDocument.body` 的组合框弹层锚定在 `.${comboboxMenu}[data-psp-scope="${scopeId}"]`，实体与图标选择器弹窗锚定在 `.${pickerModal}[data-psp-modal-scope="${scopeId}"]`），`@keyframes` 名称同样带 `${classPrefix}-${scopeId}` 前缀，保证同一文档内不同插件、甚至不同版本的本依赖样式完全隔离。
- 全部输入类控件（`text`、`password`、`number`、`textarea`、`codeEditor`、`stepper`、`date`、`date-range`、`duration`、`spacing`、`color`、`hotkey`、`combobox`、`tags`、`entity`、`icon`）统一复用思源原生 `.b3-text-field` 边框、背景与聚焦样式，内嵌式清空叉号默认关闭并按需开启；`combobox` 展开指示箭头复用思源原生 `--b3-select-background` 与 `<select class="b3-select">` 保持一致；动态 `kv-list` 与 `checkbox-group` 开关列表采用就地 DOM 差量更新，百级选项下仍完整保留思源原生 `.b3-switch` 滑动过渡动画；校验错误提示以脱离文档流方式固定展示在输入框下方，出现或消失时不会造成输入框位移。
- 每次 `attachDialog()` 都会比对 `<style>` 内容并在变化时重写，确保思源热重载插件时无需整页刷新即可更新 CSS。

### 3.2 布局与行结构契约

1. **三种呈现形态**：
   - **多页签（`tabs`）**：桌面端为左侧 220px 列表（窄屏 `<= narrowBreakpoint` 自动收成图标列），移动端为顶部吸顶横向滚动条（带溢出渐隐遮罩与新版左右快捷滚动箭头）。
   - **扁平化（`flat`）**：不渲染页签导航，所有分类页签常驻文档流并展示分类分组标题，与搜索结果共用同一组滚动与内边距样式；切回多页签时自动回到切换前最后停留的分类（`PanelTabs.lastTab`）。
   - **无分类单页**：当 `categories` 为空，或开启 `hideSingleTab` 且仅剩 1 个有内容分类时，自动隐藏页签导航与分组标题，所有条目直接平铺展示。
2. **两种条目渲染形态**：
   - **分组型条目（`kind: "group"`）**：渲染主行（`.__sub`）+ 缩进子行（`.__child`）。通过 `inlineControl` 控制主行内联 `switch`/`select`/`segmented`/`slider`/`stepper`；子行用伪元素 `::before`/`::after` 绘制树形引导线（├ / └），最后一个可见子行由 `markLastChildRow` / `refreshChildMarks` 标上 `.__child--last` 收尾成 └。
   - **独立顶层行（`kind: "field"`）**：不生成主行与缩进类，控件直接平铺在 `.config-items` 顶层；仅当条目不可用且开启灰显时，在其下方附加一条带缩进的原因子行。
3. **无底栏与分割线收尾**：宿主的 `.b3-dialog__action` 始终以 `fn__none` 隐藏；跨条目平铺列表的最后一行由 `markLastRow` / `refreshLastRow` 动态维护 `config-item--last-visible` 以去掉多余底边。

## 4. 数据落盘、防抖与失败回滚

```mermaid
flowchart LR
    Input["控件触发 input / change"] --> Kind{控件类型}
    Kind -- "switch / select / radio / checkbox-group / sortable-list / object-list / range / segmented / chips / wheel / tags / hotkey / combobox / kv-list / entity / icon / file / date / date-range / duration / schedule / spacing / color / carousel" --> Immediate["commitControl() 立即提交"]
    Kind -- "text / password / number / textarea / slider / stepper 输入中" --> Debounce["typeInput() 清除旧报错；无 validate 时进入 pending 防抖队列"]
    Kind -- "失焦 / change / 关面板 / 切布局 / 导出" --> Flush["commitInput() 失焦校验并提交 / flushPending()"]
    Debounce --> Flush
    Immediate --> Mark["markEdits() 记录 dirtyControls 序号"]
    Flush --> Mark
    Mark --> Patch["store.patch() 归一化 + 写盘 + 读回校验"]
    Patch -- "成功" --> SettleOk["settleEdits() + 同步控件 + onChange"]
    Patch -- "失败/读回不一致" --> Rollback["store 回退内存态 + ErrorReporter 报错 + syncControls() 还原控件"]
```

关键边界保护：

1. **在途输入保护（`dirtyControls`）**：写盘是异步的，若用户在写盘完成前继续打字，新输入带更高的 `editSeq`；旧写盘结束回显时跳过仍有更新序号的控件，避免覆盖正在输入的内容或打断光标位置。
2. **整体替换封锁（`freeze()` / `unfreeze()`）**：执行 `clearAllConfigs()` 或 `importConfigs()` 期间先冲刷/丢弃待写队列并冻结面板输入，避免旧值覆盖导入/清空结果；失败时自动解冻。
3. **双内置存储并发与原子性**：
   - `SingleFileConfigStore`：全部写操作经单一 `writeQueue` 串行落盘，同时保留磁盘上未注册的 `foreignData`，避免升级或跨端配置丢失。
   - `MultiFileConfigStore`：启动阶段通过 `prefetch()` 按并发上限 `CONFIG_IO_CONCURRENCY = 4` 并发预读；`patch()` 按条目 id 独立串行队列执行；`importMany()` 在写盘前读取全量快照，任意文件失败时自动按快照回滚已写文件。

## 5. 全局搜索、折叠与移动端滑动

### 5.1 全局搜索

- **就地过滤不重建 DOM**：搜索仅切换行与页签的 `fn__none` 类并按 `TextResolver.variantsOf()` 构造当前语种 + `plugin.i18n` + 内置 `en` + 按需注入的 `i18n.locales` + 开发者 `search.locales` 的同字段多语匹配域。
- **防 XSS 高亮与热键避让**：通过 `TreeWalker` 遍历可见文本节点（跳过 `<select>`、`<textarea>` 与代码高亮叠层 `[data-psp-code-backdrop]`），按 `highlightSegments()` 切分并以 `createTextNode` + `<mark>` 替换，清空时还原并 `normalize()`。当 `hotkey` 控件处于录制态时，全局搜索快捷键（`Ctrl/Cmd+F`、`/`、`Esc`）自动放行避免冲突；当 `combobox` 下拉展开时，按 `Esc` 优先收起菜单而不清空搜索。
- **滚动与导航恢复**：进入搜索时记录桌面各页与移动端滚动容器位置，锁定移动端页签栏实测高度到 `--psp-tabbar-height` 实现平滑收起；退出搜索后恢复导航、激活页签、不可用显隐、持久化折叠态与原始滚动位置。
- **可选桌面端搜索栏渐变模糊背景**：开启 `search.backdropBlur` 后，桌面端搜索启用时根节点会挂上 `--search-blur`，使 `.search` 变为 `pointer-events: none` 的悬浮层，由单层 `::before`（`backdrop-filter` + `mask-image` + 由 `--psp-search-blur-bg` 着色的背景渐变，默认取 `var(--b3-theme-surface, Canvas)` 以动态匹配思源弹窗/设置窗口背景）提供模糊背板，仅输入框恢复 `pointer-events: auto`。`PanelLayout` 通过 `ownerDocument` 所属窗口的 `ResizeObserver`/resize 事件测量搜索栏高度并写入 `--psp-search-overlay-height`，驱动实际滚动容器（页签模式为 `.view`，扁平/搜索态为 `.panes`）的 `padding-top`/`scroll-padding-top`。搜索停用、选项关闭或移动端下会自动移除修饰类、监听与高度变量；`prefers-reduced-transparency` 与不支持 `backdrop-filter` 时自动降级为纯背景渐变。

### 5.2 设置项折叠

- 折叠使用独立隐藏类 `.__child--collapsed`，不复用 `fn__none`，因此与搜索过滤、不可用显隐互不踩踏。
- 交互语义拆分：有子项的可折叠主行点击标题/说明/空白区触发展开/折叠，仅点击右侧开关本身切换启停；当折叠功能被禁用时自动回归整行切开关。
- 开启 `autoExpandOnEnable`（默认 `true`）时，将已折叠条目从关闭拨到开启会自动展开其子项。
- 动画按实测 `offsetHeight` 做 200ms 过渡，连续点击可即时打断；在 `prefers-reduced-motion: reduce` 或 `collapse.animate === false` 或无布局环境（如 jsdom）下自动降级为即时切换。

### 5.3 移动端新版页签与左右滑动

- 开启 `mobile.newTabBar` 后，移动端页签栏切换为内容自适应宽度、加宽边缘渐隐净空区并显示左右快捷滚动箭头。
- 同时开启 `mobile.swipeToSwitch`（默认 `true`）且处于多页签非搜索态时，`PanelSwipe` 监听 `.b3-dialog__content` 触摸事件：
  1. 按位移与斜率锁定横/纵方向，纵向滚动、聚焦态文本输入、聚焦态或横向可滚动代码高亮编辑器（`[data-psp-code-editor]`）、组合框下拉菜单（`[data-psp-combobox-menu]`）、文件拖拽放置区（`[data-psp-file-dropzone]`）、双端区间滑块（`[data-psp-range-wrap]`）、颜色透明度滑块（`[data-psp-color-alpha-wrap]`）、轮播组件（`[data-psp-carousel]`）与横向可滚动子容器自动放行。
  2. 进入双页舞台（`.__panes--swiping`）同步平推当前页与相邻页，并按两页最大高度临时撑开 `minHeight` 避免短页滑向长页被裁断；首尾边界施加橡皮筋阻尼。
  3. 依据距离比例或轻拂速度判定提交切页或回弹，完成后关闭舞台并按顶部搜索框吸顶阈值对齐滚动位置，防止搜索框跳动。
