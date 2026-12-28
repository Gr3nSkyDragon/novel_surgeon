import { describe, expect, it } from "vitest";
import { addBeat, addChapter, createEmptyProject, parseProject } from "./project";
import { averageRating, chapterArc, graphPath, graphPoints, graphSummary, parseStoryGraph, scenePart, setRating, setSceneMark, setStoryShape, shapePath, STORY_SHAPES, type Rating } from "./storyGraph";

function book() {
  let project = createEmptyProject("The River Road").project;
  for (const title of ["Two", "Three", "Four"]) project = addChapter(project, title).project;
  return { project, ids: project.chapters.map((chapter) => chapter.id) };
}

describe("the Story Graph", () => {
  it("adds each chapter's rating, Terrible −2 to Amazing +2, into a running total in reading order", () => {
    const { project, ids } = book();
    let next = setRating(project, ids[0], "end", 4);
    next = setRating(next, ids[1], "end", 1);
    next = setRating(next, ids[3], "end", 5);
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
    let next = setRating(setRating(project, ids[0], "end", 2), ids[0], "middle", 1);
    expect(next.storyGraph).toEqual({ marks: { [ids[0]]: { rating: 2, middle: 1 } } });
    const loaded = parseProject(JSON.stringify(next));
    expect(loaded.storyGraph).toEqual(next.storyGraph);
    next = setRating(setRating(next, ids[0], "end", undefined), ids[0], "middle", undefined);
    expect(next.storyGraph).toBeUndefined();
    expect(parseStoryGraph({ marks: { gone: { rating: 5 }, [ids[1]]: { rating: 9, turn: "up" } } }, ids)).toEqual({ marks: { [ids[1]]: { turn: "up" } } });
  });

  it("bends a chapter's stretch of the line the way it turns", () => {
    const { project, ids } = book();
    const points = graphPoints({ ...project, storyGraph: { marks: { [ids[0]]: { rating: 1, turn: "up" } } } });
    // y is the total itself, so the second control point sits below the landing for an upturn.
    const path = graphPath(points.slice(0, 1), (index) => index * 3, (total) => total, 1);
    expect(path).toBe("M0,0 C1,0 2,-3 3,-2");
  });

  it("heads up or down by the step from a chapter's middle to its end", () => {
    const { project, ids } = book();
    const heading = (middle: Rating, end: Rating) => graphPoints(setRating(setRating(project, ids[0], "middle", middle), ids[0], "end", end))[0].heading;
    expect([heading(2, 4), heading(4, 2), heading(3, 3)]).toEqual(["up", "down", "level"]);
    // An older book's turn stands until the middle is rated.
    const older = { ...project, storyGraph: { marks: { [ids[0]]: { rating: 4 as Rating, turn: "down" as const } } } };
    expect(graphPoints(older)[0].heading).toBe("down");
    const rated = setRating(older, ids[0], "middle", 2);
    expect(graphPoints(rated)[0].heading).toBe("up");
    expect(rated.storyGraph!.marks[ids[0]].turn).toBeUndefined();
  });

  it("rates each part of a chapter from the ends of its scenes, averaged to the nearest whole rating", () => {
    const made = book();
    const id = made.ids[0];
    let project = made.project;
    for (let count = 0; count < 5; count += 1) project = addBeat(project, id);
    const scenes = project.chapters[0].beats.map((beat) => beat.id);
    expect(scenes.map((_, at) => scenePart(project, scenes, at))).toEqual(["beginning", "middle", "middle", "middle", "end"]);

    project = setRating(project, id, "beginning", 5);
    project = setSceneMark(project, scenes[1], { beginning: 5, end: 1 });
    project = setSceneMark(project, scenes[2], { end: 2 });
    project = setSceneMark(project, scenes[3], { end: 1 });
    project = setSceneMark(project, scenes[4], { end: 4 });
    // The first scene has no end yet, so the chapter's own beginning stands.
    expect(chapterArc(project, id, scenes)).toEqual({ arc: { beginning: 5, middle: 1, end: 4 }, from: { beginning: 0, middle: 3, end: 1 }, heading: "up" });
    expect(graphPoints(project)[0]).toMatchObject({ rating: 4, delta: 1, fromScenes: true });

    project = setSceneMark(project, scenes[3], { part: "end" });
    expect(chapterArc(project, id, scenes).arc).toEqual({ beginning: 5, middle: 2, end: 3 });

    const loaded = parseProject(JSON.stringify(project));
    expect(loaded.storyGraph).toEqual(project.storyGraph);
    expect(parseStoryGraph({ scenes: { gone: { end: 5 }, [scenes[0]]: { end: 7, part: "start" } } }, [id], scenes)).toBeUndefined();
  });

  it("rounds a half up", () => {
    expect([averageRating([1, 2]), averageRating([4, 5, 4]), averageRating([])]).toEqual([2, 4, undefined]);
  });
});

describe("Vonnegut's story shapes", () => {
  it("is kept with the book, and leaves the ratings alone", () => {
    const { project, ids } = book();
    const rated = setRating(project, ids[0], "end", 4);
    const shaped = setStoryShape(rated, "cinderella");
    expect(shaped.storyGraph).toEqual({ ...rated.storyGraph, shape: "cinderella" });
    expect(graphPoints(shaped)).toEqual(graphPoints(rated));
    expect(parseProject(JSON.stringify(shaped)).storyGraph).toEqual(shaped.storyGraph);
    expect(setRating(shaped, ids[0], "end", undefined).storyGraph).toEqual({ marks: {}, shape: "cinderella" });
    expect(setStoryShape(shaped, undefined).storyGraph).toEqual(rated.storyGraph);
    expect(setStoryShape(setStoryShape(project, "creation"), undefined).storyGraph).toBeUndefined();
    expect(parseStoryGraph({ shape: "spiral" }, ids)).toBeUndefined();
  });

  it("draws each one through its points, from edge to edge, and never past its highest and lowest", () => {
    expect(STORY_SHAPES).toHaveLength(8);
    for (const shape of STORY_SHAPES) {
      const path = shapePath(shape, 40, 240, 10, 210);
      const pairs = [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])]);
      const ends = pairs.filter((_, at) => at % 3 === 0);
      shape.points.forEach(([t, v], at) => {
        expect(ends[at][0]).toBeCloseTo(40 + t * 200, 1);
        expect(ends[at][1]).toBeCloseTo(110 - v * 100, 1);
      });
      expect(ends).toHaveLength(shape.points.length);
      const [low, high] = [Math.min(...ends.map(([, y]) => y)), Math.max(...ends.map(([, y]) => y))];
      for (const [, y] of pairs) expect(y >= low && y <= high).toBe(true);
    }
  });
});
