/**
 * The sample book on the website: the books folder, kept in the page. It takes
 * the place of src/storage/library.ts, and nothing in it outlives the visit.
 */
import { cachedWordCount } from "../src/model/wordcache";
import { splitChapterFile } from "../src/model/markdown";
import { createPracticeDraft } from "../src/model/practiceDraft";
import { parseProject } from "../src/model/project";
import { findNames, findWords, type Hit } from "../src/model/searchAll";
import type { Arrangement } from "../src/model/spareCovers";
import { memoryStore } from "../src/storage/memory";
import { saveStudio } from "../src/storage/projectIO";
import { base64ToBytes, type ProjectStore } from "../src/storage/store";
import type { Backup, BackupPlace, BinEntry, BooksFolder, BooksPlan, LibraryListing, LibraryProject, LibraryShelf, LibraryShelfState, SpareCover } from "../src/storage/library";

export type * from "../src/storage/library";

type Book = { id: string; title: string; at: number; files: Map<string, string | Uint8Array>; store: ProjectStore };

const books = new Map<string, Book>();
const binned = new Map<string, { entry: BinEntry; book: Book }>();
const urls = new WeakMap<Uint8Array, string>();
let shelves: LibraryShelfState = { shelves: [], order: [] };
let mood: unknown = {};
let count = 0;

/** A memory store whose pictures have addresses, and that says when it was last written. */
function add(id: string, title: string): Book {
  const inner = memoryStore(title);
  const files: Book["files"] = new Map();
  const book: Book = { id, title, at: Date.now(), files, store: inner };
  const touch = () => (book.at = Date.now());
  book.store = {
    ...inner,
    kind: "folder",
    async writeText(path, contents) {
      touch();
      files.set(path, contents);
      await inner.writeText(path, contents);
    },
    async writeBytes(path, contents) {
      touch();
      files.set(path, contents);
      await inner.writeBytes(path, contents);
    },
    async remove(path) {
      files.delete(path);
      await inner.remove(path);
    },
    async rename(from, to) {
      const held = files.get(from);
      if (held !== undefined) {
        files.set(to, held);
        files.delete(from);
      }
      await inner.rename(from, to);
    },
    urlFor: (path) => address(files.get(path)),
  };
  books.set(id, book);
  return book;
}

function address(held: string | Uint8Array | undefined): string {
  if (!(held instanceof Uint8Array)) return "";
  const known = urls.get(held);
  if (known) return known;
  const url = URL.createObjectURL(new Blob([held.slice()]));
  urls.set(held, url);
  return url;
}

const opened = fetch(`${import.meta.env.BASE_URL}books.json`)
  .then((reply) => reply.json() as Promise<{ shelves: LibraryShelfState; books: Record<string, Record<string, string | { base64: string }>> }>)
  .then(async (kept) => {
    for (const [name, files] of Object.entries(kept.books)) {
      const book = add(name, name);
      for (const [path, held] of Object.entries(files)) {
        if (typeof held === "string") await book.store.writeText(path, held);
        else await book.store.writeBytes(path, base64ToBytes(held.base64));
      }
    }
    // The tutorial's practice draft is the one that opens.
    const { project, texts } = createPracticeDraft();
    await saveStudio(add(project.title, project.title).store, project, texts);
    shelves = kept.shelves;
  });

const read = (book: Book) => parseProject(String(book.files.get("project.json") ?? "{}"));
const proseOf = (book: Book, file: string) => splitChapterFile(String(book.files.get(file) ?? book.files.get(`chapters/${file}`) ?? "")).prose;
function need(id: string): Book {
  const book = books.get(id);
  if (!book) throw new Error("That book is no longer here.");
  return book;
}

function listed(book: Book): LibraryProject {
  const base: LibraryProject = { id: book.id, title: book.title, folder: book.title, updatedAt: book.at };
  try {
    const project = read(book);
    const look = JSON.parse(String(book.files.get("assets/cover.json") ?? "{}")) as { hideShelfTitle?: boolean };
    return {
      ...base,
      title: project.title,
      words: project.chapters.reduce((sum, chapter) => sum + cachedWordCount(proseOf(book, chapter.filename)), 0),
      chapters: project.chapters.length,
      ...(book.files.has("assets/cover.jpg") ? { cover: book.at, hideShelfTitle: look.hideShelfTitle } : {}),
      ...(project.kind === "screenplay" ? { kind: "screenplay" as const, author: project.script?.titlePage?.author, pages: project.script?.pages, scenes: project.script?.scenes } : {}),
    };
  } catch {
    return base;
  }
}

export const coverUrl = (project: LibraryProject): string | null => address(books.get(project.id)?.files.get("assets/cover.jpg")) || null;

export async function listLibrary(): Promise<LibraryListing> {
  await opened;
  return { root: "", projects: [...books.values()].map(listed) };
}

export async function searchLibrary(query: string, but: string | null): Promise<{ id: string; title: string; hits: Hit[] }[]> {
  return [...books.values()].flatMap((book) => {
    if (book.id === but) return [];
    const project = read(book);
    const texts = Object.fromEntries(project.chapters.map((chapter) => [chapter.id, proseOf(book, chapter.filename)]));
    const names = findNames(project, query).filter((hit) => hit.score >= 65).slice(0, 3).map(({ score: _, ...hit }): Hit => hit);
    const hits = [...names, ...findWords(project, texts, query, 8)].slice(0, 6);
    return hits.length ? [{ id: book.id, title: project.title, hits }] : [];
  });
}

export async function listShelfState(): Promise<LibraryShelfState> {
  await opened;
  return structuredClone(shelves);
}
export const listShelves = async (): Promise<LibraryShelf[]> => (await listShelfState()).shelves;
export async function saveShelfState(state: { shelves: LibraryShelf[]; order?: string[] }): Promise<LibraryShelfState> {
  shelves = structuredClone({ shelves: state.shelves, order: state.order ?? shelves.order });
  return listShelfState();
}
export const saveShelves = async (next: LibraryShelf[]): Promise<LibraryShelf[]> => (await saveShelfState({ shelves: next })).shelves;

export async function renameLibraryProject(id: string, title: string): Promise<void> {
  const book = need(id);
  book.title = title;
  const project = JSON.parse(String(book.files.get("project.json"))) as object;
  await book.store.writeText("project.json", JSON.stringify({ ...project, title }));
}
export async function createLibraryProject(title: string): Promise<LibraryProject> {
  return listed(add(`${title} ${++count}`, title));
}
export async function deleteLibraryProject(id: string): Promise<string | null> {
  const book = need(id);
  const { title, words = 0 } = listed(book);
  const entry: BinEntry = { id: `bin-${++count}`, kind: "book", title, deletedAt: Date.now(), words };
  binned.set(entry.id, { entry, book });
  books.delete(id);
  return entry.id;
}
export const listBin = async (): Promise<BinEntry[]> => [...binned.values()].map(({ entry }) => entry);
export async function restoreFromBin(ids: string[]): Promise<{ id: string; ok: boolean; message?: string }[]> {
  return ids.map((id) => {
    const held = binned.get(id);
    if (held) books.set(held.book.id, held.book);
    return { id, ok: binned.delete(id) };
  });
}
export async function purgeFromBin(ids: string[]): Promise<void> {
  for (const id of ids) binned.delete(id);
}

export const libraryStore = (project: LibraryProject): ProjectStore => need(project.id).store;
export const loadMoodLog = async (): Promise<unknown> => mood;
export async function saveMoodLog(log: object): Promise<void> {
  mood = log;
}

const onlyOnDesktop = (): never => {
  throw new Error("That needs the desktop app.");
};

export const spareCoverUrl = (_cover: SpareCover): string => "";
export const spareCoverTitle = ({ name }: Pick<SpareCover, "name">): string => name.replace(/\.\w+$/, "");
export const listSpareCovers = async (): Promise<{ covers: SpareCover[]; arrangement: Arrangement }> => ({ covers: [], arrangement: { loose: [], groups: [] } });
export const arrangeSpareCovers = async (_arrangement: Arrangement): Promise<unknown> => undefined;
export const addSpareCover = async (_name: string, _bytes: Uint8Array): Promise<{ name: string; known?: boolean }> => onlyOnDesktop();
export const renameSpareCover = async (_name: string, _title: string): Promise<string> => onlyOnDesktop();
export const deleteSpareCover = async (_name: string): Promise<string> => onlyOnDesktop();

export const listBackups = async (_id: string): Promise<Backup[]> => [];
export const makeBackup = async (_id: string, reason: Backup["reason"]): Promise<Backup | null> => (reason === "asked" ? onlyOnDesktop() : null);
export const restoreBackup = async (_id: string, _stamp: string): Promise<void> => onlyOnDesktop();
export const copyBackup = async (_id: string, _stamp: string): Promise<LibraryProject> => onlyOnDesktop();
export const backupPlace = async (): Promise<BackupPlace> => ({ folder: null, found: true });
export const chooseBackupPlace = async (_folder: string | null): Promise<BackupPlace> => onlyOnDesktop();
export const booksFolder = async (): Promise<BooksFolder> => ({ folder: "", found: true, usual: true });
export const planBooks = async (_folder: string | null): Promise<BooksPlan> => onlyOnDesktop();
export const moveBooks = async (_folder: string | null): Promise<BooksFolder & { left?: string }> => onlyOnDesktop();
export const useBooks = async (_folder: string | null): Promise<BooksFolder> => onlyOnDesktop();
export const outsideProject = async (_folder: string): Promise<LibraryProject> => onlyOnDesktop();
