import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import heights from "./data/dropcap-heights.json";
import { BUNDLED_FONTS, bundledFontCss, dropScales } from "./pageStyle";
import { bookFromProject } from "./book";
import { buildPrintHtml } from "./exportPrint";
import { createSample } from "./sample";

const measured = heights as unknown as Record<string, Record<string, number[]>>;

describe("drop cap heights", () => {
  it("brings every capital of every bundled font to about the same height", () => {
    for (const font of BUNDLED_FONTS) {
      expect(measured[font.id], `${font.id}: run scripts/measure_dropcap_fonts.py`).toBeDefined();
      const { all, letters } = dropScales(font.id);
      for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
        if (font.missing?.includes(letter)) {
          expect(measured[font.id][letter], `${font.id} ${letter} is drawn after all`).toBeUndefined();
          continue;
        }
        const height = measured[font.id][letter][0] * (letters[letter] ?? all);
        // 0.7 is the capital height the browser is told to expect.
        expect(height / 0.7, `${font.id} ${letter}`).toBeGreaterThan(0.93);
        expect(height / 0.7, `${font.id} ${letter}`).toBeLessThan(1.09);
      }
    }
  });

  it("lists the known-good metrics before each bundled face", () => {
    for (const font of BUNDLED_FONTS) expect(font.stack.startsWith('"Novel Surgeon Drop Metrics", ')).toBe(true);
    const css = bundledFontCss("/app/");
    expect(css).toContain('font-family: "Novel Surgeon Drop Metrics"; src: url("/app/fonts/dropcaps/cinzel.ttf")');
    expect(css).toContain("unicode-range: U+20;");
  });
});

describe("printed paragraphs", () => {
  const { project, texts } = createSample();
  const print = buildPrintHtml(project.title, bookFromProject(project, texts), "trade");

  it("sets openings flush without sibling rules, which Paged.js weakens", () => {
    expect(print).toContain('<p class="after-scene">');
    expect(print).toContain(".book-print p.chapter-open, .book-print p.after-scene { text-indent: 0; }");
    expect(print).not.toMatch(/\.scene \+ p/);
  });

  it("shares no bare class with the app's own buttons", () => {
    const appStyles: string = readFileSync("src/styles.css", "utf8");
    // The print preview lives inside the app, so an app rule for .chapter-open would shift the printed page.
    expect(appStyles).toContain(".chapter-link-open");
    expect(appStyles).not.toMatch(/\.chapter-open\b/);
  });
});
