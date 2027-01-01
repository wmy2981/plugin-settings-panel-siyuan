/**
 * 条目可用性判定（开发者禁用、平台不符、思源版本区间不符、自定义原因）。
 */
import type {
    NormalizedSettingsItem,
    PanelLogger,
} from "../types";
import {supportsCurrentFrontend} from "./frontend";
import {hostRangeProblem} from "./version";

export type UnavailableReason =
    | {kind: "disabled";}
    | {kind: "frontend";}
    | {kind: "minAppVersion";}
    | {kind: "maxAppVersion";}
    | {kind: "custom"; message: string;};

/**
 * 计算某个条目的全部不可用原因；可用时返回空数组。
 * 顺序固定：禁用 -> 平台 -> 版本 -> 自定义原因。
 */
export const unavailableReasons = (
    item: NormalizedSettingsItem,
    logger?: PanelLogger,
): UnavailableReason[] => {
    const reasons: UnavailableReason[] = [];
    if (!item.enabled) {
        reasons.push({kind: "disabled"});
    }
    if (!supportsCurrentFrontend(item)) {
        reasons.push({kind: "frontend"});
    }
    const range = hostRangeProblem(item, logger);
    if (range) {
        reasons.push({kind: range});
    }
    if (item.unavailableReason) {
        try {
            const custom = item.unavailableReason();
            const list = typeof custom === "string" ? [custom] : (Array.isArray(custom) ? custom : []);
            for (const message of list) {
                if (typeof message === "string" && message.trim() !== "") {
                    reasons.push({kind: "custom", message});
                }
            }
        } catch (error) {
            logger?.warn(`unavailableReason() failed on "${item.id}"`, error);
        }
    }
    return reasons;
};

/** 判定条目在当前宿主环境下是否可用。 */
export const isItemAvailable = (item: NormalizedSettingsItem, logger?: PanelLogger): boolean =>
    unavailableReasons(item, logger).length === 0;
