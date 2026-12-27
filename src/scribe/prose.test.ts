import { describe, expect, it } from "vitest";
import { docToProse, inlinesText, parseProse, proseToDoc } from "../model/markdown";
import { proseOf } from "./prose";

const shown = (prose: string) => parseProse(prose).map((block) => ("inlines" in block ? inlinesText(block.inlines) : block.type));

describe("proseOf", () => {
  it("gives each line of sentences a paragraph", () => {
    const prose = proseOf("The harbor was quiet.\nMara waited.\n\n***\n\nShe *stopped*.", "joined");
    expect(shown(prose)).toEqual(["The harbor was quiet.", "Mara waited.", "scene", "She *stopped*."]);
  });

  it("keeps lines and points apart, with the points where they stood", () => {
    const prose = proseOf("- The ferry\n    - The letter\n\n- The bank", "outline");
    expect(shown(prose)).toEqual(["- The ferry", "    - The letter", "- The bank"]);
    expect(docToProse(proseToDoc(prose))).toBe(prose);
  });
});
