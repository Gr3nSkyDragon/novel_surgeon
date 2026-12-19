import { describe, expect, it } from "vitest";
import { appendLog, editDelta, emptyHistory, recordEdit, summarize, verifyLog } from "./history";

describe("editDelta", () => {
  it("counts a word once while it is being typed", () => {
    let text = "The river";
    let added = 0;
    for (const next of ["The river ", "The river w", "The river wa", "The river was"]) {
      added += editDelta(text, next).added;
      text = next;
    }
    expect(added).toBe(1);
  });

  it("counts deletions and replacements", () => {
    expect(editDelta("one two three", "one three")).toEqual({ added: 0, removed: 1, inserted: 0 });
    expect(editDelta("one two", "one two three four five").added).toBe(3);
  });
});

describe("recordEdit", () => {
  it("tells typing from a large paste and buckets by hour", () => {
    const history = emptyHistory(0);
    const minute = { value: -1 };
    const at = new Date(2026, 0, 5, 21, 10).getTime();
    recordEdit(history, "", "A few words here", at, minute);
    const block = Array.from({ length: 60 }, (_, index) => `word${index}`).join(" ");
    recordEdit(history, "A few words here", `A few words here ${block}`, at + 1000, minute);
    const day = history.days["2026-01-05"];
    expect(day.typed).toBe(4);
    expect(day.pasted).toBe(60);
    expect(day.hours[21]).toBe(64);
    expect(day.minutes).toBe(1);
    const summary = summarize(history, at);
    expect(summary.bestDay?.added).toBe(64);
    expect(summary.currentStreak).toBe(1);
  });
});

describe("fingerprint log", () => {
  it("chains entries and notices tampering", async () => {
    const history = emptyHistory(0);
    expect(await appendLog(history, "First draft.", 1000)).toBe(true);
    expect(await appendLog(history, "First draft.", 2000)).toBe(false);
    expect(await appendLog(history, "First draft. More.", 3000)).toBe(true);
    expect(await verifyLog(history.log)).toBe(-1);
    history.log[0] = { ...history.log[0], words: 999 };
    expect(await verifyLog(history.log)).toBe(0);
  });
});
