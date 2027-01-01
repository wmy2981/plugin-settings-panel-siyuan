import {fileURLToPath} from "node:url";
import {defineConfig} from "vitest/config";

const pathOf = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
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
