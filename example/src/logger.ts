import type {PanelLogger} from "@wmy2981/plugin-settings-panel-siyuan";

const PREFIX = "[plugin-settings-panel-example]";

/** 带插件前缀的集中日志器；详细 info 日志默认关闭，仅在开启调试时输出。 */
export class PluginLogger implements PanelLogger {
    private verbose = false;

    setVerbose(enabled: boolean): void {
        this.verbose = enabled;
    }

    info(message: string, detail?: unknown): void {
        if (!this.verbose) {
            return;
        }
        if (detail !== undefined) {
            console.info(`${PREFIX} ${message}`, detail);
            return;
        }
        console.info(`${PREFIX} ${message}`);
    }

    warn(message: string, detail?: unknown): void {
        if (detail !== undefined) {
            console.warn(`${PREFIX} ${message}`, detail);
            return;
        }
        console.warn(`${PREFIX} ${message}`);
    }

    error(message: string, detail?: unknown): void {
        if (detail !== undefined) {
            console.error(`${PREFIX} ${message}`, detail);
            return;
        }
        console.error(`${PREFIX} ${message}`);
    }
}
