import { describe, expect, it } from "vitest";
import { computeBookStats, syllables } from "./stats";

const PROSE = `Mara just stood there. She just looked at the river, and the river just looked back.

"Come home," Julian said softly. "Please," he whispered.

She felt the cold. She felt the wind. She felt the letter in her pocket. The letter was taken by the wind.

---

Suddenly the bridge was gone. The bridge had been there a moment ago.`;

describe("book statistics", () => {
  const stats = computeBookStats([
    { id: "a", title: "One", prose: PROSE, tagId: "red" },
    { id: "b", title: "Two", prose: "Julian walked. Julian waited. Julian left before dawn.", tagId: null },
  ]);

  it("counts words, sentences and dialogue", () => {
    expect(stats.totals.words).toBeGreaterThan(60);
    expect(stats.totals.sentences).toBeGreaterThanOrEqual(12);
    expect(stats.totals.dialoguePct).toBeGreaterThan(0);
    expect(stats.chapters.map((chapter) => chapter.id)).toEqual(["a", "b"]);
  });

  it("finds crutch words, filter words and passive voice", () => {
    const just = stats.crutch.find((row) => row.word === "just");
    expect(just?.count).toBe(3);
    expect(just?.byChapter).toEqual([3, 0]);
    expect(stats.crutch.some((row) => row.word === "felt")).toBe(true);
    expect(stats.passive.count).toBeGreaterThanOrEqual(1);
    expect(stats.passive.examples[0].text).toMatch(/was taken/);
  });

  it("spots names, starters, echoes and dialogue tags", () => {
    expect(stats.names.map((row) => row.word)).toContain("Julian");
    expect(stats.starterRuns.some((run) => run.word === "She" || run.word === "Julian")).toBe(true);
    expect(stats.echoes.top.some((row) => row.word === "river" || row.word === "letter" || row.word === "bridge")).toBe(true);
    expect(stats.dialogue.tags).toBe(2);
    expect(stats.dialogue.adverbTags.length).toBe(1);
  });

  it("estimates syllables", () => {
    expect(syllables("river")).toBe(2);
    expect(syllables("the")).toBe(1);
    expect(syllables("wonderful")).toBe(3);
  });
});
