import { describe, expect, it } from "vitest";
import { groupOf, moveOrnament, ornamentWidth, parseMoves } from "./ornaments";

const piece = { id: "vine", use: "head" as const, w: 600, h: 120 };

describe("moving an ornament to another group", () => {
  it("lists it where it was put, and forgets the move when it goes back", () => {
    const moved = moveOrnament({}, piece, "tail");
    expect(groupOf(piece, moved)).toBe("tail");
    expect(groupOf(piece, {})).toBe("head");
    expect(moveOrnament(moved, piece, "head")).toEqual({});
  });

  it("is drawn at the size of the place it is used in", () => {
    expect(ornamentWidth(piece, "medium", "scene")).toBeLessThan(ornamentWidth(piece, "medium"));
    expect(ornamentWidth(piece, "medium", "head")).toBe(ornamentWidth(piece, "medium"));
  });

  it("ignores saved moves that make no sense", () => {
    expect(parseMoves({ vine: "scene", rose: "sideways", ivy: 4 })).toEqual({ vine: "scene" });
    expect(parseMoves(["head"])).toEqual({});
    expect(parseMoves(null)).toEqual({});
  });
});
