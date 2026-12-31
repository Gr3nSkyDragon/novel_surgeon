import { useSyncExternalStore } from "react";

/** The dialog open for a chapter or a cut passage, from whichever menu asked for it. */
export type ChapterTool = { kind: "snapshots" | "merge" | "split" | "export" | "opening" | "passage"; id: string } | { kind: "versions"; id: string; /** One scene of it. */ beatId?: string } | null;

let tool: ChapterTool = null;
const listeners = new Set<() => void>();

export function openChapterTool(next: ChapterTool): void {
  tool = next;
  for (const listener of listeners) listener();
}

export function useChapterTool(): ChapterTool {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => tool,
  );
}
