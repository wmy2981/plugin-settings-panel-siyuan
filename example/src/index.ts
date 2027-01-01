import "./index.css";

import {Plugin} from "siyuan";
import {
    registerSettingsWindowBridge,
    SettingsPanel,
    SingleFileConfigStore,
    unregisterSettingsWindowBridge,
    type ItemConfig,
    type SettingOption,
    type SettingsItemInput,
} from "@wmy2981/plugin-settings-panel-siyuan";
import {normalizeAccentColor} from "./custom-controls";
import enLocale from "./i18n/en.json";
import zhCNLocale from "./i18n/zh-CN.json";
import {PluginLogger} from "./logger";
import {
    EXAMPLE_PANEL_CUSTOM_CSS,
    resolvePanelStyleOverrides,
} from "./panel-styles";
import {createExampleSettings, EXAMPLE_CATEGORIES} from "./settings";

const TOP_BAR_ID = "psp-example-open-settings";
const BADGE_ATTR = "data-psp-example-badge";

type BadgePosition = "top-left" | "top-right" | "bottom-right" | "bottom-left";

export default class SettingsPanelExamplePlugin extends Plugin {
    private readonly logger = new PluginLogger();
    private store!: SingleFileConfigStore;
    private panel!: SettingsPanel;
    private allItems: SettingsItemInput[] = [];
    private unbindBuiltin?: () => void;
    private unsubscribeStore?: () => void;
    private badgeEl: HTMLDivElement | null = null;
    private customScopes: SettingOption[] = [];

    async onload(): Promise<void> {
        registerSettingsWindowBridge();

        const bundle = createExampleSettings({
            resolveDynamicScopes: () => this.getDynamicScopeOptions(),
            addDynamicScope: (label) => this.addDynamicScope(label),
            subscribeBadge: (listener) => this.store.subscribe("quick-badge", listener),
            refreshPanel: () => this.panel?.refresh(),
        });
        this.allItems = bundle.items;

        this.store = new SingleFileConfigStore(this, {
            storageName: "settings",
            verifyWrite: true,
            logger: this.logger,
        });
        await this.store.load(this.allItems);

        const initialStyle = resolvePanelStyleOverrides(this.store.get("panel-appearance"));

        this.panel = new SettingsPanel({
            plugin: this,
            store: this.store,
            title: "pluginTitle",
            categories: EXAMPLE_CATEGORIES,
            items: this.allItems,
            layout: "tabs",
            windowMode: "follow",
            search: {
                enabled: true,
                locales: [enLocale, zhCNLocale],
            },
            collapse: {
                mode: "expanded",
                animate: true,
                autoExpandOnEnable: true,
                persist: true,
            },
            style: {
                customCss: EXAMPLE_PANEL_CUSTOM_CSS,
                ...initialStyle,
            },
            rememberTab: true,
            logger: this.logger,
            onOpen: (ctx) => {
                this.logger.info("panel opened", {
                    mobile: ctx.isMobile,
                    flat: ctx.isFlat,
                    tab: ctx.currentTab,
                });
            },
            onRender: (ctx) => {
                this.logger.info("panel rendered", {
                    flat: ctx.isFlat,
                    tab: ctx.currentTab,
                });
            },
            onTabChange: (tabId, prevTabId) => {
                this.logger.info("tab changed", {from: prevTabId, to: tabId});
            },
            onClose: () => {
                this.logger.info("panel closed");
            },
            onChange: (itemId, config) => {
                this.logger.info("setting updated", {itemId, config});
            },
            onError: (scope, error) => {
                this.logger.error(`panel error (${scope})`, error);
                const detail = error instanceof Error ? error.message : String(error);
                const template = this.i18n?.msgSaveError || "Failed to save setting: {detail}";
                this.panel?.showMessage(template.replace("{detail}", detail), 5000, "error");
            },
        });
        this.unbindBuiltin = bundle.builtin.bind(this.panel, this.store);
        this.unsubscribeStore = this.store.subscribe("*", () => {
            this.syncRuntimeState();
        });

        this.addTopBar({
            id: TOP_BAR_ID,
            icon: "iconSettings",
            title: this.i18n?.pluginTitle || "Settings Panel Example",
            position: "right",
            callback: () => {
                this.openSetting();
            },
        });

        this.addCommand({
            langKey: "openSettingsCommand",
            hotkey: "",
            callback: () => {
                this.openSetting();
            },
        });

        this.syncRuntimeState();
        this.logger.info("plugin loaded");
    }

    openSetting(): void {
        this.panel?.open();
    }

    async onDataChanged(): Promise<void> {
        if (!this.store || this.allItems.length === 0) {
            return;
        }
        await this.store.load(this.allItems);
        this.syncRuntimeState();
        this.logger.info("reloaded config after data change");
    }

    onunload(): void {
        unregisterSettingsWindowBridge();
        this.unsubscribeStore?.();
        this.unsubscribeStore = undefined;
        this.unbindBuiltin?.();
        this.unbindBuiltin = undefined;
        this.panel?.dispose();
        this.store?.dispose();
        this.removeTopBar(TOP_BAR_ID);
        this.removeBadge();
        this.logger.info("plugin unloaded");
    }

    uninstall(): void {
        // 卸载时保留 data/storage/petal/<plugin>/ 下的用户配置，便于重装恢复
        this.logger.info("plugin uninstalled (user config preserved)");
    }

    private getDynamicScopeOptions(): SettingOption[] {
        return [
            {value: "workspace", label: "scopeDefault"},
            {value: "daily", label: "scopeDaily"},
            {value: "archive", label: "scopeArchive"},
            ...this.customScopes,
        ];
    }

    private addDynamicScope(label: string): SettingOption {
        const slug = label.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "") ||
            `custom-${this.customScopes.length + 1}`;
        const value = `custom:${slug}`;
        const existing = this.customScopes.find((entry) => entry.value === value);
        if (existing) {
            existing.label = label;
            return existing;
        }
        const created: SettingOption = {value, label};
        this.customScopes.push(created);
        return created;
    }

    private syncRuntimeState(): void {
        this.applyDebugSetting(this.store.get("debug-logging"));
        this.applyPanelAppearance(this.store.get("panel-appearance"));
        this.renderBadge(this.store.get("quick-badge"));
    }

    private applyDebugSetting(config: ItemConfig): void {
        this.logger.setVerbose(Boolean(config.enabled));
    }

    private applyPanelAppearance(config: ItemConfig): void {
        const overrides = resolvePanelStyleOverrides(config);
        this.panel?.updateConfig({
            style: overrides,
        });
    }

    private renderBadge(config: ItemConfig): void {
        if (typeof document === "undefined" || !document.body) {
            return;
        }
        if (!config.enabled) {
            this.removeBadge();
            return;
        }

        const label = typeof config.label === "string" && config.label.trim() ?
            config.label.trim() :
            (this.i18n?.pluginTitle || "Settings Panel Example");
        const rawOpacity = typeof config.opacity === "number" ? config.opacity : 90;
        const opacity = Math.min(100, Math.max(20, rawOpacity)) / 100;
        const rawFontSize = typeof config.fontSize === "number" ? config.fontSize : 12;
        const fontSize = Math.min(20, Math.max(10, rawFontSize));
        const rawOffset = typeof config.edgeOffset === "number" ? config.edgeOffset : 16;
        const offset = Math.min(48, Math.max(8, rawOffset));
        const position = this.normalizePosition(config.position);
        const accent = normalizeAccentColor(config.accentColor);

        let badge = this.badgeEl;
        if (!badge || !badge.isConnected) {
            this.removeBadge();
            badge = document.createElement("div");
            badge.setAttribute(BADGE_ATTR, this.name);
            const dot = document.createElement("span");
            dot.className = "psp-example-badge__dot";
            const text = document.createElement("span");
            text.className = "psp-example-badge__text";
            badge.append(dot, text);
            document.body.appendChild(badge);
            this.badgeEl = badge;
        }
        badge.className = `psp-example-badge psp-example-badge--${position}`;
        badge.style.opacity = String(opacity);
        badge.style.fontSize = `${fontSize}px`;
        badge.style.setProperty("--psp-example-badge-offset", `${offset}px`);
        const dot = badge.querySelector<HTMLElement>(".psp-example-badge__dot");
        const text = badge.querySelector<HTMLElement>(".psp-example-badge__text");
        if (text) {
            text.textContent = label;
        }
        if (accent) {
            badge.style.borderColor = accent;
            if (dot) {
                dot.style.backgroundColor = accent;
            }
        } else {
            badge.style.removeProperty("border-color");
            dot?.style.removeProperty("background-color");
        }
    }

    private normalizePosition(value: unknown): BadgePosition {
        if (value === "top-left" || value === "top-right" || value === "bottom-left") {
            return value;
        }
        return "bottom-right";
    }

    private removeBadge(): void {
        this.badgeEl?.remove();
        this.badgeEl = null;
        if (typeof document !== "undefined") {
            for (const stale of document.querySelectorAll(`[${BADGE_ATTR}="${this.name}"]`)) {
                stale.remove();
            }
        }
    }
}
