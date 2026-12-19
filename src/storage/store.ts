export type ProjectStore = {
  kind: "memory" | "folder";
  label: string;
  readText(path: string): Promise<string | null>;
  writeText(path: string, contents: string): Promise<void>;
  readBytes(path: string): Promise<Uint8Array | null>;
  writeBytes(path: string, contents: Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
  /**
   * Move a deleted chapter's file into the Deleted bin instead of erasing it.
   * Stores without a bin (memory, browser) just remove the file.
   */
  trash?(path: string, info: { title: string; chapterId: string }): Promise<void>;
  /** A deleted chapter came back (undo): drop its copy from the bin. */
  untrash?(chapterId: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  list(dir: string): Promise<string[]>;
  /** A URL the page can load the file from directly, when the store can serve one. */
  urlFor?(path: string): string;
};

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function applyRenames(store: ProjectStore, renames: { from: string; to: string }[]): Promise<void> {
  const staged: { tmp: string; to: string }[] = [];
  for (const [index, rename] of renames.entries()) {
    if (rename.from === rename.to) continue;
    const tmp = `chapters/__tmp_${index}_${Math.random().toString(16).slice(2)}.md`;
    await store.rename(rename.from, tmp);
    staged.push({ tmp, to: rename.to });
  }
  for (const item of staged) await store.rename(item.tmp, item.to);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function hashBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return [...new Uint8Array(digest)].slice(0, 12).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
