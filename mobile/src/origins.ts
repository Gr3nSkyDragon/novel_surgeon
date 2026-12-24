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

/** Said when a book's file has been replaced, so pages already open look in it again. */
export const ORIGIN_KEPT = "origin-kept";

/** Asks the phone never to clear these to make room: the book's pictures are in no other place here. */
export async function keepOrigin(id: string, file: Blob): Promise<void> {
  await navigator.storage?.persist?.().catch(() => false);
  await run("readwrite", (store) => store.put(file, id));
  window.dispatchEvent(new Event(ORIGIN_KEPT));
}
/** Pictures out of a book's file, as addresses the page can show. */
export async function picturesFrom(id: string, paths: string[]): Promise<Record<string, string>> {
  const origin = await originOf(id);
  if (!origin) return {};
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await origin.arrayBuffer());
  const found = await Promise.all(paths.map(async (path) => [path, await zip.file(path)?.async("blob")] as const));
  const kind = (path: string) => `image/${path.endsWith(".svg") ? "svg+xml" : path.split(".").pop()!.replace("jpg", "jpeg")}`;
  return Object.fromEntries(found.flatMap(([path, blob]) => (blob ? [[path, URL.createObjectURL(new Blob([blob], { type: kind(path) }))]] : [])));
}

/** Whether any of these is not in the file. */
export async function lacks(file: Blob, paths: string[]): Promise<boolean> {
  if (!paths.length) return false;
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  return paths.some((path) => !zip.file(path));
}

export const originOf = (id: string) => run<Blob | undefined>("readonly", (store) => store.get(id));

/** Clears files whose book is gone. Run at launch, when nothing can be undone back into place. */
export async function sweepOrigins(wanted: Set<string>): Promise<void> {
  const ids = await run("readonly", (store) => store.getAllKeys());
  for (const id of ids) if (!wanted.has(String(id))) await run("readwrite", (store) => store.delete(id));
}
