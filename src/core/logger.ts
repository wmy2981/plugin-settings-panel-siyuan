/**
 * 实例级分级日志器（无全局单例状态；未注入自定义 `logger` 时默认仅输出 error，详细日志开关由插件自行控制）。
 */
import type {PanelLogger} from "../types";

export const createPanelLogger = (
    prefix: string,
    options: {logger?: PanelLogger;} = {},
): PanelLogger => {
    const custom = options.logger;
    const tag = `[${prefix}]`;
    return {
        info(message: string, detail?: unknown): void {
            if (!custom) {
                return;
            }
            custom.info(`${tag} ${message}`, detail);
        },
        warn(message: string, detail?: unknown): void {
            if (!custom) {
                return;
            }
            custom.warn(`${tag} ${message}`, detail);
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
