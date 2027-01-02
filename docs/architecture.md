# Architecture & Internals

[简体中文](./architecture.zh-CN.md) | English

This document explains the module architecture, lifecycle, style isolation, and core interactive mechanisms of `@wmy2981/plugin-settings-panel-siyuan`, helping maintainers and advanced users troubleshoot issues and evolve the design safely.

## 1. Layering & Module Dependencies

```mermaid
flowchart TD
    Entry["src/index.ts (Public Exports)"] --> Panel["SettingsPanel (Main Orchestrator)"]
    Entry --> Builtin["createPanelSettingsItems (Preset Factory)"]
    Entry --> Stores["SingleFileConfigStore / MultiFileConfigStore"]
    Entry --> Utils["Host Utilities (link / layer / window-bridge / message / dialog / click / rich-text)"]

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
    Panel --> I18n["i18n/index.ts (en Fallback + On-Demand Locales)"]
    Stores --> StorageIO["core/storage-io.ts"]
    CollapseStore --> StorageIO
    Tabs --> StorageIO
```

### Core Design Principles

1. **Narrow Host Interfaces**: Submodules under `src/panel/*` do not depend directly on the `SettingsPanel` class; instead, each declares a narrow `Panel*Host` interface, eliminating circular dependencies and enabling isolated unit testing.
2. **Full Instance Isolation**: Each `SettingsPanel` owns its own resolved config snapshot, class-name table, style `scopeId`, `CollapseStateStore`, `PendingClickGuard`, `TextResolver`, `PanelLogger`, and `ErrorReporter`, allowing multiple plugins to coexist on screen without interference.

## 2. Panel Lifecycle & Independent Settings Window

```mermaid
sequenceDiagram
    participant Caller as Plugin Code
    participant Panel as SettingsPanel
    participant Host as SiYuan Setting API
    participant Doc as ownerDocument

    Caller->>Panel: open() / show()
    Panel->>Panel: Resolve windowMode (follow / window / dialog)
    Panel->>Host: new Setting({ openInWindow, destroyCallback })
    Panel->>Host: withoutMobileInputFocus(() => setting.open(title))
    alt Regular Dialog / Mobile Sheet (Sync)
        Host-->>Panel: setting.dialog ready immediately
        Panel->>Doc: attachDialog()
    else Electron Detached Settings Window (Async)
        Panel->>Panel: waitForWindowDialog() polling (default 50ms, 30s timeout)
        Host-->>Panel: Detached window opens and exposes setting.dialog
        Panel->>Doc: attachDialog()
    end
    Doc->>Doc: Inject scoped <style> + preheat layer + render DOM + bind delegates & shortcuts
    Panel->>Doc: Async restore last tab / collapse state / unavailable raw disk configs
    Caller->>Panel: close() or user closes window
    Host-->>Panel: destroyCallback()
    Panel->>Panel: Flush debounced writes + persist active tab + dispose listeners & timers
```

### 4 Key Handling Points for Independent Settings Windows

1. **Async Waiting & Timeout Fallback**: When `Setting.open()` opens a detached Electron window, it dispatches an asynchronous window-creation request and populates `setting.dialog` later. The panel tracks a `showGeneration` token and polls on a timer, automatically cleaning up and reporting an error if closed early or timed out (default 30s).
2. **`ownerDocument` Style & Shortcut Isolation**: Stylesheet injection (`ensurePanelCss`, `preheatDialogLayer`), search keyboard shortcut listeners (capture-phase `keydown`), scroll restoration `requestAnimationFrame`, and dynamically created DOM nodes all target `dialog.element.ownerDocument` rather than the main window `document`.
3. **Cross-Window Toast, Modal & Mobile Bottom Sheet Routing**: `showMessageInDocument(ownerDoc, ...)` routes toasts to the settings window itself, and `openDialogInDocument` / `openMobileSheetDialogInDocument` / `openInputDialogInDocument` / `confirmInDocument` (exposed directly as `panel.*` and `ctx.*`) route modals to the detached window—first via `registerSettingsWindowBridge()`, then via the detached window's native `Dialog` constructor extracted from the host dialog prototype chain, and finally falling back to native-styled `.b3-dialog` / `.b3-snackbar` nodes mounted inside `ownerDocument`. On mobile, both `SettingsPanel.show()` (configurable via `mobile.sheet`) and all modal helpers prefer SiYuan's official mobile bottom sheet API (`openMobileSheetDialog` / `mobileSheet: true`) and automatically fall back to `Dialog` / `Setting` on legacy hosts. Any `panel.showMessage()` calls made before the dialog mounts are queued in `pendingMessages` and flushed immediately upon attachment.
4. **Host-Controlled Window Width**: When `.b3-dialog--window` is detected, `PanelLayout.applyDesktopLayout()` only zeroes content padding and locks outer container scrolling without overriding width or polling the viewport.

## 3. Multi-Plugin Style Isolation & Native Visual Alignment

### 3.1 Scope Isolation Mechanism

- Each panel instance injects a dedicated `<style id="${classPrefix}-css-${scopeId}">` based on `style.classPrefix` (default `"siyuan-settings-panel"`) and `style.scopeId` (default normalized from `plugin.name`).
- The panel root carries `data-psp-scope="${scopeId}"`, and the dialog container carries `data-psp-dialog-scope="${scopeId}"`.
- Every selector generated by `buildPanelCss()` is anchored to `.${classPrefix}[data-psp-scope="${scopeId}"]` (portaled combobox dropdown menus mounted on `ownerDocument.body` are anchored to `.${comboboxMenu}[data-psp-scope="${scopeId}"]`, and entity/icon picker modals are anchored to `.${pickerModal}[data-psp-modal-scope="${scopeId}"]`), and `@keyframes` names also carry the `${classPrefix}-${scopeId}` prefix, ensuring complete isolation across plugins and even across different versions of this package in the same document.
- All input-like controls (`text`, `password`, `number`, `textarea`, `codeEditor`, `stepper`, `date`, `date-range`, `duration`, `spacing`, `color`, `hotkey`, `combobox`, `tags`, `entity`, `icon`) share SiYuan's native `.b3-text-field` border/background/focus styling with opt-in inside-input clear buttons (`clearable`, default `false`). The `combobox` trigger reuses SiYuan's native `--b3-select-background` dropdown indicator so its arrow matches `<select class="b3-select">`. Dynamic `kv-list` rows and `checkbox-group` switch lists patch existing DOM elements in place so SiYuan's native `.b3-switch` transition animations are preserved even with hundreds of options. Validation errors render out-of-flow directly beneath the input (`position: absolute`) so appearing/disappearing errors never shift the control.
- Every `attachDialog()` compares `<style>` `textContent` and rewrites it if changed, so plugin hot-reloads update styles without requiring a full page refresh.

### 3.2 Layout & Row Structure Contract

1. **Three Presentation Modes**:
   - **Tabs (`tabs`)**: Left-side 220px vertical list on desktop (collapsing into an icon rail at `<= narrowBreakpoint`), and a sticky horizontal scrolling bar on mobile (with edge fade masks and optional quick-scroll arrows).
   - **Flat (`flat`)**: Hides tab navigation, keeps every category pane in document flow with category group headings, and shares scroll/padding rules with search results; switching back to `tabs` restores the last visited tab (`PanelTabs.lastTab`).
   - **No-Category Single Page**: When `categories` is empty—or when `hideSingleTab` is enabled and only 1 non-empty category remains—tab navigation and group headings are automatically hidden and all items render in a single list.
2. **Two Item Rendering Forms**:
   - **Grouped Item (`kind: "group"`)**: Renders a header row (`.__sub`) plus indented child rows (`.__child`). `inlineControl` controls inline `switch`/`select`/`segmented`/`slider`/`stepper` placement on the header row; child rows draw tree guide lines (`├` / `└`) via `::before`/`::after`, with the last visible child marked `.__child--last` by `markLastChildRow` / `refreshChildMarks` to terminate as `└`.
   - **Standalone Top-Level Row (`kind: "field"`)**: Renders directly inside `.config-items` with no parent header row or child indentation; only when unavailable and grayed out does it append an indented reason row underneath.
3. **No Footer Action Bar & Clean Last Divider**: The host `.b3-dialog__action` bar stays hidden with `fn__none`; the final visible row across flat lists dynamically receives `config-item--last-visible` via `markLastRow` / `refreshLastRow` to omit trailing borders.

## 4. Persistence, Debouncing & Rollback

```mermaid
flowchart LR
    Input["Control fires input / change"] --> Kind{Control Kind}
    Kind -- "switch / select / radio / checkbox-group / sortable-list / object-list / range / segmented / chips / wheel / tags / hotkey / combobox / kv-list / entity / icon / file / date / date-range / duration / schedule / spacing / color / carousel" --> Immediate["commitControl() commits immediately"]
    Kind -- "text / password / number / textarea / slider / stepper typing" --> Debounce["typeInput() clears stale error; queues debounced write when no validate"]
    Kind -- "blur / change / close / relayout / export" --> Flush["commitInput() validates on blur + commits / flushPending()"]
    Debounce --> Flush
    Immediate --> Mark["markEdits() records dirtyControls sequence"]
    Flush --> Mark
    Mark --> Patch["store.patch() normalizes + writes + readback-verifies"]
    Patch -- "Success" --> SettleOk["settleEdits() + sync controls + onChange"]
    Patch -- "Failure / Readback Mismatch" --> Rollback["store restores memory + ErrorReporter + syncControls() reverts UI"]
```

Key Edge Protections:

1. **In-Flight Input Protection (`dirtyControls`)**: Disk writes are asynchronous. If the user keeps typing before an earlier write settles, newer input increments `editSeq`; when the older write finishes, control sync skips fields with newer sequences so active typing and cursor position are never clobbered.
2. **Bulk Replacement Lock (`freeze()` / `unfreeze()`)**: During `clearAllConfigs()` or `importConfigs()`, pending writes are flushed/dropped and panel input is frozen so stale edits cannot overwrite cleared or imported state; failures unfreeze automatically.
3. **Dual Built-in Store Concurrency & Atomicity**:
   - `SingleFileConfigStore`: Serializes all writes through a single `writeQueue` while preserving unrecognized `foreignData` on disk so configs from other versions or platforms are never lost.
   - `MultiFileConfigStore`: Uses `prefetch()` with bounded concurrency (`CONFIG_IO_CONCURRENCY = 4`) at startup, serializes `patch()` per item ID, and snapshots all files before `importMany()` so any write failure rolls back already-written files.

## 5. Global Search, Collapse & Mobile Swipe

### 5.1 Global Search

- **In-Place Filtering Without DOM Rebuilds**: Search only toggles `fn__none` on rows and panes, matching against per-field multi-locale variants built by `TextResolver.variantsOf()` (current locale + `plugin.i18n` + built-in `en` + on-demand `i18n.locales` + developer `search.locales`).
- **XSS-Safe Highlighting & Shortcut Isolation**: Walks visible text nodes via `TreeWalker` (skipping `<select>`, `<textarea>`, and code-editor `[data-psp-code-backdrop]` nodes), splits matches with `highlightSegments()`, and inserts `createTextNode` + `<mark>` nodes; clearing restores original text and calls `normalize()`. When a `hotkey` field is recording, global search shortcuts (`Ctrl/Cmd+F`, `/`, `Esc`) automatically yield so recorded keys never conflict with search; pressing `Esc` while a `combobox` dropdown is open closes the menu without clearing search.
- **Scroll & Navigation Restoration**: Snapshots desktop pane scroll positions and mobile container scroll position upon entering search, locks the measured mobile tab bar height into `--psp-tabbar-height` for smooth collapse, and restores navigation, active tab, unavailable visibility, persisted collapse state, and scroll positions upon exit.
- **Opt-In Desktop Search Backdrop Blur**: With `search.backdropBlur`, the root gets the `--search-blur` modifier on desktop while search is enabled, turning `.search` into a `pointer-events: none` overlay with a single `::before` layer (`backdrop-filter` + `mask-image` + background gradient tinted by `--psp-search-blur-bg`, which defaults to `var(--b3-theme-surface, Canvas)` to match the SiYuan dialog/settings-window background) and restoring `pointer-events: auto` only on the input field. `PanelLayout` measures the search bar through the `ownerDocument` window's `ResizeObserver`/resize events and writes `--psp-search-overlay-height`, which drives `padding-top`/`scroll-padding-top` on whichever container scrolls (tabs: `.view`; flat/search: `.panes`). The modifier, observer, and height variable are removed when search is disabled, the option is turned off, or the frontend is mobile; `prefers-reduced-transparency` and missing-`backdrop-filter` environments fall back to the plain background gradient.

### 5.2 Collapsible Sections

- Collapse uses a dedicated `.__child--collapsed` class rather than `fn__none`, preventing interference with search filtering and unavailable-item visibility.
- Split click semantics: clicking the title, description, or empty space of a collapsible header toggles expansion, while clicking the inline switch itself toggles enabled state; when collapse is disabled, clicking anywhere on the header row toggles the switch.
- When `autoExpandOnEnable` is enabled (default `true`), switching a collapsed item from off to on automatically expands its child rows.
- Transitions animate measured `offsetHeight` over 200ms and can be interrupted immediately; under `prefers-reduced-motion: reduce`, `collapse.animate === false`, or layout-less environments (like jsdom), collapse falls back cleanly to instant toggling.

### 5.3 Mobile New Tab Bar & Horizontal Swipe

- Enabling `mobile.newTabBar` switches the mobile tab bar to content-sized tabs, wider edge-fade clearances, and left/right quick-scroll arrow buttons.
- When `mobile.swipeToSwitch` is also enabled (default `true`) in tabs mode outside search, `PanelSwipe` listens to touch events on `.b3-dialog__content`:
  1. Locks horizontal vs. vertical direction by displacement and slope, yielding naturally to vertical scrolling, focused text inputs, focused or horizontally scrollable code editors (`[data-psp-code-editor]`), open combobox menus (`[data-psp-combobox-menu]`), file dropzones (`[data-psp-file-dropzone]`), range sliders (`[data-psp-range-wrap]`), color alpha sliders (`[data-psp-color-alpha-wrap]`), carousels (`[data-psp-carousel]`), and horizontally scrollable child containers.
  2. Enters a dual-pane stage (`.__panes--swiping`) translating the current and adjacent panes in lockstep, temporarily setting `minHeight` to the taller pane so shorter panes do not clip mid-swipe, with rubber-band damping at the first/last tabs.
  3. Commits a tab switch or springs back based on distance ratio or flick velocity, then tears down the stage and aligns scroll position against the sticky search bar threshold to avoid jumpiness.
