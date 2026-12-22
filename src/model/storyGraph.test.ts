import { describe, expect, it } from "vitest";
import { addChapter, createEmptyProject, parseProject } from "./project";
import { graphPath, graphPoints, graphSummary, parseStoryGraph, setRating, setTurn } from "./storyGraph";

function book() {
  let project = createEmptyProject("The River Road").project;
  for (const title of ["Two", "Three", "Four"]) project = addChapter(project, title).project;
  return { project, ids: project.chapters.map((chapter) => chapter.id) };
}

describe("the Story Graph", () => {
  it("adds each chapter's rating, Terrible −2 to Amazing +2, into a running total in reading order", () => {
    const { project, ids } = book();
    let next = setRating(project, ids[0], 4);
    next = setRating(next, ids[1], 1);
    next = setRating(next, ids[3], 5);
    const points = graphPoints(next);
    expect(points.map((point) => [point.delta, point.after])).toEqual([
      [1, 1],
      [-2, -1],
      [0, -1],
      [2, 1],
    ]);
    const summary = graphSummary(points);
    expect(summary).toMatchObject({ rated: 3, end: 1 });
    expect(summary.low?.chapterId).toBe(ids[1]);
    expect(summary.high?.chapterId).toBe(ids[0]);
  });

  it("clears marks it no longer needs, and keeps the rest through save and load", () => {
    const { project, ids } = book();
    let next = setTurn(setRating(project, ids[0], 2), ids[0], "up");
    expect(next.storyGraph).toEqual({ marks: { [ids[0]]: { rating: 2, turn: "up" } } });
    const loaded = parseProject(JSON.stringify(next));
    expect(loaded.storyGraph).toEqual(next.storyGraph);
    next = setTurn(setRating(next, ids[0], undefined), ids[0], undefined);
    expect(next.storyGraph).toBeUndefined();
    expect(parseStoryGraph({ marks: { gone: { rating: 5 }, [ids[1]]: { rating: 9, turn: "up" } } }, ids)).toEqual({ marks: { [ids[1]]: { turn: "up" } } });
  });

  it("bends a chapter's stretch of the line the way it turns", () => {
    const { project, ids } = book();
    const points = graphPoints(setTurn(setRating(project, ids[0], 1), ids[0], "up"));
    // y is the total itself, so the second control point sits below the landing for an upturn.
    const path = graphPath(points.slice(0, 1), (index) => index * 3, (total) => total, 1);
    expect(path).toBe("M0,0 C1,0 2,-3 3,-2");
  });
});
