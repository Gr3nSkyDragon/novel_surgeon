import { describe, expect, it } from "vitest";
import { addEntry, updateEntry } from "./bible";
import { addBoard, addLoose } from "./board";
import { bookText } from "./bibleMentions";
import { proposeNames } from "./autofill";
import { parseProject, placeInReading } from "./project";
import { NEW_TUTORIAL, STEPS, createTutorialBook, enter, finishTask, isBack, isTidied, linesOf, marksOf, pageId, parseTutorial, puckWords, reachWaypoint, skipTo, taskDone, tidyUp, type SceneId } from "./tutorial";
import { FORGERY } from "./tutorialScript";
import { computeBookStats } from "../analysis/stats";

const { project, texts } = createTutorialBook();
const going = { ...NEW_TUTORIAL, status: "going" as const, made: 1 };

const at = (book = project, words = texts, goal = 0) => marksOf(book, words, goal);

describe("the tutorial", () => {
  it("reaches its end from every scene, by going on or by skipping", () => {
    for (const writesFirst of [true, false]) {
      for (const start of Object.keys(STEPS) as SceneId[]) {
        for (const move of [skipTo, (state: typeof going) => STEPS[state.scene].next?.(state) ?? skipTo(state)]) {
          let state = { ...going, writesFirst, scene: start };
          for (let count = 0; count < 60 && state.scene !== "end"; count += 1) state = { ...state, scene: move(state)! };
          expect(state.scene, start).toBe("end");
        }
      }
    }
  });

  it("knows each errand is done from the book, and not before", () => {
    const before = at(project);
    for (const task of ["sort", "fill", "clue", "landlord", "room", "race", "scrap", "rent", "suspect", "voice", "tidy", "dress", "cover", "guestbook", "book"] as const) expect(taskDone(task, before, before, { view: "outline" })).toBe(false);
    expect(taskDone("outline", before, before, { view: "outline" })).toBe(true);
    expect(taskDone("sort", before, at(placeInReading(project, project.chapters[4].id, 0)), { view: "outline" })).toBe(true);
    const board = addBoard(project, "");
    expect(taskDone("clue", before, at(board.project), { view: "brainstorm" })).toBe(false);
    expect(taskDone("clue", before, at(addLoose(board.project, board.id)), { view: "brainstorm" })).toBe(true);
    expect(taskDone("landlord", before, at(addEntry(project, "character").project), { view: "bible" })).toBe(false);
    expect(taskDone("landlord", before, at(addEntry(project, "place", "Attic").project), { view: "bible" })).toBe(false);
    expect(taskDone("landlord", before, at(addEntry(project, "character", "Ada").project), { view: "bible" })).toBe(true);
    const room = project.chapters[0].id;
    expect(taskDone("room", before, at(project, { ...texts, [room]: "A bed." }), { view: "manuscript" })).toBe(false);
    expect(taskDone("room", before, at(project, { ...texts, [room]: "One bed, one chair, and a window that looked at nothing." }), { view: "manuscript" })).toBe(true);
    const dressed = { ...project, theme: { ...project.theme, page: { ...project.theme.page, dropCap: "drop" as const } } };
    expect(taskDone("dress", before, at(dressed), { view: "manuscript" })).toBe(true);
    expect(taskDone("dress", before, at({ ...project, theme: { ...project.theme, paper: "sepia" } }), { view: "manuscript" })).toBe(false);
    expect(taskDone("rent", before, at(project, texts, 250), { view: "manuscript" })).toBe(true);
    expect(taskDone("rent", at(project, texts, 250), at(project, texts, 250), { view: "manuscript" })).toBe(false);
  });

  it("goes through both halves, in the order the reader chose", () => {
    expect(STEPS.planned.next!({ ...going, writesFirst: false })).toBe("room");
    expect(STEPS.written.next!({ ...going, writesFirst: false })).toBe("suspect");
    expect(STEPS.written.next!({ ...going, writesFirst: true })).toBe("outline");
    expect(STEPS.planned.next!({ ...going, writesFirst: true })).toBe("suspect");
  });

  it("ends with every waypoint reached, once each", () => {
    for (const writesFirst of [true, false]) {
      const reached: string[] = [];
      let state = { ...going, writesFirst, scene: (writesFirst ? "room" : "outline") as SceneId };
      while (state.scene !== "end") {
        const { reach } = STEPS[state.scene];
        if (reach) reached.push(reach);
        state = { ...state, scene: skipTo(state)! };
      }
      expect(reached).toEqual(writesFirst ? ["Write", "Plan", "Edit", "Publish"] : ["Plan", "Write", "Edit", "Publish"]);
    }
  });

  it("keeps the race close, and says who won", () => {
    let puck = 0;
    for (let seconds = 0; seconds <= 300; seconds += 1) {
      const you = Math.floor(seconds / 2);
      const next = puckWords(puck, you, seconds);
      expect(next).toBeGreaterThanOrEqual(puck);
      expect(Math.abs(next - you)).toBeLessThanOrEqual(25);
      puck = next;
    }
    const racing = enter(going, "race", at());
    expect(finishTask(racing, at(), { you: 40, puck: 38 }).scene).toBe("won");
    const lost = finishTask(racing, at(), { you: 0, puck: 6 });
    expect(lost.scene).toBe("lost");
    expect(linesOf(lost, project).join()).toContain("Puck wrote 6");
    expect(lost.did).toEqual(["race"]);
  });

  it("calls the landlord by name, and stops offering what is done", () => {
    const { project: hired, id } = addEntry(project, "character", "Ad");
    const state = finishTask(enter(going, "landlord", at()), at(hired));
    expect(state.scene).toBe("named");
    expect(linesOf(state, updateEntry(hired, id, { name: "Ada" })).join()).toContain("Ada");
    expect(STEPS.hub.answers!(state, project).map((answer) => answer.to)).toEqual(["sort", "fill", "clue", "planned"]);
  });

  it("brings a forgery that Insights can tell from the rest", () => {
    const mine: Record<string, string> = { ...texts, puck_room: "The room had one bed, one candle, and a window that looked at nothing. Puck called it a palace." };
    const { chapters, crutch } = computeBookStats(project.chapters.map(({ id, title }) => ({ id, title, prose: mine[id], tagId: null })));
    const [worst, next] = [...chapters].sort((a, b) => b.filtersPer1k - a.filtersPer1k);
    expect(worst.id).toBe(pageId(project, FORGERY));
    expect(worst.filtersPer1k).toBeGreaterThan(80);
    expect(next.filtersPer1k).toBe(0);
    expect([...chapters].sort((a, b) => b.avgSentence - a.avgSentence)[0].id).toBe(worst.id);
    const very = crutch.find((row) => row.word === "very")!;
    expect(very.byChapter.filter(Boolean)).toHaveLength(1);
  });

  it("knows the forgery whatever it is called, and lets a wrong guess try again", () => {
    const renamed = { ...project, chapters: project.chapters.map((chapter) => (chapter.id === "puck_pocket" ? { ...chapter, title: "Fake" } : chapter)) };
    const answers = STEPS.accuse.answers!(going, renamed);
    expect(answers.map(({ label, to }) => [label, to])).toEqual([["The Search", "wrong"], ["The Door", "wrong"], ["Fake", "caught"], ["The Storm", "wrong"]]);
    expect(linesOf({ ...going, scene: "wrong", accused: "puck_door" }, renamed).join()).toContain("The Door");
    expect(STEPS.wrong.next!(going)).toBe("accuse");
  });

  it("tidies the reader's page, and knows when it is put back", () => {
    const mine = { ...texts, puck_room: "The room had one bed." };
    const tidied = tidyUp(project, mine)!;
    expect(tidied).toMatchObject({ id: "puck_room", before: "The room had one bed." });
    expect(tidied.after).toContain("The palace had one throne.");
    const state = { ...going, tidied };
    expect([isTidied(state, { ...mine, puck_room: tidied.after }), isBack(state, { ...mine, puck_room: tidied.after })]).toEqual([true, false]);
    expect(isBack(state, { ...mine, puck_room: "The room had one bed.\n" })).toBe(true);
    // An empty room is left alone.
    expect(tidyUp(project, texts)!.id).toBe("puck_search");
    expect(tidyUp(project, {})).toBeNull();
  });

  it("brings pages with names to find in them", () => {
    const found = proposeNames(project, bookText(project, texts)).filter((pick) => pick.found.sure).map((pick) => pick.found.name);
    expect(found).toEqual(expect.arrayContaining(["Puck", "Moth"]));
  });

  it("checks off its waypoint, and the book survives being saved", () => {
    const reached = parseProject(JSON.stringify(reachWaypoint(project, "Plan", "2026-12-25")));
    expect(reached.goals?.milestones?.map((item) => item.done)).toEqual(["2026-12-25", undefined, undefined, undefined]);
    expect(reached.createdAt).toBe(project.createdAt);
    expect(reachWaypoint(reached, "Plan", "2026-12-26")).toBe(reached);
  });

  it("comes back from storage, without what makes no sense", () => {
    const state = enter({ ...going, writesFirst: true, did: ["sort"], accused: "puck_door", tidied: { id: "a", before: "b", after: "c" } }, "clue", at());
    expect(parseTutorial(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(parseTutorial({ status: "going", scene: "toString", did: "x" })).toMatchObject({ scene: "kind", did: [] });
    expect(parseTutorial(null)).toBe(NEW_TUTORIAL);
    expect(parseTutorial({ status: "odd" })).toBe(NEW_TUTORIAL);
  });
});
