import { useSyncExternalStore } from "react";
import { holdArt, parseArt, type BoxArt } from "../model/boxArt";

/** The message designs drawn with AI. The app comes without them: the writer downloads them, or doesn't. */
const FROM = "https://novelsurgeon.com/designs/message-designs.json";
const KEY = "novel-surgeon.message-designs";

function kept(): BoxArt[] {
  try {
    return parseArt(JSON.parse(localStorage.getItem(KEY) ?? "null")) ?? [];
  } catch {
    return [];
  }
}
let designs = kept();
holdArt(designs);
const listeners = new Set<() => void>();
function set(next: BoxArt[]): void {
  designs = next;
  holdArt(next);
  for (const listener of listeners) listener();
}

export const useMessageDesigns = (): BoxArt[] =>
  useSyncExternalStore(
    (listener) => (listeners.add(listener), () => void listeners.delete(listener)),
    () => designs,
  );

export async function downloadDesigns(): Promise<void> {
  const reply = await fetch(FROM, { signal: AbortSignal.timeout(20000), cache: "no-cache" });
  const next = reply.ok ? parseArt(((await reply.json()) as { designs?: unknown }).designs) : undefined;
  if (!next) throw new Error("Nothing came.");
  localStorage.setItem(KEY, JSON.stringify(next));
  set(next);
}

/** Takes them out of the menu. A book that uses one keeps it. */
export function removeDesigns(): void {
  localStorage.removeItem(KEY);
  set([]);
}
