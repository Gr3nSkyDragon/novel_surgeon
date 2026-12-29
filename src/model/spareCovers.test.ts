import { expect, it } from "vitest";
import { arrangeCovers, dropGroup, moveGroup, moveStack, orderStack, parseArrangement, putOnTop, renameInArrangement, stackOnto, unstack, type Arrangement } from "./spareCovers";

const start: Arrangement = { loose: [["a"], ["b"], ["c"]], groups: [{ id: "g", name: "Trilogy", stacks: [["d", "d2"], ["e"]] }, { id: "h", name: "", stacks: [] }] };

it("reads anything, and each cover once", () => {
  expect(parseArrangement(null)).toEqual({ loose: [], groups: [] });
  expect(parseArrangement({ loose: [["a", "a", 3], "x", []], groups: [{ id: "g", stacks: [["a"], ["b"]] }, { id: "g" }, null] })).toEqual({ loose: [], groups: [{ id: "g", name: "", stacks: [["a"], ["b"]] }] });
  expect(parseArrangement(JSON.parse(JSON.stringify(start)))).toEqual(start);
});

it("leaves out covers that are gone, and puts new ones last", () => {
  expect(arrangeCovers(["b", "new", "d2", "a"], start)).toEqual({ loose: [["a"], ["b"], ["new"]], groups: [{ id: "g", name: "Trilogy", stacks: [["d2"]] }, { id: "h", name: "", stacks: [] }] });
});

it("moves stacks about, whole", () => {
  expect(moveStack(start, "c", "", "a").loose).toEqual([["c"], ["a"], ["b"]]);
  expect(moveStack(start, "a", "").loose).toEqual([["b"], ["c"], ["a"]]);
  const out = moveStack(start, "d", "", "b");
  expect(out.loose).toEqual([["a"], ["d", "d2"], ["b"], ["c"]]);
  expect(out.groups[0].stacks).toEqual([["e"]]);
  expect(moveStack(start, "a", "g", "e").groups[0].stacks).toEqual([["d", "d2"], ["a"], ["e"]]);
  // Never lost, wherever it is sent.
  for (const same of [moveStack(start, "a", "gone"), moveStack(start, "a", "", "a"), moveStack(start, "zzz", "g")]) expect(same).toEqual(start);
});

it("stacks and unstacks", () => {
  const stacked = stackOnto(start, "a", "d");
  expect(stacked.loose).toEqual([["b"], ["c"]]);
  expect(stacked.groups[0].stacks).toEqual([["d", "d2", "a"], ["e"]]);
  expect(putOnTop(stacked, "a").groups[0].stacks[0]).toEqual(["a", "d", "d2"]);
  expect(orderStack(stacked, "d", 1).groups[0].stacks[0]).toEqual(["d2", "d", "a"]);
  expect(orderStack(stacked, "d", 2).groups[0].stacks[0]).toEqual(["d2", "a", "d"]);
  expect(unstack(stacked, "d").groups[0].stacks).toEqual([["d2", "a"], ["d"], ["e"]]);
  expect(unstack(start, "a")).toEqual(start);
  expect(stackOnto(start, "a", "a")).toEqual(start);
});

it("keeps a renamed cover's place, and a removed group's covers", () => {
  expect(renameInArrangement(start, "d2", "z").groups[0].stacks[0]).toEqual(["d", "z"]);
  expect(renameInArrangement(start, "a", "b").loose).toEqual([["b"], ["c"]]);
  expect(dropGroup(start, "g")).toEqual({ loose: [["a"], ["b"], ["c"], ["d", "d2"], ["e"]], groups: [start.groups[1]] });
  expect(moveGroup(start, "g", 1).groups.map(({ id }) => id)).toEqual(["h", "g"]);
});
