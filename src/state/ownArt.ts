import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import { groupOf, registerOrnament, type OrnamentMoves } from "../model/ornaments";
import { registerOwnFace, registerOwnFont, textFontId, type PageStyle } from "../model/pageStyle";
import { maskOf, readDropCaps, readPiece, readTextFont } from "../model/ownPieces";
import type { OrnamentUse } from "../model/ornaments";
import { artOf, dropBox, holdArt, holdBox, type BoxArt } from "../model/boxArt";
import { drawBox } from "../model/ownBoxes";
import type { OwnBox, OwnFace, OwnFont, OwnPiece, Project } from "../model/types";
import type { ProjectStore } from "../storage/store";

/**
 * The writer's own ornaments, drop caps, typefaces, and message designs. They live in two places: a
 * collection on this computer, so a piece added once is offered in every book,
 * and the assets folder of each book that uses them, so a book that moves to
 * another computer keeps its looks.
 */
type Kinds = { piece: OwnPiece; font: OwnFont; box: OwnBox; face: OwnFace };
export type OwnItem = { [Kind in keyof Kinds]: Pick<Kinds, Kind> & { [Other in Exclude<keyof Kinds, Kind>]?: undefined } }[keyof Kinds];
const partOf = (item: OwnItem): OwnPiece | OwnFont | OwnBox | OwnFace => item.piece ?? item.font ?? item.face ?? item.box!;
const itemsOf = (own: Project["own"]): OwnItem[] => [...(own?.pieces ?? []).map((piece) => ({ piece })), ...(own?.fonts ?? []).map((font) => ({ font })), ...(own?.faces ?? []).map((face) => ({ face })), ...(own?.boxes ?? []).map((box) => ({ box }))];
/** Whether a piece already here is just as this one says. */
const same = (known: OwnItem | undefined, item: OwnItem) => !!known && known.piece?.tint === item.piece?.tint && JSON.stringify(known.box) === JSON.stringify(item.box);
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

export function ownBoxList(project: Project | null | undefined): OwnBox[] {
  return offered(project).flatMap((item) => item.box ?? []);
}

function offered(project: Project | null | undefined): OwnItem[] {
  const ids = new Set([...collection, ...itemsOf(project?.own).map(idOf)]);
  return [...ids].flatMap((id) => held.get(id)?.item ?? []);
}

async function hold(item: OwnItem, bytes: Uint8Array): Promise<void> {
  const before = held.get(idOf(item));
  if (same(before?.item, item)) return;
  if (item.box) {
    holdBox(await drawBox(item.box, bytes));
    held.set(item.box.id, { item, bytes, url: "" });
    return;
  }
  const blob = new Blob([bytes as BlobPart], { type: item.piece ? "image/png" : "font/ttf" });
  const url = before?.url ?? URL.createObjectURL(blob);
  if (item.piece) {
    const mask = item.piece.tint ? URL.createObjectURL(await maskOf(blob)) : undefined;
    const { id, name, use, w, h } = item.piece;
    registerOrnament(id, { id, name, use, w, h, own: { picture: url, mask } });
  } else if (item.face) {
    registerOwnFace(item.face, url);
  } else {
    registerOwnFont(item.font, url);
  }
  held.set(idOf(item), { item, bytes, url });
}

function idOf(item: OwnItem): string {
  return partOf(item).id;
}

/** Bring in what a book carries. Returns the names of pieces whose files are gone. */
export async function holdBook(project: Project, store: ProjectStore): Promise<string[]> {
  holdArt(project.own?.art);
  const lost: string[] = [];
  const before = version;
  let news = false;
  await Promise.all(
    itemsOf(project.own).map(async (item) => {
      const known = held.get(idOf(item));
      if (same(known?.item, item)) return;
      try {
        const bytes = known?.bytes ?? (await store.readBytes(`${ASSETS}/${partOf(item).file}`));
        if (!bytes) throw new Error("missing");
        await hold(item, bytes);
        news = true;
      } catch {
        lost.push(partOf(item).name);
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
  const faces = [...(project.own?.faces ?? [])];
  for (const { item, bytes } of held.values()) {
    if (!item.face || textFontId(item.face.name) !== page.font || faces.some((face) => face.id === item.face.id)) continue;
    faces.push(item.face);
    files.push({ path: `${ASSETS}/${item.face.file}`, bytes });
  }
  for (const id of new Set([page.headpiece, page.tailpiece, page.sceneBreak, page.dropFont])) {
    const found = held.get(id);
    if (!found || pieces.some((piece) => piece.id === id) || fonts.some((font) => font.id === id)) continue;
    if (found.item.piece) pieces.push(found.item.piece);
    else if (found.item.font) fonts.push(found.item.font);
    files.push({ path: `${ASSETS}/${partOf(found.item).file}`, bytes: found.bytes });
  }
  return files.length ? { project: { ...project, own: { ...project.own, pieces, fonts, ...(faces.length ? { faces } : {}) } }, files } : { project, files };
}

/** The message designs these words use that the book doesn't carry yet, or carries as they were before. */
export function carryBoxes(project: Project, texts: Iterable<string>): { boxes: OwnBox[]; files: { path: string; bytes: Uint8Array }[] } | null {
  const used = new Set<string>();
  for (const text of texts) if (text.includes("own-")) for (const [, id] of text.matchAll(/^\s*:::\s*text\s+(own-[0-9a-f]+)\s*$/gim)) used.add(id.toLowerCase());
  const has = project.own?.boxes ?? [];
  const lacking = [...used].flatMap((id) => (has.some((box) => box.id === id) ? [] : (held.get(id) ?? [])));
  return lacking.length ? { boxes: [...has, ...lacking.map(({ item }) => item.box!)], files: lacking.map(({ item, bytes }) => ({ path: `${ASSETS}/${item.box!.file}`, bytes })) } : null;
}

/** The designs drawn with AI that these words use and the book doesn't carry yet, with those it does. */
export function carryArt(project: Project, texts: Iterable<string>): BoxArt[] | null {
  const has = project.own?.art ?? [];
  const used = new Set<string>();
  for (const text of texts) if (text.includes("ai-")) for (const [, id] of text.matchAll(/^\s*:::\s*text\s+(ai-[a-z]+)\s*$/gim)) used.add(id.toLowerCase());
  const lacking = [...used].flatMap((id) => (has.some((design) => design.id === id) ? [] : (artOf(id) ?? [])));
  return lacking.length ? [...has, ...lacking] : null;
}

/** Keeps a message design in the collection, new or changed. */
export async function keepBox(box: OwnBox, bytes: Uint8Array): Promise<void> {
  await hold({ box }, bytes);
  if (!collection.includes(box.id)) collection = [...collection, box.id];
  changed();
  await save({ box, id: box.id, bytes, at: Date.now() });
}
export const boxBytes = (id: string): Uint8Array | undefined => held.get(id)?.bytes;
/** Takes a message design away here. Its bubbles are ordinary ones until it is back. */
export async function forgetBox(id: string): Promise<void> {
  held.delete(id);
  dropBox(id);
  await forgetOwn(id);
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
      notes.push(reason instanceof Error ? reason.message : t("“{name}” could not be added.", { name: file.name }));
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

/** Add typefaces for the book's text. Each file is one style of one. Returns the typeface to choose, and anything worth saying. */
export async function addTextFonts(files: File[]): Promise<{ id?: string; notes: string[] }> {
  let id: string | undefined;
  const notes = new Set<string>();
  for (const file of files) {
    try {
      const { item, bytes, warning } = await readTextFont(file);
      await keep({ face: item }, bytes);
      id ??= textFontId(item.name);
      if (warning) notes.add(warning);
    } catch (reason) {
      notes.add(reason instanceof Error ? reason.message : `“${file.name}” could not be added.`);
    }
  }
  changed();
  return { id, notes: [...notes] };
}

/** Takes a typeface out of the collection, with every style of it. Books that use it keep their copy. */
export async function forgetTextFont(id: string): Promise<void> {
  for (const { item } of [...held.values()]) {
    if (!item.face || textFontId(item.face.name) !== id) continue;
    held.delete(item.face.id);
    registerOwnFace(item.face, null);
    await forgetOwn(item.face.id);
  }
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
      const item: OwnItem = entry.piece ? { piece: entry.piece } : entry.font ? { font: entry.font } : entry.face ? { face: entry.face } : { box: entry.box! };
      // What the open book says about a piece wins over what the collection remembers.
      if (!held.has(entry.id)) await hold(item, entry.bytes).catch(() => undefined);
    }
    const known = saved.map((entry) => entry.id).filter((id) => held.has(id));
    collection = [...new Set([...known, ...collection])];
    if (known.length) changed();
  })();
  return loading;
}
