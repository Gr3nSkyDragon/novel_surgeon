import { describe, expect, it } from "vitest";
import { blockTexts, makePin, moveNotePins, movePin, stackCards } from "./notePins";
import { createEmptyProject, parseProject } from "./project";
import { addScratchNote, groupNotes } from "./scratch";

const PROSE = "The river was cold. Mara *waited* on the bank.\n\n---\n\nShe had come back. The letter was short. It was one line.";
const TEXTS = blockTexts(PROSE);
const letter = makePin("c", TEXTS, 2, 25);

const quoted = (pin: { block: number; at: number; length: number }, prose: string) => blockTexts(prose)[pin.block].slice(pin.at, pin.at + pin.length);

describe("makePin", () => {
  it("pins a cursor to its sentence and a selection to itself", () => {
    expect(letter).toEqual({ chapterId: "c", block: 2, at: 19, length: 21, quote: "The letter was short." });
    expect(makePin("c", TEXTS, 2, TEXTS[2].length).quote).toBe("It was one line.");
    expect(makePin("c", TEXTS, 0, 20).quote).toBe("Mara waited on the bank.");
    expect(makePin("c", TEXTS, 0, 25, 31).quote).toBe("waited");
    expect(makePin("c", ["It ended. "], 0, 10).quote).toBe("It ended.");
    expect(makePin("c", [], 0, 0)).toEqual({ chapterId: "c", block: 0, at: 0, length: 0, quote: "" });
  });
});

describe("movePin", () => {
  const after = (prose: string) => movePin(letter, TEXTS, blockTexts(prose));

  it("follows its words when text is added or removed before them", () => {
    for (const prose of [`A new opening.\n\n${PROSE}`, PROSE.replace("She had come back. ", ""), PROSE.replace("The letter", "Yes. The letter"), PROSE.replace(" The letter", "\n\nThe letter")]) {
      expect(quoted(after(prose), prose)).toBe("The letter was short.");
    }
  });

  it("ignores edits after it and returns the same pin", () => {
    expect(after(`${PROSE} And then.`)).toBe(letter);
  });

  it("keeps hold of a sentence that is reworded", () => {
    const prose = PROSE.replace("was short", "was very short");
    expect(after(prose).quote).toBe("The letter was very short.");
  });

  it("stays near when its words are cut, and goes to them when they are pasted elsewhere", () => {
    const cut = PROSE.replace(" The letter was short.", "");
    const waiting = after(cut);
    expect(waiting).toMatchObject({ block: 2, length: 0, quote: "The letter was short." });
    const pasted = `The letter was short.\n\n${cut}`;
    const home = movePin(waiting, blockTexts(cut), blockTexts(pasted));
    expect(home).toMatchObject({ block: 0, at: 0, quote: "The letter was short." });
  });

  it("survives the chapter being emptied and brought back", () => {
    const empty = movePin(letter, TEXTS, blockTexts("x"));
    expect(quoted(movePin(empty, ["x"], TEXTS), PROSE)).toBe("The letter was short.");
    expect(movePin(letter, TEXTS, [])).toBe(letter);
  });
});

describe("pinned notes", () => {
  it("moves only the notes of the edited chapter", () => {
    const project = addScratchNote(addScratchNote(createEmptyProject("Book").project, "a", { pin: letter }).project, "b").project;
    expect(moveNotePins(project.scratch!, "other", PROSE, "x")).toBe(project.scratch);
    const moved = moveNotePins(project.scratch!, "c", PROSE, `New.\n\n${PROSE}`);
    expect(moved.map((note) => note.pin?.block)).toEqual([undefined, 3]);
  });

  it("saves pins and colors, and groups by chapter in reading order", () => {
    let project = createEmptyProject("Book").project;
    const add = (text: string, pin?: typeof letter) => (project = addScratchNote(project, text, { pin, color: "#4a8cc7" }).project);
    add("late", letter);
    add("early", { ...letter, block: 0 });
    add("loose");
    add("orphan", { ...letter, chapterId: "gone" });
    add("first chapter", { ...letter, chapterId: "a" });
    const saved = parseProject(JSON.stringify(project)).scratch!;
    expect(saved).toEqual(JSON.parse(JSON.stringify(project.scratch)));
    expect(groupNotes(saved, ["a", "b", "c"]).map((group) => [group.chapterId, group.notes.map((note) => note.text)])).toEqual([
      [null, ["orphan", "loose"]],
      ["a", ["first chapter"]],
      ["c", ["early", "late"]],
    ]);
  });
});

describe("stackCards", () => {
  it("keeps cards by their lines without overlap, and inside the column", () => {
    expect(stackCards([10, 300], [100, 100], 600)).toEqual([10, 300]);
    expect(stackCards([10, 20], [100, 100], 600)).toEqual([10, 118]);
    expect(stackCards([500, 550], [100, 100], 600)).toEqual([392, 500]);
    expect(stackCards([0, 0, 0], [300, 300, 300], 600)).toEqual([0, 308, 616]);
  });
});
