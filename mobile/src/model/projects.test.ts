import { expect, test } from "vitest";
import { bringHome, sameOutline } from "../../../src/model/phone";
import { outlineOf } from "../../../src/model/outlinePlan";
import { createEmptyProject } from "../../../src/model/project";
import { packBook } from "../../../src/storage/bookFile";
import { memoryStore } from "../../../src/storage/memory";
import { saveStudio } from "../../../src/storage/projectIO";
import { addIdea, patchIdeas } from "./board";
import { readBook } from "./book";
import { newDoc, type BoardDoc, type Doc, type Mode, type NotesDoc, type OutlineDoc, type ScratchDoc, type WriteDoc } from "./docs";
import { foldIn, outlineChanged, spreadOut } from "./pages";
import { addLoose, arrange, looseIn, LOOSE, moveInto, newPage, projectOf, settled, type Shelf } from "./projects";

async function fromDesk(title: string, pad = ""): Promise<{ doc: WriteDoc; pages: Doc[] }> {
  const { project, texts } = createEmptyProject(title);
  const store = memoryStore();
  const book = { ...project, ...(pad ? { pad } : {}) };
  await saveStudio(store, book, texts);
  const { snapshots: _, ...read } = await readBook(new Blob([(await packBook(store, book)) as Uint8Array<ArrayBuffer>]));
  const doc: WriteDoc = { ...(newDoc("write") as WriteDoc), ...read, title };
  return { doc, pages: spreadOut(doc, doc, []) };
}
const opened = (shelf: Shelf, mode: Mode) => shelf.docs.find((doc) => doc.id === shelf.opens[shelf.project][mode])!;

test("each project opens with its own page in every tab", async () => {
  const [river, bell] = [await fromDesk("River", "Gulls"), await fromDesk("Bell")];
  let shelf = settled({ mode: "scratch", project: river.doc.id, opens: {}, docs: [river.doc, ...river.pages, bell.doc, ...bell.pages] });
  expect((opened(shelf, "scratch") as ScratchDoc).text).toBe("Gulls");
  shelf = settled({ ...shelf, project: bell.doc.id });
  expect((opened(shelf, "scratch") as ScratchDoc).text).toBe("");
  for (const mode of ["scratch", "notes", "write", "outline", "board", "bible"] as Mode[]) expect(projectOf(opened(shelf, mode))).toBe(bell.doc.id);
  // Loose pages have no book.
  shelf = settled({ ...shelf, mode: "write", project: LOOSE });
  expect([shelf.mode, shelf.opens[LOOSE].write]).toEqual(["scratch", undefined]);
  expect(projectOf(opened(shelf, "notes"))).toBe(LOOSE);
});

test("work from before there were projects goes to its book, and the rest stays loose", async () => {
  const river = await fromDesk("River", "Gulls");
  const old = river.pages.map(({ book: _, ...page }) => page as Doc);
  const mine: ScratchDoc = { ...(newDoc("scratch") as ScratchDoc), text: "Milk" };
  const pad = old.find((doc) => doc.mode === "scratch")!;
  const shelf = arrange({ mode: "scratch", open: { scratch: mine.id, write: river.doc.id }, docs: [mine, newDoc("write"), newDoc("board"), river.doc, ...old] });
  expect(shelf.project).toBe(LOOSE);
  expect((opened(shelf, "scratch") as ScratchDoc).text).toBe("Milk");
  expect(shelf.docs.filter((doc) => doc.mode === "write")).toHaveLength(1);
  expect(projectOf(shelf.docs.find((doc) => doc.id === pad.id)!)).toBe(river.doc.id);
  // Put away and opened again, it is the same.
  expect(arrange(JSON.parse(JSON.stringify(shelf)))).toEqual(JSON.parse(JSON.stringify(shelf)));
});

test("a new phone starts in a project of its own, and deleting the last one leaves another", () => {
  const shelf = arrange({});
  expect(shelf.docs.filter((doc) => doc.mode === "write").map((doc) => doc.id)).toEqual([shelf.project]);
  const after = settled({ ...shelf, docs: [] });
  expect(after.project).not.toBe(shelf.project);
  expect(opened(after, "scratch")).toBeDefined();
});

test("a page or a board begun in a project goes home with it, and only there", async () => {
  const [river, bell] = [await fromDesk("River"), await fromDesk("Bell")];
  const made = addIdea((newDoc("board") as BoardDoc).canvas, { x: 0, y: 0 }, "#c4842d");
  const board: BoardDoc = { ...(newPage("board", river.doc) as BoardDoc), title: "Cast", canvas: patchIdeas(made.canvas, [made.id], () => ({ text: "Mara" })) };
  const pages = river.pages.map((page): Doc => (page.mode === "scratch" ? { ...page, text: "A boat" } : page));
  const docs = [...pages, board, ...bell.pages];
  const home = bringHome({ project: river.doc.project, texts: river.doc.texts }, foldIn(river.doc, docs));
  expect(home.project.pad).toBe("A boat");
  expect(home.project.boards.find((item) => item.id === board.id)?.nodes[0].label).toBe("Mara");
  expect(foldIn(bell.doc, docs).project.boards.some((item) => item.id === board.id)).toBe(false);
  // The next copy from the desktop has the board, and it is still one board here.
  const next = spreadOut({ ...river.doc, project: home.project }, { ...river.doc, project: home.project }, docs);
  expect(next.filter((page) => page.mode === "board" && page.title === "Cast").map((page) => page.id)).toEqual([board.id]);
});

test("the outline goes along only when it was changed", async () => {
  const { pages, doc } = await fromDesk("River");
  const outline = pages.find((page): page is OutlineDoc => page.mode === "outline")!;
  expect(outlineChanged(outline)).toBeNull();
  const changed = outlineChanged({ ...outline, points: [...outline.points, { id: "x", text: "A storm", depth: 2 }] })!;
  expect(changed[0].chapters[0].beats).toEqual(["A storm"]);
  expect(sameOutline(changed, outlineOf(doc.project))).toBe(false);
  expect(sameOutline(changed, changed.map((act) => ({ ...act, id: undefined })))).toBe(true);
});

test("a loose page moves into a project without losing anything", async () => {
  const { doc, pages } = await fromDesk("River", "Gulls");
  const pad: ScratchDoc = { ...(newDoc("scratch") as ScratchDoc), title: "Bus", text: "A boat" };
  const notes: NotesDoc = { ...(newDoc("notes") as NotesDoc), notes: [{ id: "n", text: "Bells", createdAt: 1, recordings: [{ id: "r", seconds: 1, createdAt: 1 }] }] };
  const board: BoardDoc = { ...(newDoc("board") as BoardDoc), title: "Cast" };
  let docs: Doc[] = [doc, ...pages, pad, notes, board];
  for (const page of [pad, notes, board]) docs = moveInto(docs, page, doc);
  expect(docs.filter((item) => projectOf(item) === LOOSE)).toEqual([]);
  expect((docs.find((item) => item.mode === "scratch") as ScratchDoc).text).toBe("Gulls\n\nBus\n\nA boat");
  expect((docs.find((item) => item.mode === "notes") as NotesDoc).notes).toEqual(notes.notes);
  expect(docs.some((item) => item.id === board.id)).toBe(true);
});

test("words kept as a loose page go in the project's book, or stay a page of their own", async () => {
  const { doc, pages } = await fromDesk("River");
  const { docs, id } = addLoose([doc, ...pages], "Gulls over the pier", "joined", doc);
  const book = docs.find((item) => item.id === doc.id) as WriteDoc;
  expect(looseIn(book).map((page) => [page.id, page.title])).toEqual([[id, "Gulls over the pier"]]);
  expect(bringHome({ project: doc.project, texts: doc.texts }, foldIn(book, docs)).project.loose).toHaveLength(1);
  const none = addLoose([doc], "Milk", "joined");
  const [page] = none.docs;
  expect(page.id).toBe(none.id);
  expect([page.mode, projectOf(page), (page as ScratchDoc).text]).toEqual(["scratch", LOOSE, "Milk"]);
});
