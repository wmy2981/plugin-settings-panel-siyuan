/**
 * `@wmy2981/plugin-settings-panel-siyuan` 公开导出入口。
 */

// 核心面板与内置设置项工厂
export {SettingsPanel} from "./panel/settings-panel";
export {
    createPanelSettingsItems,
    type BuiltinPanelItemsBundle,
    type BuiltinPanelItemsOptions,
    type BuiltinPanelSettingKind,
} from "./panel/builtin-items";

// 双内置配置存储与折叠状态存储
export {
    attachProblems,
    defaultConfig,
    describeMismatch,
    isComboboxClearable,
    isComboboxMultiple,
    MultiFileConfigStore,
    normalizeComboboxValue,
    normalizeConfig,
    normalizeKeyValueList,
    normalizeTagsValue,
    resolveRadioColumns,
    sameConfig,
    SingleFileConfigStore,
} from "./core/store";
export {
    colorToAlpha,
    colorToCss,
    colorToHexRgb,
    formatAlphaNumber,
    formatColor,
    hslToRgb,
    isColorAlphaEnabled,
    normalizeColorForField,
    parseColor,
    resolveColorAlphaStep,
    resolveColorFormat,
    rgbToHsl,
    sameColorValue,
    withColorAlpha,
    type ParsedColor,
} from "./core/color";
export {
    normalizeRangeValue,
    resolveRangeBounds,
    resolveRangeTicks,
    shiftRangeTrack,
    snapRangePoint,
    updateRangeThumb,
    type ResolvedRangeBounds,
    type ResolvedRangeTick,
} from "./core/range";
export {
    eventToHotkey,
    formatHotkeyDisplay,
    hasHotkeyModifier,
    isMacPlatform,
    normalizeHotkey,
} from "./core/hotkey";
export {copyTextToClipboard} from "./core/clipboard";
export {
    classifySiYuanIcon,
    decodeSiYuanIcon,
    defaultEntityIconName,
    fetchSiYuanDocsByPath,
    fetchSiYuanNotebooks,
    fetchSiYuanTags,
    isEntityClearable,
    isEntityMultiple,
    isSiYuanUseSvgDefaultIcon,
    loadEntityOptions,
    normalizeEntityValue,
    resolveEntityLimits,
    resolveSiYuanDefaultEntityIcon,
    resolveSiYuanDocHPath,
    searchSiYuanDocs,
    stripSearchHighlights,
    stripSyExtension,
    type ResolvedEntityIcon,
    type SiYuanDefaultIconRole,
} from "./core/entity";
export {
    BUILTIN_EMOJI_GROUPS,
    BUILTIN_EMOJIS,
    collectSiYuanHostEmojis,
    decodeSiYuanEmojiUnicode,
    isCustomEmojiImagePath,
    isIconClearable,
    isSingleEmoji,
    isSiYuanIconSymbol,
    normalizeIconValue,
    resolveEmojiCatalog,
    resolveEmojiOptions,
    resolveIconColumns,
    resolveIconDisplayLabel,
    resolveIconPreviewSize,
    scanDocumentIconSymbols,
    validateIconInput,
    type EmojiGroupDefinition,
    type IconInputInvalidReason,
    type IconInputValidationResult,
    type ResolvedEmojiCatalog,
} from "./core/icon";
export {
    downloadStoredFile,
    formatFileSize,
    isFileMultiple,
    isFileObjectFormat,
    isFilePersisted,
    isPreviewableImageDataUrl,
    matchesFileAccept,
    normalizeAcceptAttr,
    normalizeFileEntry,
    normalizeFileValue,
    readBrowserFile,
    resolveFileReadMode,
    stripDataUrlPrefix,
    toStoredFileValue,
} from "./core/file";
export {
    CollapseStateStore,
    hasCollapsibleSettings,
    parseCollapseStates,
    resolveInlineField,
    type CollapseStateMap,
    type CollapseStoreOptions,
} from "./core/collapse-store";
export {
    CONFIG_IO_CONCURRENCY,
    isReadonlyHost,
    listStoredFiles,
    mapLimit,
    readStoredFile,
    removeStoredFile,
    writeStoredFile,
    type StorageStatus,
} from "./core/storage-io";

// 可用性、前端与版本判定
export {
    isItemAvailable,
    unavailableReasons,
    type UnavailableReason,
} from "./core/availability";
export {
    currentFrontend,
    currentFrontends,
    isMobileFrontend,
    supportsCurrentFrontend,
    withoutMobileInputFocus,
} from "./core/frontend";
export {
    compareVersion,
    hostRangeProblem,
    hostVersion,
    parseVersion,
    supportsCurrentHost,
    type HostVersion,
    type VersionRangeTarget,
} from "./core/version";

// 搜索与展示型富文本纯逻辑
export {
    fieldOf,
    highlightSegments,
    matchField,
    matchIndex,
    parseQuery,
    type HighlightSegment,
    type SearchField,
    type SearchHits,
    type SearchIndex,
    type SearchRecord,
} from "./core/search";
export {
    escapeHtml,
    isSafeImageSrc,
    isSafeLinkHref,
    renderRichBlock,
    renderRichInline,
    stripRichText,
    type RichTextOptions,
} from "./core/rich-text";
export {
    DEFAULT_HIGHLIGHT_MAX_LENGTH,
    DEFAULT_HIGHLIGHT_TAB_SIZE,
    ensureHostHljs,
    ensureHostHljsStyle,
    FALLBACK_HLJS_STYLE_ID,
    getHostHljs,
    hasHljsLanguage,
    highlightCodeHtml,
    HOST_HLJS_BASE_PATH,
    HOST_HLJS_SCRIPT_ID,
    HOST_HLJS_STYLE_ID,
    HOST_HLJS_THIRD_SCRIPT_ID,
    normalizeTextareaHighlight,
    resolveCodeBlockThemeHref,
    type HighlightCodeResult,
    type HostHljs,
    type HostHljsResult,
    type NormalizedTextareaHighlight,
} from "./core/highlight";

// 样式与国际化
export {
    buildPanelCss,
    ensurePanelCss,
} from "./panel/css";
export {
    createPanelClasses,
    sanitizeClassPrefix,
    sanitizeScopeId,
    type PanelClasses,
} from "./panel/classes";
export {
    BUILTIN_LOCALE_CODES,
    EN_MESSAGES,
    getBuiltinMessages,
    resolveBuiltinLocale,
    TextResolver,
    type BuiltinLocaleCode,
} from "./i18n/index";

// 配套 UI 与宿主工具
export {preheatDialogLayer} from "./core/layer";
export {openExternalLink} from "./core/link";
export {
    confirmInDocument,
    openDialogInDocument,
    openInputDialogInDocument,
    openMobileSheetDialogInDocument,
    type ConfirmDialogOptions,
    type DialogOptions,
    type DialogTarget,
    type InputDialogOptions,
    type MobileSheetDialogOptions,
} from "./core/dialog";
export type {MobileSheetOptions} from "./core/window-bridge";
export {
    showMessageInDocument,
    type MessageType,
} from "./core/message";
export {
    registerSettingsWindowBridge,
    registerWindowDialogBridge,
    registerWindowShowMessage,
    unregisterSettingsWindowBridge,
    unregisterWindowDialogBridge,
    unregisterWindowShowMessage,
} from "./core/window-bridge";
export {PendingClickGuard} from "./core/click";

// 声明辅助函数与全部公开类型
export {
    defineFieldItem,
    defineGroupItem,
    normalizeItem,
    type BuiltinStoreOptions,
    type ButtonConfirmOptions,
    type ButtonTone,
    type CarouselSlide,
    type ChipOption,
    type CollapseMode,
    type ColorFormat,
    type ComboboxOption,
    type CustomFieldHandle,
    type CustomFieldRenderContext,
    type DatePickerMode,
    type EntityLoaderContext,
    type EntityOption,
    type FileFieldValue,
    type FileReadMode,
    type IconEmojiOption,
    type IconPickerMode,
    type ItemConfig,
    type KeyValueEntry,
    type MultiFileStoreOptions,
    type NormalizedSettingsItem,
    type NoteAction,
    type PanelActionContext,
    type PanelCategory,
    type PanelCollapseOptions,
    type PanelDesktopLayoutOptions,
    type PanelEditingOptions,
    type PanelFrontend,
    type PanelI18nOptions,
    type PanelLayoutMode,
    type PanelLifecycleContext,
    type PanelLogger,
    type PanelMobileOptions,
    type PanelRememberTabOptions,
    type PanelSearchOptions,
    type PanelStyleOptions,
    type PanelUnavailableOptions,
    type RadioOption,
    type RangeTick,
    type RangeValue,
    type ReadFilePayload,
    type SegmentedOption,
    type SettingField,
    type SettingOption,
    type SettingsFieldItem,
    type SettingsGroupItem,
    type SettingsItemBase,
    type SettingsItemInput,
    type SettingsPanelConfig,
    type SettingsPanelOptions,
    type SettingsStoreAdapter,
    type SettingsWindowMode,
    type SingleFileStoreOptions,
    type SiYuanEntityType,
    type SliderAppearance,
    type StatusSnapshot,
    type StatusTone,
    type TextareaHighlightOptions,
} from "./types";
