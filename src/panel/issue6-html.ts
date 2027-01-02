/**
 * Issue #6 新增与增量增强控件的思源原生风格 HTML 构造器。
 *
 * 严格保持零外部依赖、纯 HTML 转义（防 XSS）与独立设置窗口 `ownerDocument` 安全。
 */
import {
    convertDuration,
    formatDurationNumber,
    pickBestDurationUnit,
    resolveDurationPreset,
    resolveDurationUnits,
    type DurationField,
} from "../core/duration";
import {
    isDateRangeClearable,
    resolveDateRangePreset,
    sameDateRangeValue,
    type DateRangeField,
} from "../core/date-range";
import {
    isSortableListIdsFormat,
    resolveCheckboxBatchActions,
    resolveCheckboxGroupColumns,
    resolveObjectRecordBadge,
    resolveObjectRecordSubtitle,
    resolveObjectRecordTitle,
    resolveSortableListEntries,
    type CheckboxGroupField,
    type ObjectListField,
    type SortableListField,
} from "../core/list-controls";
import {escapeHtml, renderRichBlock, renderRichInline} from "../core/rich-text";
import {
    computeNextScheduleRuns,
    cronToSchedule,
    formatScheduleDate,
    isScheduleCronFormat,
    normalizeScheduleObject,
    resolveScheduleIntervalUnits,
    resolveScheduleModes,
    scheduleToCron,
    type ScheduleField,
} from "../core/schedule";
import {
    isSpacingUniform,
    resolveSpacingUnits,
    SPACING_SIDES,
    type SpacingField,
} from "../core/spacing";
import type {
    AlertVariant,
    CheckboxGroupOption,
    DateRangeValue,
    DurationUnit,
    ObjectListRecord,
    ScheduleMode,
    ScheduleValue,
    SortableListEntry,
    SortableListOption,
    SpacingSide,
    SpacingValue,
    StatusTone,
    TemplateVariableOption,
} from "../types";
import type {PanelClasses} from "./classes";
import {
    CHECK_ICON_SVG,
    iconGlyphHtml,
    mainHtml,
} from "./html";

const extraClass = (className?: string): string => (className ? ` ${escapeHtml(className)}` : "");
const childCls = (c: PanelClasses, isChild: boolean): string => (isChild ? ` ${c.child}` : "");

const renderSymbolOrEmoji = (icon: string | undefined, iconSvg: string | undefined, cls: string): string => {
    if (iconSvg) {
        return `<span class="${cls}" aria-hidden="true">${iconSvg}</span>`;
    }
    if (!icon) {
        return "";
    }
    return `<span class="${cls}" aria-hidden="true">${iconGlyphHtml(icon)}</span>`;
};

const TONE_DEFAULT_ICON: Readonly<Record<StatusTone, string>> = {
    neutral: "iconInfo",
    info: "iconInfo",
    success: "iconCheck",
    warning: "iconWarning",
    danger: "iconCloseRound",
};

const alertToneClass = (c: PanelClasses, tone: StatusTone): string => {
    switch (tone) {
        case "neutral":
            return c.alertToneNeutral;
        case "success":
            return c.alertToneSuccess;
        case "warning":
            return c.alertToneWarning;
        case "danger":
            return c.alertToneDanger;
        default:
            return c.alertToneInfo;
    }
};

export const noteToneClass = (c: PanelClasses, tone: StatusTone): string => {
    switch (tone) {
        case "neutral":
            return c.noteToneNeutral;
        case "success":
            return c.noteToneSuccess;
        case "warning":
            return c.noteToneWarning;
        case "danger":
            return c.noteToneDanger;
        default:
            return c.noteToneInfo;
    }
};

// ------------------------------------------------------------ 模板占位符芯片栏（text / textarea 增强）

export interface TemplateVariablesBarOptions {
    label?: string;
    insertMode?: "cursor" | "append" | "replace";
    maxVisible?: number;
    disabled?: boolean;
    insertLabelTemplate?: string;
    moreLabelTemplate?: string;
    lessLabel?: string;
    translate?: (key: string) => string;
}

export const templateVariablesBarHtml = (
    c: PanelClasses,
    encodedKey: string,
    variables: readonly TemplateVariableOption[] | undefined,
    options: TemplateVariablesBarOptions = {},
): string => {
    if (!variables || variables.length === 0) {
        return "";
    }
    const t = options.translate ?? ((s: string) => s);
    const escapedKey = escapeHtml(encodedKey);
    const mode = options.insertMode ?? "cursor";
    const maxVisible = typeof options.maxVisible === "number" && Number.isFinite(options.maxVisible) && options.maxVisible > 0 ?
        Math.floor(options.maxVisible) :
        0;
    const hasCollapse = maxVisible > 0 && variables.length > maxVisible;
    const disabledAttr = options.disabled ? " disabled" : "";

    const chips = variables.map((entry, idx) => {
        const token = typeof entry === "string" ? entry : entry.token;
        const label = typeof entry === "string" ? entry : (entry.label ? t(entry.label) : entry.token);
        const desc = typeof entry === "string" ? "" : (entry.description ? t(entry.description) : "");
        const insertTip = (options.insertLabelTemplate ?? "Insert {token}").replace(/\{token\}/g, token);
        const titleText = desc ? `${desc} (${token})` : insertTip;
        const hiddenCls = hasCollapse && idx >= maxVisible ? " fn__none" : "";
        return `<button class="${c.variableChip}${hiddenCls}" type="button" data-psp-var-insert="${escapedKey}" data-psp-var-token="${
            escapeHtml(token)
        }" data-psp-var-mode="${escapeHtml(mode)}"${hasCollapse && idx >= maxVisible ? ' data-psp-var-overflow="1"' : ""} title="${
            escapeHtml(titleText)
        }" aria-label="${escapeHtml(insertTip)}"${disabledAttr}>${escapeHtml(label)}</button>`;
    }).join("");

    const remaining = variables.length - maxVisible;
    const moreLabel = (options.moreLabelTemplate ?? "+{count} more").replace(/\{count\}/g, String(remaining));
    const lessLabel = options.lessLabel ?? "Show less";
    const moreBtn = hasCollapse ?
        `<button class="${c.variablesMore}" type="button" data-psp-var-toggle="${escapedKey}" data-psp-more-label="${
            escapeHtml(moreLabel)
        }" data-psp-less-label="${escapeHtml(lessLabel)}" aria-expanded="false"${disabledAttr}>${escapeHtml(moreLabel)}</button>` :
        "";

    const labelHtml = options.label ?
        `<span class="${c.variablesLabel}">${escapeHtml(t(options.label))}</span>` :
        "";

    return `<div class="${c.variablesBar}" data-psp-variables="${escapedKey}">
    ${labelHtml}
    <div class="${c.variablesList}">${chips}${moreBtn}</div>
</div>`;
};

// ------------------------------------------------------------ 独立语义提示条（alert）

export const alertRowHtml = (
    c: PanelClasses,
    key: string,
    options: {
        title?: string;
        bodyHtml: string;
        tone?: StatusTone;
        variant?: AlertVariant;
        icon?: string | false;
        iconSvg?: string;
        closable?: boolean;
        closeLabel?: string;
        actionsHtml?: string;
        actionsLayout?: "row" | "column";
        compact?: boolean;
        richText?: boolean;
        isChild?: boolean;
        className?: string;
    },
): string => {
    const tone: StatusTone = options.tone ?? "info";
    const variant: AlertVariant = options.variant ?? "subtle";
    const variantCls = variant === "outlined" ?
        c.alertOutlined :
        (variant === "left-accent" ? c.alertLeftAccent : c.alertSubtle);
    const compactCls = options.compact ? ` ${c.alertCompact}` : "";
    const iconName = options.icon === false ? "" : (options.icon || TONE_DEFAULT_ICON[tone]);
    const iconHtml = options.icon === false ?
        "" :
        renderSymbolOrEmoji(iconName, options.iconSvg, c.alertIcon);
    const titleHtml = options.title ? `<div class="${c.alertTitle}">${escapeHtml(options.title)}</div>` : "";
    const actionsHtml = options.actionsHtml ?
        `<div class="${c.alertActions}${options.actionsLayout === "column" ? "" : ` ${c.alertActionsRow}`}">${options.actionsHtml}</div>` :
        "";
    const closeHtml = options.closable ?
        `<button class="${c.alertClose}" type="button" data-psp-alert-close="${escapeHtml(key)}" aria-label="${
            escapeHtml(options.closeLabel ?? "Dismiss")
        }" title="${escapeHtml(options.closeLabel ?? "Dismiss")}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";

    return `<div class="b3-label config-item ${c.alertRow}${childCls(c, options.isChild !== false)}${extraClass(options.className)}" data-psp-row="${
        escapeHtml(key)
    }">
    <div class="${c.alert} ${variantCls} ${alertToneClass(c, tone)}${compactCls}" role="status" data-psp-alert="${escapeHtml(key)}">
        ${iconHtml}
        <div class="${c.alertBody}">
            ${titleHtml}
            <div class="${c.alertText}${options.richText !== false ? ` ${c.richText}` : ""}">${options.bodyHtml}</div>
            ${actionsHtml}
        </div>
        ${closeHtml}
    </div>
</div>`;
};

// ------------------------------------------------------------ 带单位换算的时长控件（duration）

export interface DurationLabels {
    unitLabel: (unit: DurationUnit) => string;
    clear: string;
}

export const durationControlHtml = (
    c: PanelClasses,
    encodedKey: string,
    storageValue: number,
    field: DurationField,
    labels: DurationLabels,
    options: {
        displayUnit?: DurationUnit;
        disabled?: boolean;
        error?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const storageUnit: DurationUnit = field.storageUnit ?? "ms";
    const units = resolveDurationUnits(field);
    const displayUnit = options.displayUnit && units.includes(options.displayUnit) ?
        options.displayUnit :
        pickBestDurationUnit(storageValue, field);
    const displayNumber = convertDuration(storageValue, storageUnit, displayUnit);
    const stepAttr = typeof field.step === "number" && Number.isFinite(field.step) && field.step > 0 ?
        String(field.step) :
        (field.allowDecimal === false ? "1" : "any");
    const disabledAttr = options.disabled ? " disabled" : "";
    const placeholderAttr = field.placeholder ? ` placeholder="${escapeHtml(options.translate(field.placeholder))}"` : "";
    const error = options.error?.trim() || "";

    const unitOptions = units.map((u) => {
        const text = field.unitLabels?.[u] ? options.translate(field.unitLabels[u]!) : labels.unitLabel(u);
        return `<option value="${u}"${u === displayUnit ? " selected" : ""}>${escapeHtml(text)}</option>`;
    }).join("");

    const clearBtn = field.clearable && !options.disabled ?
        `<button class="${c.durationClear}${storageValue === 0 ? " fn__none" : ""}" type="button" data-psp-duration-clear="${escapedKey}" aria-label="${
            escapeHtml(labels.clear)
        }" title="${escapeHtml(labels.clear)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";

    const hintHtml = field.showConvertedHint ?
        `<div class="${c.durationHint}" data-psp-duration-hint="${escapedKey}">= ${
            escapeHtml(formatDurationNumber(storageValue))
        } ${escapeHtml(field.unitLabels?.[storageUnit] ? options.translate(field.unitLabels[storageUnit]!) : labels.unitLabel(storageUnit))}</div>` :
        "";

    const presetsHtml = field.presets && field.presets.length > 0 ?
        `<div class="${c.durationPresets}">${
            field.presets.map((preset) => {
                const resolved = resolveDurationPreset(preset, storageUnit, (u) =>
                    field.unitLabels?.[u] ? options.translate(field.unitLabels[u]!) : labels.unitLabel(u)
                );
                const labelText = typeof preset === "object" && preset.label ?
                    options.translate(preset.label) :
                    resolved.label;
                const active = Math.abs(resolved.storageValue - storageValue) < 1e-6;
                return `<button class="${c.durationPreset}${active ? ` ${c.durationPresetActive}` : ""}" type="button" data-psp-duration-preset="${escapedKey}" data-psp-duration-value="${
                    resolved.storageValue
                }" data-psp-duration-unit="${resolved.displayUnit}" aria-pressed="${
                    active ? "true" : "false"
                }"${disabledAttr}>${escapeHtml(labelText)}</button>`;
            }).join("")
        }</div>` :
        "";

    return `<div class="${c.duration}${error ? ` ${c.inputGroupInvalid}` : ""}" data-psp-duration-wrap="${escapedKey}" data-psp-duration-storage="${storageValue}" data-psp-duration-unit="${displayUnit}"${
        options.disabled ? ' aria-disabled="true"' : ""
    }>
    <div class="${c.durationControl}">
        <div class="${c.inputInner} fn__flex-1">
            <input class="b3-text-field ${c.durationInput}${field.clearable && !options.disabled ? ` ${c.inputHasClear}` : ""}" type="number" inputmode="decimal" min="0" step="${
                escapeHtml(stepAttr)
            }" data-psp-duration-input="${escapedKey}" value="${escapeHtml(formatDurationNumber(displayNumber))}"${placeholderAttr}${
                error ? ' aria-invalid="true"' : ""
            }${disabledAttr}/>
            ${clearBtn}
        </div>
        <select class="b3-select ${c.durationUnit}" data-psp-duration-select="${escapedKey}" aria-label="Unit"${disabledAttr}>${unitOptions}</select>
    </div>
    ${hintHtml}
    ${presetsHtml}
    <div class="${c.fieldError}${error ? "" : " fn__none"}" data-psp-field-error="${escapedKey}" role="alert">${escapeHtml(error)}</div>
</div>`;
};

export const durationRowHtml = (
    c: PanelClasses,
    encodedKey: string,
    title: string,
    storageValue: number,
    field: DurationField,
    labels: DurationLabels,
    options: {
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        richText?: boolean;
        translate: (key: string) => string;
    },
): string => {
    const layout = field.layout ?? ((field.presets && field.presets.length > 0) || field.showConvertedHint ? "block" : "row");
    const isBlock = layout === "block";
    const control = durationControlHtml(c, encodedKey, storageValue, field, labels, {
        disabled: options.disabled,
        translate: options.translate,
    });
    if (isBlock) {
        return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.durationRow} ${c.durationBlock}${extraClass(field.className)}" data-psp-row="${
            escapeHtml(encodedKey)
        }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.durationRow}${extraClass(field.className)}" data-psp-row="${
        escapeHtml(encodedKey)
    }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

// ------------------------------------------------------------ 日期 / 时间区间选择器（date-range）

export interface DateRangeLabels {
    startPlaceholder: string;
    endPlaceholder: string;
    clear: string;
}

const formatDateTriggerDisplay = (
    value: string,
    mode: "date" | "time" | "datetime-local",
    bound: "start" | "end",
    formatValue?: (val: string, bound: "start" | "end") => string,
): string => {
    if (!value) {
        return "";
    }
    if (formatValue) {
        return formatValue(value, bound);
    }
    return mode === "datetime-local" ? value.replace("T", " ") : value;
};

export const dateRangeControlHtml = (
    c: PanelClasses,
    encodedKey: string,
    value: DateRangeValue,
    field: DateRangeField,
    labels: DateRangeLabels,
    options: {
        disabled?: boolean;
        error?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const mode = field.mode ?? "date";
    const showIcon = field.showIcon !== false;
    const iconName = mode === "time" ? "iconClock" : "iconCalendar";
    const iconHtml = showIcon ? `<svg class="${c.dateIcon}" aria-hidden="true"><use xlink:href="#${iconName}"></use></svg>` : "";
    const disabledAttr = options.disabled ? " disabled" : "";
    const startText = formatDateTriggerDisplay(value.start, mode, "start", field.formatValue);
    const endText = formatDateTriggerDisplay(value.end, mode, "end", field.formatValue);
    const startPh = field.startPlaceholder ? options.translate(field.startPlaceholder) : labels.startPlaceholder;
    const endPh = field.endPlaceholder ? options.translate(field.endPlaceholder) : labels.endPlaceholder;
    const sep = field.separator ?? "–";
    const clearable = isDateRangeClearable(field) && !options.disabled;
    const isEmpty = !value.start && !value.end;
    const error = options.error?.trim() || "";

    const clearBtn = clearable ?
        `<button class="${c.dateRangeClear}${isEmpty ? " fn__none" : ""}" type="button" data-psp-daterange-clear="${escapedKey}" aria-label="${
            escapeHtml(labels.clear)
        }" title="${escapeHtml(labels.clear)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
        "";

    const presetsHtml = field.presets && field.presets.length > 0 ?
        `<div class="${c.dateRangePresets}">${
            field.presets.map((preset, idx) => {
                const resolved = resolveDateRangePreset(preset);
                const active = sameDateRangeValue(resolved, value);
                return `<button class="${c.dateRangePreset}${active ? ` ${c.dateRangePresetActive}` : ""}" type="button" data-psp-daterange-preset="${escapedKey}" data-psp-preset-index="${idx}" aria-pressed="${
                    active ? "true" : "false"
                }"${disabledAttr}>${escapeHtml(options.translate(preset.label))}</button>`;
            }).join("")
        }</div>` :
        "";

    return `<div class="${c.dateRange}${error ? ` ${c.inputGroupInvalid}` : ""}" data-psp-daterange-wrap="${escapedKey}" data-psp-dr-start="${
        escapeHtml(value.start)
    }" data-psp-dr-end="${escapeHtml(value.end)}"${options.disabled ? ' aria-disabled="true"' : ""}>
    <div class="${c.dateRangeMain}">
        <div class="${c.dateRangeInputs}">
            <button class="b3-text-field ${c.dateTrigger} ${c.dateRangeTrigger}" type="button" data-psp-daterange-trigger="${escapedKey}" data-psp-dr-bound="start"${disabledAttr}>
                ${iconHtml}
                <span class="${c.dateValue}${startText ? "" : ` ${c.datePlaceholder}`}" data-psp-dr-display="start">${
                    escapeHtml(startText || startPh)
                }</span>
            </button>
            <span class="${c.dateRangeSep}" aria-hidden="true">${escapeHtml(sep)}</span>
            <button class="b3-text-field ${c.dateTrigger} ${c.dateRangeTrigger}" type="button" data-psp-daterange-trigger="${escapedKey}" data-psp-dr-bound="end"${disabledAttr}>
                ${iconHtml}
                <span class="${c.dateValue}${endText ? "" : ` ${c.datePlaceholder}`}" data-psp-dr-display="end">${
                    escapeHtml(endText || endPh)
                }</span>
            </button>
        </div>
        ${clearBtn}
    </div>
    ${presetsHtml}
    <div class="${c.fieldError}${error ? "" : " fn__none"}" data-psp-field-error="${escapedKey}" role="alert">${escapeHtml(error)}</div>
</div>`;
};

export const dateRangeRowHtml = (
    c: PanelClasses,
    encodedKey: string,
    title: string,
    value: DateRangeValue,
    field: DateRangeField,
    labels: DateRangeLabels,
    options: {
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        richText?: boolean;
        translate: (key: string) => string;
    },
): string => {
    const layout = field.layout ?? ((field.presets && field.presets.length > 0) || field.mode === "datetime-local" ? "block" : "row");
    const isBlock = layout === "block";
    const control = dateRangeControlHtml(c, encodedKey, value, field, labels, {
        disabled: options.disabled,
        translate: options.translate,
    });
    if (isBlock) {
        return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.dateRangeRow} ${c.dateRangeBlock}${extraClass(field.className)}" data-psp-row="${
            escapeHtml(encodedKey)
        }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    ${control}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.dateRangeRow}${extraClass(field.className)}" data-psp-row="${
        escapeHtml(encodedKey)
    }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${control}
</div>`;
};

// ------------------------------------------------------------ 轻量周期 / 定时选择器（schedule）

export interface ScheduleLabels {
    modeLabel: (mode: ScheduleMode) => string;
    every: string;
    unitMinute: string;
    unitHour: string;
    atTime: string;
    onDay: string;
    daySuffix: string;
    weekdays: string;
    weekdayShort: (day: number) => string;
    cronLabel: string;
    nextRuns: string;
    disabledText: string;
}

export const scheduleBodyHtml = (
    c: PanelClasses,
    encodedKey: string,
    obj: ScheduleValue,
    field: ScheduleField,
    labels: ScheduleLabels,
    ctrlDisabled: boolean,
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const intervalUnits = resolveScheduleIntervalUnits(field);
    const disabledAttr = ctrlDisabled ? " disabled" : "";
    const cronText = scheduleToCron(obj);

    if (obj.mode === "interval") {
        const minN = Math.max(1, field.minInterval ?? 1);
        const maxN = obj.intervalUnit === "hour" ? Math.min(23, field.maxInterval ?? 23) : Math.min(59, field.maxInterval ?? 59);
        const unitOptions = intervalUnits.map((u) =>
            `<option value="${u}"${u === (obj.intervalUnit ?? "minute") ? " selected" : ""}>${
                escapeHtml(u === "hour" ? labels.unitHour : labels.unitMinute)
            }</option>`
        ).join("");
        return `<div class="${c.scheduleField}">
            <span class="${c.scheduleLabel}">${escapeHtml(labels.every)}</span>
            <input class="b3-text-field ${c.scheduleIntervalInput}" type="number" min="${minN}" max="${maxN}" step="1" data-psp-schedule-interval="${escapedKey}" value="${
                obj.interval ?? 15
            }"${disabledAttr}/>
            <select class="b3-select ${c.scheduleIntervalUnit}" data-psp-schedule-unit="${escapedKey}"${disabledAttr}>${unitOptions}</select>
        </div>`;
    }
    if (obj.mode === "daily") {
        return `<div class="${c.scheduleField}">
            <span class="${c.scheduleLabel}">${escapeHtml(labels.atTime)}</span>
            <button class="b3-text-field ${c.dateTrigger} ${c.scheduleTimeTrigger}" type="button" data-psp-schedule-time="${escapedKey}"${disabledAttr}>
                <svg class="${c.dateIcon}" aria-hidden="true"><use xlink:href="#iconClock"></use></svg>
                <span class="${c.dateValue}" data-psp-schedule-time-text="1">${escapeHtml(obj.time ?? "09:00")}</span>
            </button>
        </div>`;
    }
    if (obj.mode === "weekly") {
        const weekStart = field.weekStart ?? 1;
        const order = weekStart === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
        const selectedDays = new Set(obj.weekdays ?? [1]);
        const dayBtns = order.map((day) => {
            const active = selectedDays.has(day);
            return `<button class="${c.scheduleWeekday}${active ? ` ${c.scheduleWeekdayActive}` : ""}" type="button" data-psp-schedule-weekday="${escapedKey}" data-psp-weekday="${day}" aria-pressed="${
                active ? "true" : "false"
            }"${disabledAttr}>${escapeHtml(labels.weekdayShort(day))}</button>`;
        }).join("");
        return `<div class="${c.scheduleField}">
            <span class="${c.scheduleLabel}">${escapeHtml(labels.weekdays)}</span>
            <div class="${c.scheduleWeekdays}">${dayBtns}</div>
        </div>
        <div class="${c.scheduleField}">
            <span class="${c.scheduleLabel}">${escapeHtml(labels.atTime)}</span>
            <button class="b3-text-field ${c.dateTrigger} ${c.scheduleTimeTrigger}" type="button" data-psp-schedule-time="${escapedKey}"${disabledAttr}>
                <svg class="${c.dateIcon}" aria-hidden="true"><use xlink:href="#iconClock"></use></svg>
                <span class="${c.dateValue}" data-psp-schedule-time-text="1">${escapeHtml(obj.time ?? "09:00")}</span>
            </button>
        </div>`;
    }
    if (obj.mode === "monthly") {
        const dayOptions = Array.from({length: 31}, (_, idx) => {
            const day = idx + 1;
            const suffix = labels.daySuffix ? ` ${labels.daySuffix}` : "";
            return `<option value="${day}"${day === (obj.monthDay ?? 1) ? " selected" : ""}>${day}${escapeHtml(suffix)}</option>`;
        }).join("");
        return `<div class="${c.scheduleField}">
            <span class="${c.scheduleLabel}">${escapeHtml(labels.onDay)}</span>
            <select class="b3-select ${c.scheduleMonthDay}" data-psp-schedule-monthday="${escapedKey}"${disabledAttr}>${dayOptions}</select>
        </div>
        <div class="${c.scheduleField}">
            <span class="${c.scheduleLabel}">${escapeHtml(labels.atTime)}</span>
            <button class="b3-text-field ${c.dateTrigger} ${c.scheduleTimeTrigger}" type="button" data-psp-schedule-time="${escapedKey}"${disabledAttr}>
                <svg class="${c.dateIcon}" aria-hidden="true"><use xlink:href="#iconClock"></use></svg>
                <span class="${c.dateValue}" data-psp-schedule-time-text="1">${escapeHtml(obj.time ?? "09:00")}</span>
            </button>
        </div>`;
    }
    return `<div class="${c.scheduleField}">
        <span class="${c.scheduleLabel}">${escapeHtml(labels.cronLabel)}</span>
        <input class="b3-text-field ${c.scheduleCronInput} ${c.inputMonospace}" type="text" autocomplete="off" spellcheck="false" data-psp-schedule-cron="${escapedKey}" value="${
            escapeHtml(cronText)
        }" placeholder="0 9 * * *"${disabledAttr}/>
    </div>`;
};

export const schedulePreviewInnerHtml = (
    c: PanelClasses,
    obj: ScheduleValue,
    field: ScheduleField,
    labels: ScheduleLabels,
    isPaused: boolean,
): string => {
    const nextRunCount = field.showNextRuns === false ?
        0 :
        (typeof field.showNextRuns === "number" ? Math.max(0, Math.min(10, Math.floor(field.showNextRuns))) : 3);
    const showCron = field.showCronPreview !== false;
    if (!showCron && nextRunCount === 0) {
        return "";
    }
    const cronText = scheduleToCron(obj);
    const runs = !isPaused && nextRunCount > 0 ? computeNextScheduleRuns(obj, nextRunCount) : [];
    const fmt = field.formatNextRun ?? formatScheduleDate;
    const cronBadge = showCron ?
        `<code class="${c.scheduleCronCode}">${escapeHtml(cronText)}</code>` :
        "";
    const runsHtml = isPaused ?
        `<span class="${c.scheduleNextRun}">${escapeHtml(labels.disabledText)}</span>` :
        (runs.length > 0 ?
            `<span class="${c.scheduleNextRuns}"><span class="${c.scheduleLabel}">${escapeHtml(labels.nextRuns)}:</span>${
                runs.map((d) => `<span class="${c.scheduleNextRun}">${escapeHtml(fmt(d))}</span>`).join("")
            }</span>` :
            "");
    return `${cronBadge}${runsHtml}`;
};

export const scheduleInnerHtml = (
    c: PanelClasses,
    encodedKey: string,
    rawVal: ScheduleValue | string,
    field: ScheduleField,
    labels: ScheduleLabels,
    options: {
        disabled?: boolean;
        error?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const modes = resolveScheduleModes(field);
    const obj: ScheduleValue = typeof rawVal === "string" ?
        normalizeScheduleObject(cronToSchedule(rawVal, modes), field) :
        normalizeScheduleObject(rawVal, field);
    const isPaused = field.allowDisable === true && obj.enabled === false;
    const ctrlDisabled = Boolean(options.disabled) || isPaused;
    const disabledAttr = ctrlDisabled ? " disabled" : "";
    const topDisabledAttr = options.disabled ? " disabled" : "";
    const cronText = scheduleToCron(obj);
    const error = options.error?.trim() || "";

    const enableSwitchHtml = field.allowDisable && !isScheduleCronFormat(field) ?
        `<label class="${c.scheduleEnable}"><input class="b3-switch" type="checkbox" data-psp-schedule-enable="${escapedKey}"${
            obj.enabled !== false ? " checked" : ""
        }${topDisabledAttr}/></label>` :
        "";

    const modeTabsHtml = modes.length > 1 ?
        `<div class="${c.segmented} ${c.scheduleMode}" data-psp-schedule-mode-group="${escapedKey}" data-psp-segmented-animated="1" role="radiogroup"${
            ctrlDisabled ? ' aria-disabled="true"' : ""
        }><div class="${c.segmentedTrack}"><span class="${c.segmentedThumb}" aria-hidden="true"></span>${
            modes.map((m) => {
                const active = obj.mode === m;
                return `<button class="${c.segmentedItem}${active ? ` ${c.segmentedItemActive}` : ""}" type="button" role="radio" aria-checked="${
                    active ? "true" : "false"
                }" data-psp-schedule-mode="${escapedKey}" data-psp-mode="${m}"${disabledAttr}><span class="${c.segmentedLabel}">${
                    escapeHtml(labels.modeLabel(m))
                }</span></button>`;
            }).join("")
        }</div></div>` :
        "";

    const bodyHtml = scheduleBodyHtml(c, encodedKey, obj, field, labels, ctrlDisabled);

    const presetsHtml = field.presets && field.presets.length > 0 ?
        `<div class="${c.schedulePresets}" data-psp-schedule-presets="${escapedKey}">${
            field.presets.map((preset, idx) => {
                const presetCron = typeof preset.value === "string" ? preset.value.trim() : scheduleToCron(preset.value);
                const active = !isPaused && presetCron === cronText;
                return `<button class="${c.schedulePreset}${active ? ` ${c.schedulePresetActive}` : ""}" type="button" data-psp-schedule-preset="${escapedKey}" data-psp-preset-index="${idx}" aria-pressed="${
                    active ? "true" : "false"
                }"${topDisabledAttr}>${escapeHtml(options.translate(preset.label))}</button>`;
            }).join("")
        }</div>` :
        "";

    const previewInner = schedulePreviewInnerHtml(c, obj, field, labels, isPaused);
    const previewHtml = previewInner ?
        `<div class="${c.schedulePreview}" data-psp-schedule-preview="${escapedKey}">${previewInner}</div>` :
        "";

    return `${enableSwitchHtml || modeTabsHtml ? `<div class="${c.scheduleTop}" data-psp-schedule-top="${escapedKey}">${enableSwitchHtml}${modeTabsHtml}</div>` : ""}
    <div class="${c.scheduleBody}" data-psp-schedule-body="${escapedKey}">${bodyHtml}</div>
    ${presetsHtml}
    ${previewHtml}
    <div class="${c.fieldError}${error ? "" : " fn__none"}" data-psp-field-error="${escapedKey}" role="alert">${escapeHtml(error)}</div>`;
};

export const scheduleRowHtml = (
    c: PanelClasses,
    encodedKey: string,
    title: string,
    value: ScheduleValue | string,
    field: ScheduleField,
    labels: ScheduleLabels,
    options: {
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        richText?: boolean;
        translate: (key: string) => string;
    },
): string => {
    const modes = resolveScheduleModes(field);
    const obj: ScheduleValue = typeof value === "string" ?
        normalizeScheduleObject(cronToSchedule(value, modes), field) :
        normalizeScheduleObject(value, field);
    const isPaused = field.allowDisable === true && obj.enabled === false;
    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.scheduleRow}${extraClass(field.className)}" data-psp-row="${
        escapeHtml(encodedKey)
    }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <div class="${c.schedule}" data-psp-schedule-wrap="${escapeHtml(encodedKey)}" data-psp-schedule-active-mode="${
        escapeHtml(obj.mode)
    }" data-psp-schedule-paused="${isPaused ? "1" : "0"}"${options.disabled ? ' aria-disabled="true"' : ""}>
        ${scheduleInnerHtml(c, encodedKey, value, field, labels, {disabled: options.disabled, translate: options.translate})}
    </div>
</div>`;
};

// ------------------------------------------------------------ 四向间距盒子（spacing）

export interface SpacingLabels {
    sideLabel: (side: SpacingSide) => string;
    link: string;
    unlink: string;
    linkAxis: string;
    reset: string;
}

const LINK_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M6.35 10.65a.75.75 0 0 1-1.06 0l-.94-.94a3 3 0 0 1 0-4.24l2.12-2.12a3 3 0 0 1 4.24 0l.94.94a.75.75 0 1 1-1.06 1.06l-.94-.94a1.5 1.5 0 0 0-2.12 0L5.41 6.53a1.5 1.5 0 0 0 0 2.12l.94.94a.75.75 0 0 1 0 1.06Zm3.3-5.3a.75.75 0 0 1 1.06 0l.94.94a3 3 0 0 1 0 4.24l-2.12 2.12a3 3 0 0 1-4.24 0l-.94-.94a.75.75 0 0 1 1.06-1.06l.94.94a1.5 1.5 0 0 0 2.12 0l2.12-2.12a1.5 1.5 0 0 0 0-2.12l-.94-.94a.75.75 0 0 1 0-1.06Z"/></svg>`;

export const spacingInnerHtml = (
    c: PanelClasses,
    encodedKey: string,
    value: SpacingValue,
    field: SpacingField,
    labels: SpacingLabels,
    options: {
        linked?: boolean;
        disabled?: boolean;
        error?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const linked = options.linked ?? (typeof value.linked === "boolean" ? value.linked : (field.defaultLinked ?? isSpacingUniform(value)));
    const allowLinkToggle = field.allowLinkToggle !== false;
    const linkMode = field.linkMode ?? "all";
    const units = resolveSpacingUnits(field);
    const activeUnit = value.unit ?? field.unit ?? units[0] ?? "";
    const stepAttr = typeof field.step === "number" && Number.isFinite(field.step) && field.step > 0 ?
        String(field.step) :
        (field.allowDecimal ? "any" : "1");
    const minAttr = typeof field.min === "number" && Number.isFinite(field.min) ?
        ` min="${field.min}"` :
        (field.allowNegative ? "" : ' min="0"');
    const maxAttr = typeof field.max === "number" && Number.isFinite(field.max) ? ` max="${field.max}"` : "";
    const disabledAttr = options.disabled ? " disabled" : "";
    const error = options.error?.trim() || "";

    const sideCell = (side: SpacingSide): string => {
        const customLabel = field.labels?.[side] ? options.translate(field.labels[side]!) : labels.sideLabel(side);
        const sideCls = side === "top" ?
            c.spacingCellTop :
            (side === "right" ? c.spacingCellRight : (side === "bottom" ? c.spacingCellBottom : c.spacingCellLeft));
        return `<label class="${c.spacingCell} ${sideCls}">
            <span class="${c.spacingSideLabel}">${escapeHtml(customLabel)}</span>
            <input class="b3-text-field ${c.spacingInput}" type="number" inputmode="decimal"${minAttr}${maxAttr} step="${
                escapeHtml(stepAttr)
            }" data-psp-spacing-input="${escapedKey}" data-psp-side="${side}" value="${value[side]}"${disabledAttr}/>
        </label>`;
    };

    const linkTip = linked ?
        labels.unlink :
        (linkMode === "axis" ? labels.linkAxis : labels.link);
    const linkBtnHtml = allowLinkToggle ?
        `<button class="${c.spacingLinkBtn}${linked ? ` ${c.spacingLinkBtnActive}` : ""}" type="button" data-psp-spacing-link="${escapedKey}" aria-pressed="${
            linked ? "true" : "false"
        }" aria-label="${escapeHtml(linkTip)}" title="${escapeHtml(linkTip)}"${disabledAttr}>${LINK_SVG}</button>` :
        "";

    const unitHtml = units.length > 1 ?
        `<select class="b3-select ${c.spacingUnit}" data-psp-spacing-unit="${escapedKey}" aria-label="Unit"${disabledAttr}>${
            units.map((u) => `<option value="${escapeHtml(u)}"${u === activeUnit ? " selected" : ""}>${escapeHtml(u)}</option>`).join("")
        }</select>` :
        (activeUnit ? `<span class="${c.spacingUnit}">${escapeHtml(activeUnit)}</span>` : "");

    const layout = field.layout ?? "inline";
    const gridHtml = layout === "box" ?
        `<div class="${c.spacingGrid}">
            ${sideCell("top")}
            ${sideCell("left")}
            <div class="${c.spacingCellCenter}">${linkBtnHtml}${unitHtml}</div>
            ${sideCell("right")}
            ${sideCell("bottom")}
        </div>` :
        `<div class="${c.spacingGrid}">
            ${SPACING_SIDES.map(sideCell).join("")}
            ${linkBtnHtml}
            ${unitHtml}
        </div>`;

    const presetsHtml = field.presets && field.presets.length > 0 ?
        `<div class="${c.spacingPresets}">${
            field.presets.map((preset, idx) => {
                const pv = preset.value;
                const active = typeof pv === "number" ?
                    value.top === pv && value.right === pv && value.bottom === pv && value.left === pv :
                    SPACING_SIDES.every((s) => pv[s] === undefined || value[s] === pv[s]);
                return `<button class="${c.spacingPreset}${active ? ` ${c.spacingPresetActive}` : ""}" type="button" data-psp-spacing-preset="${escapedKey}" data-psp-preset-index="${idx}" aria-pressed="${
                    active ? "true" : "false"
                }"${disabledAttr}>${escapeHtml(options.translate(preset.label))}</button>`;
            }).join("")
        }</div>` :
        "";

    const resetHtml = field.showReset ?
        `<button class="b3-button b3-button--outline ${c.spacingReset}" type="button" data-psp-spacing-reset="${escapedKey}"${disabledAttr}>${
            escapeHtml(labels.reset)
        }</button>` :
        "";

    const footerHtml = presetsHtml || resetHtml ? `<div class="${c.spacingFooter}">${presetsHtml}${resetHtml}</div>` : "";

    return `${gridHtml}${footerHtml}<div class="${c.fieldError}${error ? "" : " fn__none"}" data-psp-field-error="${escapedKey}" role="alert">${
        escapeHtml(error)
    }</div>`;
};

export const spacingRowHtml = (
    c: PanelClasses,
    encodedKey: string,
    title: string,
    value: SpacingValue,
    field: SpacingField,
    labels: SpacingLabels,
    options: {
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        richText?: boolean;
        translate: (key: string) => string;
    },
): string => {
    const layout = field.layout ?? "inline";
    const linked = typeof value.linked === "boolean" ? value.linked : (field.defaultLinked ?? isSpacingUniform(value));
    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.spacingRow}${extraClass(field.className)}" data-psp-row="${
        escapeHtml(encodedKey)
    }">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <div class="${c.spacing} ${layout === "box" ? c.spacingBox : c.spacingInline}" data-psp-spacing-wrap="${
        escapeHtml(encodedKey)
    }" data-psp-spacing-linked="${linked ? "1" : "0"}"${options.disabled ? ' aria-disabled="true"' : ""}>
        ${spacingInnerHtml(c, encodedKey, value, field, labels, {linked, disabled: options.disabled, translate: options.translate})}
    </div>
</div>`;
};

// ------------------------------------------------------------ 多选框组与大列表开关筛选（checkbox-group）

export interface CheckboxGroupLabels {
    searchPlaceholder: string;
    selectAll: string;
    clearAll: string;
    invert: string;
    selectedOnly: string;
    selectedCountTemplate: string;
    empty: string;
    noMatch: string;
    clear: string;
}

export const checkboxGroupItemsHtml = (
    c: PanelClasses,
    encodedKey: string,
    optionsList: readonly CheckboxGroupOption[],
    selectedSet: ReadonlySet<string>,
    field: CheckboxGroupField,
    options: {
        disabled?: boolean;
        richText?: boolean;
        emptyText: string;
        translate: (key: string) => string;
    },
): string => {
    if (optionsList.length === 0) {
        return `<div class="${c.checkboxGroupEmpty}">${escapeHtml(options.emptyText)}</div>`;
    }
    const indicator = field.indicator ?? "checkbox";
    const showDesc = field.showDescription !== false;
    const showCode = field.showCode !== false;
    const showCount = field.showCount !== false;
    const useRich = options.richText !== false;
    const t = options.translate;
    const max = typeof field.max === "number" && Number.isFinite(field.max) && field.max >= 0 ?
        Math.floor(field.max) :
        undefined;
    const atMax = max !== undefined && selectedSet.size >= max;

    return optionsList.map((opt) => {
        const checked = selectedSet.has(opt.value);
        const itemDisabled = Boolean(options.disabled) || opt.disabled === true || (!checked && atMax);
        const labelText = t(opt.label);
        const descText = showDesc && opt.description ? t(opt.description) : "";
        const badgeText = opt.badge ? t(opt.badge) : "";
        const iconHtml = renderSymbolOrEmoji(opt.icon, opt.iconSvg, c.checkboxGroupIcon);
        const badgeHtml = badgeText ? `<span class="b3-chip b3-chip--small ${c.checkboxGroupBadge}">${escapeHtml(badgeText)}</span>` : "";
        const descHtml = descText ?
            `<div class="${c.checkboxGroupDesc}${useRich ? ` ${c.richText}` : ""}">${
                useRich ? renderRichInline(descText) : escapeHtml(descText)
            }</div>` :
            "";
        const codeHtml = showCode && opt.code ? `<code class="${c.checkboxGroupCode}">${escapeHtml(opt.code)}</code>` : "";
        const countHtml = showCount && opt.count !== undefined && opt.count !== "" ?
            `<span class="${c.checkboxGroupItemCount}">${escapeHtml(String(opt.count))}</span>` :
            "";
        const trailingHtml = codeHtml || countHtml ? `<span class="${c.checkboxGroupTrailing}">${codeHtml}${countHtml}</span>` : "";

        const cls = [
            c.checkboxGroupOption,
            checked ? c.checkboxGroupOptionActive : "",
            itemDisabled ? c.checkboxGroupOptionDisabled : "",
        ].filter(Boolean).join(" ");

        if (indicator === "switch") {
            return `<label class="${cls}" data-psp-cbgroup-option="${escapeHtml(opt.value)}" data-psp-cbgroup-key="${escapeHtml(encodedKey)}">
    <span class="${c.checkboxGroupBody}">
        <span class="${c.checkboxGroupHeader}">
            ${iconHtml}
            <span class="${c.checkboxGroupLabel}">${escapeHtml(labelText)}</span>
            ${badgeHtml}
        </span>
        ${descHtml}
    </span>
    ${trailingHtml}
    <input class="b3-switch ${c.checkboxGroupSwitch}" type="checkbox" data-psp-cbgroup-input="${escapeHtml(opt.value)}"${
        checked ? " checked" : ""
    }${itemDisabled ? " disabled" : ""}/>
</label>`;
        }

        return `<button class="${cls}" type="button" role="checkbox" aria-checked="${
            checked ? "true" : "false"
        }" data-psp-cbgroup-option="${escapeHtml(opt.value)}" data-psp-cbgroup-key="${escapeHtml(encodedKey)}"${
            itemDisabled ? " disabled" : ""
        }>
    <span class="${c.checkboxGroupIndicator}" aria-hidden="true">${checked ? CHECK_ICON_SVG : ""}</span>
    <span class="${c.checkboxGroupBody}">
        <span class="${c.checkboxGroupHeader}">
            ${iconHtml}
            <span class="${c.checkboxGroupLabel}">${escapeHtml(labelText)}</span>
            ${badgeHtml}
        </span>
        ${descHtml}
    </span>
    ${trailingHtml}
</button>`;
    }).join("");
};

export const formatSelectedCountText = (
    template: string,
    selected: number,
    total: number,
    visible: number,
): string => template
    .replace(/\{selected\}/g, String(selected))
    .replace(/\{total\}/g, String(total))
    .replace(/\{visible\}/g, String(visible));

export const checkboxGroupRowHtml = (
    c: PanelClasses,
    encodedKey: string,
    title: string,
    optionsList: readonly CheckboxGroupOption[],
    selected: readonly string[],
    field: CheckboxGroupField,
    labels: CheckboxGroupLabels,
    options: {
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        richText?: boolean;
        statusHtml?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const appearance = field.appearance ?? "card";
    const direction = field.direction ?? "vertical";
    const layout = field.layout ?? "block";
    const isBlock = layout !== "row";
    const cols = resolveCheckboxGroupColumns(field.columns);
    const batchActions = resolveCheckboxBatchActions(field.batchActions);
    const showSearch = field.searchable === true;
    const showSelectedOnly = field.showSelectedOnlyToggle === true;
    const showCount = field.showSelectedCount === true || Boolean(field.selectedCountTemplate);
    const hasToolbar = showSearch || batchActions.length > 0 || showSelectedOnly;
    const disabledAttr = options.disabled ? " disabled" : "";
    const selectedSet = new Set(selected);

    const searchHtml = showSearch ?
        `<div class="${c.checkboxGroupSearch}">
            <div class="${c.inputInner} fn__flex-1">
                <input class="b3-text-field ${c.checkboxGroupSearchInput}${field.searchClearable !== false ? ` ${c.inputHasClear}` : ""}" type="text" autocomplete="off" spellcheck="false" data-psp-cbgroup-search="${escapedKey}" placeholder="${
                    escapeHtml(field.searchPlaceholder ? options.translate(field.searchPlaceholder) : labels.searchPlaceholder)
                }"${disabledAttr}/>
                ${
                    field.searchClearable !== false ?
                        `<button class="${c.checkboxGroupSearchClear} fn__none" type="button" data-psp-cbgroup-search-clear="${escapedKey}" aria-label="${
                            escapeHtml(labels.clear)
                        }" title="${escapeHtml(labels.clear)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` :
                        ""
                }
            </div>
        </div>` :
        "";

    const actionBtns: string[] = [];
    if (showSelectedOnly) {
        actionBtns.push(
            `<button class="${c.checkboxGroupActionBtn}" type="button" data-psp-cbgroup-selected-only="${escapedKey}" aria-pressed="false"${disabledAttr}>${
                escapeHtml(labels.selectedOnly)
            }</button>`,
        );
    }
    for (const act of batchActions) {
        const txt = act === "all" ? labels.selectAll : (act === "clear" ? labels.clearAll : labels.invert);
        actionBtns.push(
            `<button class="${c.checkboxGroupActionBtn}" type="button" data-psp-cbgroup-batch="${escapedKey}" data-psp-batch-action="${act}"${disabledAttr}>${
                escapeHtml(txt)
            }</button>`,
        );
    }
    const actionsHtml = actionBtns.length > 0 ? `<div class="${c.checkboxGroupActions}">${actionBtns.join("")}</div>` : "";
    const toolbarHtml = hasToolbar ? `<div class="${c.checkboxGroupToolbar}">${searchHtml}${actionsHtml}</div>` : "";

    const countTpl = field.selectedCountTemplate ? options.translate(field.selectedCountTemplate) : labels.selectedCountTemplate;
    const countText = formatSelectedCountText(countTpl, selectedSet.size, optionsList.length, optionsList.length);
    const metaHtml = showCount ?
        `<div class="${c.checkboxGroupMeta}"><span class="${c.checkboxGroupCount}" data-psp-cbgroup-count="${escapedKey}">${
            escapeHtml(countText)
        }</span></div>` :
        "";

    const itemsCls = [
        c.checkboxGroupItems,
        appearance === "list" ? c.checkboxGroupList : c.checkboxGroupCard,
        direction === "horizontal" ? c.checkboxGroupHorizontal : (direction === "grid" ? c.checkboxGroupGrid : ""),
    ].filter(Boolean).join(" ");
    const gridStyle = direction === "grid" ? ` style="--psp-cbgroup-cols:${cols};"` : "";

    const itemsInner = options.statusHtml || checkboxGroupItemsHtml(c, encodedKey, optionsList, selectedSet, field, {
        disabled: options.disabled,
        richText: options.richText,
        emptyText: field.emptyText ? options.translate(field.emptyText) : labels.empty,
        translate: options.translate,
    });

    const maxH = typeof field.maxHeight === "number" && Number.isFinite(field.maxHeight) && field.maxHeight >= 80 ?
        Math.round(field.maxHeight) :
        undefined;
    const listWrap = maxH ?
        `<div class="${c.checkboxGroupScroll}" data-psp-scroll-lock="1" style="max-height:${maxH}px;"><div class="${itemsCls}"${gridStyle} data-psp-cbgroup-items="${escapedKey}">${itemsInner}</div></div>` :
        `<div class="${itemsCls}"${gridStyle} data-psp-cbgroup-items="${escapedKey}">${itemsInner}</div>`;

    const bodyHtml = `<div class="${c.checkboxGroup}" data-psp-cbgroup="${escapedKey}"${options.disabled ? ' aria-disabled="true"' : ""}>
    ${toolbarHtml}
    ${metaHtml}
    ${listWrap}
    <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
</div>`;

    if (isBlock) {
        return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.checkboxGroupRow} ${c.checkboxGroupBlock}${extraClass(field.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    ${bodyHtml}
</div>`;
    }
    return `<div class="fn__flex b3-label config-item${childCls(c, options.isChild !== false)} ${c.checkboxGroupRow}${extraClass(field.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <span class="fn__space"></span>
    ${bodyHtml}
</div>`;
};

// ------------------------------------------------------------ 可排序勾选列表（sortable-list）

export interface SortableListLabels {
    searchPlaceholder: string;
    selectAll: string;
    clearAll: string;
    invert: string;
    enabledCountTemplate: string;
    dragHandle: string;
    moveUp: string;
    moveDown: string;
    reset: string;
    locked: string;
    empty: string;
    clear: string;
}

const DRAG_HANDLE_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5.5" cy="3.5" r="1.15" fill="currentColor"/><circle cx="10.5" cy="3.5" r="1.15" fill="currentColor"/><circle cx="5.5" cy="8" r="1.15" fill="currentColor"/><circle cx="10.5" cy="8" r="1.15" fill="currentColor"/><circle cx="5.5" cy="12.5" r="1.15" fill="currentColor"/><circle cx="10.5" cy="12.5" r="1.15" fill="currentColor"/></svg>`;

export const sortableListItemsHtml = (
    c: PanelClasses,
    encodedKey: string,
    entries: readonly SortableListEntry[],
    optionMap: ReadonlyMap<string, SortableListOption>,
    field: SortableListField,
    labels: SortableListLabels,
    options: {
        disabled?: boolean;
        filterQuery?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const t = options.translate;
    const checkable = field.checkable !== false;
    const indicator = field.indicator ?? "checkbox";
    const draggable = field.draggable !== false && !options.disabled;
    const showHandle = draggable && field.showDragHandle !== false;
    const showMoveBtns = field.showMoveButtons !== false;
    const query = (options.filterQuery ?? "").trim().toLowerCase();

    const filtered = entries
        .map((entry, index) => ({entry, index, opt: optionMap.get(entry.id)}))
        .filter(({entry, opt}) => {
            if (!query) {
                return true;
            }
            const label = opt ? t(opt.label) : entry.id;
            const desc = opt?.description ? t(opt.description) : "";
            const code = opt?.code ?? "";
            return `${entry.id} ${label} ${desc} ${code}`.toLowerCase().includes(query);
        });

    if (filtered.length === 0) {
        return `<div class="${c.sortableListEmpty}">${escapeHtml(field.emptyText ? t(field.emptyText) : labels.empty)}</div>`;
    }

    return filtered.map(({entry, index, opt}) => {
        const labelText = opt ? t(opt.label) : entry.id;
        const descText = opt?.description ? t(opt.description) : "";
        const badgeText = opt?.badge ? t(opt.badge) : "";
        const locked = opt?.locked === true;
        const itemDisabled = Boolean(options.disabled) || opt?.disabled === true;
        const canDragItem = draggable && !itemDisabled && !query;
        const iconHtml = opt ? renderSymbolOrEmoji(opt.icon, opt.iconSvg, c.sortableListIcon) : "";
        const handleHtml = showHandle ?
            `<span class="${c.sortableListHandle}" title="${escapeHtml(labels.dragHandle)}" aria-hidden="true">${DRAG_HANDLE_SVG}</span>` :
            "";

        let toggleHtml = "";
        if (checkable) {
            if (indicator === "switch") {
                toggleHtml = `<input class="b3-switch ${c.sortableListToggle}" type="checkbox" data-psp-slist-toggle="${escapedKey}" data-psp-index="${index}"${
                    entry.enabled ? " checked" : ""
                }${itemDisabled || locked ? " disabled" : ""}/>`;
            } else {
                toggleHtml = `<button class="${c.sortableListCheck}" type="button" role="checkbox" aria-checked="${
                    entry.enabled ? "true" : "false"
                }" data-psp-slist-toggle="${escapedKey}" data-psp-index="${index}"${
                    itemDisabled || locked ? " disabled" : ""
                }><span class="${c.checkboxGroupIndicator}" aria-hidden="true">${entry.enabled ? CHECK_ICON_SVG : ""}</span></button>`;
            }
        }

        const moveBtnsHtml = showMoveBtns ?
            `<div class="${c.sortableListControls}">
                <button class="${c.sortableListBtn}" type="button" data-psp-slist-up="${escapedKey}" data-psp-index="${index}" aria-label="${
                    escapeHtml(labels.moveUp)
                }" title="${escapeHtml(labels.moveUp)}"${itemDisabled || index === 0 ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconUp"></use></svg></button>
                <button class="${c.sortableListBtn}" type="button" data-psp-slist-down="${escapedKey}" data-psp-index="${index}" aria-label="${
                    escapeHtml(labels.moveDown)
                }" title="${escapeHtml(labels.moveDown)}"${itemDisabled || index === entries.length - 1 ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconDown"></use></svg></button>
            </div>` :
            "";

        const itemCls = [
            c.sortableListItem,
            !entry.enabled ? c.sortableListItemDisabled : "",
            locked ? c.sortableListItemLocked : "",
        ].filter(Boolean).join(" ");

        return `<div class="${itemCls}" data-psp-slist-item="${escapedKey}" data-psp-index="${index}" data-psp-id="${
            escapeHtml(entry.id)
        }"${canDragItem ? ' draggable="true"' : ""}>
    ${handleHtml}
    ${toggleHtml}
    ${iconHtml}
    <div class="${c.sortableListMain}">
        <div class="${c.sortableListHeader}">
            <span class="${c.sortableListLabel}">${escapeHtml(labelText)}</span>
            ${badgeText ? `<span class="b3-chip b3-chip--small ${c.sortableListBadge}">${escapeHtml(badgeText)}</span>` : ""}
            ${locked ? `<span class="b3-chip b3-chip--small ${c.sortableListBadge}">${escapeHtml(labels.locked)}</span>` : ""}
            ${opt?.code ? `<code class="${c.sortableListCode}">${escapeHtml(opt.code)}</code>` : ""}
        </div>
        ${descText ? `<div class="${c.sortableListDesc}">${escapeHtml(descText)}</div>` : ""}
    </div>
    ${moveBtnsHtml}
</div>`;
    }).join("");
};

export const sortableListRowHtml = (
    c: PanelClasses,
    encodedKey: string,
    title: string,
    rawVal: unknown,
    optionsList: readonly SortableListOption[],
    field: SortableListField,
    labels: SortableListLabels,
    options: {
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        richText?: boolean;
        statusHtml?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const entries = resolveSortableListEntries(rawVal, optionsList, field);
    const optionMap = new Map(optionsList.map((o) => [o.id, o]));
    const batchActions = field.checkable === false ? [] : resolveCheckboxBatchActions(field.batchActions);
    const showSearch = field.searchable === true;
    const showReset = field.showReset === true;
    const showCount = field.showEnabledCount === true;
    const hasToolbar = showSearch || batchActions.length > 0 || showReset || showCount;
    const disabledAttr = options.disabled ? " disabled" : "";

    const searchHtml = showSearch ?
        `<div class="${c.sortableListSearch}">
            <div class="${c.inputInner} fn__flex-1">
                <input class="b3-text-field ${c.sortableListSearchInput} ${c.inputHasClear}" type="text" autocomplete="off" spellcheck="false" data-psp-slist-search="${escapedKey}" placeholder="${
                    escapeHtml(field.searchPlaceholder ? options.translate(field.searchPlaceholder) : labels.searchPlaceholder)
                }"${disabledAttr}/>
                <button class="${c.sortableListSearchClear} fn__none" type="button" data-psp-slist-search-clear="${escapedKey}" aria-label="${
                    escapeHtml(labels.clear)
                }" title="${escapeHtml(labels.clear)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>
            </div>
        </div>` :
        "";

    const btns: string[] = [];
    for (const act of batchActions) {
        const txt = act === "all" ? labels.selectAll : (act === "clear" ? labels.clearAll : labels.invert);
        btns.push(
            `<button class="${c.checkboxGroupActionBtn}" type="button" data-psp-slist-batch="${escapedKey}" data-psp-batch-action="${act}"${disabledAttr}>${
                escapeHtml(txt)
            }</button>`,
        );
    }
    if (showReset) {
        btns.push(
            `<button class="${c.checkboxGroupActionBtn}" type="button" data-psp-slist-reset="${escapedKey}"${disabledAttr}>${
                escapeHtml(labels.reset)
            }</button>`,
        );
    }
    const enabledCount = entries.filter((e) => e.enabled).length;
    const countHtml = showCount ?
        `<span class="${c.sortableListCount}" data-psp-slist-count="${escapedKey}">${
            escapeHtml(labels.enabledCountTemplate.replace(/\{enabled\}/g, String(enabledCount)).replace(/\{total\}/g, String(entries.length)))
        }</span>` :
        "";
    const toolbarHtml = hasToolbar ?
        `<div class="${c.sortableListToolbar}">${searchHtml}<div class="${c.sortableListActions}">${countHtml}${btns.join("")}</div></div>` :
        "";

    const itemsInner = options.statusHtml || sortableListItemsHtml(c, encodedKey, entries, optionMap, field, labels, {
        disabled: options.disabled,
        translate: options.translate,
    });

    const maxH = typeof field.maxHeight === "number" && Number.isFinite(field.maxHeight) && field.maxHeight >= 80 ?
        Math.round(field.maxHeight) :
        undefined;
    const itemsBox = `<div class="${c.sortableListItems}" data-psp-slist-items="${escapedKey}">${itemsInner}</div>`;
    const listWrap = maxH ?
        `<div class="${c.sortableListScroll}" data-psp-scroll-lock="1" style="max-height:${maxH}px;">${itemsBox}</div>` :
        itemsBox;

    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.sortableListRow}${extraClass(field.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <div class="${c.sortableList}${field.compact ? ` ${c.sortableListCompact}` : ""}" data-psp-slist="${escapedKey}" data-psp-slist-format="${
        isSortableListIdsFormat(field) ? "ids" : "objects"
    }"${options.disabled ? ' aria-disabled="true"' : ""}>
        ${toolbarHtml}
        ${listWrap}
        <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
    </div>
</div>`;
};

// ------------------------------------------------------------ 结构化对象列表（object-list）

export interface ObjectListLabels {
    add: string;
    edit: string;
    delete: string;
    duplicate: string;
    moveUp: string;
    moveDown: string;
    dragHandle: string;
    empty: string;
    searchPlaceholder: string;
    countTemplate: string;
    clear: string;
}

export const objectListItemsHtml = (
    c: PanelClasses,
    encodedKey: string,
    records: readonly ObjectListRecord[],
    field: ObjectListField,
    labels: ObjectListLabels,
    options: {
        disabled?: boolean;
        filterQuery?: string;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const t = options.translate;
    const editable = field.editable !== false;
    const deletable = field.deletable !== false;
    const duplicatable = field.duplicatable === true;
    const sortable = field.sortable !== false;
    const draggable = sortable && field.draggable !== false && !options.disabled;
    const enabledField = field.enabledField;
    const minItems = typeof field.minItems === "number" && Number.isFinite(field.minItems) && field.minItems > 0 ?
        Math.floor(field.minItems) :
        0;
    const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
        Math.floor(field.maxItems) :
        undefined;
    const query = (options.filterQuery ?? "").trim().toLowerCase();

    const filtered = records
        .map((rec, index) => ({
            rec,
            index,
            titleText: resolveObjectRecordTitle(rec, index, field),
            subtitleText: resolveObjectRecordSubtitle(rec, index, field),
            badgeText: resolveObjectRecordBadge(rec, index, field),
        }))
        .filter(({titleText, subtitleText, badgeText}) => {
            if (!query) {
                return true;
            }
            return `${titleText} ${subtitleText} ${badgeText}`.toLowerCase().includes(query);
        });

    if (filtered.length === 0) {
        return `<div class="${c.objectListEmpty}">${escapeHtml(field.emptyText ? t(field.emptyText) : labels.empty)}</div>`;
    }

    const disabledAttr = options.disabled ? " disabled" : "";

    return filtered.map(({rec, index, titleText, subtitleText, badgeText}) => {
        const isEnabled = !enabledField || rec[enabledField] !== false;
        const canDragItem = draggable && !query;
        const handleHtml = draggable ?
            `<span class="${c.objectListHandle}" title="${escapeHtml(labels.dragHandle)}" aria-hidden="true">${DRAG_HANDLE_SVG}</span>` :
            "";
        const toggleHtml = enabledField ?
            `<input class="b3-switch ${c.objectListToggle}" type="checkbox" data-psp-olist-toggle="${escapedKey}" data-psp-index="${index}"${
                isEnabled ? " checked" : ""
            }${disabledAttr}/>` :
            "";
        const rawIcon = field.iconField && typeof rec[field.iconField] === "string" ? (rec[field.iconField] as string).trim() : "";
        const iconHtml = rawIcon ? renderSymbolOrEmoji(rawIcon, undefined, c.objectListIcon) : "";

        const actionBtns: string[] = [];
        if (sortable) {
            actionBtns.push(
                `<button class="${c.objectListBtn}" type="button" data-psp-olist-up="${escapedKey}" data-psp-index="${index}" aria-label="${
                    escapeHtml(labels.moveUp)
                }" title="${escapeHtml(labels.moveUp)}"${options.disabled || index === 0 ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconUp"></use></svg></button>`,
                `<button class="${c.objectListBtn}" type="button" data-psp-olist-down="${escapedKey}" data-psp-index="${index}" aria-label="${
                    escapeHtml(labels.moveDown)
                }" title="${escapeHtml(labels.moveDown)}"${options.disabled || index === records.length - 1 ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconDown"></use></svg></button>`,
            );
        }
        if (duplicatable) {
            const atMax = maxItems !== undefined && records.length >= maxItems;
            actionBtns.push(
                `<button class="${c.objectListBtn}" type="button" data-psp-olist-dup="${escapedKey}" data-psp-index="${index}" aria-label="${
                    escapeHtml(labels.duplicate)
                }" title="${escapeHtml(labels.duplicate)}"${options.disabled || atMax ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconCopy"></use></svg></button>`,
            );
        }
        if (editable) {
            actionBtns.push(
                `<button class="${c.objectListBtn}" type="button" data-psp-olist-edit="${escapedKey}" data-psp-index="${index}" aria-label="${
                    escapeHtml(labels.edit)
                }" title="${escapeHtml(labels.edit)}"${disabledAttr}><svg aria-hidden="true"><use xlink:href="#iconEdit"></use></svg></button>`,
            );
        }
        if (deletable) {
            const atMin = records.length <= minItems;
            actionBtns.push(
                `<button class="${c.objectListBtn}" type="button" data-psp-olist-del="${escapedKey}" data-psp-index="${index}" aria-label="${
                    escapeHtml(labels.delete)
                }" title="${escapeHtml(labels.delete)}"${options.disabled || atMin ? " disabled" : ""}><svg aria-hidden="true"><use xlink:href="#iconTrashcan"></use></svg></button>`,
            );
        }

        return `<div class="${c.objectListItem}${!isEnabled ? ` ${c.objectListItemDisabled}` : ""}" data-psp-olist-item="${escapedKey}" data-psp-index="${index}"${
            canDragItem ? ' draggable="true"' : ""
        }>
    ${handleHtml}
    ${toggleHtml}
    ${iconHtml}
    <div class="${c.objectListMain}">
        <div class="${c.objectListHeader}">
            <span class="${c.objectListTitle}">${escapeHtml(titleText)}</span>
            ${badgeText ? `<span class="b3-chip b3-chip--small ${c.objectListBadge}">${escapeHtml(badgeText)}</span>` : ""}
        </div>
        ${subtitleText ? `<div class="${c.objectListSubtitle}">${escapeHtml(subtitleText)}</div>` : ""}
    </div>
    ${actionBtns.length > 0 ? `<div class="${c.objectListItemActions}">${actionBtns.join("")}</div>` : ""}
</div>`;
    }).join("");
};

export const objectListRowHtml = (
    c: PanelClasses,
    encodedKey: string,
    title: string,
    records: readonly ObjectListRecord[],
    field: ObjectListField,
    labels: ObjectListLabels,
    options: {
        description?: string;
        disabled?: boolean;
        isChild?: boolean;
        richText?: boolean;
        translate: (key: string) => string;
    },
): string => {
    const escapedKey = escapeHtml(encodedKey);
    const t = options.translate;
    const addable = field.addable !== false;
    const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
        Math.floor(field.maxItems) :
        undefined;
    const atMax = maxItems !== undefined && records.length >= maxItems;
    const showSearch = field.searchable === true;
    const showCount = field.showCount === true;
    const disabledAttr = options.disabled ? " disabled" : "";

    const toolbarHtml = showSearch || showCount ?
        `<div class="${c.objectListToolbar}">
            ${
                showSearch ?
                    `<div class="${c.objectListSearch}">
                        <div class="${c.inputInner} fn__flex-1">
                            <input class="b3-text-field ${c.objectListSearchInput} ${c.inputHasClear}" type="text" autocomplete="off" spellcheck="false" data-psp-olist-search="${escapedKey}" placeholder="${
                                escapeHtml(field.searchPlaceholder ? t(field.searchPlaceholder) : labels.searchPlaceholder)
                            }"${disabledAttr}/>
                            <button class="${c.objectListSearchClear} fn__none" type="button" data-psp-olist-search-clear="${escapedKey}" aria-label="${
                                escapeHtml(labels.clear)
                            }" title="${escapeHtml(labels.clear)}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>
                        </div>
                    </div>` :
                    ""
            }
            ${
                showCount ?
                    `<span class="${c.objectListCount}" data-psp-olist-count="${escapedKey}">${
                        escapeHtml(labels.countTemplate.replace(/\{count\}/g, String(records.length)))
                    }</span>` :
                    ""
            }
        </div>` :
        "";

    const itemsInner = objectListItemsHtml(c, encodedKey, records, field, labels, {
        disabled: options.disabled,
        translate: t,
    });
    const maxH = typeof field.maxHeight === "number" && Number.isFinite(field.maxHeight) && field.maxHeight >= 80 ?
        Math.round(field.maxHeight) :
        undefined;
    const itemsBox = `<div class="${c.objectListItems}" data-psp-olist-items="${escapedKey}">${itemsInner}</div>`;
    const listWrap = maxH ?
        `<div class="${c.objectListScroll}" data-psp-scroll-lock="1" style="max-height:${maxH}px;">${itemsBox}</div>` :
        itemsBox;

    const addLabel = field.addLabel ? t(field.addLabel) : labels.add;
    const footerHtml = addable ?
        `<div class="${c.objectListFooter}">
            <button class="b3-button b3-button--outline" type="button" data-psp-olist-add="${escapedKey}"${
                options.disabled || atMax ? " disabled" : ""
            }><svg aria-hidden="true"><use xlink:href="#iconAdd"></use></svg>${escapeHtml(addLabel)}</button>
        </div>` :
        "";

    return `<div class="b3-label config-item${childCls(c, options.isChild !== false)} ${c.objectListRow}${extraClass(field.className)}" data-psp-row="${escapedKey}">
    ${mainHtml(c, title, options.description, options.richText !== false)}
    <div class="${c.objectList}" data-psp-olist="${escapedKey}"${options.disabled ? ' aria-disabled="true"' : ""}>
        ${toolbarHtml}
        ${listWrap}
        ${footerHtml}
        <div class="${c.fieldError} fn__none" data-psp-field-error="${escapedKey}" role="alert"></div>
    </div>
</div>`;
};

export const renderAlertBodyHtml = (
    c: PanelClasses,
    text: string,
    values: Record<string, string> = {},
    labels: Record<string, string> = {},
    richText = true,
    ownerDocument?: Document,
): string =>
    renderRichBlock(text, {
        values,
        labels,
        format: richText ? "rich" : "plain",
        tableWrapperClass: c.richTable,
        ownerDocument,
    });
