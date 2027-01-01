/**
 * 插件私有存储目录（`/data/storage/petal/<插件名>/`）的低层读写与并发调度。
 */
import {fetchSyncPost} from "siyuan";
import type {Plugin} from "siyuan";
import type {PanelLogger} from "../types";

export const CONFIG_IO_CONCURRENCY = 4;

/** 判定当前思源工作空间是否处于只读或发布模式。 */
export const isReadonlyHost = (): boolean => Boolean(window.siyuan?.config?.readonly || window.siyuan?.isPublish);

/** 有限并发执行一批异步任务，结果保持输入顺序。 */
export const mapLimit = async <T, R>(
    items: readonly T[],
    limit: number,
    run: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
    if (items.length === 0) {
        return [];
    }
    const results = new Array<R>(items.length);
    let cursor = 0;
    const worker = async (): Promise<void> => {
        for (;;) {
            const index = cursor;
            cursor += 1;
            if (index >= items.length) {
                return;
            }
            results[index] = await run(items[index], index);
        }
    };
    const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 1;
    const workers = Math.max(1, Math.min(safeLimit, items.length));
    await Promise.all(Array.from({length: workers}, () => worker()));
    return results;
};

interface KernelResponse {
    code?: number;
    msg?: string;
    data?: unknown;
}

export interface StorageStatus {
    ok: boolean;
    code?: number;
    detail: string;
}

const statusOf = (response: unknown): StorageStatus => {
    // 部分宿主或测试 stub 的 saveData/removeData 直接兑现 undefined，兼容视作成功
    if (response === undefined) {
        return {ok: true, code: 0, detail: "ok"};
    }
    if (typeof response !== "object" || response === null) {
        return {ok: false, detail: `unexpected kernel response ${JSON.stringify(response)}`};
    }
    const {code, msg} = response as KernelResponse;
    return {ok: code === 0, code, detail: `code ${String(code)}${msg ? `: ${msg}` : ""}`};
};

/** 列出插件私有存储目录下的全部文件名（不含子目录）。目录不存在时返回空数组。 */
export const listStoredFiles = async (plugin: Plugin, logger?: PanelLogger): Promise<string[]> => {
    const dir = `/data/storage/petal/${plugin.name}`;
    const response: KernelResponse | null | undefined = await fetchSyncPost(
        "/api/file/readDir",
        {path: dir},
        undefined,
        false,
    );
    if (!response || typeof response !== "object") {
        throw new Error(`cannot list ${dir}: unexpected kernel response ${JSON.stringify(response)}`);
    }
    if (response.code === 404) {
        return [];
    }
    if (response.code !== 0) {
        throw new Error(`cannot list ${dir}: code ${String(response.code)}${response.msg ? `: ${response.msg}` : ""}`);
    }
    const entries = Array.isArray(response.data) ? response.data as {name?: unknown; isDir?: unknown;}[] : [];
    const names = entries
        .filter((entry) => typeof entry.name === "string" && entry.isDir !== true)
        .map((entry) => entry.name as string);
    logger?.info(`${dir} holds ${names.length} file(s)`, names);
    return names;
};

export type StoredFileReadResult =
    | {ok: true; value: unknown;}
    | {ok: false; error: unknown;};

/** 读取存储文件内容，区分“文件不存在（ok: true, value: null）”与“读取异常（ok: false）”。 */
export const readStoredFileChecked = async (
    plugin: Plugin,
    storageName: string,
    logger?: PanelLogger,
): Promise<StoredFileReadResult> => {
    try {
        const stored = await plugin.loadData(storageName);
        return {ok: true, value: stored === "" || stored === undefined ? null : stored};
    } catch (error) {
        logger?.warn(`cannot read ${storageName}`, error);
        return {ok: false, error};
    }
};

/** 读取存储文件内容；不存在或读取失败时返回 `null`。 */
export const readStoredFile = async (
    plugin: Plugin,
    storageName: string,
    logger?: PanelLogger,
): Promise<unknown> => {
    const result = await readStoredFileChecked(plugin, storageName, logger);
    return result.ok ? result.value : null;
};

/** 写入存储文件。 */
export const writeStoredFile = async (
    plugin: Plugin,
    storageName: string,
    value: unknown,
    logger?: PanelLogger,
): Promise<StorageStatus> => {
    try {
        return statusOf(await plugin.saveData(storageName, value));
    } catch (error) {
        logger?.warn(`cannot write ${storageName}`, error);
        return {ok: false, detail: String(error)};
    }
};

/** 删除存储文件；404 视为成功。 */
export const removeStoredFile = async (
    plugin: Plugin,
    storageName: string,
    logger?: PanelLogger,
): Promise<StorageStatus> => {
    try {
        const status = statusOf(await plugin.removeData(storageName));
        return status.code === 404 ? {...status, ok: true} : status;
    } catch (error) {
        logger?.warn(`cannot remove ${storageName}`, error);
        return {ok: false, detail: String(error)};
    }
};
