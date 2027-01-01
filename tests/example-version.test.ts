import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
    describe,
    expect,
    it,
} from "vitest";

declare const __PLUGIN_VERSION__: string;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("example plugin dynamic versioning", () => {
    it("does not hardcode version in example/package.json, example/plugin.json, or example/src/index.ts", () => {
        const rootPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")) as {version?: unknown;};
        const examplePkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "example/package.json"), "utf8")) as Record<string, unknown>;
        const exampleManifest = JSON.parse(fs.readFileSync(path.join(repoRoot, "example/plugin.json"), "utf8")) as Record<string, unknown>;
        const exampleSource = fs.readFileSync(path.join(repoRoot, "example/src/index.ts"), "utf8");

        expect(typeof rootPkg.version).toBe("string");
        expect(examplePkg.version).toBeUndefined();
        expect(exampleManifest.version).toBeUndefined();
        expect(exampleSource).toContain("const PLUGIN_VERSION = __PLUGIN_VERSION__;");
        expect(exampleSource).not.toMatch(/const\s+PLUGIN_VERSION\s*=\s*["'`]/);
    });

    it("injects __PLUGIN_VERSION__ dynamically from root package.json during test runs", () => {
        const rootPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")) as {version: string;};
        expect(__PLUGIN_VERSION__).toBe(rootPkg.version);
    });
});
