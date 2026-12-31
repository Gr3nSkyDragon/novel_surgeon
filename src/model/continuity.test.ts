import { describe, expect, it } from "vitest";
import { addEntry, updateEntry } from "./bible";
import { storyChecks } from "./continuity";
import { outlineMarkdown, parseOutline, planFromOutline } from "./outlinePlan";
import { addLine, placeInStory, setMoment, setStop, setLabel, setWhen } from "./plotting";
import { addChapter, createEmptyProject, manuscriptOrder } from "./project";
import { addRelation } from "./relations";
import { createSample } from "./sample";
import { setScene } from "./scenes";
import { addSetup, updateSetup } from "./setups";
import { compareMoments, readMoment } from "./storyTime";
import { STRUCTURES, structureText } from "./structures";
import type { Project, SceneDetails } from "./types";

/** A book with one scene in each chapter: s0, s1, s2… */
function book(count = 6) {
  let { project } = createEmptyProject("Test");
  for (let index = 1; index < count; index += 1) project = addChapter(project, `Chapter ${index + 1}`).project;
  const order = manuscriptOrder(project);
  project = { ...project, chapters: project.chapters.map((chapter) => ({ ...chapter, beats: [{ id: `s${order.indexOf(chapter.id)}`, text: "" }] })) };
  const mara = addEntry(project, "character", "Mara");
  const julian = addEntry(mara.project, "character", "Julian");
  const harbor = addEntry(julian.project, "place", "The harbor");
  const house = addEntry(harbor.project, "place", "The house");
  const put = (start: Project, scenes: Record<number, Partial<SceneDetails>>) => Object.entries(scenes).reduce((next, [index, patch]) => setScene(next, order[Number(index)], `s${index}`, patch), start);
  return { project: house.project, order, put, mara: mara.id, julian: julian.id, harbor: harbor.id, house: house.id };
}
const said = (project: Project, texts: Record<string, string> = {}) => storyChecks(project, texts).map((check) => check.text.replace(/\*\*/g, ""));

describe("reading when", () => {
  it("reads days, dates and times, and leaves the rest alone", () => {
    expect(readMoment("Day 3, dawn")).toMatchObject({ day: 3, time: 5, dated: true });
    expect(readMoment("Day three")).toMatchObject({ day: 3 });
    expect(readMoment("12 March 1888, 6:30 pm")).toMatchObject({ year: 1888, month: 3, date: 12, time: 18.5, exact: true });
    expect(readMoment("March 12th")).toMatchObject({ month: 3, date: 12 });
    expect(readMoment("May 1922")).toMatchObject({ year: 1922, month: 5 });
    for (const vague of ["", "later", "that night", "the next morning", "a long winter"]) expect(readMoment(vague)).toBeNull();
  });

  it("only says before or after when it is certain", () => {
    const compare = (a: string, b: string) => Math.sign(compareMoments(readMoment(a)!, readMoment(b)!));
    expect(compare("Day 2", "Day 10")).toBe(-1);
    expect(compare("Day 3, dawn", "Day 3, night")).toBe(-1);
    expect(compare("Day 3", "Day 3, night")).toBe(0);
    expect(compare("1888", "12 March 1890")).toBe(-1);
    expect(compare("28 December", "3 January")).toBe(0);
    expect(compare("Day 3", "12 March")).toBe(0);
  });
});

describe("story checks", () => {
  it("say nothing about a book with nothing wrong, or nothing filled in", () => {
    const { project, put, mara, harbor } = book();
    expect(said(project)).toEqual([]);
    expect(said(put(project, { 0: { pov: mara, place: harbor, when: "Day 1" }, 1: { pov: mara, when: "Day 2, dawn" }, 2: { pov: mara, when: "later", leaves: [mara] } }))).toEqual([]);
    const sample = createSample();
    expect(said(sample.project, sample.texts)).toEqual([]);
  });

  it("find someone back after they leave, unless the Timeline has that chapter earlier", () => {
    const { project, order, put, mara, julian } = book();
    const bad = put(project, { 1: { cast: [mara, julian], leaves: [julian] }, 3: { cast: [julian] } });
    expect(said(bad)).toEqual(["Julian leaves the story in “Chapter 2” but is in a scene after that."]);
    expect(said(placeInStory(bad, order[3], 0))).toEqual([]);
  });

  it("take a flashback label as the reason someone is back, or a date is early", () => {
    const { project, order, put, mara, julian } = book();
    const gone = { 1: { cast: [mara, julian], leaves: [julian] } };
    expect(said(put(project, { ...gone, 3: { cast: [julian], label: "flashback" } }))).toEqual([]);
    expect(said(setLabel(put(project, { ...gone, 3: { cast: [julian] } }), order[3], "dream"))).toEqual([]);
    expect(said(put(project, { ...gone, 3: { cast: [julian], label: "parallel" } }))).toHaveLength(1);
    expect(said(put(project, { 0: { when: "Day 4" }, 1: { when: "Day 2", label: "flashback" }, 2: { when: "Day 5" } }))).toEqual([]);
  });

  it("find one person in two places at once", () => {
    const { project, put, mara, harbor, house } = book();
    expect(said(put(project, { 1: { pov: mara, place: harbor, when: "Day 3, dawn" }, 2: { cast: [mara], place: house, when: "day 3 – dawn" } }))).toEqual(["Mara is in two places at once: The harbor and The house."]);
    // A whole day, or an unanchored night, has room for both.
    expect(said(put(project, { 1: { pov: mara, place: harbor, when: "Day 3" }, 2: { pov: mara, place: house, when: "Day 3" } }))).toEqual([]);
    expect(said(put(project, { 1: { pov: mara, place: harbor, when: "that night" }, 2: { pov: mara, place: house, when: "that night" } }))).toEqual([]);
  });

  it("find dates that run backwards", () => {
    const { project, order, put } = book();
    expect(said(put(project, { 0: { when: "Day 4" }, 1: { when: "Day 2" }, 2: { when: "Day 3" } }))).toEqual(["“Chapter 2” (“Day 2”) comes after “Chapter One” (“Day 4”) on the Timeline."]);
    expect(said(setWhen(setWhen(project, order[0], "1890"), order[1], "1888"))).toHaveLength(1);
  });

  it("find a plotline that drops off, but not one still being written or meant to end", () => {
    const { project, order } = book(8);
    const line = addLine(project, "The heist");
    const planned = setStop(setStop(line.project, order[0], line.id, true), order[2], line.id, true);
    expect(said(planned, { [order[2]]: "Words." })).toEqual([]);
    const written = Object.fromEntries(order.map((id) => [id, "Words."]));
    expect(said(planned, written)).toEqual(["The plotline The heist drops off after “Chapter 3” and doesn’t come back."]);
    expect(said(setMoment(planned, order[2], line.id, true), written)).toEqual([]);
  });

  it("find a main character who vanishes, but not the narrator or someone who left", () => {
    const { project, order, put, mara } = book(8);
    const main = updateEntry(project, mara, { tier: "main" });
    const texts = Object.fromEntries(order.map((id, index) => [id, index < 3 ? "Mara ran." : "Rain."]));
    expect(said(main, texts)).toEqual(["Mara is a main character but isn’t seen or named after “Chapter 3”."]);
    expect(said(updateEntry(main, mara, { role: "Narrator" }), texts)).toEqual([]);
    expect(said(put(main, { 2: { leaves: [mara] } }), texts)).toEqual([]);
  });

  it("find a twist with no clue before it", () => {
    const { project, put } = book();
    const planned = put(project, { 0: {}, 1: {}, 2: {} });
    const twist = addSetup(planned, "s1", "He did it");
    const lone = updateSetup(twist.project, twist.id, { kind: "twist" });
    expect(said(lone)).toEqual(["The twist “He did it” has no clue before it."]);
    const clue = (at: string) => {
      const added = addSetup(lone, at, "Mud");
      return updateSetup(updateSetup(added.project, added.id, { kind: "clue" }), added.id, { twist: twist.id });
    };
    expect(said(clue("s0"))).toEqual([]);
    expect(said(clue("s1"))).toEqual(["The twist “He did it” has no clue before it."]);
    expect(said(clue("s2"))).toContain("The twist “He did it” has no clue before it.");
  });

  it("find three scenes in a row that only follow on", () => {
    const { project, put } = book(5);
    const then = { link: "then" as const };
    expect(said(put(project, { 1: then, 2: then, 3: { link: "so" }, 4: then }))).toEqual([]);
    expect(said(put(project, { 1: then, 2: then, 3: then, 4: { link: "but" } }))).toEqual(["3 scenes in a row follow with “And then”."]);
  });

  it("find rivals who never meet, and setups without a payoff", () => {
    const { project, put, mara, julian } = book();
    const rivals = addRelation(project, mara, julian, "enemy").project;
    expect(said(put(rivals, { 0: { pov: mara }, 1: { pov: julian }, 2: { pov: mara }, 3: { pov: julian }, 4: { pov: mara }, 5: { pov: julian } }))).toEqual(["Mara and Julian never share a scene."]);
    const one = addSetup(project, "s0", "The gun").project;
    expect(said(one)).toEqual(["“The gun” is set up but not paid off yet."]);
    expect(said(addSetup(one, "s1", "The letter").project)).toEqual(["2 setups are not paid off yet."]);
  });
});

describe("story structures", () => {
  it.each(STRUCTURES.map((structure) => [structure.name, structure] as const))("%s reads back whole and lays out a new book", (_, structure) => {
    const { project, texts } = createEmptyProject("New");
    const outline = parseOutline(structureText(structure), "New");
    expect(outline.map((act) => [act.title, act.chapters.map((chapter) => [chapter.title, chapter.synopsis])])).toEqual(structure.acts.map((act) => [act.title, act.beats]));
    const plan = planFromOutline(project, texts, outline, "idea");
    // Each beat is a chapter, and its scenes are left to the writer.
    expect(plan.project.chapters.filter((chapter) => chapter.synopsis)).toHaveLength(structure.acts.flatMap((act) => act.beats).length);
    expect(plan.project.chapters.flatMap((chapter) => chapter.beats)).toEqual([]);
    expect(plan.cut).toEqual([]);
  });

  it("added after a book that is under way cuts none of it", () => {
    const { project, texts } = createSample();
    for (const structure of STRUCTURES) {
      const plan = planFromOutline(project, texts, parseOutline(`${outlineMarkdown(project)}\n${structureText(structure)}`, project.title), "idea");
      expect(plan.cut).toEqual([]);
      expect(plan.dropped).toEqual([]);
      for (const chapter of project.chapters.filter((item) => manuscriptOrder(project).includes(item.id))) expect(plan.project.chapters.find((item) => item.id === chapter.id)?.beats).toEqual(chapter.beats);
    }
  });
});
