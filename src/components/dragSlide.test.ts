import { describe, expect, it } from "vitest";
import { insertBefore, placeAt } from "./dragSlide";

const box = (left: number, top: number, width = 100, height = 40) => ({ getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }) });
const holding = (...boxes: ReturnType<typeof box>[]) => ({ querySelectorAll: () => boxes }) as unknown as Element;
const at = (clientX: number, clientY: number) => ({ clientX, clientY });

describe("where a dragged thing lands", () => {
  it("goes by the middles of the things in a list, and skips what is hidden", () => {
    const list = holding(box(0, 0), box(0, 0, 0, 0), box(0, 40), box(0, 80));
    expect([10, 30, 70, 200].map((y) => placeAt(list, "", at(5, y)))).toEqual([0, 1, 2, 3]);
  });
  it("reads a grid row by row", () => {
    const grid = holding(box(0, 0), box(110, 0), box(0, 50), box(110, 50));
    expect([at(20, 10), at(80, 10), at(200, 10), at(20, 45), at(80, 60), at(400, 300)].map((point) => placeAt(grid, "", point, "grid"))).toEqual([0, 1, 2, 2, 3, 4]);
  });
  it("counts the dragged thing back in", () => {
    expect([0, 1, 2, 3].map((place) => insertBefore(place, 1))).toEqual([0, 2, 3, 4]);
    expect(insertBefore(1, -1)).toBe(1);
  });
});
