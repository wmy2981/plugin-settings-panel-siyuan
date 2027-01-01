/**
 * 设置面板「改完即落盘」引擎：防抖合并写盘、在途输入保护、失败自动回滚控件、开启自动展开子项。
 */
import type {ErrorReporter} from "../core/error";
import type {
    ItemConfig,
    NormalizedSettingsItem,
    PanelLogger,
    SettingsStoreAdapter,
} from "../types";
import {
    bindKey,
    parseBindKey,
} from "./rows";

export interface PanelEditsHost {
    readonly root: HTMLElement | undefined;
    readonly items: readonly NormalizedSettingsItem[];
    readonly store: SettingsStoreAdapter;
    readonly logger: PanelLogger;
    readonly reporter: ErrorReporter;
    readonly debounceMs: number;
    readonly autoExpandOnEnable: boolean;
    findItem?(itemId: string): NormalizedSettingsItem | undefined;
    isCollapseEnabled(): boolean;
    isDisposed(): boolean;
    isItemCollapsedInDom(itemId: string): boolean;
    setItemCollapse(itemId: string, collapsed: boolean): void;
    notifyChange(itemId: string, config: ItemConfig): void;
    syncSegmentedValue?(container: HTMLElement, value: string, animate: boolean): void;
    syncCustomFields?(itemId: string, config: ItemConfig): void;
}

interface ControlBinding<T extends HTMLElement> {
    readonly element: T;
    readonly encoded: string;
    readonly key: string;
}

interface ItemControlGroup {
    switches: ControlBinding<HTMLInputElement>[];
    selects: ControlBinding<HTMLSelectElement>[];
    segmenteds: ControlBinding<HTMLElement>[];
    inputs: ControlBinding<HTMLInputElement | HTMLTextAreaElement>[];
}

export class PanelEdits {
    private pending = new Map<string, ItemConfig>();
    private readonly dirtyControls = new Map<string, number>();
    private editSeq = 0;
    private flushTimer?: number;
    private frozen = false;
    private controlIndex?: Map<string, ItemControlGroup>;
    private controlIndexRoot?: HTMLElement;

    constructor(private readonly host: PanelEditsHost) {}

    get isFrozen(): boolean {
        return this.frozen;
    }

    invalidateControlIndex(): void {
        this.controlIndex = undefined;
        this.controlIndexRoot = undefined;
    }

    reset(): void {
        this.pending = new Map();
        this.dirtyControls.clear();
        this.frozen = false;
        this.clearFlushTimer();
        this.invalidateControlIndex();
    }

    freeze(): void {
        this.frozen = true;
    }

    unfreeze(): void {
        this.frozen = false;
    }

    discardAll(): void {
        this.clearFlushTimer();
        this.pending = new Map();
        this.dirtyControls.clear();
    }

    private lookupItem(itemId: string): NormalizedSettingsItem | undefined {
        return this.host.findItem ?
            this.host.findItem(itemId) :
            this.host.items.find((entry) => entry.id === itemId);
    }

    commitControl(encodedKey: string, value: unknown): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        const item = this.lookupItem(target.itemId);
        if (item && this.host.autoExpandOnEnable && this.host.isCollapseEnabled()) {
            const prevConfig = this.host.store.get(target.itemId);
            const wasEnabled = item.isEnabled ? item.isEnabled(prevConfig) : prevConfig.enabled === true;
            const nextConfig = {...prevConfig, [target.key]: value};
            const willBeEnabled = item.isEnabled ? item.isEnabled(nextConfig) : nextConfig.enabled === true;
            if (!wasEnabled && willBeEnabled && this.host.isItemCollapsedInDom(target.itemId)) {
                this.host.setItemCollapse(target.itemId, false);
            }
        }
        void this.commit(target.itemId, {[target.key]: value});
    }

    typeInput(encodedKey: string, raw: string): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        if (!target.numeric) {
            this.schedule(target.itemId, {[target.key]: raw});
            return;
        }
        if (raw.trim() === "") {
            return;
        }
        const value = Number(raw);
        if (Number.isFinite(value)) {
            this.schedule(target.itemId, {[target.key]: value});
        }
    }

    commitInput(encodedKey: string, raw: string): void {
        const target = this.targetOf(encodedKey);
        if (!target) {
            return;
        }
        void this.commit(target.itemId, {[target.key]: target.numeric ? Number(raw) : raw});
    }

    private targetOf(encodedKey: string): {itemId: string; key: string; numeric: boolean;} | undefined {
        const [itemId, key] = parseBindKey(encodedKey);
        const item = this.lookupItem(itemId);
        if (!item) {
            this.host.logger.warn(`control "${encodedKey}" has no matching item, change discarded`);
            return undefined;
        }
        const field = item.settings.find((entry) => entry.key === key);
        return {itemId, key, numeric: field?.kind === "number"};
    }

    private commit(itemId: string, patch: ItemConfig): Promise<void> {
        if (this.frozen) {
            return Promise.resolve();
        }
        this.markEdits(itemId, patch);
        const queued = this.pending.get(itemId);
        this.pending.delete(itemId);
        this.clearFlushTimer();
        const writing = this.write(itemId, queued ? {...queued, ...patch} : patch);
        if (this.pending.size > 0) {
            this.armFlushTimer();
        }
        return writing;
    }

    private schedule(itemId: string, patch: ItemConfig): void {
        if (this.frozen) {
            return;
        }
        this.markEdits(itemId, patch);
        this.pending.set(itemId, {...this.pending.get(itemId), ...patch});
        this.clearFlushTimer();
        if (this.host.debounceMs <= 0) {
            void this.flushPending();
            return;
        }
        this.armFlushTimer();
    }

    private markEdits(itemId: string, patch: ItemConfig): void {
        for (const key of Object.keys(patch)) {
            this.dirtyControls.set(bindKey(itemId, key), ++this.editSeq);
        }
    }

    private settleEdits(itemId: string, patch: ItemConfig, editSeq: number): void {
        for (const key of Object.keys(patch)) {
            const encoded = bindKey(itemId, key);
            const last = this.dirtyControls.get(encoded);
            if (last !== undefined && last <= editSeq) {
                this.dirtyControls.delete(encoded);
            }
        }
    }

    private armFlushTimer(): void {
        this.flushTimer = window.setTimeout(() => {
            this.flushTimer = undefined;
            void this.flushPending();
        }, this.host.debounceMs);
    }

    async flushPending(): Promise<void> {
        this.clearFlushTimer();
        if (this.pending.size === 0) {
            return;
        }
        if (this.host.isDisposed()) {
            this.pending = new Map();
            return;
        }
        const queued = [...this.pending];
        this.pending = new Map();
        for (const [itemId, patch] of queued) {
            await this.write(itemId, patch);
        }
    }

    clearFlushTimer(): void {
        if (this.flushTimer === undefined) {
            return;
        }
        window.clearTimeout(this.flushTimer);
        this.flushTimer = undefined;
    }

    private async write(itemId: string, patch: ItemConfig): Promise<void> {
        const editSeq = this.editSeq;
        let succeeded = false;
        try {
            await this.host.store.patch(itemId, patch);
            succeeded = true;
        } catch (error) {
            this.host.reporter.report(`settings.${itemId}`, error, true, this.host.root?.ownerDocument);
        } finally {
            this.settleEdits(itemId, patch, editSeq);
            this.syncControls(itemId);
            if (succeeded) {
                this.host.notifyChange(itemId, {...this.host.store.get(itemId)});
            }
        }
    }

    syncControls(itemId: string): void {
        this.applyConfig(itemId, this.host.store.get(itemId));
    }

    private ensureControlIndex(root: HTMLElement): Map<string, ItemControlGroup> {
        if (this.controlIndex && this.controlIndexRoot === root) {
            return this.controlIndex;
        }
        const map = new Map<string, ItemControlGroup>();
        const groupOf = (itemId: string): ItemControlGroup => {
            let group = map.get(itemId);
            if (!group) {
                group = {switches: [], selects: [], segmenteds: [], inputs: []};
                map.set(itemId, group);
            }
            return group;
        };
        root.querySelectorAll<HTMLInputElement>("[data-psp-switch]").forEach((input) => {
            const encoded = input.dataset.pspSwitch;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).switches.push({element: input, encoded, key});
            }
        });
        root.querySelectorAll<HTMLSelectElement>("[data-psp-select]").forEach((select) => {
            const encoded = select.dataset.pspSelect;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).selects.push({element: select, encoded, key});
            }
        });
        root.querySelectorAll<HTMLElement>("[data-psp-segmented]").forEach((segmented) => {
            const encoded = segmented.dataset.pspSegmented;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).segmenteds.push({element: segmented, encoded, key});
            }
        });
        root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
            "[data-psp-number], [data-psp-text], [data-psp-textarea]",
        ).forEach((input) => {
            const encoded = input.dataset.pspNumber ?? input.dataset.pspText ?? input.dataset.pspTextarea;
            if (!encoded) {
                return;
            }
            const [id, key] = parseBindKey(encoded);
            if (key) {
                groupOf(id).inputs.push({element: input, encoded, key});
            }
        });
        this.controlIndex = map;
        this.controlIndexRoot = root;
        return map;
    }

    applyConfig(itemId: string, config: ItemConfig): void {
        const root = this.host.root;
        if (!root) {
            return;
        }
        const group = this.ensureControlIndex(root).get(itemId);
        if (group) {
            for (const {element, encoded, key} of group.switches) {
                if (!this.dirtyControls.has(encoded)) {
                    const next = config[key] === true;
                    if (element.checked !== next) {
                        element.checked = next;
                    }
                }
            }
            for (const {element, encoded, key} of group.selects) {
                if (!this.dirtyControls.has(encoded)) {
                    const next = String(config[key] ?? "");
                    if (element.value !== next) {
                        element.value = next;
                    }
                }
            }
            for (const {element, encoded, key} of group.segmenteds) {
                if (!this.dirtyControls.has(encoded)) {
                    this.host.syncSegmentedValue?.(element, String(config[key] ?? ""), true);
                }
            }
            for (const {element, encoded, key} of group.inputs) {
                if (!this.dirtyControls.has(encoded)) {
                    const next = String(config[key] ?? "");
                    if (element.value !== next) {
                        element.value = next;
                    }
                }
            }
        }
        this.host.syncCustomFields?.(itemId, config);
    }
}
