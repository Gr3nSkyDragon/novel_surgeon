import { useEffect, useState, useSyncExternalStore } from "react";
import { COVER_FILE, COVER_SETTINGS_FILE, DEFAULT_CROP, type CoverCrop, type CoverSettings } from "../model/cover";
import type { ProjectStore } from "../storage/store";

/** The ebook cover as it is kept in the book's folder: the writer's own picture, and how it was cropped. */

type Reads = Pick<ProjectStore, "readBytes">;

export type Picture = { url: string; bytes: Uint8Array; mime: string; width: number; height: number; fresh: boolean };

/** Read a book's saved cover settings and original picture, if it has them. */
export async function loadSavedCover(store: Reads): Promise<{ picture: Picture; crop: CoverCrop; hideShelfTitle: boolean } | null> {
  const raw = await store.readBytes(COVER_SETTINGS_FILE).catch(() => null);
  if (!raw) return null;
  try {
    const settings = JSON.parse(new TextDecoder().decode(raw)) as CoverSettings;
    const bytes = await store.readBytes(settings.source);
    if (!bytes) return null;
    const picture = await decodePicture(bytes, mimeFor(settings.source), false);
    return { picture, crop: { ...DEFAULT_CROP, ...settings.crop }, hideShelfTitle: settings.hideShelfTitle === true };
  } catch {
    return null;
  }
}

/** The best picture there is of the cover: the original, or the Kindle-sized copy when the original is gone. */
export async function loadCoverPicture(store: Reads): Promise<{ picture: Picture; crop: CoverCrop } | null> {
  const bytes = await store.readBytes(COVER_FILE).catch(() => null);
  if (!bytes) return null;
  return (await loadSavedCover(store)) ?? { picture: await decodePicture(bytes, "image/jpeg", false), crop: DEFAULT_CROP };
}

export async function decodePicture(bytes: Uint8Array, mime: string, fresh: boolean): Promise<Picture> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("unreadable"));
    image.src = url;
  }).catch((reason) => {
    URL.revokeObjectURL(url);
    throw reason;
  });
  return { url, bytes, mime, fresh, ...size };
}

export function mimeFor(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/jpeg";
}

export function extensionFor(mime: string): string {
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  return "jpg";
}

let version = 0;
const listeners = new Set<() => void>();

/** Tell whatever shows a cover that one was saved or removed. */
export function coverChanged(): void {
  version += 1;
  for (const listener of listeners) listener();
}

/** Goes up each time a cover is saved or removed. */
export function useCoverVersion(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
  );
}

/** Does this book have an ebook cover? Null until the folder has been looked at. */
export function useHasCover(store: Reads | null): boolean | null {
  const at = useCoverVersion();
  const [has, setHas] = useState<boolean | null>(null);
  useEffect(() => {
    if (!store) return setHas(false);
    let live = true;
    void store
      .readBytes(COVER_FILE)
      .catch(() => null)
      .then((bytes) => live && setHas(!!bytes));
    return () => {
      live = false;
    };
  }, [store, at]);
  return has;
}
