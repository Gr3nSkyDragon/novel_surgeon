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
    expect(stats.filters.words.find((row) => row.word === "felt")?.count).toBe(3);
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

  it("keeps names out of the word echoes, and flags them only when they crowd", () => {
    const scene = [
      "Then Mara crossed the lantern room toward Mara’s own desk while the lantern smoked.",
      // Roughly twenty words between one Tobias and the next: normal for a scene.
      "At the far wall Tobias waited. He had been there since the bells rang and the long rain began to fall over the roofs outside, and then Tobias spoke.",
      "“Hello,” he said. She said, “Hello yourself.”",
      "They met Sam. Sam nodded.",
      "The rose bloomed beside another rose, and a rose fell.",
    ].join("\n\n");
    const { echoes } = computeBookStats([{ id: "a", title: "One", prose: scene, tagId: null }]);
    const words = echoes.top.map((row) => row.word);
    expect(words).toEqual(expect.arrayContaining(["lantern", "rose", "hello"]));
    expect(words).not.toEqual(expect.arrayContaining(["mara"]));
    expect(words).not.toContain("mara's");
    expect(words).not.toContain("tobias");
    const names = echoes.names.top.map((row) => row.word);
    expect(names).toContain("Mara");
    expect(names).toContain("Sam");
    expect(names).not.toContain("Tobias");
    expect(names).not.toContain("Hello");
  });

  it("tells a character named Rose from the verb", () => {
    const filler = "The sun rose over the hill. Later the smoke rose too, and then the birds rose from the marsh.";
    const prose = [filler, "He saw Rose. They asked Rose twice. Nobody answered Rose at all.", "Rose waited. Rose left."].join("\n\n");
    const { echoes } = computeBookStats([{ id: "a", title: "One", prose, tagId: null }]);
    expect(echoes.top.find((row) => row.word === "rose")?.count).toBe(2);
    expect(echoes.names.top.find((row) => row.word === "Rose")?.count).toBeGreaterThanOrEqual(3);
  });

  it("estimates syllables", () => {
    expect(syllables("river")).toBe(2);
    expect(syllables("the")).toBe(1);
    expect(syllables("wonderful")).toBe(3);
  });

  it("lists the words used exactly once, A to Z, with their chapters", () => {
    const { unique } = computeBookStats([
      { id: "a", title: "One", prose: "The fox ran. The fox hid in 1999.", tagId: null },
      { id: "b", title: "Two", prose: "Zebras saw the fox by Mara.", tagId: null },
    ]);
    expect(unique.words.map((item) => item.word)).toEqual(["by", "hid", "in", "Mara", "ran", "saw", "zebras"]);
    expect(unique.words.find((item) => item.word === "hid")?.chapter).toBe(0);
    expect(unique.words.find((item) => item.word === "saw")?.chapter).toBe(1);
    expect(unique.vocabulary).toBeGreaterThan(unique.words.length);
  });
});
