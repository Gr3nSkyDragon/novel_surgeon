import { t, tn } from "../i18n";
import { useSyncExternalStore } from "react";
import { hashBytes } from "../storage/store";

/**
 * Map stamps the writer brought in from packs of their own. They stay on this
 * computer and are never put in a book: many packs may be used but not passed
 * on, and a book can be shared. The book keeps the finished picture.
 *
 * A stamp's name comes from its file, so bringing in the same pack again, here
 * or on another computer, gives the maps that use it their stamps back.
 */
export type OwnStamp = { id: string; group: string; /** How large it usually is on a map. */ w: number; h: number; /** Black and white: takes the color of the map's ink. */ plain: boolean; url: string };
type Saved = Omit<OwnStamp, "url"> & { bytes: Uint8Array; at: number };

const MOST = 3000;
/** The longest side a stamp is kept at, and is usually drawn at. */
const KEPT = 800;
const USUAL = 320;

let held: OwnStamp[] = [];
const listeners = new Set<() => void>();
const set = (next: OwnStamp[]) => {
  held = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));
export const useOwnStamps = (): OwnStamp[] => useSyncExternalStore(subscribe, () => held);
export const ownStampList = (): OwnStamp[] => held;
export const ownStamp = (id: string): OwnStamp | undefined => held.find((stamp) => stamp.id === id);

const show = ({ bytes, at: _, ...stamp }: Saved): OwnStamp => ({ ...stamp, url: URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" })) });

let loading: Promise<void> | null = null;
export function loadOwnStamps(): Promise<void> {
  loading ??= work<Saved[]>("readonly", (store) => store.getAll())
    .then((saved) => set(saved.sort((a, b) => a.at - b.at).map(show)))
    .catch(() => undefined);
  return loading;
}

type Found = { name: string; group: string; bytes: () => Promise<Uint8Array> };
const PICTURE = /\.(png|webp|gif|jpe?g|svg)$/i;

/** The folder a picture is in is the group it goes to. */
function groupIn(path: string, usual: string): string {
  const folder = path.split("/").slice(-2, -1)[0] ?? "";
  // "Mountains (40)"
  return (folder.replace(/\s*\(\d+\)$/, "").replace(/[_]+/g, " ").trim() || usual).slice(0, 80);
}

async function found(files: File[]): Promise<Found[]> {
  const all: Found[] = [];
  for (const file of files) {
    const bare = file.name.replace(/\.[^.]+$/, "");
    if (/\.zip$/i.test(file.name)) {
      const { default: JSZip } = await import("jszip");
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      for (const entry of Object.values(zip.files)) if (!entry.dir) all.push({ name: entry.name, group: groupIn(entry.name, bare), bytes: () => entry.async("uint8array") });
    } else all.push({ name: file.webkitRelativePath || file.name, group: groupIn(file.webkitRelativePath, "Stamps"), bytes: async () => new Uint8Array(await file.arrayBuffer()) });
  }
  return all.filter(({ name }) => PICTURE.test(name) && !/(^|\/)(__MACOSX|\.)/.test(name));
}

/** Brings in pictures, and zips of them. Says what happened in a few words, or throws them when nothing could be used. */
export async function addOwnStamps(files: File[], progress: (share: number) => void): Promise<string> {
  await loadOwnStamps();
  const pictures = await found(files).catch(() => {
    throw new Error(t("Couldn’t open that zip."));
  });
  if (!pictures.length) throw new Error(files.some(({ name }) => /\.(abr|brushset|tpl)$/i.test(name)) ? t("Brush files can’t be read. Use the pack’s PNG files.") : t("There were no pictures in that."));
  const fresh: Saved[] = [];
  const known = new Set(held.map(({ id }) => id));
  let [bad, already] = [0, 0];
  for (const [index, picture] of pictures.slice(0, MOST).entries()) {
    if (index % 20 === 0) progress(index / Math.min(MOST, pictures.length));
    try {
      const bytes = await picture.bytes();
      const id = `own-${(await hashBytes(bytes)).slice(0, 16)}`;
      if (known.has(id)) {
        already += 1;
        continue;
      }
      known.add(id);
      fresh.push({ id, group: picture.group, ...(await cleaned(bytes, /\.svg$/i.test(picture.name))), at: Date.now() + index / MOST });
    } catch {
      bad += 1;
    }
  }
  if (!fresh.length) throw new Error(already ? t("You already have those.") : t("Couldn’t read those pictures."));
  const kept = await work("readwrite", (store) => fresh.map((stamp) => store.put(stamp)).pop() ?? store.count()).then(() => true, () => false);
  set([...held, ...fresh.map(show)]);
  if (!kept) return t("There wasn’t room to keep these stamps. They are here until you close the app.");
  const left = pictures.length - Math.min(MOST, pictures.length) + bad;
  return tn(fresh.length, "Added {fresh} stamp.{x}", "Added {fresh} stamps.{x}", { fresh: fresh.length, x: left ? t(" {left} couldn’t be added.", { left }) : "" });
}

/** Takes a group away. Maps keep their pictures. */
export async function forgetStamps(group: string): Promise<void> {
  const gone = held.filter((stamp) => stamp.group === group);
  set(held.filter((stamp) => stamp.group !== group));
  await work("readwrite", (store) => gone.map(({ id }) => store.delete(id)).pop() ?? store.count()).catch(() => undefined);
}

/** Cut down to what is drawn, with white paper made see-through. */
async function cleaned(bytes: Uint8Array, svg: boolean): Promise<Pick<Saved, "w" | "h" | "plain" | "bytes">> {
  const source = await pictureOf(bytes, svg);
  const shrink = Math.min(1, 1600 / Math.max(source.width, source.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(source.width * shrink)), Math.max(1, Math.round(source.height * shrink)));
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { width, height } = canvas;
  const picture = pen.getImageData(0, 0, width, height);
  const dots = picture.data;
  const light = (at: number) => (dots[at] * 3 + dots[at + 1] * 6 + dots[at + 2]) / 10;
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((at) => at * 4);
  const onPaper = corners.every((at) => dots[at + 3] > 250 && light(at) > 235);
  let [left, top, right, bottom, color, inked] = [width, height, -1, -1, 0, 0];
  for (let at = 0; at < dots.length; at += 4) {
    if (onPaper) {
      const ink = 255 - light(at);
      dots[at + 3] = Math.min(255, ink * 1.15);
      // Black lines on white become black lines on nothing.
      if (Math.max(dots[at], dots[at + 1], dots[at + 2]) - Math.min(dots[at], dots[at + 1], dots[at + 2]) < 30) dots[at] = dots[at + 1] = dots[at + 2] = 0;
    }
    if (dots[at + 3] < 24) continue;
    inked += 1;
    if (Math.max(dots[at], dots[at + 1], dots[at + 2]) - Math.min(dots[at], dots[at + 1], dots[at + 2]) > 30) color += 1;
    const [x, y] = [(at / 4) % width, Math.floor(at / 4 / width)];
    [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
  }
  if (right < left) throw new Error("empty");
  pen.putImageData(picture, 0, 0);
  const [w, h] = [right - left + 1, bottom - top + 1];
  const fit = Math.min(1, KEPT / Math.max(w, h));
  const small = new OffscreenCanvas(Math.max(1, Math.round(w * fit)), Math.max(1, Math.round(h * fit)));
  const to = small.getContext("2d")!;
  to.imageSmoothingQuality = "high";
  to.drawImage(canvas, left, top, w, h, 0, 0, small.width, small.height);
  const usual = Math.min(1, USUAL / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * usual)), h: Math.max(1, Math.round(h * usual)), plain: color < inked * 0.02, bytes: new Uint8Array(await (await small.convertToBlob({ type: "image/png" })).arrayBuffer()) };
}

async function pictureOf(bytes: Uint8Array, svg: boolean): Promise<ImageBitmap | HTMLImageElement> {
  if (!svg) return createImageBitmap(new Blob([bytes as BlobPart]));
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.width || !image.height) throw new Error(t("no size"));
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function work<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("novel-surgeon-stamps", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("stamps", { keyPath: "id" });
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const act = database.transaction("stamps", mode);
      const request = run(act.objectStore("stamps"));
      act.oncomplete = () => (database.close(), done(request.result as T));
      act.onabort = act.onerror = () => (database.close(), fail(act.error));
    };
  });
}
