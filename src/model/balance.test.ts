import { describe, expect, it } from "vitest";
import { balanceScenes, castReport, pairOf, povReport } from "./balance";
import { addEntry } from "./bible";
import { actShares, turningPoints } from "./pacing";
import { addAct, addChapter, createEmptyProject, manuscriptOrder } from "./project";
import { structureById, STRUCTURES } from "./structures";
import type { Project } from "./types";

const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");

function book() {
  let { project } = createEmptyProject("Test");
  project = addChapter(project, "The Midpoint").project;
  const mara = addEntry(project, "character", "Mara");
  const tom = addEntry(mara.project, "character", "Tom");
  const ida = addEntry(tom.project, "character", "Ida");
  const [one, two] = manuscriptOrder(ida.project);
  const beats = {
    [one]: [
      { id: "a", text: "", scene: { pov: mara.id, cast: [tom.id] } },
      { id: "b", text: "", scene: { pov: tom.id, cast: [mara.id, tom.id] } },
      { id: "c", text: "" },
    ],
    [two]: [{ id: "d", text: "", scene: { pov: mara.id, cast: ["gone"] } }, { id: "e", text: "", scene: { cast: [ida.id] } }],
  };
  const next: Project = { ...ida.project, chapters: ida.project.chapters.map((chapter) => ({ ...chapter, beats: beats[chapter.id] })) };
  return { project: next, texts: { [one]: `${words(100)}\n\n---\n\n${words(50)}\n\n---\n\n${words(30)}`, [two]: words(50) }, one, two, mara: mara.id, tom: tom.id, ida: ida.id };
}

describe("balance", () => {
  it("shares the book among its points of view, and finds each switch", () => {
    const { project, texts, one, two, mara, tom } = book();
    const report = povReport(balanceScenes(project, texts));
    expect(report.shares.map(({ id, words: count, share, scenes, away }) => ({ id, count, share, scenes, away }))).toEqual([
      { id: mara, count: 150, share: 0.75, scenes: 2, away: 80 },
      { id: tom, count: 50, share: 0.25, scenes: 1, away: 0 },
    ]);
    expect(report.switches.map((item) => [item.at.chapterId, item.from, item.to, item.within])).toEqual([[one, mara, tom, true], [two, tom, mara, false]]);
    expect(report.unset).toEqual({ scenes: 1, words: 30 });
    expect(report.runs.map((run) => [run.pov, run.words])).toEqual([[mara, 100], [tom, 50], [undefined, 30], [mara, 50]]);
  });

  it("counts who is in a scene with whom, once each, planned scenes included", () => {
    const { project, texts, mara, tom, ida } = book();
    const report = castReport(balanceScenes(project, texts));
    expect(pairOf(report, tom, mara)?.scenes).toHaveLength(2);
    expect(pairOf(report, ida, mara)).toBeUndefined();
    expect(report.people.map((person) => [person.id, person.scenes, person.meets])).toEqual([[mara, 3, 1], [tom, 2, 1], [ida, 1, 0]]);
  });
});

describe("pacing", () => {
  it("places turning points by share of the words, and finds the book's own", () => {
    const { project, one, two } = book();
    const turns = turningPoints(structureById("seven-point")!, project, [{ id: one, words: 300 }, { id: two, words: 100 }]);
    expect(turns.map((turn) => [turn.name, turn.index, turn.word])).toEqual([["First Plot Turn", 0, 100], ["First Pinch", 0, 148], ["The Midpoint", 0, 200], ["Second Pinch", 0, 248], ["Second Plot Turn", 1, 300]]);
    expect(turns[2]).toMatchObject({ own: { chapterId: two, at: 75 } });
    expect(turns[4].into).toBe(0);
    expect(turningPoints(structureById("seven-point")!, project, [{ id: one, words: 0 }])).toEqual([]);
  });

  it("every structure's turning points are beats of it, in order", () => {
    for (const structure of STRUCTURES) {
      const beats = structure.acts.flatMap((act) => act.beats.map(([name]) => name));
      const places = structure.turns.map(([name]) => beats.indexOf(name));
      expect(places.every((place, index) => place >= 0 && (!index || place > places[index - 1]))).toBe(true);
      expect(structure.turns.every(([, at], index) => !index || at > structure.turns[index - 1][1])).toBe(true);
    }
  });

  it("measures the acts", () => {
    const { project, one, two } = book();
    const more = addChapter(addAct(project, "Act Two"), "Three").project;
    const three = manuscriptOrder(more).at(-1)!;
    expect(actShares(more, new Map([[one, 10], [two, 10], [three, 60]])).map((act) => [act.words, act.share, act.from])).toEqual([[20, 0.25, 0], [60, 0.75, 25]]);
  });
});
