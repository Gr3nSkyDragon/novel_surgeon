import { describe, expect, it } from "vitest";
import { clampOpening, COVER_OPENING, facingPages, lastOpening, openingLabel, openingOf } from "./spreads";

describe("the book held open", () => {
  it("starts with page 1 alone on the right, then pairs the pages", () => {
    expect(facingPages(0, 5)).toEqual([null, 0]);
    expect(facingPages(1, 5)).toEqual([1, 2]);
    expect(facingPages(2, 5)).toEqual([3, 4]);
    expect(lastOpening(5)).toBe(2);
  });

  it("ends on a left-hand page when the count is even", () => {
    expect(lastOpening(4)).toBe(2);
    expect(facingPages(2, 4)).toEqual([3, null]);
  });

  it("shows every page once, in the opening it says it is in", () => {
    for (const pages of [1, 2, 7, 8]) {
      const seen: number[] = [];
      for (let at = 0; at <= lastOpening(pages); at += 1) for (const page of facingPages(at, pages)) if (page !== null) (seen.push(page), expect(openingOf(page)).toBe(at));
      expect(seen).toEqual(Array.from({ length: pages }, (_, page) => page));
    }
  });

  it("stops at the ends, with the cover first only when there is one", () => {
    expect(clampOpening(-5, 9, false)).toBe(0);
    expect(clampOpening(-5, 9, true)).toBe(COVER_OPENING);
    expect(clampOpening(99, 9, true)).toBe(4);
  });

  it("names what is open", () => {
    expect(openingLabel(COVER_OPENING, 9)).toBe("Cover");
    expect(openingLabel(0, 9)).toBe("PDF page 1 of 9");
    expect(openingLabel(1, 9)).toBe("PDF pages 2 and 3 of 9");
  });
});
