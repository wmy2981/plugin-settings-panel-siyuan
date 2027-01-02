import {execFileSync} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
    describe,
    expect,
    it,
} from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scriptPath = path.join(repoRoot, "scripts", "release-notes.mjs");

function runReleaseNotesCli(args: string[]): {status: number; stdout: string; stderr: string;} {
    try {
        const stdout = execFileSync(process.execPath, [scriptPath, ...args], {
            cwd: repoRoot,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
        });
        return {status: 0, stdout, stderr: ""};
    } catch (error) {
        const err = error as {status?: number; stdout?: string | Buffer; stderr?: string | Buffer;};
        return {
            status: typeof err.status === "number" ? err.status : 1,
            stdout: typeof err.stdout === "string" ? err.stdout : err.stdout?.toString("utf8") ?? "",
            stderr: typeof err.stderr === "string" ? err.stderr : err.stderr?.toString("utf8") ?? "",
        };
    }
}

function withTempFixture(content: string, fn: (changelogPath: string, tmpDir: string) => void): void {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "psp-changelog-test-"));
    const changelogPath = path.join(tmpDir, "CHANGELOG.md");
    try {
        fs.writeFileSync(changelogPath, content, "utf8");
        fn(changelogPath, tmpDir);
    } finally {
        fs.rmSync(tmpDir, {recursive: true, force: true});
    }
}

describe("bilingual CHANGELOG.md and release notes script", () => {
    it("validates the repository CHANGELOG.md against the current package.json version", () => {
        const rootPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")) as {version: string;};
        const result = runReleaseNotesCli(["validate", "--version", rootPkg.version]);

        expect(result.status).toBe(0);
        expect(result.stdout).toContain(`verified target v${rootPkg.version}`);
    });

    it("extracts bilingual GitHub Release notes with in-notes language jump links and promoted headings", () => {
        const result = runReleaseNotesCli([
            "extract",
            "--version",
            "0.4.0",
            "--repo",
            "wmy2981/plugin-settings-panel-siyuan",
            "--prev-tag",
            "v0.3.1",
        ]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/^\[English\]\(#user-content-v0-4-0-en\) \| \[简体中文\]\(#user-content-v0-4-0-zh-cn\)\n/);
        expect(result.stdout).toContain('## <a id="user-content-v0-4-0-en"></a>English\n');
        expect(result.stdout).toContain('## <a id="user-content-v0-4-0-zh-cn"></a>简体中文\n');
        expect(result.stdout).toContain("### Breaking Changes");
        expect(result.stdout).toContain("#### Migration Guide");
        expect(result.stdout).toContain("### 破坏性变更");
        expect(result.stdout).toContain("#### 迁移方式");
        expect(result.stdout).toContain(
            "**Full Changelog**: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.3.1...v0.4.0",
        );
    });

    it("falls back to commits URL when extracting the initial release without --prev-tag", () => {
        const result = runReleaseNotesCli([
            "extract",
            "--version",
            "0.1.1",
            "--repo",
            "wmy2981/plugin-settings-panel-siyuan",
        ]);

        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/^\[English\]\(#user-content-v0-1-1-en\) \| \[简体中文\]\(#user-content-v0-1-1-zh-cn\)\n/);
        expect(result.stdout).toContain('## <a id="user-content-v0-1-1-en"></a>English\n');
        expect(result.stdout).toContain('## <a id="user-content-v0-1-1-zh-cn"></a>简体中文\n');
        expect(result.stdout).toContain(
            "**Full Changelog**: https://github.com/wmy2981/plugin-settings-panel-siyuan/commits/v0.1.1",
        );
    });

    it("preserves markdown hashes inside fenced code blocks and supports prerelease versions", () => {
        const fixture = [
            "# Changelog / 更新日志",
            "",
            "## [Unreleased]",
            "",
            "[English](#unreleased-en) | [简体中文](#unreleased-zh-cn)",
            "",
            "<a id=\"unreleased-en\"></a>",
            "### English",
            "",
            "- Pending.",
            "",
            "<a id=\"unreleased-zh-cn\"></a>",
            "### 简体中文",
            "",
            "- 待发布。",
            "",
            "## [0.5.0-beta.1] - 2027-02-01",
            "",
            "[English](#v0-5-0-beta-1-en) | [简体中文](#v0-5-0-beta-1-zh-cn)",
            "",
            "<a id=\"v0-5-0-beta-1-en\"></a>",
            "### English",
            "",
            "#### Added",
            "",
            "```bash",
            "### keep-comment-unchanged",
            "echo ok",
            "```",
            "",
            "<a id=\"v0-5-0-beta-1-zh-cn\"></a>",
            "### 简体中文",
            "",
            "#### 新增",
            "",
            "- 测试预发布版本提取。",
            "",
            "[Unreleased]: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.5.0-beta.1...HEAD",
            "[0.5.0-beta.1]: https://github.com/wmy2981/plugin-settings-panel-siyuan/compare/v0.4.0...v0.5.0-beta.1",
            "",
        ].join("\n");

        withTempFixture(fixture, (changelogPath, tmpDir) => {
            const outputPath = path.join(tmpDir, "notes.md");
            const result = runReleaseNotesCli([
                "extract",
                "--changelog",
                changelogPath,
                "--version",
                "v0.5.0-beta.1",
                "--prev-tag",
                "v0.4.0",
                "--output",
                outputPath,
            ]);

            expect(result.status).toBe(0);
            const written = fs.readFileSync(outputPath, "utf8");
            expect(written).toContain("### keep-comment-unchanged");
            expect(written).toContain("### Added");
            expect(written).toContain("### 新增");
            expect(written).toContain("compare/v0.4.0...v0.5.0-beta.1");
        });
    });

    it("rejects changelogs missing bilingual sections, anchors, or target version", () => {
        const brokenFixture = [
            "# Changelog",
            "",
            "## [Unreleased]",
            "",
            "[English](#unreleased-en) | [简体中文](#unreleased-zh-cn)",
            "",
            "<a id=\"unreleased-en\"></a>",
            "### English",
            "",
            "- Pending.",
            "",
            "<a id=\"unreleased-zh-cn\"></a>",
            "### 简体中文",
            "",
            "- 待发布。",
            "",
            "## [1.0.0] - 2027-03-01",
            "",
            "### English",
            "",
            "- Only English provided.",
            "",
            "[Unreleased]: https://example.com/unreleased",
            "[1.0.0]: https://example.com/1.0.0",
            "",
        ].join("\n");

        withTempFixture(brokenFixture, (changelogPath) => {
            const missingZh = runReleaseNotesCli([
                "validate",
                "--changelog",
                changelogPath,
                "--version",
                "1.0.0",
            ]);
            expect(missingZh.status).not.toBe(0);
            expect(missingZh.stderr).toContain("missing a `### 简体中文` subsection");
            expect(missingZh.stderr).toContain("missing English jump link");

            const missingTarget = runReleaseNotesCli([
                "validate",
                "--changelog",
                changelogPath,
                "--version",
                "2.0.0",
            ]);
            expect(missingTarget.status).not.toBe(0);
            expect(missingTarget.stderr).toContain("missing release notes for version [2.0.0]");
        });
    });
});
