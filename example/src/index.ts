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
import enLocale from "./i18n/en.json";
import zhCNLocale from "./i18n/zh-CN.json";
import {PluginLogger} from "./logger";
import {createExampleSettings, EXAMPLE_CATEGORIES} from "./settings";

const TOP_BAR_ID = "psp-example-open-settings";
const BADGE_ATTR = "data-psp-example-badge";

type BadgePosition = "top-right" | "bottom-right" | "bottom-left";

export default class SettingsPanelExamplePlugin extends Plugin {
    private readonly logger = new PluginLogger();
    private store!: SingleFileConfigStore;
    private panel!: SettingsPanel;
    private allItems: SettingsItemInput[] = [];
    private unbindBuiltin?: () => void;
    private badgeEl: HTMLDivElement | null = null;

    async onload(): Promise<void> {
        registerSettingsWindowBridge();

        const bundle = createExampleSettings(() => this.getDynamicScopeOptions());
        this.allItems = bundle.items;

        this.store = new SingleFileConfigStore(this, {
            storageName: "settings",
            verifyWrite: true,
            logger: this.logger,
        });
        await this.store.load(this.allItems);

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
            rememberTab: true,
            logger: this.logger,
            onChange: (itemId, config) => {
                this.logger.info("setting updated", {itemId, config});
                this.applySetting(itemId, config);
            },
            onError: (scope, error) => {
                this.logger.error(`panel error (${scope})`, error);
                const detail = error instanceof Error ? error.message : String(error);
                const template = this.i18n?.msgSaveError || "Failed to save setting: {detail}";
                this.panel?.showMessage(template.replace("{detail}", detail), 5000, "error");
            },
        });
        this.unbindBuiltin = bundle.builtin.bind(this.panel, this.store);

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
        ];
    }

    private syncRuntimeState(): void {
        this.applySetting("debug-logging", this.store.get("debug-logging"));
        this.applySetting("quick-badge", this.store.get("quick-badge"));
    }

    private applySetting(itemId: string, config: ItemConfig): void {
        if (itemId === "debug-logging") {
            const verbose = Boolean(config.enabled);
            this.logger.setVerbose(verbose);
            this.panel?.updateConfig({debug: verbose});
            return;
        }
        if (itemId === "quick-badge") {
            this.renderBadge(config);
        }
    }

    private renderBadge(config: ItemConfig): void {
        if (typeof document === "undefined" || !document.body) {
            return;
        }
        if (!config.enabled) {
            this.removeBadge();
            return;
        }

        const label = typeof config.label === "string" && config.label.trim()
            ? config.label.trim()
            : (this.i18n?.pluginTitle || "Settings Panel Example");
        const rawOpacity = typeof config.opacity === "number" ? config.opacity : 90;
        const opacity = Math.min(100, Math.max(20, rawOpacity)) / 100;
        const position = this.normalizePosition(config.position);

        let badge = this.badgeEl;
        if (!badge || !badge.isConnected) {
            this.removeBadge();
            badge = document.createElement("div");
            badge.setAttribute(BADGE_ATTR, this.name);
            document.body.appendChild(badge);
            this.badgeEl = badge;
        }
        badge.className = `psp-example-badge psp-example-badge--${position}`;
        badge.style.opacity = String(opacity);
        badge.textContent = label;
    }

    private normalizePosition(value: unknown): BadgePosition {
        if (value === "top-right" || value === "bottom-left") {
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
