import { t } from "../../src/i18n";
import { bytesToBase64, hashBytes } from "../../src/storage/store";
import { PICTURE_PATH } from "../../src/model/phone";

/** Pictures added to boards on this phone, by the name they will have in the desktop's book. */
function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("novel-surgeon-mobile-pictures", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("pictures");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const change = open.result.transaction("pictures", mode);
      const request = act(change.objectStore("pictures"));
      change.oncomplete = () => (open.result.close(), resolve(request.result));
      change.onabort = change.onerror = () => (open.result.close(), reject(change.error));
    };
  });
}

const LONGEST = 1600;

/** Takes a photo or picture in, no larger than a board needs. `tall` is its height for a width of 1. */
export async function keepPicture(file: Blob): Promise<{ picture: string; tall: number }> {
  const found = await createImageBitmap(file).catch(() => {
    throw new Error(t("Couldn't read that picture. Try another."));
  });
  const shrink = Math.min(1, LONGEST / Math.max(found.width, found.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(found.width * shrink));
  canvas.height = Math.max(1, Math.round(found.height * shrink));
  const pen = canvas.getContext("2d")!;
  // A see-through picture would turn black as a JPEG.
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(found, 0, 0, canvas.width, canvas.height);
  found.close();
  const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!small) throw new Error(t("Couldn't read that picture. Try another."));
  const picture = `assets/${await hashBytes(new Uint8Array(await small.arrayBuffer()))}.jpg`;
  await navigator.storage?.persist?.().catch(() => false);
  await run("readwrite", (store) => store.put(small, picture)).catch(() => {
    throw new Error(t("Not enough room on this phone for that picture."));
  });
  return { picture, tall: Math.round((canvas.height / canvas.width) * 1000) / 1000 };
}

/** Those of these pictures that were added here. The rest came with a desktop book, which still has them. */
export async function ownPictures(paths: string[]): Promise<{ path: string; blob: Blob }[]> {
  const found = await Promise.all([...new Set(paths)].map(async (path) => ({ path, blob: await run<Blob | undefined>("readonly", (store) => store.get(path)) })));
  return found.flatMap(({ path, blob }) => (blob ? [{ path, blob }] : []));
}
export const pictureBytes = async (paths: string[]) => Promise.all((await ownPictures(paths)).map(async ({ path, blob }) => ({ path, bytes: new Uint8Array(await blob.arrayBuffer()) })));
export const pictureText = async (paths: string[]) => Object.fromEntries((await pictureBytes(paths)).map(({ path, bytes }) => [path, bytesToBase64(bytes)]));

/** Every picture these pages name. */
export const picturesNamed = (pages: unknown): string[] => [...new Set(JSON.stringify(pages).match(new RegExp(PICTURE_PATH.source.slice(1, -1), "g")))];
/** A picture out of a backup. */
export const returnPicture = (path: string, bytes: Uint8Array<ArrayBuffer>) => run("readwrite", (store) => store.put(new Blob([bytes], { type: "image/jpeg" }), path));

/** Clears pictures no page has any more. Run at launch, when nothing can be undone back into place. */
export async function sweepPictures(pages: unknown): Promise<void> {
  const wanted = new Set(picturesNamed(pages));
  for (const path of await run("readonly", (store) => store.getAllKeys())) if (!wanted.has(String(path))) await run("readwrite", (store) => store.delete(path));
}
