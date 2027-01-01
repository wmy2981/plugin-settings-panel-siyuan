import {resolve} from "node:path";
import {defineConfig} from "vite";

export default defineConfig({
    build: {
        outDir: "dist",
        emptyOutDir: true,
        target: "es2022",
        sourcemap: true,
        lib: {
            entry: resolve(import.meta.dirname, "src/index.ts"),
            formats: ["es", "cjs"],
            fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
        },
        rolldownOptions: {
            external: ["siyuan"],
        },
    },
});
