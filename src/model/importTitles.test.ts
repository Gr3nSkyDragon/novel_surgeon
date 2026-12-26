import { describe, expect, it } from "vitest";
import { blocksFromMarkdown } from "./blocks";
import { oneChapterOnly, ownHeading, previewSplit } from "./importPlan";
import { BUNDLED_FONTS, resolvePage } from "./pageStyle";

describe("a document that is one chapter", () => {
  it("knows when there is nothing to split", () => {
    const only = (text: string) => oneChapterOnly(blocksFromMarkdown(text), previewSplit(blocksFromMarkdown(text)));
    expect(only("Just prose.")).toBe(true);
    expect(only("# The Mill\n\nProse.")).toBe(true);
    expect(only("Before.\n\n# The Mill\n\nProse.")).toBe(false);
    expect(only("# One\n\nA.\n\n# Two\n\nB.")).toBe(false);
  });

  it("finds the document's own heading", () => {
    expect(ownHeading(blocksFromMarkdown("# The Mill\n\nProse."))).toBe("The Mill");
    expect(ownHeading(blocksFromMarkdown("Prose."))).toBeNull();
  });
});

describe("retired drop caps", () => {
  it("gives a book that used one a similar alphabet", () => {
    for (const id of ["initials-voskens-1654", "initials-andrade"]) {
      const { dropFont } = resolvePage({ dropFont: id });
      expect(dropFont).not.toBe(id);
      expect(BUNDLED_FONTS.some((font) => font.id === dropFont)).toBe(true);
    }
    expect(resolvePage({ dropFont: "initials-gothic" }).dropFont).toBe("initials-gothic");
  });
});
