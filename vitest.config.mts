import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {defineConfig} from "vitest/config";

const pathOf = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));
const rootPkg = JSON.parse(readFileSync(pathOf("./package.json"), "utf8")) as {version: string;};

export default defineConfig({
    define: {
        __PLUGIN_VERSION__: JSON.stringify(rootPkg.version),
    },
    resolve: {
        alias: {
            siyuan: pathOf("./tests/mocks/siyuan.ts"),
        },
    },
    test: {
        environment: "jsdom",
        pool: "vmThreads",
        include: ["tests/**/*.test.ts"],
        setupFiles: [pathOf("./tests/setup.ts")],
        restoreMocks: true,
    },
});
