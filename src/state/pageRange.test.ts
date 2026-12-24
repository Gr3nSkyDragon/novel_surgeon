import { expect, it, vi } from "vitest";
import { lendTyping, settleTyping } from "./caret";
import { chaptersIn } from "./pageRange";

it("covers the chapters from one end to the other, whichever was picked first", () => {
  const order = ["a", "b", "c", "d"];
  expect(chaptersIn(order, null)).toEqual(order);
  expect(chaptersIn(order, { from: "b", to: "c" })).toEqual(["b", "c"]);
  expect(chaptersIn(order, { from: "d", to: "c" })).toEqual(["c", "d"]);
  expect(chaptersIn(order, { from: "b", to: "gone" })).toEqual(order);
});

it("hands over the last words of every open chapter, not only the latest one opened", () => {
  const [first, second] = [vi.fn(), vi.fn()];
  const [takeFirst, takeSecond] = [lendTyping(first), lendTyping(second)];
  settleTyping();
  takeSecond();
  settleTyping();
  expect([first.mock.calls.length, second.mock.calls.length]).toEqual([2, 1]);
  takeFirst();
});
