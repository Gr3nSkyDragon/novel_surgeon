import { useSyncExternalStore } from "react";
import { AS_TITLES, type OutlineAs } from "../model/keepAs";

/** How the writer likes the lines of a missive made into chapters. */
const KEY = "novel-surgeon.outline-as";
let kept: OutlineAs | null = null;
const listeners = new Set<() => void>();

export function outlineAs(): OutlineAs {
  if (kept) return kept;
  try {
    const { lines, numbers } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<OutlineAs>;
    kept = { lines: lines === "beats" ? "beats" : "titles", numbers: numbers === "word" || numbers === "digit" ? numbers : "none" };
  } catch {
    kept = AS_TITLES;
  }
  return kept;
}
export function setOutlineAs(patch: Partial<OutlineAs>): void {
  kept = { ...outlineAs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Only means it is not remembered.
  }
  listeners.forEach((listener) => listener());
}
export const useOutlineAs = () => useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), outlineAs);
