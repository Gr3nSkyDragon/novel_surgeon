import { t } from "../i18n";
import { useEffect, useState, useSyncExternalStore } from "react";
import { bookPictures } from "../model/bible";
import { withFilenames } from "../model/project";
import { carryChanges, type SeriesBook } from "../model/series";
import { tidyShelves, type Shelf } from "../model/shelves";
import { PROJECT_FILE, type Project } from "../model/types";
import { libraryStore, listLibrary, listShelfState, makeBackup, saveShelfState, type LibraryProject } from "../storage/library";
import { loadStudio } from "../storage/projectIO";
import { createSaver, type Saver } from "../storage/saver";
import type { ProjectStore } from "../storage/store";
import { useStudio } from "./studio";

/* ---------- The series page ---------- */

/** The shelf whose series page is open, in place of the library, and where on it to start. */
export type SeriesPlace = { shelfId: string; entry?: { bookId: string; entryId: string }; from?: { id: string; title: string } };

let place: SeriesPlace | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export function openSeries(next: SeriesPlace): void {
  place = next;
  tell();
}
export function closeSeries(): void {
  place = null;
  tell();
}
export const useSeriesPlace = (): SeriesPlace | null =>
  useSyncExternalStore(
    (listener) => (listeners.add(listener), () => void listeners.delete(listener)),
    () => place,
  );

/* ---------- Books changed without being opened ---------- */

type Held = { listed: LibraryProject; store: ProjectStore; book: SeriesBook; saver: Saver; saved?: Promise<unknown>; /** Copied to its backups since it was loaded. */ backed?: boolean };
type Words = { project: Project; texts: Record<string, string> };
export type BookChange = (book: SeriesBook) => Words;
type Step = { label: string; key?: string; at: number; books: Map<string, Words>; story?: string[] | null };

const COALESCE_MS = 1200;

/**
 * Several books of the library held at once, so one change can go through all
 * of them. Each is saved the way the open book is, after a copy of it has gone
 * to its backups. The book that is open in the studio is never among them.
 */
export class BookDesk {
  private held: Held[] = [];
  private steps: Step[] = [];
  constructor(
    private onChange: () => void,
    private onError: (message: string) => void,
  ) {}

  async load(listed: LibraryProject[]): Promise<void> {
    const held = await Promise.all(
      listed.map(async (item): Promise<Held> => {
        const store = libraryStore(item);
        const words = await loadStudio(store);
        const next = { listed: item, store, book: { id: item.id, title: words.project.title || item.title, ...words } } as Held;
        next.saver = createSaver(store, () => next.book, (state, message) => state === "error" && this.onError(t("“{title}” could not be saved: {message}", { title: next.book.title, message })));
        next.saver.prime(words);
        return next;
      }),
    );
    this.held = held;
    this.onChange();
  }

  get books(): SeriesBook[] {
    return this.held.map((item) => item.book);
  }

  get undoLabel(): string | null {
    return this.steps[this.steps.length - 1]?.label ?? null;
  }

  pictureUrl(bookId: string, path: string): string | undefined {
    return this.held.find((item) => item.book.id === bookId)?.store.urlFor?.(path);
  }

  storeOf(bookId: string): ProjectStore | undefined {
    return this.held.find((item) => item.book.id === bookId)?.store;
  }

  /** Changes any of the books as one step. `story` is the shelf's order from before, when that changes with them. */
  change(changes: Map<string, BookChange>, label: string, options: { key?: string; story?: string[] | null; backup?: "asked" | "daily" } = {}): boolean {
    const before = new Map<string, Words>();
    for (const item of this.held) {
      const next = changes.get(item.book.id)?.(item.book);
      if (!next || (next.project === item.book.project && next.texts === item.book.texts)) continue;
      before.set(item.book.id, { project: item.book.project, texts: item.book.texts });
      this.put(item, next, options.backup);
    }
    if (!before.size && options.story === undefined) return false;
    const now = Date.now();
    const top = this.steps[this.steps.length - 1];
    if (options.key && top?.key === options.key && now - top.at < COALESCE_MS) {
      top.at = now;
      for (const [id, words] of before) if (!top.books.has(id)) top.books.set(id, words);
    } else this.steps = [...this.steps, { label, key: options.key, at: now, books: before, story: options.story }].slice(-60);
    this.onChange();
    return true;
  }

  /** Takes back the last step. Returns the shelf's order to go back to, if it changed too. */
  undo(): Step | null {
    const step = this.steps.pop();
    if (!step) return null;
    for (const item of this.held) {
      const words = step.books.get(item.book.id);
      if (words) this.put(item, words);
    }
    this.onChange();
    return step;
  }

  /** `backup` "asked" always copies the book first; otherwise its daily copy is enough. */
  private put(item: Held, words: Words, backup: "asked" | "daily" = "daily") {
    const pictures = bookPictures(words.project).filter((path) => !bookPictures(item.book.project).includes(path));
    // Pictures are files: one that came with an entry has to be copied over before the book says it has it.
    const copy = backup === "asked" || !item.backed;
    item.backed = true;
    item.saved = (item.saved ?? Promise.resolve())
      .then(async () => {
        if (!copy) return;
        await item.saver.flush();
        await makeBackup(item.book.id, backup);
      })
      .catch(() => undefined)
      .then(() => copyPictures(pictures, item.store, this.held.map((other) => other.store)));
    item.book = { ...item.book, title: words.project.title || item.book.title, project: words.project, texts: words.texts };
    void item.saved.then(() => item.saver.schedule()).catch(() => this.onError(t("A picture could not be copied to “{title}”.", { title: item.book.title })));
  }

  /** Everything written, before another page reads these books. */
  async flush(): Promise<void> {
    for (const item of this.held) {
      await item.saved?.catch(() => undefined);
      await item.saver.flush();
    }
  }

  dispose(): void {
    for (const item of this.held) item.saver.dispose();
  }
}

export async function copyPictures(paths: string[], to: ProjectStore, from: ProjectStore[]): Promise<void> {
  for (const path of paths) {
    if (await to.readBytes(path)) continue;
    for (const store of from) {
      const bytes = store !== to && (await store.readBytes(path));
      if (!bytes) continue;
      await to.writeBytes(path, bytes);
      break;
    }
  }
}

/** Puts something new on a shelf's own record, as the library page also does. */
export async function patchShelf(shelfId: string, patch: Partial<Shelf>): Promise<Shelf | null> {
  const state = await listShelfState();
  const shelves = state.shelves.map((shelf) => (shelf.id === shelfId ? { ...shelf, ...patch } : shelf));
  await saveShelfState({ shelves, order: state.order });
  return shelves.find((shelf) => shelf.id === shelfId) ?? null;
}

/** The shelf a book is on and its books, in order. Null for a book on no shelf, or alone on one. */
export async function shelfOf(find: (shelf: Shelf) => boolean): Promise<{ shelf: Shelf; books: LibraryProject[] } | null> {
  const [listing, state] = await Promise.all([listLibrary(), listShelfState()]);
  const byId = new Map(listing.projects.map((book) => [book.id, book]));
  const shelf = tidyShelves(state.shelves, [...byId.keys()]).find(find);
  return shelf ? { shelf, books: shelf.bookIds.map((id) => byId.get(id)!) } : null;
}

/* ---------- Beside the open book ---------- */

/** The rest of the open book's shelf, for its Story Bible to look at. */
export type Siblings = { shelf: Shelf; books: { id: string; title: string; project: Project; listed: LibraryProject }[] };

let siblings: { bookId: string; found: Siblings | null } | null = null;
/** Writes to the other books, one after another. */
let chain: Promise<void> = Promise.resolve();
const watchers = new Set<() => void>();

async function loadSiblings(bookId: string): Promise<Siblings | null> {
  const home = await shelfOf((shelf) => shelf.bookIds.includes(bookId));
  if (!home || home.books.length < 2) return null;
  const books = await Promise.all(home.books.filter((book) => book.id !== bookId).map(async (listed) => ({ id: listed.id, title: listed.title, listed, project: (await loadStudio(libraryStore(listed))).project })));
  return { shelf: home.shelf, books };
}

/** Whether this book is still the one that is open, for an Undo offered a while ago. */
export const stillOpen = (bookId: string | null): boolean => !!bookId && siblings?.bookId === bookId;

/** Looks at the shelf afresh, after something there changed. */
export async function refreshSiblings(bookId: string): Promise<void> {
  const found = await loadSiblings(bookId).catch(() => null);
  siblings = { bookId, found };
  watchers.forEach((watcher) => watcher());
}

/** The books beside the open one. Null until they are read, and for a book that isn't in a series. */
export function useSiblings(): Siblings | null {
  const { libraryId } = useStudio();
  const [, again] = useState(0);
  useEffect(() => {
    const watcher = () => again((count) => count + 1);
    watchers.add(watcher);
    return () => void watchers.delete(watcher);
  }, []);
  return libraryId && siblings?.bookId === libraryId ? siblings.found : null;
}

const SETTLE_MS = 2500;
/** What the open book's Story Bible was when it was last carried over, and how to carry the rest right now. */
let carryNow: (() => void) | null = null;

/** Runs something that writes to the other books in its turn, then looks at them afresh. */
export function inSeriesTurn(bookId: string | null, task: () => Promise<void>): void {
  chain = chain.then(task).then(() => (bookId ? refreshSiblings(bookId) : undefined)).catch(() => undefined);
}

/** Everything the open book has to tell the others, told and saved. Never fails: what can't be carried shows as a difference on the series page. */
export async function settleSeries(): Promise<void> {
  carryNow?.();
  await chain;
}

/**
 * While a book of a series is open, carries what changes in its Story Bible to
 * the others on the shelf, shortly after it is written.
 */
export function SeriesKeeper() {
  const { libraryId, project, notify } = useStudio();
  const [base, setBase] = useState<{ bookId: string; project: Project } | null>(null);
  useEffect(() => {
    if (!libraryId) return;
    let gone = false;
    void chain.then(() => (gone ? undefined : refreshSiblings(libraryId)));
    return () => {
      gone = true;
      siblings = null;
      setBase(null);
    };
  }, [libraryId]);
  const found = useSiblings();
  const synced = !!found?.shelf.synced;
  useEffect(() => {
    if (libraryId && project && base?.bookId !== libraryId) setBase({ bookId: libraryId, project });
  }, [libraryId, project, base]);
  useEffect(() => {
    if (!synced || !libraryId || !project || !found || base?.bookId !== libraryId || base.project.bible === project.bible) return;
    const carry = () => {
      window.clearTimeout(timer);
      carryNow = null;
      setBase({ bookId: libraryId, project });
      chain = chain.then(async () => {
        for (const sibling of found.books) {
          try {
            const store = libraryStore(sibling.listed);
            const { project: there } = await loadStudio(store);
            const next = carryChanges(base.project, project, there);
            if (next === there) continue;
            await makeBackup(sibling.id, "daily").catch(() => undefined);
            const has = new Set(bookPictures(there));
            await copyPictures(bookPictures(next).filter((path) => !has.has(path)), store, [libraryStore({ id: libraryId, title: "", folder: "" })]);
            await store.writeText(PROJECT_FILE, `${JSON.stringify(next, null, 2)}\n`);
            sibling.project = next;
          } catch {
            notify(t("“{title}” could not be kept in step. The series page shows what differs.", { title: sibling.title }), { tone: "error" });
          }
        }
        watchers.forEach((watcher) => watcher());
      });
    };
    carryNow = carry;
    const timer = window.setTimeout(carry, SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
      if (carryNow === carry) carryNow = null;
    };
  }, [synced, libraryId, project, found, base, notify]);
  return null;
}

/** A book after a rename: its chapter files are named after their titles, which may have changed. */
export const settleNames = (words: Words): Words => ({ ...words, project: withFilenames(words.project).project });
