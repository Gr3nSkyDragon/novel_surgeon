import { createId } from "../../src/model/ids";
import { wordCount } from "../../src/model/markdown";
import { takeSnapshots, type SnapshotFiles } from "../../src/model/phoneSnapshots";
import type { PhoneMarks } from "../../src/model/types";
import { readSnapshotFile, snapshotPath, writeSnapshotFile, type Snapshot } from "../../src/storage/snapshots";

/**
 * Each book's snapshots, as the files the desktop keeps them in. They are too
 * many words for where the pages are kept. Null is one deleted here: the
 * desktop still has it, and it must not come back with the next copy.
 */
type Kept = Record<string, string | null>;

function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("novel-surgeon-mobile-snapshots", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("books");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const change = open.result.transaction("books", mode);
      const request = act(change.objectStore("books"));
      change.oncomplete = () => (open.result.close(), resolve(request.result));
      change.onabort = change.onerror = () => (open.result.close(), reject(change.error));
    };
  });
}

const keptFor = async (bookId: string): Promise<Kept> => (await run<Kept | undefined>("readonly", (store) => store.get(bookId))) ?? {};
const keep = (bookId: string, files: Kept) => run("readwrite", (store) => store.put(files, bookId));
const put = async (bookId: string, path: string, text: string | null) => void (await keep(bookId, { ...(await keptFor(bookId)), [path]: text }));

/** A chapter's snapshots, newest first. */
export async function snapshotsOf(bookId: string, chapterId: string): Promise<Snapshot[]> {
  const folder = snapshotPath(chapterId, "").replace(/\.md$/, "");
  return Object.entries(await keptFor(bookId))
    .flatMap(([path, text]) => (text !== null && path.startsWith(folder) ? readSnapshotFile(path.slice(folder.length, -3), text) ?? [] : []))
    .sort((left, right) => right.at - left.at);
}

export async function takeSnapshot(bookId: string, chapterId: string, name: string, prose: string): Promise<Snapshot> {
  const snapshot = { id: createId("snap"), name: name.trim(), at: Date.now(), words: wordCount(prose), prose: prose.trim() };
  await put(bookId, snapshotPath(chapterId, snapshot.id), writeSnapshotFile(snapshot));
  return snapshot;
}
export const nameSnapshot = (bookId: string, chapterId: string, snapshot: Snapshot, name: string) => put(bookId, snapshotPath(chapterId, snapshot.id), writeSnapshotFile({ ...snapshot, name: name.trim() }));
export const dropSnapshot = (bookId: string, chapterId: string, id: string) => put(bookId, snapshotPath(chapterId, id), null);

export async function snapshotsToSend(bookId: string): Promise<SnapshotFiles> {
  return Object.fromEntries(Object.entries(await keptFor(bookId)).filter((pair): pair is [string, string] => pair[1] !== null));
}

/** The desktop's snapshots with those taken or renamed here. `base` is how this phone first had them, when the book was already here. */
export async function bringSnapshots(bookId: string, desk: SnapshotFiles, base: PhoneMarks | undefined, brought: PhoneMarks): Promise<void> {
  const here = await keptFor(bookId);
  await keep(bookId, joinSnapshots(here, desk, base, brought));
}
export function joinSnapshots(here: Kept, desk: SnapshotFiles, base: PhoneMarks | undefined, brought: PhoneMarks): Kept {
  const mine = Object.fromEntries(Object.entries(here).filter((pair): pair is [string, string] => pair[1] !== null));
  const dropped = Object.fromEntries(Object.entries(here).filter(([path, text]) => text === null && desk[path] !== undefined));
  return { ...desk, ...(base ? takeSnapshots(desk, mine, base, brought).write : {}), ...dropped };
}

/** Everything kept for a book, those deleted here included, for a backup. */
export const allSnapshots = keptFor;
/** A backup's snapshots, put back beside any taken since. */
export const returnSnapshots = async (bookId: string, files: Kept) => keep(bookId, { ...(await keptFor(bookId)), ...files });

/** Clears those whose book is gone. Run at launch, when nothing can be undone back into place. */
export async function sweepSnapshots(wanted: Set<string>): Promise<void> {
  for (const id of await run("readonly", (store) => store.getAllKeys())) if (!wanted.has(String(id))) await run("readwrite", (store) => store.delete(id));
}
