/**
 * 宿主思源版本号解析与区间判定（alpha < beta < rc < 正式版）。
 */
import type {PanelLogger} from "../types";

export interface HostVersion {
    major: number;
    minor: number;
    patch: number;
    prerelease: string[];
}

const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** 解析版本号；非法写法返回 `undefined`。 */
export const parseVersion = (raw: string): HostVersion | undefined => {
    const match = VERSION_PATTERN.exec(raw.trim());
    if (!match) {
        return undefined;
    }
    return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: Number(match[3]),
        prerelease: match[4] ? match[4].split(".") : [],
    };
};

const comparePrerelease = (a: string[], b: string[]): number => {
    const shared = Math.min(a.length, b.length);
    for (let index = 0; index < shared; index += 1) {
        const left = a[index];
        const right = b[index];
        if (left === right) {
            continue;
        }
        const leftNumber = /^\d+$/.test(left) ? Number(left) : undefined;
        const rightNumber = /^\d+$/.test(right) ? Number(right) : undefined;
        if (leftNumber !== undefined && rightNumber !== undefined) {
            return leftNumber - rightNumber;
        }
        if (leftNumber !== undefined || rightNumber !== undefined) {
            return leftNumber !== undefined ? -1 : 1;
        }
        return left < right ? -1 : 1;
    }
    return a.length - b.length;
};

/** SemVer 比较：`a < b` 返回负数，相等返回 0，`a > b` 返回正数。 */
export const compareVersion = (a: HostVersion, b: HostVersion): number => {
    if (a.major !== b.major) {
        return a.major - b.major;
    }
    if (a.minor !== b.minor) {
        return a.minor - b.minor;
    }
    if (a.patch !== b.patch) {
        return a.patch - b.patch;
    }
    if (a.prerelease.length === 0 || b.prerelease.length === 0) {
        return b.prerelease.length - a.prerelease.length;
    }
    return comparePrerelease(a.prerelease, b.prerelease);
};

/** 读取当前宿主内核版本号；不可读或非法时返回 `undefined`。 */
export const hostVersion = (): HostVersion | undefined => {
    const raw = window.siyuan?.config?.system?.kernelVersion;
    return typeof raw === "string" && raw ? parseVersion(raw) : undefined;
};

export interface VersionRangeTarget {
    readonly id: string;
    readonly minAppVersion?: string;
    readonly maxAppVersion?: string;
}

/**
 * 判定当前宿主版本是否落在声明的闭区间外；区间内或版本不可读时返回 `undefined`。
 */
export const hostRangeProblem = (
    target: VersionRangeTarget,
    logger?: PanelLogger,
): "minAppVersion" | "maxAppVersion" | undefined => {
    const {minAppVersion, maxAppVersion} = target;
    if (!minAppVersion && !maxAppVersion) {
        return undefined;
    }
    const current = hostVersion();
    if (!current) {
        logger?.warn(
            `cannot tell whether "${target.id}" fits this host: kernelVersion is ${
                JSON.stringify(window.siyuan?.config?.system?.kernelVersion)
            }`,
        );
        return undefined;
    }
    if (minAppVersion) {
        const minBound = parseVersion(minAppVersion);
        if (!minBound) {
            logger?.warn(`"${target.id}" declares an unreadable minAppVersion ${JSON.stringify(minAppVersion)}`);
        } else if (compareVersion(current, minBound) < 0) {
            return "minAppVersion";
        }
    }
    if (maxAppVersion) {
        const maxBound = parseVersion(maxAppVersion);
        if (!maxBound) {
            logger?.warn(`"${target.id}" declares an unreadable maxAppVersion ${JSON.stringify(maxAppVersion)}`);
        } else if (compareVersion(current, maxBound) > 0) {
            return "maxAppVersion";
        }
    }
    return undefined;
};

export const supportsCurrentHost = (target: VersionRangeTarget, logger?: PanelLogger): boolean =>
    hostRangeProblem(target, logger) === undefined;
