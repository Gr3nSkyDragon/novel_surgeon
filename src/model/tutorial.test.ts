import { describe, expect, it } from "vitest";
import { addEntry } from "./bible";
import { createPracticeDraft } from "./practiceDraft";
import { addBeat, addChapter, createEmptyProject, updateBeat } from "./project";
import { FIRST, NEW_TUTORIAL, STEPS, enter, isBack, isLast, isSpoiled, linesOf, marksOf, namesSomeone, parseTutorial, skipTo, type Here, type Now, type Run, type SceneId, type Start } from "./tutorial";
import { SCRIPT } from "./tutorialScript";
import type { Project } from "./types";

const HERE: Here = { view: "manuscript", minimal: false, tab: "overview", marked: [], covered: false, snapshots: 0, nothingFound: false, formats: false, turned: false, chapter: null };
const empty = createEmptyProject("Mine");
const now = (start: Start, scene: SceneId, project: Project, texts: Record<string, string>, more: Partial<Run> = {}, here: Partial<Here> = {}): Now => {
  const marks = marksOf(project, texts);
  return { project, texts, marks, here: { ...HERE, ...here }, run: { status: "going", start, made: 1, scene, before: marks, ...more } };
};
const at = (start: Start, scene: SceneId = FIRST[start]) => {
  const { project, texts } = start === "practice" ? createPracticeDraft() : empty;
  return now(start, scene, project, texts);
};
/** Every scene passed by skipping, from the start of a part to its end. */
const skipping = (start: Start, more: Partial<Run> = {}) => {
  const passed: SceneId[] = [];
  let run: Now = { ...at(start), run: { ...at(start).run, ...more } };
  while (!isLast(run.run.scene)) {
    expect(passed).not.toContain(run.run.scene);
    passed.push(run.run.scene);
    run = { ...run, run: enter(run, skipTo(run)!) };
  }
  return [...passed, run.run.scene];
};

describe("the tutorial", () => {
  it("says everything it does, with goals of seven words or fewer", () => {
    for (const [scene, { say, goal }] of Object.entries(SCRIPT) as [SceneId, { say: string; goal?: string }][]) {
      expect(say).toBeTruthy();
      const step = STEPS[scene];
      // Something to do, or something to answer.
      expect([!!step.done, !!step.lights, !!goal]).toEqual(step.answers ? [false, false, false] : [true, true, true]);
      if (goal) expect(goal.split(/\s+/).length, goal).toBeLessThanOrEqual(7);
    }
  });

  it("can be skipped from any start to its end", () => {
    expect(skipping("plan").at(-1)).toBe("createEnd");
    expect(skipping("write").at(-1)).toBe("createEnd");
    expect(skipping("practice").at(-1)).toBe("polishEnd");
    expect(skipping("own").at(-1)).toBe("ownEnd");
  });

  it("leaves out what the practice draft just taught", () => {
    expect(skipping("own", { again: true })).toEqual(["ownImport", "ownFill", "ownInsights", "ownClash", "ownEnd"]);
    expect(skipping("own")).toEqual(expect.arrayContaining(["ownSnapshot", "pages"]));
  });

  it("takes both ways of creating through minimal mode, in and out", () => {
    expect(skipping("plan")).toEqual(expect.arrayContaining(["planMinimal", "planWrite", "planBack"]));
    expect(skipping("write")).toEqual(expect.arrayContaining(["writeMinimal", "writeMore", "writeBack"]));
  });

  it("does both halves of the edit, whichever is first", () => {
    const half = ["clash", "overused", "split"] as const;
    const order = (proseFirst: boolean) => {
      const passed: SceneId[] = [];
      let run = at("practice", proseFirst ? "overused" : "clash");
      run.run.proseFirst = proseFirst;
      while (run.run.scene !== "splitAsk" && passed.length < 12) {
        passed.push(run.run.scene);
        run = { ...run, run: enter(run, STEPS[run.run.scene].next(run)) };
      }
      return passed.filter((scene) => (half as readonly string[]).includes(scene));
    };
    expect(order(false)).toEqual(["clash", "overused", "split"]);
    expect(order(true)).toEqual(["overused", "clash", "split"]);
  });

  it("starts with nothing done", () => {
    for (const start of ["plan", "write", "own"] as const) expect(STEPS[FIRST[start]].done!(at(start))).toBe(false);
    for (const scene of ["clash", "clashFix", "thread", "overused", "overusedCut", "split", "dress"] as const) expect(STEPS[scene].done!(at("practice", scene)), scene).toBe(false);
  });

  it("wants two new chapters, named or not", () => {
    const { before } = at("write", "writeChapters").run;
    const one = addChapter(empty.project);
    const two = addChapter(one.project);
    const done = (project: Project) => STEPS.writeChapters.done!(now("write", "writeChapters", project, empty.texts, { before }));
    expect(done(one.project)).toBe(false);
    expect(done(two.project)).toBe(true);
  });

  it("takes any finished sentence, or plenty of words", () => {
    const { before } = at("write").run;
    const [{ id }] = empty.project.chapters;
    const done = (prose: string) => STEPS.writeLine.done!(now("write", "writeLine", empty.project, { [id]: prose }, { before }));
    for (const prose of ["It rained.", "“Run!”", "*Why?*", "It rained all night and the river came up"]) expect(done(prose), prose).toBe(true);
    for (const prose of ["", "It rained"]) expect(done(prose), prose).toBe(false);
  });

  it("counts a beat once it says something", () => {
    const { before } = at("plan", "planBeat").run;
    const [{ id }] = empty.project.chapters;
    const added = addBeat(empty.project, id);
    const beat = added.chapters[0].beats[0].id;
    const done = (text: string) => STEPS.planBeat.done!(now("plan", "planBeat", updateBeat(added, id, beat, text), empty.texts, { before }));
    expect(done(" ")).toBe(false);
    expect(done("Ada opens")).toBe(true);
  });

  it("knows when someone is named twice", () => {
    expect(namesSomeone("Ada tried the door. The door held.")).toBe(false);
    expect(namesSomeone("Ada tried the door. Then Ada’s candle went out.")).toBe(true);
    expect(namesSomeone("She ran. She ran again. The rain came. The end.")).toBe(false);
  });

  it("asks for a name by hand when none was found, and calls people by the one they have", () => {
    expect(STEPS.fill.next(at("plan", "fill"))).toBe("fillByHand");
    const { project, id } = addEntry(empty.project, "character", "Ada");
    const [{ id: chapter }] = project.chapters;
    const texts = { [chapter]: "Ada tried the door." };
    const asked = now("plan", "fill", project, texts);
    expect(STEPS.fill.next(asked)).toBe("sheetAsk");
    const run = enter(asked, "sheetAsk");
    expect(run.person).toBe(id);
    expect(linesOf({ ...asked, run }).say).toContain("Ada");
  });

  it("wants a new name through the whole book", () => {
    const { project, id } = addEntry(empty.project, "character", "Ada");
    const [{ id: chapter }] = project.chapters;
    const { before } = now("plan", "rename", project, { [chapter]: "Ada tried the door." }).run;
    const named = { ...project, bible: { ...project.bible!, entries: project.bible!.entries.map((entry) => ({ ...entry, name: "Wren" })) } };
    const done = (prose: string) => STEPS.rename.done!(now("plan", "rename", named, { [chapter]: prose }, { person: id, before }));
    expect(done("Ada tried the door.")).toBe(false);
    expect(done("Wren tried the door.")).toBe(true);
  });

  it("knows a page is back however it got there", () => {
    const spoiled = { id: "a", before: "One.\n\nTwo.", after: "eee" };
    const { run } = now("practice", "ruined", empty.project, {}, { spoiled });
    expect([isSpoiled(run, { a: "eee" }), isBack(run, { a: "eee" })]).toEqual([true, false]);
    expect([isSpoiled(run, { a: "One. Two." }), isBack(run, { a: "One. Two." })]).toEqual([false, true]);
  });

  it("keeps both parts' places, and lets go of what it can't read", () => {
    const { run } = at("plan", "drag");
    const saved = { offered: true, runs: { create: run, polish: { ...at("practice", "thread").run, proseFirst: true } } };
    const read = parseTutorial(JSON.parse(JSON.stringify(saved)));
    expect(read.runs.create).toMatchObject({ scene: "drag", before: run.before });
    expect(read.runs.polish).toMatchObject({ scene: "thread", proseFirst: true });
    expect(parseTutorial({ offered: true, runs: { create: { ...run, scene: "gone", before: { order: 1 } } } }).runs.create).toMatchObject({ scene: "planStructure", before: undefined });
    // A step that is a lesson now.
    expect(parseTutorial({ runs: { create: { ...run, scene: "line" } } }).runs.create).toMatchObject({ scene: "snapshot" });
    expect(parseTutorial({ runs: { polish: { ...at("own").run, scene: "series" } } }).runs.polish).toMatchObject({ scene: "ownEnd" });
    expect(parseTutorial({ runs: { polish: run } }).runs).toEqual({});
    expect(parseTutorial("?")).toEqual(NEW_TUTORIAL);
  });

  it("doesn't ask again after the first tutorial was answered", () => {
    expect(parseTutorial({ status: "left", scene: "hub" })).toEqual({ offered: true, runs: {} });
    expect(parseTutorial({ status: "new" }).offered).toBe(false);
  });
});
