import { describe, expect, it } from "vitest";
import { compareProse, putBackRows, diffList, type Comparison } from "./compare";

const side = ({ rows }: Comparison, without: "gone" | "new") =>
  rows
    .filter((row) => row.op !== without)
    .map((row) => (row.type === "scene" ? "---" : row.pieces.filter((piece) => piece.op !== without).map((piece) => piece.text).join("")))
    .join("\n\n");

describe("comparing two versions of a chapter", () => {
  it("shows the words that went and the words that came", () => {
    const { rows, added, removed } = compareProse("The river was cold and grey.", "The river was warm and grey.");
    expect(rows).toHaveLength(1);
    expect(rows[0].op).toBe("changed");
    expect(rows[0].pieces.map(({ op, text }) => [op, text])).toEqual([
      ["same", "The river was "],
      ["gone", "cold"],
      ["new", "warm"],
      ["same", " and grey."],
    ]);
    expect([added, removed]).toEqual([1, 1]);
  });

  it("keeps a rewritten phrase together", () => {
    const { rows } = compareProse("She walked slowly home at dusk.", "She ran quickly home at dusk.");
    expect(rows[0].pieces.map(({ op, text }) => [op, text])).toEqual([
      ["same", "She "],
      ["gone", "walked slowly"],
      ["new", "ran quickly"],
      ["same", " home at dusk."],
    ]);
  });

  it("lines a rewritten paragraph up with what it was, past ones added and taken out", () => {
    const before = "Mara stood on the bank.\n\nThe letter was very short.\n\n---\n\nShe went home.";
    const after = "Rain fell on the town all week.\n\nMara stood on the bank.\n\nThe letter was short.\n\nShe went home.";
    const result = compareProse(before, after);
    expect(result.rows.map((row) => row.op)).toEqual(["new", "same", "changed", "gone", "same"]);
    expect(side(result, "new")).toBe(before);
    expect(side(result, "gone")).toBe(after);
    expect([result.added, result.removed]).toEqual([7, 1]);
  });

  it("notices a change of italics alone", () => {
    const { rows } = compareProse("He was sure.", "He was *sure*.");
    expect(rows[0].op).toBe("changed");
    expect(rows[0].pieces.filter((piece) => piece.op === "new")).toEqual([{ op: "new", text: "sure", italic: true }]);
  });

  it("says nothing changed when nothing did, and handles an empty side", () => {
    expect(compareProse("One.\n\nTwo.", "One.\n\nTwo.")).toMatchObject({ added: 0, removed: 0 });
    expect(compareProse("", "One two.")).toMatchObject({ added: 2, removed: 0 });
    expect(compareProse("One two.", "")).toMatchObject({ added: 0, removed: 2 });
  });

  it("gives both versions back whole, whatever the edits", () => {
    const words = ["mara", "river", "letter", "cold", "the", "a", "ran", "home", "dark", "said"];
    let seed = 7;
    const next = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
    const paragraph = () => Array.from({ length: 1 + next(9) }, () => words[next(words.length)]).join(" ");
    for (let round = 0; round < 60; round += 1) {
      const before = Array.from({ length: 1 + next(8) }, paragraph);
      const after = before.flatMap((text) => (next(4) === 0 ? [] : next(3) === 0 ? [text.split(" ").reverse().join(" "), paragraph()] : [text]));
      const result = compareProse(before.join("\n\n"), after.join("\n\n"));
      expect(side(result, "new")).toBe(before.join("\n\n"));
      expect(side(result, "gone")).toBe(after.join("\n\n"));
    }
  });

  it("is quick on a long chapter rewritten throughout", () => {
    const chapter = (word: string) => Array.from({ length: 300 }, (_, at) => `Paragraph ${at} ${word} `.concat(`${word}${at % 7} the river ran on `.repeat(8))).join("\n\n");
    const started = performance.now();
    compareProse(chapter("cold"), chapter("warm"));
    expect(performance.now() - started).toBeLessThan(4000);
  });

  it("walks from one list to the other", () => {
    expect(diffList(["a", "b", "c"], ["a", "c", "d"]).map((step) => step.op)).toEqual(["same", "gone", "same", "new"]);
  });
});

describe("poetry", () => {
  it("compares a poem line by line, and keeps its stanzas", () => {
    const { rows, added, removed } = compareProse("Before.\n\n| The river ran cold\n\n| and slow\n\n|\n\n| to the sea", "Before.\n\n| The river ran dark\n\n| and slow\n\n|\n\n| to the sea");
    expect(rows.map((row) => [row.type, row.op, !!row.stanza])).toEqual([["paragraph", "same", false], ["verse", "changed", false], ["verse", "same", false], ["verse", "same", true]]);
    expect([added, removed]).toEqual([1, 1]);
  });
});

describe("putting some of it back", () => {
  const before = "One stays.\n\nTwo was here before.\n\nThree went away.\n\nFour stays.";
  const after = "One stays.\n\nTwo was here after.\n\nFour stays.\n\nFive is new.";
  const rows = compareProse(before, after).rows.map((row) => row.op);

  it("takes only the paragraphs asked for", () => {
    expect(rows).toEqual(["same", "changed", "gone", "same", "new"]);
    expect(putBackRows(before, after, [1])).toBe("One stays.\n\nTwo was here before.\n\nFour stays.\n\nFive is new.");
    expect(putBackRows(before, after, [2])).toBe("One stays.\n\nTwo was here after.\n\nThree went away.\n\nFour stays.\n\nFive is new.");
    expect(putBackRows(before, after, [4])).toBe("One stays.\n\nTwo was here after.\n\nFour stays.");
  });

  it("is all of one or the other at the ends", () => {
    expect(putBackRows(before, after, [])).toBe(after);
    expect(putBackRows(before, after, rows.keys())).toBe(before);
  });
});
