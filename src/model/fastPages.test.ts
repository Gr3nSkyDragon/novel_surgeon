import { describe, expect, it } from "vitest";
import { pageSlices, paginate, type FlowBlock } from "./fastPages";

/** Paragraphs one after another, with lines 10 high. */
function lines(...counts: number[]): FlowBlock[] {
  let top = 0;
  return counts.map((count) => {
    const block = { top, height: count * 10, line: 10, keepWithNext: false };
    top += count * 10;
    return block;
  });
}

describe("cutting the column into pages", () => {
  it("starts each chapter on a page of its own, and chapter one on the right", () => {
    const pages = paginate(
      [
        { chapter: null, startsRight: false, blocks: lines(1) },
        { chapter: "a", startsRight: true, blocks: lines(15) },
        { chapter: "b", startsRight: false, blocks: lines(3) },
      ],
      100,
    );
    expect(pages).toEqual([null, null, "a", "a", "b"]);
  });

  it("never leaves one line of a paragraph behind or carries one over", () => {
    // 9 lines fit; a 3-line paragraph after them would leave one at the foot, so it all goes over.
    expect(paginate([{ chapter: "a", startsRight: false, blocks: lines(9, 3) }], 100)).toEqual(["a", "a"]);
    // A 10-line paragraph after 1 line: 9 would fit, but that carries one alone, so 8 stay.
    const pages = paginate([{ chapter: "a", startsRight: false, blocks: lines(1, 10, 9) }], 100);
    expect(pages).toEqual(["a", "a", "a"]);
  });

  it("takes a heading over to the next page with what follows it", () => {
    const blocks = lines(9, 1, 5);
    blocks[1] = { ...blocks[1], line: 0, keepWithNext: true };
    blocks[2] = { ...blocks[2], line: 0 };
    expect(paginate([{ chapter: "a", startsRight: false, blocks }], 100)).toEqual(["a", "a"]);
  });
});

describe("a tailpiece", () => {
  const HEIGHT = 100;
  /** A chapter of these paragraphs with a tailpiece under them, cut into pages. */
  const cut = (tall: number, ...counts: number[]) => {
    const blocks = lines(...counts);
    const end = blocks.at(-1)!.top + blocks.at(-1)!.height;
    blocks.push({ top: end + 5, height: tall, line: 0, keepWithNext: false, keepWithPrevious: true });
    return { end, pages: pageSlices([{ chapter: "a", startsRight: false, blocks }], HEIGHT) };
  };

  it("takes the last two lines over with it", () => {
    expect(cut(30, 10).pages.map(({ top, bottom }) => [top, bottom])).toEqual([[0, 80], [80, 135]]);
  });

  it("takes a short last paragraph whole, and enough of the one before", () => {
    // One line alone, then two of the paragraph before it.
    expect(cut(30, 9, 1).pages[1].top).toBe(70);
    // Three lines can't be split two and one, so all three go.
    expect(cut(30, 7, 3).pages[1].top).toBe(70);
  });

  it("is never alone, never leaves an empty page, and loses no lines, however the chapter falls", () => {
    for (const tall of [10, 30, 60, 75]) {
      for (let first = 1; first <= 32; first += 1) {
        for (const rest of [[], [1], [2], [3], [1, 1], [1, 1, 1], [4, 1], [12]]) {
          const { end, pages } = cut(tall, first, ...rest);
          const last = pages.at(-1)!;
          // One line is enough only for a paragraph of its own that was going over anyway, or beside a very tall ornament.
          const least = [first, ...rest].at(-1) === 1 || tall > 30 ? 10 : 20;
          expect(end - last.top, `${tall}: ${first},${rest}`).toBeGreaterThanOrEqual(least);
          pages.forEach((page, at) => {
            expect(page.bottom).toBeGreaterThan(page.top);
            expect(page.bottom - page.top).toBeLessThanOrEqual(HEIGHT);
            expect(page.top).toBe(at ? pages[at - 1].bottom : 0);
            expect(page.top % 10).toBe(0);
          });
        }
      }
    }
  });
});
