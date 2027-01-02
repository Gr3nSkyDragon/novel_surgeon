import { t } from "../i18n";
/**
 * The voice model is big (326 MB), so it is kept as a plain file in the
 * browser's private folder. A download that breaks off carries on where it
 * stopped, and the file is checked each time it is read.
 */
type WritableFile = { truncate(size: number): void; write(data: Uint8Array, options: { at: number }): number; flush(): void; close(): void };
type PrivateFile = FileSystemFileHandle & { createSyncAccessHandle(): Promise<WritableFile> };
export type ModelFile = { address: string; name: string; size: number; sum: string };

export async function modelBytes({ address, name, size, sum }: ModelFile, onProgress: (done: number) => void): Promise<ArrayBuffer> {
  const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("voice", { create: true });
  const file = (await folder.getFileHandle(name, { create: true })) as PrivateFile;
  let have = (await file.getFile()).size;
  if (have !== size) {
    const out = await file.createSyncAccessHandle();
    try {
      if (have > size) have = 0;
      out.truncate(have);
      const reply = await fetch(address, have ? { headers: { Range: `bytes=${have}-` } } : {});
      if (!reply.ok || !reply.body) throw new Error(t("The download was refused ({status}).", { status: reply.status }));
      // A server that ignores the range sends everything again.
      if (have && reply.status !== 206) {
        have = 0;
        out.truncate(0);
      }
      const reader = reply.body.getReader();
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        out.write(chunk.value, { at: have });
        have += chunk.value.length;
        onProgress(Math.min(1, have / size));
      }
      out.flush();
    } finally {
      out.close();
    }
  }
  const bytes = await (await file.getFile()).arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if ([...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("") === sum) return bytes;
  // Cut short: the next try adds the rest. Wrong: the next try starts over.
  if (bytes.byteLength >= size) await folder.removeEntry(name);
  throw new Error(t("The download did not arrive whole."));
}
