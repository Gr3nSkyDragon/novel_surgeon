import { addEntry, bible, entriesOf, type Entry, type EntryKind } from "../../../src/model/bible";
import { chapterCards, moveScene, sceneTexts, withBeat, type SceneCard } from "../../../src/model/corkboard";
import { parseProse } from "../../../src/model/markdown";
import type { Beat, Project } from "../../../src/model/types";
import type { BibleDoc, Doc, WriteDoc } from "../store";
import { chapters, type Book } from "./book";
import { belongs } from "./pages";

/** The book's scenes, with the desktop's own code doing the work. A scene is known by its chapter and its place there. */
export type Spot = { chapterId: string; index: number };

/** The book with the Story Bible from its own tab, whose people and places its scenes name. One begun here keeps its own. */
export function withCast(book: Book, docs: Doc[]): Project {
  const doc = castDoc(book, docs);
  return doc ? { ...book.project, bible: doc.bible } : book.project;
}
export const castDoc = (book: Book, docs: Doc[]) => docs.find((doc): doc is BibleDoc => doc.mode === "bible" && belongs(doc, book.project));

export const people = (project: Project): Entry[] => entriesOf(project, "character");
export const places = (project: Project): Entry[] => entriesOf(project, "place");

/** A new person or place, in the Story Bible the book uses. The page that changed comes back, and the entry's id. */
export function introduce(book: WriteDoc, docs: Doc[], kind: EntryKind, name: string): { doc: Doc; id: string } {
  const page = castDoc(book, docs);
  const made = addEntry(withCast(book, docs), kind, name);
  return { id: made.id, doc: page ? { ...page, bible: bible(made.project) } : { ...book, project: { ...book.project, bible: bible(made.project) } } };
}

export const cardsOf = (book: Book): { id: string; title: string; cards: SceneCard[] }[] => chapters(book).map(({ id, title }) => ({ id, title, cards: chapterCards(book.project, id, book.texts[id] ?? "") }));

/** Changes one scene, giving it a beat first if it has none yet. */
export function changeScene<T extends Book>(book: T, { chapterId, index }: Spot, recipe: (project: Project, beatId: string) => Project): T {
  const { project, beatId } = withBeat(book.project, chapterId, index);
  return { ...book, project: recipe(project, beatId) };
}

export const setBeatText = (project: Project, beatId: string, text: string): Project => ({ ...project, chapters: project.chapters.map((chapter) => (chapter.beats.some((beat) => beat.id === beatId) ? { ...chapter, beats: chapter.beats.map((beat): Beat => (beat.id === beatId ? { ...beat, text } : beat)) } : chapter)) });

/** How many places a chapter's scenes take up, written or only planned. */
const sizeOf = (book: Book, chapterId: string) => {
  const planned = book.project.chapters.find((chapter) => chapter.id === chapterId)?.beats.length ?? 0;
  const text = book.texts[chapterId] ?? "";
  return Math.max(planned, text.trim() ? sceneTexts(text).length : 0);
};

/** A new card at the end of a chapter. */
export function addScene<T extends Book>(book: T, chapterId: string, text = ""): { book: T; spot: Spot } {
  const spot = { chapterId, index: sizeOf(book, chapterId) };
  return { book: changeScene(book, spot, (project, beatId) => setBeatText(project, beatId, text)), spot };
}

/** One place up or down, words and all. Past the end of its chapter it goes into the next one. Null at the ends of the book. */
export function shiftScene<T extends Book>(book: T, { chapterId, index }: Spot, by: -1 | 1): { book: T; spot: Spot } | null {
  const order = chapters(book).map((chapter) => chapter.id);
  const inside = index + by >= 0 && index + by < sizeOf(book, chapterId);
  const home = inside ? chapterId : order[order.indexOf(chapterId) + by];
  if (!home || !order.includes(chapterId)) return null;
  const at = inside ? index + by : by < 0 ? sizeOf(book, home) : 0;
  const moved = moveScene(book.project, book.texts, { chapterId, index }, { chapterId: home, index: inside && by > 0 ? index + 2 : at });
  if (!moved) return null;
  const texts = { ...book.texts, ...Object.fromEntries(Object.entries(moved.chapters).map(([id, { text }]) => [id, text])) };
  return { book: { ...book, project: moved.project, texts }, spot: { chapterId: home, index: at } };
}

/** The first paragraph of a scene, as the chapter's paragraphs and breaks are counted. */
export const sceneStart = (prose: string, index: number): number => sceneTexts(prose).slice(0, index).reduce((sum, text) => sum + parseProse(text).length + 1, 0);
