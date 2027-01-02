import { describe, expect, it } from "vitest";
import { GARDEN, parseGarden, placePage } from "./garden";

describe("the Idea Garden's order", () => {
  it("keeps the writer's order, and puts pages it doesn't know of at the end", () => {
    expect(parseGarden(undefined)).toEqual([...GARDEN]);
    expect(parseGarden(["timeline", "gone", "timeline", "research"])).toEqual(["timeline", "research", "scratchpad", "brainstorm", "plotgrid", "plotlines", "storygraph"]);
  });

  it("moves a page up, down, and no further than the ends", () => {
    const order = parseGarden(null);
    expect(placePage(order, "timeline", 0)[0]).toBe("timeline");
    expect(placePage(order, "scratchpad", 1).slice(0, 2)).toEqual(["research", "scratchpad"]);
    expect(placePage(order, "scratchpad", -1)).toEqual(order);
    expect(placePage(order, "timeline", 9)).toEqual(order);
  });
});
