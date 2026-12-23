import { useSyncExternalStore } from "react";

/** Which of the two ways of using the keyboard the writing page is in, with Vim keys on. Shared by every chapter. */
export type VimMode = "moving" | "selecting" | "writing";

let mode: VimMode = "moving";
const listeners = new Set<() => void>();

export const vimMode = (): VimMode => mode;

export function setVimMode(next: VimMode): void {
  if (next === mode) return;
  mode = next;
  for (const listener of listeners) listener();
}

export function useVimMode(): VimMode {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, vimMode);
}

/** n and N: ask the writing page for the next or last hit of the latest search, from a place in a chapter. */
export type FindAgain = { chapterId: string; block: number; at: number; direction: 1 | -1 };
let finder: ((ask: FindAgain) => void) | null = null;
export const lendFinder = (next: (ask: FindAgain) => void) => {
  finder = next;
  return () => {
    if (finder === next) finder = null;
  };
};
export const findAgain = (ask: FindAgain): void => finder?.(ask);
