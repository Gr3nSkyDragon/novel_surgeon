import { parseProse } from "./markdown";
import type { NotePin, ScratchNote } from "./types";

/**
 * Where a note is pinned: a stretch of one paragraph, usually the sentence the
 * writer was on. Pins move with the text as the chapter is edited, and
 * remember their words so they can find them again after a cut and paste.
 */

const QUOTE_LENGTH = 120;
/** Shorter scraps turn up by chance, so they are not searched for. */
const SEARCHABLE = 8;

/** The plain text of each paragraph, as the page shows it (a scene break is empty). */
export function blockTexts(prose: string): string[] {
  return parseProse(prose).map((block) => (block.type === "scene" ? "" : block.inlines.map((inline) => inline.text).join("")));
}

/** Pin a selection as it is, or a bare cursor to the sentence it is in. */
export function makePin(chapterId: string, texts: string[], block: number, from: number, to = from): NotePin {
  const index = Math.max(0, Math.min(block, texts.length - 1));
  const text = texts[index] ?? "";
  let start = Math.max(0, Math.min(from, text.length));
  let end = Math.max(start, Math.min(to, text.length));
  if (start === end) [start, end] = sentenceAround(text, start);
  return { chapterId, block: index, at: start, length: end - start, quote: text.slice(start, Math.min(end, start + QUOTE_LENGTH)) };
}

export function sentenceAround(text: string, at: number): [number, number] {
  let start = 0;
  for (const match of text.matchAll(/[.!?\u2026]+["'\u201d\u2019)]*\s+/g)) {
    const next = match.index + match[0].length;
    // At the very end of the text, the sentence just finished is the one meant.
    if (next > at || next >= text.length) return [start, match.index + match[0].trimEnd().length];
    start = next;
  }
  return [start, text.trimEnd().length];
}

/** Where a pin's words are in a paragraph right now: at their place, or the nearest copy of them. */
export function locateQuote(text: string, pin: Pick<NotePin, "at" | "quote">): number {
  if (!pin.quote || text.startsWith(pin.quote, pin.at)) return Math.min(pin.at, text.length);
  let best = -1;
  for (let at = text.indexOf(pin.quote); at >= 0; at = text.indexOf(pin.quote, at + 1)) {
    if (best < 0 || Math.abs(at - pin.at) < Math.abs(best - pin.at)) best = at;
  }
  return best >= 0 ? best : Math.min(pin.at, text.length);
}

/** Carry a pin across one edit of its chapter. */
export function movePin(pin: NotePin, before: string[], after: string[]): NotePin {
  const old = before.join("\n");
  const now = after.join("\n");
  if (old === now || after.length === 0) return pin;
  let prefix = 0;
  const shortest = Math.min(old.length, now.length);
  while (prefix < shortest && old[prefix] === now[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < shortest - prefix && old[old.length - 1 - suffix] === now[now.length - 1 - suffix]) suffix += 1;
  const changedEnd = old.length - suffix;
  const shift = now.length - old.length;

  const block = Math.min(pin.block, before.length - 1);
  const text = before[block] ?? "";
  const from = offsetOf(before, block) + locateQuote(text, pin);
  const to = Math.min(from + pin.length, offsetOf(before, block) + text.length);
  let start = from < prefix ? from : from >= changedEnd ? from + shift : prefix;
  let end = to <= prefix ? to : to >= changedEnd ? to + shift : now.length - suffix;
  let { quote } = pin;

  const replaced = from >= prefix && to <= changedEnd && changedEnd > prefix;
  if (end <= start || replaced) {
    // Its words are gone. Remember them: if they come back (undo, or pasted elsewhere), so does the pin.
    const found = quote.length >= SEARCHABLE ? nearest(now, quote, start) : -1;
    if (found >= 0) {
      start = found;
      end = found + Math.max(quote.length, pin.length);
    } else {
      const spot = spotAt(after, start);
      return same(pin, { ...pin, ...spot, length: 0 });
    }
  }
  const spot = spotAt(after, start);
  const line = after[spot.block];
  const length = Math.min(end - start, line.length - spot.at);
  quote = line.slice(spot.at, spot.at + Math.min(length, QUOTE_LENGTH)) || quote;
  return same(pin, { ...pin, ...spot, length, quote });
}

/** Carry every note pinned to a chapter across an edit. Returns the same array when nothing moved. */
export function moveNotePins<T extends Pick<ScratchNote, "pin">>(notes: T[], chapterId: string, before: string, after: string): T[] {
  if (!notes.some((note) => note.pin?.chapterId === chapterId)) return notes;
  const old = blockTexts(before);
  const now = blockTexts(after);
  let moved = false;
  const next = notes.map((note) => {
    if (note.pin?.chapterId !== chapterId) return note;
    const pin = movePin(note.pin, old, now);
    if (pin === note.pin) return note;
    moved = true;
    return { ...note, pin };
  });
  return moved ? next : notes;
}

/**
 * Stack cards beside the text: each as close to its own line as the ones above
 * allow, none off the bottom while there is room higher up.
 */
export function stackCards(wanted: number[], heights: number[], room: number, gap = 8): number[] {
  const tops: number[] = [];
  let floor = 0;
  wanted.forEach((want, index) => {
    const top = Math.max(want, floor);
    tops.push(top);
    floor = top + heights[index] + gap;
  });
  let ceiling = room;
  for (let index = tops.length - 1; index >= 0; index -= 1) {
    tops[index] = Math.min(tops[index], ceiling - heights[index]);
    ceiling = tops[index] - gap;
  }
  // More than fits: start at the top and let the column scroll.
  const over = Math.min(0, tops[0] ?? 0);
  return tops.map((top) => top - over);
}

function offsetOf(texts: string[], block: number): number {
  let offset = 0;
  for (let index = 0; index < block; index += 1) offset += texts[index].length + 1;
  return offset;
}

function spotAt(texts: string[], offset: number): { block: number; at: number } {
  let left = offset;
  for (let block = 0; block < texts.length; block += 1) {
    if (left <= texts[block].length) return { block, at: left };
    left -= texts[block].length + 1;
  }
  return { block: texts.length - 1, at: texts[texts.length - 1]?.length ?? 0 };
}

function nearest(text: string, quote: string, from: number): number {
  const ahead = text.indexOf(quote, from);
  const behind = text.lastIndexOf(quote, from);
  if (ahead < 0 || behind < 0) return Math.max(ahead, behind);
  return ahead - from < from - behind ? ahead : behind;
}

function same(old: NotePin, next: NotePin): NotePin {
  return old.block === next.block && old.at === next.at && old.length === next.length && old.quote === next.quote ? old : next;
}
