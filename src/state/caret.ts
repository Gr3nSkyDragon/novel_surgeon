import type { Finding } from "../analysis/types";
import type { NotePin } from "../model/types";

/**
 * Where the cursor should land when a chapter's editor opens (or right away,
 * if it is already open):
 * - start: the top of the chapter (chosen from the sidebar or a "go to" button)
 * - point: exactly where the writer clicked on the chapter's preview text
 * - note:  on a line note, with the page scrolled to it
 * - place: at the words a note from the notes sidebar is pinned to
 * - insert: add text at the cursor, or at the end if the writer has not been in this chapter yet
 */
export type CaretRequest =
  | { kind: "start" }
  | { kind: "point"; x: number; y: number; previewTop: number }
  | { kind: "note"; finding: Finding }
  /** A find or spotlight hit: select it (block index and offset in the block's plain text). */
  | { kind: "match"; block: number; at: number; length: number }
  | { kind: "insert"; text: string }
  | { kind: "place"; pin: NotePin };

const pending = new Map<string, CaretRequest>();
const listeners = new Map<string, (request: CaretRequest) => void>();

export function requestCaret(chapterId: string, request: CaretRequest): void {
  const listener = listeners.get(chapterId);
  if (listener) listener(request);
  else pending.set(chapterId, request);
}

/** Called by a chapter's editor; delivers any request that arrived before it opened. */
export function listenCaret(chapterId: string, listener: (request: CaretRequest) => void): () => void {
  listeners.set(chapterId, listener);
  const waiting = pending.get(chapterId);
  if (waiting) {
    pending.delete(chapterId);
    listener(waiting);
  }
  return () => {
    if (listeners.get(chapterId) === listener) listeners.delete(chapterId);
  };
}
