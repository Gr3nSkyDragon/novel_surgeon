import { expect, test } from "vitest";
import { parseBoards } from "../../../src/model/board";
import { pageMarks, readPages, takePages, writePages } from "../../../src/model/phone";
import { createEmptyProject } from "../../../src/model/project";
import type { NotesDoc } from "../store";
import { patchIdeas } from "./board";
import { addNote, moveNote, patchNote } from "./notes";
import { boardFrom, canvasOf, pageFile, spreadOut } from "./pages";

const names = (list: { text: string }[]) => list.map((item) => item.text).join("");
const three = ["c", "b", "a"].reduce((notes, text) => addNote(notes, text).notes, [] as ReturnType<typeof addNote>["notes"]);

test("notes move above another, or to the end", () => {
  const [a, b, c] = three;
  expect(names(moveNote(three, c.id, a.id))).toBe("cab");
  expect(names(moveNote(three, a.id, null))).toBe("bca");
  expect(names(moveNote(three, a.id, b.id))).toBe("abc");
  expect(moveNote(three, a.id, "gone")).toBe(three);
});

test("a color goes to the desktop, by itself too, and never undoes one chosen there", () => {
  const pin = { chapterId: "x", block: 1, at: 0, quote: "" };
  const desk = { ...createEmptyProject("B").project, scratch: [{ id: "n", text: "Bell", createdAt: 1, color: "#5a9f62", pin }] };
  const base = pageMarks({ notes: desk.scratch, boards: [], pads: [] });
  const doc = (color?: string): NotesDoc => ({ id: "d", mode: "notes", title: "", updatedAt: 1, notes: patchNote([{ id: "n", text: "Bell", createdAt: 1, recordings: [] }], "n", () => ({ color })), home: { title: "B", chapters: [], base, notes: desk.scratch } });
  const send = (to: typeof desk, color?: string) => takePages(to, { notes: [], boards: [], pads: [], ...readPages(writePages(pageFile(doc(color), "")))! }, base);
  expect(send(desk, "#4a8cc7").project.scratch).toEqual([{ ...desk.scratch[0], color: "#4a8cc7" }]);
  expect(send(desk).project.scratch![0]).not.toHaveProperty("color");
  expect(send(desk, "#5a9f62").news).toEqual([]);
  const repainted = { ...desk, scratch: [{ ...desk.scratch[0], color: "#d6608c" }] };
  expect(send(repainted, "#5a9f62").project.scratch).toEqual(repainted.scratch);
});

test("the phone's order and colors last through an import", () => {
  const project = { ...createEmptyProject("B").project, scratch: [...three].map(({ id, text, createdAt }) => ({ id, text, createdAt, color: "#4a8cc7" })) };
  const book = { project, texts: {}, art: "" } as never;
  const home = { title: "B", chapters: project.chapters.map((chapter) => chapter.id), base: {}, notes: project.scratch };
  const mine: NotesDoc = { id: "d", mode: "notes", title: "", updatedAt: 1, notes: moveNote(three, three[2].id, three[0].id), home };
  const [notes] = spreadOut(book, book, [mine]) as NotesDoc[];
  expect(names(notes.notes)).toBe("cab");
  expect(notes.notes[0].color).toBe("#4a8cc7");
});

test("rows written in a bubble stay rows on the desktop, and its links stay", () => {
  const desk = parseBoards([{ id: "d", name: "D", kind: "brainstorm", nodes: [{ id: "t", kind: "major", label: "Mara", text: "", x: 0, y: 0, tagIds: [] }, { id: "n", kind: "sub", label: "", text: "Pays", x: 300, y: 0, tagIds: ["t"] }] }] as never)[0];
  const back = boardFrom(patchIdeas(canvasOf(desk), ["t"], () => ({ text: "Mara\nferryman\nliar" })), "d", "D", desk);
  expect(back.nodes[0]).toMatchObject({ kind: "sub", label: "Mara", text: "ferryman\nliar" });
  expect(canvasOf(back).ideas[0].text).toBe("Mara\nferryman\nliar");
  expect(canvasOf(back).links).toHaveLength(1);
});
