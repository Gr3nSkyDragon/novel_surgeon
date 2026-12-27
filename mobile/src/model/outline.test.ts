import { describe, expect, it } from "vitest";
import { parseOutline } from "../../../src/model/outlinePlan";
import { addPoint, choices, mark, newPoint, numbering, placePoints, pressBackspace, pressEnter, reorder, settle, shift, toMarkdown, toNumbered, type Point, type Step } from "./outline";

const make = (...rows: [number, string][]): Point[] => rows.map(([depth, text]) => ({ id: text, text, depth }));
const show = (points: Point[]) => points.map((point) => `${numbering(points).get(point.id)!.path} ${point.text}`.trim());

/** Press Enter `times` at the end of a point. */
function enter(points: Point[], id: string, times: number): Step {
  let step: Step = { points, focus: id, caret: 0, pending: null };
  for (let press = 0; press < times; press += 1) {
    const text = step.points.find((point) => point.id === step.focus)!.text;
    step = pressEnter(step.points, step.focus, text, "", step.pending);
  }
  return step;
}
const landed = (step: Step) => numbering(step.points).get(step.focus)!.path;

describe("Enter", () => {
  const deep = make([0, "A"], [1, "B"], [2, "C"], [3, "D"]);

  it("goes same level, sub level, then up one level more with each press", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((times) => landed(enter(deep, "D", times)))).toEqual(["1.a.i.2", "1.a.i.1.a", "1.a.ii", "1.b", "2", "2", "2"]);
  });

  it("makes a new top-level point with three from a sub level or the top", () => {
    expect(landed(enter(deep.slice(0, 2), "B", 3))).toBe("2");
    expect(landed(enter(deep.slice(0, 1), "A", 3))).toBe("2");
  });

  it("only ever adds one point", () => {
    expect(enter(deep, "D", 5).points).toHaveLength(5);
  });

  it("never takes another point's sub-points", () => {
    const points = make([0, "A"], [1, "B"], [2, "C"], [1, "D"], [0, "E"]);
    expect(show(enter(points, "B", 1).points)).toEqual(["1 A", "1.a B", "1.a.i C", "1.b", "1.c D", "2 E"]);
    expect(show(enter(points, "B", 2).points)).toEqual(["1 A", "1.a B", "1.a.i C", "1.a.ii", "1.b D", "2 E"]);
    expect(show(enter(points, "B", 3).points)).toEqual(["1 A", "1.a B", "1.a.i C", "1.b D", "2", "3 E"]);
  });

  it("splits a point, and still climbs with the words it carried", () => {
    const once = pressEnter(make([0, "A"], [1, "one two"]), "one two", "one ", "two", null);
    expect(show(once.points)).toEqual(["1 A", "1.a one", "1.b two"]);
    let step = once;
    for (let press = 0; press < 2; press += 1) step = pressEnter(step.points, step.focus, "", "two", step.pending);
    expect(show(step.points)).toEqual(["1 A", "1.a one", "2 two"]);
  });

  it("carries on from an empty point the writer comes back to", () => {
    const step = enter(make([0, "A"], [1, "B"]), "B", 2);
    expect(landed(pressEnter(step.points, step.focus, "", "", null))).toBe("2");
  });

  it("leaves an empty outline alone", () => {
    const only = newPoint();
    expect(pressEnter([only], only.id, "", "", null).points).toEqual([only]);
  });
});

describe("Backspace", () => {
  it("takes presses back one at a time, then the point", () => {
    const start = make([0, "A"], [1, "B"]);
    let step = enter(start, "B", 3);
    const seen: string[] = [];
    while (step.focus !== "B") {
      seen.push(landed(step));
      step = pressBackspace(step.points, step.focus, step.pending)!;
    }
    expect(seen).toEqual(["2", "1.a.i", "1.b"]);
    expect(step.points).toEqual(start);
    expect(step.caret).toBe(1);
  });
});

describe("the outline", () => {
  it("offers each level with the number it would get", () => {
    const points = make([0, "A"], [1, "B"], [2, "C"]);
    expect(choices(points, "C", null)).toEqual([
      { presses: 2, path: "1.a.i.1" },
      { presses: 1, path: "1.a.ii" },
      { presses: 3, path: "1.b" },
      { presses: 4, path: "2" },
    ]);
  });

  it("moves whole branches", () => {
    const points = make([0, "A"], [1, "B"], [0, "C"], [1, "D"]);
    expect(show(reorder(points, "C", -1))).toEqual(["1 C", "1.a D", "2 A", "2.a B"]);
    expect(show(shift(points, "C", 1))).toEqual(["1 A", "1.a B", "1.b C", "1.b.i D"]);
    expect(shift(points, "B", 1)).toBe(points);
  });

  it("moves a first or last point on into the parent beside it", () => {
    const points = make([0, "A"], [1, "B"], [2, "deep"], [0, "C"], [1, "D"], [2, "E"]);
    const up = reorder(points, "D", -1);
    expect(show(up)).toEqual(["1 A", "1.a B", "1.a.i deep", "1.b D", "1.b.i E", "2 C"]);
    expect(reorder(up, "D", 1)).toEqual(points);
    expect(show(reorder(points, "B", 1))).toEqual(["1 A", "2 C", "2.a B", "2.a.i deep", "2.b D", "2.b.i E"]);
    expect(show(reorder(points, "E", -1))).toEqual(["1 A", "1.a B", "1.a.i deep", "1.a.ii E", "2 C", "2.a D"]);
    expect(reorder(points, "B", -1)).toBe(points);
    expect(reorder(points, "D", 1)).toBe(points);
    for (const { id } of points) for (const by of [1, -1] as const) expect(settle(reorder(points, id, by))).toEqual(reorder(points, id, by));
  });

  it("adds and moves blank points like any other", () => {
    let points = make([0, "A"], [1, "B"], [2, "C"]);
    const added = addPoint(points, "B");
    expect(show(added.points)).toEqual(["1 A", "1.a B", "1.a.i C", "1.b"]);
    points = addPoint(added.points, added.focus).points;
    expect(show(points)).toEqual(["1 A", "1.a B", "1.a.i C", "1.b", "1.c"]);
    expect(show(reorder(points, added.focus, -1))).toEqual(["1 A", "1.a", "1.b B", "1.b.i C", "1.c"]);
    expect(show(shift(points, added.focus, -1))).toEqual(["1 A", "1.a B", "1.a.i C", "2", "2.a"]);
    expect(show(shift(points, added.focus, 1))).toEqual(["1 A", "1.a B", "1.a.i C", "1.a.ii", "1.b"]);
  });

  it("counts past z and closes gaps", () => {
    expect([mark(26, 1), mark(27, 1), mark(9, 2)]).toEqual(["z", "aa", "ix"]);
    expect(settle(make([0, "A"], [2, "B"])).map((point) => point.depth)).toEqual([0, 1]);
  });

  it("reads back in the desktop's outline importer as acts, chapters and beats", () => {
    const points = make([0, "The Crossing"], [1, "The Ferry"], [2, "Mara pays twice"], [2, "The bell rings"], [1, "The Storm"], [0, "The Island"], [1, "Landfall"]);
    expect(parseOutline(toMarkdown(points))).toEqual([
      { title: "The Crossing", chapters: [{ title: "The Ferry", synopsis: "", beats: ["Mara pays twice", "The bell rings"] }, { title: "The Storm", synopsis: "", beats: [] }] },
      { title: "The Island", chapters: [{ title: "Landfall", synopsis: "", beats: [] }] },
    ]);
    expect(toNumbered(points).split("\n")[2]).toBe("        i. Mara pays twice");
  });
});

it("puts a list from a page after the point it was asked at, or in place of a blank one", () => {
  const list = [{ text: "x", depth: 0 }, { text: "y", depth: 1 }];
  expect(show(placePoints([newPoint()], null, list).points)).toEqual(["1 x", "1.a y"]);
  expect(show(placePoints(make([0, "a"], [1, "b"], [0, "c"]), "a", list).points)).toEqual(["1 a", "1.a b", "2 x", "2.a y", "3 c"]);
  expect(show(placePoints(make([0, "a"], [1, "b"], [0, "c"]), "b", list).points)).toEqual(["1 a", "1.a b", "1.b x", "1.b.i y", "2 c"]);
});
