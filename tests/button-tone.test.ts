import {describe, expect, it} from "vitest";
import {actionButtonHtml, buttonRowHtml} from "../src/panel/html";
import {buildPanelCss} from "../src/panel/css";
import {createPanelClasses} from "../src/panel/classes";

describe("button tone: danger", () => {
    const classes = createPanelClasses("psp");

    it("renders outline + danger with outline class and danger tone attribute (without filled error class)", () => {
        const html = actionButtonHtml("reset", "Reset", {
            appearance: "outline",
            tone: "danger",
        });
        expect(html).toContain('class="b3-button b3-button--outline"');
        expect(html).not.toContain("b3-button--error");
        expect(html).toContain('data-psp-button-tone="danger"');
    });

    it("defaults appearance to outline when tone is danger", () => {
        const html = buttonRowHtml(classes, "reset", "Reset", "Reset All", {
            tone: "danger",
        });
        expect(html).toContain("b3-button--outline");
        expect(html).not.toContain("b3-button--error");
        expect(html).toContain('data-psp-button-tone="danger"');
    });

    it("renders block + danger with b3-button--error and danger tone attribute", () => {
        const html = actionButtonHtml("reset", "Reset", {
            appearance: "block",
            tone: "danger",
        });
        expect(html).toContain('class="b3-button b3-button--error"');
        expect(html).not.toContain("b3-button--outline");
        expect(html).toContain('data-psp-button-tone="danger"');
    });

    it("emits scoped SiYuan --b3-theme-error CSS rules for both outline and block danger buttons", () => {
        const css = buildPanelCss(classes, "scope1");
        expect(css).toContain('[data-psp-button-tone="danger"]:not(.b3-button--outline)');
        expect(css).toContain('.b3-button.b3-button--outline[data-psp-button-tone="danger"]');
        expect(css).toContain("var(--b3-theme-error)");
    });
});
