import {copyFileSync, existsSync, mkdirSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {dts} from "rolldown-plugin-dts";
import {defineConfig} from "vite";

const LOCALE_CODES = [
    "ar", "de", "en", "es", "fr", "he", "hi", "id", "it", "ja", "ko", "nl",
    "pl", "pt-BR", "ru", "sk", "sr", "th", "tr", "uk", "vi", "zh-CN", "zh-TW",
] as const;

const entries: Record<string, string> = {
    index: resolve(import.meta.dirname, "src/index.ts"),
    "locales/index": resolve(import.meta.dirname, "src/i18n/locales/index.ts"),
};

for (const code of LOCALE_CODES) {
    entries[`locales/${code}`] = resolve(import.meta.dirname, `src/i18n/locales/${code}.ts`);
}

function emitLocaleDeclarations(): void {
    const localesOutDir = resolve(import.meta.dirname, "dist/locales");
    mkdirSync(localesOutDir, {recursive: true});

    const singleLocaleDts = [
        "declare const messages: Readonly<Record<string, string>>;",
        "export default messages;",
        "",
    ].join("\n");

    const singleLocaleDcts = [
        "declare const messages: Readonly<Record<string, string>>;",
        "export = messages;",
        "",
    ].join("\n");

    for (const code of LOCALE_CODES) {
        writeFileSync(resolve(localesOutDir, `${code}.d.ts`), singleLocaleDts, "utf8");
        writeFileSync(resolve(localesOutDir, `${code}.d.cts`), singleLocaleDcts, "utf8");
    }

    const indexDts = [
        `export declare const BUILTIN_LOCALE_CODES: readonly [${LOCALE_CODES.map((c) => `"${c}"`).join(", ")}];`,
        "export type BuiltinLocaleCode = (typeof BUILTIN_LOCALE_CODES)[number];",
        "export declare const BUILTIN_LOCALES: Record<BuiltinLocaleCode, Readonly<Record<string, string>>>;",
        "",
    ].join("\n");

    writeFileSync(resolve(localesOutDir, "index.d.ts"), indexDts, "utf8");
    writeFileSync(resolve(localesOutDir, "index.d.cts"), indexDts, "utf8");
}

export default defineConfig(({mode}) => {
    if (mode === "dts") {
        return {
            oxc: {
                exclude: [/\.js$/, /\.d\.[cm]?ts$/],
            },
            plugins: [
                dts({
                    dtsOnly: true,
                    tsconfig: "tsconfig.build.json",
                    sourcemap: false,
                }),
                {
                    name: "emit-cts-and-locale-declarations",
                    closeBundle() {
                        const dtsPath = resolve(import.meta.dirname, "dist/index.d.ts");
                        const dctsPath = resolve(import.meta.dirname, "dist/index.d.cts");
                        if (existsSync(dtsPath)) {
                            copyFileSync(dtsPath, dctsPath);
                        }
                        emitLocaleDeclarations();
                    },
                },
            ],
            build: {
                outDir: "dist",
                emptyOutDir: false,
                minify: false,
                sourcemap: false,
                rolldownOptions: {
                    input: {index: entries.index},
                    external: ["siyuan"],
                    preserveEntrySignatures: "strict",
                    output: {
                        format: "es",
                        entryFileNames: "[name].d.ts",
                    },
                },
            },
        };
    }

    return {
        build: {
            outDir: "dist",
            emptyOutDir: true,
            target: "es2022",
            sourcemap: true,
            lib: {
                entry: entries,
                formats: ["es", "cjs"],
                fileName: (format, entryName) => (format === "es" ? `${entryName}.js` : `${entryName}.cjs`),
            },
            rolldownOptions: {
                external: ["siyuan"],
            },
        },
    };
});
