/**
 * 实例级动作按钮「单次执行」防重守卫。
 *
 * 同一个条目属于多个分类时，面板里会渲染多份相同的按钮；守卫按动作 scope 记录在途状态，
 * 执行期间同时禁用所有分身，结束后全部恢复。
 */
import type {ErrorReporter} from "./error";

export const BUTTON_DATA_ATTR = "data-psp-button";

export class PendingClickGuard {
    private readonly running = new Set<string>();

    constructor(private readonly reporter?: ErrorReporter) {}

    private copiesOf(button: HTMLButtonElement, scope: string, container?: HTMLElement): HTMLButtonElement[] {
        const searchRoot = container ?? button.ownerDocument;
        const copies = [...(searchRoot?.querySelectorAll<HTMLButtonElement>(`[${BUTTON_DATA_ATTR}]`) ?? [])]
            .filter((item) => item.dataset.pspButton === scope);
        return copies.includes(button) ? copies : [button, ...copies];
    }

    run(
        button: HTMLButtonElement,
        scope: string,
        action: () => unknown,
        container?: HTMLElement,
    ): void {
        if (button.disabled || this.running.has(scope)) {
            return;
        }
        const copies = this.copiesOf(button, scope, container);
        const disabledBefore = copies.map((copy) => copy.disabled);
        this.running.add(scope);
        const release = (): void => {
            this.running.delete(scope);
            copies.forEach((copy, index) => {
                copy.disabled = disabledBefore[index];
            });
        };
        copies.forEach((copy) => {
            copy.disabled = true;
        });
        let result: unknown;
        try {
            result = action();
        } catch (error) {
            release();
            this.reporter?.report(scope, error, true, button.ownerDocument);
            return;
        }
        if (result && typeof (result as PromiseLike<unknown>).then === "function") {
            void Promise.resolve(result).then(release, (error: unknown) => {
                release();
                this.reporter?.report(scope, error, true, button.ownerDocument);
            });
            return;
        }
        release();
    }
}
