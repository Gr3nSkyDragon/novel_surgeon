import { t } from "../../src/i18n";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { bookPictures } from "../../src/model/bible";
import { hash } from "../../src/model/phone";
import { snapshotMarks, type SnapshotFiles } from "../../src/model/phoneSnapshots";
import { pairedDesk, syncWithDesk } from "./desk";
import { bookFile } from "./model/book";
import { foldIn } from "./model/pages";
import { ORIGIN_KEPT, originOf } from "./origins";
import { pictureBytes } from "./pictures";
import { useSettings } from "./settings";
import { snapshotsToSend } from "./snaps";
import { booksIn, projectOf, type Doc, type WriteDoc } from "./store";

/**
 * Keeping a book in step with the desktop by itself, while both apps are open
 * on the same network. Each round sends the book if anything in it changed
 * here, and takes the desktop's copy if anything changed there, by the same
 * rules as sending and receiving by hand. Pictures the other side has are left
 * out. The outline still goes by hand, since the desktop asks about it first.
 */
type Known = { /** The desktop's book as it last came, and this one as it was then. */ state: string; print: string };
const KEY = "novel-surgeon-mobile.synced";
/** Seconds between looks when nothing changed here, and after the desktop didn't answer. */
const [LOOK, AWAY] = [15, 45];
/** How long the pages must rest first. */
const REST = 3000;

function known(id?: string): Record<string, Known> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Known>;
    return id ? { [id]: all[id] } : all;
  } catch {
    return {};
  }
}
const know = (id: string, now: Known) => localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...Object.entries(known()).filter(([other]) => other !== id).slice(-9), [id, now]])));

export const printOf = (book: WriteDoc, docs: Doc[], snapshots: SnapshotFiles): string => {
  const { project, texts, title } = foldIn(book, docs);
  return hash(JSON.stringify([title, { ...project, phone: undefined }, texts, snapshotMarks(snapshots)]));
};

/** The pictures and fonts in a book's file, looked up once for each file. */
let listed: { id: string; names: string[] } | null = null;
if (typeof window !== "undefined") window.addEventListener(ORIGIN_KEPT, () => (listed = null));
async function assetsOf(id: string, origin: Blob | undefined): Promise<string[]> {
  if (listed?.id === id) return listed.names;
  const { default: JSZip } = await import("jszip");
  const names = origin ? Object.keys((await JSZip.loadAsync(await origin.arrayBuffer())).files).filter((name) => /^assets\/[^/]+$/.test(name)) : [];
  listed = { id, names };
  return names;
}

/** The desktop's file with the pictures it left out put back, from the file before it. */
export async function whole(file: Uint8Array<ArrayBuffer>, origin: Blob | undefined, assets: string[]): Promise<File> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(file);
  if (origin) {
    const before = await JSZip.loadAsync(await origin.arrayBuffer());
    for (const path of assets) {
      const bytes = zip.file(path) ? null : await before.file(path)?.async("uint8array");
      if (bytes) zip.file(path, bytes);
    }
  }
  return new File([await zip.generateAsync({ type: "blob", compression: "DEFLATE" })], "book.novelsurgeon");
}

type Desk = { talk: typeof syncWithDesk; open: (file: File) => Promise<void>; /** Only send: someone is writing. */ hold?: boolean };
export type Round = "same" | "sent" | "came" | "off" | "busy" | "closed";

/** One round. `docs` gives every page as it is at that moment. */
export async function syncBook(id: string, docs: () => Doc[], { talk, open, hold }: Desk): Promise<Round> {
  const start = docs();
  const book = booksIn(start).find((item) => item.id === id);
  if (!book) return "closed";
  const [origin, snapshots] = await Promise.all([originOf(id), snapshotsToSend(id)]);
  const last = known(id)[id];
  const print = printOf(book, start, snapshots);
  const changed = print !== last?.print;
  const full = foldIn(book, start);
  const shown = bookPictures(full.project, full.texts);
  const own = await pictureBytes(shown);
  // What was turned down when the book came stays on the desktop.
  const assets = [...new Set([...(await assetsOf(id, origin)), ...own.map(({ path }) => path), ...(origin ? shown : [])])];
  const title = book.title.trim() || t("Untitled");
  const file = changed ? await bookFile(full, title, origin, own, snapshots, true) : undefined;
  const { message, file: came } = await talk({ type: "sync", name: "phone.novelsurgeon", book: { createdAt: book.project.createdAt, chapters: book.project.chapters.map((chapter) => chapter.id) }, state: last?.state ?? "", assets, ...(hold ? { hold } : {}) }, file);
  if (message.type === "wait") return message.why;
  if (message.type !== "synced") throw new Error(t("Update both apps, then try again."));
  const mine = (all: Doc[]) => all.filter((doc) => projectOf(doc) === id);
  if (message.file) {
    const next = await whole(came, origin, message.assets);
    // Written in since: the next round takes it.
    const now = mine(docs());
    if (now.length !== mine(start).length || now.some((doc) => !start.includes(doc))) return "busy";
    await open(next);
  }
  const after = docs();
  const now = booksIn(after).find((item) => item.id === id);
  if (now) know(id, { state: message.state, print: message.file ? printOf(now, after, await snapshotsToSend(id)) : print });
  return message.file ? "came" : changed ? "sent" : "same";
}

let said = "";
const hearers = new Set<() => void>();
const say = (next: string) => {
  if (said === next) return;
  said = next;
  hearers.forEach((hear) => hear());
};
export const useSyncSaid = () => useSyncExternalStore((hear) => (hearers.add(hear), () => void hearers.delete(hear)), () => said);

const SAID: Record<Exclude<Round, "same" | "sent" | "came">, string> = { off: t("Turn it on in the desktop’s phone window too."), busy: t("Waiting for a pause on the desktop."), closed: t("Open this book on the desktop.") };

/** Runs the rounds for the project that is open. `free` is false while something is up that must not change underneath, and `writing` while the keyboard is. */
export function useSync(latest: RefObject<Doc[]>, now: { project: string | undefined; free: boolean; writing: boolean; open: (file: File) => Promise<void> }): void {
  const { sync } = useSettings();
  const live = useRef(now);
  live.current = now;
  const [seen, setSeen] = useState(document.visibilityState === "visible");
  useEffect(() => {
    const look = () => setSeen(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  const on = sync && seen && Capacitor.isNativePlatform();
  useEffect(() => {
    if (!on) return;
    let over = false;
    let timer = 0;
    let next = 0;
    let docs: Doc[] | null = null;
    let away = false;
    const turn = async () => {
      const { project: book, free, writing, open } = live.current;
      const fresh = latest.current !== docs && !away;
      if (!pairedDesk() || !book || !free || Date.now() - touched(latest.current) < REST || (!fresh && Date.now() < next)) return;
      docs = latest.current;
      try {
        const round = await syncBook(book, () => latest.current, { talk: syncWithDesk, open, hold: writing });
        docs = latest.current;
        away = false;
        next = Date.now() + LOOK * 1000;
        say(round === "same" || round === "sent" || round === "came" ? t("In step with the desktop.") : SAID[round]);
        if (round === "busy") docs = null;
      } catch (reason) {
        away = true;
        next = Date.now() + AWAY * 1000;
        say(reason instanceof Error ? reason.message : t("The desktop didn't answer."));
      }
    };
    const loop = () => void turn().finally(() => !over && (timer = window.setTimeout(loop, 2000)));
    loop();
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [on, latest]);
}

const touched = (docs: Doc[]) => Math.max(0, ...docs.map((doc) => doc.updatedAt));
