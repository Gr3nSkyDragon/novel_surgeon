import { describe, expect, it } from "vitest";
import { computeBookStats, filterNorm } from "./stats";

const stats = (...chapters: string[]) => computeBookStats(chapters.map((prose, index) => ({ id: `c${index}`, title: `${index}`, prose, tagId: null })));
const found = (prose: string) => stats(prose).filters.examples.map((hit) => hit.text.slice(hit.from, hit.to));

describe("filter words", () => {
  it("finds them in narration, in past and present tense", () => {
    expect(found("She saw the lamp go out. Mara heard a board creak. He suddenly felt cold.")).toEqual(["saw", "heard", "felt"]);
    expect(found("She sees the lamp. I feel the cold. They could hear the river, and I wonder if it rose.")).toEqual(["sees", "feel", "could hear", "wonder"]);
    expect(found("He observed the gate from the hill.")).toEqual(["observed"]);
    expect(found("She turned and saw the door. He had never noticed it. The house seemed to lean. The road appeared to end.")).toEqual(["saw", "noticed", "seemed", "appeared"]);
  });

  it("leaves dialogue alone, also when a speech runs on", () => {
    expect(found("“I saw him,” she said. “I heard him too.”")).toEqual([]);
    expect(found('"I saw him," Mara said, and she knew it was true.')).toEqual(["knew"]);
    expect(found("“I saw him, and I felt it.\n\n“Then I heard him.” He thought about that.")).toEqual(["thought"]);
  });

  it("is not fooled by nouns, adjectives and other uses", () => {
    expect(found("He put the saw down. A strange thought came. Her felt hat was wet. The thought was gone. It was decided. She went to see it.")).toEqual([]);
    expect(found("They appeared at noon. The noticed change was small. In the spots of light, a known road.")).toEqual([]);
    expect(found("“Cold night,” Mr. Hale observed. That thought had come before. “Late, too,” he slowly observed.")).toEqual([]);
  });

  it("counts by verb, kind and chapter, against narration only", () => {
    const { filters, chapters } = stats("She saw it. She saw that. She could see more. “I saw nothing at all,” he said.", "He knew. He realised it. She realized it too.");
    expect(filters.words.map((row) => [row.word, row.count, row.byChapter])).toEqual([["saw", 3, [3, 0]], ["realized", 2, [0, 2]], ["knew", 1, [0, 1]]]);
    expect(filters.count).toBe(6);
    expect(filters.kinds.find((item) => item.kind === "thought")?.count).toBe(3);
    expect(filters.narrationWords).toBe(21);
    expect(filters.words[0].phrases).toEqual(["she saw", "she could see"]);
    expect(chapters[0].filtersPer1k).toBeCloseTo(3000 / 12, 0);
    expect(filterNorm("saw")).toBeGreaterThan(0.3);
  });

  it("shows the sentence each one is in", () => {
    const [hit] = stats("It rained. Over by the wall, Mara slowly saw what it was. She left.").filters.examples;
    expect(hit.text).toBe("Over by the wall, Mara slowly saw what it was.");
    expect(hit.text.slice(hit.from, hit.to)).toBe("saw");
  });
});

describe("telling emotions", () => {
  const told = (prose: string) => stats(prose).emotions.examples.map((hit) => hit.text.slice(hit.from, hit.to));

  it("finds a feeling named by a verb, in narration", () => {
    expect(told("She was furiously angry. He felt a sudden wave of dread. Mara seemed nervous.")).toEqual(["was furiously angry", "felt a sudden wave of dread", "seemed nervous"]);
    expect(told("They were a little afraid. I feel guilty. He was filled with relief.")).toEqual(["were a little afraid", "feel guilty", "filled with relief"]);
    expect(told("Hal grew bitter. She was bitter about it.")).toEqual(["grew bitter", "was bitter"]);
  });

  it("leaves dialogue, descriptions, tastes, and names alone", () => {
    expect(told("“I was furious,” she said. \"You looked so sad,\" he told her.")).toEqual([]);
    expect(told("The angry sea rose. She gave a nervous laugh. It was an anxious hour. The coffee was bitter. It was bitter. He felt Joy take his hand.")).toEqual([]);
  });

  it("counts each once, by feeling, and apart from the filter words", () => {
    const { filters, emotions, chapters } = stats("She felt angry. He seemed angry. She felt the cold. Fear came.");
    expect(emotions.words.map((row) => [row.word, row.kind, row.count, row.phrases])).toEqual([["angry", "emotion", 2, ["felt angry", "seemed angry"]]]);
    expect(filters.words.map((row) => [row.word, row.count])).toEqual([["felt", 1]]);
    expect(filters.kinds.map((item) => item.kind)).not.toContain("emotion");
    expect(emotions.per1k).toBeCloseTo(2000 / 12, 0);
    expect(chapters[0].filtersPer1k).toBeCloseTo(1000 / 12, 0);
  });
});
