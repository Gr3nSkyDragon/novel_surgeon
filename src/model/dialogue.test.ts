import { describe, expect, it } from "vitest";
import { addEntry } from "./bible";
import { dialogueReport } from "./dialogue";
import { addChapter, createEmptyProject, manuscriptOrder } from "./project";

const mara = addEntry(createEmptyProject("Test").project, "character", "Mara Holt");
const tom = addEntry(mara.project, "character", "Tom");
const project = addChapter(tom.project, "Two").project;
const [one, two] = manuscriptOrder(project);
const texts = {
  [one]: [
    "“I do not know,” said Mara, “and it is not my concern. Is it?”",
    "“Reckon it’s the river!” Tom shouted. “Reckon we’re done.”",
    "“It is what it is,” said Mara.",
    "The “temporary” sign swung. Mara’s hat was gone.",
  ].join("\n\n"),
  [two]: ["“I reckon so. Don’t you, Mara?” said Tom.", "“Indeed,” said Mara.", "“Who goes there?”"].join("\n\n"),
};

describe("how characters talk", () => {
  const report = dialogueReport(project, texts);
  const [first, second] = report.speakers;

  it("counts a line broken by its tag once, and leaves out words in quotation marks", () => {
    expect([first.id, first.lines, first.words]).toEqual([mara.id, 3, 18]);
    // The last line has no tag: it falls to whoever's turn it is, as a guess.
    expect([second.id, second.lines, second.guessed]).toEqual([tom.id, 3, 1]);
    expect(second.length).toBeCloseTo(16 / 3);
    expect(report.lines).toBe(6);
  });

  it("weighs contractions against the places one would fit", () => {
    // "do not" and "it is not", and "it is what"; the last "it is" couldn't be shorter.
    expect(first.contractions).toBe(0);
    expect(second.contractions).toBe(1);
  });

  it("measures questions and exclamations by the sentence", () => {
    expect(first.questions).toBeCloseTo(1 / 4);
    expect([second.questions, second.exclamations]).toEqual([2 / 5, 1 / 5]);
  });

  it("finds the words that are theirs, and never counts names", () => {
    expect(second.distinctive[0]).toEqual({ word: "reckon", count: 3 });
    expect(second.favorites.map((use) => use.word)).toEqual(["reckon"]);
    expect(first.distinctive).toEqual([]);
  });

  it("can look at one chapter, and has nothing to say about a book without talk", () => {
    expect(dialogueReport(project, texts, [two]).speakers.find((item) => item.id === tom.id)?.lines).toBe(2);
    expect(dialogueReport(project, {})).toEqual({ speakers: [], unknown: 0, lines: 0 });
  });
});
