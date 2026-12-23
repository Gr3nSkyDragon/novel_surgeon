/** Kept recordings, by id, on this phone only. */
function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("novel-surgeon-mobile-audio", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("recordings");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const change = open.result.transaction("recordings", mode);
      const request = act(change.objectStore("recordings"));
      change.oncomplete = () => (open.result.close(), resolve(request.result));
      change.onabort = change.onerror = () => (open.result.close(), reject(change.error));
    };
  });
}

export const saveAudio = (id: string, audio: Blob) => run("readwrite", (store) => store.put(audio, id));
export const readAudio = (id: string) => run<Blob | undefined>("readonly", (store) => store.get(id));

/** Clears recordings no note has any more. Run at launch, when nothing can be undone back into place. */
export async function sweepAudio(wanted: Set<string>): Promise<void> {
  const ids = await run("readonly", (store) => store.getAllKeys());
  for (const id of ids) if (!wanted.has(String(id))) await run("readwrite", (store) => store.delete(id));
}
