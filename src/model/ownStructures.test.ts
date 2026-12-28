import { describe, expect, it } from "vitest";
import { parseOutline, planFromOutline } from "./outlinePlan";
import { parseStructure, readStructure, structureFile, structureFromBook } from "./ownStructures";
import { chapterTurns, chooseStructure, overlayStructure, pacingStructure, pinTurn, turningPoints } from "./pacing";
import { createEmptyProject, manuscriptOrder, parseProject, renameChapter } from "./project";
import { structureById, structureText } from "./structures";

const outline = `# Beginning
## Chapter 1: The Ferry
Mara crosses.
## Chapter 2: The Bank
# Middle
## Chapter 3: The Letter
## Chapter 4: The Fire
# End
## Chapter 5: The Return
## Chapter 6: The Bank`;
const book = () => {
  const { project, texts } = createEmptyProject("River");
  return planFromOutline(project, texts, parseOutline(outline)).project;
};

describe("a structure of the writer's own", () => {
  it("is made from the book's outline, and lays out another book", () => {
    const made = structureFromBook(book(), () => 0)!;
    expect(made.acts.map((act) => [act.title, act.beats.map(([name]) => name)])).toEqual([
      ["Beginning", ["The Ferry", "The Bank"]],
      ["Middle", ["The Letter", "The Fire"]],
      ["End", ["The Return", "The Bank (2)"]],
    ]);
    expect(made.acts[0].beats[0][1]).toBe("Mara crosses.");
    expect(made.turns).toEqual([["The Letter", 33], ["The Fire", 50], ["The Return", 67]]);
    expect(parseOutline(structureText(made))[1].chapters[0].title).toBe("The Letter");
  });

  it("goes to a file and back, and reads any outline", () => {
    const made = structureFromBook(book(), () => 0)!;
    const back = readStructure(structureFile(made), "x.json")!;
    expect({ ...back, id: made.id }).toEqual(made);
    expect(back.id).not.toBe(made.id);
    expect(readStructure(outline, "my-shape.md")!.name).toBe("my shape");
    expect(readStructure("{nonsense", "x.json")).toBeNull();
    expect(parseStructure({ name: "X", acts: [{ beats: [] }] })).toBeNull();
    expect(parseStructure({ id: "three-act", name: "X", acts: [{ beats: [["A", 3]] }], turns: [["A", 200], ["A", 5]] })).toMatchObject({ group: "Yours", acts: [{ title: "Untitled", beats: [["A", ""]] }], turns: [["A", 5]] });
  });

  it("travels with a book that uses it", () => {
    const made = structureFromBook(book(), () => 0)!;
    const saved = parseProject(JSON.stringify(chooseStructure(book(), made)));
    expect(pacingStructure(saved)).toEqual(made);
    expect(chooseStructure(saved, structureById("three-act")).ownStructure).toBeUndefined();
  });
});

describe("turning points on chapters", () => {
  const three = structureById("three-act")!;
  const lengths = (project: ReturnType<typeof book>) => manuscriptOrder(project).map((id) => ({ id, words: 100 }));

  it("stay where they are pinned when the chapter is renamed", () => {
    let project = book();
    const [, , , fire] = manuscriptOrder(project);
    project = renameChapter(pinTurn(project, three.id, "The Midpoint", { chapterId: fire }), fire, "Ashes");
    const turn = turningPoints(three, parseProject(JSON.stringify(project)), lengths(project)).find((item) => item.name === "The Midpoint")!;
    expect(turn.own).toMatchObject({ chapterId: fire, index: 3, at: 50, pinned: true });
    expect(turningPoints(three, pinTurn(project, three.id, "The Midpoint", null), lengths(project)).every((item) => !item.own)).toBe(true);
  });

  it("follow a scene, also to another chapter", () => {
    let project = book();
    const [first, second] = manuscriptOrder(project);
    project = { ...project, chapters: project.chapters.map((chapter) => (chapter.id === second ? { ...chapter, beats: [{ id: "a", text: "" }, { id: "b", text: "" }] } : chapter)) };
    project = pinTurn(project, three.id, "The Climax", { chapterId: first, beatId: "b" });
    const climax = () => turningPoints(three, project, lengths(project), () => 0.25).find((item) => item.name === "The Climax")!.own!;
    expect(climax()).toMatchObject({ chapterId: second, beatId: "b", index: 1, into: 0.25 });
    expect(chapterTurns({ ...project, pacing: three.id }).get(second)).toEqual(["The Climax"]);
  });

  it("are laid over the chapters there are, and leave placed ones alone", () => {
    const project = book();
    const ids = manuscriptOrder(project);
    const laid = overlayStructure(pinTurn(project, three.id, "The Climax", { chapterId: ids[0] }), three, () => 0);
    expect(manuscriptOrder(laid)).toEqual(ids);
    expect(laid.pacing).toBe(three.id);
    expect(Object.keys(laid.turnPins![three.id])).toHaveLength(three.turns.length);
    expect(laid.turnPins![three.id]["The Climax"].chapterId).toBe(ids[0]);
    expect(laid.turnPins![three.id]["The Midpoint"].chapterId).toBe(ids[3]);
  });
});
