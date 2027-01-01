import { useSyncExternalStore } from "react";
import { currentAppearance, setAppearance, useAppearance } from "./appearance";

/** The panel beside the page: whether it is open, what it holds, and which note the writer is on. */
export type NotesPanel = {
  open: boolean;
  /** The notes, or the side-by-side window. */
  tab: "notes" | "reference";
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
};

/** Open as it was left. */
const left = currentAppearance().panel;
let panel: NotesPanel = { open: left !== "closed", tab: left === "reference" ? "reference" : "notes", mode: "follow", chosen: null, hovered: null, focusId: null, dictate: 0, add: 0 };
/** Shortcuts already acted on, so reopening the panel does not repeat them. */
export const carriedOut = { dictate: 0, add: 0 };
const listeners = new Set<() => void>();

export function setNotesPanel(patch: Partial<NotesPanel>): void {
  if ((Object.keys(patch) as (keyof NotesPanel)[]).every((key) => panel[key] === patch[key])) return;
  panel = { ...panel, ...patch };
  const kept = panel.open ? panel.tab : "closed";
  if (kept !== currentAppearance().panel) setAppearance({ panel: kept });
  for (const listener of listeners) listener();
}

/** What is on screen, which decides what the sidebar goes by. Alone, the writing and the scratchpad share one setting. */
export type Layout = "alone" | "scratchpad" | "beside" | "pad";
let layout: Layout = "alone";
export function setLayout(next: Layout): void {
  layout = next;
}
const SIDEBAR_KEYS = { alone: "sidebar", scratchpad: "sidebar", beside: "besideSidebar", pad: "padSidebar" } as const;

/** Hides or shows the sidebar, as it is now or as asked. One that Settings keeps away comes back. */
export function setSidebar(next?: "open" | "collapsed"): void {
  const key = SIDEBAR_KEYS[layout];
  const now = currentAppearance();
  const gone = layout !== "alone" && now.hideChapters;
  const to = next ?? (gone || now[key] === "collapsed" ? "open" : "collapsed");
  setAppearance({ [key]: to, ...(gone && to === "open" ? { hideChapters: false } : {}) });
}

export function useSidebar(now: Layout): "open" | "collapsed" | "hidden" {
  const appearance = useAppearance();
  return now !== "alone" && appearance.hideChapters ? "hidden" : appearance[SIDEBAR_KEYS[now]];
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
