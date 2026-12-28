import { expect, it } from "vitest";
import { putInStack, stacksOf, type Stacked } from "./stacks";

const pages: Stacked[] = [{ id: "c", at: 30, stack: "Harbor" }, { id: "a", at: 10 }, { id: "b", at: 20, stack: "Harbor" }, { id: "d", at: 40 }];
const shown = (all: Stacked[], also?: string[]) => stacksOf(all, also).map(({ name, pages: some }) => [name, some.map(({ id }) => id).join("")]);
const after = (all: Stacked[], ...put: [string, string, number?]) => {
  const moved = putInStack(all, ...put);
  return all.map((page) => ({ ...page, ...moved.find(({ id }) => id === page.id) }));
};

it("puts unsorted pages first, and keeps stacks that are still empty", () => {
  expect(shown(pages, ["Attic"])).toEqual([["", "ad"], ["Attic", ""], ["Harbor", "bc"]]);
});

it("moves a page between stacks and within one, and what comes later goes last", () => {
  const sorted = after(pages, "a", "Harbor", 1);
  expect(shown(sorted)).toEqual([["", "d"], ["Harbor", "bac"]]);
  expect(shown([...sorted, { id: "e", at: 5000, stack: "Harbor" }])).toEqual([["", "d"], ["Harbor", "bace"]]);
  expect(shown(after(sorted, "c", "Harbor", 0))).toEqual([["", "d"], ["Harbor", "cba"]]);
  expect(shown(after(sorted, "b", ""))).toEqual([["", "db"], ["Harbor", "ac"]]);
  expect(putInStack(sorted, "gone", "Harbor")).toEqual([]);
});

it("shows the newest stack first", () => {
  expect(shown([{ id: "a", at: 10, stack: "Attic" }, { id: "b", at: 20, stack: "Harbor" }, { id: "c", at: 5 }])).toEqual([["", "c"], ["Harbor", "b"], ["Attic", "a"]]);
});
