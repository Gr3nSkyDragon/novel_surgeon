import { useSyncExternalStore } from "react";
import { setNotesPanel } from "./notesPanel";

/** What is kept beside the manuscript, for each book: a chapter, a Story Bible entry, a board, the research and what is in it, or a whole view: the outline, the Story Bible, Insights, or the scratchpad. */
export type Reference = { kind: "chapter" | "entry" | "board" | "item"; id: string } | { kind: "outline" | "bible" | "analysis" } | /** The scratchpad, open for writing. */ { kind: "pad" } | /** The research, as a list. */ { kind: "research" };

const KEY = "novel-surgeon.reference";
const listeners = new Set<() => void>();

function read(): Record<string, string> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return saved && typeof saved === "object" ? (saved as Record<string, string>) : {};
  } catch {
    return {};
  }
}

let pinned = read();

export const referenceKey = (reference: Reference) => ("id" in reference ? `${reference.kind}:${reference.id}` : reference.kind);

export function parseReference(value: unknown): Reference | null {
  if (value === "outline" || value === "bible" || value === "analysis" || value === "research" || value === "pad") return { kind: value };
  const found = typeof value === "string" ? /^(chapter|entry|board|item):(.+)$/.exec(value) : null;
  return found ? { kind: found[1] as "chapter" | "entry" | "board" | "item", id: found[2] } : null;
}

export function pinReference(book: string, reference: Reference | null): void {
  const { [book]: _, ...rest } = pinned;
  pinned = reference ? { ...rest, [book]: referenceKey(reference) } : rest;
  try {
    localStorage.setItem(KEY, JSON.stringify(pinned));
  } catch {
    // Storage refused: it stays pinned until the app closes.
  }
  for (const listener of listeners) listener();
}

/** Pins it and opens the side-by-side window on it. */
export function showBeside(book: string, reference: Reference): void {
  pinReference(book, reference);
  setNotesPanel({ open: true, tab: "reference" });
}

/** The scratchpad is showing in the side-by-side window, so its pages open there and the writing stays where it is. */
let padShown = false;
export const padBeside = (): boolean => padShown;
export function setPadBeside(next: boolean): void {
  padShown = next;
}

export function useReference(book: string): Reference | null {
  const key = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pinned[book],
  );
  return parseReference(key);
}
