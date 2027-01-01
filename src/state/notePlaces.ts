import { useEffect, useRef } from "react";
import { blockTexts, locateQuote, makePin } from "../model/notePins";
import { plainText } from "../model/markdown";
import type { NotePin } from "../model/types";

/**
 * Where pinned notes are on the page right now. Chapters far off screen are
 * not laid out (and only guess their height), so places are measured as the
 * writer scrolls, and only for chapters close by.
 */

export function pageScroller(): HTMLElement | null {
  return document.querySelector(".main .page-scroll");
}

/** A chapter's paragraphs, numbered as pins number them: empty ones are not saved, so they do not count. */
function paragraphs(section: Element): Element[] {
  const body = section.querySelector(".writing-surface, .prose-preview");
  // In the editor, a quote, a stanza and a box hold paragraphs of their own.
  const blocks = body ? [...body.children].flatMap((element) => ((element.tagName === "BLOCKQUOTE" || element.matches("div.verse, div.box")) && element.children[0]?.tagName === "P" ? [...element.children] : [element])) : [];
  return blocks.filter((element) => element.tagName === "HR" || element.tagName === "FIGURE" || element.textContent?.trim() || element.classList.contains("scene"));
}

/** The words a pin is on, or null when its chapter is not on screen or close to it. */
export function pinRange(pin: NotePin): Range | null {
  const page = pageScroller()?.getBoundingClientRect();
  const section = document.getElementById(`chapter-${pin.chapterId}`);
  if (!page || !section) return null;
  const box = section.getBoundingClientRect();
  if (box.bottom < page.top - 200 || box.top > page.bottom + 200) return null;
  const range = document.createRange();
  const blocks = paragraphs(section);
  const element = blocks[Math.min(pin.block, blocks.length - 1)];
  if (!element) {
    // Nothing written yet: the place is the start of the chapter.
    range.selectNodeContents(section.querySelector(".editor-wrap, .prose-button") ?? section);
    return range;
  }
  const shown = element.textContent ?? "";
  // Show Markdown has the marks too, which pins do not count.
  const { text, sourceAt } = element.closest(".markdown-source") ? plainText(shown) : { text: shown, sourceAt: (offset: number) => offset };
  const at = locateQuote(text, pin);
  const start = textSpot(element, sourceAt(at));
  const end = textSpot(element, sourceAt(at + pin.length));
  if (!start || !end) {
    range.selectNode(element);
    return range;
  }
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}

/** The top of a pin's first line, in window coordinates. */
export function rangeTop(range: Range): number {
  return (range.getClientRects()[0] ?? range.getBoundingClientRect()).top;
}

function textSpot(element: Element, offset: number): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let left = offset;
  let last: Node | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (left <= length) return { node, offset: left };
    left -= length;
    last = node;
  }
  return last ? { node: last, offset: last.textContent?.length ?? 0 } : null;
}

type CaretPlace = { chapterId: string; texts: string[]; block: number; from: number; to: number; top: number };
let readCaret: (() => CaretPlace | null) | null = null;

/** The open chapter's editor lends its cursor; returns how to take it back. */
export function lendCaret(reader: () => CaretPlace | null): () => void {
  readCaret = reader;
  return () => {
    if (readCaret === reader) readCaret = null;
  };
}

/** Where a new note belongs: at the cursor if it is on screen, otherwise at the text the writer is looking at. */
export function currentPlace(texts: Record<string, string>): NotePin | undefined {
  const page = pageScroller()?.getBoundingClientRect();
  if (!page) return undefined;
  const caret = readCaret?.();
  if (caret && caret.top >= page.top && caret.top <= page.bottom) return makePin(caret.chapterId, caret.texts, caret.block, caret.from, caret.to);

  const eye = page.top + page.height * 0.35;
  const near: { chapterId: string; block: number; part: number; far: number }[] = [];
  for (const section of document.querySelectorAll<HTMLElement>(".main .page-scroll .chapter-block:not(#chapter-pad)")) {
    const box = section.getBoundingClientRect();
    if (box.bottom < page.top || box.top > page.bottom) continue;
    const blocks = paragraphs(section);
    if (blocks.length === 0) blocks.push(section);
    blocks.forEach((element, block) => {
      const rect = element.getBoundingClientRect();
      const far = eye < rect.top ? rect.top - eye : Math.max(0, eye - rect.bottom);
      const part = Math.max(0, Math.min(1, (eye - rect.top) / Math.max(1, rect.height)));
      near.push({ chapterId: section.id.slice("chapter-".length), block, part, far });
    });
  }
  if (near.length === 0) return undefined;
  const { chapterId, block, part } = near.reduce((best, item) => (item.far < best.far ? item : best));
  const lines = blockTexts(texts[chapterId] ?? "");
  return makePin(chapterId, lines, block, Math.floor((lines[block]?.length ?? 0) * part));
}

/** Runs `measure` (at most once a frame) whenever places on the page may have moved. */
export function usePageMoves(measure: () => void): void {
  const latest = useRef(measure);
  latest.current = measure;
  const request = useRef<() => void>(() => {});
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        latest.current();
      });
    };
    request.current = schedule;
    const sizes = new ResizeObserver(schedule);
    let watched: Element | null = null;
    const watch = () => {
      const paper = document.querySelector(".paper");
      if (paper === watched) return;
      sizes.disconnect();
      watched = paper;
      if (paper) sizes.observe(paper);
    };
    watch();
    // The page comes and goes with the view, so listen for its scrolling from above.
    const onScroll = (event: Event) => {
      if (event.target instanceof Element && event.target.classList.contains("page-scroll")) schedule();
    };
    const changes = new MutationObserver((records) => {
      // The margin flags are drawn from these measurements; answering them would go around in circles.
      if (records.every((record) => record.target instanceof Element && record.target.closest(".note-pins"))) return;
      watch();
      schedule();
    });
    const app = document.querySelector(".main") ?? document.body;
    changes.observe(app, { childList: true, characterData: true, subtree: true });
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", schedule);
      request.current = () => {};
    };
  }, []);
  // Any re-render may mean new notes or new words.
  useEffect(() => request.current());
}

let deskPlace: (() => { chapterId: string; block: number; at: number }) | null = null;

/** The screenplay page lends its cursor; returns how to take it back. */
export function lendPlace(reader: NonNullable<typeof deskPlace>): () => void {
  deskPlace = reader;
  return () => {
    if (deskPlace === reader) deskPlace = null;
  };
}

/** The cursor's exact spot, to tell whether it has moved. */
export function caretSpot(): string | null {
  if (deskPlace) return JSON.stringify(deskPlace());
  const caret = readCaret?.();
  return caret ? `${caret.chapterId} ${caret.block} ${caret.from}` : null;
}

/** Where reading aloud begins: the sentence with the cursor, on screen or not. Before the writer has put it anywhere, the first line on screen. Block -1 is a chapter's title. */
export function readingPlace(): { chapterId: string; block: number; at: number } | null {
  if (deskPlace) return deskPlace();
  const page = pageScroller()?.getBoundingClientRect();
  if (!page) return null;
  const caret = readCaret?.();
  if (caret) {
    const { block, at } = makePin(caret.chapterId, caret.texts, caret.block, caret.from);
    // Right at the start of a chapter, its title comes first.
    return { chapterId: caret.chapterId, block: block === 0 && caret.from === 0 ? -1 : block, at: block === 0 && caret.from === 0 ? 0 : at };
  }
  for (const section of document.querySelectorAll<HTMLElement>(".main .page-scroll .chapter-block:not(#chapter-pad)")) {
    const box = section.getBoundingClientRect();
    if (box.bottom < page.top + 40) continue;
    const chapterId = section.id.slice("chapter-".length);
    if (box.top >= page.top - 10) return { chapterId, block: -1, at: 0 };
    const block = paragraphs(section).findIndex((element) => element.getBoundingClientRect().bottom > page.top + 12);
    if (block >= 0) return { chapterId, block, at: 0 };
  }
  return null;
}
