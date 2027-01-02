import { t } from "../i18n";
import type { ProjectStore } from "./store";

type FileHandle = {
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: Blob | string): Promise<void>; close(): Promise<void> }>;
};

type Handle = {
  kind: "file" | "directory";
  name: string;
};

type DirHandle = {
  name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandle>;
  removeEntry(name: string): Promise<void>;
  values(): AsyncIterable<Handle>;
};

export function browserFolderStore(root: DirHandle): ProjectStore {
  return {
    kind: "folder",
    label: root.name,
    async readText(path) {
      try {
        const handle = await fileHandle(root, path, false);
        return await (await handle.getFile()).text();
      } catch {
        return null;
      }
    },
    async writeText(path, contents) {
      const handle = await fileHandle(root, path, true);
      const writable = await handle.createWritable();
      await writable.write(contents);
      await writable.close();
    },
    async readBytes(path) {
      try {
        const handle = await fileHandle(root, path, false);
        return new Uint8Array(await (await handle.getFile()).arrayBuffer());
      } catch {
        return null;
      }
    },
    async writeBytes(path, contents) {
      const handle = await fileHandle(root, path, true);
      const writable = await handle.createWritable();
      await writable.write(new Blob([contents.slice()]));
      await writable.close();
    },
    async remove(path) {
      const parts = path.split("/");
      const name = parts.pop();
      if (!name) return;
      try {
        const dir = await directoryHandle(root, parts, false);
        await dir.removeEntry(name);
      } catch {
        /* already gone */
      }
    },
    async rename(from, to) {
      const text = await this.readText(from);
      const bytes = text === null ? await this.readBytes(from) : null;
      if (text !== null) await this.writeText(to, text);
      else if (bytes) await this.writeBytes(to, bytes);
      else return;
      await this.remove(from);
    },
    async list(dir) {
      try {
        const handle = await directoryHandle(root, dir ? dir.split("/") : [], false);
        const names: string[] = [];
        for await (const entry of handle.values()) names.push(entry.name);
        return names;
      } catch {
        return [];
      }
    },
  };
}

async function directoryHandle(root: DirHandle, parts: string[], create: boolean): Promise<DirHandle> {
  let current = root;
  for (const part of parts) current = await current.getDirectoryHandle(part, { create });
  return current;
}

async function fileHandle(root: DirHandle, path: string, create: boolean): Promise<FileHandle> {
  const parts = path.split("/");
  const name = parts.pop();
  if (!name) throw new Error(t("Missing file name."));
  const dir = await directoryHandle(root, parts, create);
  return dir.getFileHandle(name, { create });
}

export async function pickBrowserFolder(): Promise<DirHandle> {
  const picker = (window as unknown as { showDirectoryPicker?: (options?: { mode?: string }) => Promise<DirHandle> })
    .showDirectoryPicker;
  if (!picker) throw new Error(t("This browser cannot pick a folder. Open the desktop app, or use the sample."));
  return picker({ mode: "readwrite" });
}
