import { describe, expect, it } from "vitest";
import { adaptScenes, broughtAlong, novelScenes } from "./adapt";
import { addEntry } from "./bible";
import { compareProse, putBackRows } from "./compare";
import { SCRIPT } from "./paper";
import { createEmptyProject } from "./project";
import { chapterMarks, finishPass, keepMarks, startPass, takeBack, touch, withoutPass } from "./revisions";
import { buildFountain, parseFountain, type ScriptLine } from "./screenplay";
import { entryScenes, sceneLinks, unlistedSpeakers } from "./scriptBible";
import { scenesOf } from "./screenplay";
import { chapterSpeeches } from "./speakers";
import type { Project } from "./types";
import { scriptLines } from "../voice/scriptLines";

const BEFORE = "INT. KITCHEN - NIGHT\n\nRain on the window.\n\nMARA HOLT\n(quietly)\nYou came back.\n\nEXT. HARBOR - DAY\n\nBoats _knock_ together.";
const AFTER = "INT. KITCHEN - NIGHT\n\nHeavy rain on the window.\n\nMARA HOLT\n(quietly)\nYou came back to me.\n\nTOM\nNever left.\n\nEXT. HARBOR - DAY\n\nBoats _knock_ together.";

const script = (): { project: Project; id: string } => {
  const { project } = createEmptyProject("Tide");
  return { project: { ...project, kind: "screenplay" }, id: project.chapters[0].id };
};
/** What a script says, however it is spaced. */
const says = (text: string) => parseFountain(text).lines;

describe("screenplays and the tools of the novel side", () => {
  it("reads and writes a script unchanged", () => expect(says(SCRIPT.write(SCRIPT.read(BEFORE)))).toEqual(says(BEFORE)));

  it("compares line by line and restores a passage as Fountain", () => {
    const { rows, added } = compareProse(BEFORE, AFTER, SCRIPT);
    expect(added).toBe(7);
    expect(rows.filter((row) => row.op !== "same").map((row) => [row.line, row.op])).toEqual([["action", "changed"], ["dialogue", "changed"], ["character", "new"], ["dialogue", "new"]]);
    const all = rows.map((_, index) => index);
    expect(says(putBackRows(BEFORE, AFTER, all, SCRIPT))).toEqual(says(BEFORE));
  });

  it("marks, keeps and puts back what a pass changed", () => {
    const { project, id } = script();
    const passing = touch(startPass(project, "Dialogue"), { [id]: BEFORE }, { [id]: AFTER });
    const marks = chapterMarks(passing, { [id]: AFTER }, id);
    expect(marks.map((mark) => mark.came)).toEqual(["Heavy rain", " to me", "TOM", "Never left."]);
    const kept = keepMarks(passing, id, AFTER, [marks[0]]);
    expect(chapterMarks(kept, { [id]: AFTER }, id).map((mark) => mark.came)).toEqual([" to me", "TOM", "Never left."]);
    const { project: next, text } = takeBack(kept, id, AFTER, chapterMarks(kept, { [id]: AFTER }, id));
    expect(says(text)).toEqual(says(BEFORE.replace("Rain", "Heavy rain")));
    expect(chapterMarks(next, { [id]: text }, id)).toEqual([]);
    const [pass] = passing.revision!.passes;
    expect(says(withoutPass(passing, { [id]: AFTER }, pass.id).texts[id])).toEqual(says(BEFORE));
    expect(finishPass(passing, { [id]: AFTER }, pass.id).revision).toBeUndefined();
  });

  it("puts everything back, whatever was changed", () => {
    let seed = 7;
    const pick = (size: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % size;
    const words = "rain knocks the boats Mara tide hold *never* _again_ door".split(" ");
    const say = () => Array.from({ length: 2 + pick(6) }, () => words[pick(words.length)]).join(" ");
    const scene = (): ScriptLine[] => [{ type: "scene", text: `INT. ROOM ${pick(9)} - DAY` }, { type: "action", text: say() }, { type: "character", text: ["MARA", "TOM"][pick(2)] }, { type: "dialogue", text: say() }];
    for (let round = 0; round < 60; round += 1) {
      const lines = [...scene(), ...scene(), ...scene()];
      const next = lines.flatMap((line) => (pick(5) === 0 && line.type === "action" ? [] : pick(4) === 0 && line.type !== "scene" && line.type !== "character" ? [{ ...line, text: say() }] : [line]));
      if (pick(3) === 0) next.splice(4, 0, ...scene());
      const { project, id } = script();
      const [before, after] = [buildFountain(lines).trim(), buildFountain(next).trim()];
      const passing = touch(startPass(project, "One"), { [id]: before }, { [id]: after });
      const back = takeBack(passing, id, after, chapterMarks(passing, { [id]: after }, id));
      expect(says(back.text)).toEqual(says(before));
    }
  });

  it("knows a speaker by any of their names", () => {
    const { project, id } = script();
    const { project: known, id: mara } = addEntry(project, "character", "Mara Holt");
    const both = addEntry(known, "place", "Harbor");
    const { lines } = parseFountain(AFTER.replace("MARA HOLT", "MARA (V.O.)"));
    const [first, second] = scenesOf(lines);
    expect(sceneLinks(both.project, lines, first)).toMatchObject({ entries: [{ name: "Mara Holt" }], missing: ["Tom"] });
    expect(sceneLinks(both.project, lines, second).entries.map((entry) => entry.name)).toEqual(["Harbor"]);
    expect(unlistedSpeakers(both.project, lines)).toEqual(["Tom"]);
    expect(entryScenes(both.project.bible!.entries[1], lines)).toMatchObject([{ heading: "EXT. HARBOR - DAY", count: 1, at: 5, length: 6 }]);
    expect(chapterSpeeches(both.project, id, AFTER, []).map((speech) => speech.who)).toEqual([mara, null]);
  });

  it("is read aloud with headings said in full, and names left out for those with a voice", () => {
    const { project, id } = script();
    const { project: known, id: mara } = addEntry(project, "character", "Mara Holt");
    const read = scriptLines(AFTER, chapterSpeeches(known, id, AFTER, []), { [mara]: "af_heart" });
    expect(read.map((line) => line.text)).toEqual(["Interior. Kitchen. Night.", "Heavy rain on the window.", "quietly", "You came back to me.", "Tom.", "Never left.", "Exterior. Harbor. Day.", "Boats knock together."]);
    expect(read.filter((line) => line.who).map((line) => line.text)).toEqual(["You came back to me."]);
  });
});

describe("a script from a novel", () => {
  const novel = () => {
    const { project } = createEmptyProject("Tide");
    const id = project.chapters[0].id;
    const mara = addEntry(project, "character", "Mara Holt");
    const harbor = addEntry(mara.project, "place", "The Harbor");
    const withBeats: Project = { ...harbor.project, chapters: harbor.project.chapters.map((chapter) => ({ ...chapter, beats: [{ id: "b1", text: "Mara waits", scene: { place: harbor.id, when: "Tuesday night" } }] })) };
    return { project: withBeats, id, texts: { [id]: "The lamps came on one by one.\n\n“You’re late,” Mara said quietly. “Sit down.” She pushed out a chair.\n\n---\n\nMorning came to The Harbor." } };
  };

  it("turns speech into dialogue and the rest into action", () => {
    const { project, id, texts } = novel();
    expect(novelScenes(project, texts).map((scene) => scene.name)).toEqual(["Mara waits", "Morning came to The Harbor."]);
    const lines = adaptScenes(project, texts, new Set([`${id}:0`, `${id}:1`]), true);
    expect(lines).toEqual([
      { type: "scene", text: "INT./EXT. THE HARBOR - NIGHT", note: "Mara waits" },
      { type: "action", text: "The lamps came on one by one." },
      { type: "character", text: "MARA HOLT" },
      { type: "parenthetical", text: "quietly" },
      { type: "dialogue", text: "You’re late. Sit down." },
      { type: "action", text: "She pushed out a chair." },
      { type: "scene", text: "INT./EXT. THE HARBOR - MORNING", note: "Chapter One" },
      { type: "action", text: "Morning came to The Harbor." },
    ]);
    expect(says(buildFountain(lines))).toEqual(lines);
  });

  it("brings only the scenes picked, or only their cards", () => {
    const { project, id, texts } = novel();
    expect(adaptScenes(project, texts, new Set([`${id}:0`]), false)).toEqual([{ type: "scene", text: "INT./EXT. THE HARBOR - NIGHT", note: "Mara waits" }]);
    expect(broughtAlong(project).more.bible!.entries.map((entry) => entry.name)).toEqual(["Mara Holt", "The Harbor"]);
  });
});
