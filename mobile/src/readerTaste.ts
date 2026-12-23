import { useSyncExternalStore } from "react";

/** How the reader looks on this phone, and the bookmark in each book. The book itself is never changed by reading it. */
export type Bookmark = { chapterId: string; block: number; at: number };
export type ReaderTaste = { size: number; font: "serif" | "sans"; look: "paper" | "white" | "dark" };
type Kept = ReaderTaste & { marks: Record<string, Bookmark> };

export const SIZES = { min: 14, max: 32 };
const KEY = "novel-surgeon-mobile.reader";
let kept: Kept = { size: 19, font: "serif", look: "paper", marks: {} };
try {
  const found = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Kept>;
  kept = {
    size: Number(found.size) >= SIZES.min && Number(found.size) <= SIZES.max ? Number(found.size) : 19,
    font: found.font === "sans" ? "sans" : "serif",
    look: found.look === "white" || found.look === "dark" ? found.look : "paper",
    marks: found.marks && typeof found.marks === "object" ? found.marks : {},
  };
} catch {
  // The usual look will do.
}
const watchers = new Set<() => void>();

function keep(next: Kept): void {
  kept = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Only means it is not remembered.
  }
}

export const useReaderTaste = (): ReaderTaste => useSyncExternalStore((hear) => (watchers.add(hear), () => void watchers.delete(hear)), () => kept);
export function setReaderTaste(patch: Partial<ReaderTaste>): void {
  keep({ ...kept, ...patch });
  watchers.forEach((hear) => hear());
}
export const bookmark = (bookId: string): Bookmark | undefined => kept.marks[bookId];
export const keepBookmark = (bookId: string, mark: Bookmark): void => keep({ ...kept, marks: { ...kept.marks, [bookId]: mark } });
