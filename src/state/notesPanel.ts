import { useSyncExternalStore } from "react";

/** The notes sidebar: whether it is open, and which note the writer is on. */
export type NotesPanel = {
  open: boolean;
  /** The panel holds the notes, the scratchpad when it is kept in the panel, or a page to look at while writing. */
  tab: "notes" | "pad" | "reference";
  /** follow: only notes for the text on screen, beside it. all: every note, in piles by chapter. */
  mode: "follow" | "all";
  chosen: string | null;
  /** The note under the pointer, in the sidebar or the margin; its words light up. */
  hovered: string | null;
  /** Put the cursor in this note as soon as it is on screen. */
  focusId: string | null;
  /** Goes up for each Ctrl+Shift+D and Ctrl+Shift+L, which the sidebar carries out. */
  dictate: number;
  add: number;
  /** Goes up for each Ctrl+Shift+D on the scratchpad's own page, which the page carries out. */
  padDictate: number;
};

let panel: NotesPanel = { open: false, tab: "notes", mode: "follow", chosen: null, hovered: null, focusId: null, dictate: 0, add: 0, padDictate: 0 };
/** Shortcuts already acted on, so reopening the panel does not repeat them. */
export const carriedOut = { dictate: 0, add: 0, padDictate: 0 };
const listeners = new Set<() => void>();

export function setNotesPanel(patch: Partial<NotesPanel>): void {
  if ((Object.keys(patch) as (keyof NotesPanel)[]).every((key) => panel[key] === patch[key])) return;
  panel = { ...panel, ...patch };
  for (const listener of listeners) listener();
}

export function notesPanel(): NotesPanel {
  return panel;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useNotesPanel(): NotesPanel {
  return useSyncExternalStore(subscribe, notesPanel);
}
