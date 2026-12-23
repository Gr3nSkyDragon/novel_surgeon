/** The desktop files that books were opened from, by page, so their pictures and history can go back with them. */
function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("novel-surgeon-mobile-books", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("origins");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const change = open.result.transaction("origins", mode);
      const request = act(change.objectStore("origins"));
      change.oncomplete = () => (open.result.close(), resolve(request.result));
      change.onabort = change.onerror = () => (open.result.close(), reject(change.error));
    };
  });
}

export const keepOrigin = (id: string, file: Blob) => run("readwrite", (store) => store.put(file, id));
export const originOf = (id: string) => run<Blob | undefined>("readonly", (store) => store.get(id));

/** Clears files whose book is gone. Run at launch, when nothing can be undone back into place. */
export async function sweepOrigins(wanted: Set<string>): Promise<void> {
  const ids = await run("readonly", (store) => store.getAllKeys());
  for (const id of ids) if (!wanted.has(String(id))) await run("readwrite", (store) => store.delete(id));
}
