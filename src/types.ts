/**
 * 思源插件设置面板核心类型定义。
 */
import type {
    Dialog,
    Plugin,
} from "siyuan";
import type {
    ConfirmDialogOptions,
    DialogOptions,
    InputDialogOptions,
    MobileSheetDialogOptions,
    MobileSheetOptions,
} from "./core/window-bridge";
import type {BuiltinLocaleCode} from "./i18n/codes";

/** 设置项适用的前端标识。 */
export type PanelFrontend = "desktop" | "mobile" | "electron-desktop";

/** 面板布局模式：多页签或扁平化。 */
export type PanelLayoutMode = "tabs" | "flat";

/** 面板打开方式：跟随思源设置、强制独立窗口或强制弹窗。 */
export type SettingsWindowMode = "follow" | "window" | "dialog";

/** 设置项折叠模式：禁用、新条目默认展开或新条目默认折叠。 */
export type CollapseMode = "disabled" | "expanded" | "collapsed";

/** 日历/时间选择控件模式（与思源 `openDatePicker` API 对齐）。 */
export type DatePickerMode = "date" | "datetime-local" | "time";

/** 单个条目的配置键值对象。 */
export type ItemConfig = Record<string, unknown>;

/** 下拉选项。label 与 group 支持纯文本或 i18n key。 */
export interface SettingOption {
    value: string;
    label: string;
    /** 可选分组标题（在 `select` 中渲染为原生 `<optgroup>`，在 `combobox` 中渲染为分组标题）。 */
    group?: string;
}

/** 可搜索组合框选项（支持分组、副标题说明与图标）。 */
export interface ComboboxOption extends SettingOption {
    /** 选项副标题说明（纯文本或 i18n key，参与输入过滤）。 */
    description?: string;
    /** 思源内置 SVG symbol 名（如 `iconSparkles`）。 */
    icon?: string;
    /** 自定义完整 SVG 标记（优先级高于 `icon`）。 */
    iconSvg?: string;
}

/** 动态键值对列表条目。 */
export interface KeyValueEntry {
    /** 键名。 */
    key: string;
    /** 键值。 */
    value: string;
    /** 可选启用状态（仅当字段开启 `enableToggle: true` 时生效并持久化）。 */
    enabled?: boolean;
}

/** 思源生态实体选择器支持的目标实体类型。 */
export type SiYuanEntityType = "notebook" | "document" | "tag";

/** 思源实体选项（用于内置 API 结果、自定义 `loader` 与选中回显）。 */
export interface EntityOption {
    /** 持久化标准值（笔记本 ID、文档块 ID 或标签名）。 */
    id: string;
    /** 展示名称（如笔记本名、文档标题或 `#标签`）。 */
    label: string;
    /** 可选副标题（如文档所属笔记本或完整路径 `hPath`）。 */
    description?: string;
    /** 可选图标（Unicode Emoji 或思源图标名）。 */
    icon?: string;
    /** 文档所属笔记本 ID。 */
    notebookId?: string;
    /** 文档在笔记本内的存储路径（用于树形展开子文档）。 */
    path?: string;
    /** 是否包含子文档（决定文档树是否显示展开箭头）。 */
    hasChildren?: boolean;
    /** 笔记本是否已关闭。 */
    closed?: boolean;
    /** 标签出现次数（可选）。 */
    count?: number;
}

/** 实体选择器自定义 `loader` 回调参数。 */
export interface EntityLoaderContext {
    /** 当前实体类型。 */
    readonly entityType: SiYuanEntityType;
    /** 搜索关键字（为空表示拉取列表或展开树节点）。 */
    readonly query: string;
    /** 文档树展开时的目标笔记本 ID。 */
    readonly notebookId?: string;
    /** 文档树展开时的父路径（根级为 `"/"`）。 */
    readonly path?: string;
}

/** 图标选择器可选来源模式。 */
export type IconPickerMode = "both" | "siyuan" | "emoji";

/** 图标选择器内置/自定义 Emoji 选项。 */
export interface IconEmojiOption {
    /** Unicode Emoji 字符（或自定义符号文本）。 */
    value: string;
    /** 可选展示标签（参与搜索过滤与悬浮提示）。 */
    label?: string;
    /** 附加检索关键词。 */
    keywords?: readonly string[];
    /** 可选分组标识。 */
    group?: string;
}

/** 本地文件控件读取模式。 */
export type FileReadMode = "text" | "dataURL" | "base64" | "json" | "none";

/** 本地文件控件结构化持久化对象（`valueFormat: "object"`）。 */
export interface FileFieldValue {
    /** 原始文件名。 */
    name: string;
    /** 浏览器识别的 MIME 类型（如 `"text/css"`、`"image/png"`）。 */
    type: string;
    /** 文件字节大小。 */
    size: number;
    /** 文件最后修改时间戳（ms）。 */
    lastModified?: number;
    /** 按 `readAs` 读取出的内容（`text`/`dataURL`/`base64` 为 `string`，`json` 为解析值，`none` 时省略）。 */
    content?: unknown;
}

/** 本地文件控件选择后的运行时回调负载（附带浏览器原生 `File` 对象）。 */
export interface ReadFilePayload extends FileFieldValue {
    /** 浏览器原生 `File` 实例（仅回调期可用，不写入配置）。 */
    readonly file: File;
}

/** 分段滑块选项。label 支持纯文本或 i18n key，可选附带图标。 */
export interface SegmentedOption extends SettingOption {
    /** 思源内置 SVG symbol 名（如 `iconSettings`）。 */
    icon?: string;
    /** 自定义完整 SVG 标记（优先级高于 `icon`）。 */
    iconSvg?: string;
}

/** 多选芯片（Filter Chip）选项。label 支持纯文本或 i18n key，可选附带图标。 */
export interface ChipOption extends SettingOption {
    /** 思源内置 SVG symbol 名（如 `iconTag`）。 */
    icon?: string;
    /** 自定义完整 SVG 标记（优先级高于 `icon`）。 */
    iconSvg?: string;
}

/** 带选项说明的单选组（`kind: "radio"`）选项。 */
export interface RadioOption extends SettingOption {
    /** 选项说明文案（纯文本或 i18n key，支持展示型富文本）。 */
    description?: string;
    /** 可选状态/特性徽标文案（纯文本或 i18n key，如 `"推荐"` / `"Beta"`）。 */
    badge?: string;
    /** 思源内置 SVG symbol 名（如 `iconSparkles`）。 */
    icon?: string;
    /** 自定义完整 SVG 标记（优先级高于 `icon`）。 */
    iconSvg?: string;
    /** 是否单独禁用该选项（默认 `false`）。 */
    disabled?: boolean;
}

/** 双端区间滑块（`kind: "range"`）持久化元组 `[start, end]`。 */
export type RangeValue = readonly [number, number];

/** 双端区间滑块的自定义刻度点。 */
export interface RangeTick {
    /** 刻度对应数值（必须在 `[min, max]` 范围内）。 */
    value: number;
    /** 可选刻度展示文案（纯文本或 i18n key；省略时显示格式化数值）。 */
    label?: string;
}

/** 颜色控件输出与持久化格式。 */
export type ColorFormat = "hex" | "hexa" | "rgba" | "hsla";

/** 状态行与分区标题徽章的语义配色。 */
export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

/** 只读状态行（`kind: "status"`）的动态/异步快照结构。 */
export interface StatusSnapshot {
    /** 主状态展示文本（纯文本或 i18n key）。 */
    value?: string;
    /** 补充详情或副标题文本（纯文本或 i18n key）。 */
    detail?: string;
    /** 语义状态色。 */
    tone?: StatusTone;
    /** 状态徽章文案（纯文本或 i18n key）。 */
    badge?: string;
    /** 进度数值（`0..progressMax`，传入有限数字时展示进度条）。 */
    progress?: number;
    /** 进度条最大值（默认 `100`）。 */
    progressMax?: number;
    /** 自定义进度文案（省略时自动按百分比格式化，如 `"68%"`）。 */
    progressText?: string;
    /** 是否展示不确定进度动画（默认 `false`）。 */
    indeterminate?: boolean;
    /** 点击复制按钮时实际复制的文本（省略时默认复制当前 `value`）。 */
    copyText?: string;
}

/** 轮播卡片项声明。标题、徽标与正文支持纯文本或 i18n key，正文支持展示型富文本。 */
export interface CarouselSlide {
    /** 卡片唯一标识（选择模式下同时作为持久化存储值）。 */
    value: string;
    /** 卡片标题（可选）。 */
    title?: string;
    /** 卡片正文说明（支持展示型富文本）。 */
    description?: string;
    /** 可选徽标文案（渲染为思源 `.b3-chip`）。 */
    badge?: string;
    /** 思源内置 SVG symbol 名（如 `iconSparkles`）。 */
    icon?: string;
    /** 自定义完整 SVG 标记（优先级高于 `icon`）。 */
    iconSvg?: string;
    /** 可选配图地址（经安全协议白名单校验）。 */
    image?: string;
    /** 配图替代文本。 */
    imageAlt?: string;
    /** 可选卡片配套动作按钮。 */
    action?: {
        label: string | ((context: PanelActionContext) => string);
        appearance?: "outline" | "block";
        tone?: ButtonTone;
        icon?: string;
        iconSvg?: string;
        onClick: (context: PanelActionContext) => void | Promise<void>;
    };
}

/** 数值滑块的视觉与动画风格：`"smooth"`（默认，丝滑优化版）或 `"native"`（思源原生 `.b3-slider`）。 */
export type SliderAppearance = "smooth" | "native";

/** 按钮配色：`primary`（默认主题色）、`pink`（思源捐赠粉，仅 `block` 生效）或 `danger`（思源原生危险红，`outline` 与 `block` 均生效）。 */
export type ButtonTone = "primary" | "pink" | "danger";

/** `textarea` 字段可选的宿主 `window.hljs` 代码高亮配置。 */
export interface TextareaHighlightOptions {
    /**
     * 高亮语言标识（对应 `hljs.getLanguage(language)`，如 `"css"`、`"json"`、`"javascript"`、`"sql"`、`"markdown"`）。
     * 为空或未知语言时自动静默降级为纯文本。
     */
    language: string;
    /**
     * 是否开启软换行（默认 `false`，横向滚动 `white-space: pre`，彻底规避 Windows 经典滚动条导致的软换行错位）。
     * 开启后通过 `ResizeObserver` 同步底层预览与 `<textarea>` 可视内容区尺寸。
     */
    wrap?: boolean;
    /**
     * 触发语法高亮的最大字符数上限（默认 `32768`，即 32 KB）。
     * 文本长度超过上限时自动回退为纯文本 `<textarea>` 以保障长文本编辑性能。
     */
    maxLength?: number;
    /** 制表符显示宽度（CSS `tab-size`，默认 `4`）。 */
    tabSize?: number;
}

/** 分级日志器接口。 */
export interface PanelLogger {
    info(message: string, detail?: unknown): void;
    warn(message: string, detail?: unknown): void;
    error(message: string, detail?: unknown): void;
}

/** 面板样式类名表（按 `classPrefix` 参数化生成）。 */
export interface PanelClasses {
    readonly root: string;
    readonly tabsLayout: string;
    readonly flatLayout: string;
    readonly mobile: string;
    readonly mobileNewTabBar: string;
    readonly searchActive: string;
    readonly searchBlur: string;
    readonly showUnavailable: string;
    readonly collapseDisabled: string;
    readonly noSelect: string;
    readonly side: string;
    readonly tabs: string;
    readonly tab: string;
    readonly tabIcon: string;
    readonly tabBarScroll: string;
    readonly tabBarMoreStart: string;
    readonly tabBarMoreEnd: string;
    readonly tabBarArrow: string;
    readonly tabBarArrowStart: string;
    readonly tabBarArrowEnd: string;
    readonly tabBarArrowVisible: string;
    readonly search: string;
    readonly searchField: string;
    readonly searchClear: string;
    readonly searchEmpty: string;
    readonly views: string;
    readonly panes: string;
    readonly panesSwiping: string;
    readonly view: string;
    readonly viewSwipeActive: string;
    readonly viewSwipeAdjacent: string;
    readonly viewSwipeSettling: string;
    readonly viewEnterNext: string;
    readonly viewEnterPrev: string;
    readonly group: string;
    readonly hit: string;
    readonly sub: string;
    readonly subSwitch: string;
    readonly collapsibleSub: string;
    readonly collapsedSub: string;
    readonly titleRow: string;
    readonly collapseBtn: string;
    readonly interactiveRow: string;
    readonly child: string;
    readonly lastChild: string;
    readonly collapsedChild: string;
    readonly animatingChild: string;
    readonly empty: string;
    readonly categoryEmpty: string;
    readonly unavailable: string;
    readonly unavailableReason: string;
    readonly unavailableReasonBody: string;
    readonly unavailableReasonText: string;
    readonly note: string;
    readonly noteBody: string;
    readonly noteActions: string;
    readonly noteActionsRow: string;
    readonly richText: string;
    readonly richTable: string;
    readonly textareaRow: string;
    readonly textarea: string;
    readonly codeEditor: string;
    readonly codeEditorWrap: string;
    readonly codeEditorPlain: string;
    readonly codeEditorDisabled: string;
    readonly codeBackdrop: string;
    readonly codeContent: string;
    readonly codeInput: string;
    readonly segmentedRow: string;
    readonly segmentedBlock: string;
    readonly segmented: string;
    readonly segmentedTrack: string;
    readonly segmentedThumb: string;
    readonly segmentedAnimated: string;
    readonly segmentedItem: string;
    readonly segmentedItemActive: string;
    readonly segmentedIcon: string;
    readonly segmentedLabel: string;
    readonly sliderRow: string;
    readonly slider: string;
    readonly sliderControl: string;
    readonly sliderTrack: string;
    readonly sliderFill: string;
    readonly sliderThumbRail: string;
    readonly sliderThumbPos: string;
    readonly sliderThumb: string;
    readonly sliderValue: string;
    readonly sliderShowValue: string;
    readonly sliderHideValue: string;
    readonly sliderNative: string;
    readonly stepperRow: string;
    readonly stepper: string;
    readonly stepperBtn: string;
    readonly stepperInput: string;
    readonly stepperValue: string;
    readonly stepperUnit: string;
    readonly chipsRow: string;
    readonly chipsBlock: string;
    readonly chips: string;
    readonly chip: string;
    readonly chipActive: string;
    readonly chipCheck: string;
    readonly chipIcon: string;
    readonly chipLabel: string;
    readonly wheelRow: string;
    readonly wheelBlock: string;
    readonly wheel: string;
    readonly wheelHighlight: string;
    readonly wheelViewport: string;
    readonly wheelList: string;
    readonly wheelOption: string;
    readonly wheelOptionActive: string;
    readonly wheelLabel: string;
    readonly dateRow: string;
    readonly date: string;
    readonly dateTrigger: string;
    readonly dateIcon: string;
    readonly dateValue: string;
    readonly datePlaceholder: string;
    readonly dateClear: string;
    readonly colorRow: string;
    readonly color: string;
    readonly colorTrigger: string;
    readonly colorSwatch: string;
    readonly colorSwatchEmpty: string;
    readonly colorCode: string;
    readonly colorClear: string;
    readonly colorCopy: string;
    readonly colorAlpha: string;
    readonly colorAlphaControl: string;
    readonly colorAlphaTrack: string;
    readonly colorAlphaThumbRail: string;
    readonly colorAlphaThumbPos: string;
    readonly colorAlphaThumb: string;
    readonly colorAlphaInput: string;
    readonly colorAlphaValue: string;
    readonly colorPresets: string;
    readonly colorPreset: string;
    readonly colorPresetActive: string;
    readonly carouselRow: string;
    readonly carousel: string;
    readonly carouselSelectable: string;
    readonly carouselViewport: string;
    readonly carouselTrack: string;
    readonly carouselSlide: string;
    readonly carouselSlideActive: string;
    readonly carouselMedia: string;
    readonly carouselContent: string;
    readonly carouselHeader: string;
    readonly carouselIcon: string;
    readonly carouselTitle: string;
    readonly carouselBadge: string;
    readonly carouselBody: string;
    readonly carouselAction: string;
    readonly carouselControls: string;
    readonly carouselNav: string;
    readonly carouselDots: string;
    readonly carouselDot: string;
    readonly carouselDotActive: string;
    readonly customRow: string;
    readonly customBlock: string;
    readonly customSlot: string;
    readonly inputGroup: string;
    readonly inputGroupInvalid: string;
    readonly inputControl: string;
    readonly inputInner: string;
    readonly inputClear: string;
    readonly inputHasClear: string;
    readonly inputActions: string;
    readonly inputActionBtn: string;
    readonly inputMonospace: string;
    readonly textareaWrap: string;
    readonly textareaField: string;
    readonly textareaClear: string;
    readonly textareaToolbar: string;
    readonly fieldError: string;
    readonly optionsStatus: string;
    readonly optionsRetry: string;
    readonly tagsRow: string;
    readonly tagsBlock: string;
    readonly tags: string;
    readonly tagsList: string;
    readonly tagItem: string;
    readonly tagLabel: string;
    readonly tagRemove: string;
    readonly tagsInputRow: string;
    readonly tagsInput: string;
    readonly tagsAddBtn: string;
    readonly hotkeyRow: string;
    readonly hotkey: string;
    readonly hotkeyTrigger: string;
    readonly hotkeyRecording: string;
    readonly hotkeyValue: string;
    readonly hotkeyPlaceholder: string;
    readonly hotkeyClear: string;
    readonly hotkeyActions: string;
    readonly hotkeyBtn: string;
    readonly comboboxRow: string;
    readonly comboboxBlock: string;
    readonly combobox: string;
    readonly comboboxTrigger: string;
    readonly comboboxTriggerOpen: string;
    readonly comboboxValue: string;
    readonly comboboxPlaceholder: string;
    readonly comboboxTags: string;
    readonly comboboxTag: string;
    readonly comboboxTagRemove: string;
    readonly comboboxClear: string;
    readonly comboboxChevron: string;
    readonly comboboxMenu: string;
    readonly comboboxSearchField: string;
    readonly comboboxSearch: string;
    readonly comboboxList: string;
    readonly comboboxGroup: string;
    readonly comboboxOption: string;
    readonly comboboxOptionActive: string;
    readonly comboboxOptionSelected: string;
    readonly comboboxOptionCheck: string;
    readonly comboboxOptionIcon: string;
    readonly comboboxOptionText: string;
    readonly comboboxOptionLabel: string;
    readonly comboboxOptionDesc: string;
    readonly comboboxCustomOption: string;
    readonly comboboxEmpty: string;
    readonly kvListRow: string;
    readonly kvList: string;
    readonly kvListItems: string;
    readonly kvListItem: string;
    readonly kvListItemDisabled: string;
    readonly kvListToggle: string;
    readonly kvListMain: string;
    readonly kvListKey: string;
    readonly kvListValue: string;
    readonly kvListValueSecret: string;
    readonly kvListItemActions: string;
    readonly kvListBtn: string;
    readonly kvListEmpty: string;
    readonly kvListFooter: string;
    readonly entityRow: string;
    readonly entityBlock: string;
    readonly entity: string;
    readonly entityTrigger: string;
    readonly entityIcon: string;
    readonly entityValue: string;
    readonly entityPlaceholder: string;
    readonly entityClear: string;
    readonly entityTags: string;
    readonly entityTag: string;
    readonly entityTagRemove: string;
    readonly entityActions: string;
    readonly iconRow: string;
    readonly icon: string;
    readonly iconTrigger: string;
    readonly iconPreview: string;
    readonly iconPreviewEmpty: string;
    readonly iconCode: string;
    readonly iconClear: string;
    readonly iconPresets: string;
    readonly iconPreset: string;
    readonly iconPresetActive: string;
    readonly fileRow: string;
    readonly fileBlock: string;
    readonly file: string;
    readonly fileTriggerRow: string;
    readonly fileTrigger: string;
    readonly fileSummary: string;
    readonly filePlaceholder: string;
    readonly fileDropzone: string;
    readonly fileDropzoneActive: string;
    readonly fileList: string;
    readonly fileItem: string;
    readonly fileItemThumb: string;
    readonly fileItemMeta: string;
    readonly fileItemName: string;
    readonly fileItemSize: string;
    readonly fileItemPreview: string;
    readonly fileItemActions: string;
    readonly fileClear: string;
    readonly pickerModal: string;
    readonly pickerHeader: string;
    readonly pickerTabs: string;
    readonly pickerTab: string;
    readonly pickerTabActive: string;
    readonly pickerSearchRow: string;
    readonly pickerSearch: string;
    readonly pickerBody: string;
    readonly pickerList: string;
    readonly pickerItem: string;
    readonly pickerItemSelected: string;
    readonly pickerItemExpand: string;
    readonly pickerItemIcon: string;
    readonly pickerItemMain: string;
    readonly pickerItemLabel: string;
    readonly pickerItemDesc: string;
    readonly pickerItemBadge: string;
    readonly pickerManualRow: string;
    readonly pickerStatus: string;
    readonly pickerEmpty: string;
    readonly pickerPreviewBar: string;
    readonly pickerPreviewGlyph: string;
    readonly pickerPreviewText: string;
    readonly iconGrid: string;
    readonly iconTile: string;
    readonly iconTileActive: string;
    readonly iconTileGlyph: string;
    readonly iconTileLabel: string;
    readonly iconGroupTitle: string;
    readonly radioRow: string;
    readonly radioBlock: string;
    readonly radio: string;
    readonly radioCard: string;
    readonly radioList: string;
    readonly radioHorizontal: string;
    readonly radioGrid: string;
    readonly radioOption: string;
    readonly radioOptionActive: string;
    readonly radioOptionDisabled: string;
    readonly radioIndicator: string;
    readonly radioOptionBody: string;
    readonly radioOptionHeader: string;
    readonly radioIcon: string;
    readonly radioLabel: string;
    readonly radioBadge: string;
    readonly radioDesc: string;
    readonly rangeRow: string;
    readonly rangeBlock: string;
    readonly range: string;
    readonly rangeMain: string;
    readonly rangeTrackArea: string;
    readonly rangeControl: string;
    readonly rangeTrack: string;
    readonly rangeFill: string;
    readonly rangeFillDraggable: string;
    readonly rangeThumbRail: string;
    readonly rangeThumbPos: string;
    readonly rangeThumb: string;
    readonly rangeThumbActive: string;
    readonly rangeThumbTooltip: string;
    readonly rangeValue: string;
    readonly rangeShowValue: string;
    readonly rangeHideValue: string;
    readonly rangeTicks: string;
    readonly rangeTick: string;
    readonly rangeTickMark: string;
    readonly rangeTickLabel: string;
    readonly rangeInputs: string;
    readonly rangeInputField: string;
    readonly rangeInputSep: string;
    readonly headingRow: string;
    readonly headingCompact: string;
    readonly heading: string;
    readonly headingLevel1: string;
    readonly headingLevel2: string;
    readonly headingLevel3: string;
    readonly headingAlignCenter: string;
    readonly headingAlignRight: string;
    readonly headingHeader: string;
    readonly headingTitleWrap: string;
    readonly headingIcon: string;
    readonly headingTitle: string;
    readonly headingBadge: string;
    readonly headingActions: string;
    readonly headingDesc: string;
    readonly headingDivider: string;
    readonly dividerRow: string;
    readonly dividerCompact: string;
    readonly dividerRelaxed: string;
    readonly dividerInset: string;
    readonly divider: string;
    readonly dividerLine: string;
    readonly dividerDashed: string;
    readonly dividerDotted: string;
    readonly dividerLabel: string;
    readonly statusRow: string;
    readonly statusBlock: string;
    readonly status: string;
    readonly statusHeader: string;
    readonly statusDot: string;
    readonly statusDotPulse: string;
    readonly statusValue: string;
    readonly statusBadge: string;
    readonly statusDetail: string;
    readonly statusProgressWrap: string;
    readonly statusProgressBar: string;
    readonly statusProgressFill: string;
    readonly statusProgressIndeterminate: string;
    readonly statusProgressText: string;
    readonly statusActions: string;
    readonly statusActionBtn: string;
    readonly statusToneNeutral: string;
    readonly statusToneInfo: string;
    readonly statusToneSuccess: string;
    readonly statusToneWarning: string;
    readonly statusToneDanger: string;
}

/** 页签分类声明。 */
export interface PanelCategory {
    /** 分类唯一标识。 */
    id: string;
    /** 分类展示名称（纯文本或 i18n key）。 */
    label: string;
    /** 思源内置 SVG symbol 名（如 `iconSettings`）。 */
    icon?: string;
    /** 自定义完整 SVG 标记（优先级高于 `icon`）。 */
    iconSvg?: string;
    /** 附加到该分类页签与内容页容器的自定义 CSS 类名。 */
    className?: string;
}

/** 动作行与说明块动作按钮的运行时上下文。 */
export interface PanelActionContext {
    /** 解析 i18n key（未命中时回落原串）。 */
    readonly i18n: (key: string) => string;
    /** 当前条目 id。 */
    readonly itemId: string;
    /** 当前插件名。 */
    readonly pluginName: string;
    /** 思源插件实例。 */
    readonly plugin: Plugin;
    /** 当前设置面板挂载的文档（独立设置窗口模式下为独立窗口的 `Document`）。 */
    readonly ownerDocument: Document | undefined;
    /** 注册插件卸载时的清理回调，返回退订函数。 */
    onUnload(listener: () => void): () => void;
    /** 读取某个条目当前的配置快照（浅拷贝副本）。 */
    configOf(itemId: string): ItemConfig;
    /** 立即合并并落盘某个条目的配置，同步刷新面板控件。 */
    updateConfig(itemId: string, patch: ItemConfig): Promise<void>;
    /** 清空全部已持久化配置并重置为默认值（仅在存储层支持时可用）。 */
    clearAllConfigs(): Promise<void>;
    /** 导出全部已持久化配置（导出前自动冲刷防抖队列）。 */
    exportConfigs(): Promise<Record<string, ItemConfig>>;
    /** 批量导入配置（导入前封锁编辑并冲刷防抖队列）。 */
    importConfigs(config: Record<string, unknown>): Promise<{applied: string[]; skipped: string[];}>;
    /** 批量折叠或展开全部包含子项的条目，返回实际处理的条目数。 */
    setAllCollapsed(collapsed: boolean, excludeIds?: readonly string[]): Promise<number>;
    /** 在设置面板所属窗口中显示 toast（支持 Electron 独立设置窗口）。 */
    showMessage(text: string, timeout?: number, type?: "info" | "error"): void;
    /** 在设置面板所属窗口中打开自定义对话框（支持 Electron 独立设置窗口）。 */
    openDialog(options: DialogOptions): Dialog;
    /** 在设置面板所属窗口中打开自适应移动端抽屉/桌面端对话框（支持 Electron 独立设置窗口）。 */
    openMobileSheetDialog(options: MobileSheetDialogOptions): Dialog;
    /** 在设置面板所属窗口中打开单输入框对话框（支持 Electron 独立设置窗口）。 */
    openInputDialog(options: InputDialogOptions): Dialog;
    /** 在设置面板所属窗口中打开确认框（支持 Electron 独立设置窗口）。 */
    confirm(options: ConfirmDialogOptions): Dialog;
    confirm(
        title: string,
        text: string,
        confirmCallback?: (dialog?: Dialog) => void,
        cancelCallback?: (dialog: Dialog) => void,
        isDelete?: boolean,
        extraAction?: {label: string; callback: () => void;},
        confirmLabel?: string,
    ): void;
}

/** 说明块（`kind: "note"`）配套的动作按钮。 */
export interface NoteAction {
    /** 按钮在所属条目内的唯一 key。 */
    key: string;
    /** 按钮文案（纯文本、i18n key，或每次打开求值的函数）。 */
    label: string | ((context: PanelActionContext) => string);
    /** 按钮外观：`outline`（默认次要按钮）或 `block`（填充块状按钮）。 */
    appearance?: "outline" | "block";
    /** 按钮配色：`primary`（默认主题色）、`pink`（思源捐赠粉，仅 `block` 生效）或 `danger`（思源原生危险红，`outline` 与 `block` 均生效）。 */
    tone?: ButtonTone;
    /** 思源内置 SVG symbol 名（如 `iconGithub`）。 */
    icon?: string;
    /** 自定义完整 SVG 标记。 */
    iconSvg?: string;
    onClick: (context: PanelActionContext) => void | Promise<void>;
}

/** 自绘控件渲染上下文。 */
export interface CustomFieldRenderContext {
    /** 供开发者挂载自绘 DOM 的容器（`layout: "row"` 为右侧控件槽，`layout: "block"` 为整行主体容器）。 */
    readonly container: HTMLElement;
    /** 当前字段对应的 `.config-item` 行元素。 */
    readonly row: HTMLElement;
    /** 当前所属条目 id。 */
    readonly itemId: string;
    /** 当前字段 key。 */
    readonly key: string;
    /** 当前字段值。 */
    readonly value: unknown;
    /** 当前条目完整配置快照（浅拷贝副本）。 */
    readonly config: ItemConfig;
    /** 是否处于禁用态（只读模式或不可用条目灰显）。 */
    readonly disabled: boolean;
    /** 是否作为分组的缩进子行渲染。 */
    readonly isChild: boolean;
    /** 当前设置面板挂载的文档（兼容 Electron 独立设置窗口）。 */
    readonly ownerDocument: Document;
    /** 动作上下文（提供 i18n、弹窗、toast 与读写配置能力）。 */
    readonly actionContext: PanelActionContext;
    /** 写入当前字段新值并落盘（同步触发 `onChange` 与控件刷新）。 */
    setValue(value: unknown): Promise<void>;
    /** 合并写入当前条目的部分配置并落盘（同步触发 `onChange` 与控件刷新）。 */
    patchConfig(patch: ItemConfig): Promise<void>;
}

/** 自绘控件生命周期句柄。 */
export interface CustomFieldHandle {
    /** 当所属条目配置被外部修改、回滚或异步读回时触发增量更新。 */
    update?(context: CustomFieldRenderContext): void;
    /** 面板重绘、关闭或销毁时触发清理（释放事件、定时器或子组件）。 */
    destroy?(): void;
}

/** 面板打开或渲染生命周期钩子的上下文。 */
export interface PanelLifecycleContext {
    /** 面板根元素（`.${classes.root}`）。 */
    readonly panel: HTMLElement;
    /** 弹窗根元素（`dialog.element`）。 */
    readonly dialogElement: HTMLElement;
    /** 面板所属文档（兼容 Electron 独立设置窗口）。 */
    readonly ownerDocument: Document;
    /** 当前实例的样式类名表。 */
    readonly classes: PanelClasses;
    /** 当前样式作用域标识。 */
    readonly scopeId: string;
    /** 当前是否为移动端前端。 */
    readonly isMobile: boolean;
    /** 当前是否处于扁平化或无分类单页布局。 */
    readonly isFlat: boolean;
    /** 当前激活页签 id（扁平化模式下为 `undefined`）。 */
    readonly currentTab: string | undefined;
}

/** 按钮点击前的可选二次确认弹窗配置。 */
export interface ButtonConfirmOptions {
    /** 确认弹窗标题（默认复用按钮所属字段标题）。 */
    title?: string;
    /** 确认正文文案（纯文本或 i18n key）。 */
    text: string;
    /** 是否按危险删除样式展示确认按钮（默认 `false`）。 */
    isDelete?: boolean;
    /** 自定义确认按钮文案（纯文本或 i18n key）。 */
    confirmLabel?: string;
    /** 自定义取消按钮文案（纯文本或 i18n key）。 */
    cancelLabel?: string;
}

/** 面板支持的 29 种设置字段类型（全部支持按需禁用、富文本开关与细粒度特性参数配置）。 */
export type SettingField =
    | {
        kind: "switch";
        key: string;
        title: string;
        description?: string;
        default: boolean;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "text";
        key: string;
        title: string;
        description?: string;
        default: string;
        placeholder?: string;
        /** HTML 输入类型（未开启 `secret` 时生效，默认 `"text"`）。 */
        inputType?: "text" | "url" | "email" | "tel" | "search";
        /** 是否以敏感掩码模式输入（支持显隐切换与 `autocomplete="off"`，默认 `false`）。 */
        secret?: boolean;
        /** 开启 `secret` 时是否允许切换明文/掩码显示（默认 `true`）。 */
        revealable?: boolean;
        /** 是否显示一键复制按钮（默认 `false`）。 */
        copyable?: boolean;
        /** 是否在输入框内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 是否使用等宽字体展示（默认 `false`）。 */
        monospace?: boolean;
        /** 最大字符长度限制（原生 `maxlength`）。 */
        maxLength?: number;
        /** 原生 `autocomplete` 属性（`secret: true` 时默认 `"off"`）。 */
        autocomplete?: string;
        /** 是否开启浏览器拼写检查（默认 `false`）。 */
        spellcheck?: boolean;
        /** 提交落盘时是否自动裁剪首尾空白（默认 `false`）。 */
        trim?: boolean;
        /** 行内格式校验钩子：返回非空错误文案（纯文本或 i18n key）时显示行内提示并阻止落盘，返回 `null`/`undefined` 表示通过。 */
        validate?: (value: string) => string | null | undefined;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "password";
        key: string;
        title: string;
        description?: string;
        default: string;
        placeholder?: string;
        /** 是否允许切换明文/掩码显示（默认 `true`）。 */
        revealable?: boolean;
        /** 是否显示一键复制按钮（默认 `true`）。 */
        copyable?: boolean;
        /** 是否在输入框内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 是否使用等宽字体展示（默认 `true`）。 */
        monospace?: boolean;
        /** 最大字符长度限制（原生 `maxlength`）。 */
        maxLength?: number;
        /** 原生 `autocomplete` 属性（默认 `"off"`）。 */
        autocomplete?: string;
        /** 提交落盘时是否自动裁剪首尾空白（默认 `false`）。 */
        trim?: boolean;
        /** 行内格式校验钩子：返回非空错误文案（纯文本或 i18n key）时显示行内提示并阻止落盘。 */
        validate?: (value: string) => string | null | undefined;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "textarea";
        key: string;
        title: string;
        description?: string;
        default: string;
        placeholder?: string;
        rows?: number;
        /** 拖拽调整尺寸方向（默认 `"vertical"`）。 */
        resize?: "none" | "vertical" | "horizontal" | "both";
        /** 最大字符长度限制（原生 `maxlength`）。 */
        maxLength?: number;
        /** 是否开启浏览器拼写检查（默认 `false`）。 */
        spellcheck?: boolean;
        /** 是否显示一键复制按钮（默认 `false`）。 */
        copyable?: boolean;
        /** 是否在输入区内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 是否使用等宽字体展示（未启用 `highlight` 时生效，默认 `false`）。 */
        monospace?: boolean;
        /** 行内格式校验钩子：返回非空错误文案（纯文本或 i18n key）时显示行内提示并阻止落盘。 */
        validate?: (value: string) => string | null | undefined;
        /**
         * 可选代码语法高亮配置（零外部依赖，按需复用思源宿主 `window.hljs` 并自动跟随思源亮/暗代码块高亮主题）。
         * - 传字符串：等价于 `{language}`（如 `"css"`、`"json"`、`"javascript"`）；
         * - 传对象：可额外配置软换行 `wrap`、大文本降级上限 `maxLength` 与制表符宽度 `tabSize`；
         * - 省略或语言为空：渲染原有裸 `<textarea>`，零额外 DOM 与运行期开销。
         */
        highlight?: string | TextareaHighlightOptions;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "number";
        key: string;
        title: string;
        description?: string;
        default: number;
        min?: number;
        max?: number;
        step?: number;
        unit?: string;
        /** 占位提示文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 是否在输入框内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 是否使用等宽字体展示（默认 `false`）。 */
        monospace?: boolean;
        /** 行内数值校验钩子：返回非空错误文案（纯文本或 i18n key）时显示行内提示并阻止落盘。 */
        validate?: (value: number) => string | null | undefined;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "slider";
        key: string;
        title: string;
        description?: string;
        default: number;
        /** 滑块最小值（默认 `0`）。 */
        min?: number;
        /** 滑块最大值（默认 `100`）。 */
        max?: number;
        /** 滑块步长（默认 `1`）。 */
        step?: number;
        /** 数值单位后缀（支持纯文本或 i18n key，显示在原生提示气泡与数值文案后，如 `"%"`、`"px"`）。 */
        unit?: string;
        /** 自定义提示气泡与数值展示格式化函数（优先级高于 `unit`）。 */
        formatValue?: (value: number) => string;
        /**
         * 滑块视觉与动画风格：
         * - `"smooth"`（默认）：优化版丝滑滑块，使用 GPU 合成自定义轨道与圆点，拖动时连续跟手无步进顿挫、松手平滑落位并支持边缘阻尼回弹；
         * - `"native"`：思源原生 `.b3-slider` 视觉样式（仍保留防纵向滚动误触与禁用点击跳值的纯滑动手势保护）。
         */
        appearance?: SliderAppearance;
        /**
         * 是否在滑块旁常驻显示当前数值：
         * - 省略（默认）：桌面宽屏悬停/聚焦通过 `b3-tooltips` 气泡显示，窄屏与移动端自动在右侧显示数值；
         * - `true`：桌面端与移动端均在滑块右侧显示当前数值；
         * - `false`：始终仅通过提示气泡显示数值。
         */
        showValue?: boolean;
        /** 是否启用悬停提示气泡（默认 `true`）。 */
        showTooltip?: boolean;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "stepper";
        key: string;
        title: string;
        description?: string;
        default: number;
        /** 最小值（可选）。 */
        min?: number;
        /** 最大值（可选）。 */
        max?: number;
        /** 步进增量（默认 `1`，必须大于 `0`）。 */
        step?: number;
        /** 数值单位后缀（支持纯文本或 i18n key）。 */
        unit?: string;
        /** 是否允许直接在中间输入框键入数值（默认 `true`；设为 `false` 时仅通过 `−`/`+` 与方向键调整）。 */
        editable?: boolean;
        /** 是否支持长按 `−`/`+` 连续加减（默认 `true`）。 */
        repeatOnHold?: boolean;
        /** `PageUp`/`PageDown` 的步进倍率（默认 `10`）。 */
        pageStep?: number;
        /** 自定义展示文案格式化函数（`editable: false` 时用于展示文本，始终用于 `aria-valuetext`）。 */
        formatValue?: (value: number) => string;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "select";
        key: string;
        title: string;
        description?: string;
        default: string;
        /** 静态选项列表（支持 `group` 字段渲染原生 `<optgroup>`，同时作为异步加载失败时的回退列表）。 */
        options?: SettingOption[];
        /** 动态选项提供函数，支持同步数组或异步 `Promise`（内置加载态与错误回退）。 */
        optionsProvider?: () => SettingOption[] | Promise<SettingOption[]>;
        /** 异步选项加载中文案（纯文本或 i18n key）。 */
        loadingText?: string;
        /** 异步选项加载失败文案（纯文本或 i18n key）。 */
        errorText?: string;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "segmented";
        key: string;
        title: string;
        description?: string;
        default: string;
        options?: SegmentedOption[];
        optionsProvider?: () => SegmentedOption[] | Promise<SegmentedOption[]>;
        /** 是否开启滑块平移动画（默认 `true`）。 */
        animated?: boolean;
        /**
         * 渲染布局：
         * - `"block"`（默认）：标题与说明下方整行铺开（复刻思源集市/代码片段页签栏风格）；
         * - `"row"`：标题右侧行内展示（窄屏自动换行铺满）。
         */
        layout?: "row" | "block";
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "chips";
        key: string;
        title: string;
        description?: string;
        default: readonly string[];
        options?: ChipOption[];
        /** 动态选项提供函数，支持同步数组或异步 `Promise`（内置加载态与错误回退）。 */
        optionsProvider?: () => ChipOption[] | Promise<ChipOption[]>;
        /** 异步选项加载中文案（纯文本或 i18n key）。 */
        loadingText?: string;
        /** 异步选项加载失败文案（纯文本或 i18n key）。 */
        errorText?: string;
        /** 异步加载失败时是否显示重试按钮（默认 `true`）。 */
        retryable?: boolean;
        /** 最少需保持选中的数量（默认 `0`，允许全部取消选中）。 */
        min?: number;
        /** 最多允许同时选中的数量（省略或传入 `undefined` / `Infinity` 表示不限）。 */
        max?: number;
        /**
         * 渲染布局：
         * - `"block"`（默认）：标题与说明下方整行换行铺开；
         * - `"row"`：标题右侧行内展示（窄屏自动换行铺满）。
         */
        layout?: "row" | "block";
        /** 是否在选中芯片前显示勾选图标（默认 `true`）。 */
        showCheckIcon?: boolean;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "wheel";
        key: string;
        title: string;
        description?: string;
        default: string;
        options?: SettingOption[];
        /** 动态选项提供函数，支持同步数组或异步 `Promise`（内置加载态与错误回退）。 */
        optionsProvider?: () => SettingOption[] | Promise<SettingOption[]>;
        /** 异步选项加载中文案（纯文本或 i18n key）。 */
        loadingText?: string;
        /** 异步选项加载失败文案（纯文本或 i18n key）。 */
        errorText?: string;
        /** 异步加载失败时是否显示重试按钮（默认 `true`）。 */
        retryable?: boolean;
        /** 同时可见行数（自动归一化为奇数，范围 `3`..`7`，默认 `5`）。 */
        visibleItems?: number;
        /** 单项高度（px，默认 `28`，与思源下拉选择器一致）。 */
        itemHeight?: number;
        /**
         * 渲染布局：
         * - `"row"`（默认）：标题右侧紧凑滚筒（窄屏自动铺满）；
         * - `"block"`：标题与说明下方整行铺开。
         */
        layout?: "row" | "block";
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "tags";
        key: string;
        title: string;
        description?: string;
        /** 默认标签列表。 */
        default: readonly string[];
        /** 输入框占位文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 粘贴或输入批量拆分分隔符（默认 `/[\r\n,;，；]+/`，可传正则或分隔符字符串数组）。 */
        separators?: readonly string[] | RegExp;
        /** 是否自动去除首尾空白（默认 `true`）。 */
        trim?: boolean;
        /** 是否允许重复标签（默认 `false`）。 */
        allowDuplicates?: boolean;
        /** 最多允许添加的标签数量（省略或 `Infinity` 表示不限）。 */
        maxItems?: number;
        /** 是否在标签输入框内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 是否显示右侧正方形 `+` 添加按钮（默认 `true`）。 */
        showAddButton?: boolean;
        /** 失焦时是否自动提交输入框中的未添加文本（默认 `false`）。 */
        addOnBlur?: boolean;
        /** 输入框为空时按 `Backspace` 是否删除最后一个标签（默认 `true`）。 */
        backspaceToRemove?: boolean;
        /** 粘贴含分隔符文本时是否自动批量拆分为多条标签（默认 `true`）。 */
        pasteSplit?: boolean;
        /** 单个标签校验钩子：返回非空错误文案（纯文本或 i18n key）时阻止添加并展示行内提示。 */
        validate?: (tag: string, existing: readonly string[]) => string | null | undefined;
        /** 渲染布局：`"block"`（默认）或 `"row"`。 */
        layout?: "row" | "block";
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "hotkey";
        key: string;
        title: string;
        description?: string;
        /** 默认思源快捷键字符串（如 `"⌥⇧P"`、`"⌘K"` 或 `""`）。 */
        default: string;
        /** 空值时的占位文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 录制中提示文案（纯文本或 i18n key）。 */
        recordingPlaceholder?: string;
        /** 是否允许录制不含修饰键的普通单键（默认 `false`，功能键 `F1`–`F24` 始终允许）。 */
        allowSingleKey?: boolean;
        /** 是否在快捷键框内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** @deprecated 请优先使用 `clearable`；显式设为 `true` 时显示内嵌清空叉号按钮（默认 `false`）。 */
        allowClear?: boolean;
        /** 是否显示重置为默认快捷键按钮（默认在 `default !== ""` 时为 `true`）。 */
        allowReset?: boolean;
        /** 自定义快捷键校验/冲突检测钩子：返回非空错误文案（纯文本或 i18n key）时阻止落盘并显示提示。 */
        validate?: (hotkey: string) => string | null | undefined;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "combobox";
        key: string;
        title: string;
        description?: string;
        /** 默认值：单选模式为 `string`，多选模式（`multiple: true`）为 `readonly string[]`。 */
        default: string | readonly string[];
        /** 静态选项列表（支持 `group` 分组与 `description` 说明，同时作为异步回退）。 */
        options?: ComboboxOption[];
        /** 动态选项提供函数，支持同步数组或异步 `Promise`（内置加载态与错误回退）。 */
        optionsProvider?: () => ComboboxOption[] | Promise<ComboboxOption[]>;
        /** 是否开启多选模式（默认 `false`；或当 `default` 为数组时自动启用）。 */
        multiple?: boolean;
        /** 是否允许自由输入不在选项列表中的自定义值（默认 `false`）。 */
        allowCustom?: boolean;
        /** 是否在下拉框内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** @deprecated 请优先使用 `clearable`；显式设为 `true` 时显示内嵌清空叉号按钮（默认 `false`）。 */
        allowClear?: boolean;
        /** 是否在弹出菜单顶部显示搜索过滤输入框（默认 `true`）。 */
        searchable?: boolean;
        /** 下拉内搜索框占位文案（纯文本或 i18n key）。 */
        searchPlaceholder?: string;
        /** 是否在下拉内搜索框中显示清空叉号按钮（默认 `false`）。 */
        searchClearable?: boolean;
        /** 选中选项后是否自动收起菜单（单选默认 `true`，多选默认 `false`）。 */
        closeOnSelect?: boolean;
        /** 下拉选项列表最大高度（px，默认 `240`）。 */
        maxMenuHeight?: number;
        /** 异步选项加载中文案（纯文本或 i18n key）。 */
        loadingText?: string;
        /** 异步选项加载失败文案（纯文本或 i18n key）。 */
        errorText?: string;
        /** 异步加载失败时是否显示重试按钮（默认 `true`）。 */
        retryable?: boolean;
        /** 触发器未选择时的占位文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 下拉内过滤无匹配项时的空态文案（纯文本或 i18n key）。 */
        emptyText?: string;
        /** 多选模式下最多允许选中的数量（省略或 `Infinity` 表示不限）。 */
        maxItems?: number;
        /** 渲染布局：单选默认 `"row"`，多选默认 `"block"`。 */
        layout?: "row" | "block";
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "kv-list";
        key: string;
        title: string;
        description?: string;
        /** 默认键值对条目列表。 */
        default: readonly KeyValueEntry[];
        /** 键名列/表单标签（纯文本或 i18n key）。 */
        keyLabel?: string;
        /** 键值列/表单标签（纯文本或 i18n key）。 */
        valueLabel?: string;
        /** 键名输入框占位文案（纯文本或 i18n key）。 */
        keyPlaceholder?: string;
        /** 键值输入框占位文案（纯文本或 i18n key）。 */
        valuePlaceholder?: string;
        /** 新增按钮文案（纯文本或 i18n key）。 */
        addLabel?: string;
        /** 空列表占位文案（纯文本或 i18n key）。 */
        emptyText?: string;
        /** 新增弹窗标题（纯文本或 i18n key）。 */
        modalTitleAdd?: string;
        /** 编辑弹窗标题（纯文本或 i18n key）。 */
        modalTitleEdit?: string;
        /** 是否允许新增条目（默认 `true`）。 */
        addable?: boolean;
        /** 是否允许编辑已有条目（默认 `true`）。 */
        editable?: boolean;
        /** 是否允许删除条目（默认 `true`）。 */
        deletable?: boolean;
        /** 删除条目前是否弹出二次确认框（桌面端使用 Dialog，移动端使用思源原生抽屉；默认 `false`）。 */
        confirmDelete?: boolean;
        /** 自定义删除确认弹窗标题（纯文本或 i18n key，默认使用字段标题）。 */
        confirmDeleteTitle?: string;
        /** 自定义删除确认弹窗正文（纯文本或 i18n key，支持 `{key}` 占位符）。 */
        confirmDeleteText?: string;
        /** 是否允许重复 `key`（默认 `false`）。 */
        allowDuplicateKeys?: boolean;
        /** 是否允许空 `value`（默认 `true`）。 */
        allowEmptyValue?: boolean;
        /** 是否为每条记录提供独立的启用开关（默认 `false`）。 */
        enableToggle?: boolean;
        /** 是否允许上下排序（默认 `true`）。 */
        sortable?: boolean;
        /** 键值是否按敏感内容掩码展示（默认 `false`）。 */
        secretValue?: boolean;
        /** 最多允许添加的条目数（省略或 `Infinity` 表示不限）。 */
        maxItems?: number;
        /** 单条记录保存前校验钩子：返回非空错误文案（纯文本或 i18n key）阻止保存并在弹窗内提示。 */
        validate?: (entry: KeyValueEntry, entries: readonly KeyValueEntry[], index: number) => string | null | undefined;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "entity";
        key: string;
        title: string;
        description?: string;
        /** 目标思源实体类型：`"notebook"`（笔记本）、`"document"`（文档）或 `"tag"`（标签）。 */
        entityType: SiYuanEntityType;
        /** 默认值：单选为标准 ID / 标签名 `string`，多选（`multiple: true`）为 `readonly string[]`。 */
        default: string | readonly string[];
        /** 是否启用多选模式（默认 `false`；或当 `default` 为数组时自动启用）。 */
        multiple?: boolean;
        /** 多选模式下最少需保持选中的数量（默认 `0`）。 */
        minItems?: number;
        /** 多选模式下最多允许选中的数量（省略或 `Infinity` 表示不限）。 */
        maxItems?: number;
        /** 是否包含已关闭的笔记本（`notebook` / `document` 生效，默认 `false`）。 */
        includeClosed?: boolean;
        /** 仅限定在指定笔记本 ID 范围内选择或浏览文档（可选）。 */
        notebookIds?: readonly string[];
        /** 需要排除的笔记本 ID 列表（可选）。 */
        excludeNotebooks?: readonly string[];
        /** 文档选择器的浏览模式：`"both"`（默认，树形浏览 + 搜索）、`"tree"`（仅树形浏览）或 `"search"`（仅搜索）。 */
        browseMode?: "both" | "tree" | "search";
        /** 文档树单次展开拉取上限（透传 `/api/filetree/listDocsByPath`，默认 `128`）。 */
        maxListCount?: number;
        /** 文档树最大可展开层级（省略表示不限）。 */
        maxDepth?: number;
        /** 文档搜索单次返回上限（默认 `30`）。 */
        searchLimit?: number;
        /** 搜索输入防抖时长（ms，默认 `220`）。 */
        searchDebounceMs?: number;
        /** 标签排序方式（透传 `/api/tag/getTag` 的 `sort` 参数，默认 `0`）。 */
        tagSort?: number;
        /** 是否在标签列表中展示标签引用计数（默认 `true`）。 */
        showTagCount?: boolean;
        /** 是否在文档条目副标题展示所属笔记本或完整路径（默认 `true`）。 */
        showPath?: boolean;
        /** 是否在条目中展示原始实体 ID（默认 `false`）。 */
        showId?: boolean;
        /** 是否展示实体图标（默认 `true`）。 */
        showIcon?: boolean;
        /** 是否在选择器顶部显示搜索框（默认 `true`）。 */
        searchable?: boolean;
        /** 搜索框占位提示文案（纯文本或 i18n key）。 */
        searchPlaceholder?: string;
        /** 是否在选择器中显示刷新按钮（默认 `true`）。 */
        showRefresh?: boolean;
        /** 是否允许在选择器中手动输入/粘贴实体 ID 或新标签（默认 `false`）。 */
        allowManualInput?: boolean;
        /** 是否需要点击确定按钮才提交选择（单选默认 `false` 即点即选，多选默认 `true`）。 */
        confirmOnSelect?: boolean;
        /** 是否在触发器内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 未选择时的占位文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 列表为空时的占位文案（纯文本或 i18n key）。 */
        emptyText?: string;
        /** 弹窗标题（纯文本或 i18n key，省略时复用字段标题）。 */
        pickerTitle?: string;
        /** 弹窗宽度（桌面端，默认 `"520px"`）。 */
        modalWidth?: string;
        /** 弹窗列表区最大高度（px，默认 `380`）。 */
        maxModalHeight?: number;
        /** 自定义数据加载器（覆盖内置思源内核 HTTP API 请求）。 */
        loader?: (context: EntityLoaderContext) => EntityOption[] | Promise<EntityOption[]>;
        /** 自定义实体过滤断言。 */
        filter?: (entity: EntityOption) => boolean;
        /** 自定义已选 ID 回显名称解析函数（覆盖默认 ID 名称回查）。 */
        resolveLabel?: (id: string) => string | Promise<string>;
        /** 自定义触发器与标签的展示文本格式化函数。 */
        formatDisplay?: (entity: EntityOption) => string;
        /** 确认选择前的校验钩子：返回非空错误文案（纯文本或 i18n key）阻止提交。 */
        validate?: (value: string | string[]) => string | null | undefined;
        /** 渲染布局：单选默认 `"row"`，多选默认 `"block"`。 */
        layout?: "row" | "block";
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "icon";
        key: string;
        title: string;
        description?: string;
        /** 默认图标值（思源 SVG symbol 名如 `"iconSparkles"`、Unicode Emoji 如 `"🚀"` 或空串 `""`）。 */
        default: string;
        /** 图标来源模式：`"both"`（默认，思源内置图标 + Emoji）、`"siyuan"` 或 `"emoji"`。 */
        mode?: IconPickerMode;
        /** `mode: "both"` 时默认激活的分页（省略时按当前值自动识别）。 */
        defaultTab?: "siyuan" | "emoji";
        /** 扫描 `ownerDocument` 中 `<symbol id>` 的前缀过滤（默认 `"icon"`）。 */
        symbolPrefix?: string;
        /** 额外提供的思源 SVG symbol 名列表（默认与扫描结果去重合并）。 */
        symbols?: readonly string[];
        /** 当提供 `symbols` 时是否完全替代 DOM 扫描结果（默认 `false`）。 */
        replaceScannedSymbols?: boolean;
        /** 需要排除的思源 symbol 名列表。 */
        excludeSymbols?: readonly string[];
        /** 当独立设置窗口未挂载 `<symbol>` sprite 时是否允许回退扫描主文档（默认 `true`）。 */
        fallbackMainDocument?: boolean;
        /** 额外提供的自定义 Emoji 列表（纯字符或带关键词对象）。 */
        emojis?: readonly (string | IconEmojiOption)[];
        /** 当提供 `emojis` 时是否完全替代内置 Emoji 集合（默认 `false`）。 */
        replaceBuiltinEmojis?: boolean;
        /** 快捷预设图标/Emoji 列表（展示在触发器旁或弹窗顶部一键切换）。 */
        presets?: readonly string[];
        /** 是否在设置行触发器旁直接显示 `presets` 快捷按钮（默认 `true`）。 */
        showPresetsInline?: boolean;
        /** 是否允许在弹窗中输入自定义 symbol 名或任意 Emoji/字符（默认 `false`）。 */
        allowCustom?: boolean;
        /** 是否在弹窗中显示搜索框（默认 `true`）。 */
        searchable?: boolean;
        /** 搜索框占位文案（纯文本或 i18n key）。 */
        searchPlaceholder?: string;
        /** 是否在触发器内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 是否在触发器预览图标旁显示图标代码/名称文案（默认 `true`）。 */
        showCode?: boolean;
        /** 是否在网格每一格下方显示图标名称文字（默认 `false`）。 */
        showLabelInGrid?: boolean;
        /** 点击网格项后是否需点击确认按钮提交（默认 `false`，即点即选）。 */
        confirmOnSelect?: boolean;
        /** 网格列数（范围 `3`..`12`，默认 `8`）。 */
        columns?: number;
        /** 网格内图标像素尺寸（范围 `14`..`36`，默认 `18`）。 */
        previewSize?: number;
        /** 网格滚动区域最大高度（px，默认 `300`）。 */
        maxGridHeight?: number;
        /** 弹窗宽度（桌面端，默认 `"480px"`）。 */
        modalWidth?: string;
        /** 空值时的占位文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 弹窗标题（纯文本或 i18n key，省略时复用字段标题）。 */
        pickerTitle?: string;
        /** 搜索无结果时的占位文案（纯文本或 i18n key）。 */
        emptyText?: string;
        /** 值校验钩子：返回非空错误文案（纯文本或 i18n key）阻止提交。 */
        validate?: (value: string) => string | null | undefined;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "file";
        key: string;
        title: string;
        description?: string;
        /**
         * 默认值：
         * - 省略且 `persist: false`（或 `readAs: "none"`）时为纯动作导入控件，不写入存储；
         * - `valueFormat: "content"` 时为 `string`（或 `readAs: "json"` 对应 JSON 值 / 多选数组）；
         * - `valueFormat: "object"` 时为 `FileFieldValue | null` 或 `readonly FileFieldValue[]`。
         */
        default?: string | FileFieldValue | null | readonly (string | FileFieldValue)[] | unknown;
        /** 是否持久化到配置存储（省略时：有 `default` 为 `true`，无 `default` 且 `readAs: "none"` 为 `false`）。 */
        persist?: boolean;
        /** 文件内容读取模式：`"text"`（默认）、`"dataURL"`、`"base64"`、`"json"` 或 `"none"`。 */
        readAs?: FileReadMode;
        /** 持久化格式：`"content"`（仅存内容字符串/JSON）或 `"object"`（存 `{ name, type, size, content }`；省略时按 `default` 自动推断）。 */
        valueFormat?: "content" | "object";
        /** `readAs: "text"` / `"json"` 时使用的字符编码（默认 `"utf-8"`）。 */
        encoding?: string;
        /** 允许的文件后缀或 MIME 类型（透传 `<input accept>` 并执行运行期校验，如 `".json,.yaml"` 或 `["image/png", ".webp"]`）。 */
        accept?: string | readonly string[];
        /** 是否允许一次选择多个文件（默认 `false`；或当 `default` 为数组时自动启用）。 */
        multiple?: boolean;
        /** 单个文件最大字节数限制（超出时展示行内错误并阻止读取）。 */
        maxSizeBytes?: number;
        /** 多文件模式下的总字节数上限。 */
        maxTotalSizeBytes?: number;
        /** 多文件模式下最多保留的文件数量。 */
        maxFiles?: number;
        /** 是否启用拖拽文件放置区（`"block"` 布局默认 `true`，`"row"` 布局默认 `false`）。 */
        dragDrop?: boolean;
        /** 是否展示已选文件预览（光栅图 Data URL 显示缩略图，文本/JSON 显示截断摘要；默认 `true`）。 */
        showPreview?: boolean;
        /** 文本摘要预览最大字符数（默认 `160`）。 */
        previewMaxLength?: number;
        /** 是否展示文件大小（默认 `true`）。 */
        showFileSize?: boolean;
        /** 是否显示一键复制已存内容按钮（默认 `false`）。 */
        copyable?: boolean;
        /** 是否显示一键导出/下载已存内容按钮（默认 `false`）。 */
        downloadable?: boolean;
        /** 是否显示一键清空已选文件按钮（默认 `false`）。 */
        clearable?: boolean;
        /** 再次选择文件时是否替换已有列表（单选恒为 `true`，多选默认 `false` 即追加）。 */
        replaceOnSelect?: boolean;
        /** 选择文件按钮文案（纯文本或 i18n key）。 */
        buttonLabel?: string;
        /** 拖拽放置区引导文案（纯文本或 i18n key）。 */
        dropHint?: string;
        /** 未选择文件时的占位文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 读取完成后的同步或异步校验钩子：返回非空错误文案（纯文本或 i18n key）阻止提交并展示行内提示。 */
        validate?: (payload: ReadFilePayload, existing: unknown) => string | null | undefined | Promise<string | null | undefined>;
        /** 文件读取并通过校验后的回调（持久化和纯导入模式均触发）。 */
        onSelect?: (files: readonly ReadFilePayload[], context: PanelActionContext) => void | Promise<void>;
        /** 渲染布局：默认单选无拖拽为 `"row"`，多选或启用 `dragDrop` 为 `"block"`。 */
        layout?: "row" | "block";
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "date";
        key: string;
        title: string;
        description?: string;
        /** 默认值（公历 `YYYY-MM-DD`、`YYYY-MM-DDTHH:mm`、`HH:mm` 或空串 `""`）。 */
        default: string;
        /** 选择模式：`"date"`（默认）、`"datetime-local"` 或 `"time"`。 */
        mode?: DatePickerMode;
        /** 最小值（与 `mode` 对应的格式）。 */
        min?: string;
        /** 最大值（与 `mode` 对应的格式）。 */
        max?: string;
        /** 步长（透传给思源 `openDatePicker`，`date` 单位为天，其余为秒，或 `"any"`）。 */
        step?: string;
        /** 是否必选（为 `true` 时不可清空为空值，默认 `false`）。 */
        required?: boolean;
        /** 是否在日期输入框内显示一键清空叉号按钮（默认 `false`，`required: true` 时强制关闭）。 */
        clearable?: boolean;
        /** 是否在触发器内显示日历/时钟图标（默认 `true`）。 */
        showIcon?: boolean;
        /** 弹窗标题（纯文本或 i18n key；省略时复用字段标题，或按思源锚定样式打开）。 */
        pickerTitle?: string;
        /** 可选 BCP 47 语言标签（透传给思源 `openDatePicker`）。 */
        locale?: string;
        /** 未选择时的占位提示文案（纯文本或 i18n key）。 */
        placeholder?: string;
        /** 自定义展示格式化函数（仅影响按钮上的可读文本，不改变存储值）。 */
        formatValue?: (value: string) => string;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "color";
        key: string;
        title: string;
        description?: string;
        /** 默认值（3/6 位 HEX，如 `"#3575f0"`；开启 `alpha` 或非 `hex` 格式时支持 8 位 HEX / `rgba()` / `hsla()`；允许清空时可为 `""`）。 */
        default: string;
        /** 是否启用 Alpha 透明度支持（默认 `false`；设置 `format` 为 `"hexa"`/`"rgba"`/`"hsla"` 时自动启用）。 */
        alpha?: boolean;
        /** 颜色持久化与展示格式：`"hex"`（默认）、`"hexa"`（`alpha: true` 时默认）、`"rgba"` 或 `"hsla"`。 */
        format?: ColorFormat;
        /** 透明度滑块步长（`0.001..1`，默认 `0.01`）。 */
        alphaStep?: number;
        /** 不透明（`alpha === 1`）时是否省略透明通道输出（如 `#3575f0` / `rgb(...)`，默认 `false`）。 */
        omitOpaqueAlpha?: boolean;
        /** 开启 `alpha` 时是否在面板行内直接展示透明度滑块（默认 `true`）。 */
        showAlphaSlider?: boolean;
        /** 开启 `alpha` 时是否在透明度滑块旁显示百分比读数（默认 `true`）。 */
        showAlphaPercent?: boolean;
        /** 是否优先调用思源原生 `openColorPicker` 弹窗（默认 `true`；设为 `false` 时始终使用支持内嵌透明度编辑的内置弹窗）。 */
        useNativePicker?: boolean;
        /** 是否在颜色输入框内显示一键清空叉号按钮（默认 `false`）。 */
        clearable?: boolean;
        /** @deprecated 请优先使用 `clearable`；显式设为 `true` 时允许清空并显示内嵌清空叉号按钮（默认 `false`）。 */
        allowClear?: boolean;
        /** 是否显示一键复制当前色值按钮（默认 `false`）。 */
        copyable?: boolean;
        /** 是否在色块旁显示色值文案（默认 `true`）。 */
        showCode?: boolean;
        /** 空值打开取色器时的初始参考色（默认 `"#3575f0"`）。 */
        fallbackColor?: string;
        /** 可选快捷预设色板（开启 `alpha` 时支持 8 位 HEX / `rgba()` / `hsla()`）。 */
        presets?: readonly string[];
        /** 弹窗标题（纯文本或 i18n key）。 */
        pickerTitle?: string;
        /** 空值时的展示文案（纯文本或 i18n key，默认内置「默认」/「Default」）。 */
        placeholder?: string;
        /** 颜色编辑器草稿实时预览回调（不代表已落盘；按当前 `format` 传出）。 */
        onPreview?: (color: string) => void;
        /** 预览结束清理回调（确认、取消或销毁时触发一次）。 */
        onPreviewEnd?: () => void;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "radio";
        key: string;
        title: string;
        description?: string;
        /** 默认选中的选项值（开启 `allowDeselect: true` 时可为 `""`）。 */
        default: string;
        /** 静态选项列表（支持每项独立 `description`、`badge`、图标与禁用状态；同时作为异步回退）。 */
        options?: RadioOption[];
        /** 动态选项提供函数，支持同步数组或异步 `Promise`（内置加载态、错误回退与重试）。 */
        optionsProvider?: () => RadioOption[] | Promise<RadioOption[]>;
        /** 异步选项加载中文案（纯文本或 i18n key）。 */
        loadingText?: string;
        /** 异步选项加载失败文案（纯文本或 i18n key）。 */
        errorText?: string;
        /** 异步加载失败时是否显示重试按钮（默认 `true`）。 */
        retryable?: boolean;
        /** 视觉外观：`"card"`（默认卡片式）或 `"list"`（紧凑单选列表）。 */
        appearance?: "card" | "list";
        /** 选项排列方向：`"vertical"`（默认纵向堆叠）、`"horizontal"`（水平换行）或 `"grid"`（网格多列）。 */
        direction?: "vertical" | "horizontal" | "grid";
        /** `direction: "grid"` 时的网格列数（范围 `1..4`，默认 `2`；窄屏自动单列）。 */
        columns?: number;
        /** 渲染布局：`"block"`（默认标题与说明下方整行铺开）或 `"row"`（标题右侧行内展示）。 */
        layout?: "block" | "row";
        /** 是否显示圆点单选指示器（默认 `true`）。 */
        showIndicator?: boolean;
        /** 是否展示选项说明文字（默认 `true`）。 */
        showDescription?: boolean;
        /** 是否允许再次点击已选项取消选中为空串 `""`（默认 `false`）。 */
        allowDeselect?: boolean;
        /** 是否禁用整个单选组（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段与选项说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "range";
        key: string;
        title: string;
        description?: string;
        /** 默认双端区间元组 `[start, end]`。 */
        default: RangeValue;
        /** 最小值（默认 `0`）。 */
        min?: number;
        /** 最大值（默认 `100`）。 */
        max?: number;
        /** 步长（默认 `1`，必须大于 `0`）。 */
        step?: number;
        /** 两端最小间距（默认 `0`，允许重合；如 `10` 表示始终满足 `end - start >= 10`）。 */
        minGap?: number;
        /** 两端最大间距（省略表示不限）。 */
        maxGap?: number;
        /** 拖动一端触及 `minGap`/`maxGap` 边界时是否自动推动另一端（默认 `false`）。 */
        pushable?: boolean;
        /** `minGap` 为 `0` 时，拖动一端越过另一端是否自动交换起止端（默认 `false`）。 */
        allowCross?: boolean;
        /** 数值单位后缀（支持纯文本或 i18n key，如 `"%"`、`"px"`、`"字"`）。 */
        unit?: string;
        /** 区间读数分隔符（默认 `" – "`）。 */
        separator?: string;
        /** 单端数值展示格式化函数（优先级高于 `unit`）。 */
        formatValue?: (value: number, thumb: "start" | "end") => string;
        /** 整体区间读数格式化函数（优先级高于 `formatValue` 与 `separator`）。 */
        formatRange?: (range: [number, number]) => string;
        /** 是否在滑块旁常驻显示区间读数（省略默认桌面悬停气泡 + 窄屏/移动端常驻；`true` 始终显示；`false` 隐藏）。 */
        showValue?: boolean;
        /** 是否在手柄悬停/聚焦/拖动时显示提示气泡（默认 `true`）。 */
        showTooltip?: boolean;
        /** 是否展示双数值输入框以便直接键入起止值（默认 `false`）。 */
        showInputs?: boolean;
        /** 是否展示轨道刻度标尺（默认 `false`）。 */
        showTicks?: boolean;
        /** `showTicks: true` 时均匀生成的刻度数量（范围 `2..11`，默认 `5`）。 */
        tickCount?: number;
        /** 自定义刻度点与文案（提供时优先于 `tickCount` 并自动展示刻度）。 */
        ticks?: readonly RangeTick[];
        /** 是否允许拖动高亮选中区间段整体平移 `[start, end]`（默认 `false`）。 */
        draggableTrack?: boolean;
        /** 渲染布局：默认无输入框且无刻度时为 `"row"`，开启 `showInputs` 或刻度时默认 `"block"`。 */
        layout?: "row" | "block";
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "heading";
        key: string;
        /** 分区标题文案（纯文本或 i18n key）。 */
        title: string;
        /** 可选副标题/补充说明（纯文本或 i18n key，支持展示型富文本）。 */
        description?: string;
        /** 视觉层级：`1`（大节标题）、`2`（默认标准分区标题）或 `3`（轻量小节标题）。 */
        level?: 1 | 2 | 3;
        /** 思源内置 SVG symbol 名（如 `iconSparkles`）。 */
        icon?: string;
        /** 自定义完整 SVG 标记（优先级高于 `icon`）。 */
        iconSvg?: string;
        /** 标题旁状态/标签徽章文案（纯文本或 i18n key）。 */
        badge?: string;
        /** 徽章配色语义（默认 `"neutral"`）。 */
        badgeTone?: StatusTone;
        /** 标题对齐方式：`"left"`（默认）、`"center"` 或 `"right"`。 */
        align?: "left" | "center" | "right";
        /** 是否在标题下方显示细分割线（默认 `true`）。 */
        divider?: boolean;
        /** 是否采用紧凑上下留白（默认 `false`）。 */
        compact?: boolean;
        /** 可选右侧配套快捷动作按钮。 */
        actions?: NoteAction[];
        /** 是否对说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "divider";
        key: string;
        /** 可选分割线内嵌文案（纯文本或 i18n key）。 */
        label?: string;
        /** 内嵌文案对齐方式：`"left"`、`"center"`（默认）或 `"right"`。 */
        labelAlign?: "left" | "center" | "right";
        /** 线条样式：`"solid"`（默认）、`"dashed"` 或 `"dotted"`。 */
        variant?: "solid" | "dashed" | "dotted";
        /** 上下留白密度：`"compact"`、`"normal"`（默认）或 `"relaxed"`。 */
        spacing?: "compact" | "normal" | "relaxed";
        /** 是否两端微缩进（默认 `false`）。 */
        inset?: boolean;
        className?: string;
    }
    | {
        kind: "status";
        key: string;
        /** 状态行标题（纯文本或 i18n key）。 */
        title: string;
        /** 可选标题下方说明（纯文本或 i18n key，支持富文本）。 */
        description?: string;
        /** 静态状态文本，或每次渲染/刷新时同步求值返回文本或 `StatusSnapshot`。 */
        value?: string | ((context: PanelActionContext) => string | StatusSnapshot);
        /** 异步状态提供函数（内置加载态、错误回退与一键刷新，适合连通性检测/缓存统计/索引进度）。 */
        statusProvider?: (context: PanelActionContext) => StatusSnapshot | Promise<StatusSnapshot>;
        /** 默认语义状态色：`"neutral"`（默认）、`"info"`、`"success"`、`"warning"` 或 `"danger"`。 */
        tone?: StatusTone;
        /** 默认状态徽章文案（纯文本或 i18n key）。 */
        badge?: string;
        /** 默认补充详情文案（纯文本或 i18n key）。 */
        detail?: string;
        /** 是否显示状态指示圆点（默认 `true`）。 */
        showDot?: boolean;
        /** 状态指示圆点是否启用呼吸脉冲动效（遵守减少动态效果设置，默认 `false`）。 */
        pulse?: boolean;
        /** 静态进度数值（传入有限数字时展示进度条）。 */
        progress?: number;
        /** 进度条最大值（默认 `100`）。 */
        progressMax?: number;
        /** 自定义静态进度文案（省略时自动按百分比展示）。 */
        progressText?: string;
        /** 是否在进度条旁展示百分比文案（默认 `true`）。 */
        showProgressText?: boolean;
        /** 是否展示不确定进度动画（默认 `false`）。 */
        indeterminate?: boolean;
        /** 状态值是否使用等宽字体（默认 `false`）。 */
        monospace?: boolean;
        /** 是否显示一键复制状态值按钮（默认 `false`）。 */
        copyable?: boolean;
        /** 自定义复制文本或求值函数（省略时复制当前状态值）。 */
        copyText?: string | ((context: PanelActionContext) => string);
        /** 是否显示一键刷新按钮（提供 `statusProvider` 或动态 `value` 函数时默认 `true`，否则 `false`）。 */
        refreshable?: boolean;
        /** 自定义刷新按钮提示文案（纯文本或 i18n key）。 */
        refreshLabel?: string;
        /** 异步加载中文案（纯文本或 i18n key）。 */
        loadingText?: string;
        /** 异步加载失败文案（纯文本或 i18n key）。 */
        errorText?: string;
        /** 可选配套快捷动作按钮列表。 */
        actions?: NoteAction[];
        /** 渲染布局：`"row"`（单行右侧展示）或 `"block"`（整行状态卡片；存在进度条/详情/动作按钮时默认 `"block"`）。 */
        layout?: "row" | "block";
        /** 是否禁用该状态行的交互按钮（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "carousel";
        key: string;
        /** 标题（可选，仍参与全局搜索索引）。 */
        title?: string;
        description?: string;
        /**
         * 选择模式默认值：
         * - 省略且未设置 `selectable: true` 时为纯展示型轮播（不持久化存储键）；
         * - 提供字符串默认值或 `selectable: true` 时为选择型轮播，切换卡片即持久化 `slide.value`。
         */
        default?: string;
        /** 是否启用选择模式并持久化当前卡片 `value`（提供 `default` 时默认 `true`，否则 `false`）。 */
        selectable?: boolean;
        /** 静态轮播卡片列表。 */
        slides?: readonly CarouselSlide[];
        /** 运行时动态卡片提供函数（优先级高于 `slides`）。 */
        slidesProvider?: () => readonly CarouselSlide[];
        /** 是否首尾循环切换（默认 `true`）。 */
        loop?: boolean;
        /** 是否显示左右切换按钮（默认 `true`）。 */
        showArrows?: boolean;
        /** 是否显示底部圆点指示器（默认 `true`）。 */
        showIndicators?: boolean;
        /** 移动端是否启用横向触摸滑动切卡（默认 `true`）。 */
        swipeable?: boolean;
        /** 是否启用自动轮播（默认 `false`；仅展示模式生效，自动遵守减少动态效果设置并在悬停/聚焦/触摸时暂停）。 */
        autoplay?: boolean;
        /** 自动轮播间隔毫秒数（`>= 1000` 生效，默认 `5000`；仅展示模式生效，传值且未设置 `autoplay: false` 时亦自动开启）。 */
        autoplayMs?: number;
        /** 卡片通过用户操作切换后的回调（展示模式与选择模式均支持）。 */
        onSlideChange?: (value: string, index: number, context: PanelActionContext) => void;
        /** 是否禁用该字段控件（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段正文启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        className?: string;
    }
    | {
        kind: "note";
        key: string;
        text: string;
        values?: Record<string, string>;
        labels?: Record<string, string>;
        /** 渲染模式：`"rich"`（默认，启用安全富文本排版）或 `"plain"`（仅纯文本与占位符链接）。 */
        format?: "rich" | "plain";
        actions?: NoteAction[];
        /** 动作按钮排列方式：`"column"`（默认右侧竖排）或 `"row"`（横向并排）。 */
        actionsLayout?: "column" | "row";
        className?: string;
    }
    | {
        kind: "button";
        key: string;
        title: string;
        description?: string;
        appearance?: "outline" | "block";
        tone?: ButtonTone;
        icon?: string;
        iconSvg?: string;
        label: string | ((context: PanelActionContext) => string);
        /** 点击前可选二次确认提示（传纯文本/i18n key 或确认弹窗配置对象）。 */
        confirm?: string | ButtonConfirmOptions;
        /** 是否禁用该按钮（默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        onClick: (context: PanelActionContext) => void | Promise<void>;
        className?: string;
    }
    | {
        kind: "custom";
        key: string;
        /** 标题（`layout: "row"` 时显示在左侧；`layout: "block"` 时可省略，仍参与搜索索引）。 */
        title?: string;
        description?: string;
        /** 默认值（省略且未提供 `normalize` 时表示纯界面扩展区域，不持久化存储键）。 */
        default?: unknown;
        /** 可选值归一化/校验钩子（供内置存储读取或批量导入时校验自定义字段值）。 */
        normalize?: (raw: unknown) => unknown;
        /**
         * 渲染布局：
         * - `"row"`（默认）：标准设置行（左侧标题与说明 + 右侧自绘控件槽）；
         * - `"block"`：整行自定义容器（由开发者完全掌控该行布局与排版）。
         */
        layout?: "row" | "block";
        /** 额外参与全局搜索索引的文案或动态求值函数。 */
        searchText?: string | ((context: PanelActionContext) => string);
        /** 是否禁用该字段控件（透传至 `context.disabled`，默认 `false`）。 */
        disabled?: boolean;
        /** 是否对该字段说明启用富文本（默认跟随面板 `richText` 配置）。 */
        richText?: boolean;
        /** 附加到该行的自定义 CSS 类名。 */
        className?: string;
        /**
         * 挂载自绘控件。可直接操作 `context.container`，或返回 DOM 节点自动插入；
         * 返回函数时作为销毁清理回调；返回 `CustomFieldHandle` 时支持增量 `update` 与 `destroy`。
         */
        render: (context: CustomFieldRenderContext) => void | Node | CustomFieldHandle | (() => void);
    };

/** 条目公共元数据（可用性判定与分类归属）。 */
export interface SettingsItemBase {
    /** 条目唯一 id（建议仅使用小写字母、数字、连字符与下划线）。 */
    id: string;
    /** 所属分类 id（单个或多个）；无分类单页模式下可省略。 */
    category?: string | readonly string[];
    /** 是否启用该条目，默认 `true`；设为 `false` 时判为开发者禁用。 */
    enabled?: boolean;
    /** 适用前端；不写表示全端适用，显式写 `[]` 表示两端均不适用。 */
    frontends?: PanelFrontend[];
    /** 最低支持的思源版本（闭区间）。 */
    minAppVersion?: string;
    /** 最高支持的思源版本（闭区间）。 */
    maxAppVersion?: string;
    /**
     * 自定义不可用原因钩子：返回非空字符串或非空字符串数组时，该条目被判为不可用并逐条展示原因。
     */
    unavailableReason?: () => string | string[] | null | undefined;
    /** 附加到该条目全部渲染行的自定义 CSS 类名。 */
    className?: string;
}

/** 分组型条目：主行（标题 + 说明 + 可选内联主控）+ 缩进子行（树形引导线 + 折叠）。 */
export interface SettingsGroupItem extends SettingsItemBase {
    kind?: "group";
    /** 条目主行标题（纯文本或 i18n key）。 */
    title: string;
    /** 条目主行说明（纯文本或 i18n key）。 */
    description?: string;
    /**
     * 该条目是否视为“已开启”（用于从关闭拨到开启时自动展开已折叠子项，以及在 `inlineControl: "auto"` 下将首个 select 提至主行）。
     */
    isEnabled?: (config: ItemConfig) => boolean;
    /**
     * 主行内联控件策略：
     * - `"auto"`（默认）：若存在 `key === "enabled"` 的 `switch` 则提至主行；否则若声明了 `isEnabled` 且存在 `select` 或行内 `segmented`（`layout: "row"`），将首个匹配字段提至主行；
     * - `"none"`：不提任何控件到主行，所有字段均渲染为缩进子行；
     * - 指定字段 `key`：将该 `switch`、`select`、`segmented`、`slider` 或 `stepper` 字段提至主行。
     */
    inlineControl?: "auto" | "none" | string;
    /** 该条目下的所有设置字段。 */
    settings: SettingField[];
}

/** 独立顶层行条目：不渲染父主行与子行缩进，直接作为顶层行渲染单个字段。 */
export interface SettingsFieldItem extends SettingsItemBase {
    kind: "field";
    /** 顶层直出的单个字段。 */
    field: SettingField;
}

/** 面板条目声明（分组型条目或独立顶层行）。 */
export type SettingsItemInput = SettingsGroupItem | SettingsFieldItem;

/** 归一化后的内部条目视图（`category` 恒为去重数组，`enabled` 恒为布尔值，`settings` 恒为数组）。 */
export interface NormalizedSettingsItem {
    readonly id: string;
    readonly kind: "group" | "field";
    readonly category: string[];
    readonly title: string;
    readonly description?: string;
    readonly enabled: boolean;
    readonly frontends?: PanelFrontend[];
    readonly minAppVersion?: string;
    readonly maxAppVersion?: string;
    readonly unavailableReason?: () => string | string[] | null | undefined;
    readonly isEnabled?: (config: ItemConfig) => boolean;
    readonly inlineControl?: "auto" | "none" | string;
    readonly className?: string;
    readonly settings: SettingField[];
}

/** 可插拔配置存储适配器接口。 */
export interface SettingsStoreAdapter {
    /** 同步读取某个条目当前的内存配置。 */
    get(itemId: string): ItemConfig;
    /** 合并写入某个条目的配置（失败须回退内存态并抛出错误）。 */
    patch(itemId: string, patch: ItemConfig): Promise<void>;
    /** 订阅单个条目的配置变化（可选支持 `"*"` 通配订阅），返回退订函数。 */
    subscribe?(itemId: string, listener: () => void): () => void;
    /** 按需读取不可用条目在磁盘上已保存的原始配置（只读展示，不入内存态）。 */
    readRaw?(itemId: string): Promise<unknown>;
    /** 清空全部配置并重置内存态。 */
    clearAll?(): Promise<void>;
    /** 导出全部配置。 */
    exportAll?(): Promise<Record<string, ItemConfig>>;
    /** 批量导入配置。 */
    importMany?(input: Record<string, unknown>): Promise<{applied: string[]; skipped: string[];}>;
    /** 释放内部订阅者与资源。 */
    dispose?(): void;
}

/** 内置存储引擎的通用选项。 */
export interface BuiltinStoreOptions {
    /** 写盘后是否立即读回校验（默认 `true`）。 */
    verifyWrite?: boolean;
    /** 自定义日志器（详细日志开关由插件自行实现并注入）。 */
    logger?: PanelLogger;
}

/** 单文件存储选项。 */
export interface SingleFileStoreOptions extends BuiltinStoreOptions {
    /** 存储在 `data/storage/petal/<plugin>/` 下的文件名（默认 `"settings"`）。 */
    storageName?: string;
}

/** 分文件存储选项（每条目一个文件，兼容 `feature-<id>`）。 */
export interface MultiFileStoreOptions extends BuiltinStoreOptions {
    /** 文件名前缀（默认 `"feature-"`）。 */
    filePrefix?: string;
    /** 列目录时静默跳过的内部状态文件名集合。 */
    internalFiles?: readonly string[];
    /** 全部条目声明视图（含不可用条目，供导入时校验 schema）。 */
    allItems?: readonly SettingsItemInput[];
}

/** 搜索功能配置。 */
export interface PanelSearchOptions {
    /** 是否启用全局搜索（默认 `true`）。 */
    enabled?: boolean;
    /** 自定义搜索输入框占位提示文案（i18n key 或纯文本；未传时使用内置简短文案）。 */
    placeholder?: string;
    /** 是否在搜索输入框内显示一键清空叉号按钮（默认 `true`）。 */
    clearable?: boolean;
    /**
     * 是否在桌面端为搜索栏启用悬浮渐变模糊背景（默认 `false`）。
     * 仅在桌面端生效，移动端自动忽略；依赖搜索栏处于启用状态。
     */
    backdropBlur?: boolean;
    /** 快捷键配置（默认全部启用）。 */
    shortcuts?: boolean | {
        find?: boolean;
        slash?: boolean;
        escape?: boolean;
    };
    /** 参与跨语言联合索引的额外语言词典列表。 */
    locales?: readonly Record<string, string>[];
}

/** 折叠功能配置。 */
export interface PanelCollapseOptions {
    /** 折叠模式（默认 `"expanded"`）。 */
    mode?: CollapseMode;
    /** 是否启用 200ms 展开/收起过渡动画（默认 `true`）。 */
    animate?: boolean;
    /** 将已折叠条目从关闭拨到开启时是否自动展开（默认 `true`）。 */
    autoExpandOnEnable?: boolean;
    /** 是否将折叠状态持久化到单文件（默认 `true`）。 */
    persist?: boolean;
    /** 持久化文件名（默认 `"collapse-state"`）。 */
    storageName?: string;
    /** 写入折叠状态后是否读回校验（默认 `true`）。 */
    verifyWrite?: boolean;
}

/** 不可用条目灰显配置。 */
export interface PanelUnavailableOptions {
    /** 是否显示不可用的条目（默认 `false`）。 */
    show?: boolean;
    /** 展示不可用条目时是否按需读回磁盘旧配置只读展示（默认 `true`）。 */
    loadStoredConfig?: boolean;
}

/** 页签记忆配置。 */
export interface PanelRememberTabOptions {
    /** 是否记住上次关闭时的页签（默认 `true`）。 */
    enabled?: boolean;
    /** 状态文件名（默认 `"panel-state"`）。 */
    storageName?: string;
    /** 写后读回校验（默认 `true`）。 */
    verifyWrite?: boolean;
}

/** 桌面端布局尺寸配置。 */
export interface PanelDesktopLayoutOptions {
    /** 宽屏弹窗最大宽度（px，默认 `900`）。 */
    maxWidth?: number;
    /** 弹窗最小可用宽度（px，默认 `280`）。 */
    minWidth?: number;
    /** 窄屏断点（px，默认 `750`）。 */
    narrowBreakpoint?: number;
    /** 窄屏时视口两侧合计留白（px，默认 `24`）。 */
    narrowGutter?: number;
    /** 宽屏时视口两侧合计留白（px，默认 `48`）。 */
    wideGutter?: number;
    /** 视口尺寸轮询间隔（ms，默认 `250`；设为 `0` 关闭轮询）。 */
    viewportPollMs?: number;
}

/** 移动端交互配置。 */
export interface PanelMobileOptions {
    /** 是否优先调用思源官方原生底部抽屉 API 打开设置面板（默认 `true`，不支持时自动回退 `Setting`/`Dialog`）。 */
    sheet?: boolean | MobileSheetOptions;
    /** 是否启用新版移动端页签交互（默认 `true`）。 */
    newTabBar?: boolean;
    /** 开启新版页签交互时是否启用内容区左右滑动切页（默认 `true`）。 */
    swipeToSwitch?: boolean;
    /** 打开面板时是否阻止移动端自动聚焦输入框顶起软键盘（默认 `true`）。 */
    preventInputAutoFocus?: boolean;
}

/** 编辑与落盘配置。 */
export interface PanelEditingOptions {
    /** 文本 / 数字 / 多行框防抖时长（ms，默认 `400`）。 */
    debounceMs?: number;
    /** 只读或发布模式下是否禁用控件与编辑（默认 `true`）。 */
    readonlyGuard?: boolean;
    /** 只读或发布模式下打开面板时是否弹出提示（默认 `true`）。 */
    readonlyNotice?: boolean;
}

/** 国际化配置。 */
export interface PanelI18nOptions {
    /** 强制指定内置文案语言（默认自动读取 `window.siyuan.config.lang`）。 */
    locale?: string;
    /** 按需注入的内置语言词典（如 `{ "zh-CN": zhCN }`）。主入口默认仅内置英文 `en`。 */
    locales?: Partial<Record<BuiltinLocaleCode, Readonly<Record<string, string>>>>;
    /** 自定义文案解析器（优先于 `plugin.i18n` 与内置词典）。 */
    resolver?: (key: string) => string | undefined;
    /** 局部覆写内置面板文案。 */
    messages?: Partial<Record<string, string>>;
}

/** 样式与隔离配置。 */
export interface PanelStyleOptions {
    /** CSS 类名前缀（默认 `"siyuan-settings-panel"`）。 */
    classPrefix?: string;
    /** 样式作用域标识（默认按 `plugin.name` 自动生成，防止多插件样式覆盖）。 */
    scopeId?: string;
    /** 是否自动往面板所属 `ownerDocument` 注入样式（默认 `true`）。 */
    injectCss?: boolean;
    /** 追加自定义 CSS 文本。 */
    customCss?: string;
    /** 注入到面板根元素的 CSS 自定义变量覆写（如 `{"--psp-side-width": "260px"}`）。 */
    vars?: Readonly<Record<string, string>>;
    /** 附加到面板根元素（`.${classes.root}`）的自定义 CSS 类名。 */
    className?: string;
    /** 附加到弹窗容器（`.b3-dialog__container`）的自定义 CSS 类名。 */
    dialogClassName?: string;
}

/** `SettingsPanel` 的开发者配置项（面板自身全部功能均支持按需配置）。 */
export interface SettingsPanelConfig {
    /** 弹窗标题（默认取 `plugin.displayName || plugin.name`）。 */
    title?: string;
    /** 分类页签定义；省略或为空时自动渲染为无分类单页。 */
    categories?: readonly PanelCategory[];
    /** 仅剩一个可见分类时是否隐藏页签导航（默认 `false`）。 */
    hideSingleTab?: boolean;
    /** 面板布局模式（默认 `"tabs"`）。 */
    layout?: PanelLayoutMode;
    /** 面板打开方式（默认 `"follow"`）。 */
    windowMode?: SettingsWindowMode;
    /** 独立设置窗口等待对话框超时（ms，默认 `30000`）。 */
    windowDialogTimeoutMs?: number;
    /** 独立设置窗口轮询间隔（ms，默认 `50`）。 */
    windowDialogPollMs?: number;
    /** 桌面端布局尺寸配置。 */
    desktopLayout?: PanelDesktopLayoutOptions;
    /** 移动端交互配置。 */
    mobile?: PanelMobileOptions;
    /** 全局搜索配置（默认开启）。 */
    search?: boolean | PanelSearchOptions;
    /** 设置项折叠配置（默认启用且默认展开）。 */
    collapse?: boolean | PanelCollapseOptions;
    /** 不可用条目灰显配置（默认隐藏）。 */
    unavailable?: boolean | PanelUnavailableOptions;
    /** 页签记忆配置（默认开启）。 */
    rememberTab?: boolean | PanelRememberTabOptions;
    /** 编辑与落盘行为配置。 */
    editing?: PanelEditingOptions;
    /** 是否在入场动画前预热弹窗图层（默认 `true`）。 */
    preheatLayer?: boolean;
    /** 国际化配置。 */
    i18n?: PanelI18nOptions;
    /** 样式与隔离配置。 */
    style?: PanelStyleOptions;
    /** 是否默认启用展示型富文本渲染（对 `description` 与未显式指定 `format` 的 `note` 生效，默认 `true`）。 */
    richText?: boolean;
    /** 是否禁用面板内文字选择（输入框、多行文本框与可编辑区域仍允许选中，默认 `false`）。 */
    disableTextSelection?: boolean;
    /** 自定义日志器（详细日志输出开关由插件自行实现并注入；未提供时默认仅输出 error）。 */
    logger?: PanelLogger;
    /** 错误回调（默认同时通过独立窗口安全 toast 提示用户）。 */
    onError?: (scope: string, error: unknown) => void;
    /** 任意条目通过面板修改成功落盘后回调。 */
    onChange?: (itemId: string, config: ItemConfig) => void;
    /** 面板打开并完成首次渲染后回调（支持二次 DOM 定制与扩展挂载）。 */
    onOpen?: (context: PanelLifecycleContext) => void;
    /** 面板关闭时回调。 */
    onClose?: () => void;
    /** 面板每次渲染或热重排完成后回调。 */
    onRender?: (context: PanelLifecycleContext) => void;
    /** 分类页签切换时回调。 */
    onTabChange?: (tabId: string, previousTabId: string | undefined) => void;
}

/** 构造 `SettingsPanel` 的完整参数。 */
export interface SettingsPanelOptions extends SettingsPanelConfig {
    /** 思源插件实例。 */
    plugin: Plugin;
    /** 配置存储适配器（可使用 `SingleFileConfigStore`、`MultiFileConfigStore` 或自定义实现）。 */
    store: SettingsStoreAdapter;
    /** 条目声明列表（自动按可用性划分为可用与不可用条目）。 */
    items: readonly SettingsItemInput[];
}

/** 把作者传入的条目声明归一化为统一内部结构。 */
export const normalizeItem = (input: SettingsItemInput): NormalizedSettingsItem => {
    const rawCat = input.category;
    const category = rawCat === undefined ?
        [] :
        [...new Set(typeof rawCat === "string" ? [rawCat] : rawCat)];
    const enabled = input.enabled !== false;
    if (input.kind === "field") {
        const title = input.field.kind === "note" ?
            input.id :
            (input.field.kind === "divider" ?
                (input.field.label || input.id) :
                (input.field.title ?? input.id));
        return {
            id: input.id,
            kind: "field",
            category,
            title,
            description: input.field.kind === "note" || input.field.kind === "divider" ?
                undefined :
                input.field.description,
            enabled,
            frontends: input.frontends,
            minAppVersion: input.minAppVersion,
            maxAppVersion: input.maxAppVersion,
            unavailableReason: input.unavailableReason,
            className: input.className,
            settings: [input.field],
        };
    }
    return {
        id: input.id,
        kind: "group",
        category,
        title: input.title,
        description: input.description,
        enabled,
        frontends: input.frontends,
        minAppVersion: input.minAppVersion,
        maxAppVersion: input.maxAppVersion,
        unavailableReason: input.unavailableReason,
        isEnabled: input.isEnabled,
        inlineControl: input.inlineControl ?? "auto",
        className: input.className,
        settings: input.settings,
    };
};

/** 辅助定义函数：为分组型条目提供类型推断。 */
export const defineGroupItem = (item: SettingsGroupItem): SettingsGroupItem => ({
    ...item,
    kind: "group",
});

/** 辅助定义函数：为独立顶层行条目提供类型推断。 */
export const defineFieldItem = (item: Omit<SettingsFieldItem, "kind">): SettingsFieldItem => ({
    ...item,
    kind: "field",
});
