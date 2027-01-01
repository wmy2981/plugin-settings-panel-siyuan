import {copyFileSync, existsSync} from "node:fs";
import {resolve} from "node:path";
import {dts} from "rolldown-plugin-dts";
import {defineConfig} from "vite";

const entry = resolve(import.meta.dirname, "src/index.ts");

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
                    name: "emit-cts-declaration",
                    closeBundle() {
                        const dtsPath = resolve(import.meta.dirname, "dist/index.d.ts");
                        const dctsPath = resolve(import.meta.dirname, "dist/index.d.cts");
                        if (existsSync(dtsPath)) {
                            copyFileSync(dtsPath, dctsPath);
                        }
                    },
                },
            ],
            build: {
                outDir: "dist",
                emptyOutDir: false,
                minify: false,
                sourcemap: false,
                rolldownOptions: {
                    input: {index: entry},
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
                entry,
                formats: ["es", "cjs"],
                fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
            },
            rolldownOptions: {
                external: ["siyuan"],
            },
        },
    };
});
