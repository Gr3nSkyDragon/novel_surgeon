import { describe, expect, test } from "vitest";
import { bringHome, joinOutline, readPages, takePages, writePages, pageMarks } from "../../../src/model/phone";
import { outlineOf, planFromOutline } from "../../../src/model/outlinePlan";
import { createEmptyProject, parseProject } from "../../../src/model/project";
import type { Board, Project } from "../../../src/model/types";
import { packBook, unpackBook, writeBook } from "../../../src/storage/bookFile";
import { memoryStore } from "../../../src/storage/memory";
import { loadStudio, saveStudio } from "../../../src/storage/projectIO";
import { parseBoards } from "../../../src/model/board";
import { addIdea, emptyCanvas, patchIdeas, removeIdeas, toggleLink, withPicture, withoutPicture } from "./board";
import { bookFile, catchUp, readBook } from "./book";
import type { BoardDoc, NotesDoc, OutlineDoc, ScratchDoc } from "../store";
import { STRUCTURES } from "../../../src/model/structures";
import { boardFrom, canvasOf, foldIn, pageFile, spreadOut, templatePoints } from "./pages";

/** A board using everything the desktop can put on one. */
const board: Board = {
  id: "b1",
  name: "Cast",
  kind: "brainstorm",
  nodes: [
    { id: "n1", kind: "major", label: "Mara", text: "", tagIds: [], x: 13, y: 27, color: "#3d7ea6", scale: 1.4 },
    { id: "n2", kind: "sub", label: "Fear", text: "Water.\nAlways.", tagIds: ["n1"], x: 301, y: 90 },
    { id: "n3", kind: "image", label: "", text: "The ferry", tagIds: [], x: 40, y: 333, image: "assets/ferry.png", w: 251, h: 177 },
  ],
  links: [
    { id: "l1", source: "n1", target: "n3", sourceHandle: "bottom", targetHandle: "top", bend: { x: 4, y: 9 } },
    { id: "l2", source: "n3", target: "n1" },
  ],
  bends: { n1__n2: { x: 5, y: 5 } },
  groups: [{ id: "g", name: "River", color: "#4f8f6a", nodeIds: ["n1", "n3"] }],
};
const print = (item: Board) => pageMarks({ notes: [], boards: [item], pads: [] })[item.id].text;

describe("boards", () => {
  test("one that was only looked at goes back exactly as it came", () => {
    expect(print(boardFrom(canvasOf(board), "b1", "Cast", board))).toBe(print(board));
  });

  test("only what was changed is different, and the desktop's own touches stay", () => {
    let canvas = patchIdeas(canvasOf(board), ["n2"], (idea) => ({ x: idea.x + 10, text: "Fear\nHeights." }));
    canvas = patchIdeas(canvas, ["n3"], () => ({ scale: 2 }));
    const added = addIdea(canvas, { x: 100, y: 100 }, "#c4842d");
    canvas = toggleLink(patchIdeas(added.canvas, [added.id], () => ({ text: "A bell" })), "n2", added.id);
    const back = boardFrom(canvas, "b1", "Cast", board);
    expect(back.nodes[0]).toEqual(board.nodes[0]);
    expect(back.nodes[1]).toEqual({ ...board.nodes[1], x: 315, text: "Heights." });
    expect(back.nodes[2]).toEqual({ ...board.nodes[2], w: 502, h: 354 });
    expect(back.nodes[3]).toMatchObject({ kind: "major", label: "A bell" });
    expect(back.links!.slice(0, 2)).toEqual(board.links);
    expect(back.links).toHaveLength(3);
    // Unlinking two ideas takes away every line between them, and deleting one takes its own.
    expect(boardFrom(toggleLink(canvas, "n1", "n3"), "b1", "Cast", board).links!.map((link) => link.id)).toEqual([back.links![2].id]);
    const without = boardFrom(removeIdeas(canvas, ["n1"]), "b1", "Cast", board);
    expect(without.nodes[1 - 1].tagIds).toEqual([]);
    expect(without.groups![0].nodeIds).toEqual(["n3"]);
  });

  test("one made here keeps its layout, sizes, links and groups, and reads back the same", () => {
    let { canvas, id } = addIdea(emptyCanvas(), { x: 0, y: 0 }, "#c4842d");
    canvas = patchIdeas(canvas, [id], () => ({ text: "Mara", scale: 2 }));
    const other = addIdea(canvas, { x: 200, y: -80 }, "#3d7ea6");
    canvas = toggleLink(patchIdeas(other.canvas, [other.id], () => ({ text: "She has not been back to the river since the winter it froze." })), id, other.id);
    canvas = { ...canvas, groups: [{ id: "g", name: "Now", color: "#4f8f6a", ideaIds: [id, other.id] }] };
    const again = canvasOf(boardFrom(canvas, "new", "Ideas"));
    expect(again.ideas).toEqual(canvas.ideas);
    expect(again.groups).toEqual(canvas.groups);
    expect(again.links).toHaveLength(1);
  });
});

const ART = new Uint8Array([137, 80, 78, 71, 0, 255, 254]);
/** Every kind of decoration a book can have, and one from a later version of the desktop. */
const LOOKS = {
  theme: { chrome: "dark", accent: "sage", paper: "sepia", paperHex: "#f4ecd8", page: { dropCap: "own-1", sceneOrnament: "own-2", headOrnament: "vine", tailOrnament: "knot", font: "own-font" } },
  own: { pieces: [{ id: "own-2", name: "My knot", use: "scene", w: 120, h: 40, file: "knot.png", tint: true }], fonts: [{ id: "own-1", name: "Caps", file: "caps.woff2" }] },
  front: { dedication: { text: "For M." }, contents: { heading: "In this book" } },
  print: { pageOne: "prologue", trim: "6x9" },
  coverInExports: false,
  colorTags: [{ id: "t", name: "Mara", hex: "#112233" }],
  somethingNew: { shine: 3 },
};

async function deskFile(change: (project: Project) => Project = (project) => project) {
  const empty = createEmptyProject("The Crossing");
  const raw = { ...empty.project, ...LOOKS, boards: [board], pad: "a\nb", scratch: [{ id: "s1", text: "Ask about bells", createdAt: 5, color: "#e0b83a", page: "outline" }] };
  const project = change(parseProject(JSON.stringify(raw)));
  project.chapters[0] = { ...project.chapters[0], synopsis: "She crosses.", beats: [{ id: "x", text: "The bell" }] };
  const texts = { [project.chapters[0].id]: "One.\n\n---\n\nTwo." };
  const store = memoryStore();
  await saveStudio(store, project, texts);
  for (const file of ["knot.png", "caps.woff2", "ferry.png", "cover.jpg"]) await store.writeBytes(`assets/${file}`, ART);
  return { project, texts, file: new Blob([new Uint8Array(await packBook(store, project))]) };
}
const opened = async (bytes: Uint8Array) => {
  const { files } = await unpackBook(bytes);
  const store = memoryStore();
  await writeBook(store, files);
  return { ...(await loadStudio(store)), files };
};
const look = (project: Project) => JSON.stringify(Object.keys(LOOKS).map((part) => (project as never)[part]));

describe("a decorated book", () => {
  test("comes back with every ornament, drop cap, font, page and picture file as it was", async () => {
    const desk = await deskFile();
    const book = await readBook(desk.file);
    const written = { ...book, texts: { [book.at]: "One, changed.\n\n---\n\nTwo." } };
    const back = await opened(await bookFile(written, "The Crossing", desk.file));
    expect(look(back.project)).toBe(look(desk.project));
    for (const file of ["knot.png", "caps.woff2", "ferry.png", "cover.jpg"]) expect(back.files.find((item) => item.path === `assets/${file}`)?.bytes).toEqual(ART);
    // And brought into the desktop's own copy, the look there is the desktop's, even if it has changed since.
    const since = { ...desk.project, theme: { ...desk.project.theme, page: { dropCap: "newer" } as never } };
    const home = bringHome({ project: since, texts: desk.texts }, back);
    expect(home.project.theme).toEqual(since.theme);
    expect(home.project.own).toEqual(since.own);
    expect(home.texts[book.at]).toContain("changed");
  });

  test("gets its look back even if something here has lost it", async () => {
    const desk = await deskFile();
    const book = await readBook(desk.file);
    const { own: _, front: __, ...bare } = book.project;
    const stripped = { ...book, project: { ...bare, theme: { chrome: "light" } as never, print: { pageOne: "chapter1" as const } } };
    const back = await opened(await bookFile(stripped, "The Crossing", null));
    expect(look(back.project)).toBe(look(desk.project));
  });

  test("a book opened before the look was remembered takes it from its file", async () => {
    const desk = await deskFile();
    const { look: _, ...older } = await readBook(desk.file);
    const back = await opened(await bookFile({ ...older, project: { ...older.project, own: undefined } }, "The Crossing", desk.file));
    expect(look(back.project)).toBe(look(desk.project));
  });

  test("a newer copy brings its newer look", async () => {
    const book = await readBook((await deskFile()).file);
    const next = await deskFile((project) => ({ ...project, chapters: book.project.chapters, acts: book.project.acts, coverInExports: undefined }));
    expect(JSON.parse(catchUp(book, await readBook(next.file)).book.look!).coverInExports).toBeUndefined();
  });
});

describe("a desktop book's pages", () => {
  test("open in each tab, and go back unchanged when nothing was done", async () => {
    const desk = await deskFile();
    const book = await readBook(desk.file);
    const pages = spreadOut(book, book, []);
    expect(pages.map((page) => page.mode)).toEqual(["notes", "scratch", "board", "outline", "bible"]);
    for (const page of pages.filter((item) => item.mode !== "outline")) {
      const file = readPages(writePages(pageFile(page, page.title)))!;
      expect(takePages(desk.project, file, file.base).news).toEqual([]);
    }
    const home = bringHome(desk, await opened(await bookFile(foldIn(book, pages), "The Crossing", desk.file)));
    expect(home.report).toEqual({ updated: [], added: [], both: [], kept: [], removed: [], clashes: 0, also: [] });
  });

  test("changes reach the desktop, alone or with the book, and a newer copy keeps them", async () => {
    const desk = await deskFile();
    const book = await readBook(desk.file);
    const [notes, pad, cast, outline] = spreadOut(book, book, []) as [NotesDoc, ScratchDoc, BoardDoc, OutlineDoc];
    const kept = { id: "r", seconds: 3, createdAt: 9 };
    const mine = [
      { ...notes, notes: [{ id: "new", text: "From the bus", createdAt: 8, recordings: [kept] }, { ...notes.notes[0], text: "Ask about the bells" }] },
      { ...pad, text: "a\nb\nc" },
      { ...cast, canvas: patchIdeas(cast.canvas, ["n1"], () => ({ text: "Mara Vey" })) },
      { ...outline, points: outline.points.map((point) => (point.text === "The bell" ? { ...point, text: "Two bells" } : point)) },
    ];
    const check = (project: Project) => {
      expect(project.scratch).toMatchObject([{ text: "From the bus" }, { text: "Ask about the bells", color: "#e0b83a", page: "outline" }]);
      expect(project.pad).toBe("a\nb\nc");
      expect(project.boards.find((item) => item.id === "b1")!.nodes[0]).toMatchObject({ label: "Mara Vey", scale: 1.4 });
    };
    let alone = desk.project;
    for (const page of mine.slice(0, 3)) {
      const file = readPages(writePages(pageFile(page, page.title)))!;
      alone = takePages(alone, file, file.base).project;
    }
    check(alone);
    const together = bringHome(desk, await opened(await bookFile(foldIn(book, mine), "The Crossing", desk.file)));
    check(together.project);

    const sent = readPages(writePages(pageFile(mine[3], "")))!.outline!;
    const plan = planFromOutline(desk.project, desk.texts, joinOutline(desk.project, sent));
    expect(plan.cut).toEqual([]);
    expect(plan.project.chapters[0]).toMatchObject({ synopsis: "She crosses.", beats: [{ text: "Two bells" }] });

    // The desktop's copy moves on, and is opened here again.
    const newer = await readBook((await deskFile((project) => ({ ...project, chapters: book.project.chapters, acts: book.project.acts, pad: "a\nb\ndesk" }))).file);
    const caught = catchUp(foldIn({ ...book }, mine), newer).book;
    const after = spreadOut(caught, newer, mine) as [NotesDoc, ScratchDoc, BoardDoc, OutlineDoc];
    expect(after.map((page) => page.id).slice(0, 4)).toEqual(mine.map((page) => page.id));
    expect(after[0].notes.map((note) => [note.text, note.recordings.length])).toEqual([["From the bus", 1], ["Ask about the bells", 0]]);
    expect(after[1].text.split("\n").filter(Boolean)).toEqual(["a", "b", "desk", "c"]);
    expect(after[2].canvas.ideas[0].text).toBe("Mara Vey");
    expect(after[3].points.map((point) => point.text)).toContain("Two bells");
    expect(outlineOf(caught.project)).toHaveLength(1);
  });

  test("a page made here goes into whichever book is open", () => {
    const { project } = createEmptyProject("Another");
    const doc: OutlineDoc = { id: "o", title: "", updatedAt: 0, mode: "outline", points: [{ id: "1", text: "The Ferry", depth: 0 }, { id: "2", text: "She pays", depth: 1 }] };
    const { outline } = readPages(writePages(pageFile(doc, "")))!;
    const plan = planFromOutline(project, {}, joinOutline(project, outline!));
    expect(plan.project.chapters.at(-1)).toMatchObject({ title: "The Ferry", beats: [{ text: "She pays" }] });
  });

  test("one started from a template takes its acts, chapters and what each is for to the desktop", () => {
    const freytag = STRUCTURES.find((structure) => structure.id === "freytags-pyramid")!;
    const points = templatePoints(freytag);
    expect(points[0]).toMatchObject({ text: freytag.acts[0].title, depth: 0 });
    expect(points[1]).toMatchObject({ text: freytag.acts[0].beats[0][0], note: freytag.acts[0].beats[0][1], depth: 1 });
    expect(points.some((point) => point.depth > 1)).toBe(false);
    const { project } = createEmptyProject("Another");
    for (const home of [undefined, { title: "Another", chapters: project.chapters.map((chapter) => chapter.id), base: {}, outline: outlineOf(project) }]) {
      const doc: OutlineDoc = { id: "o", title: "", updatedAt: 0, mode: "outline", points, ...(home ? { home } : {}) };
      const { outline } = readPages(writePages(pageFile(doc, "")))!;
      const next = planFromOutline(project, {}, joinOutline(project, outline!)).project;
      for (const [name, about] of freytag.acts.flatMap((act) => act.beats)) expect(next.chapters.find((chapter) => chapter.title === name)?.synopsis).toBe(about);
      expect(next.acts.map((act) => act.title)).toEqual(expect.arrayContaining(freytag.acts.map((act) => act.title)));
    }
  });
});

test("a picture added on the phone becomes a picture on the desktop, and keeps its links", () => {
  const picture = "assets/0123456789abcdef01234567.jpg";
  const made = addIdea(emptyCanvas(), { x: 100, y: 200 }, "#3d7ea6");
  const board = boardFrom(withPicture(patchIdeas(made.canvas, [made.id], () => ({ text: "The harbor" })), made.id, picture, 1.5), "b", "Places");
  expect(board.nodes[0]).toMatchObject({ kind: "image", image: picture, text: "The harbor", label: "", w: 210, h: 335, x: 35, y: 113 });
  // Opened here again, it looks the same.
  expect(canvasOf(board).ideas[0]).toMatchObject({ picture, text: "The harbor", wide: 150, x: 100, scale: 1 });
  expect(boardFrom(canvasOf(board), "b", "Places", board)).toEqual({ ...board, links: [] });

  // Onto a topic from the desktop that other bubbles hang from, and off again.
  const desk = parseBoards([{ id: "d", name: "D", kind: "brainstorm", nodes: [{ id: "t", kind: "major", label: "Mara", text: "", x: 0, y: 0, tagIds: [] }, { id: "n", kind: "sub", label: "", text: "Pays twice", x: 300, y: 0, tagIds: ["t"] }] }] as never)[0];
  const with1 = boardFrom(withPicture(canvasOf(desk), "t", picture, 1), "d", "D", desk);
  expect(with1.nodes[0]).toMatchObject({ kind: "image", image: picture, text: "Mara" });
  expect(canvasOf(with1).links).toHaveLength(1);
  const without = boardFrom(withoutPicture(canvasOf(with1), "t"), "d", "D", with1);
  expect(without.nodes[0]).toMatchObject({ kind: "sub", text: "Mara" });
  expect(without.nodes[0].image).toBeUndefined();
});
