#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import {fileURLToPath} from "node:url";

const DEFAULT_REPO = "wmy2981/plugin-settings-panel-siyuan";
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VERSION_HEADING_RE = /^##\s+\[([^\]]+)\](?:\s+-\s+(\S+))?\s*$/;
const REF_LINK_RE = /^\[([^\]]+)\]:\s+(\S+)\s*$/;
const ANCHOR_TAG_RE = /^<a\s+(?:id|name)="([^"]+)"\s*><\/a>\s*$/i;

export function normalizeVersion(raw) {
    if (typeof raw !== "string") {
        return "";
    }
    return raw.trim().replace(/^v/i, "");
}

export function versionToAnchorPrefix(version) {
    if (version.toLowerCase() === "unreleased") {
        return "unreleased";
    }
    const slug = normalizeVersion(version)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return `v${slug}`;
}

function isValidIsoDate(value) {
    if (!DATE_RE.test(value)) {
        return false;
    }
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day
    );
}

function updateFenceState(line, currentFence) {
    const trimmed = line.trimStart();
    const match = /^(```+|~~~+)/.exec(trimmed);
    if (!match) {
        return currentFence;
    }
    const marker = match[1];
    if (!currentFence) {
        return {char: marker[0], length: marker.length};
    }
    if (marker[0] === currentFence.char && marker.length >= currentFence.length) {
        const rest = trimmed.slice(marker.length).trim();
        if (rest === "") {
            return null;
        }
    }
    return currentFence;
}

function promoteMarkdownHeadings(markdown, levels = 1) {
    const lines = markdown.split(/\r?\n/);
    let fence = null;
    return lines
        .map((line) => {
            fence = updateFenceState(line, fence);
            if (fence) {
                return line;
            }
            const headingMatch = /^(#{2,6})(\s+.*)$/.exec(line);
            if (!headingMatch) {
                return line;
            }
            const nextDepth = Math.max(2, headingMatch[1].length - levels);
            return `${"#".repeat(nextDepth)}${headingMatch[2]}`;
        })
        .join("\n")
        .trim();
}

function stripLeadingAnchors(markdown) {
    const lines = markdown.split(/\r?\n/);
    while (lines.length > 0 && (lines[0].trim() === "" || ANCHOR_TAG_RE.test(lines[0].trim()))) {
        lines.shift();
    }
    while (lines.length > 0 && (lines[lines.length - 1].trim() === "" || ANCHOR_TAG_RE.test(lines[lines.length - 1].trim()))) {
        lines.pop();
    }
    return lines.join("\n").trim();
}

export function parseChangelog(markdown) {
    const lines = markdown.split(/\r?\n/);
    const sections = [];
    const referenceLinks = new Map();
    let fence = null;
    let current = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        fence = updateFenceState(line, fence);
        if (!fence) {
            const refMatch = REF_LINK_RE.exec(line);
            if (refMatch) {
                referenceLinks.set(refMatch[1], refMatch[2]);
                continue;
            }
            const headingMatch = VERSION_HEADING_RE.exec(line);
            if (headingMatch) {
                if (current) {
                    sections.push(finalizeSection(current));
                }
                current = {
                    heading: line,
                    lineNumber: i + 1,
                    label: headingMatch[1].trim(),
                    date: headingMatch[2] ? headingMatch[2].trim() : null,
                    lines: [],
                };
                continue;
            }
        }
        if (current) {
            current.lines.push(line);
        }
    }

    if (current) {
        sections.push(finalizeSection(current));
    }

    return {
        hasTitle: /^#\s+Changelog\b/i.test(markdown.trimStart()),
        sections,
        referenceLinks,
    };
}

function finalizeSection(raw) {
    const bodyLines = [...raw.lines];
    while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1].trim() === "") {
        bodyLines.pop();
    }

    const anchors = new Set();
    let enLines = null;
    let zhLines = null;
    let activeLang = null;
    let fence = null;
    const preambleLines = [];

    for (const line of bodyLines) {
        fence = updateFenceState(line, fence);
        if (!fence) {
            const anchorMatch = ANCHOR_TAG_RE.exec(line.trim());
            if (anchorMatch) {
                anchors.add(anchorMatch[1]);
                continue;
            }
            if (/^###\s+English\s*$/.test(line)) {
                activeLang = "en";
                enLines = [];
                continue;
            }
            if (/^###\s+简体中文\s*$/.test(line)) {
                activeLang = "zh-CN";
                zhLines = [];
                continue;
            }
        }
        if (activeLang === "en" && enLines) {
            enLines.push(line);
        } else if (activeLang === "zh-CN" && zhLines) {
            zhLines.push(line);
        } else {
            preambleLines.push(line);
        }
    }

    const preamble = preambleLines.join("\n").trim();
    const en = enLines ? stripLeadingAnchors(enLines.join("\n")) : "";
    const zhCN = zhLines ? stripLeadingAnchors(zhLines.join("\n")) : "";
    const isUnreleased = raw.label.toLowerCase() === "unreleased";

    return {
        label: raw.label,
        version: isUnreleased ? "Unreleased" : normalizeVersion(raw.label),
        isUnreleased,
        date: raw.date,
        lineNumber: raw.lineNumber,
        preamble,
        anchors,
        hasEnHeading: enLines !== null,
        hasZhCNHeading: zhLines !== null,
        en,
        zhCN,
    };
}

export function validateChangelog(markdown, options = {}) {
    const errors = [];
    const parsed = parseChangelog(markdown);

    if (!parsed.hasTitle) {
        errors.push("CHANGELOG.md must start with a top-level `# Changelog` heading.");
    }

    if (parsed.sections.length === 0) {
        errors.push("CHANGELOG.md does not contain any version sections (`## [version] - YYYY-MM-DD`).");
        return {ok: false, errors, parsed};
    }

    const seenVersions = new Set();
    let hasUnreleased = false;

    for (const section of parsed.sections) {
        const key = section.version.toLowerCase();
        if (seenVersions.has(key)) {
            errors.push(`Duplicate changelog section for [${section.label}] at line ${section.lineNumber}.`);
        }
        seenVersions.add(key);

        const expectedPrefix = versionToAnchorPrefix(section.version);
        const expectedEnAnchor = `${expectedPrefix}-en`;
        const expectedZhAnchor = `${expectedPrefix}-zh-cn`;

        if (section.isUnreleased) {
            hasUnreleased = true;
            if (section.date) {
                errors.push(`[Unreleased] section at line ${section.lineNumber} must not include a release date.`);
            }
        } else {
            if (!SEMVER_RE.test(section.version)) {
                errors.push(`Invalid SemVer version [${section.label}] at line ${section.lineNumber}.`);
            }
            if (!section.date || !isValidIsoDate(section.date)) {
                errors.push(`Version [${section.label}] at line ${section.lineNumber} must include a valid YYYY-MM-DD release date.`);
            }
        }

        if (!section.hasEnHeading) {
            errors.push(`Section [${section.label}] is missing a \`### English\` subsection.`);
        } else if (!section.en) {
            errors.push(`Section [${section.label}] has an empty \`### English\` subsection.`);
        }

        if (!section.hasZhCNHeading) {
            errors.push(`Section [${section.label}] is missing a \`### 简体中文\` subsection.`);
        } else if (!section.zhCN) {
            errors.push(`Section [${section.label}] has an empty \`### 简体中文\` subsection.`);
        }

        if (!section.anchors.has(expectedEnAnchor)) {
            errors.push(`Section [${section.label}] is missing English anchor \`<a id="${expectedEnAnchor}"></a>\`.`);
        }
        if (!section.anchors.has(expectedZhAnchor)) {
            errors.push(`Section [${section.label}] is missing Simplified Chinese anchor \`<a id="${expectedZhAnchor}"></a>\`.`);
        }
        if (!section.preamble.includes(`[English](#${expectedEnAnchor})`)) {
            errors.push(`Section [${section.label}] is missing English jump link \`[English](#${expectedEnAnchor})\`.`);
        }
        if (!section.preamble.includes(`[简体中文](#${expectedZhAnchor})`)) {
            errors.push(`Section [${section.label}] is missing Simplified Chinese jump link \`[简体中文](#${expectedZhAnchor})\`.`);
        }

        if (!parsed.referenceLinks.has(section.label)) {
            errors.push(`Missing bottom reference comparison link for [${section.label}].`);
        }
    }

    if (!hasUnreleased) {
        errors.push("CHANGELOG.md must include an `## [Unreleased]` section.");
    }

    if (options.version) {
        const target = normalizeVersion(options.version);
        if (!SEMVER_RE.test(target)) {
            errors.push(`Target version "${options.version}" is not a valid SemVer string.`);
        } else {
            const match = parsed.sections.find((s) => !s.isUnreleased && s.version === target);
            if (!match) {
                errors.push(`CHANGELOG.md is missing release notes for version [${target}].`);
            }
        }
    }

    return {
        ok: errors.length === 0,
        errors,
        parsed,
    };
}

export function buildReleaseNotes(markdown, options) {
    const targetVersion = normalizeVersion(options?.version ?? "");
    if (!targetVersion || !SEMVER_RE.test(targetVersion)) {
        throw new Error(`Invalid target version: "${options?.version ?? ""}"`);
    }

    const validation = validateChangelog(markdown, {version: targetVersion});
    if (!validation.ok) {
        throw new Error(`CHANGELOG.md validation failed:\n- ${validation.errors.join("\n- ")}`);
    }

    const section = validation.parsed.sections.find((s) => !s.isUnreleased && s.version === targetVersion);
    if (!section) {
        throw new Error(`Release section [${targetVersion}] not found in CHANGELOG.md.`);
    }

    const repo = (options?.repo || DEFAULT_REPO).replace(/^https?:\/\/github\.com\//i, "").replace(/\/+$/, "");
    const tagName = `v${targetVersion}`;
    const prevTag = options?.previousTag ? options.previousTag.trim() : "";

    const enBody = promoteMarkdownHeadings(section.en, 1);
    const zhBody = promoteMarkdownHeadings(section.zhCN, 1);

    const compareUrl = prevTag
        ? `https://github.com/${repo}/compare/${prevTag}...${tagName}`
        : `https://github.com/${repo}/commits/${tagName}`;

    const anchorPrefix = versionToAnchorPrefix(targetVersion);
    const enAnchor = `user-content-${anchorPrefix}-en`;
    const zhAnchor = `user-content-${anchorPrefix}-zh-cn`;

    return [
        `[English](#${enAnchor}) | [简体中文](#${zhAnchor})`,
        "",
        `## <a id="${enAnchor}"></a>English`,
        "",
        enBody,
        "",
        "---",
        "",
        `## <a id="${zhAnchor}"></a>简体中文`,
        "",
        zhBody,
        "",
        "---",
        "",
        `**Full Changelog**: ${compareUrl}`,
        "",
    ].join("\n");
}

function parseCliArgs(argv) {
    const args = {command: argv[0] ?? ""};
    for (let i = 1; i < argv.length; i++) {
        const token = argv[i];
        if (!token.startsWith("--")) {
            continue;
        }
        const key = token.slice(2);
        const next = argv[i + 1];
        if (!next || next.startsWith("--")) {
            args[key] = true;
        } else {
            args[key] = next;
            i++;
        }
    }
    return args;
}

function runCli(argv) {
    const args = parseCliArgs(argv);
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const changelogPath = path.resolve(
        typeof args.changelog === "string" ? args.changelog : path.join(repoRoot, "CHANGELOG.md"),
    );

    if (args.command !== "validate" && args.command !== "extract") {
        console.error(
            "Usage:\n" +
            "  node scripts/release-notes.mjs validate [--version <version>] [--changelog <path>]\n" +
            "  node scripts/release-notes.mjs extract --version <version> [--repo <owner/repo>] [--prev-tag <tag>] [--output <file>] [--changelog <path>]",
        );
        process.exit(1);
    }

    if (!fs.existsSync(changelogPath)) {
        console.error(`Changelog file not found: ${changelogPath}`);
        process.exit(1);
    }

    const markdown = fs.readFileSync(changelogPath, "utf8");

    if (args.command === "validate") {
        const version = typeof args.version === "string" ? args.version : undefined;
        const result = validateChangelog(markdown, {version});
        if (!result.ok) {
            console.error(`CHANGELOG.md validation failed (${result.errors.length} issue(s)):`);
            for (const err of result.errors) {
                console.error(`  - ${err}`);
            }
            process.exit(1);
        }
        const releasedCount = result.parsed.sections.filter((s) => !s.isUnreleased).length;
        const targetInfo = version ? ` (verified target v${normalizeVersion(version)})` : "";
        console.log(`CHANGELOG.md is valid: ${releasedCount} release(s) verified${targetInfo}.`);
        return;
    }

    if (typeof args.version !== "string" || !args.version.trim()) {
        console.error("Missing required argument: --version <version>");
        process.exit(1);
    }

    const notes = buildReleaseNotes(markdown, {
        version: args.version,
        repo: typeof args.repo === "string" ? args.repo : DEFAULT_REPO,
        previousTag: typeof args["prev-tag"] === "string" ? args["prev-tag"] : "",
    });

    if (typeof args.output === "string" && args.output.trim()) {
        const outPath = path.resolve(args.output);
        fs.mkdirSync(path.dirname(outPath), {recursive: true});
        fs.writeFileSync(outPath, notes, "utf8");
        console.log(`Generated bilingual release notes for v${normalizeVersion(args.version)} -> ${outPath}`);
    } else {
        process.stdout.write(notes);
    }
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectExecution) {
    try {
        runCli(process.argv.slice(2));
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        process.exit(1);
    }
}
