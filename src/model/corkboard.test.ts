import { describe, expect, it } from "vitest";
import { addEntry } from "./bible";
import { cardShows, chapterCards, moveScene, sceneTexts, setSceneLines, withBeat } from "./corkboard";
import { addLine, onLine, plotting } from "./plotting";
import { addChapter, createEmptyProject, parseProject } from "./project";
import { setScene } from "./scenes";
import { addSetup, placedSetups, removeSetup, updateSetup } from "./setups";
import { textsAfterUndo } from "./splitChapter";
import type { Project } from "./types";

function book(a: string[], b: string[], proseA: string, proseB: string) {
  const { project: empty } = createEmptyProject("Test");
  const first = empty.chapters[0].id;
  const { project: two, id: second } = addChapter(empty, "Two");
  const beats = (names: string[]) => names.map((text) => ({ id: text, text }));
  const project: Project = { ...two, chapters: two.chapters.map((chapter) => ({ ...chapter, beats: beats(chapter.id === first ? a : b) })) };
  return { project, first, second, texts: { [first]: proseA, [second]: proseB } as Record<string, string> };
}
const names = (project: Project, id: string) => project.chapters.find((chapter) => chapter.id === id)!.beats.map((beat) => beat.text);
const after = (texts: Record<string, string>, move: ReturnType<typeof moveScene>) => ({ ...texts, ...Object.fromEntries(Object.entries(move!.chapters).map(([id, { text }]) => [id, text])) });

describe("moving a scene card", () => {
  const { project, first, second, texts } = book(["A1", "A2", "A3"], ["B1", "B2"], "One.\n\n---\n\nTwo *here*.\n\nStill two.\n\n---\n\nThree.", "Four.\n\n---\n\nFive.");

  it("takes the words to the other chapter, and every beat stays with its own scene", () => {
    const move = moveScene(project, texts, { chapterId: first, index: 1 }, { chapterId: second, index: 1 })!;
    const now = after(texts, move);
    expect(now).toEqual({ [first]: "One.\n\n---\n\nThree.", [second]: "Four.\n\n---\n\nTwo *here*.\n\nStill two.\n\n---\n\nFive." });
    expect([names(move.project, first), names(move.project, second)]).toEqual([["A1", "A3"], ["B1", "A2", "B2"]]);
    // Undone, words and all, with what was typed since kept.
    expect(textsAfterUndo({ project, texts, words: move.change }, now).texts).toEqual(texts);
  });

  it("moves within a chapter, forward and back, and to the end", () => {
    const forward = moveScene(project, texts, { chapterId: first, index: 0 }, { chapterId: first, index: 3 })!;
    expect(names(forward.project, first)).toEqual(["A2", "A3", "A1"]);
    expect(sceneTexts(after(texts, forward)[first])).toEqual(["Two *here*.\n\nStill two.", "Three.", "One."]);
    const back = moveScene(project, texts, { chapterId: first, index: 2 }, { chapterId: first, index: 0 })!;
    expect(sceneTexts(after(texts, back)[first])[0]).toBe("Three.");
    expect(moveScene(project, texts, { chapterId: first, index: 1 }, { chapterId: first, index: 1 })).toBeNull();
    expect(moveScene(project, texts, { chapterId: first, index: 1 }, { chapterId: first, index: 2 })).toBeNull();
  });

  it("keeps notes on the words they are pinned to", () => {
    const pin = (block: number) => ({ id: `n${block}`, text: "", createdAt: 0, pin: { chapterId: first, block, at: 0, length: 3, quote: "" } });
    const move = moveScene({ ...project, scratch: [pin(0), pin(3), pin(5)] }, texts, { chapterId: first, index: 1 }, { chapterId: second, index: 1 })!;
    expect(move.project.scratch!.map((note) => [note.pin!.chapterId, note.pin!.block])).toEqual([[first, 0], [second, 3], [first, 2]]);
  });

  it("leaves the files alone while nothing is written, and holds a place among written scenes", () => {
    const planned = book(["A1", "A2"], [], "", "");
    const move = moveScene(planned.project, planned.texts, { chapterId: planned.first, index: 0 }, { chapterId: planned.second, index: 0 })!;
    expect(move.chapters).toEqual({});
    expect([names(move.project, planned.first), names(move.project, planned.second)]).toEqual([["A2"], ["A1"]]);
    const mixed = book(["Later"], ["B1", "B2"], "", "Four.\n\n---\n\nFive.");
    const among = moveScene(mixed.project, mixed.texts, { chapterId: mixed.first, index: 0 }, { chapterId: mixed.second, index: 1 })!;
    expect(sceneTexts(after(mixed.texts, among)[mixed.second])).toEqual(["Four.", "", "Five."]);
    expect(names(among.project, mixed.second)).toEqual(["B1", "Later", "B2"]);
  });

  it("moves a written scene that has no beat, without shifting the others", () => {
    const bare = book([], ["B1", "B2"], "One.\n\n---\n\nTwo.", "Four.\n\n---\n\nFive.");
    expect(chapterCards(bare.project, bare.first, bare.texts[bare.first]).map((card) => [card.opening, card.words, card.beat])).toEqual([["One.", 1, undefined], ["Two.", 1, undefined]]);
    const move = moveScene(bare.project, bare.texts, { chapterId: bare.first, index: 0 }, { chapterId: bare.second, index: 0 })!;
    expect(names(move.project, bare.second)).toEqual(["", "B1", "B2"]);
    expect(after(bare.texts, move)).toEqual({ [bare.first]: "Two.", [bare.second]: "One.\n\n---\n\nFour.\n\n---\n\nFive." });
    const made = withBeat(bare.project, bare.first, 1);
    expect(made.project.chapters[0].beats).toHaveLength(2);
    expect(made.project.chapters[0].beats[1].id).toBe(made.beatId);
  });

  it("loses no words, whatever is moved where", () => {
    const all = (prose: Record<string, string>) => Object.values(prose).flatMap(sceneTexts).filter(Boolean).sort();
    for (const from of [first, second]) {
      for (let index = 0; index < 4; index += 1) {
        for (const to of [first, second]) {
          for (let at = 0; at < 5; at += 1) {
            const move = moveScene(project, texts, { chapterId: from, index }, { chapterId: to, index: at });
            if (!move) continue;
            const now = after(texts, move);
            expect(all(now)).toEqual(all(texts));
            for (const [name, words] of [["A1", "One."], ["A2", "Two *here*.\n\nStill two."], ["A3", "Three."], ["B1", "Four."], ["B2", "Five."]]) {
              const home = [first, second].find((id) => names(move.project, id).includes(name))!;
              expect(sceneTexts(now[home])[names(move.project, home).indexOf(name)]).toBe(words);
            }
          }
        }
      }
    }
  });
});

describe("cards", () => {
  it("are filtered by plotline, POV and status, a scene's own plotlines over its chapter's", () => {
    const { project: start, first, second, texts } = book(["A1", "A2"], ["B1"], "", "");
    const heist = addLine(start, "Heist");
    const love = addLine(heist.project, "Love");
    const mara = addEntry(love.project, "character", "Mara");
    let project = setSceneLines(mara.project, first, "A1", [heist.id]);
    project = setSceneLines(project, first, "A2", [love.id]);
    project = setScene(project, first, "A1", { pov: mara.id, status: "draft" });
    const shown = (filter: Parameters<typeof cardShows>[2]) => [first, second].flatMap((id) => chapterCards(project, id, "")).filter((card) => cardShows(project, card, filter)).map((card) => card.beat!.text);
    expect(shown({ line: heist.id })).toEqual(["A1"]);
    expect(shown({ pov: mara.id })).toEqual(["A1"]);
    expect(shown({ status: "none" })).toEqual(["A2", "B1"]);
    expect(onLine(plotting(project), first, love.id)).toBe(true);
    // Moved, a scene takes its plotline to the new chapter.
    const moved = moveScene(project, texts, { chapterId: first, index: 0 }, { chapterId: second, index: 0 })!.project;
    expect(onLine(plotting(moved), second, heist.id)).toBe(true);
  });
});

describe("setups", () => {
  it("know whether they are paid off, before they are planted, or in a scene that is gone", () => {
    const { project: start, first, second } = book(["A1", "A2"], ["B1"], "", "");
    const gun = addSetup(start, "A2", "The gun");
    const state = (project: Project) => placedSetups(project).map((item) => item.state);
    expect(state(gun.project)).toEqual(["open"]);
    expect(state(updateSetup(gun.project, gun.id, { to: "B1" }))).toEqual(["paid"]);
    expect(state(updateSetup(gun.project, gun.id, { to: "A1" }))).toEqual(["early"]);
    const paid = updateSetup(gun.project, gun.id, { to: "B1" });
    expect(state({ ...paid, chapters: paid.chapters.map((chapter) => (chapter.id === second ? { ...chapter, beats: [] } : chapter)) })).toEqual(["gone"]);
    expect(parseProject(JSON.stringify(paid)).setups).toEqual([{ id: gun.id, text: "The gun", from: "A2", to: "B1" }]);
    // Moving either scene keeps the link.
    const moved = moveScene(paid, { [first]: "", [second]: "" }, { chapterId: second, index: 0 }, { chapterId: first, index: 0 })!.project;
    expect(state(moved)).toEqual(["early"]);
    expect(updateSetup(paid, gun.id, { to: null }).setups).toEqual([{ id: gun.id, text: "The gun", from: "A2" }]);
  });

  it("come in types, and a clue pays off wherever its twist comes out", () => {
    const { project: start } = book(["A1", "A2"], ["B1"], "", "");
    const twist = addSetup(start, "A2", "He did it");
    const clue = addSetup(updateSetup(twist.project, twist.id, { kind: "twist" }), "A1", "Mud");
    const states = (project: Project) => placedSetups(project).map((item) => [item.setup.text, item.state, item.to?.beat.id]);
    // A twist comes out in its own scene until told otherwise, so it waits for nothing.
    expect(states(clue.project)).toEqual([["Mud", "open", undefined], ["He did it", "paid", "A2"]]);
    const linked = updateSetup(updateSetup(clue.project, clue.id, { kind: "clue" }), clue.id, { twist: twist.id });
    expect(states(linked)[0]).toEqual(["Mud", "paid", "A2"]);
    expect(states(updateSetup(linked, twist.id, { to: "B1" }))[0]).toEqual(["Mud", "paid", "B1"]);
    const noted = updateSetup(linked, twist.id, { changes: "She runs." });
    expect(parseProject(JSON.stringify(noted)).setups).toEqual(noted.setups);
    // The link goes with the twist, with either one's type, and with a payoff of its own.
    for (const project of [removeSetup(linked, twist.id), updateSetup(linked, twist.id, { kind: "setup" }), updateSetup(linked, clue.id, { kind: "herring" }), updateSetup(linked, clue.id, { to: "B1" })]) expect(project.setups!.find((item) => item.id === clue.id)!.twist).toBeUndefined();
    expect(updateSetup(linked, twist.id, { kind: "setup" }).setups![0].kind).toBeUndefined();
  });
});
