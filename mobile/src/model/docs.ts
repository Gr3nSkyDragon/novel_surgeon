import { t } from "../../../src/i18n";
import { emptyBible, type StoryBible } from "../../../src/model/bible";
import { createId } from "../../../src/model/ids";
import { emptyCanvas, type Canvas } from "./board";
import { newBook, type Book } from "./book";
import type { Note } from "./notes";
import { newPoint, type Point } from "./outline";
import type { Home } from "./pages";

/** The six modes. Every page belongs to a project, or is loose (see projects). */
export type Mode = "scratch" | "notes" | "write" | "outline" | "board" | "bible";
type Base = { id: string; title: string; updatedAt: number };
type Page = Base & {
  /** The project it belongs to, by its book's id. Loose without. */
  book?: string;
  home?: Home;
};
export type ScratchDoc = Page & { mode: "scratch"; text: string };
export type NotesDoc = Page & { mode: "notes"; notes: Note[] };
export type WriteDoc = Base & Book & { mode: "write" };
export type OutlineDoc = Page & { mode: "outline"; points: Point[] };
export type BoardDoc = Page & { mode: "board"; canvas: Canvas };
export type BibleDoc = Page & { mode: "bible"; bible: StoryBible };
export type Doc = ScratchDoc | NotesDoc | WriteDoc | OutlineDoc | BoardDoc | BibleDoc;

export function newDoc(mode: Mode): Doc {
  const base = { id: createId(mode), title: "", updatedAt: Date.now() };
  if (mode === "scratch") return { ...base, mode, text: "" };
  if (mode === "notes") return { ...base, mode, notes: [] };
  if (mode === "write") return { ...base, mode, ...newBook() };
  if (mode === "outline") return { ...base, mode, points: [newPoint()] };
  if (mode === "bible") return { ...base, mode, bible: emptyBible() };
  return { ...base, mode, canvas: emptyCanvas() };
}

export function isBlank(doc: Doc): boolean {
  // A project's own pages go by its name, which says nothing about what is on them.
  if (doc.title.trim() && (doc.mode === "write" || doc.mode === "board" || !doc.book)) return false;
  if (doc.mode !== "write" && doc.home && (!doc.book || doc.mode === "board" && doc.home.board)) return false;
  if (doc.mode === "scratch") return !doc.text.trim();
  if (doc.mode === "notes") return doc.notes.length === 0;
  if (doc.mode === "write") return doc.project.chapters.length === 1 && !doc.texts[doc.at]?.trim();
  if (doc.mode === "outline") return doc.points.every((point) => !point.text.trim());
  if (doc.mode === "bible") return !doc.bible.entries.length && !doc.bible.images?.length && !doc.bible.themes.length && !Object.values(doc.bible.overview).some((text) => text?.trim());
  return doc.canvas.ideas.length === 0;
}

/** Whether anything is written on it, whatever its title or book. */
export const hasWork = (doc: Doc): boolean => !isBlank(doc.mode === "write" ? { ...doc, title: "" } : { ...doc, title: "", home: undefined });

/** What a page is called in the list: its title, or its first words. */
export function docName(doc: Doc): string {
  return doc.title.trim() || firstWords(doc)?.trim().split("\n")[0].slice(0, 60) || t("Untitled");
}

function firstWords(doc: Doc): string | undefined {
  if (doc.mode === "scratch") return doc.text;
  if (doc.mode === "notes") return doc.notes.find((note) => note.text.trim())?.text;
  if (doc.mode === "write") return Object.values(doc.texts).find((text) => text.trim())?.replace(/[*\\]/g, "");
  if (doc.mode === "outline") return doc.points.find((point) => point.text.trim())?.text;
  if (doc.mode === "bible") return doc.bible.overview.logline ?? doc.bible.entries.find((entry) => entry.name.trim())?.name;
  return doc.canvas.ideas.find((idea) => idea.text.trim())?.text;
}

export const MODES: Mode[] = ["scratch", "notes", "write", "outline", "board", "bible"];
