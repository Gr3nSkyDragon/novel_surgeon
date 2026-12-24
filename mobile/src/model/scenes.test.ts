import { expect, test } from "vitest";
import { addEntry, removeEntry } from "../../../src/model/bible";
import { bringHome } from "../../../src/model/phone";
import { snapshotMarks } from "../../../src/model/phoneSnapshots";
import { createEmptyProject } from "../../../src/model/project";
import { setScene } from "../../../src/model/scenes";
import { addSetup } from "../../../src/model/setups";
import type { Project } from "../../../src/model/types";
import { packBook, unpackBook, writeBook } from "../../../src/storage/bookFile";
import { memoryStore } from "../../../src/storage/memory";
import { loadStudio, saveStudio } from "../../../src/storage/projectIO";
import { listSnapshots, saveSnapshot, writeSnapshotFile } from "../../../src/storage/snapshots";
import { joinSnapshots } from "../snaps";
import type { OutlineDoc, WriteDoc } from "../store";
import { asBook, edited } from "./bible";
import { bookFile, readBook } from "./book";
import { agree, foldIn, spreadOut } from "./pages";
import { addScene, changeScene, introduce, sceneStart, setBeatText, shiftScene, withCast } from "./scenes";

async function deskCopy() {
  const start = createEmptyProject("River");
  const id = start.project.chapters[0].id;
  let project: Project = { ...start.project, chapters: [{ ...start.project.chapters[0], beats: [{ id: "a", text: "She crosses" }, { id: "b", text: "The bell" }] }] };
  project = addEntry(project, "character", "Mara").project;
  const texts = { [id]: "One.\n\nStill one.\n\n---\n\nTwo." };
  const store = memoryStore();
  await saveStudio(store, project, texts);
  await saveSnapshot(store, id, "First draft", "Old.", 5);
  return { id, project, texts, store, file: new Blob([(await packBook(store, project, { phone: true })) as Uint8Array<ArrayBuffer>]) };
}
const opened = async (bytes: Uint8Array<ArrayBuffer>) => {
  const store = memoryStore();
  await writeBook(store, (await unpackBook(bytes)).files);
  return { ...(await loadStudio(store)), store };
};
const written = (book: Awaited<ReturnType<typeof readBook>>): WriteDoc => {
  const { snapshots: _, ...rest } = book;
  return { id: "w", title: "River", updatedAt: 0, mode: "write", ...rest };
};

test("scenes, setups, a new character and snapshots go home with the book", async () => {
  const desk = await deskCopy();
  const book = await readBook(desk.file);
  expect(Object.values(book.snapshots)).toHaveLength(1);
  let doc = written(book);
  let docs = spreadOut(book, book, []);
  const made = introduce(doc, docs, "character", "Tom");
  docs = docs.map((item) => (item.id === made.doc.id ? (made.doc as typeof item) : item));
  expect(withCast(doc, docs).bible!.entries.map((entry) => entry.name)).toEqual(["Mara", "Tom"]);
  doc = changeScene(doc, { chapterId: desk.id, index: 1 }, (project, beatId) => setScene(project, desk.id, beatId, { pov: made.id, status: "draft" }));
  doc = changeScene(doc, { chapterId: desk.id, index: 0 }, (project, beatId) => addSetup(project, beatId, "The rope").project);
  doc = addScene(doc, desk.id, "Morning").book;
  doc = shiftScene(doc, { chapterId: desk.id, index: 1 }, -1)!.book;
  const path = `snapshots/${desk.id}/snap_new.md`;
  const sent = await opened(await bookFile(foldIn(doc, docs), "River", desk.file, [], { ...book.snapshots, [path]: writeSnapshotFile({ name: "On the bus", at: 9, prose: "New." }) }));
  expect((await listSnapshots(sent.store, desk.id)).map((item) => item.name)).toEqual(["On the bus", "First draft"]);

  const home = bringHome(desk, sent);
  expect(home.project.chapters[0].beats).toEqual([{ id: "b", text: "The bell", scene: { pov: made.id, status: "draft" } }, { id: "a", text: "She crosses" }, { id: expect.any(String), text: "Morning" }]);
  expect(home.texts[desk.id].trim()).toBe("Two.\n\n---\n\nOne.\n\nStill one.");
  expect(home.project.setups).toMatchObject([{ text: "The rope", from: "a" }]);
  expect(home.project.bible!.entries.map((entry) => entry.name)).toEqual(["Mara", "Tom"]);
});

test("a beat's words are the same in Scenes and in the outline, whichever changed", async () => {
  const book = await readBook((await deskCopy()).file);
  const doc = written(book);
  const outline = spreadOut(book, book, []).find((item): item is OutlineDoc => item.mode === "outline")!;
  const changed = { ...doc, project: setBeatText(doc.project, "b", "Two bells") };
  const after = agree([changed, outline], changed)[1] as OutlineDoc;
  expect(after.points.map((point) => point.text)).toContain("Two bells");
  const rewritten = { ...after, points: after.points.map((point) => (point.id === "b" ? { ...point, text: "No bell" } : point)) };
  expect((agree([changed, rewritten], rewritten)[0] as WriteDoc).project.chapters[0].beats[1].text).toBe("No bell");
  // Nothing to change is nothing changed.
  const same = [doc, outline];
  expect(agree(same, doc)).toBe(same);
});

test("moves scenes between chapters, and finds where one starts", async () => {
  const book = await readBook((await deskCopy()).file);
  const [id] = book.project.chapters.map((chapter) => chapter.id);
  expect(sceneStart(book.texts[id], 1)).toBe(3);
  expect(shiftScene(book, { chapterId: id, index: 0 }, -1)).toBeNull();
  expect(shiftScene(book, { chapterId: id, index: 1 }, 1)).toBeNull();
  expect(shiftScene(book, { chapterId: id, index: 0 }, 1)!.spot).toEqual({ chapterId: id, index: 1 });
});

test("a newer copy keeps snapshots taken here, and one deleted here stays deleted", () => {
  const file = (name: string) => writeSnapshotFile({ name, at: 1, prose: "Words." });
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => `snapshots/ch/${id}.md`);
  const desk = { [a]: file("A"), [b]: file("B") };
  const kept = joinSnapshots({ [a]: null, [b]: file("B"), [c]: file("Mine") }, { ...desk, [d]: file("D") }, snapshotMarks(desk), {});
  expect(kept).toEqual({ [a]: null, [b]: file("B"), [c]: file("Mine"), [d]: file("D") });
});

test("an entry can be deleted from a page that is only a Story Bible", () => {
  const made = addEntry(asBook({ overview: {}, themes: [], entries: [] }), "character", "Mara");
  expect(edited(made.project.bible!, (book) => removeEntry(book, made.id)).entries).toEqual([]);
});
