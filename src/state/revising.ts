import { useSyncExternalStore } from "react";

/** What the page shows of the revision passes. Only a view: the passes themselves are in the book. */
export type Revising = {
  /** The bar is open and changes are colored on the page. */
  shown: boolean;
  /** Passes whose changes are not colored just now. */
  hidden: string[];
  /** The change being looked at. */
  current: { chapterId: string; id: string } | null;
};

let state: Revising = { shown: false, hidden: [], current: null };
const listeners = new Set<() => void>();

export function setRevising(patch: Partial<Revising>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function useRevising(): Revising {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
