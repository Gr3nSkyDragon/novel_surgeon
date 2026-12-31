import { expect, it } from "vitest";
import { parseBible, setOverview } from "./bible";
import { pinTurn, turningPoints, turnRooms } from "./pacing";
import { parseProject } from "./project";
import { createSample } from "./sample";
import { answerStructure, chaptersToCheck } from "./structuralPass";
import type { Project } from "./types";

const { project } = createSample();
const [one, two] = project.chapters;

it("keeps what is ticked and noted, and nothing of an empty answer", () => {
  const done = answerStructure(answerStructure(project, "filler", { done: true }), "links", { note: "The ferry" });
  expect(parseProject(JSON.stringify(done)).structure).toEqual({ filler: { done: true }, links: { note: "The ferry" } });
  expect(answerStructure(answerStructure(project, "filler", { done: true }), "filler", { done: false }).structure).toBeUndefined();
});

it("names the chapters worth starting with", () => {
  const linked: Project = { ...project, chapters: project.chapters.map((chapter) => (chapter === two ? { ...chapter, beats: [{ id: "x", text: "", scene: { link: "then" } }] as never } : chapter)) };
  expect(chaptersToCheck(linked, "links")).toEqual([two.id]);
  expect(chaptersToCheck(project, "themes")).toEqual([]);
  const themed: Project = { ...project, bible: { overview: {}, entries: [], themes: [{ id: "t", statement: "", shows: "", chapterIds: [one.id] }] } };
  expect(chaptersToCheck(themed, "themes")).not.toContain(one.id);
  expect(chaptersToCheck(themed, "themes")).toContain(two.id);
});

it("measures a pinned turning point against the usual scene or chapter", () => {
  const structure = { id: "s", name: "S", turns: [["Turn", 50]] } as never;
  const book = { ...project, chapters: [{ ...one, beats: [{ id: "a", text: "" }, { id: "b", text: "" }] }, { ...two, beats: [{ id: "c", text: "" }] }] } as Project;
  const chapters = [{ id: one.id, words: 1000 }, { id: two.id, words: 3000 }];
  const at = (_: string, scene: number) => (scene ? 0.9 : 0);
  const rooms = (pin: { chapterId: string; beatId?: string }) => {
    const pinned = pinTurn(book, "s", "Turn", pin);
    return turnRooms(turningPoints(structure, pinned, chapters, at), pinned, chapters, at).get("Turn");
  };
  expect(rooms({ chapterId: one.id, beatId: "b" })).toEqual({ of: "scene", words: 100, usual: 900, short: true });
  expect(rooms({ chapterId: two.id })).toEqual({ of: "chapter", words: 3000, usual: 3000, short: false });
  expect(turnRooms(turningPoints(structure, book, chapters, at), book, chapters, at).size).toBe(0);
});

it("keeps the shape and the layers of conflict", () => {
  const next = setOverview(setOverview(project, "shape", "A deadline"), "internal", "Guilt");
  expect(parseBible(next.bible, [])!.overview).toMatchObject({ shape: "A deadline", internal: "Guilt" });
});
