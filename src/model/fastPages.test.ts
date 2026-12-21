import { describe, expect, it } from "vitest";
import { paginate, type FlowBlock } from "./fastPages";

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
