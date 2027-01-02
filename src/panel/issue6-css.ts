/**
 * Issue #6 新增与增强控件的思源原生风格 CSS 生成片段（供 `buildPanelCss()` 拼装）。
 *
 * 严格遵循思源原生 UI 与 `docs/development.zh-CN.md` §5.4 样式契约：
 * - 单行交互控件高度统一 28px，默认定宽响应 var(--psp-control-width, 200px)
 * - 交互与展示控件统一圆角 var(--b3-border-radius, 6px)（与思源原生 6px 对齐）；
 *   嵌套内层小元素（复选指示块、行内小清除按钮、代码徽章、分段内滑块）使用 var(--b3-border-radius-s, 4px)
 * - 主控件文字 14px/20px，单位/辅助文案与代码 12px
 * - 不可点击/禁用/锁定态统一呈现明确灰显（低饱和灰底灰字 + opacity + cursor: default）
 * - 全部规则限定在 ${R} 或 ${P} 下，悬停态包裹在 @media (hover: hover)，窄屏断点使用 ${narrowBreakpoint}px，同步关闭 prefers-reduced-motion 动效
 */
import type {PanelClasses} from "./classes";

export const buildIssue6Css = (
    c: PanelClasses,
    R: string,
    P: string,
    narrowBreakpoint: number,
): string => `
/* ---------- Issue #6: variables / alert / note tone / duration / date-range / schedule / spacing / checkbox-group / sortable-list / object-list ---------- */

/* 模板占位符快捷插入芯片栏 */
${R} .${c.variablesBar} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    width: 100%;
    box-sizing: border-box;
}
${R} .${c.variablesLabel} {
    font-size: 12px;
    line-height: 18px;
    color: var(--b3-theme-on-surface-light);
    flex: 0 0 auto;
}
${R} .${c.variablesList} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    min-width: 0;
}
${R} .${c.variableChip},
${R} .${c.variablesMore} {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 8px;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-surface);
    color: var(--b3-theme-on-surface);
    font-family: var(--b3-font-family-code);
    font-size: 12px;
    line-height: 18px;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), border-color var(--psp-transition-fast), color var(--psp-transition-fast), opacity var(--psp-transition-fast);
}
${R} .${c.variablesMore} {
    font-family: inherit;
    color: var(--b3-theme-on-surface-light);
}
@media (hover: hover) {
    ${R} .${c.variableChip}:hover:not(:disabled),
    ${R} .${c.variablesMore}:hover:not(:disabled) {
        background-color: var(--b3-theme-primary-lightest);
        border-color: var(--b3-theme-primary-light, var(--b3-theme-primary));
        color: var(--b3-theme-primary);
    }
}
${R} .${c.variableChip}:focus-visible,
${R} .${c.variablesMore}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.variableChip}:disabled,
${R} .${c.variablesMore}:disabled {
    opacity: .45;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    border-color: var(--b3-border-color);
    cursor: default;
}

/* 独立语义提示条 (alert) 与 note tone 扩展 */
${R} .${c.alertToneNeutral},
${R} .${c.noteToneNeutral} {
    --psp-alert-color: var(--b3-theme-on-surface-light, #8a8f98);
    --psp-alert-bg: var(--b3-theme-surface);
    --psp-alert-border: var(--b3-border-color);
}
${R} .${c.alertToneInfo},
${R} .${c.noteToneInfo} {
    --psp-alert-color: var(--b3-theme-primary, #3575f0);
    --psp-alert-bg: color-mix(in srgb, var(--b3-theme-primary, #3575f0) 8%, var(--b3-theme-background));
    --psp-alert-border: color-mix(in srgb, var(--b3-theme-primary, #3575f0) 30%, var(--b3-border-color));
}
${R} .${c.alertToneSuccess},
${R} .${c.noteToneSuccess} {
    --psp-alert-color: var(--b3-card-success-color, #2e9e5b);
    --psp-alert-bg: color-mix(in srgb, var(--b3-card-success-color, #2e9e5b) 8%, var(--b3-theme-background));
    --psp-alert-border: color-mix(in srgb, var(--b3-card-success-color, #2e9e5b) 30%, var(--b3-border-color));
}
${R} .${c.alertToneWarning},
${R} .${c.noteToneWarning} {
    --psp-alert-color: var(--b3-card-warning-color, #d9822b);
    --psp-alert-bg: color-mix(in srgb, var(--b3-card-warning-color, #d9822b) 9%, var(--b3-theme-background));
    --psp-alert-border: color-mix(in srgb, var(--b3-card-warning-color, #d9822b) 32%, var(--b3-border-color));
}
${R} .${c.alertToneDanger},
${R} .${c.noteToneDanger} {
    --psp-alert-color: var(--b3-theme-error, #e05252);
    --psp-alert-bg: color-mix(in srgb, var(--b3-theme-error, #e05252) 8%, var(--b3-theme-background));
    --psp-alert-border: color-mix(in srgb, var(--b3-theme-error, #e05252) 32%, var(--b3-border-color));
}
${R} .${c.alertRow},
${R} .${c.note}.${c.noteToned} {
    display: block;
}
${R} .${c.alert} {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--psp-alert-border, var(--b3-border-color));
    background-color: var(--psp-alert-bg, var(--b3-theme-surface));
    color: var(--b3-theme-on-background);
    box-sizing: border-box;
    font-size: 14px;
    line-height: 1.55;
}
${R} .${c.alert}.${c.alertOutlined} {
    background-color: transparent;
}
${R} .${c.alert}.${c.alertLeftAccent} {
    border-inline-start: 3px solid var(--psp-alert-color, var(--b3-theme-primary));
}
${R} .${c.alert}.${c.alertCompact} {
    padding: 7px 10px;
    gap: 8px;
}
${R} .${c.alertIcon} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 22px;
    color: var(--psp-alert-color, var(--b3-theme-primary));
    line-height: 1;
}
${R} .${c.alertIcon} svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
    flex: 0 0 auto;
}
${R} .${c.alertIcon} img {
    width: 16px;
    height: 16px;
    object-fit: contain;
}
${R} .${c.alertBody} {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
}
${R} .${c.alertTitle} {
    font-size: 14px;
    font-weight: 600;
    line-height: 22px;
    color: var(--b3-theme-on-background);
}
${R} .${c.alertText} {
    font-size: 14px;
    line-height: 1.55;
    color: var(--b3-theme-on-surface);
    word-break: break-word;
}
${R} .${c.alertActions} {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    margin-top: 4px;
}
${R} .${c.alertActions}.${c.alertActionsRow} {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
}
${R} .${c.alertClose} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin: -3px -4px -3px 0;
    padding: 0;
    border: none;
    border-radius: var(--b3-border-radius, 6px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), color var(--psp-transition-fast), transform var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.alertClose}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.alertClose}:active:not(:disabled) {
    background-color: var(--b3-theme-surface-lighter);
    transform: scale(.92);
}
${R} .${c.alertClose}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -1px;
}
${R} .${c.alertClose}:disabled {
    opacity: .38;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${R} .${c.alertClose} svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
}

/* 块级容器行与分组子行引导线对齐 */
${R} .${c.durationBlock},
${R} .${c.dateRangeBlock},
${R} .${c.scheduleRow},
${R} .${c.spacingRow},
${R} .${c.checkboxGroupBlock},
${R} .${c.sortableListRow},
${R} .${c.objectListRow} {
    display: block;
}
${R} .config-items > .${c.durationBlock}::after,
${R} .config-items > .${c.dateRangeBlock}::after,
${R} .config-items > .${c.scheduleRow}::after,
${R} .config-items > .${c.spacingRow}::after,
${R} .config-items > .${c.checkboxGroupBlock}::after,
${R} .config-items > .${c.sortableListRow}::after,
${R} .config-items > .${c.objectListRow}::after,
${R} .config-items > .${c.alertRow}::after,
${R} .config-items > .${c.note}.${c.noteToned}::after {
    top: 26px;
}

/* Issue #6 控件错误提示定位：所有包裹容器建立定位上下文，块级控件使用常规流避免越界与遮挡相邻行 */
${R} .${c.duration},
${R} .${c.dateRange},
${R} .${c.schedule},
${R} .${c.spacing},
${R} .${c.checkboxGroup},
${R} .${c.sortableList},
${R} .${c.objectList} {
    position: relative;
}
${R} .${c.durationBlock} > .${c.duration} > .${c.fieldError},
${R} .${c.dateRangeBlock} > .${c.dateRange} > .${c.fieldError},
${R} .${c.schedule} > .${c.fieldError},
${R} .${c.spacing} > .${c.fieldError},
${R} .${c.checkboxGroup} > .${c.fieldError},
${R} .${c.sortableList} > .${c.fieldError},
${R} .${c.objectList} > .${c.fieldError} {
    position: static;
    top: auto;
    inset-inline: auto;
    margin-top: 2px;
    white-space: normal;
    word-break: break-word;
    pointer-events: auto;
}

/* 带单位换算的时长控件 (duration) */
${R} .${c.duration} {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}
${R} .config-item:not(.${c.unavailable}) .${c.duration}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.durationRow}:not(.${c.durationBlock}) > .${c.duration} {
    flex: 0 0 auto;
    width: var(--psp-control-width, 200px);
}
${R} .${c.durationBlock} > .${c.duration} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.durationControl} {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
${R} .${c.durationBlock} .${c.durationControl} {
    max-width: 280px;
}
${R} .${c.durationInput} {
    width: 100%;
    min-width: 0;
    height: 28px;
    font-size: 14px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    font-variant-numeric: tabular-nums;
    box-sizing: border-box;
}
${R} .config-item .${c.durationUnit} {
    flex: 0 0 auto;
    width: auto;
    min-width: 68px;
    height: 28px;
    font-size: 14px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${R} .${c.durationInput}:disabled,
${R} .${c.durationUnit}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .${c.durationClear} {
    position: absolute;
    inset-inline-end: 4px;
    top: 50%;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    transition: background-color var(--psp-transition-fast), color var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.durationClear}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.durationClear}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -1px;
}
${R} .${c.durationClear}:disabled {
    opacity: .38;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${R} .${c.durationClear} svg {
    width: 10px;
    height: 10px;
    fill: currentColor;
}
${R} .${c.durationHint} {
    font-size: 12px;
    line-height: 18px;
    color: var(--b3-theme-on-surface-light);
    font-variant-numeric: tabular-nums;
}

/* 快捷预设芯片组（duration / date-range / schedule / spacing 统一 28px 高度与 6px 圆角） */
${R} .${c.durationPresets},
${R} .${c.dateRangePresets},
${R} .${c.schedulePresets},
${R} .${c.spacingPresets} {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}
${R} .${c.durationPreset},
${R} .${c.dateRangePreset},
${R} .${c.schedulePreset},
${R} .${c.spacingPreset} {
    display: inline-flex;
    align-items: center;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
    font-family: inherit;
    font-size: 12px;
    line-height: 18px;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), border-color var(--psp-transition-fast), color var(--psp-transition-fast), opacity var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.durationPreset}:hover:not(:disabled):not(.${c.durationPresetActive}),
    ${R} .${c.dateRangePreset}:hover:not(:disabled):not(.${c.dateRangePresetActive}),
    ${R} .${c.schedulePreset}:hover:not(:disabled):not(.${c.schedulePresetActive}),
    ${R} .${c.spacingPreset}:hover:not(:disabled):not(.${c.spacingPresetActive}) {
        background-color: var(--b3-list-hover);
        border-color: var(--b3-field-hover-border-color, var(--b3-border-color));
    }
    ${R} .${c.durationPreset}.${c.durationPresetActive}:hover:not(:disabled),
    ${R} .${c.dateRangePreset}.${c.dateRangePresetActive}:hover:not(:disabled),
    ${R} .${c.schedulePreset}.${c.schedulePresetActive}:hover:not(:disabled),
    ${R} .${c.spacingPreset}.${c.spacingPresetActive}:hover:not(:disabled) {
        opacity: .9;
    }
}
${R} .${c.durationPreset}.${c.durationPresetActive},
${R} .${c.dateRangePreset}.${c.dateRangePresetActive},
${R} .${c.schedulePreset}.${c.schedulePresetActive},
${R} .${c.spacingPreset}.${c.spacingPresetActive} {
    background-color: var(--b3-theme-primary-lightest);
    border-color: var(--b3-theme-primary);
    color: var(--b3-theme-primary);
}
${R} .${c.durationPreset}:focus-visible,
${R} .${c.dateRangePreset}:focus-visible,
${R} .${c.schedulePreset}:focus-visible,
${R} .${c.spacingPreset}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.durationPreset}:disabled,
${R} .${c.dateRangePreset}:disabled,
${R} .${c.schedulePreset}:disabled,
${R} .${c.spacingPreset}:disabled {
    opacity: .48;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    border-color: var(--b3-border-color);
    cursor: default;
}
${R} .${c.durationPreset}.${c.durationPresetActive}:disabled,
${R} .${c.dateRangePreset}.${c.dateRangePresetActive}:disabled,
${R} .${c.schedulePreset}.${c.schedulePresetActive}:disabled,
${R} .${c.spacingPreset}.${c.spacingPresetActive}:disabled {
    opacity: .6;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface-lighter, var(--b3-list-hover));
    border-color: var(--b3-border-color);
    cursor: default;
}

/* 日期 / 时间区间选择器 (date-range) */
${R} .${c.dateRange} {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}
${R} .config-item:not(.${c.unavailable}) .${c.dateRange}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.dateRangeRow}:not(.${c.dateRangeBlock}) > .${c.dateRange} {
    flex: 0 1 auto;
    max-width: 100%;
}
${R} .${c.dateRangeBlock} > .${c.dateRange} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.dateRangeMain} {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
${R} .${c.dateRangeInputs} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex-wrap: nowrap;
}
${R} .config-item .${c.dateRangeTrigger} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: auto;
    height: 28px;
    min-width: 118px;
    padding: 4px 8px;
    font-size: 14px;
    line-height: 20px;
    text-align: start;
    cursor: pointer;
    box-sizing: border-box;
    border-radius: var(--b3-border-radius, 6px);
    transition: border-color var(--psp-transition-fast), box-shadow var(--psp-transition-fast), background-color var(--psp-transition-fast), opacity var(--psp-transition-fast);
}
${R} .${c.dateRangeTrigger}:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 1px var(--b3-theme-primary), 0 0 0 3px var(--b3-theme-primary-lightest);
}
${R} .${c.dateRangeTrigger}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .${c.dateRangeSep} {
    flex: 0 0 auto;
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
    user-select: none;
}
${R} .${c.dateRangeClear} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-surface);
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), color var(--psp-transition-fast), border-color var(--psp-transition-fast), transform var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.dateRangeClear}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.dateRangeClear}:active:not(:disabled) {
    background-color: var(--b3-theme-surface-lighter);
    transform: scale(.92);
}
${R} .${c.dateRangeClear}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.dateRangeClear}:disabled {
    opacity: .4;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${R} .${c.dateRangeClear} svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
}

/* 轻量周期 / 定时选择器 (schedule) */
${R} .${c.schedule} {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    min-width: 0;
    margin-top: 8px;
    padding: 10px 12px;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-surface);
    box-sizing: border-box;
}
${R} .config-item:not(.${c.unavailable}) .${c.schedule}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.schedule}[data-psp-schedule-paused="1"] .${c.scheduleBody} {
    opacity: .55;
}
${R} .${c.scheduleTop} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    min-width: 0;
}
${R} .${c.scheduleEnable} {
    display: inline-flex;
    align-items: center;
    flex: 0 0 auto;
    height: 28px;
}
${R} .${c.scheduleEnable} > .b3-switch {
    margin-inline-start: 0;
}
${R} .${c.scheduleMode} {
    flex: 0 1 auto;
    margin-top: 0;
    max-width: 100%;
}
${R} .${c.scheduleBody} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    min-width: 0;
    transition: opacity var(--psp-transition-fast);
}
${R} .${c.scheduleField} {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
}
${R} .${c.scheduleLabel} {
    font-size: 12px;
    line-height: 18px;
    color: var(--b3-theme-on-surface-light);
    flex: 0 0 auto;
}
${R} .${c.scheduleIntervalInput} {
    width: 72px;
    height: 28px;
    font-size: 14px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    font-variant-numeric: tabular-nums;
    box-sizing: border-box;
}
${R} .config-item .${c.scheduleIntervalUnit},
${R} .config-item .${c.scheduleMonthDay} {
    width: auto;
    min-width: 76px;
    height: 28px;
    font-size: 14px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${R} .${c.scheduleIntervalInput}:disabled,
${R} .${c.scheduleIntervalUnit}:disabled,
${R} .${c.scheduleMonthDay}:disabled,
${R} .${c.scheduleCronInput}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .config-item .${c.scheduleTimeTrigger} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: auto;
    height: 28px;
    min-width: 96px;
    padding: 4px 10px;
    font-size: 14px;
    line-height: 20px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    box-sizing: border-box;
    border-radius: var(--b3-border-radius, 6px);
    transition: border-color var(--psp-transition-fast), box-shadow var(--psp-transition-fast), background-color var(--psp-transition-fast), opacity var(--psp-transition-fast);
}
${R} .${c.scheduleTimeTrigger}:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 1px var(--b3-theme-primary), 0 0 0 3px var(--b3-theme-primary-lightest);
}
${R} .${c.scheduleTimeTrigger}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .${c.scheduleWeekdays} {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
}
${R} .${c.scheduleWeekday} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    height: 28px;
    padding: 0 6px;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
    font-family: inherit;
    font-size: 12px;
    line-height: 18px;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), border-color var(--psp-transition-fast), color var(--psp-transition-fast), opacity var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.scheduleWeekday}:hover:not(:disabled):not(.${c.scheduleWeekdayActive}) {
        background-color: var(--b3-list-hover);
        border-color: var(--b3-field-hover-border-color, var(--b3-border-color));
    }
    ${R} .${c.scheduleWeekday}.${c.scheduleWeekdayActive}:hover:not(:disabled) {
        background-color: var(--b3-theme-primary);
        border-color: var(--b3-theme-primary);
        color: var(--b3-theme-on-primary, #fff);
        opacity: .9;
    }
}
${R} .${c.scheduleWeekday}.${c.scheduleWeekdayActive} {
    background-color: var(--b3-theme-primary);
    border-color: var(--b3-theme-primary);
    color: var(--b3-theme-on-primary, #fff);
}
${R} .${c.scheduleWeekday}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.scheduleWeekday}:disabled {
    opacity: .48;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    border-color: var(--b3-border-color);
    cursor: default;
}
${R} .${c.scheduleWeekday}.${c.scheduleWeekdayActive}:disabled {
    opacity: .6;
    background-color: var(--b3-theme-surface-lighter, var(--b3-list-hover));
    border-color: var(--b3-border-color);
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${R} .${c.scheduleCronInput} {
    width: var(--psp-control-width, 200px);
    max-width: 100%;
    height: 28px;
    font-size: 14px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${R} .${c.schedulePreview} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    min-width: 0;
    max-width: 100%;
    padding-top: 8px;
    border-top: 1px solid var(--b3-border-color);
    font-size: 12px;
    line-height: 18px;
}
${R} .${c.scheduleCronCode} {
    flex: 0 0 auto;
    padding: 2px 6px;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-theme-background);
    border: 1px solid var(--b3-border-color);
    font-family: var(--b3-font-family-code);
    font-size: 12px;
    color: var(--b3-theme-on-surface);
    white-space: nowrap;
}
${R} .${c.scheduleNextRuns} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    min-width: 0;
    max-width: 100%;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.scheduleNextRun} {
    padding: 2px 6px;
    border-radius: var(--b3-border-radius, 6px);
    background-color: var(--b3-theme-background);
    border: 1px solid var(--b3-border-color);
    color: var(--b3-theme-on-surface);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

/* 四向间距盒子 (spacing) */
${R} .${c.spacing} {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    margin-top: 8px;
    box-sizing: border-box;
}
${R} .config-item:not(.${c.unavailable}) .${c.spacing}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.spacing}.${c.spacingInline} > .${c.spacingGrid} {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 8px;
}
${R} .${c.spacing}.${c.spacingBox} > .${c.spacingGrid} {
    display: grid;
    grid-template-columns: repeat(3, minmax(72px, 110px));
    grid-template-rows: auto auto auto;
    gap: 8px;
    align-items: center;
    justify-items: center;
    padding: 10px 12px;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-surface);
    width: fit-content;
    max-width: 100%;
    box-sizing: border-box;
}
${R} .${c.spacing}.${c.spacingBox} .${c.spacingCellTop} { grid-column: 2; grid-row: 1; }
${R} .${c.spacing}.${c.spacingBox} .${c.spacingCellLeft} { grid-column: 1; grid-row: 2; }
${R} .${c.spacing}.${c.spacingBox} .${c.spacingCellCenter} {
    grid-column: 2;
    grid-row: 2;
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
${R} .${c.spacing}.${c.spacingBox} .${c.spacingCellRight} { grid-column: 3; grid-row: 2; }
${R} .${c.spacing}.${c.spacingBox} .${c.spacingCellBottom} { grid-column: 2; grid-row: 3; }
${R} .${c.spacingCell} {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 68px;
    width: 78px;
}
${R} .${c.spacingSideLabel} {
    font-size: 12px;
    line-height: 16px;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.spacingInput} {
    width: 100%;
    height: 28px;
    font-size: 14px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    font-variant-numeric: tabular-nums;
    text-align: center;
    box-sizing: border-box;
}
${R} .${c.spacingInput}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .${c.spacingLinkBtn} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), border-color var(--psp-transition-fast), color var(--psp-transition-fast), transform var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.spacingLinkBtn}:hover:not(:disabled):not(.${c.spacingLinkBtnActive}) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.spacingLinkBtn}:active:not(:disabled) {
    transform: scale(.92);
}
${R} .${c.spacingLinkBtn}.${c.spacingLinkBtnActive} {
    background-color: var(--b3-theme-primary-lightest);
    border-color: var(--b3-theme-primary);
    color: var(--b3-theme-primary);
}
${R} .${c.spacingLinkBtn}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.spacingLinkBtn}:disabled {
    opacity: .45;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    border-color: var(--b3-border-color);
    cursor: default;
}
${R} .${c.spacingLinkBtn} svg {
    width: 14px;
    height: 14px;
}
${R} .${c.spacingUnit} {
    flex: 0 0 auto;
    height: 28px;
    line-height: 28px;
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
    box-sizing: border-box;
}
${R} .config-item select.${c.spacingUnit} {
    width: auto;
    min-width: 60px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    color: var(--b3-theme-on-background);
}
${R} select.${c.spacingUnit}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .${c.spacingFooter} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
}
${R} .${c.spacingReset} {
    height: 28px;
    min-height: 28px;
    padding: 0 10px;
    font-size: 12px;
    line-height: 18px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${R} .${c.spacingReset}:disabled {
    opacity: .45;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}

/* 多选框组与大列表开关筛选 (checkbox-group) */
${R} .${c.checkboxGroup} {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
}
${R} .${c.checkboxGroupBlock} > .${c.checkboxGroup} {
    width: 100%;
    margin-top: 8px;
}
${R} .${c.checkboxGroupRow}:not(.${c.checkboxGroupBlock}) > .${c.checkboxGroup} {
    flex: 0 1 360px;
    max-width: 65%;
}
${R} .config-item:not(.${c.unavailable}) .${c.checkboxGroup}[aria-disabled="true"],
${R} .config-item:not(.${c.unavailable}) .${c.sortableList}[aria-disabled="true"],
${R} .config-item:not(.${c.unavailable}) .${c.objectList}[aria-disabled="true"] {
    opacity: .6;
}
${R} .${c.checkboxGroupToolbar},
${R} .${c.sortableListToolbar},
${R} .${c.objectListToolbar} {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
}
${R} .${c.checkboxGroupSearch},
${R} .${c.sortableListSearch},
${R} .${c.objectListSearch} {
    display: flex;
    flex: 1 1 180px;
    min-width: 140px;
}
${R} .${c.checkboxGroupSearchInput},
${R} .${c.sortableListSearchInput},
${R} .${c.objectListSearchInput} {
    width: 100%;
    height: 28px;
    font-size: 14px;
    line-height: 20px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${R} .${c.checkboxGroupSearchInput}:disabled,
${R} .${c.sortableListSearchInput}:disabled,
${R} .${c.objectListSearchInput}:disabled {
    opacity: .55;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    cursor: default;
}
${R} .${c.checkboxGroupSearchClear},
${R} .${c.sortableListSearchClear},
${R} .${c.objectListSearchClear} {
    position: absolute;
    inset-inline-end: 4px;
    top: 50%;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    transition: background-color var(--psp-transition-fast), color var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.checkboxGroupSearchClear}:hover:not(:disabled),
    ${R} .${c.sortableListSearchClear}:hover:not(:disabled),
    ${R} .${c.objectListSearchClear}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.checkboxGroupSearchClear}:focus-visible,
${R} .${c.sortableListSearchClear}:focus-visible,
${R} .${c.objectListSearchClear}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -1px;
}
${R} .${c.checkboxGroupSearchClear} svg,
${R} .${c.sortableListSearchClear} svg,
${R} .${c.objectListSearchClear} svg {
    width: 10px;
    height: 10px;
    fill: currentColor;
}
${R} .${c.checkboxGroupActions},
${R} .${c.sortableListActions} {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
}
${R} .${c.checkboxGroupActionBtn} {
    display: inline-flex;
    align-items: center;
    height: 28px;
    padding: 0 10px;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-on-background);
    font-family: inherit;
    font-size: 12px;
    line-height: 18px;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), border-color var(--psp-transition-fast), color var(--psp-transition-fast), opacity var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.checkboxGroupActionBtn}:hover:not(:disabled):not(.${c.checkboxGroupActionBtnActive}) {
        background-color: var(--b3-list-hover);
        border-color: var(--b3-field-hover-border-color, var(--b3-border-color));
    }
}
${R} .${c.checkboxGroupActionBtn}.${c.checkboxGroupActionBtnActive} {
    background-color: var(--b3-theme-primary-lightest);
    border-color: var(--b3-theme-primary);
    color: var(--b3-theme-primary);
}
${R} .${c.checkboxGroupActionBtn}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.checkboxGroupActionBtn}:disabled {
    opacity: .45;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    border-color: var(--b3-border-color);
    cursor: default;
}
${R} .${c.checkboxGroupMeta} {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    line-height: 18px;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.checkboxGroupCount},
${R} .${c.sortableListCount},
${R} .${c.objectListCount} {
    font-size: 12px;
    line-height: 18px;
    color: var(--b3-theme-on-surface-light);
    font-variant-numeric: tabular-nums;
}
${R} .${c.checkboxGroupScroll},
${R} .${c.sortableListScroll},
${R} .${c.objectListScroll} {
    overflow-y: auto;
    overscroll-behavior: contain;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-surface);
    padding: 4px;
    box-sizing: border-box;
}
${R} .${c.sortableListScroll},
${R} .${c.objectListScroll} {
    padding: 0;
}
${R} .${c.checkboxGroupItems} {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupHorizontal} {
    flex-direction: row;
    flex-wrap: wrap;
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupGrid} {
    display: grid;
    grid-template-columns: repeat(var(--psp-cbgroup-cols, 2), minmax(0, 1fr));
    gap: 8px;
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupList} {
    gap: 2px;
}
${R} .${c.checkboxGroupOption} {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    margin: 0;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-surface);
    color: var(--b3-theme-on-background);
    font: inherit;
    text-align: start;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), border-color var(--psp-transition-fast), box-shadow var(--psp-transition-fast), opacity var(--psp-transition-fast);
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupCard} .${c.checkboxGroupOption} {
    align-items: flex-start;
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupHorizontal} .${c.checkboxGroupOption} {
    width: auto;
    flex: 1 1 140px;
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupList} .${c.checkboxGroupOption} {
    padding: 7px 10px;
    border-color: transparent;
    background-color: transparent;
    border-radius: var(--b3-border-radius, 6px);
}
@media (hover: hover) {
    ${R} .${c.checkboxGroup}:not([aria-disabled="true"]) .${c.checkboxGroupItems}.${c.checkboxGroupCard} .${c.checkboxGroupOption}:hover:not(.${c.checkboxGroupOptionDisabled}):not(:disabled) {
        border-color: color-mix(in srgb, var(--b3-theme-primary) 55%, var(--b3-border-color));
        background-color: color-mix(in srgb, var(--b3-theme-primary) 4%, var(--b3-theme-surface));
    }
    ${R} .${c.checkboxGroup}:not([aria-disabled="true"]) .${c.checkboxGroupItems}.${c.checkboxGroupList} .${c.checkboxGroupOption}:hover:not(.${c.checkboxGroupOptionDisabled}):not(:disabled) {
        border-color: transparent;
        background-color: var(--b3-list-hover);
    }
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupCard} .${c.checkboxGroupOption}.${c.checkboxGroupOptionActive} {
    border-color: var(--b3-theme-primary);
    background-color: color-mix(in srgb, var(--b3-theme-primary) 8%, var(--b3-theme-surface));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--b3-theme-primary) 35%, transparent);
}
${R} .${c.checkboxGroupOption}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -1px;
}
${R} .${c.checkboxGroupOption}.${c.checkboxGroupOptionDisabled},
${R} .${c.checkboxGroupOption}:disabled {
    opacity: .5;
    color: var(--b3-theme-on-surface-light);
    background-color: var(--b3-theme-surface);
    border-color: var(--b3-border-color);
    box-shadow: none;
    cursor: default;
}
${R} .${c.checkboxGroupOption}.${c.checkboxGroupOptionDisabled} .${c.checkboxGroupLabel},
${R} .${c.checkboxGroupOption}:disabled .${c.checkboxGroupLabel} {
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.checkboxGroupOption}.${c.checkboxGroupOptionDisabled} .${c.checkboxGroupIndicator},
${R} .${c.checkboxGroupOption}:disabled .${c.checkboxGroupIndicator} {
    border-color: var(--b3-border-color);
    background-color: var(--b3-theme-surface-lighter, var(--b3-list-hover));
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.checkboxGroupIndicator} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    margin-top: 2px;
    border-radius: var(--b3-border-radius-s, 4px);
    border: 1.5px solid var(--b3-theme-on-surface-light, var(--b3-border-color));
    background-color: var(--b3-theme-background);
    color: var(--b3-theme-on-primary, #fff);
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), border-color var(--psp-transition-fast), transform var(--psp-transition-fast);
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupList} .${c.checkboxGroupIndicator} {
    margin-top: 0;
}
${R} .${c.checkboxGroupOptionActive}:not(.${c.checkboxGroupOptionDisabled}):not(:disabled) .${c.checkboxGroupIndicator},
${R} .${c.sortableListCheck}[aria-checked="true"]:not(:disabled) .${c.checkboxGroupIndicator} {
    border-color: var(--b3-theme-primary);
    background-color: var(--b3-theme-primary);
}
${R} .${c.checkboxGroupIndicator} svg {
    width: 12px;
    height: 12px;
}
${R} .${c.checkboxGroupSwitch} {
    flex: 0 0 auto;
    margin-inline-start: auto;
}
${R} .${c.checkboxGroupBody} {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
${R} .${c.checkboxGroupHeader} {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex-wrap: wrap;
}
${R} .${c.checkboxGroupIcon},
${R} .${c.sortableListIcon},
${R} .${c.objectListIcon} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    line-height: 1;
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.checkboxGroupIcon} svg,
${R} .${c.sortableListIcon} svg,
${R} .${c.objectListIcon} svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
    flex: 0 0 auto;
}
${R} .${c.checkboxGroupIcon} img,
${R} .${c.sortableListIcon} img,
${R} .${c.objectListIcon} img {
    width: 14px;
    height: 14px;
    object-fit: contain;
}
${R} .${c.checkboxGroupLabel},
${R} .${c.sortableListLabel},
${R} .${c.objectListTitle} {
    font-size: 14px;
    line-height: 20px;
    color: var(--b3-theme-on-background);
    word-break: break-word;
}
${R} .${c.checkboxGroupItems}.${c.checkboxGroupCard} .${c.checkboxGroupLabel} {
    font-weight: 500;
}
${R} .${c.checkboxGroupDesc},
${R} .${c.sortableListDesc},
${R} .${c.objectListSubtitle} {
    font-size: 12px;
    line-height: 1.45;
    color: var(--b3-theme-on-surface-light);
    word-break: break-word;
}
${R} .${c.checkboxGroupTrailing} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-inline-start: auto;
}
${R} .${c.checkboxGroupCode},
${R} .${c.sortableListCode} {
    font-family: var(--b3-font-family-code);
    font-size: 12px;
    line-height: 18px;
    color: var(--b3-theme-on-surface-light);
    padding: 0 5px;
    border-radius: var(--b3-border-radius-s, 4px);
    background-color: var(--b3-theme-background);
    border: 1px solid var(--b3-border-color);
}
${R} .${c.checkboxGroupItemCount} {
    font-size: 12px;
    line-height: 18px;
    color: var(--b3-theme-on-surface-light);
    font-variant-numeric: tabular-nums;
    min-width: 28px;
    text-align: end;
}
${R} .${c.checkboxGroupEmpty},
${R} .${c.sortableListEmpty},
${R} .${c.objectListEmpty} {
    padding: 16px 12px;
    text-align: center;
    font-size: 14px;
    line-height: 20px;
    color: var(--b3-theme-on-surface-light);
}

/* 可排序勾选列表 (sortable-list) & 结构化对象列表 (object-list) */
${R} .${c.sortableList},
${R} .${c.objectList} {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    margin-top: 8px;
    box-sizing: border-box;
}
${R} .${c.sortableListItems},
${R} .${c.objectListItems} {
    display: flex;
    flex-direction: column;
    border-radius: var(--b3-border-radius, 6px);
    border: 1px solid var(--b3-border-color);
    background-color: var(--b3-theme-surface);
    overflow: hidden;
}
${R} .${c.sortableListScroll} > .${c.sortableListItems},
${R} .${c.objectListScroll} > .${c.objectListItems} {
    border: none;
    border-radius: 0;
}
${R} .${c.sortableListItem},
${R} .${c.objectListItem} {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--b3-border-color);
    transition: background-color var(--psp-transition-fast), opacity var(--psp-transition-fast);
    box-sizing: border-box;
}
${R} .${c.sortableListCompact} .${c.sortableListItem} {
    padding: 5px 8px;
}
${R} .${c.sortableListItem}:last-child,
${R} .${c.objectListItem}:last-child {
    border-bottom: none;
}
@media (hover: hover) {
    ${R} .${c.sortableListItem}:hover,
    ${R} .${c.objectListItem}:hover {
        background-color: var(--psp-row-hover-bg);
    }
}
${R} .${c.sortableListItemDisabled} .${c.sortableListMain},
${R} .${c.objectListItemDisabled} .${c.objectListMain} {
    opacity: .55;
}
${R} .${c.sortableListItemDragging},
${R} .${c.objectListItemDragging} {
    opacity: .45;
}
${R} .${c.sortableListItemDragOver},
${R} .${c.objectListItemDragOver} {
    box-shadow: inset 0 2px 0 0 var(--b3-theme-primary);
    background-color: var(--b3-theme-primary-lightest);
}
${R} .${c.sortableListHandle},
${R} .${c.objectListHandle} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 24px;
    color: var(--b3-theme-on-surface-light);
    cursor: grab;
    user-select: none;
}
${R} .${c.sortableListHandle}:active,
${R} .${c.objectListHandle}:active {
    cursor: grabbing;
}
${R} .${c.sortableListHandle} svg,
${R} .${c.objectListHandle} svg {
    width: 14px;
    height: 14px;
}
${R} .${c.sortableListCheck} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px;
    border: none;
    background: transparent;
    cursor: pointer;
    border-radius: var(--b3-border-radius, 6px);
}
${R} .${c.sortableListCheck}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
}
${R} .${c.sortableListCheck}:disabled {
    opacity: .48;
    cursor: default;
}
${R} .${c.sortableListCheck}:disabled .${c.checkboxGroupIndicator} {
    border-color: var(--b3-border-color);
    background-color: var(--b3-theme-surface-lighter, var(--b3-list-hover));
    color: var(--b3-theme-on-surface-light);
}
${R} .${c.sortableListToggle},
${R} .${c.objectListToggle} {
    flex: 0 0 auto;
    margin-inline-start: 0;
}
/* 锁定/禁用态原生开关统一明确灰显，暗示不可点击 */
${R} .${c.sortableListToggle}:disabled,
${R} .${c.objectListToggle}:disabled,
${R} .${c.checkboxGroupSwitch}:disabled,
${R} .${c.scheduleEnable} > .b3-switch:disabled {
    opacity: .45;
    filter: grayscale(.85);
    cursor: default;
}
${R} .${c.sortableListMain},
${R} .${c.objectListMain} {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
${R} .${c.sortableListHeader},
${R} .${c.objectListHeader} {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex-wrap: wrap;
}
${R} .${c.sortableListControls},
${R} .${c.objectListItemActions} {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 2px;
}
${R} .${c.sortableListBtn},
${R} .${c.objectListBtn} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    margin: 0;
    border: 0;
    border-radius: var(--b3-border-radius, 6px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color var(--psp-transition-fast), color var(--psp-transition-fast), transform var(--psp-transition-fast);
}
@media (hover: hover) {
    ${R} .${c.sortableListBtn}:hover:not(:disabled),
    ${R} .${c.objectListBtn}:hover:not(:disabled) {
        background-color: var(--b3-list-hover);
        color: var(--b3-theme-on-background);
    }
}
${R} .${c.sortableListBtn}:active:not(:disabled),
${R} .${c.objectListBtn}:active:not(:disabled) {
    background-color: var(--b3-theme-surface-lighter);
    transform: scale(.92);
}
${R} .${c.sortableListBtn}:focus-visible,
${R} .${c.objectListBtn}:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: -1px;
}
${R} .${c.sortableListBtn}:disabled,
${R} .${c.objectListBtn}:disabled {
    opacity: .38;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${R} .${c.sortableListBtn} svg,
${R} .${c.objectListBtn} svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
}
${R} .${c.objectListFooter} {
    display: flex;
    align-items: center;
    gap: 8px;
}
${R} .${c.objectListFooter} > .b3-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    min-height: 28px;
    padding: 0 12px;
    font-size: 14px;
    border-radius: var(--b3-border-radius, 6px);
}
${R} .${c.objectListFooter} > .b3-button:disabled {
    opacity: .45;
    color: var(--b3-theme-on-surface-light);
    cursor: default;
}
${R} .${c.objectListFooter} > .b3-button svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
}

/* object-list 弹窗 / 移动端抽屉内表单样式（作用域限定在 ${P}） */
${P} .${c.objectModalForm} {
    display: flex;
    flex-direction: column;
    gap: 12px;
}
${P} .${c.objectModalGrid} {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
}
${P} .${c.objectModalField} {
    grid-column: span 2;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
}
${P} .${c.objectModalField}.${c.objectModalFieldHalf} {
    grid-column: span 1;
}
${P} .${c.objectModalLabel} {
    font-size: 14px;
    font-weight: 500;
    line-height: 20px;
    color: var(--b3-theme-on-background);
}
${P} .${c.objectModalReq} {
    color: var(--b3-theme-error, #e05252);
    margin-inline-start: 2px;
}
${P} .${c.objectModalDesc} {
    font-size: 12px;
    line-height: 1.4;
    color: var(--b3-theme-on-surface-light);
}
${P} .${c.objectModalError} {
    font-size: 12px;
    line-height: 1.4;
    color: var(--b3-theme-error, #e05252);
}
${P} .${c.objectModalForm} input.b3-text-field,
${P} .${c.objectModalForm} select.b3-select,
${P} .${c.objectModalForm} .b3-button {
    height: 28px;
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${P} .${c.objectModalForm} textarea.b3-text-field {
    border-radius: var(--b3-border-radius, 6px);
    box-sizing: border-box;
}
${P} .${c.objectModalForm} .${c.date} {
    position: relative;
    display: inline-flex;
    align-items: center;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
}
${P} .${c.objectModalForm} .${c.dateTrigger} {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    min-width: 0;
    height: 28px;
    padding: 4px 8px;
    border-radius: var(--b3-border-radius, 6px);
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    text-align: start;
    cursor: pointer;
    box-sizing: border-box;
}
${P} .${c.objectModalForm} .${c.date}:has(> .${c.dateClear}:not(.fn__none)) > .${c.dateTrigger}.${c.inputHasClear} {
    padding-inline-end: 28px;
}
${P} .${c.objectModalForm} .${c.dateIcon} {
    width: 14px;
    height: 14px;
    flex: 0 0 auto;
    fill: currentColor;
    color: var(--b3-theme-on-surface-light);
}
${P} .${c.objectModalForm} .${c.dateValue} {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
${P} .${c.objectModalForm} .${c.datePlaceholder} {
    color: var(--b3-theme-on-surface-light);
}
${P} .${c.objectModalForm} .${c.dateClear} {
    position: absolute;
    inset-inline-end: 4px;
    top: 50%;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: none;
    border-radius: var(--b3-border-radius-s, 4px);
    background: transparent;
    color: var(--b3-theme-on-surface-light);
    cursor: pointer;
}
${P} .${c.objectModalForm} .${c.dateClear} svg {
    width: 10px;
    height: 10px;
    fill: currentColor;
}
${P} .${c.objectModalForm} [data-psp-om-color-trigger] {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 28px;
    padding: 4px;
    border-radius: var(--b3-border-radius, 6px);
    cursor: pointer;
    box-sizing: border-box;
}
${P} .${c.objectModalForm} [data-psp-om-color-trigger] .${c.colorSwatch} {
    width: 18px;
    height: 18px;
    border-radius: var(--b3-border-radius-s, 4px);
    border: 1px solid var(--b3-border-color);
    box-sizing: border-box;
}
${P} .${c.objectModalForm} :disabled {
    opacity: .5;
    cursor: default;
}

/* 窄屏断点响应 */
@media (max-width: ${narrowBreakpoint}px) {
    .b3-dialog__body ${R} .config-items > .${c.durationBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.dateRangeBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.scheduleRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.spacingRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.checkboxGroupBlock}::after,
    .b3-dialog__body ${R} .config-items > .${c.sortableListRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.objectListRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.alertRow}::after,
    .b3-dialog__body ${R} .config-items > .${c.note}.${c.noteToned}::after {
        top: 22px;
    }
    ${R} .${c.durationRow}:not(.${c.durationBlock}),
    ${R} .${c.dateRangeRow}:not(.${c.dateRangeBlock}),
    ${R} .${c.checkboxGroupRow}:not(.${c.checkboxGroupBlock}) {
        flex-direction: column;
        align-items: stretch;
    }
    ${R} .${c.durationRow}:not(.${c.durationBlock}) > .${c.duration},
    ${R} .${c.dateRangeRow}:not(.${c.dateRangeBlock}) > .${c.dateRange},
    ${R} .${c.checkboxGroupRow}:not(.${c.checkboxGroupBlock}) > .${c.checkboxGroup} {
        width: 100%;
        max-width: 100%;
        margin-top: 8px;
    }
    ${R} .${c.dateRangeInputs} {
        flex-wrap: wrap;
        width: 100%;
    }
    ${R} .config-item .${c.dateRangeTrigger} {
        flex: 1 1 108px;
        min-width: 108px;
    }
    ${R} .${c.checkboxGroupItems}.${c.checkboxGroupGrid} {
        grid-template-columns: 1fr;
    }
    ${P} .${c.objectModalField}.${c.objectModalFieldHalf} {
        grid-column: span 2;
    }
}

/* 减少动态效果适配 */
@media (prefers-reduced-motion: reduce) {
    ${R} .${c.variableChip},
    ${R} .${c.variablesMore},
    ${R} .${c.alertClose},
    ${R} .${c.durationClear},
    ${R} .${c.durationPreset},
    ${R} .${c.dateRangeTrigger},
    ${R} .${c.dateRangeClear},
    ${R} .${c.dateRangePreset},
    ${R} .${c.scheduleBody},
    ${R} .${c.scheduleTimeTrigger},
    ${R} .${c.scheduleWeekday},
    ${R} .${c.schedulePreset},
    ${R} .${c.spacingLinkBtn},
    ${R} .${c.spacingPreset},
    ${R} .${c.checkboxGroupSearchClear},
    ${R} .${c.sortableListSearchClear},
    ${R} .${c.objectListSearchClear},
    ${R} .${c.checkboxGroupActionBtn},
    ${R} .${c.checkboxGroupOption},
    ${R} .${c.checkboxGroupIndicator},
    ${R} .${c.sortableListItem},
    ${R} .${c.sortableListBtn},
    ${R} .${c.objectListItem},
    ${R} .${c.objectListBtn} {
        transition: none !important;
        animation: none !important;
    }
}
`;
