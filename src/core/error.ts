/**
 * 实例级错误隔离与上报。
 */
import type {PanelLogger} from "../types";
import {showMessageInDocument} from "./message";

export class ErrorReporter {
    constructor(
        private readonly prefix: string,
        private readonly logger: PanelLogger,
        private onError?: (scope: string, error: unknown) => void,
    ) {}

    setOnError(onError?: (scope: string, error: unknown) => void): void {
        this.onError = onError;
    }

    report(scope: string, error: unknown, notifyUser = true, targetDoc?: Document): void {
        this.logger.error(`[${scope}]`, error);
        if (this.onError) {
            try {
                this.onError(scope, error);
            } catch {
                // 避免外部错误回调自身抛错破坏流程
            }
        }
        if (!notifyUser) {
            return;
        }
        const message = error instanceof Error ? error.message : String(error);
        try {
            showMessageInDocument(targetDoc, `[${this.prefix}] [${scope}] ${message}`, 6000, "error");
        } catch {
            // 提示失败无需处理
        }
    }

    guardSilent(scope: string, action: () => void): void {
        try {
            action();
        } catch (error) {
            this.report(scope, error, false);
        }
    }

    async guardAsync(
        scope: string,
        action: () => Promise<void>,
        notifyUser = true,
        targetDoc?: Document,
    ): Promise<void> {
        try {
            await action();
        } catch (error) {
            this.report(scope, error, notifyUser, targetDoc);
        }
    }
}
