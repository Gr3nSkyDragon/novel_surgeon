import { describe, expect, it } from "vitest";
import { addBeat, addChapter, createEmptyProject, cutChapter, manuscriptOrder, parseProject, placeInReading, setChapterColor } from "./project";
import {
  addEvent,
  addLine,
  isMoment,
  lineStops,
  setMoment,
  setStop,
  chapterLines,
  chapterPlaces,
  lineCellCount,
  linesFromTags,
  moveLine,
  placeInStory,
  plotting,
  removeEvent,
  removeLine,
  resetStoryOrder,
  setCell,
  setLabel,
  setWhen,
  storyOrder,
  updateEvent,
} from "./plotting";
import { setScene } from "./scenes";
import { customLabels, readTimeLabel } from "./timeLabels";
import type { Project } from "./types";

function book(chapters = 4): Project {
  let { project } = createEmptyProject("Plots");
  for (let index = 1; index < chapters; index += 1) project = addChapter(project).project;
  return project;
}

describe("plot grid", () => {
  it("adds plotlines in turn, each with its own color", () => {
    const first = addLine(book(), "Mystery");
    const second = addLine(first.project, "Romance");
    const { lines } = plotting(second.project);
    expect(lines.map((line) => line.name)).toEqual(["Mystery", "Romance"]);
    expect(lines[0].hex).not.toBe(lines[1].hex);
  });

  it("keeps what a chapter says for each plotline, and forgets a cell emptied", () => {
    const start = book();
    const [one, two] = manuscriptOrder(start);
    const { project: lined, id } = addLine(start, "Mystery");
    let project = setCell(lined, one, id, "The body in the river");
    project = setCell(project, two, id, "A second letter");
    expect(chapterLines(project, one).map((line) => line.name)).toEqual(["Mystery"]);
    expect(lineCellCount(project, id)).toBe(2);
    project = setCell(project, two, id, "");
    expect(lineCellCount(project, id)).toBe(1);
    expect(Object.keys(plotting(project).cells)).toHaveLength(1);
  });

  it("removes a plotline with its cells, and leaves its events without one", () => {
    const start = book();
    const [one] = manuscriptOrder(start);
    const { project: lined, id } = addLine(start, "Mystery");
    const { project: withEvent, id: eventId } = addEvent(setCell(lined, one, id, "Clue"), { title: "The theft", lineId: id });
    const project = removeLine(withEvent, id);
    expect(plotting(project).lines).toEqual([]);
    expect(plotting(project).cells).toEqual({});
    expect(plotting(project).events.find((event) => event.id === eventId)?.lineId).toBeUndefined();
  });

  it("moves plotlines left and right, and no further than the ends", () => {
    const first = addLine(book(), "A");
    const second = addLine(first.project, "B");
    const moved = moveLine(second.project, second.id, -1);
    expect(plotting(moved).lines.map((line) => line.name)).toEqual(["B", "A"]);
    expect(moveLine(moved, second.id, -1)).toEqual(moved);
  });

  it("makes a plotline for each tag the chapters carry, once", () => {
    const start = book();
    expect(linesFromTags(start)).toBe(start);
    const [one, two, three] = manuscriptOrder(start);
    const [mystery, romance] = start.colorTags;
    const tagged = setChapterColor(setChapterColor(setChapterColor(start, one, mystery.id), two, romance.id), three, mystery.id);
    const project = linesFromTags(tagged);
    expect(plotting(project).lines.map((line) => [line.name, line.hex])).toEqual([
      [mystery.name, mystery.hex],
      [romance.name, romance.hex],
    ]);
    expect(linesFromTags(project)).toBe(project);
  });
});

describe("timeline", () => {
  it("reads in story order as in reading order until the writer moves something", () => {
    const project = book();
    expect(storyOrder(project)).toEqual(manuscriptOrder(project));
    for (const place of chapterPlaces(project).values()) expect(place.happens).toBe(place.read);
  });

  it("moves a chapter earlier in the story without changing the manuscript", () => {
    const start = book();
    const reading = manuscriptOrder(start);
    const project = placeInStory(start, reading[3], 0);
    expect(storyOrder(project)).toEqual([reading[3], reading[0], reading[1], reading[2]]);
    expect(manuscriptOrder(project)).toEqual(reading);
    expect(chapterPlaces(project).get(reading[3])).toEqual({ read: 4, happens: 1 });
  });

  it("puts a new chapter after the one before it in reading order", () => {
    const start = book(3);
    const reading = manuscriptOrder(start);
    const flashback = placeInStory(start, reading[2], 0);
    const { project } = addChapter(flashback);
    const added = manuscriptOrder(project)[3];
    expect(storyOrder(project)).toEqual([reading[2], added, reading[0], reading[1]]);
  });

  it("leaves a cut chapter off the timeline", () => {
    const start = book();
    const reading = manuscriptOrder(start);
    const project = cutChapter(start, reading[1]);
    expect(storyOrder(project)).not.toContain(reading[1]);
  });

  it("puts backstory first, and keeps events in the order given", () => {
    const start = book(2);
    const reading = manuscriptOrder(start);
    const { project: once, id: war } = addEvent(start, { title: "The war", when: "Twenty years before" });
    const { project, id: birth } = addEvent(once, { title: "Mara is born" }, reading[0]);
    expect(storyOrder(project)).toEqual([war, birth, ...reading]);
    const renamed = updateEvent(project, birth, { title: "Mara is born, in the flood" });
    expect(plotting(renamed).events.find((event) => event.id === birth)?.title).toBe("Mara is born, in the flood");
    expect(storyOrder(removeEvent(renamed, war))).toEqual([birth, ...reading]);
  });

  it("goes back to reading order, keeping the events", () => {
    const start = book(3);
    const reading = manuscriptOrder(start);
    const { project: withEvent, id } = addEvent(placeInStory(start, reading[2], 0), { title: "Before it all" });
    expect(storyOrder(resetStoryOrder(withEvent))).toEqual([id, ...reading]);
  });

  it("keeps when each chapter happens, and forgets it when emptied", () => {
    const start = book(1);
    const [one] = manuscriptOrder(start);
    const project = setWhen(start, one, "Day 3, dawn");
    expect(plotting(project).when[one]).toBe("Day 3, dawn");
    expect(plotting(setWhen(project, one, "")).when).toEqual({});
  });
});

describe("time labels", () => {
  it("knows its own however they are typed, and keeps the writer's as they are", () => {
    expect(["Flash forward", " FLASHBACK ", "dream", "Letter  home", "", 4].map(readTimeLabel)).toEqual(["flash-forward", "flashback", "dream", "Letter home", undefined, undefined]);
  });

  it("puts one on a chapter or a scene, reads them back, and leaves nothing when taken off", () => {
    const start = book(2);
    const [one, two] = manuscriptOrder(start);
    let project = setLabel(setLabel(start, one, "flashback"), two, "Letter home");
    project = addBeat(project, one);
    const beat = project.chapters.find((chapter) => chapter.id === one)!.beats[0].id;
    project = setScene(project, one, beat, { label: "Vision" });
    const back = parseProject(JSON.stringify(project));
    expect(back.plotting!.labels).toEqual({ [one]: "flashback", [two]: "Letter home" });
    expect(back.chapters.find((chapter) => chapter.id === one)!.beats[0].scene).toEqual({ label: "Vision" });
    expect(customLabels(back)).toEqual(["Letter home", "Vision"]);
    expect(plotting(setLabel(setLabel(project, one, undefined), two, undefined))).not.toHaveProperty("labels");
  });
});

describe("saving", () => {
  it("comes back the same from project.json, without what no longer belongs", () => {
    const start = book(2);
    const [one, two] = manuscriptOrder(start);
    const { project: lined, id } = addLine(start, "Mystery");
    let project = setCell(lined, one, id, "Clue");
    project = setWhen(project, two, "That night");
    project = addEvent(project, { title: "The war", lineId: id }).project;
    project = placeInStory(project, two, 0);
    const back = parseProject(JSON.stringify(project));
    expect(back.plotting).toEqual(project.plotting);

    const stale = { ...project, plotting: { ...project.plotting!, cells: { ...project.plotting!.cells, [`gone|${id}`]: "Lost", [`${one}|gone`]: "Lost" }, when: { ...project.plotting!.when, gone: "Never" } } };
    expect(parseProject(JSON.stringify(stale)).plotting).toEqual(project.plotting);
  });

  it("leaves a book that never used them as it was", () => {
    expect(parseProject(JSON.stringify(book())).plotting).toBeUndefined();
    expect(parseProject(JSON.stringify({ ...book(), plotting: "nonsense" })).plotting).toBeUndefined();
  });
});

describe("stops on the Plotlines map", () => {
  it("puts a chapter on a plotline without words, counts written cells as stops, and takes both off", () => {
    let project = createEmptyProject("Stops").project;
    for (const title of ["Two", "Three"]) project = addChapter(project, title).project;
    const [one, two, three] = project.chapters.map((chapter) => chapter.id);
    const added = addLine(project, "Mystery");
    project = added.project;
    const line = added.id;
    project = setStop(project, three, line, true);
    project = setCell(project, one, line, "The body in the weir.");
    expect(lineStops(project, line)).toEqual([one, three]);
    expect(chapterLines(project, two)).toEqual([]);
    project = setMoment(project, two, line, true);
    expect(lineStops(project, line)).toEqual([one, two, three]);
    expect(isMoment(plotting(project), two, line)).toBe(true);

    const loaded = parseProject(JSON.stringify(project));
    expect(lineStops(loaded, line)).toEqual([one, two, three]);
    expect(isMoment(plotting(loaded), two, line)).toBe(true);

    project = setStop(setStop(project, one, line, false), two, line, false);
    expect(lineStops(project, line)).toEqual([three]);
    expect(plotting(project).cells).toEqual({});
    expect(plotting(project).moments).toBeUndefined();
    expect(plotting(removeLine(project, line)).stops).toBeUndefined();
  });
});

describe("moving chapters in reading order", () => {
  const four = () => {
    let project = createEmptyProject("Book").project;
    for (const title of ["A", "B", "C", "D"]) project = addChapter(project, title).project;
    return project;
  };
  const titles = (project: Project) => manuscriptOrder(project).map((id) => project.chapters.find((chapter) => chapter.id === id)!.title);
  it("takes the place of the chapter there, later or earlier", () => {
    const project = four();
    const [, a, , , d] = manuscriptOrder(project);
    expect(titles(project)).toEqual(["Chapter One", "A", "B", "C", "D"]);
    expect(titles(placeInReading(project, a, 3))).toEqual(["Chapter One", "B", "C", "A", "D"]);
    expect(titles(placeInReading(project, d, 0))).toEqual(["D", "Chapter One", "A", "B", "C"]);
    expect(placeInReading(project, a, 1)).toBe(project);
  });
});
