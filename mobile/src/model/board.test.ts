import { describe, expect, it } from "vitest";
import { connected, groupIdeas, insideLoop, removeIdeas, spreadOut, toggleLink, type Canvas, type Idea } from "./board";

const idea = (id: string, x = 0, y = 0): Idea => ({ id, text: id, x, y, scale: 1, color: "" });
const canvas = (...ids: string[]): Canvas => ({ ideas: ids.map((id) => idea(id)), links: [], groups: [] });

describe("the brainstorm", () => {
  it("links, follows links and parts them", () => {
    let board = toggleLink(toggleLink(canvas("a", "b", "c", "d"), "a", "b"), "b", "c");
    expect(connected(board, "a").sort()).toEqual(["a", "b", "c"]);
    board = toggleLink(board, "b", "a");
    expect(connected(board, "a")).toEqual(["a"]);
  });

  it("clears links and empty groups along with an idea", () => {
    const board = groupIdeas(toggleLink(canvas("a", "b"), "a", "b"), ["a"], "red").canvas;
    expect(removeIdeas(board, ["a"])).toMatchObject({ links: [], groups: [] });
  });

  it("finds what a loop goes around", () => {
    const loop = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    expect([insideLoop(loop, { x: 5, y: 5 }), insideLoop(loop, { x: 15, y: 5 })]).toEqual([true, false]);
  });

  it("spreads overlapping ideas and leaves clear ones alone", () => {
    const spots = spreadOut([idea("a", 0, 0), idea("b", 10, 0), idea("c", 900, 0)], () => ({ w: 100, h: 40 }));
    expect(spots.get("c")).toEqual({ x: 900, y: 0 });
    expect(Math.abs(spots.get("a")!.y - spots.get("b")!.y)).toBeGreaterThanOrEqual(53);
  });
});
