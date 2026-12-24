import { describe, expect, it } from "vitest";
import { createEmptyProject, parseProject } from "./project";
import { cutAt, mergeProject, splitProject } from "./splitChapter";
import { activePass, carryBases, chapterMarks, countMarks, finishPass, keepMarks, marksIn, putBack, setActive, startPass, takeBack, touch, withoutPass, type Mark } from "./revisions";
import type { Project } from "./types";

const said = (marks: Mark[]) => marks.map((mark) => [mark.pass, mark.gone.map((piece) => piece.text).join(""), mark.came]);

/** A book whose one chapter goes through these texts, with a pass begun before each after the first. */
function through(...texts: string[]) {
  const made = createEmptyProject("Book");
  const id = made.project.chapters[0].id;
  let project: Project = made.project;
  texts.slice(1).forEach((text, index) => {
    project = startPass(project, `P${index + 1}`, index);
    project = touch(project, { [id]: texts[index] }, { [id]: text });
  });
  const passes = project.revision!.passes.map((pass) => pass.id);
  return { project, id, texts: { [id]: texts[texts.length - 1] }, passes };
}

describe("what each pass changed", () => {
  it("gives each word to the latest pass that wrote it", () => {
    const { project, id, texts, passes } = through("A cat sat on the old mat.", "A dog sat on the old mat.", "A dog sat on the red mat today.");
    expect(said(chapterMarks(project, texts, id))).toEqual([
      [passes[0], "cat", "dog"],
      [passes[1], "old", "red"],
      [passes[1], "", " today"],
    ]);
  });

  it("does not mark an earlier pass's work twice when a later one rewrites it", () => {
    const { project, id, texts, passes } = through("A cat sat.", "A dog sat.", "A wolf sat.");
    expect(said(chapterMarks(project, texts, id))).toEqual(expect.arrayContaining([[passes[1], "dog", "wolf"], [passes[0], "cat", ""]]));
    expect(chapterMarks(project, texts, id)).toHaveLength(2);
  });

  it("marks whole paragraphs and scene breaks that came or went", () => {
    const marks = marksIn([{ pass: "p", text: "One here.\n\nTwo entirely gone.\n\nThree here." }], "One here.\n\n---\n\nThree here.\n\nFour brand new words.");
    expect(marks.map((mark) => [mark.whole, mark.block, mark.came || mark.gone[0]?.text || "*"])).toEqual([
      ["gone", 1, "Two entirely gone."],
      ["new", 1, "*"],
      ["new", 3, "Four brand new words."],
    ]);
    expect(countMarks(marks)).toEqual({ changes: 3, added: 4, removed: 3 });
  });

  it("marks nothing while no pass is on, and remembers a chapter only once", () => {
    const { project, id } = through("Old.", "New.");
    expect(touch(project, { [id]: "New." }, { [id]: "Newer." }).revision).toBe(project.revision);
    const paused = setActive(project, false);
    expect(activePass(paused)).toBeUndefined();
    expect(touch({ ...paused, revision: { ...paused.revision!, bases: {} } }, { [id]: "a" }, { [id]: "b" }).revision!.bases).toEqual({});
    expect(activePass(setActive(paused, true))?.name).toBe("P1");
  });
});

describe("keeping and putting back", () => {
  it("keeps one change and leaves the others marked", () => {
    const { project, id, texts } = through("A cat sat on the old mat.\n\nLast line.", "A dog sat on the red mat.");
    const marks = chapterMarks(project, texts, id);
    expect(marks).toHaveLength(3);
    const kept = keepMarks(project, id, texts[id], [marks[0]]);
    expect(said(chapterMarks(kept, texts, id)).map((item) => item.slice(1))).toEqual([["old", "red"], ["Last line.", ""]]);
    expect(kept.revision!.bases[id][0].text).toBe("A dog sat on the old mat.\n\nLast line.");
    expect(keepMarks(project, id, texts[id], marks).revision!.bases).toEqual({});
  });

  it("puts one change back, with its bold and italics", () => {
    const before = "She said *never* again.\n\n> A letter.\n\nThe end.";
    const now = "She said always again.\n\nThe very end.";
    const marks = marksIn([{ pass: "p", text: before }], now);
    expect(putBack(now, marks)).toBe(before);
    expect(putBack(now, [marks[0]])).toBe("She said *never* again.\n\nThe very end.");
  });

  it("does not blame a later pass for a change taken back from an earlier one", () => {
    const { project, id, texts, passes } = through("A cat sat on the old mat.", "A dog sat on the old mat.", "A dog sat on the red mat.");
    const first = chapterMarks(project, texts, id).filter((mark) => mark.pass === passes[0]);
    const back = takeBack(project, id, texts[id], first);
    expect(back.text).toBe("A cat sat on the red mat.");
    expect(said(chapterMarks(back.project, { [id]: back.text }, id))).toEqual([[passes[1], "old", "red"]]);
  });

  it("finishes a pass, leaving the other's changes marked", () => {
    const { project, id, texts, passes } = through("A cat sat on the old mat.", "A dog sat on the old mat.", "A dog sat on the red mat.");
    const done = finishPass(project, texts, passes[1]);
    expect(done.revision!.passes.map((pass) => pass.id)).toEqual([passes[0]]);
    expect(said(chapterMarks(done, texts, id))).toEqual([[passes[0], "cat", "dog"]]);
    const undone = withoutPass(project, texts, passes[0]);
    expect(undone.texts).toEqual({ [id]: "A cat sat on the red mat." });
    expect(said(chapterMarks(undone.project, undone.texts, id))).toEqual([[passes[1], "old", "red"]]);
    expect(finishPass(done, texts, passes[0]).revision).toBeUndefined();
  });

  it("holds together over many random edits", () => {
    // A small generator of its own, so that a failure can be repeated.
    let seed = 7;
    const roll = (size: number) => (seed = (seed * 48271) % 2147483647) % size;
    const words = "the a river bell went under cold harbor she he said nothing and waited".split(" ");
    const line = () => Array.from({ length: 3 + roll(9) }, () => (roll(12) === 0 ? `*${words[roll(words.length)]}*` : words[roll(words.length)])).join(" ") + ".";
    const change = (text: string) => {
      const lines = text.split("\n\n");
      for (let count = 1 + roll(4); count > 0; count -= 1) {
        const at = roll(lines.length);
        const kind = roll(4);
        if (kind === 0) lines.splice(at, 0, line());
        else if (kind === 1 && lines.length > 2) lines.splice(at, 1);
        else {
          const parts = lines[at].split(" ");
          parts.splice(roll(parts.length), roll(3), words[roll(words.length)]);
          lines[at] = parts.join(" ");
        }
      }
      return lines.join("\n\n");
    };
    for (let round = 0; round < 150; round += 1) {
      const start = Array.from({ length: 5 }, line).join("\n\n");
      const once = change(start);
      const marks = marksIn([{ pass: "p", text: start }], once);
      expect(putBack(once, marks)).toBe(putBack(start, []));
      const { project, id, texts } = through(start, once, change(once));
      const all = chapterMarks(project, texts, id);
      expect(keepMarks(project, id, texts[id], all).revision!.bases).toEqual({});
    }
  });
});

describe("a chapter that is cut in two, joined, or undone", () => {
  it("shares out what it said before, and joins it again", () => {
    const { project, id, texts } = through("One old line.\n\n---\n\nTwo old line.", "One new line.\n\n---\n\nTwo old line.");
    const { before, parts } = cutAt(texts[id], [1]);
    const split = splitProject(project, id, before, parts);
    const [added] = split.change.added;
    const apart = { [id]: before, [added]: parts[0].prose };
    expect(split.project.revision!.bases).toEqual({ [id]: [{ pass: expect.any(String), text: "One old line." }] });
    const joined = mergeProject(split.project, [id, added], apart, true);
    expect(joined.project.revision!.bases[id][0].text).toBe("One old line.\n\n---\n\nTwo old line.");
  });

  it("keeps the marks of what was typed since when something else is undone", () => {
    const { project, id } = through("Old.", "New.");
    const earlier = { ...project, title: "Before", revision: { ...project.revision!, bases: {} } };
    expect(carryBases(earlier, project, { [id]: "New." }).revision!.bases).toEqual(project.revision!.bases);
    expect(carryBases(earlier, project, { [id]: "Old." }).revision!.bases).toEqual({});
  });

  it("is saved with the book, and a damaged one is dropped", () => {
    const { project } = through("Old.", "New.");
    expect(parseProject(JSON.stringify(project)).revision).toEqual(project.revision);
    expect(parseProject(JSON.stringify({ ...project, revision: { passes: "x" } })).revision).toBeUndefined();
  });
});
