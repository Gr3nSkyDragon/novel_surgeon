import { expect, it } from "vitest";
import { TABS, moved, readHidden, readTabs } from "./tabs";

const all = TABS.map((tab) => tab.id);

it("keeps the chosen order, and gives a mode it has not heard of a place", () => {
  expect(readTabs(undefined)).toEqual(all);
  expect(readTabs(["board", "notes", "notes", "poems"])).toEqual(["board", "notes", "scratch", "write", "outline", "bible"]);
});
it("never hides every tab", () => {
  expect(readHidden(["bible", "poems"])).toEqual(["bible"]);
  expect(readHidden(all)).toEqual([]);
});
it("moves a tab either way", () => {
  expect(moved(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
  expect(moved(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
});
