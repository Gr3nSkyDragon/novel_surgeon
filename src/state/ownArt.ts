import { useSyncExternalStore } from "react";
import { groupOf, registerOrnament, type OrnamentMoves } from "../model/ornaments";
import { registerOwnFont, type PageStyle } from "../model/pageStyle";
import { maskOf, readDropCaps, readPiece } from "../model/ownPieces";
import type { OrnamentUse } from "../model/ornaments";
import type { OwnFont, OwnPiece, Project } from "../model/types";
import type { ProjectStore } from "../storage/store";

/**
 * The writer's own ornaments and drop caps. They live in two places: a
 * collection on this computer, so a piece added once is offered in every book,
 * and the assets folder of each book that uses them, so a book that moves to
 * another computer keeps its looks.
 */
export type OwnItem = { piece: OwnPiece; font?: undefined } | { font: OwnFont; piece?: undefined };
type Saved = OwnItem & { id: string; bytes: Uint8Array; at: number };

const ASSETS = "assets";
const held = new Map<string, { item: OwnItem; bytes: Uint8Array; url: string }>();
/** What the pickers offer whatever the book: everything in the collection. */
let collection: string[] = [];
let version = 0;
const listeners = new Set<() => void>();

function changed(): void {
  version += 1;
  for (const listener of listeners) listener();
}

/** Changes whenever an own piece arrives, leaves or looks different. */
export function useOwnArt(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
  );
}

/** Own pieces to choose from: the collection, and any others this book brought along. The chosen one is always among them, whatever group it was moved to. */
export function ownPieces(project: Project | null | undefined, use: OrnamentUse, moves: OrnamentMoves, chosen: string): OwnPiece[] {
  return offered(project).flatMap((item) => (item.piece && (item.piece.id === chosen || groupOf(item.piece, moves) === use) ? [item.piece] : []));
}

export function ownFontList(project: Project | null | undefined): OwnFont[] {
  return offered(project).flatMap((item) => item.font ?? []);
}

function offered(project: Project | null | undefined): OwnItem[] {
  const ids = new Set([...collection, ...(project?.own?.pieces ?? []).map((piece) => piece.id), ...(project?.own?.fonts ?? []).map((font) => font.id)]);
  return [...ids].flatMap((id) => held.get(id)?.item ?? []);
}

async function hold(item: OwnItem, bytes: Uint8Array): Promise<void> {
  const before = held.get(idOf(item));
  if (before && before.item.piece?.tint === item.piece?.tint) return;
  const blob = new Blob([bytes as BlobPart], { type: item.piece ? "image/png" : "font/ttf" });
  const url = before?.url ?? URL.createObjectURL(blob);
  if (item.piece) {
    const mask = item.piece.tint ? URL.createObjectURL(await maskOf(blob)) : undefined;
    const { id, name, use, w, h } = item.piece;
    registerOrnament(id, { id, name, use, w, h, own: { picture: url, mask } });
  } else {
    registerOwnFont(item.font, url);
  }
  held.set(idOf(item), { item, bytes, url });
}

function idOf(item: OwnItem): string {
  return item.piece ? item.piece.id : item.font.id;
}

/** Bring in what a book carries. Returns the names of pieces whose files are gone. */
export async function holdBook(project: Project, store: ProjectStore): Promise<string[]> {
  const lost: string[] = [];
  const before = version;
  let news = false;
  const items: OwnItem[] = [...(project.own?.pieces ?? []).map((piece) => ({ piece })), ...(project.own?.fonts ?? []).map((font) => ({ font }))];
  await Promise.all(
    items.map(async (item) => {
      const known = held.get(idOf(item));
      if (known && known.item.piece?.tint === item.piece?.tint) return;
      try {
        const bytes = known?.bytes ?? (await store.readBytes(`${ASSETS}/${(item.piece ?? item.font!).file}`));
        if (!bytes) throw new Error("missing");
        await hold(item, bytes);
        news = true;
      } catch {
        lost.push((item.piece ?? item.font!).name);
      }
    }),
  );
  if (news || version !== before) changed();
  return lost;
}

/** The project with every own piece its page style uses listed, and the files to put in its folder. */
export function carryOwn(project: Project, page: PageStyle): { project: Project; files: { path: string; bytes: Uint8Array }[] } {
  const files: { path: string; bytes: Uint8Array }[] = [];
  const pieces = [...(project.own?.pieces ?? [])];
  const fonts = [...(project.own?.fonts ?? [])];
  for (const id of new Set([page.headpiece, page.tailpiece, page.sceneBreak, page.dropFont])) {
    const found = held.get(id);
    if (!found || pieces.some((piece) => piece.id === id) || fonts.some((font) => font.id === id)) continue;
    if (found.item.piece) pieces.push(found.item.piece);
    else fonts.push(found.item.font!);
    files.push({ path: `${ASSETS}/${(found.item.piece ?? found.item.font!).file}`, bytes: found.bytes });
  }
  return files.length ? { project: { ...project, own: { pieces, fonts } }, files } : { project, files };
}

/** Add pictures as ornaments. Returns what to choose, and anything worth saying. */
export async function addPieces(files: File[], use: OrnamentUse): Promise<{ ids: string[]; notes: string[] }> {
  const ids: string[] = [];
  const notes: string[] = [];
  for (const file of files) {
    try {
      const { item, bytes, warning } = await readPiece(file, use);
      await keep({ piece: item }, bytes);
      ids.push(item.id);
      if (warning) notes.push(warning);
    } catch (reason) {
      notes.push(reason instanceof Error ? reason.message : `“${file.name}” could not be added.`);
    }
  }
  changed();
  return { ids, notes };
}

/** Add one alphabet, from a font or from pictures of letters. */
export async function addDropCaps(files: File[]): Promise<{ id: string; note?: string }> {
  const { item, bytes, warning } = await readDropCaps(files);
  await keep({ font: item }, bytes);
  changed();
  return { id: item.id, note: warning };
}

async function keep(item: OwnItem, bytes: Uint8Array): Promise<void> {
  const id = idOf(item);
  await hold(held.get(id)?.item ?? item, bytes);
  if (!collection.includes(id)) collection = [...collection, id];
  await save({ ...held.get(id)!.item, id, bytes, at: Date.now() } as Saved);
}

/** Switch a piece between its own colors and the ornament color. */
export async function tintPiece(id: string, tint: boolean): Promise<OwnPiece | null> {
  const found = held.get(id);
  if (!found?.item.piece) return null;
  const piece = { ...found.item.piece, tint };
  await hold({ piece }, found.bytes);
  if (collection.includes(id)) await save({ piece, id, bytes: found.bytes, at: Date.now() });
  changed();
  return piece;
}

/** Take a piece out of the collection. Books that use it keep their copy. */
export async function forgetOwn(id: string): Promise<void> {
  collection = collection.filter((item) => item !== id);
  changed();
  await transact("readwrite", (store) => store.delete(id)).catch(() => undefined);
}

/* ---------- The collection, in the browser's database ---------- */

function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("novel-surgeon-own", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("items", { keyPath: "id" });
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const work = database.transaction("items", mode);
      const request = run(work.objectStore("items"));
      work.oncomplete = () => {
        database.close();
        done(request.result);
      };
      work.onabort = work.onerror = () => {
        database.close();
        fail(work.error ?? request.error);
      };
    };
  });
}

async function save(saved: Saved): Promise<void> {
  // Without room to keep it, the piece still works in this book, whose folder gets its own copy.
  await transact("readwrite", (store) => store.put(saved)).catch(() => undefined);
}

let loading: Promise<void> | null = null;

/** Read the collection once, when it is first wanted. */
export function loadCollection(): Promise<void> {
  loading ??= (async () => {
    const saved = (await transact("readonly", (store) => store.getAll() as IDBRequest<Saved[]>).catch(() => [])).sort((left, right) => left.at - right.at);
    for (const entry of saved) {
      const item: OwnItem = entry.piece ? { piece: entry.piece } : { font: entry.font! };
      // What the open book says about a piece wins over what the collection remembers.
      if (!held.has(entry.id)) await hold(item, entry.bytes).catch(() => undefined);
    }
    const known = saved.map((entry) => entry.id).filter((id) => held.has(id));
    collection = [...new Set([...known, ...collection])];
    if (known.length) changed();
  })();
  return loading;
}
