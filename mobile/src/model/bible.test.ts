import { expect, it } from "vitest";
import { addEntry, bible, setValue } from "../../../src/model/bible";
import { bringHome, marksOf, readPages, takePages, writePages } from "../../../src/model/phone";
import { createEmptyProject } from "../../../src/model/project";
import type { BibleDoc } from "../store";
import { asBook, bibleMarkdown, edited } from "./bible";
import { bookFile, catchUp, readBook } from "./book";
import { foldIn, pageFile, spreadOut } from "./pages";

it("opens the book's Story Bible, sends it back, and catches up with the desktop", async () => {
  const made = createEmptyProject("The Crossing");
  const mara = addEntry(made.project, "character", "Mara");
  const desk = { project: setValue(mara.project, mara.id, "flaw", "Proud."), texts: made.texts };
  const book = await readBook(new Blob([await bookFile({ ...desk, at: desk.project.chapters[0].id }, "The Crossing")]));
  const page = spreadOut(book, book, []).find((doc): doc is BibleDoc => doc.mode === "bible")!;
  expect(page.bible.entries[0].name).toBe("Mara");
  const written: BibleDoc = { ...page, bible: edited(page.bible, (draft) => setValue(draft, mara.id, "need", "Forgiveness.")) };

  // On its own, and with the whole book.
  const file = readPages(writePages(pageFile(written, "")))!;
  expect(bible(takePages(desk.project, file, file.base).project).entries[0].values).toEqual({ flaw: "Proud.", need: "Forgiveness." });
  const whole = await readBook(new Blob([await bookFile(foldIn(book, [written]), "The Crossing")]));
  expect(whole.project.bible!.entries[0].values.need).toBe("Forgiveness.");
  const home = bringHome(desk, foldIn(book, [written]));
  expect(home.report.also).toEqual(["1 Story Bible entry updated"]);

  // The desktop has gone on writing, and the phone receives the book again.
  const later = { ...book, project: { ...setValue(desk.project, mara.id, "flaw", "Prouder."), phone: { base: marksOf(desk) } } };
  const { book: caught } = catchUp(foldIn(book, [written]), later);
  const again = spreadOut(caught, later, [written]).find((doc): doc is BibleDoc => doc.mode === "bible")!;
  expect(again.id).toBe(page.id);
  expect(again.bible.entries[0].values).toEqual({ flaw: "Prouder.", need: "Forgiveness." });
});

it("copies as Markdown", () => {
  const made = addEntry(asBook({ overview: { logline: "A ferry." }, themes: [], entries: [] }), "place", "The Ferry");
  expect(bibleMarkdown(made.project.bible!)).toBe("## Overview\n\n**Logline:** A ferry.\n\n## Places\n\n### The Ferry");
});
