import type {ItemConfig} from "@wmy2981/plugin-settings-panel-siyuan";

export type PanelDensity = "comfortable" | "compact" | "spacious";

export interface PanelStyleOverrides {
    vars: Record<string, string>;
    className: string;
    dialogClassName: string;
}

const DENSITY_VARS: Record<PanelDensity, Record<string, string>> = {
    comfortable: {
        "--psp-side-width": "220px",
        "--psp-view-padding": "4px 24px 24px",
        "--psp-search-padding": "16px 24px 8px 48px",
        "--psp-child-indent": "40px",
        "--psp-child-guide-offset": "20px",
    },
    compact: {
        "--psp-side-width": "196px",
        "--psp-view-padding": "2px 16px 16px",
        "--psp-search-padding": "10px 16px 6px 32px",
        "--psp-child-indent": "30px",
        "--psp-child-guide-offset": "15px",
    },
    spacious: {
        "--psp-side-width": "248px",
        "--psp-view-padding": "8px 32px 28px",
        "--psp-search-padding": "18px 32px 10px 52px",
        "--psp-child-indent": "48px",
        "--psp-child-guide-offset": "24px",
    },
};

export function normalizePanelDensity(raw: unknown): PanelDensity {
    if (raw === "compact" || raw === "spacious") {
        return raw;
    }
    return "comfortable";
}

/** 将「面板外观定制」配置转换为 SettingsPanel.style 覆写参数（支持实时热更新）。 */
export function resolvePanelStyleOverrides(config: ItemConfig): PanelStyleOverrides {
    const density = normalizePanelDensity(config.density);
    const tinted = Boolean(config.highlightAccent);
    const vars: Record<string, string> = {
        ...DENSITY_VARS[density],
    };
    if (tinted) {
        vars["--psp-row-hover-bg"] = "color-mix(in srgb, var(--b3-theme-primary) 10%, transparent)";
        vars["--psp-row-active-bg"] = "color-mix(in srgb, var(--b3-theme-primary) 18%, transparent)";
        vars["--psp-hit-bg"] = "color-mix(in srgb, var(--b3-theme-primary) 26%, transparent)";
    }
    return {
        vars,
        className: tinted ? "psp-example-panel psp-example-panel--tinted" : "psp-example-panel",
        dialogClassName: "psp-example-dialog-shell",
    };
}

/**
 * 通过 SettingsPanel.style.customCss 自动注入到面板所属 ownerDocument，
 * 确保在主窗口与 Electron 独立设置窗口中样式完全一致。
 */
export const EXAMPLE_PANEL_CUSTOM_CSS = `
.psp-example-panel--tinted .siyuan-settings-panel__side {
    background-color: color-mix(in srgb, var(--b3-theme-primary) 4%, transparent);
}
.psp-example-swatches {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
}
.psp-example-swatch {
    width: 22px;
    height: 22px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid var(--b3-border-color);
    background: var(--b3-theme-surface);
    cursor: pointer;
    box-sizing: border-box;
    transition: transform .12s ease, border-color .12s ease, box-shadow .12s ease;
}
.psp-example-swatch:hover:not(:disabled) {
    transform: scale(1.08);
}
.psp-example-swatch--active {
    border-color: var(--b3-theme-on-background);
    box-shadow: 0 0 0 2px var(--b3-theme-primary-lightest);
}
.psp-example-swatch--reset {
    background: linear-gradient(135deg, var(--b3-theme-surface) 45%, var(--b3-border-color) 46%, var(--b3-border-color) 54%, var(--b3-theme-background) 55%);
}
.psp-example-color-input {
    width: 26px;
    height: 22px;
    padding: 0;
    border: 1px solid var(--b3-border-color);
    border-radius: var(--b3-border-radius);
    background: transparent;
    cursor: pointer;
}
.psp-example-color-code {
    font-family: var(--b3-font-family-code);
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
    min-width: 56px;
}
.psp-example-preview {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border-radius: var(--b3-border-radius-b);
    border: 1px solid var(--b3-border-color);
    background: var(--b3-theme-surface);
    box-sizing: border-box;
}
.psp-example-preview__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
}
.psp-example-preview__title {
    font-size: 13px;
    font-weight: 500;
    color: var(--b3-theme-on-surface);
}
.psp-example-preview__meta {
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
}
.psp-example-preview__stage {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 10px 12px;
    border-radius: var(--b3-border-radius);
    background: var(--b3-theme-background);
    border: 1px dashed var(--b3-border-color);
}
.psp-example-preview__badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: var(--b3-border-radius);
    background: var(--b3-theme-surface);
    color: var(--b3-theme-on-surface);
    border: 1px solid var(--b3-border-color);
    box-shadow: var(--b3-point-shadow);
    font-size: 12px;
    line-height: 1.4;
}
.psp-example-preview__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
    background: var(--b3-theme-primary);
}
.psp-example-preview__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}
.psp-example-json-dialog {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px;
    box-sizing: border-box;
}
.psp-example-json-dialog__hint {
    margin: 0;
    font-size: 13px;
    color: var(--b3-theme-on-surface-light);
}
.psp-example-json-dialog__textarea {
    width: 100%;
    min-height: 220px;
    resize: vertical;
    font-family: var(--b3-font-family-code);
    font-size: 12px;
    box-sizing: border-box;
}
.psp-example-summary {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    box-sizing: border-box;
}
.psp-example-summary__row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--b3-border-color);
    font-size: 13px;
}
.psp-example-summary__row:last-child {
    border-bottom: 0;
}
.psp-example-summary__label {
    color: var(--b3-theme-on-surface-light);
}
.psp-example-summary__value {
    color: var(--b3-theme-on-surface);
    font-weight: 500;
    text-align: right;
    word-break: break-word;
}
@media (prefers-reduced-motion: reduce) {
    .psp-example-swatch {
        transition: none;
    }
}
`;
