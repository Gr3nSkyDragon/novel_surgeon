import { describe, expect, it } from "vitest";
import { lineAppearance, entryAppearance, povCounts } from "./appearances";
import { settleBeats } from "./beats";
import { addEntry, entryById, removeEntry } from "./bible";
import { bookText, entryMentions } from "./bibleMentions";
import { addLine, setCell } from "./plotting";
import { addBeat, addChapter, createEmptyProject, manuscriptOrder, parseProject, showBeat, updateBeat } from "./project";
import { sceneLine, setScene } from "./scenes";
import { cutAt, splitProject } from "./splitChapter";

function book() {
  let { project } = createEmptyProject("The River Road");
  const chapter = project.chapters[0].id;
  const mara = addEntry(project, "character", "Mara");
  const julian = addEntry(mara.project, "character", "Julian");
  const harbor = addEntry(julian.project, "place", "The harbor");
  project = addBeat(addBeat(harbor.project, chapter), chapter);
  const [one, two] = project.chapters[0].beats.map((beat) => beat.id);
  project = updateBeat(updateBeat(project, chapter, one, "She finds the letter"), chapter, two, "She burns it");
  return { project, chapter, one, two, mara: mara.id, julian: julian.id, harbor: harbor.id };
}

describe("scene details", () => {
  it("are kept with the beat, read back, and gone when emptied", () => {
    const { project, chapter, one, mara, julian, harbor } = book();
    const filled = setScene(project, chapter, one, { pov: mara, place: harbor, cast: [mara, julian], when: "Day 3, dawn", status: "draft" });
    expect(sceneLine(filled, filled.chapters[0].beats[0])).toBe("Mara, with Julian · The harbor · Day 3, dawn · Drafted");
    const loaded = parseProject(JSON.stringify(filled));
    expect(loaded.chapters[0].beats).toEqual(filled.chapters[0].beats);
    const emptied = setScene(filled, chapter, one, { pov: undefined, place: undefined, cast: [], when: "", status: undefined });
    expect(emptied.chapters[0].beats[0]).toEqual({ id: one, text: "She finds the letter" });
  });

  it("survive the beat's switch going on and off, and the scene being written", () => {
    const { project, chapter, one, mara } = book();
    let next = setScene(project, chapter, one, { pov: mara });
    next = showBeat(next, chapter, one, true);
    expect(next.chapters[0].beats[0]).toMatchObject({ show: true, scene: { pov: mara } });
    expect(showBeat(next, chapter, one, false).chapters[0].beats[0].scene).toEqual({ pov: mara });
    const settled = settleBeats(next, chapter, "", "Mara found it.");
    expect(settled.chapters[0].beats[0]).toEqual({ id: one, text: "She finds the letter", scene: { pov: mara } });
  });

  it("let go of an entry taken out of the Story Bible", () => {
    const { project, chapter, one, two, mara, julian } = book();
    let next = setScene(project, chapter, one, { pov: mara, cast: [mara, julian] });
    next = setScene(next, chapter, two, { pov: mara });
    next = removeEntry(next, mara);
    expect(entryById(next, mara)).toBeUndefined();
    expect(next.chapters[0].beats.map((beat) => beat.scene)).toEqual([{ cast: [julian] }, undefined]);
  });

  it("go with their scenes when a chapter is split at a scene break", () => {
    const { project, chapter, two, julian } = book();
    const planned = setScene(project, chapter, two, { pov: julian });
    const { before, parts } = cutAt("Mara found it.\n\n---\n\nJulian watched.", [1]);
    const split = splitProject(planned, chapter, before, parts).project;
    expect(split.chapters.map((item) => item.beats.map((beat) => beat.text))).toEqual([["She finds the letter"], ["She burns it"]]);
    expect(split.chapters[1].beats[0].scene).toEqual({ pov: julian });
  });
});

describe("appearances", () => {
  function six() {
    const { project: start, mara, julian, chapter, one } = book();
    let project = start;
    const texts: Record<string, string> = { [chapter]: "Mara and Julian met. Mara left." };
    for (const prose of ["Mara slept.", "Rain.", "Rain.", "Rain.", "Mara and Julian met again.", "Mara went home."]) {
      const added = addChapter(project, "Next");
      project = added.project;
      texts[added.id] = prose;
    }
    return { project, texts, mara, julian, chapter, one, order: manuscriptOrder(project) };
  }

  it("counts each chapter and marks what is missing in between", () => {
    const { project, texts, julian, order } = six();
    const entry = entryById(project, julian)!;
    const row = entryAppearance(project, order, entry, entryMentions(bookText(project, texts), entry));
    expect(row.cells.map((cell) => cell.count)).toEqual([1, 0, 0, 0, 0, 1, 0]);
    expect(row.cells.map((cell) => cell.gap)).toEqual([0, 4, 4, 4, 4, 0, 0]);
    expect(row).toMatchObject({ chapters: 2, gap: 4, since: 1 });
  });

  it("counts a scene someone is put in, named there or not", () => {
    const { project, texts, julian, mara, order } = six();
    const planned = setScene(addBeat(project, order[2]), order[2], addBeat(project, order[2]).chapters[2].beats[0]?.id ?? "", {});
    const beat = planned.chapters.find((item) => item.id === order[2])!.beats[0].id;
    const next = setScene(planned, order[2], beat, { pov: julian, cast: [mara] });
    const entry = entryById(next, julian)!;
    const row = entryAppearance(next, order, entry, entryMentions(bookText(next, texts), entry));
    expect(row.cells[2]).toMatchObject({ count: 0, planned: true, pov: true, gap: 0 });
    expect(row.gap).toBe(2);
    expect(povCounts(next, order)).toEqual([{ id: julian, scenes: 1 }]);
  });

  it("follows a plotline through the plot grid", () => {
    const { project, order } = six();
    const line = addLine(project);
    const next = setCell(setCell(line.project, order[0], line.id, "It starts"), order[4], line.id, "It returns");
    expect(lineAppearance(next, order, line.id)).toMatchObject({ chapters: 2, gap: 3, since: 2 });
  });
});
