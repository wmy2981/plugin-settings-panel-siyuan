import {
    preheatDialogLayer,
    type CustomFieldHandle,
    type CustomFieldRenderContext,
    type ItemConfig,
    type PanelActionContext,
} from "@wmy2981/plugin-settings-panel-siyuan";

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export const ACCENT_SWATCHES: readonly {value: string; labelKey: string;}[] = [
    {value: "", labelKey: "badgeAccentTheme"},
    {value: "#3575f0", labelKey: "badgeAccentBlue"},
    {value: "#2e9e5b", labelKey: "badgeAccentGreen"},
    {value: "#e05252", labelKey: "badgeAccentRed"},
    {value: "#d97706", labelKey: "badgeAccentAmber"},
    {value: "#8b5cf6", labelKey: "badgeAccentPurple"},
];

export function normalizeAccentColor(raw: unknown): string {
    if (typeof raw !== "string") {
        return "";
    }
    const trimmed = raw.trim().toLowerCase();
    return HEX_COLOR_PATTERN.test(trimmed) ? trimmed : "";
}

/** 自绘行内控件（layout: "row"）：预设色板 + 原生取色器 + 色值显示，支持增量 update 与 destroy 清理。 */
export function renderAccentColorPicker(ctx: CustomFieldRenderContext): CustomFieldHandle {
    const doc = ctx.ownerDocument;
    const wrap = doc.createElement("div");
    wrap.className = "psp-example-swatches";

    const swatchButtons: {button: HTMLButtonElement; value: string; handler: () => void;}[] = [];
    for (const preset of ACCENT_SWATCHES) {
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.className = preset.value ? "psp-example-swatch" : "psp-example-swatch psp-example-swatch--reset";
        if (preset.value) {
            btn.style.backgroundColor = preset.value;
        }
        const label = ctx.actionContext.i18n(preset.labelKey);
        btn.title = label;
        btn.setAttribute("aria-label", label);
        btn.disabled = ctx.disabled;
        const handler = () => {
            void ctx.setValue(preset.value);
        };
        btn.addEventListener("click", handler);
        swatchButtons.push({button: btn, value: preset.value, handler});
        wrap.append(btn);
    }

    const picker = doc.createElement("input");
    picker.type = "color";
    picker.className = "psp-example-color-input";
    picker.disabled = ctx.disabled;
    picker.title = ctx.actionContext.i18n("badgeAccentCustom");
    picker.setAttribute("aria-label", ctx.actionContext.i18n("badgeAccentCustom"));
    const onPick = () => {
        void ctx.setValue(normalizeAccentColor(picker.value));
    };
    picker.addEventListener("change", onPick);

    const code = doc.createElement("span");
    code.className = "psp-example-color-code";

    wrap.append(picker, code);
    ctx.container.append(wrap);

    const sync = (raw: unknown): void => {
        const current = normalizeAccentColor(raw);
        for (const entry of swatchButtons) {
            const active = entry.value === current;
            entry.button.classList.toggle("psp-example-swatch--active", active);
            entry.button.setAttribute("aria-pressed", String(active));
        }
        picker.value = current || "#3575f0";
        code.textContent = current || ctx.actionContext.i18n("badgeAccentThemeShort");
    };

    sync(ctx.value);

    return {
        update: (next) => {
            sync(next.value);
        },
        destroy: () => {
            for (const entry of swatchButtons) {
                entry.button.removeEventListener("click", entry.handler);
            }
            picker.removeEventListener("change", onPick);
        },
    };
}

export interface LiveBadgePreviewDeps {
    subscribeBadge: (listener: () => void) => () => void;
    openSummarySheet: (ctx: PanelActionContext) => void;
}

/**
 * 自绘整行区域（layout: "block"）：实时预览角落角标样式，并演示
 * `openInputDialog`（快速改名，移动端使用底部抽屉）与 `openMobileSheetDialog`（自适应配置摘要）。
 */
export function renderLiveBadgePreview(
    ctx: CustomFieldRenderContext,
    deps: LiveBadgePreviewDeps,
): CustomFieldHandle {
    const doc = ctx.ownerDocument;
    const card = doc.createElement("div");
    card.className = "psp-example-preview";

    const header = doc.createElement("div");
    header.className = "psp-example-preview__header";

    const title = doc.createElement("span");
    title.className = "psp-example-preview__title";
    title.textContent = ctx.actionContext.i18n("previewCardTitle");

    const meta = doc.createElement("span");
    meta.className = "psp-example-preview__meta";
    header.append(title, meta);

    const stage = doc.createElement("div");
    stage.className = "psp-example-preview__stage";

    const badge = doc.createElement("div");
    badge.className = "psp-example-preview__badge";
    const dot = doc.createElement("span");
    dot.className = "psp-example-preview__dot";
    const badgeText = doc.createElement("span");
    badge.append(dot, badgeText);

    const actions = doc.createElement("div");
    actions.className = "psp-example-preview__actions";

    const renameBtn = doc.createElement("button");
    renameBtn.type = "button";
    renameBtn.className = "b3-button b3-button--outline";
    renameBtn.textContent = ctx.actionContext.i18n("previewRenameButton");
    renameBtn.disabled = ctx.disabled;

    const summaryBtn = doc.createElement("button");
    summaryBtn.type = "button";
    summaryBtn.className = "b3-button b3-button--outline";
    summaryBtn.textContent = ctx.actionContext.i18n("previewSummaryButton");

    actions.append(renameBtn, summaryBtn);
    stage.append(badge, actions);
    card.append(header, stage);
    ctx.container.append(card);

    const renderBadgeState = (cfg: ItemConfig): void => {
        const enabled = Boolean(cfg.enabled);
        const label = typeof cfg.label === "string" && cfg.label.trim() ?
            cfg.label.trim() :
            ctx.actionContext.i18n("pluginTitle");
        const opacity = Math.min(100, Math.max(20, typeof cfg.opacity === "number" ? cfg.opacity : 90));
        const fontSize = Math.min(20, Math.max(10, typeof cfg.fontSize === "number" ? cfg.fontSize : 12));
        const accent = normalizeAccentColor(cfg.accentColor);
        const positionKey = cfg.position === "top-left" ?
            "badgePositionTopLeft" :
            (cfg.position === "top-right" ?
                "badgePositionTopRight" :
                (cfg.position === "bottom-left" ? "badgePositionBottomLeft" : "badgePositionBottomRight"));
        const statusText = ctx.actionContext.i18n(enabled ? "previewStatusOn" : "previewStatusOff");

        meta.textContent = `${statusText} · ${ctx.actionContext.i18n(positionKey)} · ${opacity}% · ${fontSize}px`;
        badgeText.textContent = label;
        badge.style.opacity = String(opacity / 100);
        badge.style.fontSize = `${fontSize}px`;
        if (accent) {
            dot.style.backgroundColor = accent;
            badge.style.borderColor = accent;
        } else {
            dot.style.removeProperty("background-color");
            badge.style.removeProperty("border-color");
        }
    };

    const onRenameClick = () => {
        const current = ctx.actionContext.configOf("quick-badge");
        const currentLabel = typeof current.label === "string" ? current.label : "";
        let unregisterUnload: (() => void) | undefined;
        const dialog = ctx.actionContext.openInputDialog({
            title: ctx.actionContext.i18n("dialogRenameTitle"),
            label: ctx.actionContext.i18n("dialogRenameLabel"),
            value: currentLabel,
            placeholder: ctx.actionContext.i18n("badgeLabelPlaceholder"),
            confirmText: ctx.actionContext.i18n("dialogSave"),
            mobileSheet: true,
            actions: [
                {
                    text: ctx.actionContext.i18n("dialogResetDefault"),
                    onClick: (_val, dlg) => {
                        void ctx.actionContext.updateConfig("quick-badge", {label: "Settings Panel Example"});
                        ctx.actionContext.showMessage(ctx.actionContext.i18n("msgBadgeRenamed"));
                        dlg.destroy();
                    },
                },
            ],
            onConfirm: (value, dlg) => {
                const next = value.trim();
                if (!next) {
                    ctx.actionContext.showMessage(ctx.actionContext.i18n("msgInputEmpty"), 3000, "error");
                    return;
                }
                void ctx.actionContext.updateConfig("quick-badge", {label: next});
                ctx.actionContext.showMessage(ctx.actionContext.i18n("msgBadgeRenamed"));
                dlg.destroy();
            },
            destroyCallback: () => {
                unregisterUnload?.();
            },
        });
        preheatDialogLayer(dialog);
        unregisterUnload = ctx.actionContext.onUnload(() => dialog.destroy());
    };

    const onSummaryClick = () => {
        deps.openSummarySheet(ctx.actionContext);
    };

    renameBtn.addEventListener("click", onRenameClick);
    summaryBtn.addEventListener("click", onSummaryClick);

    const syncFromStore = () => renderBadgeState(ctx.actionContext.configOf("quick-badge"));
    syncFromStore();
    const unsub = deps.subscribeBadge(syncFromStore);

    return {
        update: () => {
            syncFromStore();
        },
        destroy: () => {
            unsub();
            renameBtn.removeEventListener("click", onRenameClick);
            summaryBtn.removeEventListener("click", onSummaryClick);
        },
    };
}
