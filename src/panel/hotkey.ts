/**
 * 快捷键录制控件的 DOM 侧控制：独立窗口安全事件捕获、思源格式归一化、校验与取消恢复。
 */
import type {ErrorReporter} from "../core/error";
import {
    eventToHotkey,
    formatHotkeyDisplay,
    hasHotkeyModifier,
    isMacPlatform,
    normalizeHotkey,
} from "../core/hotkey";
import type {
    NormalizedSettingsItem,
    SettingField,
} from "../types";
import type {PanelClasses} from "./classes";
import {parseBindKey} from "./rows";

export interface PanelHotkeyHost {
    readonly root: HTMLElement | undefined;
    readonly classes: PanelClasses;
    readonly reporter: ErrorReporter;
    findItem?(itemId: string): NormalizedSettingsItem | undefined;
    t(key: string, fallback?: string): string;
    isFrozen(): boolean;
    commitHotkeyValue(encodedKey: string, value: string): void;
}

interface RecordingSession {
    readonly wrap: HTMLElement;
    readonly trigger: HTMLButtonElement;
    readonly encoded: string;
    readonly field: Extract<SettingField, {kind: "hotkey";}>;
    readonly doc: Document;
    readonly onKeyDown: (event: KeyboardEvent) => void;
    readonly onPointerDown: (event: Event) => void;
    readonly onBlur: () => void;
}

export class PanelHotkey {
    private session?: RecordingSession;

    constructor(private readonly host: PanelHotkeyHost) {}

    isRecording(): boolean {
        return Boolean(this.session);
    }

    private findField(encoded: string): Extract<SettingField, {kind: "hotkey";}> | undefined {
        const [itemId, key] = parseBindKey(encoded);
        const item = this.host.findItem?.(itemId);
        return item?.settings.find(
            (entry): entry is Extract<SettingField, {kind: "hotkey";}> =>
                entry.kind === "hotkey" && entry.key === key,
        );
    }

    startRecording(wrap: HTMLElement, trigger: HTMLButtonElement, encoded: string): void {
        if (this.host.isFrozen() || trigger.disabled || wrap.getAttribute("aria-disabled") === "true") {
            return;
        }
        if (this.session?.wrap === wrap) {
            this.cancelRecording();
            return;
        }
        this.cancelRecording();
        const field = this.findField(encoded);
        if (!field) {
            return;
        }
        const c = this.host.classes;
        const doc = wrap.ownerDocument;
        const view = doc.defaultView;

        wrap.dataset.pspHotkeyRecording = "1";
        trigger.classList.add(c.hotkeyRecording);
        this.setError(wrap, "");
        const textEl = wrap.querySelector<HTMLElement>("[data-psp-hotkey-text]");
        if (textEl) {
            textEl.textContent = field.recordingPlaceholder ?
                this.host.t(field.recordingPlaceholder) :
                this.host.t("panel.hotkey.recording");
            textEl.classList.add(c.hotkeyPlaceholder);
        }

        const onKeyDown = (event: KeyboardEvent): void => {
            if (!wrap.isConnected) {
                this.cancelRecording();
                return;
            }
            if (event.isComposing || event.keyCode === 229) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();

            const noModifiers = !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
            if (event.key === "Escape" && noModifiers) {
                this.cancelRecording();
                return;
            }
            const allowKeyClear = field.clearable !== false && field.allowClear !== false;
            if ((event.key === "Backspace" || event.key === "Delete") && noModifiers && allowKeyClear) {
                this.stopSession();
                this.syncDisplay(wrap, encoded, "");
                this.setError(wrap, "");
                this.host.commitHotkeyValue(encoded, "");
                return;
            }

            const mac = isMacPlatform(doc);
            const recorded = eventToHotkey(event, mac);
            if (!recorded) {
                return;
            }
            if (!field.allowSingleKey && !hasHotkeyModifier(recorded)) {
                this.setError(wrap, this.host.t("panel.hotkey.modifierRequired"));
                return;
            }
            if (field.validate) {
                let errorMsg: string | null | undefined;
                try {
                    errorMsg = field.validate(recorded);
                } catch (error) {
                    this.host.reporter.report(`hotkey.${encoded}.validate`, error, false, doc);
                }
                if (errorMsg) {
                    this.setError(wrap, this.host.t(errorMsg));
                    return;
                }
            }

            this.stopSession();
            this.syncDisplay(wrap, encoded, recorded);
            this.setError(wrap, "");
            this.host.commitHotkeyValue(encoded, recorded);
        };

        const onPointerDown = (event: Event): void => {
            const target = event.target as Node | null;
            if (target && wrap.contains(target)) {
                return;
            }
            this.cancelRecording();
        };

        const onBlur = (): void => {
            this.cancelRecording();
        };

        doc.addEventListener("keydown", onKeyDown, true);
        doc.addEventListener("mousedown", onPointerDown, true);
        view?.addEventListener("blur", onBlur);

        this.session = {
            wrap,
            trigger,
            encoded,
            field,
            doc,
            onKeyDown,
            onPointerDown,
            onBlur,
        };
    }

    cancelRecording(): void {
        const current = this.session;
        if (!current) {
            return;
        }
        this.stopSession();
        if (current.wrap.isConnected) {
            this.syncDisplay(current.wrap, current.encoded, current.wrap.dataset.pspHotkeyValue ?? "");
            this.setError(current.wrap, "");
        }
    }

    private stopSession(): void {
        const current = this.session;
        if (!current) {
            return;
        }
        this.session = undefined;
        const c = this.host.classes;
        delete current.wrap.dataset.pspHotkeyRecording;
        current.trigger.classList.remove(c.hotkeyRecording);
        current.doc.removeEventListener("keydown", current.onKeyDown, true);
        current.doc.removeEventListener("mousedown", current.onPointerDown, true);
        current.doc.defaultView?.removeEventListener("blur", current.onBlur);
    }

    syncDisplay(wrap: HTMLElement, encoded: string, value: string): void {
        const c = this.host.classes;
        const field = this.findField(encoded);
        const normalized = normalizeHotkey(value);
        wrap.dataset.pspHotkeyValue = normalized;
        if (this.session?.wrap === wrap) {
            return;
        }
        const isEmpty = normalized === "";
        const doc = wrap.ownerDocument;
        const trigger = wrap.querySelector<HTMLButtonElement>("[data-psp-hotkey-trigger]");
        if (trigger) {
            const placeholder = field?.placeholder ?
                this.host.t(field.placeholder) :
                this.host.t("panel.hotkey.placeholder");
            const displayText = isEmpty ? placeholder : formatHotkeyDisplay(normalized, isMacPlatform(doc));
            const existing = trigger.querySelector<HTMLElement>("[data-psp-hotkey-text]");
            const targetTag = isEmpty ? "SPAN" : "KBD";
            if (existing && existing.tagName === targetTag) {
                existing.textContent = displayText;
                existing.classList.toggle(c.hotkeyPlaceholder, isEmpty);
            } else {
                const el = doc.createElement(isEmpty ? "span" : "kbd");
                el.className = isEmpty ? `${c.hotkeyValue} ${c.hotkeyPlaceholder}` : c.hotkeyValue;
                el.dataset.pspHotkeyText = "1";
                el.textContent = displayText;
                trigger.innerHTML = "";
                trigger.append(el);
            }
        }
        const clearBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-hotkey-clear]");
        if (clearBtn) {
            clearBtn.classList.toggle("fn__none", isEmpty);
        }
        const resetBtn = wrap.querySelector<HTMLButtonElement>("[data-psp-hotkey-reset]");
        if (resetBtn && field) {
            const defaultVal = normalizeHotkey(field.default);
            resetBtn.classList.toggle("fn__none", normalized === defaultVal);
        }
    }

    clearHotkey(wrap: HTMLElement, encoded: string): void {
        if (this.host.isFrozen() || wrap.getAttribute("aria-disabled") === "true") {
            return;
        }
        if (this.session?.wrap === wrap) {
            this.stopSession();
        }
        this.setError(wrap, "");
        this.syncDisplay(wrap, encoded, "");
        this.host.commitHotkeyValue(encoded, "");
    }

    resetHotkey(wrap: HTMLElement, encoded: string): void {
        if (this.host.isFrozen() || wrap.getAttribute("aria-disabled") === "true") {
            return;
        }
        const field = this.findField(encoded);
        if (!field) {
            return;
        }
        if (this.session?.wrap === wrap) {
            this.stopSession();
        }
        const next = normalizeHotkey(field.default);
        this.setError(wrap, "");
        this.syncDisplay(wrap, encoded, next);
        this.host.commitHotkeyValue(encoded, next);
    }

    private setError(wrap: HTMLElement, message: string): void {
        const errorEl = wrap.querySelector<HTMLElement>("[data-psp-field-error]");
        if (!errorEl) {
            return;
        }
        errorEl.textContent = message;
        errorEl.title = message;
        errorEl.classList.toggle("fn__none", !message);
    }

    dispose(): void {
        this.cancelRecording();
    }
}
