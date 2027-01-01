/**
 * 实例级「设置项折叠」状态存储与持久化（无模块全局单例）。
 */
import type {Plugin} from "siyuan";
import type {
    CollapseMode,
    NormalizedSettingsItem,
    PanelLogger,
    SettingField,
} from "../types";
import {
    isReadonlyHost,
    readStoredFile,
    removeStoredFile,
    writeStoredFile,
} from "./storage-io";

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const isSafeId = (id: string): boolean => SAFE_ID_PATTERN.test(id) && !FORBIDDEN_KEYS.has(id);

export type CollapseStateMap = Record<string, boolean>;

export interface CollapseStoreOptions {
    mode?: CollapseMode;
    persist?: boolean;
    storageName?: string;
    verifyWrite?: boolean;
    logger?: PanelLogger;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const parseCollapseStates = (raw: unknown, logger?: PanelLogger): CollapseStateMap => {
    if (raw === null || typeof raw === "undefined" || raw === "") {
        return {};
    }
    if (!isPlainObject(raw)) {
        logger?.warn("collapse-state is not a plain object, ignoring stored data", raw);
        return {};
    }
    const result: CollapseStateMap = {};
    for (const [id, value] of Object.entries(raw)) {
        if (!isSafeId(id) || typeof value !== "boolean") {
            continue;
        }
        result[id] = value;
    }
    return result;
};

/** 解析分组型条目中应当提至主行的内联控件字段（若有）。 */
export const resolveInlineField = (
    item: NormalizedSettingsItem,
): Extract<SettingField, {kind: "switch" | "select" | "segmented" | "slider" | "stepper";}> | undefined => {
    if (item.kind !== "group") {
        return undefined;
    }
    const policy = item.inlineControl ?? "auto";
    if (policy === "none") {
        return undefined;
    }
    if (policy !== "auto") {
        return item.settings.find(
            (field): field is Extract<SettingField, {kind: "switch" | "select" | "segmented" | "slider" | "stepper";}> =>
                (field.kind === "switch" || field.kind === "select" || field.kind === "segmented" ||
                    field.kind === "slider" || field.kind === "stepper") &&
                field.key === policy,
        );
    }
    const toggle = item.settings.find(
        (field): field is Extract<SettingField, {kind: "switch";}> =>
            field.kind === "switch" && field.key === "enabled",
    );
    if (toggle) {
        return toggle;
    }
    if (item.isEnabled) {
        return item.settings.find(
            (field): field is Extract<SettingField, {kind: "select" | "segmented";}> =>
                field.kind === "select" || (field.kind === "segmented" && field.layout === "row"),
        );
    }
    return undefined;
};

/** 判定条目是否包含可折叠的子设置行。 */
export const hasCollapsibleSettings = (item: NormalizedSettingsItem): boolean => {
    if (item.kind !== "group") {
        return false;
    }
    const inline = resolveInlineField(item);
    return item.settings.some((field) => field !== inline);
};

export class CollapseStateStore {
    private readonly plugin: Plugin;
    private mode: CollapseMode;
    private persist: boolean;
    private readonly storageName: string;
    private readonly verifyWrite: boolean;
    private readonly logger?: PanelLogger;

    private states: CollapseStateMap = {};
    private committedStates: CollapseStateMap = {};
    private loaded = false;
    private loading?: Promise<void>;
    private writeQueue: Promise<void> = Promise.resolve();
    private clearGeneration = 0;
    private readonly keySeq = new Map<string, number>();
    private editSeq = 0;
    private readonly stateListeners = new Set<() => void>();
    private readonly modeListeners = new Set<() => void>();

    constructor(plugin: Plugin, options: CollapseStoreOptions = {}) {
        this.plugin = plugin;
        this.mode = options.mode ?? "expanded";
        this.persist = options.persist !== false;
        this.storageName = options.storageName ?? "collapse-state";
        this.verifyWrite = options.verifyWrite !== false;
        this.logger = options.logger;
        if (!this.persist) {
            this.loaded = true;
        }
    }

    get isLoaded(): boolean {
        return this.loaded;
    }

    getMode(): CollapseMode {
        return this.mode;
    }

    isEnabled(): boolean {
        return this.mode !== "disabled";
    }

    isDefaultCollapsed(): boolean {
        return this.mode === "collapsed";
    }

    setMode(mode: CollapseMode): void {
        if (this.mode === mode) {
            return;
        }
        this.mode = mode;
        this.logger?.info("collapse mode updated", {mode});
        this.modeListeners.forEach((listener) => listener());
    }

    setPersist(persist: boolean): void {
        this.persist = persist;
        if (!persist) {
            this.loaded = true;
        }
    }

    subscribeMode(listener: () => void): () => void {
        this.modeListeners.add(listener);
        return () => this.modeListeners.delete(listener);
    }

    snapshot(): CollapseStateMap {
        return {...this.states};
    }

    isCollapsed(itemId: string): boolean {
        if (!this.isEnabled()) {
            return false;
        }
        if (Object.prototype.hasOwnProperty.call(this.states, itemId)) {
            return this.states[itemId] === true;
        }
        return this.isDefaultCollapsed();
    }

    subscribe(listener: () => void): () => void {
        this.stateListeners.add(listener);
        return () => this.stateListeners.delete(listener);
    }

    private notifyStates(): void {
        this.stateListeners.forEach((listener) => listener());
    }

    async load(): Promise<void> {
        if (!this.persist || this.loaded) {
            this.loaded = true;
            return;
        }
        if (this.loading) {
            return this.loading;
        }
        const pending = (async () => {
            const generation = this.clearGeneration;
            const raw = await readStoredFile(this.plugin, this.storageName, this.logger);
            if (generation !== this.clearGeneration) {
                return;
            }
            const parsed = parseCollapseStates(raw, this.logger);
            this.committedStates = {...parsed};
            this.states = {...parsed, ...this.states};
            this.loaded = true;
            this.notifyStates();
        })().finally(() => {
            if (this.loading === pending) {
                this.loading = undefined;
            }
        });
        this.loading = pending;
        return pending;
    }

    async setCollapsed(itemId: string, collapsed: boolean): Promise<boolean> {
        if (!isSafeId(itemId)) {
            return false;
        }
        await this.applyUpdate({[itemId]: collapsed});
        return this.isCollapsed(itemId);
    }

    async setAllCollapsed(itemIds: readonly string[], collapsed: boolean): Promise<number> {
        const patch: CollapseStateMap = {};
        let count = 0;
        for (const id of itemIds) {
            if (isSafeId(id) && !Object.prototype.hasOwnProperty.call(patch, id)) {
                patch[id] = collapsed;
                count += 1;
            }
        }
        if (count === 0) {
            return 0;
        }
        await this.applyUpdate(patch);
        return count;
    }

    async clearAll(): Promise<void> {
        if (!this.persist || isReadonlyHost()) {
            this.clearGeneration += 1;
            this.states = {};
            this.committedStates = {};
            this.keySeq.clear();
            this.loaded = true;
            this.notifyStates();
            return;
        }
        const task = this.writeQueue.catch((): void => undefined).then(async () => {
            const status = await removeStoredFile(this.plugin, this.storageName, this.logger);
            if (!status.ok) {
                throw new Error(status.detail);
            }
            this.clearGeneration += 1;
            this.states = {};
            this.committedStates = {};
            this.keySeq.clear();
            this.loaded = true;
            this.notifyStates();
        });
        this.writeQueue = task;
        return task;
    }

    private applyUpdate(patch: CollapseStateMap): Promise<void> {
        const entries = Object.entries(patch);
        const changed = entries.some(([id, value]) =>
            !Object.prototype.hasOwnProperty.call(this.states, id) || this.states[id] !== value
        );
        if (!changed) {
            return Promise.resolve();
        }
        const seq = ++this.editSeq;
        const touchedIds: string[] = [];
        for (const [id, value] of entries) {
            this.states[id] = value;
            this.keySeq.set(id, seq);
            touchedIds.push(id);
        }
        this.notifyStates();
        if (!this.persist || isReadonlyHost()) {
            return Promise.resolve();
        }
        const task = this.writeQueue.catch((): void => undefined).then(async () => {
            if (!this.loaded) {
                await this.load();
            }
            const target: CollapseStateMap = {...this.states};
            const status = await writeStoredFile(this.plugin, this.storageName, target, this.logger);
            if (!status.ok) {
                this.rollbackKeys(touchedIds, seq);
                throw new Error(status.detail);
            }
            if (this.verifyWrite) {
                const readBack = parseCollapseStates(
                    await readStoredFile(this.plugin, this.storageName, this.logger),
                    this.logger,
                );
                for (const id of touchedIds) {
                    if (readBack[id] !== target[id]) {
                        this.rollbackKeys(touchedIds, seq);
                        throw new Error(
                            `${this.storageName} read back mismatch on "${id}": wrote ${
                                String(target[id])
                            } / read back ${String(readBack[id])}`,
                        );
                    }
                }
            }
            this.committedStates = {...target};
        });
        this.writeQueue = task;
        return task;
    }

    private rollbackKeys(ids: readonly string[], seq: number): void {
        let reverted = false;
        for (const id of ids) {
            if (this.keySeq.get(id) !== seq) {
                continue;
            }
            if (Object.prototype.hasOwnProperty.call(this.committedStates, id)) {
                this.states[id] = this.committedStates[id];
            } else {
                delete this.states[id];
            }
            reverted = true;
        }
        if (reverted) {
            this.notifyStates();
        }
    }

    dispose(): void {
        this.stateListeners.clear();
        this.modeListeners.clear();
    }
}
