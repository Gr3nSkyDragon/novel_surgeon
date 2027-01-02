import { t } from "../../src/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { firstSeen, homecomingText } from "../../src/model/phone";
import { catchUp, isSameBook, readBook, startOf } from "./model/book";
import { hasWork, isBlank, MODES, newDoc, type Doc, type Mode, type ScratchDoc, type WriteDoc } from "./model/docs";
import { agree, foldIn, holdPins, spreadOut, type PageDoc } from "./model/pages";
import { addLoose, arrange, booksIn, moveInto, newPage, projectOf, settled, type Shelf } from "./model/projects";
import { keepOrigin, originOf } from "./origins";
import { bringSnapshots } from "./snaps";
import type { Lines } from "../../src/scribe/lines";

export * from "./model/docs";
export { LOOSE, booksIn, hasMany, looseIn, projectOf } from "./model/projects";

/** A page without what is only about where it came from. */
const written = (doc: Doc) => JSON.stringify({ ...doc, updatedAt: 0, at: "", home: undefined, look: "", ...(doc.mode === "write" ? { project: { ...doc.project, phone: undefined } } : {}) });

type Saved = Shelf & { version: 1 };

const KEY = "novel-surgeon-mobile.v1";
/** Phones give the app about 5 million characters. Some are left for writing in. */
const ROOM = 4_500_000;

function load(): Saved {
  let saved: Parameters<typeof arrange>[0] = {};
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    if (found?.version === 1 && Array.isArray(found.docs)) saved = found;
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return { version: 1, ...arrange(saved) };
}

/** What a page was before each step. A step ends at a pause, or after a few seconds of steady typing. */
type Past = { docs: Doc[]; key: string; at: number; began: number };

export function useStore() {
  const [state, setState] = useState(load);
  const [saved, setSaved] = useState(true);
  const latest = useRef(state);
  latest.current = state;
  const past = useRef(new Map<string, Past>());

  const save = useCallback(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(latest.current));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, []);
  /** The next change is saved as soon as it is on screen, not at the next pause. */
  const urgent = useRef(false);
  useEffect(() => {
    if (urgent.current) {
      urgent.current = false;
      return save();
    }
    const timer = setTimeout(save, 250);
    return () => clearTimeout(timer);
  }, [state, save]);
  useEffect(() => {
    // Android can close the app the moment it leaves the screen.
    const hide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", save);
    };
  }, [save]);

  const apply = useCallback((next: Saved) => {
    latest.current = next;
    setState(next);
  }, []);

  const settle = useCallback((next: Shelf) => apply({ version: 1, ...settled(next) }), [apply]);

  /** Change a page. Edits with the same key, close together, are one step to undo. */
  const change = useCallback(
    (doc: Doc, key = "") => {
      const before = latest.current.docs.find((item) => item.id === doc.id);
      if (!before || before === doc) return;
      const history = past.current.get(doc.id) ?? { docs: [], key: "", at: 0, began: 0 };
      const now = Date.now();
      const same = key && key === history.key && now - history.at < 1500 && now - history.began < 5000;
      past.current.set(doc.id, { docs: same ? history.docs : [...history.docs.slice(-199), before], key, at: now, began: same ? history.began : now });
      const next = { ...doc, updatedAt: now };
      apply({ ...latest.current, docs: holdPins(agree(latest.current.docs.map((item) => (item.id === doc.id ? next : item)), next), before, next) });
    },
    [apply],
  );

  /** Look at another part of a page. Nothing is written, so there is nothing to undo. */
  const turn = useCallback((doc: Doc) => apply({ ...latest.current, docs: latest.current.docs.map((item) => (item.id === doc.id ? doc : item)) }), [apply]);

  const undo = useCallback(
    (id: string) => {
      const history = past.current.get(id);
      const before = history?.docs.at(-1);
      if (!history || !before) return;
      past.current.set(id, { docs: history.docs.slice(0, -1), key: "", at: 0, began: 0 });
      apply({ ...latest.current, docs: agree(latest.current.docs.map((item) => (item.id === id ? before : item)), before) });
    },
    [apply],
  );

  /** Opens a desktop book, or brings the copy already here up to date. Says what happened, if that is not plain to see, and which modes it has work in. */
  const openBook = useCallback(
    async (file: File): Promise<{ said: string; modes: Mode[] }> => {
      const { snapshots, ...book } = await readBook(file);
      const title = book.project.title;
      const here = latest.current.docs.find((item): item is WriteDoc => item.mode === "write" && isSameBook(item, book));
      const caught = here && catchUp(foldIn(here, latest.current.docs), book, await originOf(here.id).then(startOf).catch(() => ({})));
      const doc: WriteDoc = caught ? { ...caught.book, title } : { ...(newDoc("write") as WriteDoc), ...book, title };
      const pages = spreadOut(doc, book, latest.current.docs);
      const fresh = new Set([doc, ...pages].map((item) => item.id));
      const docs = [doc, ...pages, ...latest.current.docs.filter((item) => !fresh.has(item.id))];
      if (JSON.stringify(docs).length > ROOM) throw new Error(t("Not enough room on this phone. Delete a book here, then try again."));
      await keepOrigin(doc.id, file);
      await bringSnapshots(doc.id, snapshots, here && firstSeen(here.project, book.project, book.project.phone?.desk), { ...book.project.phone?.brought });
      for (const item of [doc, ...pages]) {
        const old = latest.current.docs.find((page) => page.id === item.id);
        // One with nothing new on it only takes note of what the desktop has.
        if (old && written(old) === written(item)) turn(item);
        else if (old) change(item);
        else apply({ ...latest.current, docs: [item, ...latest.current.docs] });
      }
      // The project is open in every tab, just as it was on the desktop.
      // A project nothing was ever put in, such as the one a new phone starts with, makes way.
      const { docs: all } = latest.current;
      const empty = new Set(booksIn(all).filter((book) => book.id !== doc.id && isBlank(book) && !all.some((item) => projectOf(item) === book.id && hasWork(item))).map((book) => book.id));
      settle({ ...latest.current, docs: all.filter((item) => !empty.has(projectOf(item))), project: doc.id });
      const modes = MODES.filter((mode) => [doc, ...pages].some((item) => item.mode === mode && hasWork(item)));
      if (!caught) return { said: t("Opened “{title}”: its book, and its own page in every tab.", { title }), modes };
      const { updated, added, both, clashes, also } = caught.report;
      const said = updated.length + added.length + both.length + clashes + also.length ? t("Up to date with the desktop. From this phone: {homecomingText}", { homecomingText: homecomingText(caught.report) }) : t("Up to date with the desktop.");
      return { said, modes };
    },
    [apply, change, turn, settle],
  );

  /** A page as it is this moment. */
  const now = useCallback((id: string) => latest.current.docs.find((item) => item.id === id)!, []);
  const setMode = useCallback((mode: Mode) => apply({ ...latest.current, mode }), [apply]);
  /** Opens a page, and the project it is in. */
  const openDoc = useCallback(
    (doc: Doc) => {
      const [now, project] = [latest.current, projectOf(doc)];
      settle({ ...now, project, opens: { ...now.opens, [project]: { ...now.opens[project], [doc.mode]: doc.id } } });
    },
    [settle],
  );
  const openProject = useCallback((project: string) => settle({ ...latest.current, project }), [settle]);
  /** A new project, reusing one that has nothing in it yet. */
  const addProject = useCallback(() => {
    const now = latest.current;
    const blank = booksIn(now.docs).find((book) => isBlank(book) && !now.docs.some((doc) => projectOf(doc) === book.id && doc !== book && hasWork(doc)));
    const book = blank ?? (newDoc("write") as WriteDoc);
    settle({ ...now, docs: blank ? now.docs : [book, ...now.docs], project: book.id });
  }, [settle]);
  /** Another board, or another loose page, reusing one that is still blank. */
  const addDoc = useCallback(
    (mode: Exclude<Mode, "write">) => {
      const { docs, project } = latest.current;
      const blank = docs.find((item) => item.mode === mode && projectOf(item) === project && isBlank(item));
      const doc = blank ?? newPage(mode, booksIn(docs).find((book) => book.id === project));
      if (!blank) apply({ ...latest.current, docs: [doc, ...docs] });
      openDoc(doc);
    },
    [apply, openDoc],
  );
  /** Words as a loose page of the open project, or a page of their own in none. Gives back its id. */
  const keepLoose = useCallback(
    (text: string, lines: Lines): string => {
      const { docs, project } = latest.current;
      const book = booksIn(docs).find((item) => item.id === project);
      const { docs: next, id } = addLoose(docs, text, lines, book);
      urgent.current = true;
      if (book) change(next.find((item) => item.id === book.id)!);
      else apply({ ...latest.current, docs: next });
      return id;
    },
    [apply, change],
  );
  /** A clean scratchpad page in a project. The one that was there goes to its loose pages. Gives back what changed, before and after, for undoing. */
  const turnPad = useCallback(
    (doc: ScratchDoc): { before: Doc[]; after: Doc[] } => {
      const ids = [doc.id, projectOf(doc)];
      const now = () => latest.current.docs.filter((item) => ids.includes(item.id));
      const before = now();
      keepLoose(doc.text, "joined");
      change({ ...doc, text: "" });
      return { before, after: now() };
    },
    [change, keepLoose],
  );
  const removeDoc = useCallback((doc: Doc) => {
    const board = doc.mode === "board" ? doc.home?.board?.id : undefined;
    // Out of its book as well, so that the desktop hears of it.
    const without = (item: Doc): Doc => (board && item.mode === "write" && item.id === projectOf(doc) ? { ...item, project: { ...item.project, boards: item.project.boards.filter((other) => other.id !== board) } } : item);
    settle({ ...latest.current, docs: latest.current.docs.filter((item) => item.id !== doc.id).map(without) });
  }, [settle]);
  /** Everything in a project, gone from this phone. Gives back what went, for undoing. */
  const removeProject = useCallback(
    (project: string) => {
      const gone = latest.current.docs.filter((doc) => projectOf(doc) === project);
      settle({ ...latest.current, docs: latest.current.docs.filter((doc) => !gone.includes(doc)) });
      return gone;
    },
    [settle],
  );
  const restoreDocs = useCallback((docs: Doc[]) => settle({ ...latest.current, docs: [...docs, ...latest.current.docs], project: projectOf(docs[0]) }), [settle]);
  /** A project from a backup, in place of what is here of it. It opens. */
  const returnProject = useCallback(
    (project: string, docs: Doc[]) => {
      const others = latest.current.docs.filter((doc) => projectOf(doc) !== project && !docs.some((item) => item.id === doc.id));
      if (JSON.stringify([...docs, ...others]).length > ROOM) throw new Error(t("Not enough room on this phone. Delete a book here, then try again."));
      // Undo would mix the pages from before with the ones put back.
      for (const doc of [...docs, ...latest.current.docs.filter((item) => projectOf(item) === project)]) past.current.delete(doc.id);
      settle({ ...latest.current, docs: [...docs, ...others], project });
    },
    [settle],
  );
  /** A loose page into a project, which opens. */
  const moveDoc = useCallback((page: PageDoc, book: WriteDoc) => settle({ ...latest.current, docs: moveInto(latest.current.docs, page, book), project: book.id, opens: page.mode === "board" ? { ...latest.current.opens, [book.id]: { ...latest.current.opens[book.id], board: page.id } } : latest.current.opens }), [settle]);

  const open = state.opens[state.project] ?? {};
  const doc = state.docs.find((item) => item.id === open[state.mode])!;
  const book = booksIn(state.docs).find((item) => item.id === state.project);
  return { ...state, doc, book, saved, canUndo: (id: string) => (past.current.get(id)?.docs.length ?? 0) > 0, now, change, turn, undo, openBook, setMode, openDoc, openProject, addProject, addDoc, keepLoose, turnPad, removeDoc, removeProject, restoreDocs, returnProject, moveDoc };
}
