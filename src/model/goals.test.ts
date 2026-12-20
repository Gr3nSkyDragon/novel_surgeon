import { describe, expect, it } from "vitest";
import { dayWords, lastWritingDays, noteDay, writingDay } from "./goals";
import { pagePlan, roman } from "./pageNumbers";
import { createSample } from "./sample";
import { addChapter, renameChapter } from "./project";
import { coverSize } from "./kdpCover";
import { moveBookToShelf, moveShelf, parseShelves, placeBook, placeInOrder, tidyOrder, tidyShelves, unshelvedIds } from "./shelves";

describe("writing day", () => {
  it("keeps yesterday's date until the end-of-day hour, even after midnight", () => {
    expect(writingDay(new Date(2026, 11, 20, 1, 30), 0)).toBe("2026-12-20");
    expect(writingDay(new Date(2026, 11, 20, 1, 30), 3)).toBe("2026-12-19");
    expect(writingDay(new Date(2026, 11, 20, 3, 0), 3)).toBe("2026-12-20");
  });

  it("counts only the words added after the day was opened", () => {
    const seeded = noteDay(undefined, "2026-12-20", 1200, true);
    expect(dayWords(seeded.days?.["2026-12-20"])).toBe(0);
    const written = noteDay(seeded, "2026-12-20", 1450);
    expect(dayWords(written.days?.["2026-12-20"])).toBe(250);
  });

  it("lists the last thirty writing days for the progress chart", () => {
    const days = lastWritingDays(0, 30, new Date(2026, 11, 20, 15, 0));
    expect(days).toHaveLength(30);
    expect(days[0]).toBe("2026-11-21");
    expect(days[29]).toBe("2026-12-20");
  });
});

describe("page numbers", () => {
  it("writes lowercase roman numerals", () => {
    expect(roman(1)).toBe("i");
    expect(roman(4)).toBe("iv");
    expect(roman(9)).toBe("ix");
  });

  it("starts page 1 on chapter 1 when a prologue is present, unless asked otherwise", () => {
    const { project } = createSample();
    const added = addChapter(project, "Prologue");
    const withPrologue = renameChapter(added.project, added.id, "Prologue");
    const moved = {
      ...withPrologue,
      acts: withPrologue.acts.map((act, index) =>
        index === 0 ? { ...act, chapterIds: [added.id, ...act.chapterIds.filter((id) => id !== added.id)] } : { ...act, chapterIds: act.chapterIds.filter((id) => id !== added.id) },
      ),
    };
    const plan = pagePlan(moved);
    expect(plan.romanPrologue).toBe(true);
    expect(plan.prologueIds).toEqual([added.id]);
    expect(plan.pageOneId).not.toBe(added.id);
    expect(pagePlan({ ...moved, print: { pageOne: "prologue" } }).pageOneId).toBe(added.id);
  });
});

describe("KDP cover", () => {
  it("sizes a 6 × 9 cream wrap of 300 pages the way KDP does", () => {
    const size = coverSize("trade", "cream", 300);
    expect(size.spine).toBeCloseTo(0.75);
    expect(size.width).toBeCloseTo(13);
    expect(size.height).toBeCloseTo(9.25);
  });
});

describe("shelves", () => {
  it("keeps each book on one shelf and lists the rest as unshelved", () => {
    const shelves = parseShelves({
      shelves: [
        { id: "wip", name: "Drafts", bookIds: ["a", "b", "a"] },
        { id: "done", name: "Done", bookIds: ["b", "gone"] },
      ],
    });
    const tidy = tidyShelves(shelves, ["a", "b", "c"]);
    expect(tidy[0].bookIds).toEqual(["a", "b"]);
    expect(tidy[1].bookIds).toEqual([]);
    expect(unshelvedIds(tidy, ["a", "b", "c"])).toEqual(["c"]);
    expect(moveBookToShelf(tidy, "a", "done")[1].bookIds).toEqual(["a"]);
    expect(placeBook(tidy, "c", "wip", "b")[0].bookIds).toEqual(["a", "c", "b"]);
    expect(moveShelf(tidy, "done", "wip").map((shelf) => shelf.id)).toEqual(["done", "wip"]);
    expect(moveShelf(tidy, "wip", "done", true).map((shelf) => shelf.id)).toEqual(["done", "wip"]);
    expect(tidyOrder(["c", "a"], ["a", "b", "c"])).toEqual(["c", "a", "b"]);
    expect(placeInOrder(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
    expect(unshelvedIds(tidy, ["a", "b", "c"], ["c", "a"])).toEqual(["c"]);
  });
});
