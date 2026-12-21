import { describe, expect, it } from "vitest";
import { bookFromProject } from "./book";
import { guideBeats, settleBeats, writtenScenes } from "./beats";
import { buildPrintHtml } from "./exportPrint";
import { addBeat, createEmptyProject, parseProject, showBeat, updateBeat } from "./project";

function withBeats(texts: string[]) {
  const { project } = createEmptyProject("Beats");
  const id = project.chapters[0].id;
  let next = project;
  for (const text of texts) {
    next = addBeat(next, id);
    const beat = next.chapters[0].beats.at(-1)!;
    next = showBeat(updateBeat(next, id, beat.id, text), id, beat.id, true);
  }
  return { project: next, id };
}

describe("beats in the chapter", () => {
  it("counts a chapter's scenes by its scene breaks, and which have words", () => {
    expect(writtenScenes("")).toEqual([false]);
    expect(writtenScenes("She ran.")).toEqual([true]);
    expect(writtenScenes("She ran.\n\n---\n\n")).toEqual([true, false]);
    expect(writtenScenes("---\n\n---\n\nThen it rained.")).toEqual([false, false, true]);
  });

  it("shows each beat in its own scene while that scene is empty", () => {
    const { project } = withBeats(["Mara finds the letter", "She burns it", "The river floods"]);
    const beats = project.chapters[0].beats;
    expect(guideBeats(beats, "").map((guide) => guide.scene)).toEqual([0, 1, 2]);
    // The first scene is written, the second is still empty.
    expect(guideBeats(beats, "Mara found it.\n\n---\n\n").map((guide) => guide.beat.text)).toEqual(["She burns it", "The river floods"]);
    // A beat with no words, or one that is not shown, gives no guide.
    expect(guideBeats([{ id: "a", text: "  ", show: true }, { id: "b", text: "Hidden" }], "")).toEqual([]);
  });

  it("stops showing a beat once its scene is written, and keeps it in the outline", () => {
    const { project, id } = withBeats(["Mara finds the letter", "She burns it"]);
    const after = settleBeats(project, id, "", "Mara found the letter under the door.");
    const [first, second] = after.chapters[0].beats;
    expect(first).toEqual({ id: first.id, text: "Mara finds the letter" });
    expect(second.show).toBe(true);
    // Typing in a scene that already had words changes nothing.
    expect(settleBeats(after, id, "Mara found it.", "Mara found it at last.")).toBe(after);
    // Writing the second scene turns its beat off too.
    const both = settleBeats(after, id, "Mara found it.", "Mara found it.\n\n---\n\nShe burned it.");
    expect(both.chapters[0].beats.map((beat) => beat.show)).toEqual([undefined, undefined]);
    expect(both.chapters[0].beats.map((beat) => beat.text)).toEqual(["Mara finds the letter", "She burns it"]);
  });

  it("keeps the switch through save and load, and never puts beats in the book", () => {
    const { project, id } = withBeats(["Mara finds the letter"]);
    const loaded = parseProject(JSON.stringify(project));
    expect(loaded.chapters[0].beats[0].show).toBe(true);
    const off = showBeat(loaded, id, loaded.chapters[0].beats[0].id, false);
    expect(off.chapters[0].beats[0]).not.toHaveProperty("show");
    const html = buildPrintHtml("Beats", bookFromProject(loaded, { [id]: "" }), "trade");
    expect(html).not.toContain("Mara finds the letter");
  });
});
