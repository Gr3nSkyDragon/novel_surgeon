import { describe, expect, it } from "vitest";
import { lineBlocks, parseProse } from "./markdown";

describe("lineBlocks", () => {
  it("maps each line to the block it ends up in, matching parseProse", () => {
    const text = ["First paragraph line one", "and line two.", "", "---", "", "> A quote", "", "Last one."].join("\n");
    const map = lineBlocks(text);
    expect(parseProse(text).map((block) => block.type)).toEqual(["paragraph", "scene", "quote", "paragraph"]);
    expect(map[0]).toEqual({ block: 0, offset: 0 });
    // The second line of a paragraph starts after the first line and the joining space.
    expect(map[1]).toEqual({ block: 0, offset: "First paragraph line one".length + 1 });
    expect(map[2]).toBeNull();
    expect(map[3]).toBeNull();
    expect(map[5]?.block).toBe(2);
    expect(map[7]).toEqual({ block: 3, offset: 0 });
  });

  it("accounts for trimmed indentation", () => {
    const map = lineBlocks("    Indented start.");
    // Column 5 (1-based) is the "I", which is offset 0 in the block text.
    expect((map[0]?.offset ?? 0) + 5 - 1).toBe(0);
  });
});
