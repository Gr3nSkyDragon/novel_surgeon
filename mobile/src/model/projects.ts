import { emptyBible, type StoryBible } from "../../../src/model/bible";
import { keepProse, titleFrom } from "../../../src/model/keepAs";
import { looseOrder } from "../../../src/model/project";
import type { Lines } from "../../../src/scribe/lines";
import { proseOf } from "../../../src/scribe/prose";
import { isBlank, MODES, newDoc, type BoardDoc, type Doc, type Mode, type ScratchDoc, type WriteDoc } from "./docs";
import { settle } from "./outline";
import { belongs, spreadOut, type PageDoc } from "./pages";

/**
 * Projects, as the desktop has them: a book with its own notes, scratchpad,
 * outline, boards and Story Bible. A project goes by its book's id. Pages in
 * no project are loose, for what comes before there is a book to put it in.
 */
export const LOOSE = "loose";
export type Shelf = { mode: Mode; /** The project that is open, or LOOSE. */ project: string; /** The page each one has open in each mode. */ opens: Record<string, Partial<Record<Mode, string>>>; docs: Doc[] };

export const projectOf = (doc: Doc): string => (doc.mode === "write" ? doc.id : (doc.book ?? LOOSE));
export const booksIn = (docs: Doc[]) => docs.filter((doc): doc is WriteDoc => doc.mode === "write");
/** Only boards come in numbers. A project has one of everything else, as on the desktop. */
export const hasMany = (project: string, mode: Mode) => mode === "board" || (project === LOOSE && mode !== "write");

/** Where a page made on the phone belongs, so the desktop knows whose it is. */
const homeIn = (book: WriteDoc) => ({ title: book.title, chapters: book.project.chapters.map((chapter) => chapter.id), base: {} });
export const newPage = (mode: Exclude<Mode, "write">, book?: WriteDoc): PageDoc => ({ ...(newDoc(mode) as PageDoc), ...(book ? { book: book.id, home: homeIn(book) } : {}) });

/** A project's pages that are not here yet, from what its book has. */
function missing(book: WriteDoc, docs: Doc[]): PageDoc[] {
  const lacks = (mode: Mode) => !docs.some((doc) => doc.mode === mode && projectOf(doc) === book.id);
  const base = book.project.phone?.base;
  const made = spreadOut(book, book, [], base ?? {}).filter((page) => lacks(page.mode));
  // A book begun here has no outline until one is written.
  return [...made.filter((page) => base || page.mode !== "outline"), ...(!base && lacks("outline") ? [newPage("outline", book)] : []), ...(lacks("board") && !made.some((page) => page.mode === "board") ? [newPage("board", book)] : [])];
}

/** Puts things right after any change: the open project is there, and has a page open in every mode. */
export function settled(shelf: Shelf): Shelf {
  let { docs } = shelf;
  if (shelf.project !== LOOSE && !booksIn(docs).some((book) => book.id === shelf.project)) {
    const next = booksIn(docs)[0] ?? (docs.some((doc) => projectOf(doc) === LOOSE) ? null : (newDoc("write") as WriteDoc));
    if (next && !docs.includes(next)) docs = [next, ...docs];
    return settled({ ...shelf, docs, project: next?.id ?? LOOSE });
  }
  const { project } = shelf;
  const book = booksIn(docs).find((item) => item.id === project);
  if (book) docs = [...docs, ...missing(book, docs)];
  const open: Partial<Record<Mode, string>> = {};
  for (const mode of MODES) {
    if (mode === "write" && !book) continue;
    const pages = docs.filter((doc) => doc.mode === mode && projectOf(doc) === project);
    let page: Doc | undefined = pages.find((doc) => doc.id === shelf.opens[project]?.[mode]) ?? pages[0];
    if (!page) docs = [...docs, (page = newDoc(mode))];
    open[mode] = page.id;
  }
  return { mode: !book && shelf.mode === "write" ? "scratch" : shelf.mode, project, docs, opens: { ...shelf.opens, [project]: open } };
}

/** What was saved, by this version or one from before there were projects: those had one page of each kind open, whichever book it came from. */
export function arrange(saved: { mode?: Mode; project?: string; opens?: Shelf["opens"]; open?: Partial<Record<Mode, string>>; docs?: Doc[] }): Shelf {
  const mode = saved.mode ?? "scratch";
  const docs = saved.docs ?? [];
  if (saved.project) return settled({ mode, project: saved.project, opens: saved.opens ?? {}, docs });
  const used = booksIn(docs).filter((book) => !isBlank(book));
  const sorted = docs.flatMap((doc): Doc[] => {
    if (doc.mode === "write") return used.includes(doc) ? [doc] : [];
    const book = used.find((item) => belongs(doc, item));
    return book ? [{ ...doc, book: book.id }] : isBlank(doc) ? [] : [doc];
  });
  const open = saved.open ?? {};
  const opens: Shelf["opens"] = {};
  for (const doc of sorted) if (open[doc.mode] === doc.id) opens[projectOf(doc)] = { ...opens[projectOf(doc)], [doc.mode]: doc.id };
  // Opens where the writer was. A blank page there was nowhere in particular.
  const here = sorted.find((doc) => doc.id === open[mode]) ?? sorted.find((doc) => doc.id === open.write);
  return settled({ mode, project: here ? projectOf(here) : "", opens, docs: sorted });
}

const joined = (...parts: (string | undefined)[]) => parts.map((part) => part?.trim()).filter(Boolean).join("\n\n");

function joinBibles(here: StoryBible, more: StoryBible): StoryBible {
  const both = <T,>(one: T[] | undefined, two: T[] | undefined) => [...new Set([...(one ?? []), ...(two ?? [])])];
  const images = both(here.images, more.images);
  const relations = both(here.relations, more.relations);
  const keys = both(Object.keys(here.overview), Object.keys(more.overview)) as (keyof StoryBible["overview"])[];
  return {
    ...here,
    overview: Object.fromEntries(keys.map((key) => [key, joined(here.overview[key], more.overview[key])])),
    themes: both(here.themes, more.themes),
    entries: both(here.entries, more.entries),
    ...(images.length ? { images } : {}),
    ...(relations.length ? { relations } : {}),
  };
}

/** Words as a loose page: in a project, one of its book's, and in none, a scratchpad page. With the new page's id. */
export function addLoose(docs: Doc[], text: string, lines: Lines, book?: WriteDoc): { docs: Doc[]; id: string } {
  if (!book) {
    const page = { ...(newPage("scratch") as ScratchDoc), text: text.trim() };
    return { docs: [page, ...docs], id: page.id };
  }
  const { project, texts, id } = keepProse(book.project, book.texts, "loose", proseOf(text, lines), titleFrom(text));
  return { docs: docs.map((doc) => (doc.id === book.id ? { ...book, project, texts, updatedAt: Date.now() } : doc)), id: id! };
}
/** A project's loose pages, for its scratchpad to list. */
export const looseIn = (book: WriteDoc) => looseOrder(book.project).flatMap((id) => book.project.chapters.find((chapter) => chapter.id === id) ?? []);

/** A loose page put into a project: a board as it is, and anything else onto the end of the project's own page. */
export function moveInto(docs: Doc[], page: PageDoc, book: WriteDoc): Doc[] {
  const ready = [...docs, ...missing(book, docs)];
  if (page.mode === "board") return ready.map((doc): Doc => (doc.id === page.id ? ({ ...page, book: book.id, home: homeIn(book) } satisfies BoardDoc) : doc));
  const now = Date.now();
  return ready.flatMap((doc): Doc[] => {
    if (doc.id === page.id) return [];
    if (doc.mode !== page.mode || projectOf(doc) !== book.id) return [doc];
    if (doc.mode === "notes" && page.mode === "notes") return [{ ...doc, updatedAt: now, notes: [...page.notes, ...doc.notes] }];
    if (doc.mode === "scratch" && page.mode === "scratch") return [{ ...doc, updatedAt: now, text: joined(doc.text, page.title, page.text) }];
    if (doc.mode === "outline" && page.mode === "outline") return [{ ...doc, updatedAt: now, points: settle([...doc.points, ...page.points].filter((point) => point.text.trim())) }];
    if (doc.mode === "bible" && page.mode === "bible") return [{ ...doc, updatedAt: now, bible: joinBibles(doc.bible ?? emptyBible(), page.bible) }];
    return [doc];
  });
}
