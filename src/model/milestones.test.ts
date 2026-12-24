import { describe, expect, it } from "vitest";
import { milestoneNote, milestoneRows, parseBookGoals, reachMilestones, type BookGoals } from "./goals";
import { createSample } from "./sample";
import { finishedChapters } from "./serial";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

const goals: BookGoals = {
  milestones: [
    { id: "a", name: "Off to readers" },
    { id: "b", name: "Draft", due: "2027-01-10", target: { of: "words", count: 10_000 } },
    { id: "c", name: "Act one", due: "2027-01-03", target: { of: "chapters", count: 4 } },
  ],
};

describe("milestones", () => {
  it("puts the next one due first, and says what it takes each day", () => {
    const rows = milestoneRows(goals, { words: 9_001, chapters: 1 }, "2027-01-04");
    expect(rows.map((row) => row.milestone.id)).toEqual(["c", "b", "a"]);
    expect(milestoneNote(rows[0])).toBe("1 day late");
    expect(rows[1]).toMatchObject({ percent: 90, daysLeft: 6, perDay: 143 });
    expect(milestoneNote(rows[1])).toBe("6 days left, 143 words a day");
    expect(milestoneNote(rows[2])).toBe("");
  });

  it("never says 100% before it is there", () => {
    expect(milestoneRows(goals, { words: 9_999, chapters: 0 }, "2027-01-04").find((row) => row.milestone.id === "b")?.percent).toBe(99);
  });

  it("writes down the day it is reached, and keeps it when words are cut", () => {
    const reached = reachMilestones(goals, { words: 10_000, chapters: 0 }, "2027-01-05");
    expect(reached.milestones?.map((item) => item.done)).toEqual([undefined, "2027-01-05", undefined]);
    expect(reachMilestones(reached, { words: 10_500, chapters: 0 }, "2027-01-06")).toBe(reached);
    const cut = milestoneRows(reached, { words: 8_000, chapters: 0 }, "2027-01-07");
    expect(cut.at(-1)).toMatchObject({ reached: true, percent: 100 });
    expect(reachMilestones(goals, { words: 1, chapters: 0 }, "2027-01-05")).toBe(goals);
  });

  it("doesn't count a target that hasn't been filled in", () => {
    const blank: BookGoals = { milestones: [{ id: "a", name: "", target: { of: "words", count: 0 } }] };
    expect(milestoneRows(blank, { words: 500, chapters: 0 }, "2027-01-05")[0].reached).toBe(false);
  });

  it("comes back from the book's file, without what makes no sense", () => {
    expect(parseBookGoals(JSON.parse(JSON.stringify(goals)))).toEqual(goals);
    expect(parseBookGoals({ milestones: [{ id: "a", name: 3, due: "soon", target: { of: "pages", count: 4 } }, { id: "a" }, null, "x"] })).toEqual({ milestones: [{ id: "a", name: "" }] });
    expect(parseBookGoals({ milestones: [] })).toBeUndefined();
  });

  it("counts a chapter once all its scenes are done, or the writer says so", () => {
    const { project } = createSample();
    const [first, second] = manuscriptOrder(project);
    const bare: Project = { ...project, serial: undefined, chapters: project.chapters.map((chapter) => ({ ...chapter, beats: [] })) };
    expect(finishedChapters(bare)).toBe(0);
    const done: Project = {
      ...bare,
      chapters: bare.chapters.map((chapter) => (chapter.id === first ? { ...chapter, beats: [{ id: "x", text: "", scene: { status: "done" as const } }] } : chapter)) as Project["chapters"],
      serial: { days: [], format: "rich", posts: { [second]: { finished: true } } },
    };
    expect(finishedChapters(done)).toBe(2);
  });
});
