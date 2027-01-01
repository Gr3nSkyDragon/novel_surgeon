import { useSyncExternalStore } from "react";

/** The lesson from More to try that is open, and the one that was waiting on it. Kept until the book closes. */
export type OpenLesson = { id: string; then?: string };

let current: OpenLesson | null = null;
const listeners = new Set<() => void>();
const set = (next: OpenLesson | null) => {
  current = next;
  for (const listener of listeners) listener();
};

export const startLesson = (id: string, then?: string) => set({ id, then });
export const closeLesson = () => set(null);
export const useLesson = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
