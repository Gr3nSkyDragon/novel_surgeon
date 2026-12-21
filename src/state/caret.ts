import type { Finding } from "../analysis/types";
import type { NotePin } from "../model/types";

/**
 * Where the cursor should land when a chapter's editor opens (or right away,
 * if it is already open):
 * - start: the top of the chapter (chosen from the sidebar or a "go to" button)
 * - point: exactly where the writer clicked on the chapter's preview text
 * - note:  on a line note, with the page scrolled to it
 * - place: at the words a note from the notes sidebar is pinned to
 * - resume: writing goes straight on at the start of a block, with no pause that could swallow a key
 * - insert: add text at the cursor, or at the end if the writer has not been in this chapter yet
 */
export type CaretRequest =
  | { kind: "start" }
  /** `prose` is set when the chapter's words changed outside its editor, which may be open. */
  | { kind: "resume"; block: number; prose?: string }
  | { kind: "point"; x: number; y: number; previewTop: number }
  | { kind: "note"; finding: Finding }
  /** A find or spotlight hit: select it (block index and offset in the block's plain text). */
  | { kind: "match"; block: number; at: number; length: number }
  /** `markdown` is set for words that came out of the book, whose marks are always formatting. */
  | { kind: "insert"; text: string; markdown?: boolean }
  /** Words just dictated: they go in at the cursor, and "\n\n" in them starts a new paragraph. */
  | { kind: "dictate"; text: string }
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

const rewrites = new Map<string, (prose: string) => void>();

/** Called by a chapter's editor, to hear when its words are changed from outside: replaced, cut, or undone. */
export function listenRewrite(chapterId: string, listener: (prose: string) => void): () => void {
  rewrites.set(chapterId, listener);
  return () => {
    if (rewrites.get(chapterId) === listener) rewrites.delete(chapterId);
  };
}

/** Shows a chapter's new words in its editor, if it is open. */
export function showRewrite(chapterId: string, prose: string): void {
  rewrites.get(chapterId)?.(prose);
}

let handOver: (() => void) | null = null;

/** The open chapter's editor lends a way to hand over words it is still holding; returns how to take it back. */
export function lendTyping(flush: () => void): () => void {
  handOver = flush;
  return () => {
    if (handOver === flush) handOver = null;
  };
}

/** Puts the last typed words in the book now, rather than at the next short pause. */
export function settleTyping(): void {
  handOver?.();
}
