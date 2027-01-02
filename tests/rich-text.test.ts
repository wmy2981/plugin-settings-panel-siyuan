import {describe, expect, it} from "vitest";
import {
    isSafeImageSrc,
    isSafeLinkHref,
    renderRichBlock,
    renderRichInline,
    stripRichText,
} from "../src/index";

describe("rich-text display renderer", () => {
    it("renders inline formatting safely while escaping raw HTML and preserving snake_case", () => {
        const html = renderRichInline(
            "支持 **粗体**、*斜体*、***粗斜体***、~~删除线~~、==高亮==、`inline_code`、<kbd>Ctrl</kbd>+<kbd>F</kbd>、<u>下划线</u>、H<sub>2</sub>O、2<sup>8</sup> 与 foo_bar_baz",
        );
        expect(html).toContain("<strong>粗体</strong>");
        expect(html).toContain("<em>斜体</em>");
        expect(html).toContain("<strong><em>粗斜体</em></strong>");
        expect(html).toContain("<s>删除线</s>");
        expect(html).toContain("<mark>高亮</mark>");
        expect(html).toContain("<code>inline_code</code>");
        expect(html).toContain("<kbd>Ctrl</kbd>+<kbd>F</kbd>");
        expect(html).toContain("<u>下划线</u>");
        expect(html).toContain("H<sub>2</sub>O");
        expect(html).toContain("2<sup>8</sup>");
        expect(html).toContain("foo_bar_baz");
        expect(html).not.toContain("<em>bar</em>");

        // XSS 防护：原始标签与危险协议全部转义或拦截
        const xss = renderRichInline(
            '<script>alert(1)</script> [bad](javascript:alert(1)) ![svg](data:image/svg+xml;base64,PHN2Zz4=) <img src=x onerror=alert(1)>',
        );
        expect(xss).not.toContain("<script>");
        expect(xss).not.toContain("<a ");
        expect(xss).not.toContain("<img ");
        expect(xss).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    });

    it("supports safe links, auto-links, placeholders, images, and backslash escapes", () => {
        expect(isSafeLinkHref("https://example.com")).toBe(true);
        expect(isSafeLinkHref("siyuan://blocks/20260101")).toBe(true);
        expect(isSafeLinkHref("mailto:test@example.com")).toBe(true);
        expect(isSafeLinkHref("javascript:alert(1)")).toBe(false);

        expect(isSafeImageSrc("https://example.com/a.png")).toBe(true);
        expect(isSafeImageSrc("assets/demo.png")).toBe(true);
        expect(isSafeImageSrc("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
        expect(isSafeImageSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);

        const html = renderRichInline(
            "访问 [**文档**](https://example.com/docs) 或 {repo}，直接链接 https://b3log.org/siyuan。\\*非斜体\\*",
            {
                values: {repo: "https://github.com/wmy2981/plugin-settings-panel-siyuan"},
                labels: {repo: "GitHub 仓库"},
            },
        );
        expect(html).toContain('<a href="https://example.com/docs" target="_blank" rel="noopener noreferrer"><strong>文档</strong></a>');
        expect(html).toContain('<a href="https://github.com/wmy2981/plugin-settings-panel-siyuan" target="_blank" rel="noopener noreferrer">GitHub 仓库</a>');
        expect(html).toContain('<a href="https://b3log.org/siyuan" target="_blank" rel="noopener noreferrer">https://b3log.org/siyuan</a>');
        expect(html).toContain("*非斜体*");
        expect(html).not.toContain("<em>非斜体</em>");
    });

    it("renders block structures including headings, lists, task lists, callouts, code blocks, hr, and tables", () => {
        const md = [
            "### 快速提示",
            "",
            "> [!TIP] 快捷键说明",
            "> 按下 <kbd>Ctrl</kbd> + <kbd>F</kbd> 搜索设置。",
            "",
            "> 普通引用内容",
            "",
            "- [x] 已完成任务",
            "- [ ] 待办任务",
            "",
            "1. 第一项",
            "2. 第二项",
            "",
            "```ts",
            "const safe = '<tag>';",
            "```",
            "",
            "| 字段 | 说明 |",
            "| :--- | ---: |",
            "| `note` | **富文本** |",
            "",
            "---",
            "尾部段落",
        ].join("\n");

        const html = renderRichBlock(md, {tableWrapperClass: "psp-tbl"});
        expect(html).toContain("<h3>快速提示</h3>");
        expect(html).toContain('<div class="callout" data-subtype="TIP">');
        expect(html).toContain('<span class="callout-title">快捷键说明</span>');
        expect(html).toContain("<blockquote>");
        expect(html).toContain('<ul data-task-list="1">');
        expect(html).toContain('<input type="checkbox" disabled checked/>');
        expect(html).toContain('<input type="checkbox" disabled/>');
        expect(html).toContain("<ol><li>第一项</li><li>第二项</li></ol>");
        expect(html).toContain('<pre class="code-block" data-lang="ts">');
        expect(html).toContain("&lt;tag&gt;");
        expect(html).toContain('<div class="psp-tbl"><table>');
        expect(html).toContain('<th align="right">说明</th>');
        expect(html).toContain("<hr/>");
        expect(html).toContain('<div class="b3-label__text">尾部段落</div>');
    });

    it("respects format: 'plain' and extracts clean searchable text via stripRichText", () => {
        const plain = renderRichBlock("**不解析**\n{repo}", {
            format: "plain",
            values: {repo: "https://example.com"},
            labels: {repo: "示例"},
        });
        expect(plain).toContain("**不解析**");
        expect(plain).not.toContain("<strong>");
        expect(plain).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">示例</a>');

        const stripped = stripRichText(
            "### 标题\n> [!NOTE] 提示\n> 按 <kbd>Ctrl</kbd> 查看 [**完整文档**](https://example.com) 与 `{pkg}`",
            {values: {pkg: "demo-pkg"}},
        );
        expect(stripped).toContain("标题");
        expect(stripped).toContain("提示");
        expect(stripped).toContain("Ctrl");
        expect(stripped).toContain("完整文档");
        expect(stripped).toContain("demo-pkg");
        expect(stripped).not.toContain("**");
        expect(stripped).not.toContain("[!NOTE]");
    });

    it("highlights fenced code blocks synchronously when window.hljs is ready and honors highlight: false", () => {
        const win = window as unknown as {
            hljs?: {
                getLanguage: (lang: string) => unknown;
                highlight: (code: string, options: {language: string;}) => {value: string;};
            };
        };
        win.hljs = {
            getLanguage: (lang: string) => (lang === "ts" ? {name: "ts"} : undefined),
            highlight: (code: string) => ({
                value: `<span class="hljs-keyword">${code.replace(/</g, "&lt;")}</span>`,
            }),
        };

        const highlighted = renderRichBlock("```ts\nconst n = 1;\n```");
        expect(highlighted).toContain('<pre class="code-block hljs" data-lang="ts">');
        expect(highlighted).toContain('<code class="hljs" data-psp-hljs-rendered="1"><span class="hljs-keyword">const n = 1;</span></code>');

        const disabled = renderRichBlock("```ts\nconst n = 1;\n```", {highlight: false});
        expect(disabled).toContain('<pre class="code-block" data-lang="ts">');
        expect(disabled).not.toContain("hljs-keyword");
        expect(disabled).not.toContain("data-psp-hljs-rendered");
    });
});
