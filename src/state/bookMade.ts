import { useSyncExternalStore } from "react";

/** Counts the times the book was made into something to read: exported, printed, or saved as a PDF. */
let count = 0;
const listeners = new Set<() => void>();

export function bookMade(): void {
  count += 1;
  for (const listener of listeners) listener();
}

export const useBooksMade = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count,
  );
