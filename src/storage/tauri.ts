import { base64ToBytes, bytesToBase64, type ProjectStore } from "./store";

type Invoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const core = (await import("@tauri-apps/api/core")) as { invoke: Invoke };
  return core.invoke<T>(command, args);
}

export async function pickTauriFolder(): Promise<string | null> {
  return invoke<string | null>("pick_directory");
}

export async function saveTauriFile(filename: string, bytes: Uint8Array): Promise<void> {
  const path = await invoke<string | null>("pick_save_file", { filename });
  if (!path) return;
  await invoke("write_bytes_absolute", { path, contents: bytesToBase64(bytes) });
}

export function tauriFolderStore(root: string): ProjectStore {
  const label = root.split(/[\\/]/).filter(Boolean).pop() ?? root;
  return {
    kind: "folder",
    label,
    async readText(path) {
      return invoke<string | null>("read_text", { root, rel: path });
    },
    async writeText(path, contents) {
      await invoke("write_text", { root, rel: path, contents });
    },
    async readBytes(path) {
      const encoded = await invoke<string | null>("read_bytes", { root, rel: path });
      return encoded ? base64ToBytes(encoded) : null;
    },
    async writeBytes(path, contents) {
      await invoke("write_bytes", { root, rel: path, contents: bytesToBase64(contents) });
    },
    async remove(path) {
      await invoke("remove_path", { root, rel: path });
    },
    async rename(from, to) {
      await invoke("rename_path", { root, from, to });
    },
    async list(dir) {
      const listed = await invoke<{ files: string[] }>("list_dir", { root, rel: dir });
      return listed.files;
    },
  };
}
