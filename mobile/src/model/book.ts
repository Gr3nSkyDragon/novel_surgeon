import { t } from "../../../src/i18n";
import { bringHome, marksOf, rememberDesks, sameBook, withStart, type Homecoming } from "../../../src/model/phone";
import { filesByPath, snapshotMarks, type SnapshotFiles } from "../../../src/model/phoneSnapshots";
import { snapshotFiles } from "../../../src/storage/snapshots";
import { keepNumbered } from "../../../src/model/chapterNumbers";
import { splitProject } from "../../../src/model/splitChapter";
import { buildMarkdown } from "../../../src/model/exportMarkdown";
import { addChapter, createEmptyProject, manuscriptOrder, moveChapter, placeChapterAt, removeChapter, withFilenames } from "../../../src/model/project";
import type { Chapter, Project } from "../../../src/model/types";
import { packBook, unpackBook, writeBook } from "../../../src/storage/bookFile";
import { memoryStore } from "../../../src/storage/memory";
import { loadStudio, saveStudio } from "../../../src/storage/projectIO";

/**
 * A book on the phone is the desktop's own project, with each chapter's
 * Markdown beside it, so the desktop opens it as it is. `at` is the open chapter.
 */
export type Book = {
  project: Project;
  texts: Record<string, string>;
  at: string;
  /** How a desktop book is dressed, exactly as it came (see LOOK). */
  look?: string;
};

/**
 * Everything about how a book looks: page style, drop caps and ornaments, the
 * writer's own art and fonts, front and back pages, covers and printing. The
 * phone shows none of it, so it is remembered here when the book is opened and
 * put back, untouched, whenever the book leaves. The picture and font files
 * themselves are in the file the book was opened from (see origins).
 */
const LOOK = ["theme", "own", "front", "back", "print", "coverInExports", "paperback", "colorTags"] as const satisfies readonly (keyof Project)[];
export const lookOf = (project: Project): string => JSON.stringify(Object.fromEntries(LOOK.map((part) => [part, project[part]])));

export function dressed(project: Project, look: string | undefined): Project {
  if (!look) return project;
  const bare = { ...project } as Partial<Project>;
  for (const part of LOOK) delete bare[part];
  return { ...bare, ...JSON.parse(look) } as Project;
}

export function newBook(): Book {
  const { project, texts } = createEmptyProject("");
  return { project, texts, at: project.chapters[0].id };
}

export function chapters(book: Book): Chapter[] {
  const byId = new Map(book.project.chapters.map((chapter) => [chapter.id, chapter]));
  return manuscriptOrder(book.project).flatMap((id) => byId.get(id) ?? []);
}

/** Chapters set aside on the desktop, or put there when both places changed one. They can be read and worked on, but are not in the book. */
export function setAside(book: Book): Chapter[] {
  return (book.project.cut ?? []).flatMap((id) => book.project.chapters.find((chapter) => chapter.id === id) ?? []);
}

/** A new chapter after the open one, opened. */
export function addAfter<T extends Book>(book: T): T {
  const act = book.project.acts.find((item) => item.chapterIds.includes(book.at));
  const added = addChapter(book.project, undefined, act?.id);
  const placed = act ? placeChapterAt(added.project, added.id, act.id, act.chapterIds.indexOf(book.at) + 1) : added.project;
  return { ...book, project: keepNumbered(book.project, placed), texts: { ...book.texts, [added.id]: "" }, at: added.id };
}

/** The open chapter's words from some point on become the next chapter, opened. */
export function splitAfter<T extends Book>(book: T, before: string, after: string): T {
  const { project, change } = splitProject(book.project, book.at, before, [{ prose: after, glue: "" }]);
  const id = change.added[0];
  return { ...book, project: keepNumbered(book.project, project), texts: { ...book.texts, [book.at]: before, [id]: after }, at: id };
}

/** Without that chapter. A book keeps at least one. */
export function dropChapter<T extends Book>(book: T, id: string): T {
  const order = manuscriptOrder(book.project);
  const last = order.length < 2 && order[0] === id;
  if (last) return book;
  const { [id]: _, ...texts } = book.texts;
  const at = book.at === id ? order[order.indexOf(id) + 1] ?? order.findLast((item) => item !== id)! : book.at;
  return { ...book, project: keepNumbered(book.project, removeChapter(book.project, id)), texts, at };
}

export function shiftChapter<T extends Book>(book: T, id: string, by: -1 | 1): T {
  return { ...book, project: keepNumbered(book.project, moveChapter(book.project, id, by)) };
}

/** As typed, one letter at a time: spaces and all, and empty on the way to something new. */
export function titleChapter<T extends Book>(book: T, id: string, title: string): T {
  const chapters = book.project.chapters.map((chapter) => (chapter.id === id ? { ...chapter, title } : chapter));
  return { ...book, project: withFilenames({ ...book.project, chapters }).project };
}

/** One chapter, or the whole book, as the desktop's Import Files reads it. */
export function bookMarkdown(book: Book, title: string, id?: string): string {
  const only = id ? book.project.chapters.find((chapter) => chapter.id === id) : undefined;
  if (only) return `# ${only.title.trim() || t("Untitled chapter")}\n\n${(book.texts[only.id] ?? "").trim()}\n`;
  return buildMarkdown({ ...book.project, title }, book.texts);
}

/**
 * The whole book as a file for the desktop. `origin` is the file it was opened
 * from, whose pictures and writing history go back as they came; `pictures` are those added here. The marks let
 * the desktop tell what changed here (see the desktop's model/phone). `light`
 * leaves out what the desktop has already.
 */
export async function bookFile(book: Book, title: string, origin?: Blob | null, pictures: { path: string; bytes: Uint8Array }[] = [], snapshots: SnapshotFiles = {}, light = false): Promise<Uint8Array<ArrayBuffer>> {
  const store = memoryStore();
  let { look } = book;
  let { phone } = book.project;
  if (origin) {
    const came = await unpackBook(await origin.arrayBuffer());
    look ??= lookOf(came.project);
    phone = withStart(book, await chapterTexts(came.files)).phone;
    if (!light) await writeBook(store, came.files);
  }
  for (const { path, bytes } of pictures) await store.writeBytes(path, bytes);
  const project: Project = { ...dressed(book.project, look), title, phone: { ...phone, brought: { ...marksOf(book), ...snapshotMarks(snapshots) } } };
  await saveStudio(store, project, book.texts);
  for (const [path, text] of Object.entries(snapshots)) await store.writeText(path, text);
  return new Uint8Array(await packBook(store, project));
}

/** A desktop's book file, as the phone keeps it. Its snapshots are kept apart (see snaps): they are too many words to keep with the pages. */
export async function readBook(file: Blob): Promise<Book & { snapshots: SnapshotFiles }> {
  const store = memoryStore();
  await writeBook(store, (await unpackBook(await file.arrayBuffer())).files);
  const { project, texts } = await loadStudio(store);
  const snapshots = filesByPath(await snapshotFiles(store, project.chapters.map((chapter) => chapter.id)));
  const book: Book = { project: { ...project, phone: { base: { ...marksOf({ project, texts }), ...snapshotMarks(snapshots) }, brought: project.phone?.brought, desk: project.phone?.desk } }, texts, at: manuscriptOrder(project)[0] ?? "", look: lookOf(project) };
  return { ...(book.at ? book : addAfter(book)), snapshots };
}

export const isSameBook = (left: Book, right: Book) => sameBook(left.project, right.project);

async function chapterTexts(files: { path: string; bytes: Uint8Array }[]): Promise<Record<string, string>> {
  const store = memoryStore();
  await writeBook(store, files.filter(({ path }) => !/^(assets|snapshots)\//.test(path)));
  return (await loadStudio(store)).texts;
}
/** Each chapter as it was in the file a book was opened from. */
export const startOf = async (origin: Blob | null | undefined): Promise<Record<string, string>> => (origin ? chapterTexts((await unpackBook(await origin.arrayBuffer())).files) : {});

/** A newer copy from the desktop, with the work done here since brought into it. `start` is the chapters as the last copy had them (see startOf). */
export function catchUp<T extends Book>(here: T, desk: Book, start: Record<string, string> = {}): { book: T; report: Homecoming } {
  const { project, texts, report } = bringHome(desk, { project: withStart(here, start), texts: here.texts }, desk.project.phone?.desk, true);
  const at = project.chapters.some((chapter) => chapter.id === here.at) ? here.at : desk.at;
  return { book: { ...here, look: desk.look, project: keepNumbered(desk.project, { ...project, phone: rememberDesks(here.project.phone, desk.project.phone) }), texts, at }, report };
}
