/**
 * 实例级分级日志器（无全局单例状态）。
 */
import type {PanelLogger} from "../types";

export const createPanelLogger = (
    prefix: string,
    options: {debug?: boolean; logger?: PanelLogger;} = {},
): PanelLogger => {
    const custom = options.logger;
    const debug = options.debug === true;
    const tag = `[${prefix}]`;
    return {
        info(message: string, detail?: unknown): void {
            if (custom) {
                custom.info(`${tag} ${message}`, detail);
                return;
            }
            if (!debug) {
                return;
            }
            if (detail === undefined) {
                console.log(`${tag} ${message}`);
            } else {
                console.log(`${tag} ${message}`, detail);
            }
        },
        warn(message: string, detail?: unknown): void {
            if (custom) {
                custom.warn(`${tag} ${message}`, detail);
                return;
            }
            if (!debug) {
                return;
            }
            if (detail === undefined) {
                console.warn(`${tag} ${message}`);
            } else {
                console.warn(`${tag} ${message}`, detail);
            }
        },
        error(message: string, detail?: unknown): void {
            if (custom) {
                custom.error(`${tag} ${message}`, detail);
                return;
            }
            if (detail === undefined) {
                console.error(`${tag} ${message}`);
            } else {
                console.error(`${tag} ${message}`, detail);
            }
        },
    };
};
