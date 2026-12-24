import { useCallback, useEffect, useRef, useState } from "react";
import { createId } from "../../src/model/ids";
import { emptyCanvas, type Canvas } from "./model/board";
import { emptyBible, type StoryBible } from "../../src/model/bible";
import { firstSeen, homecomingText } from "../../src/model/phone";
import { catchUp, isSameBook, newBook, readBook, type Book } from "./model/book";
import type { Note } from "./model/notes";
import { newPoint, type Point } from "./model/outline";
import { agree, foldIn, spreadOut, type Home } from "./model/pages";
import { keepOrigin } from "./origins";
import { bringSnapshots } from "./snaps";

/** The six modes. Each has its own pages, and nothing passes between them. A desktop book brings its own pages for each. */
export type Mode = "scratch" | "notes" | "write" | "outline" | "board" | "bible";
type Base = { id: string; title: string; updatedAt: number };
type Page = Base & { home?: Home };
export type ScratchDoc = Page & { mode: "scratch"; text: string };
export type NotesDoc = Page & { mode: "notes"; notes: Note[] };
export type WriteDoc = Base & Book & { mode: "write" };
export type OutlineDoc = Page & { mode: "outline"; points: Point[] };
export type BoardDoc = Page & { mode: "board"; canvas: Canvas };
export type BibleDoc = Page & { mode: "bible"; bible: StoryBible };
export type Doc = ScratchDoc | NotesDoc | WriteDoc | OutlineDoc | BoardDoc | BibleDoc;

type Saved = { version: 1; mode: Mode; open: Record<Mode, string>; docs: Doc[] };

const KEY = "novel-surgeon-mobile.v1";
/** Phones give the app about 5 million characters. Some are left for writing in. */
const ROOM = 4_500_000;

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
  if (doc.title.trim() || (doc.mode !== "write" && doc.home)) return false;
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
  return doc.title.trim() || firstWords(doc)?.trim().split("\n")[0].slice(0, 60) || "Untitled";
}

function firstWords(doc: Doc): string | undefined {
  if (doc.mode === "scratch") return doc.text;
  if (doc.mode === "notes") return doc.notes.find((note) => note.text.trim())?.text;
  if (doc.mode === "write") return Object.values(doc.texts).find((text) => text.trim())?.replace(/[*\\]/g, "");
  if (doc.mode === "outline") return doc.points.find((point) => point.text.trim())?.text;
  if (doc.mode === "bible") return doc.bible.overview.logline ?? doc.bible.entries.find((entry) => entry.name.trim())?.name;
  return doc.canvas.ideas.find((idea) => idea.text.trim())?.text;
}

const MODES: Mode[] = ["scratch", "notes", "write", "outline", "board", "bible"];

function load(): Saved {
  let saved: Partial<Saved> = {};
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    if (found?.version === 1 && Array.isArray(found.docs)) saved = found;
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  // A mode that has no page yet, as in work saved before it existed, gets a blank one.
  const docs = [...(saved.docs ?? [])];
  const open = { ...saved.open } as Record<Mode, string>;
  for (const mode of MODES) {
    let doc = docs.find((item) => item.id === open[mode]) ?? docs.find((item) => item.mode === mode);
    if (!doc) docs.push((doc = newDoc(mode)));
    open[mode] = doc.id;
  }
  return { version: 1, mode: saved.mode ?? "scratch", open, docs };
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
  useEffect(() => {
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
      apply({ ...latest.current, docs: agree(latest.current.docs.map((item) => (item.id === doc.id ? next : item)), next) });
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
      const caught = here && catchUp(foldIn(here, latest.current.docs), book);
      const doc: WriteDoc = caught ? { ...caught.book, title } : { ...(newDoc("write") as WriteDoc), ...book, title };
      const pages = spreadOut(doc, book, latest.current.docs);
      const fresh = new Set([doc, ...pages].map((item) => item.id));
      const docs = [doc, ...pages, ...latest.current.docs.filter((item) => !fresh.has(item.id))];
      if (JSON.stringify(docs).length > ROOM) throw new Error("Not enough room on this phone. Delete a book here, then try again.");
      await keepOrigin(doc.id, file);
      await bringSnapshots(doc.id, snapshots, here && firstSeen(here.project, book.project), { ...book.project.phone?.brought });
      for (const item of [doc, ...pages]) {
        if (latest.current.docs.some((old) => old.id === item.id)) change(item);
        else apply({ ...latest.current, docs: [item, ...latest.current.docs] });
      }
      // Its pages are ready in the other tabs, except where something is already open.
      const open = { ...latest.current.open, write: doc.id };
      for (const page of pages) {
        const now = latest.current.docs.find((item) => item.id === open[page.mode]);
        if (!now || isBlank(now)) open[page.mode] = page.id;
      }
      apply({ ...latest.current, open });
      const modes = MODES.filter((mode) => [doc, ...pages].some((item) => item.mode === mode && hasWork(item)));
      if (!caught) return { said: "", modes };
      const { updated, added, both, also } = caught.report;
      const said = updated.length + added.length + both.length + also.length ? `Up to date with the desktop. From this phone: ${homecomingText(caught.report)}` : "Up to date with the desktop.";
      return { said, modes };
    },
    [apply, change],
  );

  const setMode = useCallback((mode: Mode) => apply({ ...latest.current, mode }), [apply]);
  const openDoc = useCallback((doc: Doc) => apply({ ...latest.current, open: { ...latest.current.open, [doc.mode]: doc.id } }), [apply]);
  /** A fresh page, reusing one that is still blank. */
  const addDoc = useCallback(
    (mode: Mode) => {
      const now = latest.current;
      const doc = now.docs.find((item) => item.mode === mode && isBlank(item)) ?? newDoc(mode);
      apply({ ...now, docs: now.docs.includes(doc) ? now.docs : [doc, ...now.docs], open: { ...now.open, [mode]: doc.id } });
    },
    [apply],
  );
  const removeDoc = useCallback(
    (doc: Doc) => {
      const now = latest.current;
      let docs = now.docs.filter((item) => item.id !== doc.id);
      let next = docs.find((item) => item.id === now.open[doc.mode]) ?? docs.find((item) => item.mode === doc.mode);
      if (!next) docs = [(next = newDoc(doc.mode)), ...docs];
      apply({ ...now, docs, open: { ...now.open, [doc.mode]: next.id } });
    },
    [apply],
  );
  const restoreDoc = useCallback((doc: Doc) => apply({ ...latest.current, docs: [doc, ...latest.current.docs], open: { ...latest.current.open, [doc.mode]: doc.id } }), [apply]);

  const doc = state.docs.find((item) => item.id === state.open[state.mode]) ?? state.docs.find((item) => item.mode === state.mode)!;
  return { ...state, doc, saved, canUndo: (past.current.get(doc.id)?.docs.length ?? 0) > 0, change, turn, undo, openBook, setMode, openDoc, addDoc, removeDoc, restoreDoc };
}
