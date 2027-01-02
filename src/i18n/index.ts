/**
 * 面板内置国际化与文案解析器（按需语言包模式）。
 *
 * 主入口默认仅内置英文（`en`）兜底词典；其他 22 种语言可通过子路径
 * `@wmy2981/plugin-settings-panel-siyuan/locales/<code>` 按需引入并传入 `i18n.locales`。
 *
 * 解析优先级：
 * 1. 开发者传入的 `i18n.messages` 局部覆写；
 * 2. 开发者传入的 `i18n.resolver(key)`；
 * 3. `plugin.i18n[key]`；
 * 4. 开发者按需传入的 `i18n.locales[locale][key]`；
 * 5. 默认内置英文词典 `EN_MESSAGES[key]`；
 * 6. 回落调用方提供的 `fallback` 或原始 `key`（使纯文本写法直接原样显示）。
 */
import type {Plugin} from "siyuan";
import type {PanelI18nOptions} from "../types";
import {
    BUILTIN_LOCALE_CODES,
    type BuiltinLocaleCode,
} from "./codes";
import EN_MESSAGES from "./locales/en";

const LOWER_LOCALE_MAP = new Map<string, BuiltinLocaleCode>(
    BUILTIN_LOCALE_CODES.map((code) => [code.toLowerCase(), code]),
);

/**
 * 将思源语言标识（如 `zh_CN`、`zh-CN`、`en_US`、`pt_BR`）映射到最匹配的内置语言代码。
 */
export const resolveBuiltinLocale = (raw?: string): BuiltinLocaleCode => {
    const candidate = (raw ?? window.siyuan?.config?.lang ?? "en").trim().replace(/_/g, "-");
    if (!candidate) {
        return "en";
    }
    const lower = candidate.toLowerCase();
    const exact = LOWER_LOCALE_MAP.get(lower);
    if (exact) {
        return exact;
    }
    // 简体 / 繁体中文兜底（思源繁体中文语言码为 zh_CHT）
    if (lower.startsWith("zh")) {
        if (
            lower.includes("tw") ||
            lower.includes("hk") ||
            lower.includes("mo") ||
            lower.includes("hant") ||
            lower.includes("cht")
        ) {
            return "zh-TW";
        }
        return "zh-CN";
    }
    // 葡萄牙语兜底
    if (lower.startsWith("pt")) {
        return "pt-BR";
    }
    // 主语言段匹配（如 en-US -> en, ja-JP -> ja）
    const primary = lower.split("-")[0];
    return LOWER_LOCALE_MAP.get(primary) ?? "en";
};

/**
 * 获取指定语言的内置面板词典。
 * 未在 `locales` 中传入对应语言时回落默认内置的英文词典（`en`）。
 */
export const getBuiltinMessages = (
    locale?: string,
    locales?: Partial<Record<BuiltinLocaleCode, Readonly<Record<string, string>>>>,
): Readonly<Record<string, string>> =>
    locales?.[resolveBuiltinLocale(locale)] ?? EN_MESSAGES;

export class TextResolver {
    constructor(
        private readonly plugin: Plugin,
        private options: PanelI18nOptions = {},
    ) {}

    updateOptions(options: PanelI18nOptions = {}): void {
        this.options = options;
    }

    /** 解析一条文案：支持纯文本直接返回，也支持 i18n key 自动查表。 */
    t(key: string, fallback?: string): string {
        const override = this.options.messages?.[key];
        if (typeof override === "string" && override !== "") {
            return override;
        }
        if (this.options.resolver) {
            const resolved = this.options.resolver(key);
            if (typeof resolved === "string" && resolved !== "") {
                return resolved;
            }
        }
        const fromPlugin = this.plugin.i18n?.[key];
        if (typeof fromPlugin === "string" && fromPlugin !== "") {
            return fromPlugin;
        }
        const locale = resolveBuiltinLocale(this.options.locale);
        const fromBuiltin = this.options.locales?.[locale]?.[key] ?? EN_MESSAGES[key];
        if (typeof fromBuiltin === "string" && fromBuiltin !== "") {
            return fromBuiltin;
        }
        return fallback ?? key;
    }

    /**
     * 收集某条文案的全部多语候选文本，供全局搜索构建跨语言匹配域。
     * 仅采集真实存在的词条与当前解析结果，避免无效 key 文本污染索引。
     */
    variantsOf(key: string, extraLocales: readonly Record<string, string>[] = []): string[] {
        const results: string[] = [];
        const push = (value: unknown): void => {
            if (typeof value === "string" && value.trim() !== "") {
                results.push(value);
            }
        };
        // 当前界面可见文案（兼容纯文本直接传入）
        push(this.t(key));
        push(this.options.messages?.[key]);
        push(this.plugin.i18n?.[key]);
        // 默认英文词典与按需注入的语言包全部参与跨语言搜索
        push(EN_MESSAGES[key]);
        if (this.options.locales) {
            const activeLocale = resolveBuiltinLocale(this.options.locale);
            push(this.options.locales[activeLocale]?.[key]);
            for (const dict of Object.values(this.options.locales)) {
                push(dict?.[key]);
            }
        }
        for (const dict of extraLocales) {
            push(dict[key]);
        }
        return results;
    }
}

export {
    BUILTIN_LOCALE_CODES,
    EN_MESSAGES,
    type BuiltinLocaleCode,
};
