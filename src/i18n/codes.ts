/**
 * Built-in locale codes supported by `@wmy2981/plugin-settings-panel-siyuan`.
 */
export const BUILTIN_LOCALE_CODES = ["ar", "de", "en", "es", "fr", "he", "hi", "id", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "sk", "sr", "th", "tr", "uk", "vi", "zh-CN", "zh-TW"] as const;

export type BuiltinLocaleCode = (typeof BUILTIN_LOCALE_CODES)[number];
