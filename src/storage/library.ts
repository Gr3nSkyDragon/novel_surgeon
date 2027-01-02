import { t } from "../i18n";
import { splitChapterFile } from "../model/markdown";
import { parseProject } from "../model/project";
import { findNames, findWords, type Hit } from "../model/searchAll";
import type { Shelf } from "../model/shelves";
import type { Arrangement } from "../model/spareCovers";
import { base64ToBytes, bytesToBase64, type ProjectStore } from "./store";

export type LibraryProject = {
  id: string;
  title: string;
  folder: string;
  /** Milliseconds since the epoch of the newest file in the project. */
  updatedAt?: number;
  words?: number;
  chapters?: number;
  /** When the book has a cover picture: its save time, so the shelf reloads it after a change. */
  cover?: number;
  /** When the book has a cover picture: leave the title off the shelf card. */
  hideShelfTitle?: boolean;
  /** Screenplays are listed on their own page, with what their title page and length say. */
  kind?: "screenplay";
  author?: string;
  pages?: number;
  scenes?: number;
};

/** The shelf picture for a book with a cover. */
export function coverUrl(project: LibraryProject): string | null {
  return project.cover ? `/api/library/${encodeURIComponent(project.id)}/raw?path=${encodeURIComponent("assets/cover.jpg")}&v=${project.cover}` : null;
}

export type LibraryListing = {
  root: string;
  projects: LibraryProject[];
};

export async function listLibrary(): Promise<LibraryListing> {
  return request<LibraryListing>("/api/library");
}

/** Looks for names and words in every book but one: a few answers from each. */
export async function searchLibrary(query: string, but: string | null, signal?: AbortSignal): Promise<{ id: string; title: string; hits: Hit[] }[]> {
  const { books } = await request<{ books: { id: string; title: string; project: string; chapters: Record<string, string> }[] }>(`/api/library/search?q=${encodeURIComponent(query)}&but=${encodeURIComponent(but ?? "")}`, { signal });
  return books.flatMap(({ id, title, project: raw, chapters }) => {
    try {
      const project = parseProject(raw);
      const texts = Object.fromEntries(project.chapters.map((chapter) => [chapter.id, splitChapterFile(chapters[chapter.filename] ?? "").prose]));
      const names = findNames(project, query).filter((hit) => hit.score >= 65).slice(0, 3).map(({ score: _, ...hit }): Hit => hit);
      const hits = [...names, ...findWords(project, texts, query, 8)].slice(0, 6);
      return hits.length ? [{ id, title, hits }] : [];
    } catch {
      return [];
    }
  });
}

export type LibraryShelf = Shelf;
export type LibraryShelfState = { shelves: LibraryShelf[]; order: string[] };

export async function listShelves(): Promise<LibraryShelf[]> {
  return (await listShelfState()).shelves;
}

export async function listShelfState(): Promise<LibraryShelfState> {
  const state = await request<LibraryShelfState>("/api/library/shelves");
  return { shelves: state.shelves ?? [], order: state.order ?? [] };
}

export async function saveShelves(shelves: LibraryShelf[]): Promise<LibraryShelf[]> {
  return (await saveShelfState({ shelves })).shelves;
}

export async function saveShelfState(state: { shelves: LibraryShelf[]; order?: string[] }): Promise<LibraryShelfState> {
  const saved = await request<LibraryShelfState>("/api/library/shelves", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  });
  return { shelves: saved.shelves ?? [], order: saved.order ?? [] };
}

export async function renameLibraryProject(id: string, title: string): Promise<void> {
  await request(`/api/library/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
}

export async function createLibraryProject(title: string): Promise<LibraryProject> {
  return request<LibraryProject>("/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
}

/** Move a book to the Deleted bin. Returns its bin entry id, for Undo. */
export async function deleteLibraryProject(id: string): Promise<string | null> {
  const result = await request<{ entry?: { id: string } }>(`/api/library/${encodeURIComponent(id)}`, { method: "DELETE" });
  return result.entry?.id ?? null;
}

/** Something in the Deleted bin: a whole book, a single chapter or a spare cover. */
export type BinEntry = {
  id: string;
  kind: "book" | "chapter" | "cover";
  title: string;
  book?: string;
  bookId?: string;
  deletedAt: number;
  words: number;
};

export async function listBin(): Promise<BinEntry[]> {
  return (await request<{ entries: BinEntry[] }>("/api/library/bin")).entries;
}

/** A cover that waits for a book, by its file name. `book` is the title of the one that wears it. */
export type SpareCover = { name: string; at: number; book?: string };

const coverAt = (name: string) => `/api/library-covers/${encodeURIComponent(name)}`;
const sendJson = (method: string, body: object): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const spareCoverUrl = ({ name, at }: SpareCover): string => `${coverAt(name)}?v=${at}`;
/** The name without what kind of file it is. */
export const spareCoverTitle = ({ name }: Pick<SpareCover, "name">): string => name.replace(/\.\w+$/, "");

export const listSpareCovers = (): Promise<{ covers: SpareCover[]; arrangement: Arrangement }> => request("/api/library-covers");

export const arrangeSpareCovers = (arrangement: Arrangement): Promise<unknown> => request("/api/library-covers", sendJson("PUT", { arrangement }));

/** Keeps a picture as it is. `known` when the same one is already there. */
export const addSpareCover = (name: string, bytes: Uint8Array): Promise<{ name: string; known?: boolean }> => request("/api/library-covers", sendJson("POST", { name, contents: bytesToBase64(bytes) }));

/** Returns the new file name. */
export const renameSpareCover = async (name: string, title: string): Promise<string> => (await request<{ name: string }>(coverAt(name), sendJson("PUT", { title }))).name;

/** Moves a cover to the Deleted bin. Returns its bin entry id, for Undo. */
export const deleteSpareCover = async (name: string): Promise<string> => (await request<{ entry: { id: string } }>(coverAt(name), { method: "DELETE" })).entry.id;

/** Put items back: books onto the shelf, chapters into their book's Cut Content. */
export async function restoreFromBin(ids: string[]): Promise<{ id: string; ok: boolean; message?: string }[]> {
  const result = await request<{ restored: { id: string; ok: boolean; message?: string }[] }>("/api/library/bin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "restore", ids }),
  });
  return result.restored;
}

/** Permanently erase items from the bin. */
export async function purgeFromBin(ids: string[]): Promise<void> {
  await request("/api/library/bin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "purge", ids }),
  });
}

export function libraryStore(project: LibraryProject): ProjectStore {
  const root = `/api/library/${encodeURIComponent(project.id)}`;
  return {
    kind: "folder",
    label: project.title,
    async readText(file) {
      const result = await request<{ text: string | null }>(`${root}/text?path=${encodeURIComponent(file)}`);
      return result.text;
    },
    async writeText(file, contents) {
      await request(`${root}/text`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: file, contents }),
      });
    },
    async readBytes(file) {
      const result = await request<{ bytes: string | null }>(`${root}/bytes?path=${encodeURIComponent(file)}`);
      return result.bytes ? base64ToBytes(result.bytes) : null;
    },
    async writeBytes(file, contents) {
      await request(`${root}/bytes`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: file, contents: bytesToBase64(contents) }),
      });
    },
    async remove(file) {
      await request(`${root}/file?path=${encodeURIComponent(file)}`, { method: "DELETE" });
    },
    async trash(file, info) {
      await request(`${root}/trash`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: file, ...info }),
      });
    },
    async untrash(chapterId) {
      await request(`${root}/untrash`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId }),
      });
    },
    async rename(from, to) {
      await request(`${root}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to }),
      });
    },
    async list(dir) {
      const result = await request<{ files: string[] }>(`${root}/list?dir=${encodeURIComponent(dir)}`);
      return result.files;
    },
    urlFor(file) {
      return `${root}/raw?path=${encodeURIComponent(file)}`;
    },
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(body.error || t("The projects folder could not be read."));
  return body;
}

/** The writer's mood log, kept beside the books. */
export async function loadMoodLog(): Promise<unknown> {
  return request<unknown>("/api/library/mood-log");
}

export async function saveMoodLog(log: object): Promise<void> {
  await request("/api/library/mood-log", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(log),
  });
}

/** A dated copy of a whole book (see server/backups). */
export type Backup = { stamp: string; title: string; at: number; reason: "daily" | "close" | "asked" | "restore"; words: number; chapters: number; /** With the books, although another folder is chosen. */ beside?: boolean };

const backupsOf = <T>(id: string, body?: object) =>
  request<T>(`/api/library/${encodeURIComponent(id)}/backups`, body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const listBackups = async (id: string): Promise<Backup[]> => (await backupsOf<{ backups: Backup[] }>(id)).backups;

/** Null when nothing has changed since the last one. */
export const makeBackup = async (id: string, reason: Backup["reason"]): Promise<Backup | null> => (await backupsOf<{ backup: Backup | null }>(id, { action: "make", reason })).backup;

export const restoreBackup = async (id: string, stamp: string): Promise<void> => void (await backupsOf(id, { action: "restore", stamp }));

/** Where backups go. No folder means beside the books; `found` is false while the chosen one is out of reach. */
/** Where the books are kept, and whether that folder can be reached. */
export type BooksFolder = { folder: string; found: boolean; usual: boolean };
/** What choosing a folder would do: the books already in it, and those that would move there. */
export type BooksPlan = { folder: string; there: number; library: boolean; here: number };

const askBooks = <T>(action: string, folder: string | null): Promise<T> =>
  request<T>("/api/library/books-folder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, folder }) });

export const booksFolder = (): Promise<BooksFolder> => request<BooksFolder>("/api/library/books-folder");
/** Null is the usual folder, in Documents. */
export const planBooks = (folder: string | null): Promise<BooksPlan> => askBooks("plan", folder);
/** `left` is a folder that could not be cleared after everything in it was copied. */
export const moveBooks = (folder: string | null): Promise<BooksFolder & { left?: string }> => askBooks("move", folder);
export const useBooks = (folder: string | null): Promise<BooksFolder> => askBooks("use", folder);

export type BackupPlace = { folder: string | null; found: boolean };

export const backupPlace = (): Promise<BackupPlace> => request<BackupPlace>("/api/library/backup-place");

export const chooseBackupPlace = (folder: string | null): Promise<BackupPlace> =>
  request<BackupPlace>("/api/library/backup-place", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folder }) });

/** A book in a folder outside the library, given an id so it is read, saved and backed up the same way. */
export const outsideProject = (folder: string): Promise<LibraryProject> =>
  request<LibraryProject>("/api/library/outside", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folder }) });

/** A new book on the shelf, made from a backup. */
export const copyBackup = (id: string, stamp: string): Promise<LibraryProject> => backupsOf<LibraryProject>(id, { action: "copy", stamp });
