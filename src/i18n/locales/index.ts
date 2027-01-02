/**
 * All 23 built-in settings panel locale dictionaries.
 * Import individual subpaths (e.g. `@wmy2981/plugin-settings-panel-siyuan/locales/zh-CN`)
 * to keep plugin bundles small.
 */
import type {BuiltinLocaleCode} from "../codes";
import locale_ar from "./ar";
import locale_de from "./de";
import locale_en from "./en";
import locale_es from "./es";
import locale_fr from "./fr";
import locale_he from "./he";
import locale_hi from "./hi";
import locale_id from "./id";
import locale_it from "./it";
import locale_ja from "./ja";
import locale_ko from "./ko";
import locale_nl from "./nl";
import locale_pl from "./pl";
import locale_pt_BR from "./pt-BR";
import locale_ru from "./ru";
import locale_sk from "./sk";
import locale_sr from "./sr";
import locale_th from "./th";
import locale_tr from "./tr";
import locale_uk from "./uk";
import locale_vi from "./vi";
import locale_zh_CN from "./zh-CN";
import locale_zh_TW from "./zh-TW";

export const BUILTIN_LOCALES: Record<BuiltinLocaleCode, Readonly<Record<string, string>>> = {
    "ar": locale_ar,
    "de": locale_de,
    "en": locale_en,
    "es": locale_es,
    "fr": locale_fr,
    "he": locale_he,
    "hi": locale_hi,
    "id": locale_id,
    "it": locale_it,
    "ja": locale_ja,
    "ko": locale_ko,
    "nl": locale_nl,
    "pl": locale_pl,
    "pt-BR": locale_pt_BR,
    "ru": locale_ru,
    "sk": locale_sk,
    "sr": locale_sr,
    "th": locale_th,
    "tr": locale_tr,
    "uk": locale_uk,
    "vi": locale_vi,
    "zh-CN": locale_zh_CN,
    "zh-TW": locale_zh_TW,
};

export type {BuiltinLocaleCode} from "../codes";
export {BUILTIN_LOCALE_CODES} from "../codes";
