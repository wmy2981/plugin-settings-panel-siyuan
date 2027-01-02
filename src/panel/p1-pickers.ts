/**
 * P1 思源生态专属控件（`entity`、`icon`、`file`）交互与弹窗控制器。
 *
 * 严格遵循零全局单例、`ownerDocument` 隔离（独立设置窗口安全）与移动端原生抽屉优先原则。
 */
import type {Dialog} from "siyuan";
import {copyTextToClipboard} from "../core/clipboard";
import {
    defaultEntityIconName,
    fetchSiYuanNotebooks,
    isEntityMultiple,
    loadEntityOptions,
    normalizeEntityValue,
    resolveEntityLimits,
    resolveSiYuanDefaultEntityIcon,
    resolveSiYuanDocHPath,
    searchSiYuanAttributeViews,
    type EntityField,
} from "../core/entity";
import type {ErrorReporter} from "../core/error";
import {isMobileFrontend} from "../core/frontend";
import {
    downloadStoredFile,
    formatFileSize,
    isFileMultiple,
    isFileObjectFormat,
    isFilePersisted,
    matchesFileAccept,
    normalizeFileEntry,
    normalizeFileValue,
    readBrowserFile,
    resolveFileReadMode,
    toStoredFileValue,
    type FileField,
} from "../core/file";
import {
    isCustomEmojiImagePath,
    isSiYuanIconSymbol,
    normalizeIconValue,
    resolveEmojiCatalog,
    resolveIconColumns,
    resolveIconDisplayLabel,
    resolveIconPreviewSize,
    scanDocumentIconSymbols,
    validateIconInput,
} from "../core/icon";
import type {MobileSheetDialogOptions} from "../core/window-bridge";
import type {
    EntityOption,
    IconEmojiOption,
    NormalizedSettingsItem,
    PanelActionContext,
    ReadFilePayload,
    SettingField,
    SettingsStoreAdapter,
} from "../types";
import {MODAL_SCOPE_ATTR, type PanelClasses} from "./classes";
import {
    CHECK_ICON_SVG,
    entityIconHtml,
    entityTagsHtml,
    entityTriggerDisplayHtml,
    escapeHtml,
    extractFileRenderItems,
    fileListHtml,
    iconGlyphHtml,
    type FileControlLabels,
} from "./html";
import {escapeAttrValue, parseBindKey} from "./rows";

export interface PanelP1PickersHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly scopeId: string;
    readonly store: SettingsStoreAdapter;
    readonly reporter: ErrorReporter;
    readonly items: readonly NormalizedSettingsItem[];
    findItem?(itemId: string): NormalizedSettingsItem | undefined;
    t(key: string, fallback?: string): string;
    isFrozen(): boolean;
    commitControl(encodedKey: string, value: unknown): void;
    showMessage(text: string, timeout?: number, type?: "info" | "error"): void;
    openMobileSheetDialog(options: MobileSheetDialogOptions): Dialog;
    buildActionContext(itemId: string): PanelActionContext;
}

const EMOJI_GROUP_I18N: Readonly<Record<string, string>> = {
    common: "panel.icon.groupCommon",
    notes: "panel.icon.groupNotes",
    tech: "panel.icon.groupTech",
    status: "panel.icon.groupStatus",
    nature: "panel.icon.groupNature",
};

export class PanelP1Pickers {
    private readonly activeDialogs = new Set<Dialog>();
    private readonly entityCache = new Map<string, EntityOption>();
    private readonly pendingTimers = new Set<{id: number; win: Window;}>();

    constructor(private readonly host: PanelP1PickersHost) {}

    dispose(): void {
        const dialogs = [...this.activeDialogs];
        this.activeDialogs.clear();
        dialogs.forEach((dialog) => {
            this.host.reporter.guardSilent("p1.dialog.destroy", () => dialog.destroy());
        });
        this.pendingTimers.forEach(({id, win}) => {
            try {
                win.clearTimeout(id);
            } catch {
                // ignore
            }
        });
        this.pendingTimers.clear();
        this.entityCache.clear();
    }

    /** 读取当前实例缓存的已解析实体映射表（用于初始渲染回显）。 */
    get resolvedEntityMap(): ReadonlyMap<string, EntityOption> {
        return this.entityCache;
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
    }

    private entityPlaceholderOf(field: EntityField): string {
        if (field.placeholder) {
            return this.host.t(field.placeholder);
        }
        if (field.entityType === "notebook") {
            return this.host.t("panel.entity.placeholderNotebook");
        }
        if (field.entityType === "document") {
            return this.host.t("panel.entity.placeholderDocument");
        }
        if (field.entityType === "template") {
            return this.host.t("panel.entity.placeholderTemplate");
        }
        if (field.entityType === "workspace-file") {
            return this.host.t("panel.entity.placeholderWorkspaceFile");
        }
        if (field.entityType === "block") {
            return this.host.t("panel.entity.placeholderBlock");
        }
        if (field.entityType === "av") {
            return this.host.t("panel.entity.placeholderAv");
        }
        return this.host.t("panel.entity.placeholderTag");
    }

    private fileLabelsOf(field: FileField): FileControlLabels {
        const multiple = isFileMultiple(field);
        return {
            choose: field.buttonLabel ?
                this.host.t(field.buttonLabel) :
                this.host.t(multiple ? "panel.file.chooseMultiple" : "panel.file.choose"),
            placeholder: field.placeholder ?
                this.host.t(field.placeholder) :
                this.host.t("panel.file.placeholder"),
            dropHint: field.dropHint ?
                this.host.t(field.dropHint) :
                this.host.t("panel.file.dropHint"),
            clear: this.host.t("panel.common.clear"),
            copy: this.host.t("panel.common.copy"),
            download: this.host.t("panel.common.download"),
            removeTemplate: this.host.t("panel.file.remove"),
        };
    }

    // ------------------------------------------------------------ 实体选择器（Notebook / Document / Tag）

    /** 面板渲染后异步补全已选思源实体（笔记本 / 文档）的可读名称。 */
    hydrateEntities(root: HTMLElement): void {
        const containers = Array.from(root.querySelectorAll<HTMLElement>("[data-psp-entity]"));
        if (containers.length === 0) {
            return;
        }
        let needNotebooks = false;
        let needAvs = false;
        const targets: Array<{
            container: HTMLElement;
            encoded: string;
            field: EntityField;
            values: string[];
        }> = [];

        for (const container of containers) {
            const encoded = container.dataset.pspEntity;
            if (!encoded) {
                continue;
            }
            const [itemId, key] = parseBindKey(encoded);
            const field = this.findField(itemId, key, "entity");
            if (!field) {
                continue;
            }
            const val = normalizeEntityValue(this.host.store.get(itemId)[key], field).value;
            const values = Array.isArray(val) ? val : (val ? [val] : []);
            if (values.length === 0) {
                continue;
            }
            const unresolved = values.filter((id) => !this.entityCache.has(id));
            if (unresolved.length === 0) {
                continue;
            }
            if (field.entityType === "notebook" && !field.resolveLabel && !field.loader) {
                needNotebooks = true;
            }
            if (field.entityType === "av" && !field.resolveLabel && !field.loader) {
                needAvs = true;
            }
            targets.push({container, encoded, field, values: unresolved});
        }

        if (targets.length === 0) {
            return;
        }

        void (async () => {
            if (needNotebooks) {
                try {
                    const notebooks = await fetchSiYuanNotebooks({includeClosed: true});
                    notebooks.forEach((nb) => {
                        this.entityCache.set(nb.id, nb);
                    });
                } catch {
                    // ignore hydration error
                }
            }
            if (needAvs) {
                try {
                    const avs = await searchSiYuanAttributeViews({query: ""});
                    avs.forEach((av) => {
                        this.entityCache.set(av.id, av);
                    });
                } catch {
                    // ignore hydration error
                }
            }
            for (const target of targets) {
                if (!target.container.isConnected) {
                    continue;
                }
                let updated = false;
                for (const id of target.values) {
                    if (this.entityCache.has(id)) {
                        updated = true;
                        continue;
                    }
                    if (target.field.resolveLabel) {
                        try {
                            const label = await target.field.resolveLabel(id);
                            if (label && label.trim()) {
                                this.entityCache.set(id, {id, label: label.trim()});
                                updated = true;
                            }
                        } catch {
                            // ignore
                        }
                    } else if (target.field.entityType === "document" || target.field.entityType === "block") {
                        const hPath = await resolveSiYuanDocHPath(id);
                        if (hPath) {
                            const title = hPath.split("/").filter(Boolean).pop() || hPath;
                            this.entityCache.set(id, {
                                id,
                                label: target.field.entityType === "block" ? `${title} (${id})` : title,
                                description: hPath,
                            });
                            updated = true;
                        }
                    } else if (target.field.entityType === "template" || target.field.entityType === "workspace-file") {
                        const base = id.split("/").filter(Boolean).pop() || id;
                        this.entityCache.set(id, {
                            id,
                            label: base,
                            description: id,
                            icon: defaultEntityIconName(target.field.entityType),
                        });
                        updated = true;
                    } else if (target.field.entityType === "tag") {
                        this.entityCache.set(id, {id, label: id.startsWith("#") ? id : `#${id}`});
                        updated = true;
                    }
                }
                if (updated && target.container.isConnected) {
                    const [itemId, key] = parseBindKey(target.encoded);
                    const val = normalizeEntityValue(this.host.store.get(itemId)[key], target.field).value;
                    this.syncEntityDisplay(target.container, target.encoded, val);
                }
            }
        })();
    }

    syncEntityDisplay(container: HTMLElement, encoded: string, value: string | readonly string[]): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "entity");
        if (!field) {
            return;
        }
        const c = this.host.classes;
        const multiple = isEntityMultiple(field);
        const disabled = container.getAttribute("aria-disabled") === "true";
        const displayOpts = {
            entityType: field.entityType,
            multiple,
            placeholder: this.entityPlaceholderOf(field),
            selectLabel: this.host.t("panel.common.select"),
            removeLabelTemplate: this.host.t("panel.tags.remove"),
            showIcon: field.showIcon,
            resolvedMap: this.entityCache,
            formatDisplay: field.formatDisplay,
            minItems: multiple ? resolveEntityLimits(field).min : undefined,
            disabled,
            ownerDocument: container.ownerDocument,
        };
        if (multiple) {
            const values = Array.isArray(value) ? value : [];
            const tagsBox = container.querySelector<HTMLElement>("[data-psp-entity-tags]");
            if (tagsBox) {
                tagsBox.innerHTML = entityTagsHtml(c, values, displayOpts);
                tagsBox.classList.toggle("fn__none", values.length === 0);
            }
            const clearBtn = container.querySelector<HTMLButtonElement>("[data-psp-entity-clear]");
            if (clearBtn) {
                clearBtn.classList.toggle("fn__none", values.length === 0);
            }
        } else {
            const singleVal = typeof value === "string" ? value : "";
            container.dataset.pspEntityValue = singleVal;
            const trigger = container.querySelector<HTMLButtonElement>("[data-psp-entity-trigger]");
            if (trigger) {
                trigger.innerHTML = entityTriggerDisplayHtml(c, singleVal, displayOpts);
            }
            const clearBtn = container.querySelector<HTMLButtonElement>("[data-psp-entity-clear]");
            if (clearBtn) {
                clearBtn.classList.toggle("fn__none", singleVal === "");
            }
        }
    }

    removeEntityTag(container: HTMLElement, encoded: string, targetId: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "entity");
        if (!field || !isEntityMultiple(field)) {
            return;
        }
        const current = normalizeEntityValue(this.host.store.get(itemId)[key], field).value;
        const list = Array.isArray(current) ? current.filter((id) => id !== targetId) : [];
        const {min} = resolveEntityLimits(field);
        if (list.length < min) {
            this.setFieldError(
                container,
                encoded,
                this.host.t("panel.entity.minItems").replace(/\{min\}/g, String(min)),
            );
            return;
        }
        if (field.validate) {
            const err = field.validate(list);
            if (err) {
                this.setFieldError(container, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(container, encoded, "");
        this.syncEntityDisplay(container, encoded, list);
        this.host.commitControl(encoded, list);
    }

    clearEntity(container: HTMLElement, encoded: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "entity");
        if (!field) {
            return;
        }
        const multiple = isEntityMultiple(field);
        const nextValue: string | string[] = multiple ? [] : "";
        if (multiple) {
            const {min} = resolveEntityLimits(field);
            if (min > 0) {
                this.setFieldError(
                    container,
                    encoded,
                    this.host.t("panel.entity.minItems").replace(/\{min\}/g, String(min)),
                );
                return;
            }
        }
        if (field.validate) {
            const err = field.validate(nextValue);
            if (err) {
                this.setFieldError(container, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(container, encoded, "");
        this.syncEntityDisplay(container, encoded, nextValue);
        this.host.commitControl(encoded, nextValue);
    }

    openEntityPicker(container: HTMLElement, encoded: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "entity");
        if (!field) {
            return;
        }

        const c = this.host.classes;
        const multiple = isEntityMultiple(field);
        const confirmOnSelect = field.confirmOnSelect ?? multiple;
        const {min, max} = resolveEntityLimits(field);
        const searchable = field.searchable !== false;
        const showRefresh = field.showRefresh !== false;
        const showIcon = field.showIcon !== false;
        const showPath = field.showPath !== false;
        const showId = field.showId === true;
        const showTagCount = field.showTagCount !== false;
        const browseMode = field.browseMode ?? "both";
        const maxDepth = typeof field.maxDepth === "number" && Number.isFinite(field.maxDepth) && field.maxDepth >= 0 ?
            Math.floor(field.maxDepth) :
            undefined;
        const debounceMs = typeof field.searchDebounceMs === "number" && Number.isFinite(field.searchDebounceMs) && field.searchDebounceMs >= 0 ?
            Math.floor(field.searchDebounceMs) :
            220;
        const explicitMaxModalHeight = typeof field.maxModalHeight === "number" && Number.isFinite(field.maxModalHeight) && field.maxModalHeight >= 160 ?
            Math.round(field.maxModalHeight) :
            undefined;

        const currentNorm = normalizeEntityValue(this.host.store.get(itemId)[key], field).value;
        const draft = new Set<string>(Array.isArray(currentNorm) ? currentNorm : (currentNorm ? [currentNorm] : []));

        const title = field.pickerTitle ? this.host.t(field.pickerTitle) : this.host.t(field.title);
        const searchPh = field.searchPlaceholder ?
            this.host.t(field.searchPlaceholder) :
            this.host.t(
                field.entityType === "document" ?
                    "panel.entity.searchDocsPlaceholder" :
                    (field.entityType === "block" ?
                        "panel.entity.searchBlocksPlaceholder" :
                        (field.entityType === "av" ?
                            "panel.entity.searchAvPlaceholder" :
                            "panel.entity.searchPlaceholder")),
            );
        const isRemoteSearchType =
            field.entityType === "document" ||
            field.entityType === "block" ||
            field.entityType === "av" ||
            field.entityType === "template";
        const isTreeType = field.entityType === "document" || field.entityType === "workspace-file";
        const emptyText = field.emptyText ? this.host.t(field.emptyText) : this.host.t("panel.entity.empty");

        const searchRowHtml = searchable || showRefresh ?
            `<div class="${c.pickerSearchRow}">
                ${
                    searchable ?
                        `<input class="b3-text-field fn__flex-1 ${c.pickerSearch}" type="text" data-psp-ep-search="1" autocomplete="off" spellcheck="false" placeholder="${
                            escapeHtml(searchPh)
                        }"/>` :
                        `<span class="fn__flex-1"></span>`
                }
                ${
                    showRefresh ?
                        `<button class="${c.inputActionBtn}" type="button" data-psp-ep-refresh="1" aria-label="${
                            escapeHtml(this.host.t("panel.common.refresh"))
                        }" title="${escapeHtml(this.host.t("panel.common.refresh"))}"><svg aria-hidden="true"><use xlink:href="#iconRefresh"></use></svg></button>` :
                        ""
                }
            </div>` :
            "";

        const manualRowHtml = field.allowManualInput ?
            `<div class="${c.pickerManualRow}">
                <input class="b3-text-field fn__flex-1" type="text" data-psp-ep-manual-input="1" autocomplete="off" spellcheck="false" placeholder="${
                    escapeHtml(this.host.t("panel.entity.manualPlaceholder"))
                }"/>
                <button class="b3-button b3-button--outline" type="button" data-psp-ep-manual-add="1">${
                    escapeHtml(this.host.t("panel.common.add"))
                }</button>
            </div>` :
            "";

        const footerHtml = confirmOnSelect ?
            `<div class="b3-dialog__action">
                <span class="${c.pickerStatus} fn__flex-1" data-psp-ep-count="1"></span>
                <button class="b3-button b3-button--cancel" type="button" data-psp-ep-cancel="1">${
                    escapeHtml(this.host.t("panel.common.cancel"))
                }</button>
                <div class="fn__space"></div>
                <button class="b3-button b3-button--text" type="button" data-psp-ep-confirm="1">${
                    escapeHtml(this.host.t("panel.common.confirm"))
                }</button>
            </div>` :
            "";

        const bodyStyleAttr = explicitMaxModalHeight ?
            ` style="--psp-picker-max-height:min(${explicitMaxModalHeight}px, 100%);"` :
            "";
        const content = `<div class="b3-dialog__content ${c.pickerModal}" style="display:flex;flex-direction:column;gap:8px;padding-bottom:18px;position:relative;">
    ${searchRowHtml}
    <div class="${c.pickerBody}"${bodyStyleAttr} data-psp-ep-body="1">
        <div class="${c.pickerEmpty}">${escapeHtml(this.host.t("panel.options.loading"))}</div>
    </div>
    ${manualRowHtml}
    <div class="${c.fieldError} fn__none" data-psp-ep-error="1" role="alert"></div>
</div>
${footerHtml}`;

        let debounceTimer: {id: number; win: Window;} | undefined;
        let loadSeq = 0;
        let closed = false;

        const clearDebounce = (): void => {
            if (!debounceTimer) {
                return;
            }
            this.pendingTimers.delete(debounceTimer);
            try {
                debounceTimer.win.clearTimeout(debounceTimer.id);
            } catch {
                // ignore
            }
            debounceTimer = undefined;
        };

        const dialog = this.host.openMobileSheetDialog({
            title,
            width: field.modalWidth ?? "520px",
            height: isMobileFrontend() ? undefined : (explicitMaxModalHeight ? undefined : "min(560px, 80vh)"),
            mobileSheet: {initiallyExpanded: false},
            content,
            destroyCallback: () => {
                closed = true;
                clearDebounce();
                this.activeDialogs.delete(dialog);
            },
        });
        dialog.element.setAttribute(MODAL_SCOPE_ATTR, this.host.scopeId);
        dialog.element.setAttribute("data-psp-entity-modal", "1");
        this.activeDialogs.add(dialog);

        const el = dialog.element;
        const bodyEl = el.querySelector<HTMLElement>("[data-psp-ep-body]");
        const searchInput = el.querySelector<HTMLInputElement>("[data-psp-ep-search]");
        const refreshBtn = el.querySelector<HTMLButtonElement>("[data-psp-ep-refresh]");
        const manualInput = el.querySelector<HTMLInputElement>("[data-psp-ep-manual-input]");
        const manualAddBtn = el.querySelector<HTMLButtonElement>("[data-psp-ep-manual-add]");
        const errorEl = el.querySelector<HTMLElement>("[data-psp-ep-error]");
        const countEl = el.querySelector<HTMLElement>("[data-psp-ep-count]");
        const cancelBtn = el.querySelector<HTMLButtonElement>("[data-psp-ep-cancel]");
        const confirmBtn = el.querySelector<HTMLButtonElement>("[data-psp-ep-confirm]");

        const notebookNames = new Map<string, string>();
        const expandedNodes = new Set<string>();
        const treeChildren = new Map<string, EntityOption[]>();
        const loadingNodes = new Set<string>();
        let rootItems: EntityOption[] = [];
        let searchResults: EntityOption[] | null = null;
        let lastError = "";

        const showError = (msg: string): void => {
            if (!errorEl) {
                return;
            }
            errorEl.textContent = msg;
            errorEl.title = msg;
            errorEl.classList.toggle("fn__none", !msg);
        };

        const updateCount = (): void => {
            if (countEl) {
                countEl.textContent = multiple ?
                    this.host.t("panel.entity.selectedCount").replace(/\{count\}/g, String(draft.size)) :
                    "";
            }
            if (manualAddBtn && multiple && max !== undefined) {
                manualAddBtn.disabled = draft.size >= max;
            }
        };

        const commitDraft = (): boolean => {
            const nextValue: string | string[] = multiple ? [...draft] : ([...draft][0] ?? "");
            if (multiple && draft.size < min) {
                showError(this.host.t("panel.entity.minItems").replace(/\{min\}/g, String(min)));
                return false;
            }
            if (field.validate) {
                let err: string | null | undefined;
                try {
                    err = field.validate(nextValue);
                } catch (error) {
                    this.host.reporter.report(`entity.${encoded}.validate`, error, false, el.ownerDocument);
                }
                if (err) {
                    showError(this.host.t(err));
                    return false;
                }
            }
            showError("");
            if (container.isConnected) {
                this.setFieldError(container, encoded, "");
                this.syncEntityDisplay(container, encoded, nextValue);
                this.host.commitControl(encoded, nextValue);
            }
            dialog.destroy();
            return true;
        };

        const renderGlyph = (icon: string | undefined, fallback: string): string => {
            if (!showIcon) {
                return "";
            }
            return entityIconHtml(icon, fallback, c.pickerItemIcon);
        };

        const renderFlatRow = (item: EntityOption, depth: number, isContainerOnly: boolean, nodeKey?: string): string => {
            const selected = !isContainerOnly && draft.has(item.id);
            const rowDisabled = !isContainerOnly && multiple && !selected && max !== undefined && draft.size >= max;
            const canExpand = isTreeType &&
                (isContainerOnly || item.hasChildren === true) &&
                (maxDepth === undefined || depth < maxDepth) &&
                Boolean(nodeKey);
            const isExpanded = nodeKey ? expandedNodes.has(nodeKey) : false;
            const isLoading = nodeKey ? loadingNodes.has(nodeKey) : false;
            const fallbackIcon = field.entityType === "notebook" || field.entityType === "document" || field.entityType === "tag" ?
                resolveSiYuanDefaultEntityIcon(
                    isContainerOnly || field.entityType === "notebook" ?
                        "notebook" :
                        (field.entityType === "tag" ? "tag" : (item.hasChildren ? "folder" : "file")),
                    el.ownerDocument,
                ) :
                (item.isDirectory ? "iconFolder" : defaultEntityIconName(field.entityType));

            const expandHtml = canExpand ?
                `<button class="${c.pickerItemExpand}" type="button" data-psp-ep-expand="${escapeHtml(nodeKey!)}" data-psp-ep-nb="${
                    escapeHtml(item.notebookId ?? (field.entityType === "document" ? item.id : ""))
                }" data-psp-ep-path="${escapeHtml(item.path ?? "/")}" data-psp-ep-depth="${depth}" aria-label="${
                    escapeHtml(this.host.t(isExpanded ? "panel.entity.collapse" : "panel.entity.expand"))
                }"><svg aria-hidden="true"><use xlink:href="#${
                    isLoading ? "iconRefresh" : (isExpanded ? "iconDown" : "iconRight")
                }"></use></svg></button>` :
                (isTreeType && searchResults === null ? `<span class="${c.pickerItemExpand}" aria-hidden="true"></span>` : "");

            const checkHtml = !isContainerOnly && multiple ?
                `<span class="${c.comboboxOptionCheck}" aria-hidden="true">${
                    selected ? CHECK_ICON_SVG : ""
                }</span>` :
                "";

            const descParts: string[] = [];
            if (showPath && item.description) {
                descParts.push(item.description);
            }
            if (showId && item.id !== item.label) {
                descParts.push(item.id);
            }
            const descHtml = descParts.length > 0 ?
                `<span class="${c.pickerItemDesc}">${escapeHtml(descParts.join(" · "))}</span>` :
                "";

            const badges: string[] = [];
            if (item.closed) {
                badges.push(`<span class="b3-chip b3-chip--small ${c.pickerItemBadge}">${escapeHtml(this.host.t("panel.entity.closed"))}</span>`);
            }
            if (item.badge) {
                badges.push(`<span class="b3-chip b3-chip--small ${c.pickerItemBadge}">${escapeHtml(item.badge)}</span>`);
            }
            if (showTagCount && typeof item.count === "number") {
                badges.push(`<span class="b3-chip b3-chip--small ${c.pickerItemBadge}">${item.count}</span>`);
            }
            const indentStyle = depth > 0 ? ` style="padding-inline-start:${8 + depth * 18}px;"` : "";
            const rowActionAttr = isContainerOnly ?
                `data-psp-ep-expand-row="${escapeHtml(nodeKey ?? "")}" data-psp-ep-nb="${
                    escapeHtml(item.notebookId ?? (field.entityType === "document" ? item.id : ""))
                }" data-psp-ep-path="${escapeHtml(item.path ?? "/")}" data-psp-ep-depth="${depth}"` :
                `data-psp-ep-pick="${escapeHtml(item.id)}"`;

            return `<div class="${c.pickerItem}${selected ? ` ${c.pickerItemSelected}` : ""}"${indentStyle} ${rowActionAttr} role="option" aria-selected="${
                selected ? "true" : "false"
            }"${rowDisabled ? ' aria-disabled="true"' : ""}>
    ${expandHtml}
    ${checkHtml}
    ${renderGlyph(item.icon, fallbackIcon)}
    <span class="${c.pickerItemMain}">
        <span class="${c.pickerItemLabel}">${escapeHtml(item.label)}</span>
        ${descHtml}
    </span>
    ${badges.join("")}
</div>`;
        };

        const renderTreeBranch = (parentKey: string, depth: number): string => {
            if (loadingNodes.has(parentKey)) {
                return `<div class="${c.pickerStatus}" style="padding-inline-start:${26 + depth * 18}px;">${
                    escapeHtml(this.host.t("panel.options.loading"))
                }</div>`;
            }
            const children = treeChildren.get(parentKey) ?? [];
            if (children.length === 0) {
                return `<div class="${c.pickerStatus}" style="padding-inline-start:${26 + depth * 18}px;">${
                    escapeHtml(emptyText)
                }</div>`;
            }
            return children.map((entry) => {
                const isContainerOnly = field.entityType === "workspace-file" &&
                    entry.isDirectory === true &&
                    field.allowDirectory !== true;
                const nodeKey = field.entityType === "workspace-file" ?
                    `fs::${entry.path ?? entry.id}` :
                    `${entry.notebookId ?? ""}::${entry.path ?? entry.id}`;
                let html = renderFlatRow(entry, depth, isContainerOnly, nodeKey);
                if (expandedNodes.has(nodeKey)) {
                    html += renderTreeBranch(nodeKey, depth + 1);
                }
                return html;
            }).join("");
        };

        const renderList = (): void => {
            if (!bodyEl || closed) {
                return;
            }
            updateCount();
            if (lastError) {
                bodyEl.innerHTML = `<div class="${c.pickerEmpty}">
                    <div>${escapeHtml(lastError)}</div>
                    <button class="b3-button b3-button--outline" type="button" style="margin-top:8px;" data-psp-ep-refresh="1">${
                        escapeHtml(this.host.t("panel.common.retry"))
                    }</button>
                </div>`;
                return;
            }
            const query = (searchInput?.value ?? "").trim().toLowerCase();

            // Remote search results mode (document / block / av / template)
            if (isRemoteSearchType && searchResults !== null) {
                if (searchResults.length === 0) {
                    bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(emptyText)}</div>`;
                    return;
                }
                bodyEl.innerHTML = `<div class="${c.pickerList}" role="listbox">${
                    searchResults.map((item) => renderFlatRow(item, 0, false)).join("")
                }</div>`;
                return;
            }

            // Document tree mode
            if (field.entityType === "document") {
                if (browseMode === "search") {
                    bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(searchPh)}</div>`;
                    return;
                }
                if (rootItems.length === 0) {
                    bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(emptyText)}</div>`;
                    return;
                }
                const rows = rootItems.map((nb) => {
                    const nodeKey = `${nb.id}::/`;
                    let html = renderFlatRow(nb, 0, true, nodeKey);
                    if (expandedNodes.has(nodeKey)) {
                        html += renderTreeBranch(nodeKey, 1);
                    }
                    return html;
                });
                bodyEl.innerHTML = `<div class="${c.pickerList}" role="listbox">${rows.join("")}</div>`;
                return;
            }

            // Workspace-file directory tree mode
            if (field.entityType === "workspace-file") {
                const filterTree = (list: readonly EntityOption[]): EntityOption[] => {
                    if (!query) {
                        return [...list];
                    }
                    return list.filter((item) =>
                        item.label.toLowerCase().includes(query) ||
                        item.id.toLowerCase().includes(query) ||
                        (item.description?.toLowerCase().includes(query) ?? false)
                    );
                };
                const visibleRoots = filterTree(rootItems);
                if (visibleRoots.length === 0) {
                    bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(emptyText)}</div>`;
                    return;
                }
                const rows = visibleRoots.map((entry) => {
                    const isContainerOnly = entry.isDirectory === true && field.allowDirectory !== true;
                    const nodeKey = `fs::${entry.path ?? entry.id}`;
                    let html = renderFlatRow(entry, 0, isContainerOnly, nodeKey);
                    if (expandedNodes.has(nodeKey)) {
                        html += renderTreeBranch(nodeKey, 1);
                    }
                    return html;
                });
                bodyEl.innerHTML = `<div class="${c.pickerList}" role="listbox">${rows.join("")}</div>`;
                return;
            }

            // Notebook, Tag, Template, Block, AV flat filterable list
            const filtered = query ?
                rootItems.filter((item) =>
                    item.label.toLowerCase().includes(query) ||
                    item.id.toLowerCase().includes(query) ||
                    (item.description?.toLowerCase().includes(query) ?? false) ||
                    (item.badge?.toLowerCase().includes(query) ?? false)
                ) :
                rootItems;
            if (filtered.length === 0) {
                bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(emptyText)}</div>`;
                return;
            }
            bodyEl.innerHTML = `<div class="${c.pickerList}" role="listbox">${
                filtered.map((item) => renderFlatRow(item, 0, false)).join("")
            }</div>`;
        };

        const cacheItems = (items: readonly EntityOption[]): void => {
            for (const item of items) {
                this.entityCache.set(item.id, item);
            }
        };

        let hasRenderedOnce = false;
        const setBodyLoading = (loading: boolean, preserveContent: boolean): void => {
            if (refreshBtn) {
                refreshBtn.disabled = loading;
                if (loading) {
                    refreshBtn.setAttribute("data-psp-spinning", "1");
                } else {
                    refreshBtn.removeAttribute("data-psp-spinning");
                }
            }
            if (!bodyEl) {
                return;
            }
            if (loading) {
                if (preserveContent && hasRenderedOnce) {
                    const rect = bodyEl.getBoundingClientRect();
                    if (rect.height > 0) {
                        bodyEl.style.minHeight = `${Math.ceil(rect.height)}px`;
                    }
                    bodyEl.setAttribute("data-psp-loading", "1");
                    bodyEl.setAttribute("aria-busy", "true");
                } else {
                    bodyEl.setAttribute("aria-busy", "true");
                    bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(this.host.t("panel.options.loading"))}</div>`;
                }
            } else {
                bodyEl.removeAttribute("data-psp-loading");
                bodyEl.removeAttribute("aria-busy");
                bodyEl.style.minHeight = "";
            }
        };

        const loadRoot = async (options: {preserveContent?: boolean;} = {}): Promise<void> => {
            const seq = ++loadSeq;
            const preserveContent = options.preserveContent === true;
            lastError = "";
            if (!preserveContent) {
                searchResults = null;
            }
            setBodyLoading(true, preserveContent);
            try {
                if (field.entityType === "block" && notebookNames.size === 0 && !field.loader) {
                    try {
                        const nbs = await fetchSiYuanNotebooks({includeClosed: field.includeClosed});
                        nbs.forEach((nb) => notebookNames.set(nb.id, nb.label));
                    } catch {
                        // ignore notebook name prefetch failure
                    }
                }
                const items = await loadEntityOptions(
                    field,
                    {
                        entityType: field.entityType,
                        query: "",
                        path: field.entityType === "workspace-file" ? (field.rootPath ?? "/data") : undefined,
                    },
                    notebookNames,
                );
                if (closed || seq !== loadSeq) {
                    return;
                }
                searchResults = null;
                if (preserveContent) {
                    treeChildren.clear();
                    expandedNodes.clear();
                }
                rootItems = items;
                if (field.entityType === "notebook" || field.entityType === "document") {
                    notebookNames.clear();
                    items.forEach((nb) => notebookNames.set(nb.id, nb.label));
                }
                if (field.entityType !== "document") {
                    cacheItems(items);
                }
                hasRenderedOnce = true;
                setBodyLoading(false, false);
                renderList();
            } catch (error) {
                if (closed || seq !== loadSeq) {
                    return;
                }
                this.host.reporter.report(`entity.${encoded}.load`, error, false, el.ownerDocument);
                lastError = this.host.t("panel.entity.loadFailed");
                setBodyLoading(false, false);
                renderList();
            }
        };

        const toggleExpandNode = async (nodeKey: string, notebookId: string, path: string): Promise<void> => {
            if (expandedNodes.has(nodeKey)) {
                expandedNodes.delete(nodeKey);
                renderList();
                return;
            }
            expandedNodes.add(nodeKey);
            if (treeChildren.has(nodeKey)) {
                renderList();
                return;
            }
            loadingNodes.add(nodeKey);
            renderList();
            try {
                const children = await loadEntityOptions(
                    field,
                    field.entityType === "workspace-file" ?
                        {entityType: "workspace-file", query: "", path} :
                        {entityType: "document", query: "", notebookId, path},
                    notebookNames,
                );
                if (closed) {
                    return;
                }
                cacheItems(children);
                treeChildren.set(nodeKey, children);
            } catch (error) {
                if (closed) {
                    return;
                }
                this.host.reporter.report(`entity.${encoded}.expand`, error, false, el.ownerDocument);
                treeChildren.set(nodeKey, []);
                showError(this.host.t("panel.entity.loadFailed"));
            } finally {
                loadingNodes.delete(nodeKey);
                renderList();
            }
        };

        const runDocSearch = async (query: string, options: {preserveContent?: boolean;} = {}): Promise<void> => {
            const clean = query.trim();
            if (!clean) {
                searchResults = null;
                lastError = "";
                setBodyLoading(false, false);
                renderList();
                return;
            }
            const seq = ++loadSeq;
            lastError = "";
            setBodyLoading(true, options.preserveContent ?? hasRenderedOnce);
            try {
                const results = await loadEntityOptions(
                    field,
                    {entityType: field.entityType, query: clean},
                    notebookNames,
                );
                if (closed || seq !== loadSeq) {
                    return;
                }
                cacheItems(results);
                searchResults = results;
                hasRenderedOnce = true;
                setBodyLoading(false, false);
                renderList();
            } catch (error) {
                if (closed || seq !== loadSeq) {
                    return;
                }
                this.host.reporter.report(`entity.${encoded}.search`, error, false, el.ownerDocument);
                lastError = this.host.t("panel.entity.loadFailed");
                setBodyLoading(false, false);
                renderList();
            }
        };

        const handlePick = (id: string): void => {
            showError("");
            if (multiple) {
                if (draft.has(id)) {
                    draft.delete(id);
                } else {
                    if (max !== undefined && draft.size >= max) {
                        showError(this.host.t("panel.entity.maxItems").replace(/\{max\}/g, String(max)));
                        return;
                    }
                    draft.add(id);
                }
                renderList();
                return;
            }
            draft.clear();
            draft.add(id);
            if (!confirmOnSelect) {
                commitDraft();
            } else {
                renderList();
            }
        };

        const handleManualAdd = (): void => {
            const raw = (manualInput?.value ?? "").trim();
            if (!raw) {
                return;
            }
            const clean = field.entityType === "tag" && raw.startsWith("#") ? raw.slice(1).trim() : raw;
            if (!clean) {
                return;
            }
            if (!this.entityCache.has(clean)) {
                this.entityCache.set(clean, {
                    id: clean,
                    label: field.entityType === "tag" ? `#${clean}` : clean,
                });
            }
            if (manualInput) {
                manualInput.value = "";
            }
            handlePick(clean);
        };

        el.addEventListener("click", (event) => {
            const target = event.target as HTMLElement | null;
            const refreshHit = target?.closest?.("[data-psp-ep-refresh]") as HTMLElement | null;
            if (refreshHit) {
                if (isRemoteSearchType && searchInput?.value.trim()) {
                    void runDocSearch(searchInput.value, {preserveContent: true});
                } else {
                    void loadRoot({preserveContent: true});
                }
                return;
            }
            const expandBtn = target?.closest?.("[data-psp-ep-expand]") as HTMLElement | null;
            if (expandBtn) {
                event.stopPropagation();
                const nodeKey = expandBtn.dataset.pspEpExpand ?? "";
                const nb = expandBtn.dataset.pspEpNb ?? "";
                const path = expandBtn.dataset.pspEpPath ?? "/";
                if (nodeKey && (field.entityType === "workspace-file" || nb)) {
                    void toggleExpandNode(nodeKey, nb, path);
                }
                return;
            }
            const expandRow = target?.closest?.("[data-psp-ep-expand-row]") as HTMLElement | null;
            if (expandRow) {
                const nodeKey = expandRow.dataset.pspEpExpandRow ?? "";
                const nb = expandRow.dataset.pspEpNb ?? "";
                const path = expandRow.dataset.pspEpPath ?? "/";
                if (nodeKey && (field.entityType === "workspace-file" || nb)) {
                    void toggleExpandNode(nodeKey, nb, path);
                }
                return;
            }
            const pickRow = target?.closest?.("[data-psp-ep-pick]") as HTMLElement | null;
            if (pickRow) {
                const id = pickRow.dataset.pspEpPick;
                if (id) {
                    handlePick(id);
                }
            }
        });

        searchInput?.addEventListener("input", () => {
            const query = searchInput.value;
            if (!isRemoteSearchType) {
                renderList();
                return;
            }
            if (field.entityType === "document" && browseMode === "tree") {
                renderList();
                return;
            }
            clearDebounce();
            const win = el.ownerDocument.defaultView ?? window;
            if (debounceMs === 0) {
                void runDocSearch(query);
                return;
            }
            const entry = {
                win,
                id: win.setTimeout(() => {
                    this.pendingTimers.delete(entry);
                    debounceTimer = undefined;
                    void runDocSearch(query);
                }, debounceMs),
            };
            debounceTimer = entry;
            this.pendingTimers.add(entry);
        });

        manualAddBtn?.addEventListener("click", handleManualAdd);
        manualInput?.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && !event.isComposing) {
                event.preventDefault();
                handleManualAdd();
            }
        });
        cancelBtn?.addEventListener("click", () => dialog.destroy());
        confirmBtn?.addEventListener("click", () => {
            commitDraft();
        });

        if (field.entityType === "document" && browseMode === "search") {
            renderList();
        } else {
            void loadRoot();
        }
        if (!isMobileFrontend()) {
            searchInput?.focus({preventScroll: true});
        }
    }

    // ------------------------------------------------------------ 图标 / Emoji 选择器

    syncIconDisplay(wrap: HTMLElement, encoded: string, value: string): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "icon");
        if (!field) {
            return;
        }
        const c = this.host.classes;
        const clean = value.trim();
        const isEmpty = clean === "";
        const prefix = field.symbolPrefix ?? "icon";
        wrap.dataset.pspIconValue = clean;

        const preview = wrap.querySelector<HTMLElement>("[data-psp-icon-preview]");
        if (preview) {
            preview.classList.toggle(c.iconPreviewEmpty, isEmpty);
            preview.innerHTML = isEmpty ? "" : iconGlyphHtml(clean, prefix);
        }
        const code = wrap.querySelector<HTMLElement>("[data-psp-icon-code]");
        if (code) {
            const ph = field.placeholder ? this.host.t(field.placeholder) : this.host.t("panel.icon.placeholder");
            const label = isEmpty ?
                ph :
                resolveIconDisplayLabel(clean, {
                    symbolPrefix: prefix,
                    doc: wrap.ownerDocument,
                });
            code.textContent = label;
            code.classList.toggle(c.datePlaceholder, isEmpty);
            if (!isEmpty && isSiYuanIconSymbol(clean, prefix)) {
                code.dataset.pspIconSymbol = "1";
            } else {
                delete code.dataset.pspIconSymbol;
            }
        }
        const clearBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-icon-clear]");
        if (clearBtn) {
            clearBtn.classList.toggle("fn__none", isEmpty);
        }
        wrap.querySelectorAll<HTMLButtonElement>("[data-psp-icon-preset]").forEach((btn) => {
            const active = btn.dataset.pspIconPreset === clean;
            btn.classList.toggle(c.iconPresetActive, active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    selectIconPreset(wrap: HTMLElement, encoded: string, presetValue: string): void {
        if (wrap.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "icon");
        if (!field) {
            return;
        }
        if (field.validate) {
            const err = field.validate(presetValue);
            if (err) {
                this.setFieldError(wrap, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(wrap, encoded, "");
        this.syncIconDisplay(wrap, encoded, presetValue);
        this.host.commitControl(encoded, presetValue);
    }

    clearIcon(wrap: HTMLElement, encoded: string): void {
        if (wrap.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "icon");
        if (!field) {
            return;
        }
        if (field.validate) {
            const err = field.validate("");
            if (err) {
                this.setFieldError(wrap, encoded, this.host.t(err));
                return;
            }
        }
        this.setFieldError(wrap, encoded, "");
        this.syncIconDisplay(wrap, encoded, "");
        this.host.commitControl(encoded, "");
    }

    openIconPicker(wrap: HTMLElement, encoded: string): void {
        if (wrap.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "icon");
        if (!field) {
            return;
        }
        const c = this.host.classes;
        const mode = field.mode ?? "both";
        const prefix = field.symbolPrefix ?? "icon";
        const searchable = field.searchable !== false;
        const confirmOnSelect = field.confirmOnSelect === true;
        const columns = resolveIconColumns(field.columns);
        const previewSize = resolveIconPreviewSize(field.previewSize);
        const explicitMaxGridHeight = typeof field.maxGridHeight === "number" && Number.isFinite(field.maxGridHeight) && field.maxGridHeight >= 140 ?
            Math.round(field.maxGridHeight) :
            undefined;
        const showLabelInGrid = field.showLabelInGrid === true;
        const currentValue = normalizeIconValue(this.host.store.get(itemId)[key], field).value;
        let draft = currentValue;

        const ownerDoc = wrap.ownerDocument;
        const symbols = mode === "emoji" ?
            [] :
            scanDocumentIconSymbols(ownerDoc, {
                prefix,
                symbols: field.symbols,
                replaceScannedSymbols: field.replaceScannedSymbols,
                excludeSymbols: field.excludeSymbols,
                fallbackMainDocument: field.fallbackMainDocument,
            });
        const emojiCatalog = mode === "siyuan" ?
            {options: [] as IconEmojiOption[], groupLabels: {} as Record<string, string>, fromHost: false} :
            resolveEmojiCatalog({
                emojis: field.emojis,
                replaceBuiltinEmojis: field.replaceBuiltinEmojis,
                doc: ownerDoc,
            });
        const emojis: IconEmojiOption[] = emojiCatalog.options;
        const customEmojiPaths = new Set<string>(
            emojis.filter((entry) => isCustomEmojiImagePath(entry.value)).map((entry) => entry.value),
        );

        let activeTab: "siyuan" | "emoji";
        if (mode === "siyuan") {
            activeTab = "siyuan";
        } else if (mode === "emoji") {
            activeTab = "emoji";
        } else if (field.defaultTab) {
            activeTab = field.defaultTab;
        } else if (draft && !isSiYuanIconSymbol(draft, prefix)) {
            activeTab = "emoji";
        } else {
            activeTab = "siyuan";
        }

        const formatPreviewLabel = (val: string): string => {
            const clean = val.trim();
            if (!clean) {
                return field.placeholder ? this.host.t(field.placeholder) : this.host.t("panel.icon.placeholder");
            }
            return resolveIconDisplayLabel(clean, {
                symbolPrefix: prefix,
                emojis,
                doc: ownerDoc,
            });
        };

        const title = field.pickerTitle ? this.host.t(field.pickerTitle) : this.host.t(field.title);
        const searchPh = field.searchPlaceholder ?
            this.host.t(field.searchPlaceholder) :
            this.host.t("panel.icon.searchPlaceholder");
        const emptyText = field.emptyText ? this.host.t(field.emptyText) : this.host.t("panel.icon.empty");

        const tabsHtml = mode === "both" ?
            `<div class="${c.pickerTabs}" role="tablist">
                <button class="${c.pickerTab}${activeTab === "siyuan" ? ` ${c.pickerTabActive}` : ""}" type="button" role="tab" data-psp-ip-tab="siyuan" aria-selected="${
                    activeTab === "siyuan" ? "true" : "false"
                }">${escapeHtml(this.host.t("panel.icon.tabSiYuan"))} (${symbols.length})</button>
                <button class="${c.pickerTab}${activeTab === "emoji" ? ` ${c.pickerTabActive}` : ""}" type="button" role="tab" data-psp-ip-tab="emoji" aria-selected="${
                    activeTab === "emoji" ? "true" : "false"
                }">${escapeHtml(this.host.t("panel.icon.tabEmoji"))} (${emojis.length})</button>
            </div>` :
            "";

        const searchHtml = searchable ?
            `<div class="${c.pickerSearchRow}">
                <input class="b3-text-field fn__flex-1 ${c.pickerSearch}" type="text" data-psp-ip-search="1" autocomplete="off" spellcheck="false" placeholder="${
                    escapeHtml(searchPh)
                }"/>
            </div>` :
            "";

        const customRowHtml = field.allowCustom ?
            `<div class="${c.pickerManualRow}">
                <input class="b3-text-field fn__flex-1" type="text" data-psp-ip-custom-input="1" autocomplete="off" spellcheck="false" value="${
                    escapeHtml(draft)
                }" placeholder="${escapeHtml(this.host.t("panel.icon.customPlaceholder"))}"/>
                <button class="b3-button b3-button--outline" type="button" data-psp-ip-custom-apply="1">${
                    escapeHtml(this.host.t("panel.icon.applyCustom"))
                }</button>
            </div>` :
            "";

        const modalPresets = field.showPresetsInline === false && field.presets && field.presets.length > 0 ?
            `<div class="${c.iconPresets}" style="flex-wrap:wrap;">${
                field.presets.filter((p) => p.trim() !== "").map((preset) =>
                    `<button class="${c.iconPreset}${preset === draft ? ` ${c.iconPresetActive}` : ""}" type="button" data-psp-ip-pick="${
                        escapeHtml(preset)
                    }" title="${escapeHtml(preset)}" aria-label="${escapeHtml(preset)}">${
                        iconGlyphHtml(preset, prefix)
                    }</button>`
                ).join("")
            }</div>` :
            "";

        const footerHtml = confirmOnSelect ?
            `<div class="b3-dialog__action">
                <button class="b3-button b3-button--cancel" type="button" data-psp-ip-cancel="1">${
                    escapeHtml(this.host.t("panel.common.cancel"))
                }</button>
                <div class="fn__space"></div>
                <button class="b3-button b3-button--text" type="button" data-psp-ip-confirm="1">${
                    escapeHtml(this.host.t("panel.common.confirm"))
                }</button>
            </div>` :
            "";

        const iconBodyMaxCss = explicitMaxGridHeight ?
            `--psp-picker-max-height:min(${explicitMaxGridHeight}px, 100%);` :
            "";
        const content = `<div class="b3-dialog__content ${c.pickerModal}" style="display:flex;flex-direction:column;gap:8px;padding-bottom:18px;position:relative;">
    <div class="${c.pickerPreviewBar}" data-psp-ip-preview-bar="1">
        <span class="${c.pickerPreviewGlyph}" data-psp-ip-preview-glyph="1">${iconGlyphHtml(draft, prefix)}</span>
        <span class="${c.pickerPreviewText}" data-psp-ip-preview-text="1"${
            draft && isSiYuanIconSymbol(draft, prefix) ? ' data-psp-icon-symbol="1"' : ""
        }>${escapeHtml(formatPreviewLabel(draft))}</span>
    </div>
    ${modalPresets}
    ${tabsHtml}
    ${searchHtml}
    <div class="${c.pickerBody}" style="${iconBodyMaxCss}--psp-icon-cols:${columns};--psp-icon-size:${previewSize}px;" data-psp-ip-body="1"></div>
    ${customRowHtml}
    <div class="${c.fieldError} fn__none" data-psp-ip-error="1" role="alert"></div>
</div>
${footerHtml}`;

        const dialog = this.host.openMobileSheetDialog({
            title,
            width: field.modalWidth ?? "480px",
            height: isMobileFrontend() ? undefined : (explicitMaxGridHeight ? undefined : "min(540px, 80vh)"),
            mobileSheet: {initiallyExpanded: false},
            content,
            destroyCallback: () => {
                this.activeDialogs.delete(dialog);
            },
        });
        dialog.element.setAttribute(MODAL_SCOPE_ATTR, this.host.scopeId);
        dialog.element.setAttribute("data-psp-icon-modal", "1");
        this.activeDialogs.add(dialog);

        const el = dialog.element;
        const bodyEl = el.querySelector<HTMLElement>("[data-psp-ip-body]");
        const searchInput = el.querySelector<HTMLInputElement>("[data-psp-ip-search]");
        const customInput = el.querySelector<HTMLInputElement>("[data-psp-ip-custom-input]");
        const customApplyBtn = el.querySelector<HTMLButtonElement>("[data-psp-ip-custom-apply]");
        const previewGlyph = el.querySelector<HTMLElement>("[data-psp-ip-preview-glyph]");
        const previewText = el.querySelector<HTMLElement>("[data-psp-ip-preview-text]");
        const errorEl = el.querySelector<HTMLElement>("[data-psp-ip-error]");
        const cancelBtn = el.querySelector<HTMLButtonElement>("[data-psp-ip-cancel]");
        const confirmBtn = el.querySelector<HTMLButtonElement>("[data-psp-ip-confirm]");

        const showError = (msg: string): void => {
            if (!errorEl) {
                return;
            }
            errorEl.textContent = msg;
            errorEl.title = msg;
            errorEl.classList.toggle("fn__none", !msg);
        };

        const syncPreview = (): void => {
            if (previewGlyph) {
                previewGlyph.innerHTML = iconGlyphHtml(draft, prefix);
            }
            if (previewText) {
                previewText.textContent = formatPreviewLabel(draft);
                if (draft && isSiYuanIconSymbol(draft, prefix)) {
                    previewText.dataset.pspIconSymbol = "1";
                } else {
                    delete previewText.dataset.pspIconSymbol;
                }
            }
            if (customInput && customInput.value !== draft) {
                customInput.value = draft;
            }
        };

        const commitIcon = (nextValue: string): boolean => {
            const clean = nextValue.trim();
            if (field.validate) {
                let err: string | null | undefined;
                try {
                    err = field.validate(clean);
                } catch (error) {
                    this.host.reporter.report(`icon.${encoded}.validate`, error, false, el.ownerDocument);
                }
                if (err) {
                    showError(this.host.t(err));
                    return false;
                }
            }
            showError("");
            if (wrap.isConnected) {
                this.setFieldError(wrap, encoded, "");
                this.syncIconDisplay(wrap, encoded, clean);
                this.host.commitControl(encoded, clean);
            }
            dialog.destroy();
            return true;
        };

        const renderGrid = (): void => {
            if (!bodyEl) {
                return;
            }
            const query = (searchInput?.value ?? "").trim().toLowerCase();
            if (activeTab === "siyuan") {
                const matched = query ?
                    symbols.filter((sym) => sym.toLowerCase().includes(query)) :
                    symbols;
                if (matched.length === 0) {
                    bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(emptyText)}</div>`;
                    return;
                }
                bodyEl.innerHTML = `<div class="${c.iconGrid}">${
                    matched.map((sym) => {
                        const active = sym === draft;
                        return `<button class="${c.iconTile}${active ? ` ${c.iconTileActive}` : ""}" type="button" data-psp-ip-pick="${
                            escapeHtml(sym)
                        }" title="${escapeHtml(sym)}" aria-label="${escapeHtml(sym)}" aria-pressed="${
                            active ? "true" : "false"
                        }"><span class="${c.iconTileGlyph}">${iconGlyphHtml(sym, prefix)}</span>${
                            showLabelInGrid ? `<span class="${c.iconTileLabel}">${escapeHtml(sym)}</span>` : ""
                        }</button>`;
                    }).join("")
                }</div>`;
                return;
            }

            const matched = query ?
                emojis.filter((entry) =>
                    entry.value.toLowerCase().includes(query) ||
                    (entry.label?.toLowerCase().includes(query) ?? false) ||
                    (entry.keywords?.some((kw) => kw.toLowerCase().includes(query)) ?? false)
                ) :
                emojis;
            if (matched.length === 0) {
                bodyEl.innerHTML = `<div class="${c.pickerEmpty}">${escapeHtml(emptyText)}</div>`;
                return;
            }

            const renderEmojiTile = (entry: IconEmojiOption): string => {
                const active = entry.value === draft;
                const label = entry.label || resolveIconDisplayLabel(entry.value, {symbolPrefix: prefix, emojis, doc: ownerDoc});
                return `<button class="${c.iconTile}${active ? ` ${c.iconTileActive}` : ""}" type="button" data-psp-ip-pick="${
                    escapeHtml(entry.value)
                }" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" aria-pressed="${
                    active ? "true" : "false"
                }"><span class="${c.iconTileGlyph}">${iconGlyphHtml(entry.value, prefix)}</span>${
                    showLabelInGrid ? `<span class="${c.iconTileLabel}">${escapeHtml(label)}</span>` : ""
                }</button>`;
            };

            if (query) {
                bodyEl.innerHTML = `<div class="${c.iconGrid}">${matched.map(renderEmojiTile).join("")}</div>`;
                return;
            }

            const grouped = new Map<string, IconEmojiOption[]>();
            for (const entry of matched) {
                const g = entry.group ?? "common";
                const list = grouped.get(g) ?? [];
                list.push(entry);
                grouped.set(g, list);
            }
            const blocks: string[] = [];
            for (const [groupId, list] of grouped.entries()) {
                const hostGroupTitle = emojiCatalog.groupLabels[groupId];
                const groupTitleKey = EMOJI_GROUP_I18N[groupId];
                const groupTitle = hostGroupTitle || (groupTitleKey ? this.host.t(groupTitleKey) : groupId);
                blocks.push(
                    `<div class="${c.iconGroupTitle}">${escapeHtml(groupTitle)}</div><div class="${c.iconGrid}">${
                        list.map(renderEmojiTile).join("")
                    }</div>`,
                );
            }
            bodyEl.innerHTML = blocks.join("");
        };

        const syncActiveTiles = (): void => {
            el.querySelectorAll<HTMLButtonElement>("[data-psp-ip-pick]").forEach((btn) => {
                const active = btn.dataset.pspIpPick === draft;
                btn.classList.toggle(c.iconTileActive, active);
                btn.classList.toggle(c.iconPresetActive, active && btn.classList.contains(c.iconPreset));
                btn.setAttribute("aria-pressed", active ? "true" : "false");
            });
        };

        el.addEventListener("click", (event) => {
            const target = event.target as HTMLElement | null;
            const tabBtn = target?.closest?.("[data-psp-ip-tab]") as HTMLButtonElement | null;
            if (tabBtn) {
                const nextTab = tabBtn.dataset.pspIpTab as "siyuan" | "emoji";
                if (nextTab === "siyuan" || nextTab === "emoji") {
                    activeTab = nextTab;
                    el.querySelectorAll<HTMLButtonElement>("[data-psp-ip-tab]").forEach((btn) => {
                        const active = btn.dataset.pspIpTab === activeTab;
                        btn.classList.toggle(c.pickerTabActive, active);
                        btn.setAttribute("aria-selected", active ? "true" : "false");
                    });
                    renderGrid();
                }
                return;
            }
            const pickBtn = target?.closest?.("[data-psp-ip-pick]") as HTMLButtonElement | null;
            if (pickBtn) {
                const val = pickBtn.dataset.pspIpPick ?? "";
                draft = val;
                showError("");
                syncPreview();
                if (!confirmOnSelect) {
                    commitIcon(val);
                } else {
                    syncActiveTiles();
                }
            }
        });

        const applyCustom = (): void => {
            const raw = customInput?.value ?? "";
            const check = validateIconInput(raw, {
                mode,
                symbolPrefix: prefix,
                customEmojiPaths,
            });
            if (!check.valid) {
                if (check.reason === "empty") {
                    showError("");
                    return;
                }
                const errKey = check.reason === "multipleEmojis" ?
                    "panel.icon.multipleEmojis" :
                    check.reason === "invalidSymbol" ?
                        "panel.icon.invalidSymbol" :
                        check.reason === "invalidEmoji" ?
                            "panel.icon.invalidEmoji" :
                            "panel.icon.invalidInput";
                showError(this.host.t(errKey));
                return;
            }
            draft = check.value;
            showError("");
            syncPreview();
            if (!confirmOnSelect) {
                commitIcon(check.value);
            } else {
                syncActiveTiles();
            }
        };

        searchInput?.addEventListener("input", renderGrid);
        customInput?.addEventListener("input", () => showError(""));
        customApplyBtn?.addEventListener("click", applyCustom);
        customInput?.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && !event.isComposing) {
                event.preventDefault();
                applyCustom();
            }
        });
        cancelBtn?.addEventListener("click", () => dialog.destroy());
        confirmBtn?.addEventListener("click", () => {
            commitIcon(draft);
        });

        renderGrid();
        if (!isMobileFrontend()) {
            searchInput?.focus({preventScroll: true});
        }
    }

    // ------------------------------------------------------------ 本地文件读取 / 导入控件

    triggerFilePicker(container: HTMLElement): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const input = container.querySelector<HTMLInputElement>("[data-psp-file-input]");
        if (input && !input.disabled) {
            input.click();
        }
    }

    syncFileDisplay(container: HTMLElement, encoded: string, value: unknown): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "file");
        if (!field || !isFilePersisted(field)) {
            return;
        }
        const c = this.host.classes;
        const multiple = isFileMultiple(field);
        const objectFormat = isFileObjectFormat(field);
        const disabled = container.getAttribute("aria-disabled") === "true";
        const labels = this.fileLabelsOf(field);
        const items = extractFileRenderItems(value, {
            multiple,
            objectFormat,
            showPreview: field.showPreview,
            previewMaxLength: field.previewMaxLength,
            fallbackName: this.host.t(field.title),
        });
        const hasItems = items.length > 0;

        const listEl = container.querySelector<HTMLElement>("[data-psp-file-list]");
        if (listEl) {
            listEl.innerHTML = fileListHtml(c, encoded, items, {
                multiple,
                showFileSize: field.showFileSize,
                copyable: field.copyable,
                downloadable: field.downloadable,
                clearable: field.clearable,
                disabled,
                labels,
            });
            listEl.classList.toggle("fn__none", !hasItems);
        }

        const summaryEl = container.querySelector<HTMLElement>("[data-psp-file-summary]");
        if (summaryEl) {
            const first = items[0];
            const summaryText = first ?
                (field.showFileSize !== false && typeof first.size === "number" ?
                    `${first.name} (${formatFileSize(first.size)})` :
                    first.name) :
                labels.placeholder;
            const thumbHtml = first?.imageSrc ?
                `<img class="${c.fileItemThumb}" src="${escapeHtml(first.imageSrc)}" alt="${escapeHtml(first.name)}"/>` :
                "";
            summaryEl.classList.toggle(c.filePlaceholder, !hasItems);
            summaryEl.innerHTML = `${thumbHtml}<span>${escapeHtml(summaryText)}</span>`;
        }

        container.querySelectorAll<HTMLButtonElement>(
            "[data-psp-file-clear], [data-psp-file-copy], [data-psp-file-download]",
        ).forEach((btn) => {
            if (!btn.closest("[data-psp-file-list]")) {
                btn.classList.toggle("fn__none", !hasItems);
            }
        });
    }

    async handleFilesSelected(container: HTMLElement, encoded: string, fileList: FileList | readonly File[]): Promise<void> {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "file");
        if (!field) {
            return;
        }
        const files = Array.from(fileList);
        if (files.length === 0) {
            return;
        }
        const multiple = isFileMultiple(field);
        const persisted = isFilePersisted(field);
        const objectFormat = isFileObjectFormat(field);
        const readAs = resolveFileReadMode(field);
        const chosen = multiple ? files : [files[0]];

        const currentVal = persisted ?
            normalizeFileValue(this.host.store.get(itemId)[key], field).value :
            undefined;
        const existingList = multiple && Array.isArray(currentVal) && field.replaceOnSelect !== true ?
            [...currentVal] :
            [];

        // 1. Validate file count
        if (multiple && typeof field.maxFiles === "number" && Number.isFinite(field.maxFiles) && field.maxFiles >= 0) {
            const limit = Math.floor(field.maxFiles);
            if (existingList.length + chosen.length > limit) {
                this.setFieldError(
                    container,
                    encoded,
                    this.host.t("panel.file.maxFiles").replace(/\{max\}/g, String(limit)),
                );
                return;
            }
        }

        // 2. Validate accept & individual file size
        const maxSize = typeof field.maxSizeBytes === "number" && Number.isFinite(field.maxSizeBytes) && field.maxSizeBytes > 0 ?
            field.maxSizeBytes :
            undefined;
        for (const file of chosen) {
            if (!matchesFileAccept(file, field.accept)) {
                this.setFieldError(container, encoded, this.host.t("panel.file.invalidType"));
                return;
            }
            if (maxSize !== undefined && file.size > maxSize) {
                this.setFieldError(
                    container,
                    encoded,
                    this.host.t("panel.file.tooLarge").replace(/\{max\}/g, formatFileSize(maxSize)),
                );
                return;
            }
        }

        // 3. Validate total size
        if (typeof field.maxTotalSizeBytes === "number" && Number.isFinite(field.maxTotalSizeBytes) && field.maxTotalSizeBytes > 0) {
            const existingBytes = existingList.reduce<number>((sum, entry) => {
                const normalized = normalizeFileEntry(entry);
                if (normalized) {
                    return sum + normalized.size;
                }
                return sum + (typeof entry === "string" ? entry.length : 0);
            }, 0);
            const incomingBytes = chosen.reduce((sum, file) => sum + file.size, 0);
            if (existingBytes + incomingBytes > field.maxTotalSizeBytes) {
                this.setFieldError(
                    container,
                    encoded,
                    this.host.t("panel.file.totalTooLarge").replace(/\{max\}/g, formatFileSize(field.maxTotalSizeBytes)),
                );
                return;
            }
        }

        // 4. Read files in pure browser runtime
        const payloads: ReadFilePayload[] = [];
        for (const file of chosen) {
            try {
                const payload = await readBrowserFile(file, {
                    readAs,
                    encoding: field.encoding,
                    window: container.ownerDocument.defaultView,
                });
                payloads.push(payload);
            } catch (error) {
                const isJsonErr = readAs === "json" && error instanceof SyntaxError;
                this.setFieldError(
                    container,
                    encoded,
                    this.host.t(isJsonErr ? "panel.file.invalidJson" : "panel.file.readFailed"),
                );
                return;
            }
        }

        // 5. Run sync/async custom validation hook
        if (field.validate) {
            for (const payload of payloads) {
                try {
                    const err = await field.validate(payload, currentVal);
                    if (err) {
                        this.setFieldError(container, encoded, this.host.t(err));
                        return;
                    }
                } catch (error) {
                    this.host.reporter.report(`file.${encoded}.validate`, error, false, container.ownerDocument);
                    this.setFieldError(container, encoded, this.host.t("panel.file.readFailed"));
                    return;
                }
            }
        }

        this.setFieldError(container, encoded, "");

        // 6. Persist if enabled
        if (persisted) {
            let nextValue: unknown;
            if (multiple) {
                const mapped = payloads.map((payload) => toStoredFileValue(payload, objectFormat));
                nextValue = field.replaceOnSelect === true ? mapped : [...existingList, ...mapped];
            } else {
                nextValue = toStoredFileValue(payloads[0], objectFormat);
            }
            if (container.isConnected) {
                this.syncFileDisplay(container, encoded, nextValue);
            }
            this.host.commitControl(encoded, nextValue);
        }

        // 7. Invoke onSelect callback
        if (field.onSelect) {
            try {
                await field.onSelect(payloads, this.host.buildActionContext(itemId));
            } catch (error) {
                this.host.reporter.report(`file.${encoded}.onSelect`, error, true, container.ownerDocument);
            }
        }
    }

    removeFileItem(container: HTMLElement, encoded: string, index: number): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "file");
        if (!field || !isFilePersisted(field)) {
            return;
        }
        if (!isFileMultiple(field)) {
            this.clearFile(container, encoded);
            return;
        }
        const current = normalizeFileValue(this.host.store.get(itemId)[key], field).value;
        if (!Array.isArray(current) || index < 0 || index >= current.length) {
            return;
        }
        const next = current.filter((_, idx) => idx !== index);
        this.setFieldError(container, encoded, "");
        this.syncFileDisplay(container, encoded, next);
        this.host.commitControl(encoded, next);
    }

    clearFile(container: HTMLElement, encoded: string): void {
        if (container.getAttribute("aria-disabled") === "true" || this.host.isFrozen()) {
            return;
        }
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "file");
        if (!field || !isFilePersisted(field)) {
            return;
        }
        const multiple = isFileMultiple(field);
        const objectFormat = isFileObjectFormat(field);
        const readAs = resolveFileReadMode(field);
        const emptyVal: unknown = multiple ? [] : (objectFormat || readAs === "json" ? null : "");
        this.setFieldError(container, encoded, "");
        this.syncFileDisplay(container, encoded, emptyVal);
        this.host.commitControl(encoded, emptyVal);
    }

    private resolveFileEntryAt(encoded: string, index: number): unknown {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "file");
        if (!field || !isFilePersisted(field)) {
            return undefined;
        }
        const val = normalizeFileValue(this.host.store.get(itemId)[key], field).value;
        if (isFileMultiple(field)) {
            return Array.isArray(val) ? val[index] : undefined;
        }
        return val;
    }

    copyFileContent(container: HTMLElement, encoded: string, index = 0): void {
        const target = this.resolveFileEntryAt(encoded, index);
        if (target === undefined || target === null || target === "") {
            return;
        }
        const entry = normalizeFileEntry(target);
        const content = entry ? entry.content : target;
        const text = typeof content === "string" ? content : JSON.stringify(content ?? "", null, 2);
        void copyTextToClipboard(text, container.ownerDocument).then((ok) => {
            this.host.showMessage(
                this.host.t(ok ? "panel.common.copied" : "panel.common.copyFailed"),
                2500,
                ok ? "info" : "error",
            );
        });
    }

    downloadFileContent(container: HTMLElement, encoded: string, index = 0): void {
        const [itemId, key] = parseBindKey(encoded);
        const field = this.findField(itemId, key, "file");
        const target = this.resolveFileEntryAt(encoded, index);
        if (!field || target === undefined || target === null || target === "") {
            return;
        }
        const fallbackName = `${field.key || "file"}${field.readAs === "json" ? ".json" : ".txt"}`;
        downloadStoredFile(container.ownerDocument, target, fallbackName);
    }
}
