import { t } from "../../../src/i18n";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { createId } from "../../../src/model/ids";
import { toBase64 } from "../voice/wav";
import { sessionFor } from "./sessions";

/** Missives: photos of handwritten pages, cut out and kept on this phone until the writer deletes them. */
export type SavedPage = { id: string; at: number; /** The project it goes with. */ project: string; /** The stack it was taken in (see sessions.ts). */ session?: number; jpeg: Blob; /** The desktop has it as it is now. */ sent?: boolean };

function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("novel-surgeon-mobile-pages", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("pages", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const change = open.result.transaction("pages", mode);
      const request = act(change.objectStore("pages"));
      change.oncomplete = () => (open.result.close(), resolve(request.result));
      change.onabort = change.onerror = () => (open.result.close(), reject(change.error));
    };
  });
}

/** Oldest first, the order they were written in. */
export const savedPages = async (): Promise<SavedPage[]> => (await run<SavedPage[]>("readonly", (store) => store.getAll())).sort((a, b) => a.at - b.at);

/** With the `id` of a saved page, takes its place. */
export async function keepPage(jpeg: Blob, project: string, id?: string): Promise<void> {
  const old = id && (await run<SavedPage | undefined>("readonly", (store) => store.get(id)));
  await navigator.storage?.persist?.().catch(() => false);
  const now = Date.now();
  const made = old || { id: createId("page"), at: now, session: sessionFor(await savedPages(), project, now) };
  await run("readwrite", (store) => store.put({ ...made, project, jpeg, sent: false })).catch(() => {
    throw new Error(t("Not enough room on this phone for that missive."));
  });
}
export async function markSent(id: string): Promise<void> {
  const page = await run<SavedPage | undefined>("readonly", (store) => store.get(id));
  if (page) await run("readwrite", (store) => store.put({ ...page, sent: true }));
}
export const dropPage = (id: string) => run("readwrite", (store) => store.delete(id));

export async function sharePages(pages: SavedPage[]): Promise<void> {
  const files: string[] = [];
  for (const [index, { jpeg }] of pages.entries()) files.push((await Filesystem.writeFile({ path: `Page ${index + 1}.jpg`, data: await toBase64(jpeg), directory: Directory.Cache })).uri);
  await Share.share({ title: t("Missives"), files });
}
