import { describe, expect, it } from "vitest";
import { createEmptyProject, parseProject } from "./project";
import { DEFAULT_LAYOUT, SPRINT_LENGTHS, addSprint, clock, moveCard, normalizeLayout, parseDeskSprints, placeCard, sprintPace, summarize, type SprintRecord } from "./sprints";

const record = (patch: Partial<SprintRecord>): SprintRecord => ({ id: `s${Math.random()}`, at: Date.UTC(2026, 11, 21, 15), minutes: 25, seconds: 1500, words: 500, ended: "time", ...patch });

describe("writing sprints", () => {
  it("shows the time left as a clock", () => {
    expect(clock(25 * 60_000)).toBe("25:00");
    expect(clock(61_001)).toBe("1:02");
    expect(clock(3_900_000)).toBe("1:05:00");
    expect(clock(-5)).toBe("0:00");
  });

  it("works out words a minute, and nothing for a sprint of a moment", () => {
    expect(sprintPace(500, 1500)).toBe(20);
    expect(sprintPace(-30, 600)).toBe(0);
    expect(sprintPace(40, 3)).toBe(0);
  });

  it("totals a book's sprints, counting only longer ones for the fastest pace", () => {
    const day = (at: number) => new Date(at).toISOString().slice(0, 10);
    const sprints = [record({ words: 500 }), record({ words: 900, seconds: 1800 }), record({ words: 200, seconds: 60 }), record({ words: 300, at: Date.UTC(2026, 11, 20, 15) })];
    const summary = summarize(sprints, "2026-12-21", day);
    expect(summary).toMatchObject({ count: 4, words: 1900, bestWords: 900, bestPace: 30, today: { count: 3, words: 1600 } });
    expect(summarize([])).toMatchObject({ count: 0, bestWords: 0, bestPace: 0, averagePace: 0 });
  });

  it("keeps sprints with the book through save and load, dropping broken ones", () => {
    const { project } = createEmptyProject("Sprints");
    const kept = addSprint(project, record({ id: "a", target: 400 }));
    const loaded = parseProject(JSON.stringify({ ...kept, sprints: [...kept.sprints!, { id: "b", at: "soon" }, null] }));
    expect(loaded.sprints).toEqual([kept.sprints![0]]);
  });

  it("moves dashboard cards and always keeps each card once", () => {
    const layout = normalizeLayout(undefined);
    expect(layout).toEqual(["goals", "timer", "words", "pace"]);
    expect(moveCard(layout, "pace", 0)[0]).toBe("pace");
    expect(moveCard(layout, "goals", 3)).toEqual(["timer", "words", "goals", "pace"]);
    expect(moveCard(layout, "goals", 0)).toBe(layout);
    // Cards that were dropped from the dashboard, like the old sprint history, are left out.
    expect(normalizeLayout(["history", "pace", "records", "pace", "timer"])).toEqual(["pace", "timer", "goals", "words"]);
    expect(parseDeskSprints({ minutes: "x", target: -4, layout: ["words"] })).toEqual({ minutes: 15, target: 0, layout: ["words", "goals", "timer", "pace"], lengths: SPRINT_LENGTHS });
  });

  it("places a card among the shown ones, leaving hidden cards where they were", () => {
    const sprintsOnly = DEFAULT_LAYOUT.filter((id) => id !== "goals");
    // The goals box is hidden: moving the timer to the end puts it after the last shown card.
    expect(placeCard(DEFAULT_LAYOUT, "timer", null, sprintsOnly)).toEqual(["goals", "words", "pace", "timer"]);
    expect(placeCard(DEFAULT_LAYOUT, "pace", "timer", sprintsOnly)).toEqual(["goals", "pace", "timer", "words"]);
    expect(placeCard(DEFAULT_LAYOUT, "goals", null, ["goals"])).toBe(DEFAULT_LAYOUT);
  });

  it("offers 5 to 60 minute sprints", () => {
    expect(SPRINT_LENGTHS).toEqual([5, 10, 15, 30, 45, 60]);
  });
});
