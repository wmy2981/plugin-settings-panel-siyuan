/**
 * Issue #6 新增与增强控件的交互控制器：
 * - `variables`（`text` / `textarea` 模板占位符快捷插入与展开收起）
 * - `alert`（语义提示条关闭）
 * - `duration`（单位换算、校验、清空、快捷预设）
 * - `date-range`（思源原生日期/时间选择桥接、起止/跨午夜校验、预设与清空）
 * - `schedule`（周期模式切换、时间选择、星期多选、Cron 校验与下次触发实时预览）
 * - `spacing`（四向间距等比/轴向联动、单位切换、预设与重置）
 * - `checkbox-group`（百级选项就地差量更新保留 `.b3-switch` 过渡动画、检索、全选/清空/反选、仅看已选与异步加载）
 * - `sortable-list`（勾选启用、上下移、拖拽排序、检索、批量操作与重置）
 * - `object-list`（行内开关、上下移、拖拽排序、复制、确认删除与跨窗口弹窗/移动端抽屉多字段编辑）
 */
import type {Dialog, Plugin} from "siyuan";
import {
    isDateRangeClearable,
    normalizeDateRangeValue,
    resolveDateRangePreset,
    validateDateRangeBounds,
    type DateRangeField,
} from "../core/date-range";
import {
    convertDuration,
    DURATION_UNITS,
    formatDurationNumber,
    isDurationUnit,
    normalizeDurationValue,
    pickBestDurationUnit,
    resolveDurationBounds,
    resolveDurationUnits,
    type DurationField,
} from "../core/duration";
import type {ErrorReporter} from "../core/error";
import {
    createDefaultObjectRecord,
    isSortableListIdsFormat,
    matchesCheckboxGroupQuery,
    normalizeCheckboxGroupValue,
    normalizeObjectListValue,
    normalizeObjectRecord,
    resolveObjectRecordBadge,
    resolveObjectRecordSubtitle,
    resolveObjectRecordTitle,
    resolveSortableListEntries,
    serializeSortableListEntries,
    type CheckboxGroupField,
    type ObjectListField,
    type SortableListField,
} from "../core/list-controls";
import {openColorPickerBridge, openDatePickerBridge} from "../core/pickers";
import {escapeHtml} from "../core/rich-text";
import {
    cronToSchedule,
    isScheduleCronFormat,
    normalizeScheduleObject,
    normalizeScheduleValue,
    resolveScheduleModes,
    scheduleToCron,
    validateCronExpression,
    type ScheduleField,
} from "../core/schedule";
import {
    applySpacingSideChange,
    clampSpacingNumber,
    normalizeSpacingValue,
    resolveSpacingPreset,
    shouldStoreSpacingLinked,
    shouldStoreSpacingUnit,
    SPACING_SIDES,
    type SpacingField,
} from "../core/spacing";
import type {ConfirmDialogOptions, MobileSheetDialogOptions} from "../core/window-bridge";
import type {
    CheckboxGroupOption,
    DateRangeValue,
    DurationUnit,
    NormalizedSettingsItem,
    ObjectListFieldSchema,
    ObjectListRecord,
    PanelActionContext,
    ScheduleIntervalUnit,
    ScheduleMode,
    ScheduleValue,
    SettingField,
    SettingsStoreAdapter,
    SortableListEntry,
    SortableListOption,
    SpacingSide,
    SpacingValue,
} from "../types";
import {MODAL_SCOPE_ATTR, type PanelClasses} from "./classes";
import {CHECK_ICON_SVG} from "./html";
import {
    checkboxGroupItemsHtml,
    formatSelectedCountText,
    objectListItemsHtml,
    scheduleBodyHtml,
    scheduleInnerHtml,
    schedulePreviewInnerHtml,
    sortableListItemsHtml,
    spacingInnerHtml,
    type CheckboxGroupLabels,
    type DateRangeLabels,
    type DurationLabels,
    type ObjectListLabels,
    type ScheduleLabels,
    type SortableListLabels,
    type SpacingLabels,
} from "./issue6-html";
import {escapeAttrValue, parseBindKey} from "./rows";

export interface PanelIssue6Host {
    readonly root: HTMLElement | undefined;
    readonly plugin: Plugin;
    readonly classes: PanelClasses;
    readonly scopeId: string;
    readonly store: SettingsStoreAdapter;
    readonly reporter: ErrorReporter;
    readonly items: readonly NormalizedSettingsItem[];
    findItem?(itemId: string): NormalizedSettingsItem | undefined;
    t(key: string, fallback?: string): string;
    isFrozen(): boolean;
    commitControl(encodedKey: string, value: unknown): void;
    queueTextInput?(input: HTMLInputElement | HTMLTextAreaElement, encodedKey: string): void;
    syncCodeEditor?(textarea: HTMLTextAreaElement): void;
    syncSegmentedTrack?(track: HTMLElement, animate: boolean): void;
    openMobileSheetDialog(options: MobileSheetDialogOptions): Dialog;
    confirmDialog(options: ConfirmDialogOptions): Dialog;
    buildActionContext(itemId: string): PanelActionContext;
    invalidateSearchIndex?(): void;
}

interface AsyncListState<T> {
    status: "loading" | "ready" | "error";
    options: T[];
    token: number;
}

interface CheckboxFilterState {
    query: string;
    selectedOnly: boolean;
}

export class PanelIssue6Controls {
    private readonly activeDialogs = new Set<Dialog>();
    private readonly activeHandles = new Set<{destroy(): void;}>();
    private readonly checkboxAsync = new Map<string, AsyncListState<CheckboxGroupOption>>();
    private readonly sortableAsync = new Map<string, AsyncListState<SortableListOption>>();
    private readonly checkboxFilters = new Map<string, CheckboxFilterState>();
    private readonly sortableFilters = new Map<string, string>();
    private readonly objectFilters = new Map<string, string>();
    private readonly openDateRangePickers = new WeakSet<HTMLElement>();
    private readonly dateRangeBlurCleanups = new Map<HTMLElement, () => void>();
    private dragState?: {kind: "slist" | "olist"; encoded: string; fromIndex: number;};

    constructor(private readonly host: PanelIssue6Host) {}

    dispose(): void {
        const dialogs = [...this.activeDialogs];
        this.activeDialogs.clear();
        dialogs.forEach((d) => this.host.reporter.guardSilent("issue6.dialog.destroy", () => d.destroy()));
        const handles = [...this.activeHandles];
        this.activeHandles.clear();
        handles.forEach((h) => this.host.reporter.guardSilent("issue6.picker.close", () => h.destroy()));
        this.dateRangeBlurCleanups.forEach((cleanup) => cleanup());
        this.dateRangeBlurCleanups.clear();
        this.checkboxFilters.clear();
        this.sortableFilters.clear();
        this.objectFilters.clear();
        this.dragState = undefined;
    }

    clearAsyncCache(): void {
        this.checkboxAsync.clear();
        this.sortableAsync.clear();
    }

    private findField<K extends SettingField["kind"]>(
        itemId: string,
        key: string,
        kind: K,
    ): Extract<SettingField, {kind: K;}> | undefined {
        const item = this.host.findItem ?
            this.host.findItem(itemId) :
            this.host.items.find((entry) => entry.id === itemId);
        return item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: K;}> => entry.kind === kind && entry.key === key,
        );
    }

    private setFieldError(container: HTMLElement, encoded: string, message: string): void {
        const errorEl = container.querySelector<HTMLElement>(
            `[data-psp-field-error="${escapeAttrValue(encoded)}"]`,
        );
        if (!errorEl) {
            return;
        }
        errorEl.textContent = message;
        errorEl.title = message;
        errorEl.classList.toggle("fn__none", !message);
        container.classList.toggle(this.host.classes.inputGroupInvalid, Boolean(message));
    }

    // ------------------------------------------------------------ 文案工厂

    durationLabels(): DurationLabels {
        return {
            unitLabel: (unit: DurationUnit) => this.host.t(`panel.duration.unit.${unit}`),
            clear: this.host.t("panel.common.clear"),
        };
    }

    dateRangeLabels(): DateRangeLabels {
        return {
            startPlaceholder: this.host.t("panel.dateRange.startPlaceholder"),
            endPlaceholder: this.host.t("panel.dateRange.endPlaceholder"),
            clear: this.host.t("panel.common.clear"),
        };
    }

    scheduleLabels(): ScheduleLabels {
        return {
            modeLabel: (mode: ScheduleMode) => this.host.t(`panel.schedule.mode.${mode}`),
            every: this.host.t("panel.schedule.every"),
            unitMinute: this.host.t("panel.schedule.unit.minute"),
            unitHour: this.host.t("panel.schedule.unit.hour"),
            atTime: this.host.t("panel.schedule.atTime"),
            onDay: this.host.t("panel.schedule.onDay"),
            daySuffix: this.host.t("panel.schedule.daySuffix"),
            weekdays: this.host.t("panel.schedule.weekdays"),
            weekdayShort: (day: number) => this.host.t(`panel.schedule.weekday.${day}`),
            cronLabel: this.host.t("panel.schedule.cronLabel"),
            nextRuns: this.host.t("panel.schedule.nextRuns"),
            disabledText: this.host.t("panel.schedule.disabled"),
        };
    }

    spacingLabels(): SpacingLabels {
        return {
            sideLabel: (side: SpacingSide) => this.host.t(`panel.spacing.${side}`),
            link: this.host.t("panel.spacing.link"),
            unlink: this.host.t("panel.spacing.unlink"),
            linkAxis: this.host.t("panel.spacing.linkAxis"),
            reset: this.host.t("panel.common.reset"),
        };
    }

    checkboxGroupLabels(): CheckboxGroupLabels {
        return {
            searchPlaceholder: this.host.t("panel.checkboxGroup.searchPlaceholder"),
            selectAll: this.host.t("panel.checkboxGroup.selectAll"),
            clearAll: this.host.t("panel.checkboxGroup.clearAll"),
            invert: this.host.t("panel.checkboxGroup.invert"),
            selectedOnly: this.host.t("panel.checkboxGroup.selectedOnly"),
            selectedCountTemplate: this.host.t("panel.checkboxGroup.selectedCount"),
            empty: this.host.t("panel.checkboxGroup.empty"),
            noMatch: this.host.t("panel.checkboxGroup.noMatch"),
            clear: this.host.t("panel.common.clear"),
        };
    }

    sortableListLabels(): SortableListLabels {
        return {
            searchPlaceholder: this.host.t("panel.checkboxGroup.searchPlaceholder"),
            selectAll: this.host.t("panel.checkboxGroup.selectAll"),
            clearAll: this.host.t("panel.checkboxGroup.clearAll"),
            invert: this.host.t("panel.checkboxGroup.invert"),
            enabledCountTemplate: this.host.t("panel.sortableList.enabledCount"),
            dragHandle: this.host.t("panel.sortableList.dragHandle"),
            moveUp: this.host.t("panel.common.moveUp"),
            moveDown: this.host.t("panel.common.moveDown"),
            reset: this.host.t("panel.common.reset"),
            locked: this.host.t("panel.sortableList.locked"),
            empty: this.host.t("panel.sortableList.empty"),
            clear: this.host.t("panel.common.clear"),
        };
    }

    objectListLabels(): ObjectListLabels {
        return {
            add: this.host.t("panel.common.add"),
            edit: this.host.t("panel.common.edit"),
            delete: this.host.t("panel.common.delete"),
            duplicate: this.host.t("panel.objectList.duplicate"),
            moveUp: this.host.t("panel.common.moveUp"),
            moveDown: this.host.t("panel.common.moveDown"),
            dragHandle: this.host.t("panel.sortableList.dragHandle"),
            empty: this.host.t("panel.objectList.empty"),
            searchPlaceholder: this.host.t("panel.checkboxGroup.searchPlaceholder"),
            countTemplate: this.host.t("panel.objectList.count"),
            clear: this.host.t("panel.common.clear"),
        };
    }

    // ------------------------------------------------------------ 异步选项查询与加载

    resolveCheckboxGroupOptions(
        encoded: string,
        field: CheckboxGroupField,
    ): {status: "loading" | "ready" | "error"; options: CheckboxGroupOption[];} {
        if (!field.optionsProvider) {
            return {status: "ready", options: field.options ?? []};
        }
        const cached = this.checkboxAsync.get(encoded);
        if (cached) {
            return {status: cached.status, options: cached.options};
        }
        try {
            const raw = field.optionsProvider();
            if (Array.isArray(raw)) {
                const state: AsyncListState<CheckboxGroupOption> = {status: "ready", options: raw, token: 0};
                this.checkboxAsync.set(encoded, state);
                return {status: "ready", options: raw};
            }
            const token = 1;
            this.checkboxAsync.set(encoded, {status: "loading", options: field.options ?? [], token});
            void Promise.resolve(raw)
                .then((list) => {
                    const current = this.checkboxAsync.get(encoded);
                    if (!current || current.token !== token) {
                        return;
                    }
                    this.checkboxAsync.set(encoded, {status: "ready", options: Array.isArray(list) ? list : [], token});
                    this.refreshCheckboxGroupDom(encoded);
                    this.host.invalidateSearchIndex?.();
                })
                .catch((error) => {
                    this.host.reporter.report(`checkbox-group.${encoded}.optionsProvider`, error, false);
                    const current = this.checkboxAsync.get(encoded);
                    if (!current || current.token !== token) {
                        return;
                    }
                    this.checkboxAsync.set(encoded, {status: "error", options: field.options ?? [], token});
                    this.refreshCheckboxGroupDom(encoded);
                });
            return {status: "loading", options: field.options ?? []};
        } catch (error) {
            this.host.reporter.report(`checkbox-group.${encoded}.optionsProvider`, error, false);
            this.checkboxAsync.set(encoded, {status: "error", options: field.options ?? [], token: 0});
            return {status: "error", options: field.options ?? []};
        }
    }

    resolveSortableListOptions(
        encoded: string,
        field: SortableListField,
    ): {status: "loading" | "ready" | "error"; options: SortableListOption[];} {
        if (!field.optionsProvider) {
            return {status: "ready", options: field.options ?? []};
        }
        const cached = this.sortableAsync.get(encoded);
        if (cached) {
            return {status: cached.status, options: cached.options};
        }
        try {
            const raw = field.optionsProvider();
            if (Array.isArray(raw)) {
                this.sortableAsync.set(encoded, {status: "ready", options: raw, token: 0});
                return {status: "ready", options: raw};
            }
            const token = 1;
            this.sortableAsync.set(encoded, {status: "loading", options: field.options ?? [], token});
            void Promise.resolve(raw)
                .then((list) => {
                    const current = this.sortableAsync.get(encoded);
                    if (!current || current.token !== token) {
                        return;
                    }
                    this.sortableAsync.set(encoded, {status: "ready", options: Array.isArray(list) ? list : [], token});
                    this.refreshSortableListDom(encoded);
                    this.host.invalidateSearchIndex?.();
                })
                .catch((error) => {
                    this.host.reporter.report(`sortable-list.${encoded}.optionsProvider`, error, false);
                    const current = this.sortableAsync.get(encoded);
                    if (!current || current.token !== token) {
                        return;
                    }
                    this.sortableAsync.set(encoded, {status: "error", options: field.options ?? [], token});
                    this.refreshSortableListDom(encoded);
                });
            return {status: "loading", options: field.options ?? []};
        } catch (error) {
            this.host.reporter.report(`sortable-list.${encoded}.optionsProvider`, error, false);
            this.sortableAsync.set(encoded, {status: "error", options: field.options ?? [], token: 0});
            return {status: "error", options: field.options ?? []};
        }
    }

    retryAsyncList(kind: "checkbox-group" | "sortable-list", encoded: string): void {
        if (kind === "checkbox-group") {
            this.checkboxAsync.delete(encoded);
            const [itemId, key] = parseBindKey(encoded);
            const field = this.findField(itemId, key, "checkbox-group");
            if (field) {
                this.resolveCheckboxGroupOptions(encoded, field);
                this.refreshCheckboxGroupDom(encoded);
            }
            return;
        }
        this.sortableAsync.delete(encoded);
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "sortable-list");
        if (field) {
            this.resolveSortableListOptions(encoded, field);
            this.refreshSortableListDom(encoded);
        }
    }

    // ------------------------------------------------------------ 事件绑定入口

    bind(scope: HTMLElement): void {
        scope.addEventListener("click", (event) => this.handleClick(event, scope));
        scope.addEventListener("input", (event) => this.handleInput(event, scope));
        scope.addEventListener("change", (event) => this.handleChange(event, scope));
        scope.addEventListener("focusout", (event) => this.handleFocusOut(event, scope));
        scope.addEventListener("keydown", (event) => this.handleKeyDown(event, scope));
        scope.addEventListener("dragstart", (event) => this.handleDragStart(event, scope));
        scope.addEventListener("dragover", (event) => this.handleDragOver(event, scope));
        scope.addEventListener("dragleave", (event) => this.handleDragLeave(event, scope));
        scope.addEventListener("drop", (event) => this.handleDrop(event, scope));
        scope.addEventListener("dragend", () => this.clearDragVisuals(scope));
    }

    // ------------------------------------------------------------ 点击事件分发

    private handleClick(event: MouseEvent, scope: HTMLElement): void {
        const target = event.target as HTMLElement | null;
        if (!target || typeof target.closest !== "function") {
            return;
        }

        // 1. 模板变量芯片插入 / 展开收起
        const varBtn = target.closest<HTMLButtonElement>("[data-psp-var-insert]");
        if (varBtn && scope.contains(varBtn) && !varBtn.disabled) {
            const encoded = varBtn.dataset.pspVarInsert;
            const token = varBtn.dataset.pspVarToken ?? "";
            const mode = (varBtn.dataset.pspVarMode ?? "cursor") as "cursor" | "append" | "replace";
            if (encoded && token) {
                this.insertTemplateVariable(scope, encoded, token, mode);
            }
            return;
        }
        const varToggle = target.closest<HTMLButtonElement>("[data-psp-var-toggle]");
        if (varToggle && scope.contains(varToggle) && !varToggle.disabled) {
            const bar = varToggle.closest<HTMLElement>("[data-psp-variables]");
            if (bar) {
                const expanded = varToggle.getAttribute("aria-expanded") === "true";
                const next = !expanded;
                varToggle.setAttribute("aria-expanded", next ? "true" : "false");
                varToggle.textContent = next ?
                    (varToggle.dataset.pspLessLabel ?? "") :
                    (varToggle.dataset.pspMoreLabel ?? "");
                bar.querySelectorAll<HTMLElement>("[data-psp-var-overflow]").forEach((chip) => {
                    chip.classList.toggle("fn__none", !next);
                });
            }
            return;
        }

        // 2. alert 关闭按钮
        const alertClose = target.closest<HTMLButtonElement>("[data-psp-alert-close]");
        if (alertClose && scope.contains(alertClose)) {
            const encoded = alertClose.dataset.pspAlertClose;
            if (encoded) {
                const row = alertClose.closest<HTMLElement>(".config-item");
                row?.classList.add("fn__none");
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "alert");
                if (field?.onClose) {
                    this.host.reporter.guardSilent(`alert.${encoded}.onClose`, () =>
                        field.onClose!(this.host.buildActionContext(itemId))
                    );
                }
            }
            return;
        }

        if (this.host.isFrozen()) {
            return;
        }

        // 3. duration 清空 / 预设
        const durClear = target.closest<HTMLButtonElement>("[data-psp-duration-clear]");
        if (durClear && scope.contains(durClear) && !durClear.disabled) {
            const encoded = durClear.dataset.pspDurationClear;
            const wrap = durClear.closest<HTMLElement>("[data-psp-duration-wrap]");
            if (encoded && wrap) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "duration");
                if (field) {
                    const {min} = resolveDurationBounds(field);
                    this.commitDuration(wrap, encoded, field, min, undefined, true);
                }
            }
            return;
        }
        const durPreset = target.closest<HTMLButtonElement>("[data-psp-duration-preset]");
        if (durPreset && scope.contains(durPreset) && !durPreset.disabled) {
            const encoded = durPreset.dataset.pspDurationPreset;
            const wrap = durPreset.closest<HTMLElement>("[data-psp-duration-wrap]");
            const val = Number(durPreset.dataset.pspDurationValue);
            const unitRaw = durPreset.dataset.pspDurationUnit;
            if (encoded && wrap && Number.isFinite(val)) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "duration");
                if (field) {
                    const unit = isDurationUnit(unitRaw) ? unitRaw : undefined;
                    this.commitDuration(wrap, encoded, field, val, unit, true);
                }
            }
            return;
        }

        // 4. date-range 触发器 / 清空 / 预设
        const drTrigger = target.closest<HTMLButtonElement>("[data-psp-daterange-trigger]");
        if (drTrigger && scope.contains(drTrigger) && !drTrigger.disabled) {
            const encoded = drTrigger.dataset.pspDaterangeTrigger;
            const bound = drTrigger.dataset.pspDrBound as "start" | "end" | undefined;
            const wrap = drTrigger.closest<HTMLElement>("[data-psp-daterange-wrap]");
            if (encoded && bound && wrap) {
                this.openDateRangePicker(wrap, drTrigger, encoded, bound);
            }
            return;
        }
        const drClear = target.closest<HTMLButtonElement>("[data-psp-daterange-clear]");
        if (drClear && scope.contains(drClear) && !drClear.disabled) {
            const encoded = drClear.dataset.pspDaterangeClear;
            const wrap = drClear.closest<HTMLElement>("[data-psp-daterange-wrap]");
            if (encoded && wrap) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "date-range");
                if (field && isDateRangeClearable(field)) {
                    this.commitDateRange(wrap, encoded, field, {start: "", end: ""});
                }
            }
            return;
        }
        const drPreset = target.closest<HTMLButtonElement>("[data-psp-daterange-preset]");
        if (drPreset && scope.contains(drPreset) && !drPreset.disabled) {
            const encoded = drPreset.dataset.pspDaterangePreset;
            const idx = Number(drPreset.dataset.pspPresetIndex);
            const wrap = drPreset.closest<HTMLElement>("[data-psp-daterange-wrap]");
            if (encoded && wrap && Number.isInteger(idx)) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "date-range");
                const preset = field?.presets?.[idx];
                if (field && preset) {
                    this.commitDateRange(wrap, encoded, field, resolveDateRangePreset(preset));
                }
            }
            return;
        }

        // 5. schedule 模式切换 / 时间选择 / 星期切换 / 预设
        const schedMode = target.closest<HTMLButtonElement>("[data-psp-schedule-mode]");
        if (schedMode && scope.contains(schedMode) && !schedMode.disabled) {
            const encoded = schedMode.dataset.pspScheduleMode;
            const nextMode = schedMode.dataset.pspMode as ScheduleMode | undefined;
            const wrap = schedMode.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && nextMode && wrap) {
                this.updateSchedule(wrap, encoded, (cur) => ({...cur, mode: nextMode}));
            }
            return;
        }
        const schedTime = target.closest<HTMLButtonElement>("[data-psp-schedule-time]");
        if (schedTime && scope.contains(schedTime) && !schedTime.disabled) {
            const encoded = schedTime.dataset.pspScheduleTime;
            const wrap = schedTime.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                this.openScheduleTimePicker(wrap, schedTime, encoded);
            }
            return;
        }
        const schedDay = target.closest<HTMLButtonElement>("[data-psp-schedule-weekday]");
        if (schedDay && scope.contains(schedDay) && !schedDay.disabled) {
            const encoded = schedDay.dataset.pspScheduleWeekday;
            const day = Number(schedDay.dataset.pspWeekday);
            const wrap = schedDay.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap && Number.isInteger(day)) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "schedule");
                if (field) {
                    this.updateSchedule(wrap, encoded, (cur) => {
                        const existing = new Set(cur.weekdays ?? [1]);
                        if (field.allowMultipleWeekdays === false) {
                            return {...cur, weekdays: [day]};
                        }
                        if (existing.has(day)) {
                            if (existing.size > 1) {
                                existing.delete(day);
                            }
                        } else {
                            existing.add(day);
                        }
                        return {...cur, weekdays: [...existing].sort((a, b) => a - b)};
                    });
                }
            }
            return;
        }
        const schedPreset = target.closest<HTMLButtonElement>("[data-psp-schedule-preset]");
        if (schedPreset && scope.contains(schedPreset) && !schedPreset.disabled) {
            const encoded = schedPreset.dataset.pspSchedulePreset;
            const idx = Number(schedPreset.dataset.pspPresetIndex);
            const wrap = schedPreset.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap && Number.isInteger(idx)) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "schedule");
                const preset = field?.presets?.[idx];
                if (field && preset) {
                    const modes = resolveScheduleModes(field);
                    const nextObj = typeof preset.value === "string" ?
                        normalizeScheduleObject(cronToSchedule(preset.value, modes), field) :
                        normalizeScheduleObject({...preset.value, enabled: true}, field);
                    this.commitScheduleObj(wrap, encoded, field, nextObj);
                }
            }
            return;
        }

        // 6. spacing 联动开关 / 预设 / 重置
        const spLink = target.closest<HTMLButtonElement>("[data-psp-spacing-link]");
        if (spLink && scope.contains(spLink) && !spLink.disabled) {
            const encoded = spLink.dataset.pspSpacingLink;
            const wrap = spLink.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && wrap) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "spacing");
                if (field) {
                    const nextLinked = wrap.dataset.pspSpacingLinked !== "1";
                    wrap.dataset.pspSpacingLinked = nextLinked ? "1" : "0";
                    const cur = normalizeSpacingValue(this.host.store.get(itemId)[key], field).value;
                    const updated: SpacingValue = shouldStoreSpacingLinked(field) ?
                        {...cur, linked: nextLinked} :
                        cur;
                    this.renderSpacingWrap(wrap, encoded, field, updated, nextLinked);
                    if (shouldStoreSpacingLinked(field)) {
                        this.host.commitControl(encoded, updated);
                    }
                }
            }
            return;
        }
        const spPreset = target.closest<HTMLButtonElement>("[data-psp-spacing-preset]");
        if (spPreset && scope.contains(spPreset) && !spPreset.disabled) {
            const encoded = spPreset.dataset.pspSpacingPreset;
            const idx = Number(spPreset.dataset.pspPresetIndex);
            const wrap = spPreset.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && wrap && Number.isInteger(idx)) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "spacing");
                const preset = field?.presets?.[idx];
                if (field && preset) {
                    const cur = normalizeSpacingValue(this.host.store.get(itemId)[key], field).value;
                    const next = resolveSpacingPreset(preset, cur, field);
                    this.commitSpacing(wrap, encoded, field, next);
                }
            }
            return;
        }
        const spReset = target.closest<HTMLButtonElement>("[data-psp-spacing-reset]");
        if (spReset && scope.contains(spReset) && !spReset.disabled) {
            const encoded = spReset.dataset.pspSpacingReset;
            const wrap = spReset.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && wrap) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "spacing");
                if (field) {
                    const def = normalizeSpacingValue(field.default, field).value;
                    this.commitSpacing(wrap, encoded, field, def);
                }
            }
            return;
        }

        // 7. checkbox-group 点击勾选（checkbox 模式）/ 搜索清空 / 仅看已选 / 批量操作 / 重试
        const cbOption = target.closest<HTMLButtonElement>('button[data-psp-cbgroup-option]');
        if (cbOption && scope.contains(cbOption) && !cbOption.disabled) {
            const encoded = cbOption.dataset.pspCbgroupKey;
            const val = cbOption.dataset.pspCbgroupOption;
            const container = cbOption.closest<HTMLElement>("[data-psp-cbgroup]");
            if (encoded && val !== undefined && container && container.getAttribute("aria-disabled") !== "true") {
                this.toggleCheckboxGroupOption(container, encoded, val);
            }
            return;
        }
        const cbSearchClear = target.closest<HTMLButtonElement>("[data-psp-cbgroup-search-clear]");
        if (cbSearchClear && scope.contains(cbSearchClear)) {
            const encoded = cbSearchClear.dataset.pspCbgroupSearchClear;
            const container = cbSearchClear.closest<HTMLElement>("[data-psp-cbgroup]");
            if (encoded && container) {
                const input = container.querySelector<HTMLInputElement>("[data-psp-cbgroup-search]");
                if (input) {
                    input.value = "";
                }
                const state = this.checkboxFilters.get(encoded) ?? {query: "", selectedOnly: false};
                state.query = "";
                this.checkboxFilters.set(encoded, state);
                cbSearchClear.classList.add("fn__none");
                this.refreshCheckboxGroupDom(encoded);
                input?.focus();
            }
            return;
        }
        const cbSelectedOnly = target.closest<HTMLButtonElement>("[data-psp-cbgroup-selected-only]");
        if (cbSelectedOnly && scope.contains(cbSelectedOnly) && !cbSelectedOnly.disabled) {
            const encoded = cbSelectedOnly.dataset.pspCbgroupSelectedOnly;
            if (encoded) {
                const state = this.checkboxFilters.get(encoded) ?? {query: "", selectedOnly: false};
                state.selectedOnly = !state.selectedOnly;
                this.checkboxFilters.set(encoded, state);
                cbSelectedOnly.setAttribute("aria-pressed", state.selectedOnly ? "true" : "false");
                cbSelectedOnly.classList.toggle(this.host.classes.checkboxGroupActionBtnActive, state.selectedOnly);
                this.refreshCheckboxGroupDom(encoded);
            }
            return;
        }
        const cbBatch = target.closest<HTMLButtonElement>("[data-psp-cbgroup-batch]");
        if (cbBatch && scope.contains(cbBatch) && !cbBatch.disabled) {
            const encoded = cbBatch.dataset.pspCbgroupBatch;
            const action = cbBatch.dataset.pspBatchAction as "all" | "clear" | "invert" | undefined;
            const container = cbBatch.closest<HTMLElement>("[data-psp-cbgroup]");
            if (encoded && action && container) {
                this.applyCheckboxGroupBatch(container, encoded, action);
            }
            return;
        }

        // 8. sortable-list 勾选 / 上下移 / 搜索清空 / 批量 / 重置
        const slToggleBtn = target.closest<HTMLButtonElement>('button[data-psp-slist-toggle]');
        if (slToggleBtn && scope.contains(slToggleBtn) && !slToggleBtn.disabled) {
            const encoded = slToggleBtn.dataset.pspSlistToggle;
            const index = Number(slToggleBtn.dataset.pspIndex);
            const container = slToggleBtn.closest<HTMLElement>("[data-psp-slist]");
            if (encoded && container && Number.isInteger(index)) {
                this.toggleSortableListItem(container, encoded, index);
            }
            return;
        }
        const slUp = target.closest<HTMLButtonElement>("[data-psp-slist-up]");
        if (slUp && scope.contains(slUp) && !slUp.disabled) {
            const encoded = slUp.dataset.pspSlistUp;
            const index = Number(slUp.dataset.pspIndex);
            const container = slUp.closest<HTMLElement>("[data-psp-slist]");
            if (encoded && container && Number.isInteger(index)) {
                this.moveSortableListItem(container, encoded, index, index - 1);
            }
            return;
        }
        const slDown = target.closest<HTMLButtonElement>("[data-psp-slist-down]");
        if (slDown && scope.contains(slDown) && !slDown.disabled) {
            const encoded = slDown.dataset.pspSlistDown;
            const index = Number(slDown.dataset.pspIndex);
            const container = slDown.closest<HTMLElement>("[data-psp-slist]");
            if (encoded && container && Number.isInteger(index)) {
                this.moveSortableListItem(container, encoded, index, index + 1);
            }
            return;
        }
        const slBatch = target.closest<HTMLButtonElement>("[data-psp-slist-batch]");
        if (slBatch && scope.contains(slBatch) && !slBatch.disabled) {
            const encoded = slBatch.dataset.pspSlistBatch;
            const action = slBatch.dataset.pspBatchAction as "all" | "clear" | "invert" | undefined;
            const container = slBatch.closest<HTMLElement>("[data-psp-slist]");
            if (encoded && action && container) {
                this.applySortableListBatch(container, encoded, action);
            }
            return;
        }
        const slReset = target.closest<HTMLButtonElement>("[data-psp-slist-reset]");
        if (slReset && scope.contains(slReset) && !slReset.disabled) {
            const encoded = slReset.dataset.pspSlistReset;
            const container = slReset.closest<HTMLElement>("[data-psp-slist]");
            if (encoded && container) {
                this.resetSortableList(container, encoded);
            }
            return;
        }
        const slSearchClear = target.closest<HTMLButtonElement>("[data-psp-slist-search-clear]");
        if (slSearchClear && scope.contains(slSearchClear)) {
            const encoded = slSearchClear.dataset.pspSlistSearchClear;
            const container = slSearchClear.closest<HTMLElement>("[data-psp-slist]");
            if (encoded && container) {
                const input = container.querySelector<HTMLInputElement>("[data-psp-slist-search]");
                if (input) {
                    input.value = "";
                }
                this.sortableFilters.set(encoded, "");
                slSearchClear.classList.add("fn__none");
                this.refreshSortableListDom(encoded);
                input?.focus();
            }
            return;
        }

        // 9. object-list 新增 / 编辑 / 复制 / 删除 / 上下移 / 搜索清空
        const olAdd = target.closest<HTMLButtonElement>("[data-psp-olist-add]");
        if (olAdd && scope.contains(olAdd) && !olAdd.disabled) {
            const encoded = olAdd.dataset.pspOlistAdd;
            const container = olAdd.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container) {
                this.openObjectListModal(container, encoded, -1);
            }
            return;
        }
        const olEdit = target.closest<HTMLButtonElement>("[data-psp-olist-edit]");
        if (olEdit && scope.contains(olEdit) && !olEdit.disabled) {
            const encoded = olEdit.dataset.pspOlistEdit;
            const index = Number(olEdit.dataset.pspIndex);
            const container = olEdit.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container && Number.isInteger(index)) {
                this.openObjectListModal(container, encoded, index);
            }
            return;
        }
        const olDup = target.closest<HTMLButtonElement>("[data-psp-olist-dup]");
        if (olDup && scope.contains(olDup) && !olDup.disabled) {
            const encoded = olDup.dataset.pspOlistDup;
            const index = Number(olDup.dataset.pspIndex);
            const container = olDup.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container && Number.isInteger(index)) {
                this.duplicateObjectListItem(container, encoded, index);
            }
            return;
        }
        const olDel = target.closest<HTMLButtonElement>("[data-psp-olist-del]");
        if (olDel && scope.contains(olDel) && !olDel.disabled) {
            const encoded = olDel.dataset.pspOlistDel;
            const index = Number(olDel.dataset.pspIndex);
            const container = olDel.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container && Number.isInteger(index)) {
                this.deleteObjectListItem(container, encoded, index);
            }
            return;
        }
        const olUp = target.closest<HTMLButtonElement>("[data-psp-olist-up]");
        if (olUp && scope.contains(olUp) && !olUp.disabled) {
            const encoded = olUp.dataset.pspOlistUp;
            const index = Number(olUp.dataset.pspIndex);
            const container = olUp.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container && Number.isInteger(index)) {
                this.moveObjectListItem(container, encoded, index, index - 1);
            }
            return;
        }
        const olDown = target.closest<HTMLButtonElement>("[data-psp-olist-down]");
        if (olDown && scope.contains(olDown) && !olDown.disabled) {
            const encoded = olDown.dataset.pspOlistDown;
            const index = Number(olDown.dataset.pspIndex);
            const container = olDown.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container && Number.isInteger(index)) {
                this.moveObjectListItem(container, encoded, index, index + 1);
            }
            return;
        }
        const olSearchClear = target.closest<HTMLButtonElement>("[data-psp-olist-search-clear]");
        if (olSearchClear && scope.contains(olSearchClear)) {
            const encoded = olSearchClear.dataset.pspOlistSearchClear;
            const container = olSearchClear.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container) {
                const input = container.querySelector<HTMLInputElement>("[data-psp-olist-search]");
                if (input) {
                    input.value = "";
                }
                this.objectFilters.set(encoded, "");
                olSearchClear.classList.add("fn__none");
                this.refreshObjectListDom(encoded);
                input?.focus();
            }
            return;
        }

        // 10. 异步重试按钮
        const retryBtn = target.closest<HTMLButtonElement>("[data-psp-issue6-retry]");
        if (retryBtn && scope.contains(retryBtn)) {
            const kind = retryBtn.dataset.pspIssue6Retry as "checkbox-group" | "sortable-list" | undefined;
            const encoded = retryBtn.dataset.pspRetryKey;
            if (kind && encoded) {
                this.retryAsyncList(kind, encoded);
            }
        }
    }

    // ------------------------------------------------------------ 输入事件分发

    private handleInput(event: Event, scope: HTMLElement): void {
        const target = event.target as HTMLElement | null;
        if (!target || !scope.contains(target)) {
            return;
        }
        const cbSearch = target.closest<HTMLInputElement>("[data-psp-cbgroup-search]");
        if (cbSearch) {
            const encoded = cbSearch.dataset.pspCbgroupSearch;
            if (encoded) {
                const state = this.checkboxFilters.get(encoded) ?? {query: "", selectedOnly: false};
                state.query = cbSearch.value;
                this.checkboxFilters.set(encoded, state);
                const clearBtn = cbSearch.parentElement?.querySelector<HTMLElement>("[data-psp-cbgroup-search-clear]");
                clearBtn?.classList.toggle("fn__none", cbSearch.value === "");
                this.refreshCheckboxGroupDom(encoded);
            }
            return;
        }
        const slSearch = target.closest<HTMLInputElement>("[data-psp-slist-search]");
        if (slSearch) {
            const encoded = slSearch.dataset.pspSlistSearch;
            if (encoded) {
                this.sortableFilters.set(encoded, slSearch.value);
                const clearBtn = slSearch.parentElement?.querySelector<HTMLElement>("[data-psp-slist-search-clear]");
                clearBtn?.classList.toggle("fn__none", slSearch.value === "");
                this.refreshSortableListDom(encoded);
            }
            return;
        }
        const olSearch = target.closest<HTMLInputElement>("[data-psp-olist-search]");
        if (olSearch) {
            const encoded = olSearch.dataset.pspOlistSearch;
            if (encoded) {
                this.objectFilters.set(encoded, olSearch.value);
                const clearBtn = olSearch.parentElement?.querySelector<HTMLElement>("[data-psp-olist-search-clear]");
                clearBtn?.classList.toggle("fn__none", olSearch.value === "");
                this.refreshObjectListDom(encoded);
            }
            return;
        }

        if (this.host.isFrozen()) {
            return;
        }

        // 输入过程中仅清除旧错误与做无报错联动预览，所有校验统一延后至失焦 / Enter / 提交时执行，避免误触发
        const durInput = target.closest<HTMLInputElement>("[data-psp-duration-input]");
        if (durInput) {
            const encoded = durInput.dataset.pspDurationInput;
            const wrap = durInput.closest<HTMLElement>("[data-psp-duration-wrap]");
            if (encoded && wrap) {
                this.setFieldError(wrap, encoded, "");
                this.previewDurationHint(wrap, encoded);
            }
            return;
        }

        const spInput = target.closest<HTMLInputElement>("[data-psp-spacing-input]");
        if (spInput) {
            const encoded = spInput.dataset.pspSpacingInput;
            const side = spInput.dataset.pspSide as SpacingSide | undefined;
            const wrap = spInput.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && side && wrap) {
                this.setFieldError(wrap, encoded, "");
                this.previewSpacingLinkedInput(wrap, encoded, side, spInput.value);
            }
            return;
        }

        const schedCron = target.closest<HTMLInputElement>("[data-psp-schedule-cron]");
        if (schedCron) {
            const encoded = schedCron.dataset.pspScheduleCron;
            const wrap = schedCron.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                this.setFieldError(wrap, encoded, "");
            }
            return;
        }

        const schedInterval = target.closest<HTMLInputElement>("[data-psp-schedule-interval]");
        if (schedInterval) {
            const encoded = schedInterval.dataset.pspScheduleInterval;
            const wrap = schedInterval.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                this.setFieldError(wrap, encoded, "");
            }
        }
    }

    // ------------------------------------------------------------ 失焦与回车校验提交

    private handleFocusOut(event: FocusEvent, scope: HTMLElement): void {
        if (this.host.isFrozen()) {
            return;
        }
        const target = event.target as HTMLElement | null;
        if (!target || !scope.contains(target)) {
            return;
        }
        const related = event.relatedTarget as Node | null;

        const durInput = target.closest<HTMLInputElement>("[data-psp-duration-input]");
        if (durInput) {
            const encoded = durInput.dataset.pspDurationInput;
            const wrap = durInput.closest<HTMLElement>("[data-psp-duration-wrap]");
            if (encoded && wrap) {
                this.handleDurationInputChange(wrap, encoded);
            }
            return;
        }

        const spInput = target.closest<HTMLInputElement>("[data-psp-spacing-input]");
        if (spInput) {
            const encoded = spInput.dataset.pspSpacingInput;
            const side = spInput.dataset.pspSide as SpacingSide | undefined;
            const wrap = spInput.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && side && wrap) {
                this.handleSpacingSideInput(wrap, encoded, side, spInput.value);
            }
            return;
        }

        const schedCron = target.closest<HTMLInputElement>("[data-psp-schedule-cron]");
        if (schedCron) {
            const encoded = schedCron.dataset.pspScheduleCron;
            const wrap = schedCron.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                this.commitScheduleCronInput(wrap, encoded, schedCron.value);
            }
            return;
        }

        const drWrap = target.closest<HTMLElement>("[data-psp-daterange-wrap]");
        if (drWrap && drWrap.dataset.pspDrDraft === "1" && !this.openDateRangePickers.has(drWrap)) {
            if (related && drWrap.contains(related)) {
                return;
            }
            const encoded = drWrap.dataset.pspDaterangeWrap;
            if (encoded) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "date-range");
                if (field) {
                    const draftVal: DateRangeValue = {
                        start: drWrap.dataset.pspDrStart ?? "",
                        end: drWrap.dataset.pspDrEnd ?? "",
                    };
                    this.commitDateRange(drWrap, encoded, field, draftVal, true);
                }
            }
        }
    }

    private handleKeyDown(event: KeyboardEvent, scope: HTMLElement): void {
        if (event.isComposing || event.key !== "Enter" || this.host.isFrozen()) {
            return;
        }
        const target = event.target as HTMLElement | null;
        if (!target || !scope.contains(target)) {
            return;
        }
        const durInput = target.closest<HTMLInputElement>("[data-psp-duration-input]");
        if (durInput) {
            const encoded = durInput.dataset.pspDurationInput;
            const wrap = durInput.closest<HTMLElement>("[data-psp-duration-wrap]");
            if (encoded && wrap) {
                event.preventDefault();
                this.handleDurationInputChange(wrap, encoded);
            }
            return;
        }
        const spInput = target.closest<HTMLInputElement>("[data-psp-spacing-input]");
        if (spInput) {
            const encoded = spInput.dataset.pspSpacingInput;
            const side = spInput.dataset.pspSide as SpacingSide | undefined;
            const wrap = spInput.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && side && wrap) {
                event.preventDefault();
                this.handleSpacingSideInput(wrap, encoded, side, spInput.value);
            }
            return;
        }
        const schedCron = target.closest<HTMLInputElement>("[data-psp-schedule-cron]");
        if (schedCron) {
            const encoded = schedCron.dataset.pspScheduleCron;
            const wrap = schedCron.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                event.preventDefault();
                this.commitScheduleCronInput(wrap, encoded, schedCron.value);
            }
        }
    }

    private commitScheduleCronInput(wrap: HTMLElement, encoded: string, rawValue: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "schedule");
        if (!field) {
            return;
        }
        const rawCron = rawValue.trim();
        if (!validateCronExpression(rawCron)) {
            this.setFieldError(wrap, encoded, this.host.t("panel.schedule.cronInvalid"));
            return;
        }
        this.setFieldError(wrap, encoded, "");
        this.updateSchedule(wrap, encoded, (cur) => ({...cur, mode: "cron", cron: rawCron}));
    }

    // ------------------------------------------------------------ Change 事件分发

    private handleChange(event: Event, scope: HTMLElement): void {
        const target = event.target as HTMLElement | null;
        if (!target || !scope.contains(target) || this.host.isFrozen()) {
            return;
        }

        // checkbox-group switch 模式
        const cbSwitch = target.closest<HTMLInputElement>('input[data-psp-cbgroup-input]');
        if (cbSwitch) {
            const label = cbSwitch.closest<HTMLElement>("[data-psp-cbgroup-option]");
            const container = cbSwitch.closest<HTMLElement>("[data-psp-cbgroup]");
            const encoded = label?.dataset.pspCbgroupKey;
            const val = cbSwitch.dataset.pspCbgroupInput;
            if (encoded && val !== undefined && container && container.getAttribute("aria-disabled") !== "true") {
                this.toggleCheckboxGroupOption(container, encoded, val, cbSwitch.checked);
            }
            return;
        }

        // sortable-list switch 模式
        const slSwitch = target.closest<HTMLInputElement>('input[data-psp-slist-toggle]');
        if (slSwitch) {
            const encoded = slSwitch.dataset.pspSlistToggle;
            const index = Number(slSwitch.dataset.pspIndex);
            const container = slSwitch.closest<HTMLElement>("[data-psp-slist]");
            if (encoded && container && Number.isInteger(index)) {
                this.toggleSortableListItem(container, encoded, index, slSwitch.checked);
            }
            return;
        }

        // object-list 行内开关
        const olSwitch = target.closest<HTMLInputElement>("[data-psp-olist-toggle]");
        if (olSwitch) {
            const encoded = olSwitch.dataset.pspOlistToggle;
            const index = Number(olSwitch.dataset.pspIndex);
            const container = olSwitch.closest<HTMLElement>("[data-psp-olist]");
            if (encoded && container && Number.isInteger(index)) {
                this.toggleObjectListItem(container, encoded, index, olSwitch.checked);
            }
            return;
        }

        // duration 数值失焦/变更 & 单位切换
        const durInput = target.closest<HTMLInputElement>("[data-psp-duration-input]");
        if (durInput) {
            const encoded = durInput.dataset.pspDurationInput;
            const wrap = durInput.closest<HTMLElement>("[data-psp-duration-wrap]");
            if (encoded && wrap) {
                this.handleDurationInputChange(wrap, encoded);
            }
            return;
        }
        const durSelect = target.closest<HTMLSelectElement>("[data-psp-duration-select]");
        if (durSelect) {
            const encoded = durSelect.dataset.pspDurationSelect;
            const wrap = durSelect.closest<HTMLElement>("[data-psp-duration-wrap]");
            if (encoded && wrap) {
                this.handleDurationUnitChange(wrap, encoded, durSelect.value);
            }
            return;
        }

        // spacing 数值变更 & 单位切换
        const spInput = target.closest<HTMLInputElement>("[data-psp-spacing-input]");
        if (spInput) {
            const encoded = spInput.dataset.pspSpacingInput;
            const side = spInput.dataset.pspSide as SpacingSide | undefined;
            const wrap = spInput.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && side && wrap) {
                this.handleSpacingSideInput(wrap, encoded, side, spInput.value);
            }
            return;
        }
        const spUnit = target.closest<HTMLSelectElement>("[data-psp-spacing-unit]");
        if (spUnit) {
            const encoded = spUnit.dataset.pspSpacingUnit;
            const wrap = spUnit.closest<HTMLElement>("[data-psp-spacing-wrap]");
            if (encoded && wrap) {
                const [itemId, key] = parseBindKey(encoded);
                const field = this.findField(itemId, key, "spacing");
                if (field) {
                    const cur = normalizeSpacingValue(this.host.store.get(itemId)[key], field).value;
                    const next: SpacingValue = shouldStoreSpacingUnit(field) ? {...cur, unit: spUnit.value} : cur;
                    this.commitSpacing(wrap, encoded, field, next);
                }
            }
            return;
        }

        // schedule 开关 / 间隔数值 / 间隔单位 / 每月几日 / Cron 提交
        const schedCron = target.closest<HTMLInputElement>("[data-psp-schedule-cron]");
        if (schedCron) {
            const encoded = schedCron.dataset.pspScheduleCron;
            const wrap = schedCron.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                this.commitScheduleCronInput(wrap, encoded, schedCron.value);
            }
            return;
        }
        const schedEnable = target.closest<HTMLInputElement>("[data-psp-schedule-enable]");
        if (schedEnable) {
            const encoded = schedEnable.dataset.pspScheduleEnable;
            const wrap = schedEnable.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                this.updateSchedule(wrap, encoded, (cur) => ({...cur, enabled: schedEnable.checked}));
            }
            return;
        }
        const schedInterval = target.closest<HTMLInputElement>("[data-psp-schedule-interval]");
        if (schedInterval) {
            const encoded = schedInterval.dataset.pspScheduleInterval;
            const wrap = schedInterval.closest<HTMLElement>("[data-psp-schedule-wrap]");
            const n = Number(schedInterval.value);
            if (encoded && wrap && Number.isFinite(n)) {
                this.updateSchedule(wrap, encoded, (cur) => ({...cur, interval: Math.max(1, Math.floor(n))}));
            }
            return;
        }
        const schedUnit = target.closest<HTMLSelectElement>("[data-psp-schedule-unit]");
        if (schedUnit) {
            const encoded = schedUnit.dataset.pspScheduleUnit;
            const wrap = schedUnit.closest<HTMLElement>("[data-psp-schedule-wrap]");
            if (encoded && wrap) {
                const unit = schedUnit.value as ScheduleIntervalUnit;
                this.updateSchedule(wrap, encoded, (cur) => ({...cur, intervalUnit: unit}));
            }
            return;
        }
        const schedMonthDay = target.closest<HTMLSelectElement>("[data-psp-schedule-monthday]");
        if (schedMonthDay) {
            const encoded = schedMonthDay.dataset.pspScheduleMonthday;
            const wrap = schedMonthDay.closest<HTMLElement>("[data-psp-schedule-wrap]");
            const day = Number(schedMonthDay.value);
            if (encoded && wrap && Number.isInteger(day)) {
                this.updateSchedule(wrap, encoded, (cur) => ({...cur, monthDay: day}));
            }
        }
    }

    // ------------------------------------------------------------ 拖拽排序（sortable-list & object-list）

    private handleDragStart(event: DragEvent, scope: HTMLElement): void {
        if (this.host.isFrozen()) {
            return;
        }
        const target = event.target as HTMLElement | null;
        if (!target || !scope.contains(target)) {
            return;
        }
        const slItem = target.closest<HTMLElement>("[data-psp-slist-item]");
        if (slItem && slItem.draggable) {
            const encoded = slItem.dataset.pspSlistItem;
            const fromIndex = Number(slItem.dataset.pspIndex);
            if (encoded && Number.isInteger(fromIndex)) {
                this.dragState = {kind: "slist", encoded, fromIndex};
                slItem.classList.add(this.host.classes.sortableListItemDragging);
                event.dataTransfer?.setData("text/plain", String(fromIndex));
                if (event.dataTransfer) {
                    event.dataTransfer.effectAllowed = "move";
                }
            }
            return;
        }
        const olItem = target.closest<HTMLElement>("[data-psp-olist-item]");
        if (olItem && olItem.draggable) {
            const encoded = olItem.dataset.pspOlistItem;
            const fromIndex = Number(olItem.dataset.pspIndex);
            if (encoded && Number.isInteger(fromIndex)) {
                this.dragState = {kind: "olist", encoded, fromIndex};
                olItem.classList.add(this.host.classes.objectListItemDragging);
                event.dataTransfer?.setData("text/plain", String(fromIndex));
                if (event.dataTransfer) {
                    event.dataTransfer.effectAllowed = "move";
                }
            }
        }
    }

    private handleDragOver(event: DragEvent, scope: HTMLElement): void {
        if (!this.dragState) {
            return;
        }
        const target = event.target as HTMLElement | null;
        if (!target || !scope.contains(target)) {
            return;
        }
        const selector = this.dragState.kind === "slist" ? "[data-psp-slist-item]" : "[data-psp-olist-item]";
        const item = target.closest<HTMLElement>(selector);
        if (!item) {
            return;
        }
        const encoded = this.dragState.kind === "slist" ? item.dataset.pspSlistItem : item.dataset.pspOlistItem;
        if (encoded !== this.dragState.encoded) {
            return;
        }
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "move";
        }
        const overCls = this.dragState.kind === "slist" ?
            this.host.classes.sortableListItemDragOver :
            this.host.classes.objectListItemDragOver;
        scope.querySelectorAll<HTMLElement>(`.${overCls}`).forEach((el) => {
            if (el !== item) {
                el.classList.remove(overCls);
            }
        });
        item.classList.add(overCls);
    }

    private handleDragLeave(event: DragEvent, scope: HTMLElement): void {
        if (!this.dragState) {
            return;
        }
        const target = event.target as HTMLElement | null;
        if (!target || !scope.contains(target)) {
            return;
        }
        const overCls = this.dragState.kind === "slist" ?
            this.host.classes.sortableListItemDragOver :
            this.host.classes.objectListItemDragOver;
        target.closest<HTMLElement>(`.${overCls}`)?.classList.remove(overCls);
    }

    private handleDrop(event: DragEvent, scope: HTMLElement): void {
        const drag = this.dragState;
        if (!drag) {
            return;
        }
        this.dragState = undefined;
        const target = event.target as HTMLElement | null;
        this.clearDragVisuals(scope);
        if (!target || !scope.contains(target)) {
            return;
        }
        const selector = drag.kind === "slist" ? "[data-psp-slist-item]" : "[data-psp-olist-item]";
        const item = target.closest<HTMLElement>(selector);
        if (!item) {
            return;
        }
        const encoded = drag.kind === "slist" ? item.dataset.pspSlistItem : item.dataset.pspOlistItem;
        const toIndex = Number(item.dataset.pspIndex);
        if (encoded !== drag.encoded || !Number.isInteger(toIndex) || toIndex === drag.fromIndex) {
            return;
        }
        event.preventDefault();
        if (drag.kind === "slist") {
            const container = item.closest<HTMLElement>("[data-psp-slist]");
            if (container) {
                this.moveSortableListItem(container, encoded, drag.fromIndex, toIndex);
            }
        } else {
            const container = item.closest<HTMLElement>("[data-psp-olist]");
            if (container) {
                this.moveObjectListItem(container, encoded, drag.fromIndex, toIndex);
            }
        }
    }

    private clearDragVisuals(scope: HTMLElement): void {
        const c = this.host.classes;
        scope.querySelectorAll<HTMLElement>(
            `.${c.sortableListItemDragging}, .${c.sortableListItemDragOver}, .${c.objectListItemDragging}, .${c.objectListItemDragOver}`,
        ).forEach((el) => {
            el.classList.remove(
                c.sortableListItemDragging,
                c.sortableListItemDragOver,
                c.objectListItemDragging,
                c.objectListItemDragOver,
            );
        });
    }

    // ------------------------------------------------------------ 模板占位符快捷插入

    private insertTemplateVariable(
        scope: HTMLElement,
        encoded: string,
        token: string,
        mode: "cursor" | "append" | "replace",
    ): void {
        const escaped = escapeAttrValue(encoded);
        const input = scope.querySelector<HTMLInputElement | HTMLTextAreaElement>(
            `[data-psp-text="${escaped}"], [data-psp-textarea="${escaped}"]`,
        );
        if (!input || input.disabled) {
            return;
        }
        const current = input.value;
        let nextValue: string;
        let nextCursor: number;

        if (mode === "replace") {
            nextValue = token;
            nextCursor = token.length;
        } else if (mode === "append") {
            nextValue = current + token;
            nextCursor = nextValue.length;
        } else {
            const start = typeof input.selectionStart === "number" ? input.selectionStart : current.length;
            const end = typeof input.selectionEnd === "number" ? input.selectionEnd : start;
            nextValue = current.slice(0, start) + token + current.slice(end);
            nextCursor = start + token.length;
        }

        input.value = nextValue;
        input.focus();
        try {
            input.setSelectionRange(nextCursor, nextCursor);
        } catch {
            // 部分 input type 不支持 setSelectionRange
        }
        if (input.tagName === "TEXTAREA") {
            this.host.syncCodeEditor?.(input as HTMLTextAreaElement);
        }
        if (this.host.queueTextInput) {
            this.host.queueTextInput(input, encoded);
        } else {
            input.dispatchEvent(new Event("input", {bubbles: true}));
        }
    }

    // ------------------------------------------------------------ duration 实现

    private previewDurationHint(wrap: HTMLElement, encoded: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "duration");
        if (!field || !field.showConvertedHint) {
            return;
        }
        const input = wrap.querySelector<HTMLInputElement>("[data-psp-duration-input]");
        const select = wrap.querySelector<HTMLSelectElement>("[data-psp-duration-select]");
        const hint = wrap.querySelector<HTMLElement>("[data-psp-duration-hint]");
        if (!input || !hint) {
            return;
        }
        const rawText = input.value.trim();
        const num = Number(rawText);
        if (rawText === "" || !Number.isFinite(num) || num < 0) {
            return;
        }
        const displayUnit: DurationUnit = select && isDurationUnit(select.value) ? select.value : (field.storageUnit ?? "ms");
        const storageUnit: DurationUnit = field.storageUnit ?? "ms";
        const converted = convertDuration(num, displayUnit, storageUnit);
        const labels = this.durationLabels();
        const unitText = field.unitLabels?.[storageUnit] ?
            this.host.t(field.unitLabels[storageUnit]!) :
            labels.unitLabel(storageUnit);
        hint.textContent = `= ${formatDurationNumber(converted)} ${unitText}`;
    }

    private handleDurationInputChange(wrap: HTMLElement, encoded: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "duration");
        if (!field) {
            return;
        }
        const input = wrap.querySelector<HTMLInputElement>("[data-psp-duration-input]");
        const select = wrap.querySelector<HTMLSelectElement>("[data-psp-duration-select]");
        if (!input) {
            return;
        }
        const rawText = input.value.trim();
        const num = Number(rawText);
        if (rawText === "" || !Number.isFinite(num) || num < 0) {
            this.setFieldError(wrap, encoded, this.host.t("panel.duration.invalid"));
            return;
        }
        if (field.allowDecimal === false && !Number.isInteger(num)) {
            this.setFieldError(wrap, encoded, this.host.t("panel.duration.invalid"));
            return;
        }
        const displayUnit: DurationUnit = select && isDurationUnit(select.value) ? select.value : (field.storageUnit ?? "ms");
        const storageUnit: DurationUnit = field.storageUnit ?? "ms";
        const converted = convertDuration(num, displayUnit, storageUnit);
        this.commitDuration(wrap, encoded, field, converted, displayUnit, false);
    }

    private handleDurationUnitChange(wrap: HTMLElement, encoded: string, nextUnitRaw: string): void {
        if (!isDurationUnit(nextUnitRaw)) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "duration");
        if (!field) {
            return;
        }
        const currentStorage = normalizeDurationValue(this.host.store.get(itemId)[key], field).value;
        const storageUnit: DurationUnit = field.storageUnit ?? "ms";
        wrap.dataset.pspDurationUnit = nextUnitRaw;
        const input = wrap.querySelector<HTMLInputElement>("[data-psp-duration-input]");
        if (input) {
            const converted = convertDuration(currentStorage, storageUnit, nextUnitRaw);
            input.value = formatDurationNumber(converted);
        }
    }

    private commitDuration(
        wrap: HTMLElement,
        encoded: string,
        field: DurationField,
        storageValue: number,
        displayUnit: DurationUnit | undefined,
        updateInputField: boolean,
    ): void {
        const storageUnit: DurationUnit = field.storageUnit ?? "ms";
        const {min, max} = resolveDurationBounds(field);
        const labels = this.durationLabels();
        const unitText = field.unitLabels?.[storageUnit] ?
            this.host.t(field.unitLabels[storageUnit]!) :
            labels.unitLabel(storageUnit);

        if (storageValue < min) {
            this.setFieldError(
                wrap,
                encoded,
                this.host.t("panel.duration.min").replace(/\{min\}/g, `${formatDurationNumber(min)} ${unitText}`),
            );
            return;
        }
        if (max !== undefined && storageValue > max) {
            this.setFieldError(
                wrap,
                encoded,
                this.host.t("panel.duration.max").replace(/\{max\}/g, `${formatDurationNumber(max)} ${unitText}`),
            );
            return;
        }
        const normalized = normalizeDurationValue(storageValue, field).value;
        if (field.validate) {
            const err = field.validate(normalized);
            if (err) {
                this.setFieldError(wrap, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(wrap, encoded, "");
        this.syncDurationDisplay(wrap, encoded, normalized, displayUnit, updateInputField);
        this.host.commitControl(encoded, normalized);
    }

    syncDurationDisplay(
        wrap: HTMLElement,
        encoded: string,
        storageValue: number,
        forcedUnit?: DurationUnit,
        updateInputField = true,
    ): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "duration");
        if (!field) {
            return;
        }
        const storageUnit: DurationUnit = field.storageUnit ?? "ms";
        const units = resolveDurationUnits(field);
        const existingUnit = wrap.dataset.pspDurationUnit;
        const displayUnit = forcedUnit && units.includes(forcedUnit) ?
            forcedUnit :
            (updateInputField && field.autoUnit !== false ?
                pickBestDurationUnit(storageValue, field) :
                (existingUnit && isDurationUnit(existingUnit) && units.includes(existingUnit) ?
                    existingUnit :
                    pickBestDurationUnit(storageValue, field)));

        wrap.dataset.pspDurationStorage = String(storageValue);
        wrap.dataset.pspDurationUnit = displayUnit;

        const input = wrap.querySelector<HTMLInputElement>("[data-psp-duration-input]");
        const select = wrap.querySelector<HTMLSelectElement>("[data-psp-duration-select]");
        if (select && select.value !== displayUnit) {
            select.value = displayUnit;
        }
        if (input && updateInputField) {
            input.value = formatDurationNumber(convertDuration(storageValue, storageUnit, displayUnit));
        }
        const clearBtn = wrap.querySelector<HTMLElement>("[data-psp-duration-clear]");
        clearBtn?.classList.toggle("fn__none", storageValue === 0);

        const hint = wrap.querySelector<HTMLElement>("[data-psp-duration-hint]");
        if (hint) {
            const labels = this.durationLabels();
            const unitText = field.unitLabels?.[storageUnit] ?
                this.host.t(field.unitLabels[storageUnit]!) :
                labels.unitLabel(storageUnit);
            hint.textContent = `= ${formatDurationNumber(storageValue)} ${unitText}`;
        }

        const c = this.host.classes;
        wrap.querySelectorAll<HTMLButtonElement>("[data-psp-duration-preset]").forEach((btn) => {
            const pVal = Number(btn.dataset.pspDurationValue);
            const active = Number.isFinite(pVal) && Math.abs(pVal - storageValue) < 1e-6;
            btn.classList.toggle(c.durationPresetActive, active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    // ------------------------------------------------------------ date-range 实现

    private clearDateRangeOutsideWatch(wrap: HTMLElement): void {
        const cleanup = this.dateRangeBlurCleanups.get(wrap);
        if (cleanup) {
            cleanup();
            this.dateRangeBlurCleanups.delete(wrap);
        }
    }

    private watchDateRangeOutsideBlur(wrap: HTMLElement, encoded: string, field: DateRangeField): void {
        this.clearDateRangeOutsideWatch(wrap);
        const doc = wrap.ownerDocument;
        if (!doc) {
            return;
        }
        const onLeave = (event: Event): void => {
            if (!wrap.isConnected || wrap.dataset.pspDrDraft !== "1") {
                this.clearDateRangeOutsideWatch(wrap);
                return;
            }
            if (this.openDateRangePickers.has(wrap)) {
                return;
            }
            const target = event.target as Node | null;
            if (target && wrap.contains(target)) {
                return;
            }
            this.clearDateRangeOutsideWatch(wrap);
            const draftVal: DateRangeValue = {
                start: wrap.dataset.pspDrStart ?? "",
                end: wrap.dataset.pspDrEnd ?? "",
            };
            this.commitDateRange(wrap, encoded, field, draftVal, true);
        };
        doc.addEventListener("pointerdown", onLeave, true);
        doc.addEventListener("focusin", onLeave, true);
        this.dateRangeBlurCleanups.set(wrap, () => {
            doc.removeEventListener("pointerdown", onLeave, true);
            doc.removeEventListener("focusin", onLeave, true);
        });
    }

    private openDateRangePicker(
        wrap: HTMLElement,
        trigger: HTMLButtonElement,
        encoded: string,
        bound: "start" | "end",
    ): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "date-range");
        if (!field) {
            return;
        }
        // 打开选择器开始编辑时立即清除旧错误提示，避免编辑过程中持续报红干扰
        this.setFieldError(wrap, encoded, "");
        this.clearDateRangeOutsideWatch(wrap);
        const current = normalizeDateRangeValue(this.host.store.get(itemId)[key], field).value;
        const draftStart = wrap.dataset.pspDrStart ?? current.start;
        const draftEnd = wrap.dataset.pspDrEnd ?? current.end;
        const mode = field.mode ?? "date";
        const fallbackTitle = bound === "start" ?
            (field.startPickerTitle ? this.host.t(field.startPickerTitle) : this.host.t(field.title)) :
            (field.endPickerTitle ? this.host.t(field.endPickerTitle) : this.host.t(field.title));
        const pickerTitle = bound === "start" ?
            (field.startPickerTitle ? this.host.t(field.startPickerTitle) : undefined) :
            (field.endPickerTitle ? this.host.t(field.endPickerTitle) : undefined);

        this.openDateRangePickers.add(wrap);
        const handle = openDatePickerBridge({
            type: mode,
            value: bound === "start" ? draftStart : draftEnd,
            min: field.min,
            max: field.max,
            step: field.step,
            required: field.required,
            title: pickerTitle,
            locale: field.locale,
            ownerPlugin: this.host.plugin,
            ownerElement: trigger,
            labels: {
                title: fallbackTitle,
                clear: this.host.t("panel.date.clear"),
                cancel: this.host.t("panel.common.cancel"),
                confirm: this.host.t("panel.common.confirm"),
            },
        });
        this.activeHandles.add(handle);
        void handle.result.then((outcome) => {
            this.activeHandles.delete(handle);
            this.openDateRangePickers.delete(wrap);
            if (!wrap.isConnected) {
                return;
            }
            if (outcome.type !== "confirm") {
                if (wrap.dataset.pspDrDraft === "1") {
                    this.watchDateRangeOutsideBlur(wrap, encoded, field);
                }
                return;
            }
            const nextStr = outcome.value;
            const latest: DateRangeValue = {
                start: wrap.dataset.pspDrStart ?? current.start,
                end: wrap.dataset.pspDrEnd ?? current.end,
            };
            const next: DateRangeValue = bound === "start" ?
                {start: nextStr, end: latest.end} :
                {start: latest.start, end: nextStr};
            // 起止只选了一端时先作为草稿展示，失焦离开区间控件时再触发校验，减少误触发
            this.commitDateRange(wrap, encoded, field, next, false);
            if (wrap.dataset.pspDrDraft === "1") {
                this.watchDateRangeOutsideBlur(wrap, encoded, field);
            }
        });
    }

    private commitDateRange(
        wrap: HTMLElement,
        encoded: string,
        field: DateRangeField,
        next: DateRangeValue,
        reportErrors = true,
    ): void {
        this.syncDateRangeDisplay(wrap, encoded, next, false);
        const errCode = validateDateRangeBounds(next, field);
        if (errCode !== null) {
            wrap.dataset.pspDrDraft = "1";
            if (!reportErrors) {
                this.setFieldError(wrap, encoded, "");
                return;
            }
            const msgKey = errCode === "required" ?
                "panel.dateRange.errorRequired" :
                (errCode === "partial" ?
                    "panel.dateRange.errorPartial" :
                    (errCode === "order" ?
                        "panel.dateRange.errorOrder" :
                        (errCode === "same" ? "panel.dateRange.errorSame" : "panel.dateRange.errorRange")));
            this.setFieldError(wrap, encoded, this.host.t(msgKey));
            return;
        }
        if (field.validate) {
            const customErr = field.validate(next);
            if (customErr) {
                wrap.dataset.pspDrDraft = "1";
                if (!reportErrors) {
                    this.setFieldError(wrap, encoded, "");
                    return;
                }
                this.setFieldError(wrap, encoded, this.host.t(customErr));
                return;
            }
        }
        delete wrap.dataset.pspDrDraft;
        this.clearDateRangeOutsideWatch(wrap);
        this.setFieldError(wrap, encoded, "");
        this.host.commitControl(encoded, next);
    }

    syncDateRangeDisplay(wrap: HTMLElement, encoded: string, value: DateRangeValue, clearDraftAndError = true): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "date-range");
        if (!field) {
            return;
        }
        if (clearDraftAndError) {
            delete wrap.dataset.pspDrDraft;
            this.clearDateRangeOutsideWatch(wrap);
            this.setFieldError(wrap, encoded, "");
        }
        const c = this.host.classes;
        const mode = field.mode ?? "date";
        const labels = this.dateRangeLabels();
        const startPh = field.startPlaceholder ? this.host.t(field.startPlaceholder) : labels.startPlaceholder;
        const endPh = field.endPlaceholder ? this.host.t(field.endPlaceholder) : labels.endPlaceholder;
        const fmt = (raw: string, bound: "start" | "end"): string => {
            if (!raw) {
                return "";
            }
            if (field.formatValue) {
                return field.formatValue(raw, bound);
            }
            return mode === "datetime-local" ? raw.replace("T", " ") : raw;
        };

        wrap.dataset.pspDrStart = value.start;
        wrap.dataset.pspDrEnd = value.end;

        const startEl = wrap.querySelector<HTMLElement>('[data-psp-dr-display="start"]');
        if (startEl) {
            const txt = fmt(value.start, "start");
            startEl.textContent = txt || startPh;
            startEl.classList.toggle(c.datePlaceholder, !txt);
        }
        const endEl = wrap.querySelector<HTMLElement>('[data-psp-dr-display="end"]');
        if (endEl) {
            const txt = fmt(value.end, "end");
            endEl.textContent = txt || endPh;
            endEl.classList.toggle(c.datePlaceholder, !txt);
        }
        const clearBtn = wrap.querySelector<HTMLElement>("[data-psp-daterange-clear]");
        clearBtn?.classList.toggle("fn__none", !value.start && !value.end);

        wrap.querySelectorAll<HTMLButtonElement>("[data-psp-daterange-preset]").forEach((btn) => {
            const idx = Number(btn.dataset.pspPresetIndex);
            const preset = field.presets?.[idx];
            if (!preset) {
                return;
            }
            const resolved = resolveDateRangePreset(preset);
            const active = resolved.start === value.start && resolved.end === value.end;
            btn.classList.toggle(c.dateRangePresetActive, active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    // ------------------------------------------------------------ schedule 实现

    private currentScheduleObject(itemId: string, key: string, field: ScheduleField): ScheduleValue {
        const raw = this.host.store.get(itemId)[key];
        const norm = normalizeScheduleValue(raw, field).value;
        const modes = resolveScheduleModes(field);
        return typeof norm === "string" ?
            normalizeScheduleObject(cronToSchedule(norm, modes), field) :
            normalizeScheduleObject(norm, field);
    }

    private updateSchedule(
        wrap: HTMLElement,
        encoded: string,
        mutate: (current: ScheduleValue) => ScheduleValue,
        rerender = true,
    ): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "schedule");
        if (!field) {
            return;
        }
        const current = this.currentScheduleObject(itemId, key, field);
        const nextObj = normalizeScheduleObject(mutate(current), field);
        this.commitScheduleObj(wrap, encoded, field, nextObj, rerender);
    }

    private commitScheduleObj(
        wrap: HTMLElement,
        encoded: string,
        field: ScheduleField,
        nextObj: ScheduleValue,
        rerender = true,
    ): void {
        const persisted: ScheduleValue | string = isScheduleCronFormat(field) ? scheduleToCron(nextObj) : nextObj;
        if (field.validate) {
            const err = field.validate(persisted);
            if (err) {
                this.setFieldError(wrap, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(wrap, encoded, "");
        if (rerender) {
            this.syncScheduleDisplay(wrap, encoded, persisted);
        }
        this.host.commitControl(encoded, persisted);
    }

    private openScheduleTimePicker(wrap: HTMLElement, trigger: HTMLButtonElement, encoded: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "schedule");
        if (!field) {
            return;
        }
        const current = this.currentScheduleObject(itemId, key, field);
        const fallbackTitle = this.host.t("panel.schedule.atTime");
        const handle = openDatePickerBridge({
            type: "time",
            value: current.time ?? "09:00",
            required: true,
            title: undefined,
            ownerPlugin: this.host.plugin,
            ownerElement: trigger,
            labels: {
                title: fallbackTitle,
                clear: this.host.t("panel.date.clear"),
                cancel: this.host.t("panel.common.cancel"),
                confirm: this.host.t("panel.common.confirm"),
            },
        });
        this.activeHandles.add(handle);
        void handle.result.then((outcome) => {
            this.activeHandles.delete(handle);
            if (!wrap.isConnected || outcome.type !== "confirm" || !outcome.value) {
                return;
            }
            const hhmm = outcome.value.slice(0, 5);
            this.updateSchedule(wrap, encoded, (cur) => ({...cur, time: hhmm}));
        });
    }

    syncScheduleDisplay(wrap: HTMLElement, encoded: string, value: ScheduleValue | string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "schedule");
        if (!field) {
            return;
        }
        const c = this.host.classes;
        const labels = this.scheduleLabels();
        const modes = resolveScheduleModes(field);
        const obj: ScheduleValue = typeof value === "string" ?
            normalizeScheduleObject(cronToSchedule(value, modes), field) :
            normalizeScheduleObject(value, field);
        const disabled = wrap.getAttribute("aria-disabled") === "true";
        const isPaused = field.allowDisable === true && obj.enabled === false;
        const ctrlDisabled = disabled || isPaused;
        const cronText = scheduleToCron(obj);

        const bodyEl = wrap.querySelector<HTMLElement>("[data-psp-schedule-body]");
        if (!bodyEl) {
            wrap.dataset.pspScheduleActiveMode = obj.mode;
            wrap.dataset.pspSchedulePaused = isPaused ? "1" : "0";
            wrap.innerHTML = scheduleInnerHtml(c, encoded, value, field, labels, {
                disabled,
                translate: (k) => this.host.t(k),
            });
            const track = wrap.querySelector<HTMLElement>(`.${c.segmentedTrack}`);
            if (track) {
                this.host.syncSegmentedTrack?.(track, false);
            }
            return;
        }

        // 就地更新顶部开关与模式滑块，绝不重建 .b3-switch DOM 节点以保留思源原生过渡动画
        const prevMode = wrap.dataset.pspScheduleActiveMode ?? "";
        const modeChanged = prevMode !== obj.mode;
        wrap.dataset.pspScheduleActiveMode = obj.mode;
        wrap.dataset.pspSchedulePaused = isPaused ? "1" : "0";

        const enableSwitch = wrap.querySelector<HTMLInputElement>("[data-psp-schedule-enable]");
        if (enableSwitch) {
            const nextChecked = obj.enabled !== false;
            if (enableSwitch.checked !== nextChecked) {
                enableSwitch.checked = nextChecked;
            }
            enableSwitch.disabled = disabled;
        }

        const modeGroup = wrap.querySelector<HTMLElement>("[data-psp-schedule-mode-group]");
        if (modeGroup) {
            if (ctrlDisabled) {
                modeGroup.setAttribute("aria-disabled", "true");
            } else {
                modeGroup.removeAttribute("aria-disabled");
            }
            modeGroup.querySelectorAll<HTMLButtonElement>("[data-psp-schedule-mode]").forEach((btn) => {
                const active = btn.dataset.pspMode === obj.mode;
                btn.classList.toggle(c.segmentedItemActive, active);
                btn.setAttribute("aria-checked", active ? "true" : "false");
                btn.disabled = ctrlDisabled;
            });
            const track = modeGroup.querySelector<HTMLElement>(`.${c.segmentedTrack}`);
            if (track) {
                this.host.syncSegmentedTrack?.(track, modeChanged);
            }
        }

        if (modeChanged) {
            bodyEl.innerHTML = scheduleBodyHtml(c, encoded, obj, field, labels, ctrlDisabled);
        } else {
            bodyEl.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>(
                "input, select, button",
            ).forEach((el) => {
                el.disabled = ctrlDisabled;
            });
            if (obj.mode === "interval") {
                const intInput = bodyEl.querySelector<HTMLInputElement>("[data-psp-schedule-interval]");
                if (intInput && intInput.value !== String(obj.interval ?? 15)) {
                    intInput.value = String(obj.interval ?? 15);
                }
                const unitSel = bodyEl.querySelector<HTMLSelectElement>("[data-psp-schedule-unit]");
                if (unitSel && unitSel.value !== (obj.intervalUnit ?? "minute")) {
                    unitSel.value = obj.intervalUnit ?? "minute";
                }
            } else if (obj.mode === "weekly") {
                const selectedDays = new Set(obj.weekdays ?? [1]);
                bodyEl.querySelectorAll<HTMLButtonElement>("[data-psp-schedule-weekday]").forEach((btn) => {
                    const active = selectedDays.has(Number(btn.dataset.pspWeekday));
                    btn.classList.toggle(c.scheduleWeekdayActive, active);
                    btn.setAttribute("aria-pressed", active ? "true" : "false");
                });
                const timeText = bodyEl.querySelector<HTMLElement>("[data-psp-schedule-time-text]");
                if (timeText) {
                    timeText.textContent = obj.time ?? "09:00";
                }
            } else if (obj.mode === "daily") {
                const timeText = bodyEl.querySelector<HTMLElement>("[data-psp-schedule-time-text]");
                if (timeText) {
                    timeText.textContent = obj.time ?? "09:00";
                }
            } else if (obj.mode === "monthly") {
                const daySel = bodyEl.querySelector<HTMLSelectElement>("[data-psp-schedule-monthday]");
                if (daySel && daySel.value !== String(obj.monthDay ?? 1)) {
                    daySel.value = String(obj.monthDay ?? 1);
                }
                const timeText = bodyEl.querySelector<HTMLElement>("[data-psp-schedule-time-text]");
                if (timeText) {
                    timeText.textContent = obj.time ?? "09:00";
                }
            } else if (obj.mode === "cron") {
                const cronInput = bodyEl.querySelector<HTMLInputElement>("[data-psp-schedule-cron]");
                if (cronInput && cronInput.ownerDocument.activeElement !== cronInput && cronInput.value !== cronText) {
                    cronInput.value = cronText;
                }
            }
        }

        const presetsEl = wrap.querySelector<HTMLElement>("[data-psp-schedule-presets]");
        if (presetsEl && field.presets) {
            presetsEl.querySelectorAll<HTMLButtonElement>("[data-psp-schedule-preset]").forEach((btn) => {
                const idx = Number(btn.dataset.pspPresetIndex);
                const preset = field.presets?.[idx];
                if (!preset) {
                    return;
                }
                const presetCron = typeof preset.value === "string" ? preset.value.trim() : scheduleToCron(preset.value);
                const active = !isPaused && presetCron === cronText;
                btn.classList.toggle(c.schedulePresetActive, active);
                btn.setAttribute("aria-pressed", active ? "true" : "false");
                btn.disabled = disabled;
            });
        }

        const previewEl = wrap.querySelector<HTMLElement>("[data-psp-schedule-preview]");
        if (previewEl) {
            previewEl.innerHTML = schedulePreviewInnerHtml(c, obj, field, labels, isPaused);
        }
    }

    // ------------------------------------------------------------ spacing 实现

    private previewSpacingLinkedInput(
        wrap: HTMLElement,
        encoded: string,
        side: SpacingSide,
        rawValue: string,
    ): void {
        const linked = wrap.dataset.pspSpacingLinked === "1";
        if (!linked) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "spacing");
        if (!field) {
            return;
        }
        const num = Number(rawValue);
        if (rawValue.trim() === "" || !Number.isFinite(num)) {
            return;
        }
        const linkMode = field.linkMode ?? "all";
        const targets: SpacingSide[] = linkMode === "axis" ?
            (side === "top" || side === "bottom" ? ["top", "bottom"] : ["left", "right"]) :
            [...SPACING_SIDES];
        for (const s of targets) {
            if (s === side) {
                continue;
            }
            const input = wrap.querySelector<HTMLInputElement>(`[data-psp-spacing-input][data-psp-side="${s}"]`);
            if (input && input.value !== rawValue) {
                input.value = rawValue;
            }
        }
    }

    private handleSpacingSideInput(wrap: HTMLElement, encoded: string, side: SpacingSide, rawValue: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "spacing");
        if (!field) {
            return;
        }
        const num = Number(rawValue);
        if (rawValue.trim() === "" || !Number.isFinite(num)) {
            return;
        }
        const clamped = clampSpacingNumber(num, field);
        const current = normalizeSpacingValue(this.host.store.get(itemId)[key], field).value;
        const linked = wrap.dataset.pspSpacingLinked === "1";
        const linkMode = field.linkMode ?? "all";
        const updated = applySpacingSideChange(current, side, clamped, linked, linkMode);
        const normalized = normalizeSpacingValue(
            shouldStoreSpacingLinked(field) ? {...updated, linked} : updated,
            field,
        ).value;
        if (field.validate) {
            const err = field.validate(normalized);
            if (err) {
                this.setFieldError(wrap, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(wrap, encoded, "");
        // 就地同步四边（含限幅后的当前边）
        for (const s of SPACING_SIDES) {
            const input = wrap.querySelector<HTMLInputElement>(`[data-psp-spacing-input][data-psp-side="${s}"]`);
            if (input && input.value !== String(normalized[s])) {
                input.value = String(normalized[s]);
            }
        }
        this.updateSpacingPresetStates(wrap, field, normalized);
        this.host.commitControl(encoded, normalized);
    }

    private commitSpacing(wrap: HTMLElement, encoded: string, field: SpacingField, value: SpacingValue): void {
        if (field.validate) {
            const err = field.validate(value);
            if (err) {
                this.setFieldError(wrap, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(wrap, encoded, "");
        const linked = wrap.dataset.pspSpacingLinked === "1";
        this.renderSpacingWrap(wrap, encoded, field, value, linked);
        this.host.commitControl(encoded, value);
    }

    private renderSpacingWrap(
        wrap: HTMLElement,
        encoded: string,
        field: SpacingField,
        value: SpacingValue,
        linked: boolean,
    ): void {
        const disabled = wrap.getAttribute("aria-disabled") === "true";
        wrap.dataset.pspSpacingLinked = linked ? "1" : "0";
        wrap.innerHTML = spacingInnerHtml(this.host.classes, encoded, value, field, this.spacingLabels(), {
            linked,
            disabled,
            translate: (k) => this.host.t(k),
        });
    }

    private updateSpacingPresetStates(wrap: HTMLElement, field: SpacingField, value: SpacingValue): void {
        const c = this.host.classes;
        wrap.querySelectorAll<HTMLButtonElement>("[data-psp-spacing-preset]").forEach((btn) => {
            const idx = Number(btn.dataset.pspPresetIndex);
            const preset = field.presets?.[idx];
            if (!preset) {
                return;
            }
            const pv = preset.value;
            const active = typeof pv === "number" ?
                value.top === pv && value.right === pv && value.bottom === pv && value.left === pv :
                SPACING_SIDES.every((s) => pv[s] === undefined || value[s] === pv[s]);
            btn.classList.toggle(c.spacingPresetActive, active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    syncSpacingDisplay(wrap: HTMLElement, encoded: string, value: SpacingValue): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "spacing");
        if (!field) {
            return;
        }
        const linked = typeof value.linked === "boolean" ? value.linked : wrap.dataset.pspSpacingLinked === "1";
        this.renderSpacingWrap(wrap, encoded, field, value, linked);
    }

    // ------------------------------------------------------------ checkbox-group 实现（就地差量更新）

    private visibleCheckboxOptions(
        encoded: string,
        allOptions: readonly CheckboxGroupOption[],
        selectedSet: ReadonlySet<string>,
    ): CheckboxGroupOption[] {
        const filter = this.checkboxFilters.get(encoded);
        const query = filter?.query ?? "";
        const selectedOnly = filter?.selectedOnly === true;
        return allOptions.filter((opt) => {
            if (selectedOnly && !selectedSet.has(opt.value)) {
                return false;
            }
            return matchesCheckboxGroupQuery(opt, query, (k) => this.host.t(k));
        });
    }

    private toggleCheckboxGroupOption(
        container: HTMLElement,
        encoded: string,
        optionValue: string,
        explicitChecked?: boolean,
    ): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "checkbox-group");
        if (!field) {
            return;
        }
        const current = normalizeCheckboxGroupValue(this.host.store.get(itemId)[key], field).value;
        const selectedSet = new Set(current);
        const wantChecked = explicitChecked !== undefined ? explicitChecked : !selectedSet.has(optionValue);
        const min = typeof field.min === "number" && Number.isFinite(field.min) && field.min > 0 ? Math.floor(field.min) : 0;
        const max = typeof field.max === "number" && Number.isFinite(field.max) && field.max >= 0 ? Math.floor(field.max) : undefined;

        if (wantChecked) {
            if (!selectedSet.has(optionValue)) {
                if (max !== undefined && selectedSet.size >= max) {
                    this.setFieldError(container, encoded, this.host.t("panel.checkboxGroup.maxItems").replace(/\{max\}/g, String(max)));
                    this.patchCheckboxGroupInPlace(container, encoded, field, current);
                    return;
                }
                selectedSet.add(optionValue);
            }
        } else {
            if (selectedSet.has(optionValue)) {
                if (selectedSet.size <= min) {
                    this.setFieldError(container, encoded, this.host.t("panel.checkboxGroup.minItems").replace(/\{min\}/g, String(min)));
                    this.patchCheckboxGroupInPlace(container, encoded, field, current);
                    return;
                }
                selectedSet.delete(optionValue);
            }
        }

        const next = [...selectedSet];
        if (field.validate) {
            const err = field.validate(next);
            if (err) {
                this.setFieldError(container, encoded, this.host.t(err));
                this.patchCheckboxGroupInPlace(container, encoded, field, current);
                return;
            }
        }
        this.setFieldError(container, encoded, "");
        // 仅看已选模式下取消勾选需刷新可见列表；其余情况走就地差量更新保留 .b3-switch 动画！
        if (this.checkboxFilters.get(encoded)?.selectedOnly && !wantChecked) {
            this.host.commitControl(encoded, next);
            this.refreshCheckboxGroupDom(encoded, next);
        } else {
            this.patchCheckboxGroupInPlace(container, encoded, field, next);
            this.host.commitControl(encoded, next);
        }
    }

    private applyCheckboxGroupBatch(
        container: HTMLElement,
        encoded: string,
        action: "all" | "clear" | "invert",
    ): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "checkbox-group");
        if (!field) {
            return;
        }
        const allOptions = this.resolveCheckboxGroupOptions(encoded, field).options;
        const current = normalizeCheckboxGroupValue(this.host.store.get(itemId)[key], field).value;
        const currentSet = new Set(current);
        const scopeMode = field.batchScope ?? "visible";
        const targetPool = (scopeMode === "all" ? allOptions : this.visibleCheckboxOptions(encoded, allOptions, currentSet))
            .filter((opt) => !opt.disabled);
        const min = typeof field.min === "number" && Number.isFinite(field.min) && field.min > 0 ? Math.floor(field.min) : 0;
        const max = typeof field.max === "number" && Number.isFinite(field.max) && field.max >= 0 ? Math.floor(field.max) : undefined;

        const nextSet = new Set(currentSet);
        if (action === "all") {
            for (const opt of targetPool) {
                if (max !== undefined && nextSet.size >= max) {
                    break;
                }
                nextSet.add(opt.value);
            }
        } else if (action === "clear") {
            for (const opt of targetPool) {
                if (nextSet.size <= min) {
                    break;
                }
                nextSet.delete(opt.value);
            }
        } else {
            for (const opt of targetPool) {
                if (nextSet.has(opt.value)) {
                    if (nextSet.size > min) {
                        nextSet.delete(opt.value);
                    }
                } else if (max === undefined || nextSet.size < max) {
                    nextSet.add(opt.value);
                }
            }
        }

        const next = [...nextSet];
        if (field.validate) {
            const err = field.validate(next);
            if (err) {
                this.setFieldError(container, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(container, encoded, "");
        if (this.checkboxFilters.get(encoded)?.selectedOnly) {
            this.host.commitControl(encoded, next);
            this.refreshCheckboxGroupDom(encoded, next);
        } else {
            this.patchCheckboxGroupInPlace(container, encoded, field, next);
            this.host.commitControl(encoded, next);
        }
    }

    /** 百级选项就地差量更新：仅改属性与样式，绝不重建列表 DOM，保留 `.b3-switch` 过渡动画。 */
    patchCheckboxGroupInPlace(
        container: HTMLElement,
        encoded: string,
        field: CheckboxGroupField,
        selected: readonly string[],
    ): void {
        const c = this.host.classes;
        const selectedSet = new Set(selected);
        const disabled = container.getAttribute("aria-disabled") === "true";
        const allOptions = this.resolveCheckboxGroupOptions(encoded, field).options;
        const optDisabledMap = new Map(allOptions.map((o) => [o.value, o.disabled === true]));
        const max = typeof field.max === "number" && Number.isFinite(field.max) && field.max >= 0 ? Math.floor(field.max) : undefined;
        const atMax = max !== undefined && selectedSet.size >= max;

        let visibleCount = 0;
        container.querySelectorAll<HTMLElement>("[data-psp-cbgroup-option]").forEach((row) => {
            visibleCount += 1;
            const val = row.dataset.pspCbgroupOption ?? "";
            const checked = selectedSet.has(val);
            const itemDisabled = disabled || optDisabledMap.get(val) === true || (!checked && atMax);
            row.classList.toggle(c.checkboxGroupOptionActive, checked);
            row.classList.toggle(c.checkboxGroupOptionDisabled, itemDisabled);

            const switchInput = row.querySelector<HTMLInputElement>("input[data-psp-cbgroup-input]");
            if (switchInput) {
                if (switchInput.checked !== checked) {
                    switchInput.checked = checked;
                }
                switchInput.disabled = itemDisabled;
            } else {
                row.setAttribute("aria-checked", checked ? "true" : "false");
                (row as HTMLButtonElement).disabled = itemDisabled;
                const ind = row.querySelector<HTMLElement>(`.${c.checkboxGroupIndicator}`);
                if (ind) {
                    const hasSvg = ind.childElementCount > 0;
                    if (checked && !hasSvg) {
                        ind.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.5 8.5 6.5 11.5 12.5 5"/></svg>`;
                    } else if (!checked && hasSvg) {
                        ind.innerHTML = "";
                    }
                }
            }
        });

        const countEl = container.querySelector<HTMLElement>("[data-psp-cbgroup-count]");
        if (countEl) {
            const labels = this.checkboxGroupLabels();
            const tpl = field.selectedCountTemplate ? this.host.t(field.selectedCountTemplate) : labels.selectedCountTemplate;
            countEl.textContent = formatSelectedCountText(tpl, selectedSet.size, allOptions.length, visibleCount);
        }
    }

    refreshCheckboxGroupDom(encoded: string, overrideSelected?: readonly string[]): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const container = root.querySelector<HTMLElement>(`[data-psp-cbgroup="${escapeAttrValue(encoded)}"]`);
        if (!container) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "checkbox-group");
        if (!field) {
            return;
        }
        const itemsBox = container.querySelector<HTMLElement>("[data-psp-cbgroup-items]");
        if (!itemsBox) {
            return;
        }
        const c = this.host.classes;
        const resolved = this.resolveCheckboxGroupOptions(encoded, field);
        const disabled = container.getAttribute("aria-disabled") === "true";
        const selected = overrideSelected ?? normalizeCheckboxGroupValue(this.host.store.get(itemId)[key], field).value;
        const selectedSet = new Set(selected);
        const labels = this.checkboxGroupLabels();

        if (resolved.status === "loading") {
            itemsBox.innerHTML = `<div class="${c.optionsStatus}">${escapeHtml(field.loadingText ? this.host.t(field.loadingText) : this.host.t("panel.options.loading"))}</div>`;
            return;
        }
        if (resolved.status === "error" && resolved.options.length === 0) {
            const retryHtml = field.retryable !== false ?
                `<button class="b3-button b3-button--outline ${c.optionsRetry}" type="button" data-psp-issue6-retry="checkbox-group" data-psp-retry-key="${escapeHtml(encoded)}">${
                    escapeHtml(this.host.t("panel.common.retry"))
                }</button>` :
                "";
            itemsBox.innerHTML = `<div class="${c.optionsStatus}"><span>${
                escapeHtml(field.errorText ? this.host.t(field.errorText) : this.host.t("panel.options.loadFailed"))
            }</span>${retryHtml}</div>`;
            return;
        }

        const visible = this.visibleCheckboxOptions(encoded, resolved.options, selectedSet);
        const filter = this.checkboxFilters.get(encoded);
        const isFiltered = Boolean(filter?.query.trim() || filter?.selectedOnly);
        const emptyText = isFiltered ?
            (field.noMatchText ? this.host.t(field.noMatchText) : labels.noMatch) :
            (field.emptyText ? this.host.t(field.emptyText) : labels.empty);

        itemsBox.innerHTML = checkboxGroupItemsHtml(c, encoded, visible, selectedSet, field, {
            disabled,
            richText: field.richText,
            emptyText,
            translate: (k) => this.host.t(k),
        });

        const countEl = container.querySelector<HTMLElement>("[data-psp-cbgroup-count]");
        if (countEl) {
            const tpl = field.selectedCountTemplate ? this.host.t(field.selectedCountTemplate) : labels.selectedCountTemplate;
            countEl.textContent = formatSelectedCountText(tpl, selectedSet.size, resolved.options.length, visible.length);
        }
    }

    syncCheckboxGroupDisplay(container: HTMLElement, encoded: string, selected: readonly string[]): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "checkbox-group");
        if (!field) {
            return;
        }
        this.patchCheckboxGroupInPlace(container, encoded, field, selected);
    }

    // ------------------------------------------------------------ sortable-list 实现

    private currentSortableEntries(
        encoded: string,
        itemId: string,
        key: string,
        field: SortableListField,
    ): {entries: SortableListEntry[]; options: SortableListOption[];} {
        const options = this.resolveSortableListOptions(encoded, field).options;
        const raw = this.host.store.get(itemId)[key];
        const entries = resolveSortableListEntries(raw, options, field);
        return {entries, options};
    }

    private commitSortableEntries(
        container: HTMLElement,
        encoded: string,
        field: SortableListField,
        entries: SortableListEntry[],
    ): void {
        const persisted = serializeSortableListEntries(entries, isSortableListIdsFormat(field));
        if (field.validate) {
            const err = field.validate(persisted);
            if (err) {
                this.setFieldError(container, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(container, encoded, "");
        this.host.commitControl(encoded, persisted);
        this.refreshSortableListDom(encoded, persisted);
    }

    private toggleSortableListItem(
        container: HTMLElement,
        encoded: string,
        index: number,
        explicitChecked?: boolean,
    ): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "sortable-list");
        if (!field || field.checkable === false) {
            return;
        }
        const {entries, options} = this.currentSortableEntries(encoded, itemId, key, field);
        const target = entries[index];
        if (!target) {
            return;
        }
        const opt = options.find((o) => o.id === target.id);
        if (opt?.locked || opt?.disabled) {
            return;
        }
        const nextEnabled = explicitChecked !== undefined ? explicitChecked : !target.enabled;
        const enabledCount = entries.filter((e) => e.enabled).length;
        const minEnabled = typeof field.minEnabled === "number" && Number.isFinite(field.minEnabled) && field.minEnabled > 0 ?
            Math.floor(field.minEnabled) :
            0;
        const maxEnabled = typeof field.maxEnabled === "number" && Number.isFinite(field.maxEnabled) && field.maxEnabled >= 0 ?
            Math.floor(field.maxEnabled) :
            undefined;

        if (!nextEnabled && enabledCount <= minEnabled) {
            this.setFieldError(container, encoded, this.host.t("panel.sortableList.minEnabled").replace(/\{min\}/g, String(minEnabled)));
            this.refreshSortableListDom(encoded);
            return;
        }
        if (nextEnabled && maxEnabled !== undefined && enabledCount >= maxEnabled) {
            this.setFieldError(container, encoded, this.host.t("panel.sortableList.maxEnabled").replace(/\{max\}/g, String(maxEnabled)));
            this.refreshSortableListDom(encoded);
            return;
        }

        const nextEntries = entries.map((e, i) => (i === index ? {...e, enabled: nextEnabled} : e));
        this.commitSortableEntries(container, encoded, field, nextEntries);
    }

    private moveSortableListItem(container: HTMLElement, encoded: string, from: number, to: number): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "sortable-list");
        if (!field) {
            return;
        }
        const {entries} = this.currentSortableEntries(encoded, itemId, key, field);
        if (from < 0 || from >= entries.length || to < 0 || to >= entries.length || from === to) {
            return;
        }
        const next = [...entries];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        this.commitSortableEntries(container, encoded, field, next);
    }

    private applySortableListBatch(
        container: HTMLElement,
        encoded: string,
        action: "all" | "clear" | "invert",
    ): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "sortable-list");
        if (!field || field.checkable === false) {
            return;
        }
        const {entries, options} = this.currentSortableEntries(encoded, itemId, key, field);
        const optMap = new Map(options.map((o) => [o.id, o]));
        const minEnabled = typeof field.minEnabled === "number" && Number.isFinite(field.minEnabled) && field.minEnabled > 0 ?
            Math.floor(field.minEnabled) :
            0;
        const maxEnabled = typeof field.maxEnabled === "number" && Number.isFinite(field.maxEnabled) && field.maxEnabled >= 0 ?
            Math.floor(field.maxEnabled) :
            undefined;

        const next = entries.map((e) => ({...e}));
        let count = next.filter((e) => e.enabled).length;

        if (action === "all") {
            for (const entry of next) {
                const opt = optMap.get(entry.id);
                if (opt?.disabled || entry.enabled) {
                    continue;
                }
                if (maxEnabled !== undefined && count >= maxEnabled) {
                    break;
                }
                entry.enabled = true;
                count += 1;
            }
        } else if (action === "clear") {
            for (const entry of next) {
                const opt = optMap.get(entry.id);
                if (opt?.disabled || opt?.locked || !entry.enabled) {
                    continue;
                }
                if (count <= minEnabled) {
                    break;
                }
                entry.enabled = false;
                count -= 1;
            }
        } else {
            for (const entry of next) {
                const opt = optMap.get(entry.id);
                if (opt?.disabled || opt?.locked) {
                    continue;
                }
                if (entry.enabled) {
                    if (count > minEnabled) {
                        entry.enabled = false;
                        count -= 1;
                    }
                } else if (maxEnabled === undefined || count < maxEnabled) {
                    entry.enabled = true;
                    count += 1;
                }
            }
        }
        this.commitSortableEntries(container, encoded, field, next);
    }

    private resetSortableList(container: HTMLElement, encoded: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "sortable-list");
        if (!field) {
            return;
        }
        const options = this.resolveSortableListOptions(encoded, field).options;
        const entries = resolveSortableListEntries(field.default, options, field);
        this.commitSortableEntries(container, encoded, field, entries);
    }

    refreshSortableListDom(encoded: string, overrideVal?: unknown): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const container = root.querySelector<HTMLElement>(`[data-psp-slist="${escapeAttrValue(encoded)}"]`);
        if (!container) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "sortable-list");
        if (!field) {
            return;
        }
        const itemsBox = container.querySelector<HTMLElement>("[data-psp-slist-items]");
        if (!itemsBox) {
            return;
        }
        const c = this.host.classes;
        const resolved = this.resolveSortableListOptions(encoded, field);
        if (resolved.status === "loading") {
            itemsBox.innerHTML = `<div class="${c.optionsStatus}">${escapeHtml(field.loadingText ? this.host.t(field.loadingText) : this.host.t("panel.options.loading"))}</div>`;
            return;
        }
        if (resolved.status === "error" && resolved.options.length === 0) {
            const retryHtml = field.retryable !== false ?
                `<button class="b3-button b3-button--outline ${c.optionsRetry}" type="button" data-psp-issue6-retry="sortable-list" data-psp-retry-key="${escapeHtml(encoded)}">${
                    escapeHtml(this.host.t("panel.common.retry"))
                }</button>` :
                "";
            itemsBox.innerHTML = `<div class="${c.optionsStatus}"><span>${
                escapeHtml(field.errorText ? this.host.t(field.errorText) : this.host.t("panel.options.loadFailed"))
            }</span>${retryHtml}</div>`;
            return;
        }
        const rawVal = overrideVal !== undefined ? overrideVal : this.host.store.get(itemId)[key];
        const entries = resolveSortableListEntries(rawVal, resolved.options, field);
        const optionMap = new Map(resolved.options.map((o) => [o.id, o]));
        const disabled = container.getAttribute("aria-disabled") === "true";
        const labels = this.sortableListLabels();
        const filterQuery = this.sortableFilters.get(encoded) ?? "";
        const query = filterQuery.trim().toLowerCase();
        const t = (k: string): string => this.host.t(k);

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

        // 当行顺序与数量未变时就地补丁更新，保留 .b3-switch DOM 节点以完整呈现思源原生开关动画
        const existingRows = [...itemsBox.querySelectorAll<HTMLElement>("[data-psp-slist-item]")];
        const canPatchInPlace = filtered.length > 0 &&
            existingRows.length === filtered.length &&
            existingRows.every((row, i) =>
                row.dataset.pspId === filtered[i].entry.id &&
                Number(row.dataset.pspIndex) === filtered[i].index
            );

        if (canPatchInPlace) {
            const indicator = field.indicator ?? "checkbox";
            filtered.forEach(({entry, index, opt}, i) => {
                const row = existingRows[i];
                const locked = opt?.locked === true;
                const itemDisabled = disabled || opt?.disabled === true;
                row.classList.toggle(c.sortableListItemDisabled, !entry.enabled);
                row.classList.toggle(c.sortableListItemLocked, locked);
                if (indicator === "switch") {
                    const sw = row.querySelector<HTMLInputElement>("input[data-psp-slist-toggle]");
                    if (sw) {
                        if (sw.checked !== entry.enabled) {
                            sw.checked = entry.enabled;
                        }
                        sw.disabled = itemDisabled || locked;
                    }
                } else {
                    const btn = row.querySelector<HTMLButtonElement>("button[data-psp-slist-toggle]");
                    if (btn) {
                        btn.setAttribute("aria-checked", entry.enabled ? "true" : "false");
                        btn.disabled = itemDisabled || locked;
                        const ind = btn.querySelector<HTMLElement>(`.${c.checkboxGroupIndicator}`);
                        if (ind) {
                            const hasSvg = ind.childElementCount > 0;
                            if (entry.enabled && !hasSvg) {
                                ind.innerHTML = CHECK_ICON_SVG;
                            } else if (!entry.enabled && hasSvg) {
                                ind.innerHTML = "";
                            }
                        }
                    }
                }
                const upBtn = row.querySelector<HTMLButtonElement>("[data-psp-slist-up]");
                if (upBtn) {
                    upBtn.disabled = itemDisabled || index === 0;
                }
                const downBtn = row.querySelector<HTMLButtonElement>("[data-psp-slist-down]");
                if (downBtn) {
                    downBtn.disabled = itemDisabled || index === entries.length - 1;
                }
            });
        } else {
            itemsBox.innerHTML = sortableListItemsHtml(c, encoded, entries, optionMap, field, labels, {
                disabled,
                filterQuery,
                translate: t,
            });
        }
        const countEl = container.querySelector<HTMLElement>("[data-psp-slist-count]");
        if (countEl) {
            const enabledCount = entries.filter((e) => e.enabled).length;
            countEl.textContent = labels.enabledCountTemplate
                .replace(/\{enabled\}/g, String(enabledCount))
                .replace(/\{total\}/g, String(entries.length));
        }
    }

    syncSortableListDisplay(encoded: string, rawVal: unknown): void {
        this.refreshSortableListDom(encoded, rawVal);
    }

    // ------------------------------------------------------------ object-list 实现

    private currentObjectRecords(itemId: string, key: string, field: ObjectListField): ObjectListRecord[] {
        return normalizeObjectListValue(this.host.store.get(itemId)[key], field).value;
    }

    private commitObjectRecords(
        container: HTMLElement,
        encoded: string,
        field: ObjectListField,
        records: ObjectListRecord[],
    ): boolean {
        if (field.validate) {
            const err = field.validate(records);
            if (err) {
                this.setFieldError(container, encoded, this.host.t(err));
                return false;
            }
        }
        this.setFieldError(container, encoded, "");
        this.host.commitControl(encoded, records);
        this.refreshObjectListDom(encoded, records);
        return true;
    }

    private toggleObjectListItem(container: HTMLElement, encoded: string, index: number, enabled: boolean): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "object-list");
        if (!field || !field.enabledField) {
            return;
        }
        const records = this.currentObjectRecords(itemId, key, field);
        if (!records[index]) {
            return;
        }
        const next = records.map((rec, i) => (i === index ? {...rec, [field.enabledField!]: enabled} : rec));
        this.commitObjectRecords(container, encoded, field, next);
    }

    private moveObjectListItem(container: HTMLElement, encoded: string, from: number, to: number): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "object-list");
        if (!field) {
            return;
        }
        const records = this.currentObjectRecords(itemId, key, field);
        if (from < 0 || from >= records.length || to < 0 || to >= records.length || from === to) {
            return;
        }
        const next = [...records];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        this.commitObjectRecords(container, encoded, field, next);
    }

    private duplicateObjectListItem(container: HTMLElement, encoded: string, index: number): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "object-list");
        if (!field) {
            return;
        }
        const records = this.currentObjectRecords(itemId, key, field);
        const source = records[index];
        if (!source) {
            return;
        }
        const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) ? Math.floor(field.maxItems) : undefined;
        if (maxItems !== undefined && records.length >= maxItems) {
            this.setFieldError(container, encoded, this.host.t("panel.objectList.maxItems").replace(/\{max\}/g, String(maxItems)));
            return;
        }
        const cloned: ObjectListRecord = JSON.parse(JSON.stringify(source));
        const uniqueKeys = typeof field.uniqueBy === "string" ? [field.uniqueBy] : (Array.isArray(field.uniqueBy) ? [...field.uniqueBy] : []);
        if (uniqueKeys.length > 0) {
            const firstKey = uniqueKeys[0];
            if (typeof cloned[firstKey] === "string") {
                let candidate = `${cloned[firstKey]} (copy)`;
                let suffix = 2;
                while (records.some((r) => r[firstKey] === candidate)) {
                    candidate = `${cloned[firstKey]} (${suffix++})`;
                }
                cloned[firstKey] = candidate;
            }
        }
        const next = [...records.slice(0, index + 1), cloned, ...records.slice(index + 1)];
        this.commitObjectRecords(container, encoded, field, next);
    }

    private deleteObjectListItem(container: HTMLElement, encoded: string, index: number): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "object-list");
        if (!field) {
            return;
        }
        const records = this.currentObjectRecords(itemId, key, field);
        const target = records[index];
        if (!target) {
            return;
        }
        const minItems = typeof field.minItems === "number" && Number.isFinite(field.minItems) && field.minItems > 0 ?
            Math.floor(field.minItems) :
            0;
        if (records.length <= minItems) {
            this.setFieldError(container, encoded, this.host.t("panel.objectList.minItems").replace(/\{min\}/g, String(minItems)));
            return;
        }
        const doDelete = (): void => {
            const latest = this.currentObjectRecords(itemId, key, field);
            const next = latest.filter((_, i) => i !== index);
            this.commitObjectRecords(container, encoded, field, next);
        };
        if (!field.confirmDelete) {
            doDelete();
            return;
        }
        const recTitle = resolveObjectRecordTitle(target, index, field);
        const title = field.confirmDeleteTitle ? this.host.t(field.confirmDeleteTitle) : this.host.t(field.title);
        const textTpl = field.confirmDeleteText ? this.host.t(field.confirmDeleteText) : this.host.t("panel.objectList.confirmDeleteText");
        const dialog = this.host.confirmDialog({
            title,
            text: textTpl.replace(/\{title\}/g, recTitle),
            isDelete: true,
            mobileSheet: {initiallyExpanded: false},
            confirm: () => doDelete(),
        });
        this.activeDialogs.add(dialog);
    }

    private openObjectListModal(container: HTMLElement, encoded: string, editIndex: number): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "object-list");
        if (!field) {
            return;
        }
        const records = this.currentObjectRecords(itemId, key, field);
        const isEdit = editIndex >= 0 && editIndex < records.length;
        const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) ? Math.floor(field.maxItems) : undefined;
        if (!isEdit && maxItems !== undefined && records.length >= maxItems) {
            this.setFieldError(container, encoded, this.host.t("panel.objectList.maxItems").replace(/\{max\}/g, String(maxItems)));
            return;
        }
        const initial: ObjectListRecord = isEdit ?
            JSON.parse(JSON.stringify(records[editIndex])) :
            createDefaultObjectRecord(field.fields, field.createDefault);

        const c = this.host.classes;
        const modalTitle = isEdit ?
            (field.modalTitleEdit ? this.host.t(field.modalTitleEdit) : this.host.t("panel.objectList.editTitle")) :
            (field.modalTitleAdd ? this.host.t(field.modalTitleAdd) : this.host.t("panel.objectList.addTitle"));

        const subFieldsHtml = field.fields.map((sub) => this.renderObjectSubFieldHtml(sub, initial[sub.key])).join("");
        const content = `<div class="b3-dialog__content">
    <div class="${c.objectModalForm}">
        <div class="${c.objectModalGrid}">${subFieldsHtml}</div>
        <div class="${c.objectModalError} fn__none" data-psp-om-error="1" role="alert"></div>
    </div>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel" type="button" data-psp-om-cancel="1">${escapeHtml(this.host.t("panel.common.cancel"))}</button>
    <div class="fn__space"></div>
    <button class="b3-button b3-button--text" type="button" data-psp-om-save="1">${escapeHtml(this.host.t("panel.common.confirm"))}</button>
</div>`;

        const modalHandles = new Set<{destroy(): void;}>();
        const dialog = this.host.openMobileSheetDialog({
            title: modalTitle,
            width: field.modalWidth ?? "520px",
            mobileSheet: {initiallyExpanded: false},
            content,
            destroyCallback: () => {
                modalHandles.forEach((h) => {
                    this.activeHandles.delete(h);
                    this.host.reporter.guardSilent("issue6.modalPicker.destroy", () => h.destroy());
                });
                modalHandles.clear();
                this.activeDialogs.delete(dialog);
            },
        });
        dialog.element.setAttribute(MODAL_SCOPE_ATTR, this.host.scopeId);
        dialog.element.setAttribute("data-psp-object-modal", "1");
        this.activeDialogs.add(dialog);

        const el = dialog.element;
        const errBox = el.querySelector<HTMLElement>("[data-psp-om-error]");
        const showModalError = (msg: string): void => {
            if (!errBox) {
                return;
            }
            errBox.textContent = msg;
            errBox.classList.toggle("fn__none", !msg);
        };

        // 密码显隐、滑块数值联动、原生日期/颜色选择器桥接；输入时清错，失焦后再做子字段校验
        const touchedModalKeys = new Set<string>();
        const validateSingleModalSubField = (keyName: string): void => {
            const sub = field.fields.find((f) => f.key === keyName);
            if (!sub) {
                return;
            }
            const collected = this.collectObjectModalRecord(el, [sub], initial);
            if (collected.error) {
                showModalError(collected.error);
                return;
            }
            const normalized = normalizeObjectRecord({...initial, ...collected.record}, field.fields);
            const val = normalized[sub.key];
            if ("required" in sub && sub.required) {
                const empty = val === "" || val === undefined || val === null || (Array.isArray(val) && val.length === 0);
                if (empty) {
                    showModalError(`${this.host.t(sub.label)}: ${this.host.t("panel.objectList.required")}`);
                    return;
                }
            }
            if ("validate" in sub && typeof sub.validate === "function") {
                const subErr = (sub.validate as (v: unknown, rec: ObjectListRecord) => string | null | undefined)(val, normalized);
                if (subErr) {
                    showModalError(this.host.t(subErr));
                    return;
                }
            }
            showModalError("");
        };

        el.addEventListener("input", (evt) => {
            showModalError("");
            const input = evt.target as HTMLInputElement | null;
            if (input?.dataset.pspOmField) {
                touchedModalKeys.add(input.dataset.pspOmField);
            }
            if (input?.dataset.pspOmSlider) {
                const badge = el.querySelector<HTMLElement>(`[data-psp-om-slider-val="${escapeAttrValue(input.dataset.pspOmSlider)}"]`);
                if (badge) {
                    const unit = badge.dataset.pspUnit ?? "";
                    badge.textContent = unit ? `${input.value} ${unit}` : input.value;
                }
            }
            if (input?.dataset.pspOmColorField) {
                const keyName = input.dataset.pspOmColorField;
                const swatch = el.querySelector<HTMLElement>(`[data-psp-om-color-swatch="${escapeAttrValue(keyName)}"]`);
                if (swatch && input.value.trim()) {
                    swatch.style.backgroundColor = input.value.trim();
                }
            }
        });
        el.addEventListener("focusout", (evt) => {
            const targetEl = evt.target as HTMLElement | null;
            const relatedEl = evt.relatedTarget as HTMLElement | null;
            if (relatedEl?.closest?.("[data-psp-om-cancel]")) {
                return;
            }
            const keyName = targetEl?.dataset?.pspOmField;
            if (keyName && touchedModalKeys.has(keyName)) {
                validateSingleModalSubField(keyName);
            }
        });
        el.addEventListener("click", (evt) => {
            const t = evt.target as HTMLElement | null;
            const reveal = t?.closest<HTMLButtonElement>("[data-psp-om-reveal]");
            if (reveal) {
                const keyName = reveal.dataset.pspOmReveal ?? "";
                const input = el.querySelector<HTMLInputElement>(`[data-psp-om-field="${escapeAttrValue(keyName)}"]`);
                if (input) {
                    const showing = input.type === "text";
                    input.type = showing ? "password" : "text";
                    reveal.setAttribute("aria-pressed", showing ? "false" : "true");
                }
                return;
            }
            const dateTrigger = t?.closest<HTMLButtonElement>("[data-psp-om-date-trigger]");
            if (dateTrigger && !dateTrigger.disabled) {
                const keyName = dateTrigger.dataset.pspOmDateTrigger ?? "";
                const sub = field.fields.find((f) => f.kind === "date" && f.key === keyName);
                if (sub && sub.kind === "date") {
                    const wrapEl = dateTrigger.closest<HTMLElement>("[data-psp-om-date-wrap]");
                    const curVal = wrapEl?.dataset.pspOmDateValue ?? "";
                    const mode = sub.mode ?? "date";
                    const handle = openDatePickerBridge({
                        type: mode,
                        value: curVal,
                        min: sub.min,
                        max: sub.max,
                        required: sub.required,
                        title: undefined,
                        ownerPlugin: this.host.plugin,
                        ownerElement: dateTrigger,
                        labels: {
                            title: this.host.t(sub.label),
                            clear: this.host.t("panel.date.clear"),
                            cancel: this.host.t("panel.common.cancel"),
                            confirm: this.host.t("panel.common.confirm"),
                        },
                    });
                    modalHandles.add(handle);
                    this.activeHandles.add(handle);
                    void handle.result.then((outcome) => {
                        modalHandles.delete(handle);
                        this.activeHandles.delete(handle);
                        if (!wrapEl?.isConnected || outcome.type !== "confirm") {
                            return;
                        }
                        const nextVal = outcome.value;
                        wrapEl.dataset.pspOmDateValue = nextVal;
                        const txtEl = wrapEl.querySelector<HTMLElement>("[data-psp-om-date-text]");
                        if (txtEl) {
                            const ph = this.host.t(mode === "time" ? "panel.date.placeholderTime" : "panel.date.placeholder");
                            const shown = mode === "datetime-local" ? nextVal.replace("T", " ") : nextVal;
                            txtEl.textContent = shown || ph;
                            txtEl.classList.toggle(c.datePlaceholder, !shown);
                        }
                        const clearEl = wrapEl.querySelector<HTMLElement>("[data-psp-om-date-clear]");
                        clearEl?.classList.toggle("fn__none", !nextVal);
                    });
                }
                return;
            }
            const dateClear = t?.closest<HTMLButtonElement>("[data-psp-om-date-clear]");
            if (dateClear && !dateClear.disabled) {
                const wrapEl = dateClear.closest<HTMLElement>("[data-psp-om-date-wrap]");
                if (wrapEl) {
                    const mode = wrapEl.dataset.pspOmDateMode ?? "date";
                    wrapEl.dataset.pspOmDateValue = "";
                    const txtEl = wrapEl.querySelector<HTMLElement>("[data-psp-om-date-text]");
                    if (txtEl) {
                        txtEl.textContent = this.host.t(mode === "time" ? "panel.date.placeholderTime" : "panel.date.placeholder");
                        txtEl.classList.add(c.datePlaceholder);
                    }
                    dateClear.classList.add("fn__none");
                }
                return;
            }
            const colorTrigger = t?.closest<HTMLButtonElement>("[data-psp-om-color-trigger]");
            if (colorTrigger && !colorTrigger.disabled) {
                const keyName = colorTrigger.dataset.pspOmColorTrigger ?? "";
                const sub = field.fields.find((f) => f.kind === "color" && f.key === keyName);
                if (sub && sub.kind === "color") {
                    const textInput = el.querySelector<HTMLInputElement>(`[data-psp-om-field="${escapeAttrValue(keyName)}"]`);
                    const swatch = el.querySelector<HTMLElement>(`[data-psp-om-color-swatch="${escapeAttrValue(keyName)}"]`);
                    const curColor = (textInput?.value ?? "").trim() || "#3575f0";
                    const handle = openColorPickerBridge({
                        value: curColor,
                        title: this.host.t(sub.label),
                        alpha: sub.alpha,
                        ownerPlugin: this.host.plugin,
                        ownerElement: colorTrigger,
                        onPreview: (v) => {
                            if (swatch?.isConnected) {
                                swatch.style.backgroundColor = v.formatted;
                            }
                        },
                        onPreviewEnd: () => {
                            if (swatch?.isConnected && textInput?.isConnected) {
                                swatch.style.backgroundColor = textInput.value.trim() || "#3575f0";
                            }
                        },
                        labels: {
                            title: this.host.t(sub.label),
                            alpha: sub.alpha ? this.host.t("panel.color.alpha") : undefined,
                            cancel: this.host.t("panel.common.cancel"),
                            confirm: this.host.t("panel.common.confirm"),
                        },
                    });
                    modalHandles.add(handle);
                    this.activeHandles.add(handle);
                    void handle.result.then((outcome) => {
                        modalHandles.delete(handle);
                        this.activeHandles.delete(handle);
                        if (!el.isConnected || outcome.type !== "confirm") {
                            return;
                        }
                        if (textInput) {
                            textInput.value = outcome.value.formatted;
                        }
                        if (swatch) {
                            swatch.style.backgroundColor = outcome.value.formatted;
                        }
                    });
                }
            }
        });

        el.querySelector<HTMLButtonElement>("[data-psp-om-cancel]")?.addEventListener("click", () => dialog.destroy());
        el.querySelector<HTMLButtonElement>("[data-psp-om-save]")?.addEventListener("click", () => {
            const collected = this.collectObjectModalRecord(el, field.fields, initial);
            const normalized = normalizeObjectRecord(collected.record, field.fields);
            if (collected.error) {
                showModalError(collected.error);
                return;
            }
            // 子字段必填与自定义校验
            for (const sub of field.fields) {
                const val = normalized[sub.key];
                if ("required" in sub && sub.required) {
                    const empty = val === "" || val === undefined || val === null || (Array.isArray(val) && val.length === 0);
                    if (empty) {
                        showModalError(`${this.host.t(sub.label)}: ${this.host.t("panel.objectList.required")}`);
                        return;
                    }
                }
                if ("validate" in sub && typeof sub.validate === "function") {
                    const subErr = (sub.validate as (v: unknown, rec: ObjectListRecord) => string | null | undefined)(val, normalized);
                    if (subErr) {
                        showModalError(this.host.t(subErr));
                        return;
                    }
                }
            }
            // uniqueBy 唯一性校验
            const uniqueKeys = typeof field.uniqueBy === "string" ? [field.uniqueBy] : (Array.isArray(field.uniqueBy) ? [...field.uniqueBy] : []);
            if (uniqueKeys.length > 0) {
                const sig = uniqueKeys.map((k) => JSON.stringify(normalized[k] ?? "")).join("\0");
                const dup = records.some((rec, idx) =>
                    idx !== editIndex && uniqueKeys.map((k) => JSON.stringify(rec[k] ?? "")).join("\0") === sig
                );
                if (dup) {
                    showModalError(this.host.t("panel.objectList.duplicateEntry"));
                    return;
                }
            }
            const nextRecords = isEdit ?
                records.map((rec, idx) => (idx === editIndex ? normalized : rec)) :
                [...records, normalized];
            if (field.validateItem) {
                const itemErr = field.validateItem(normalized, nextRecords, isEdit ? editIndex : nextRecords.length - 1);
                if (itemErr) {
                    showModalError(this.host.t(itemErr));
                    return;
                }
            }
            if (field.validate) {
                const listErr = field.validate(nextRecords);
                if (listErr) {
                    showModalError(this.host.t(listErr));
                    return;
                }
            }
            showModalError("");
            this.commitObjectRecords(container, encoded, field, nextRecords);
            dialog.destroy();
        });
    }

    private renderObjectSubFieldHtml(sub: ObjectListFieldSchema, value: unknown): string {
        const c = this.host.classes;
        const t = (k: string): string => this.host.t(k);
        const keyAttr = escapeHtml(sub.key);
        const labelHtml = `<label class="${c.objectModalLabel}">${escapeHtml(t(sub.label))}${
            "required" in sub && sub.required ? `<span class="${c.objectModalReq}">*</span>` : ""
        }</label>`;
        const descHtml = sub.description ? `<div class="${c.objectModalDesc}">${escapeHtml(t(sub.description))}</div>` : "";
        const disabledAttr = sub.disabled ? " disabled" : "";
        const fieldCls = `${c.objectModalField}${sub.width === "half" ? ` ${c.objectModalFieldHalf}` : ""}`;
        let ctrlHtml = "";

        switch (sub.kind) {
            case "switch":
                ctrlHtml = `<label style="display:inline-flex;align-items:center;height:28px;"><input class="b3-switch" type="checkbox" data-psp-om-field="${keyAttr}"${
                    value === true ? " checked" : ""
                }${disabledAttr}/></label>`;
                break;
            case "textarea":
                ctrlHtml = `<textarea class="b3-text-field fn__block${sub.monospace ? ` ${c.inputMonospace}` : ""}" data-psp-om-field="${keyAttr}" rows="${
                    sub.rows ?? 3
                }"${sub.placeholder ? ` placeholder="${escapeHtml(t(sub.placeholder))}"` : ""}${
                    sub.maxLength ? ` maxlength="${Math.floor(sub.maxLength)}"` : ""
                }${disabledAttr}>${escapeHtml(String(value ?? ""))}</textarea>`;
                break;
            case "number":
                ctrlHtml = `<div style="display:flex;align-items:center;gap:6px;"><input class="b3-text-field fn__flex-1" type="number" data-psp-om-field="${keyAttr}" value="${
                    escapeHtml(String(value ?? ""))
                }"${sub.min !== undefined ? ` min="${sub.min}"` : ""}${sub.max !== undefined ? ` max="${sub.max}"` : ""}${
                    sub.step !== undefined ? ` step="${sub.step}"` : ""
                }${sub.placeholder ? ` placeholder="${escapeHtml(t(sub.placeholder))}"` : ""}${disabledAttr}/>${
                    sub.unit ? `<span class="${c.objectModalDesc}">${escapeHtml(t(sub.unit))}</span>` : ""
                }</div>`;
                break;
            case "slider": {
                const num = typeof value === "number" && Number.isFinite(value) ? value : (sub.default ?? sub.min ?? 0);
                const unitStr = sub.unit ? t(sub.unit) : "";
                ctrlHtml = `<div style="display:flex;align-items:center;gap:8px;height:28px;"><input class="b3-slider fn__flex-1" type="range" data-psp-om-field="${keyAttr}" data-psp-om-slider="${keyAttr}" min="${
                    sub.min ?? 0
                }" max="${sub.max ?? 100}" step="${sub.step ?? 1}" value="${num}"${disabledAttr}/><span class="${c.objectModalDesc}" data-psp-om-slider-val="${keyAttr}" data-psp-unit="${
                    escapeHtml(unitStr)
                }" style="min-width:36px;text-align:end;font-variant-numeric:tabular-nums;">${num}${unitStr ? ` ${escapeHtml(unitStr)}` : ""}</span></div>`;
                break;
            }
            case "select":
                ctrlHtml = `<select class="b3-select fn__block" data-psp-om-field="${keyAttr}"${disabledAttr}>${
                    sub.options.map((opt) =>
                        `<option value="${escapeHtml(opt.value)}"${opt.value === String(value ?? "") ? " selected" : ""}>${
                            escapeHtml(t(opt.label))
                        }</option>`
                    ).join("")
                }</select>`;
                break;
            case "radio":
                ctrlHtml = `<div style="display:flex;flex-wrap:wrap;gap:8px;">${
                    sub.options.map((opt) =>
                        `<label style="display:inline-flex;align-items:center;gap:4px;font-size:14px;cursor:pointer;"><input type="radio" name="psp-om-${keyAttr}" data-psp-om-radio="${keyAttr}" value="${
                            escapeHtml(opt.value)
                        }"${opt.value === String(value ?? "") ? " checked" : ""}${disabledAttr}/><span>${escapeHtml(t(opt.label))}</span></label>`
                    ).join("")
                }</div>`;
                break;
            case "checkbox-group": {
                const selected = new Set(Array.isArray(value) ? value.map(String) : []);
                ctrlHtml = `<div style="display:flex;flex-wrap:wrap;gap:8px;">${
                    sub.options.map((opt) =>
                        `<label style="display:inline-flex;align-items:center;gap:4px;font-size:14px;cursor:pointer;"><input type="checkbox" data-psp-om-cb="${keyAttr}" value="${
                            escapeHtml(opt.value)
                        }"${selected.has(opt.value) ? " checked" : ""}${disabledAttr}/><span>${escapeHtml(t(opt.label))}</span></label>`
                    ).join("")
                }</div>`;
                break;
            }
            case "tags": {
                const joined = Array.isArray(value) ? value.join(", ") : "";
                ctrlHtml = `<input class="b3-text-field fn__block" type="text" data-psp-om-field="${keyAttr}" value="${escapeHtml(joined)}" placeholder="${
                    escapeHtml(sub.placeholder ? t(sub.placeholder) : "a, b, c")
                }"${disabledAttr}/>`;
                break;
            }
            case "color": {
                const str = typeof value === "string" && value ? value : "#3575f0";
                ctrlHtml = `<div style="display:flex;align-items:center;gap:6px;"><button class="b3-text-field" type="button" data-psp-om-color-trigger="${keyAttr}" aria-label="${
                    escapeHtml(t(sub.label))
                }"${disabledAttr}><span class="${c.colorSwatch}" data-psp-om-color-swatch="${keyAttr}" style="background-color:${escapeHtml(str)};"></span></button><input class="b3-text-field fn__flex-1 ${c.inputMonospace}" type="text" data-psp-om-field="${keyAttr}" data-psp-om-color-field="${keyAttr}" value="${
                    escapeHtml(str)
                }"${disabledAttr}/></div>`;
                break;
            }
            case "date": {
                const mode = sub.mode ?? "date";
                const cur = String(value ?? "");
                const iconName = mode === "time" ? "iconClock" : "iconCalendar";
                const ph = this.host.t(mode === "time" ? "panel.date.placeholderTime" : "panel.date.placeholder");
                const shown = mode === "datetime-local" ? cur.replace("T", " ") : cur;
                const showClear = !sub.required && !sub.disabled;
                ctrlHtml = `<div class="${c.date} fn__block" data-psp-om-date-wrap="${keyAttr}" data-psp-om-date-mode="${escapeHtml(mode)}" data-psp-om-date-value="${escapeHtml(cur)}">
    <button class="b3-text-field ${c.dateTrigger}${showClear ? ` ${c.inputHasClear}` : ""}" type="button" data-psp-om-date-trigger="${keyAttr}" aria-label="${escapeHtml(t(sub.label))}"${disabledAttr}>
        <svg class="${c.dateIcon}" aria-hidden="true"><use xlink:href="#${iconName}"></use></svg>
        <span class="${c.dateValue}${shown ? "" : ` ${c.datePlaceholder}`}" data-psp-om-date-text="1">${escapeHtml(shown || ph)}</span>
    </button>
    ${showClear ? `<button class="${c.dateClear}${cur ? "" : " fn__none"}" type="button" data-psp-om-date-clear="${keyAttr}" aria-label="${escapeHtml(this.host.t("panel.date.clear"))}" title="${escapeHtml(this.host.t("panel.date.clear"))}"><svg aria-hidden="true"><use xlink:href="#iconClose"></use></svg></button>` : ""}
</div>`;
                break;
            }
            case "duration": {
                const storageUnit: DurationUnit = sub.storageUnit ?? "ms";
                const units = sub.units && sub.units.length > 0 ? [...sub.units] : [...DURATION_UNITS];
                const num = typeof value === "number" && Number.isFinite(value) ? value : 0;
                const displayUnit = pickBestDurationUnit(num, {storageUnit, units});
                const shown = convertDuration(num, storageUnit, displayUnit);
                ctrlHtml = `<div style="display:flex;align-items:center;gap:6px;"><input class="b3-text-field fn__flex-1" type="number" min="0" step="${
                    sub.allowDecimal === false ? "1" : "any"
                }" data-psp-om-field="${keyAttr}" value="${escapeHtml(formatDurationNumber(shown))}"${disabledAttr}/><select class="b3-select" style="width:auto;min-width:68px;" data-psp-om-dur-unit="${keyAttr}"${disabledAttr}>${
                    units.map((u) => `<option value="${u}"${u === displayUnit ? " selected" : ""}>${escapeHtml(this.host.t(`panel.duration.unit.${u}`))}</option>`).join("")
                }</select></div>`;
                break;
            }
            case "password":
                ctrlHtml = `<div style="display:flex;align-items:center;gap:6px;"><input class="b3-text-field fn__flex-1 ${
                    sub.monospace !== false ? c.inputMonospace : ""
                }" type="password" autocomplete="off" data-psp-om-field="${keyAttr}" value="${escapeHtml(String(value ?? ""))}"${
                    sub.placeholder ? ` placeholder="${escapeHtml(t(sub.placeholder))}"` : ""
                }${sub.maxLength ? ` maxlength="${Math.floor(sub.maxLength)}"` : ""}${disabledAttr}/>${
                    sub.revealable !== false ?
                        `<button class="b3-button b3-button--outline" type="button" style="height:28px;padding:0 8px;" data-psp-om-reveal="${keyAttr}" aria-pressed="false">${
                            escapeHtml(this.host.t("panel.password.show"))
                        }</button>` :
                        ""
                }</div>`;
                break;
            default: {
                const inputType = sub.secret ? "password" : (sub.inputType ?? "text");
                ctrlHtml = `<input class="b3-text-field fn__block${sub.monospace ? ` ${c.inputMonospace}` : ""}" type="${
                    escapeHtml(inputType)
                }" data-psp-om-field="${keyAttr}" value="${escapeHtml(String(value ?? ""))}"${
                    sub.placeholder ? ` placeholder="${escapeHtml(t(sub.placeholder))}"` : ""
                }${sub.maxLength ? ` maxlength="${Math.floor(sub.maxLength)}"` : ""}${disabledAttr}/>`;
                break;
            }
        }

        return `<div class="${fieldCls}">${labelHtml}${ctrlHtml}${descHtml}</div>`;
    }

    private collectObjectModalRecord(
        el: HTMLElement,
        fields: readonly ObjectListFieldSchema[],
        base: ObjectListRecord,
    ): {record: ObjectListRecord; error?: string;} {
        const record: ObjectListRecord = {...base};
        for (const sub of fields) {
            const escaped = escapeAttrValue(sub.key);
            if (sub.kind === "radio") {
                const checked = el.querySelector<HTMLInputElement>(`input[data-psp-om-radio="${escaped}"]:checked`);
                record[sub.key] = checked ? checked.value : (sub.default ?? "");
                continue;
            }
            if (sub.kind === "checkbox-group") {
                const vals = Array.from(el.querySelectorAll<HTMLInputElement>(`input[data-psp-om-cb="${escaped}"]:checked`))
                    .map((i) => i.value);
                if (typeof sub.min === "number" && vals.length < sub.min) {
                    return {record, error: `${this.host.t(sub.label)}: ${this.host.t("panel.checkboxGroup.minItems").replace(/\{min\}/g, String(sub.min))}`};
                }
                if (typeof sub.max === "number" && vals.length > sub.max) {
                    return {record, error: `${this.host.t(sub.label)}: ${this.host.t("panel.checkboxGroup.maxItems").replace(/\{max\}/g, String(sub.max))}`};
                }
                record[sub.key] = vals;
                continue;
            }
            if (sub.kind === "date") {
                const wrapEl = el.querySelector<HTMLElement>(`[data-psp-om-date-wrap="${escaped}"]`);
                record[sub.key] = wrapEl?.dataset.pspOmDateValue ?? "";
                continue;
            }
            const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
                `[data-psp-om-field="${escaped}"]`,
            );
            if (!input) {
                continue;
            }
            if (sub.kind === "switch") {
                record[sub.key] = (input as HTMLInputElement).checked;
            } else if (sub.kind === "number" || sub.kind === "slider") {
                const n = Number(input.value);
                if (input.value.trim() === "" || !Number.isFinite(n)) {
                    if (sub.kind === "number" && sub.required) {
                        return {record, error: `${this.host.t(sub.label)}: ${this.host.t("panel.objectList.required")}`};
                    }
                    record[sub.key] = sub.default ?? 0;
                } else {
                    record[sub.key] = n;
                }
            } else if (sub.kind === "duration") {
                const n = Number(input.value);
                const unitEl = el.querySelector<HTMLSelectElement>(`[data-psp-om-dur-unit="${escaped}"]`);
                const unit: DurationUnit = unitEl && isDurationUnit(unitEl.value) ? unitEl.value : (sub.storageUnit ?? "ms");
                const storageUnit: DurationUnit = sub.storageUnit ?? "ms";
                if (!Number.isFinite(n) || n < 0) {
                    return {record, error: `${this.host.t(sub.label)}: ${this.host.t("panel.duration.invalid")}`};
                }
                record[sub.key] = convertDuration(n, unit, storageUnit);
            } else if (sub.kind === "tags") {
                record[sub.key] = input.value
                    .split(/[\r\n,;，；]+/)
                    .map((s) => s.trim())
                    .filter(Boolean);
            } else if (sub.kind === "color") {
                record[sub.key] = input.value.trim() || "#3575f0";
            } else {
                record[sub.key] = input.value;
            }
        }
        return {record};
    }

    refreshObjectListDom(encoded: string, overrideRecords?: readonly ObjectListRecord[]): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const container = root.querySelector<HTMLElement>(`[data-psp-olist="${escapeAttrValue(encoded)}"]`);
        if (!container) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "object-list");
        if (!field) {
            return;
        }
        const itemsBox = container.querySelector<HTMLElement>("[data-psp-olist-items]");
        if (!itemsBox) {
            return;
        }
        const records = overrideRecords ?? this.currentObjectRecords(itemId, key, field);
        const disabled = container.getAttribute("aria-disabled") === "true";
        const labels = this.objectListLabels();
        const c = this.host.classes;
        const filterQuery = this.objectFilters.get(encoded) ?? "";
        const query = filterQuery.trim().toLowerCase();
        const enabledField = field.enabledField;
        const minItems = typeof field.minItems === "number" && Number.isFinite(field.minItems) && field.minItems > 0 ?
            Math.floor(field.minItems) :
            0;
        const maxItems = typeof field.maxItems === "number" && Number.isFinite(field.maxItems) && field.maxItems >= 0 ?
            Math.floor(field.maxItems) :
            undefined;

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

        // 当行数量与结构未变时就地补丁更新，绝不销毁 .b3-switch DOM 节点，保留思源原生开关动画
        const existingRows = [...itemsBox.querySelectorAll<HTMLElement>("[data-psp-olist-item]")];
        const canPatchInPlace = filtered.length > 0 &&
            existingRows.length === filtered.length &&
            existingRows.every((row, i) => {
                const entry = filtered[i];
                const hasSub = Boolean(row.querySelector(`.${c.objectListSubtitle}`));
                const hasBadge = Boolean(row.querySelector(`.${c.objectListBadge}`));
                const hasToggle = Boolean(row.querySelector("[data-psp-olist-toggle]"));
                return Number(row.dataset.pspIndex) === entry.index &&
                    hasToggle === Boolean(enabledField) &&
                    hasSub === Boolean(entry.subtitleText) &&
                    hasBadge === Boolean(entry.badgeText);
            });

        if (canPatchInPlace) {
            const atMax = maxItems !== undefined && records.length >= maxItems;
            const atMin = records.length <= minItems;
            filtered.forEach(({rec, index, titleText, subtitleText, badgeText}, i) => {
                const row = existingRows[i];
                const isEnabled = !enabledField || rec[enabledField] !== false;
                row.classList.toggle(c.objectListItemDisabled, !isEnabled);
                const sw = row.querySelector<HTMLInputElement>("[data-psp-olist-toggle]");
                if (sw) {
                    if (sw.checked !== isEnabled) {
                        sw.checked = isEnabled;
                    }
                    sw.disabled = disabled;
                }
                const titleEl = row.querySelector<HTMLElement>(`.${c.objectListTitle}`);
                if (titleEl && titleEl.textContent !== titleText) {
                    titleEl.textContent = titleText;
                }
                const subEl = row.querySelector<HTMLElement>(`.${c.objectListSubtitle}`);
                if (subEl && subEl.textContent !== subtitleText) {
                    subEl.textContent = subtitleText;
                }
                const badgeEl = row.querySelector<HTMLElement>(`.${c.objectListBadge}`);
                if (badgeEl && badgeEl.textContent !== badgeText) {
                    badgeEl.textContent = badgeText;
                }
                const upBtn = row.querySelector<HTMLButtonElement>("[data-psp-olist-up]");
                if (upBtn) {
                    upBtn.disabled = disabled || index === 0;
                }
                const downBtn = row.querySelector<HTMLButtonElement>("[data-psp-olist-down]");
                if (downBtn) {
                    downBtn.disabled = disabled || index === records.length - 1;
                }
                const dupBtn = row.querySelector<HTMLButtonElement>("[data-psp-olist-dup]");
                if (dupBtn) {
                    dupBtn.disabled = disabled || atMax;
                }
                const editBtn = row.querySelector<HTMLButtonElement>("[data-psp-olist-edit]");
                if (editBtn) {
                    editBtn.disabled = disabled;
                }
                const delBtn = row.querySelector<HTMLButtonElement>("[data-psp-olist-del]");
                if (delBtn) {
                    delBtn.disabled = disabled || atMin;
                }
            });
        } else {
            itemsBox.innerHTML = objectListItemsHtml(c, encoded, records, field, labels, {
                disabled,
                filterQuery,
                translate: (k) => this.host.t(k),
            });
        }
        const countEl = container.querySelector<HTMLElement>("[data-psp-olist-count]");
        if (countEl) {
            countEl.textContent = labels.countTemplate.replace(/\{count\}/g, String(records.length));
        }
        const addBtn = container.querySelector<HTMLButtonElement>("[data-psp-olist-add]");
        if (addBtn) {
            addBtn.disabled = disabled || (maxItems !== undefined && records.length >= maxItems);
        }
    }

    syncObjectListDisplay(encoded: string, records: readonly ObjectListRecord[]): void {
        this.refreshObjectListDom(encoded, records);
    }
}
