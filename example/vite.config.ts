/**
 * 示例思源插件 Vite 构建配置（Vite 8 + Node 内置 zlib 零额外依赖打包）。
 *
 * - 开发模式（`vite build --watch --mode development`）：输出到 `example/` 根目录（index.js / index.css / i18n/）；
 * - 生产模式（`vite build --mode production`）：清空并写入 `example/dist/`，按 `plugin.json` 补全静态文件与 `i18n/`，
 *   最后用 `node:zlib` 压成扁平的 `example/package.zip`。
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
    defineConfig,
    type Plugin,
} from "vite";

const root = import.meta.dirname;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const manifest = JSON.parse(fs.readFileSync(path.join(root, "plugin.json"), "utf8"));

/** 从主项目 package.json 动态读取版本号，避免示例插件各处硬编码。 */
function readRootVersion(): string {
    const rootPkgPath = path.resolve(root, "../package.json");
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8")) as {version?: unknown;};
    if (typeof rootPkg.version !== "string" || !SEMVER.test(rootPkg.version)) {
        throw new Error(`Root package.json version is missing or invalid: ${String(rootPkg.version)}`);
    }
    return rootPkg.version;
}

/** 构造带动态版本号的 plugin.json 对象（保持 version 位于 url 之后）。 */
function buildRuntimeManifest(version: string): Record<string, unknown> {
    const output: Record<string, unknown> = {};
    let inserted = false;
    for (const [key, value] of Object.entries(manifest as Record<string, unknown>)) {
        if (key === "version") {
            continue;
        }
        output[key] = value;
        if (key === "url") {
            output.version = version;
            inserted = true;
        }
    }
    if (!inserted) {
        output.version = version;
    }
    return output;
}

/** 按 plugin.json 声明查找 assets/ 中的图标与预览图，声明但缺失时直接报错。 */
function imageAssets(): {source: string; name: string;}[] {
    return [
        ["icon", "icon.png"],
        ["preview", "preview.png"],
    ].flatMap(([field, defaultName]) => {
        const declared = manifest[field];
        const name = declared || (fs.existsSync(path.join(root, "assets", defaultName)) ? defaultName : "");
        if (!name) {
            return [];
        }
        const source = path.join(root, "assets", name);
        if (!fs.existsSync(source)) {
            throw new Error(`plugin.json declares ${field} as ${name}, but ${source} does not exist`);
        }
        return [{source, name}];
    });
}

/** 生产包内除构建产物与 i18n 外的静态文件。 */
function packageFiles(): {source: string; name: string;}[] {
    const readmes = [...new Set(Object.values(manifest.readme ?? {}) as string[])];
    const files: {source: string; name: string;}[] = [
        ...imageAssets(),
        ...readmes.map((name) => ({source: path.join(root, name), name})),
        {source: path.join(root, "LICENSE"), name: "LICENSE"},
    ];
    for (const file of files) {
        if (!fs.existsSync(file.source)) {
            throw new Error(`Required package file is missing: ${path.relative(root, file.source)}`);
        }
    }
    return files;
}

/** 使用 Node 内置 zlib 把目录内全部文件按相对路径写入扁平 zip（不含外层 dist/ 目录）。 */
function writePackageZip(source: string, target: string): void {
    const entries: {name: string; data: Buffer;}[] = [];
    const collect = (directory: string): void => {
        const items = fs.readdirSync(directory, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of items) {
            const full = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                collect(full);
                continue;
            }
            entries.push({
                name: path.relative(source, full).split(path.sep).join("/"),
                data: fs.readFileSync(full),
            });
        }
    };
    collect(source);

    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    for (const entry of entries) {
        const nameBuf = Buffer.from(entry.name, "utf8");
        const crc = zlib.crc32(entry.data) >>> 0;
        const deflated = zlib.deflateRawSync(entry.data, {level: 9});
        const useDeflate = deflated.length < entry.data.length;
        const method = useDeflate ? 8 : 0;
        const payload = useDeflate ? deflated : entry.data;

        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0);
        localHeader.writeUInt16LE(20, 4);
        localHeader.writeUInt16LE(0x0800, 6);
        localHeader.writeUInt16LE(method, 8);
        localHeader.writeUInt16LE(0, 10);
        localHeader.writeUInt16LE(0x0021, 12);
        localHeader.writeUInt32LE(crc, 14);
        localHeader.writeUInt32LE(payload.length, 18);
        localHeader.writeUInt32LE(entry.data.length, 22);
        localHeader.writeUInt16LE(nameBuf.length, 26);
        localHeader.writeUInt16LE(0, 28);
        localParts.push(localHeader, nameBuf, payload);

        const centralHeader = Buffer.alloc(46);
        centralHeader.writeUInt32LE(0x02014b50, 0);
        centralHeader.writeUInt16LE(20, 4);
        centralHeader.writeUInt16LE(20, 6);
        centralHeader.writeUInt16LE(0x0800, 8);
        centralHeader.writeUInt16LE(method, 10);
        centralHeader.writeUInt16LE(0, 12);
        centralHeader.writeUInt16LE(0x0021, 14);
        centralHeader.writeUInt32LE(crc, 16);
        centralHeader.writeUInt32LE(payload.length, 20);
        centralHeader.writeUInt32LE(entry.data.length, 24);
        centralHeader.writeUInt16LE(nameBuf.length, 28);
        centralHeader.writeUInt16LE(0, 30);
        centralHeader.writeUInt16LE(0, 32);
        centralHeader.writeUInt16LE(0, 34);
        centralHeader.writeUInt16LE(0, 36);
        centralHeader.writeUInt32LE(0, 38);
        centralHeader.writeUInt32LE(offset, 42);
        centralParts.push(centralHeader, nameBuf);

        offset += localHeader.length + nameBuf.length + payload.length;
    }

    const centralDir = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDir.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    fs.writeFileSync(target, Buffer.concat([...localParts, centralDir, eocd]));
}

/** 校验压缩产物未静默移除 console 调用，避免线上排查时控制台失明。 */
function assertConsoleKept(bundle: string): void {
    if (!bundle.includes("console.")) {
        throw new Error(
            "the minified bundle has no console calls: the minifier dropped the logs, check the build config",
        );
    }
}

/** 同步 i18n、校验日志保留并在生产模式下打包 package.zip。 */
function buildArtifacts(options: {production: boolean; outDir: string; version: string;}): Plugin {
    const outDir = path.join(root, options.outDir);
    return {
        name: "siyuan-plugin:artifacts",
        apply: "build",
        writeBundle() {
            const i18nSource = path.join(root, "src/i18n");
            const i18nTarget = path.join(outDir, "i18n");
            fs.rmSync(i18nTarget, {recursive: true, force: true});
            if (fs.existsSync(i18nSource)) {
                fs.cpSync(i18nSource, i18nTarget, {recursive: true});
            }
            const indexCss = path.join(outDir, "index.css");
            if (!fs.existsSync(indexCss)) {
                const srcCss = path.join(root, "src/index.css");
                if (fs.existsSync(srcCss)) {
                    fs.copyFileSync(srcCss, indexCss);
                } else {
                    fs.writeFileSync(indexCss, "");
                }
            }
            const indexJs = fs.readFileSync(path.join(outDir, "index.js"), "utf8");
            assertConsoleKept(indexJs);
            if (!options.production) {
                return;
            }
            for (const file of packageFiles()) {
                const target = path.join(outDir, file.name);
                fs.mkdirSync(path.dirname(target), {recursive: true});
                fs.copyFileSync(file.source, target);
            }
            fs.writeFileSync(
                path.join(outDir, "plugin.json"),
                `${JSON.stringify(buildRuntimeManifest(options.version), null, 2)}\n`,
                "utf8",
            );
            writePackageZip(outDir, path.join(root, "package.zip"));
        },
    };
}

export default defineConfig(({mode}) => {
    const production = mode === "production";
    const outDir = production ? "dist" : ".";
    const version = readRootVersion();

    return {
        publicDir: false,
        define: {
            __PLUGIN_VERSION__: JSON.stringify(version),
        },
        build: {
            outDir,
            emptyOutDir: production,
            copyPublicDir: false,
            target: "es2022",
            sourcemap: production ? false : "inline",
            minify: production,
            lib: {
                entry: path.join(root, "src/index.ts"),
                formats: ["cjs"],
                fileName: () => "index.js",
                cssFileName: "index",
            },
            rolldownOptions: {
                external: ["siyuan"],
            },
        },
        plugins: [buildArtifacts({production, outDir, version})],
    };
});
