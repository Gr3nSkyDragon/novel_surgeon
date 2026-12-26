import { expect, test } from "vitest";
import { inTriangle } from "./flyout";

test("a pointer on its way to the open menu is inside the triangle, and one going down the list is not", () => {
  const from = { x: 200, y: 100 };
  const [top, bottom] = [{ x: 100, y: 80 }, { x: 100, y: 300 }];
  expect(inTriangle({ x: 180, y: 120 }, from, top, bottom)).toBe(true);
  expect(inTriangle({ x: 200, y: 130 }, from, top, bottom)).toBe(false);
  expect(inTriangle({ x: 220, y: 110 }, from, top, bottom)).toBe(false);
});
