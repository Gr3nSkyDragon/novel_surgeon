import { boxLine, isBox, parseProse, serializeProse, type ProseBlock } from "./markdown";
import { joinInlines, sliceInlines } from "./passages";
import { editBlocks, type Edit } from "./words";

/** One search or spotlight hit: a block of a chapter and a span of its plain text. */
export type BookMatch = { chapterId: string; block: number; at: number; length: number };

/** Every hit of a pattern in the book, in reading order, measured on the same plain text the editor holds. */
export function bookMatches(order: string[], texts: Record<string, string>, pattern: RegExp | null, limit = Infinity): BookMatch[] {
  if (!pattern) return [];
  const matches: BookMatch[] = [];
  for (const chapterId of order) {
    const blocks = parseProse(texts[chapterId] ?? "");
    for (let block = 0; block < blocks.length; block += 1) {
      pattern.lastIndex = 0;
      for (const match of plain(blocks[block]).matchAll(pattern)) {
        if (!match[0]) continue;
        matches.push({ chapterId, block, at: match.index ?? 0, length: match[0].length });
        if (matches.length >= limit) return matches;
      }
    }
  }
  return matches;
}

export const plain = (block: ProseBlock) => (block.type === "scene" ? "" : block.inlines.map((inline) => inline.text).join(""));

/** "lake" for "river", "Lake" for "River" and "LAKE" for "RIVER". A replacement with capitals of its own is used as typed. */
export function matchCase(found: string, replacement: string): string {
  const letters = found.replace(/[^\p{L}]/gu, "");
  if (!letters || replacement !== replacement.toLowerCase()) return replacement;
  if (letters.length > 1 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) return replacement.toUpperCase();
  const first = /\p{L}/u.exec(found)![0];
  if (first === first.toLowerCase()) return replacement;
  return replacement.replace(/\p{L}/u, (letter) => letter.toUpperCase());
}

/** The edits that put new words in place of some hits in one chapter. Bold and italics around them stay. */
export function replaceEdits(prose: string, matches: BookMatch[], replace: (found: string) => string): Edit[] {
  const blocks = parseProse(prose);
  const changed = new Map<number, string>();
  for (const index of new Set(matches.map((match) => match.block))) {
    const block = blocks[index];
    if (!block || block.type === "scene") continue;
    const text = plain(block);
    let { inlines } = block;
    // From the end back, so the places still to do stay put.
    for (const { at, length } of matches.filter((match) => match.block === index).sort((left, right) => right.at - left.at)) {
      const style = sliceInlines(inlines, at, at + 1)[0];
      inlines = joinInlines(sliceInlines(inlines, 0, at), [{ ...style, text: replace(text.slice(at, at + length)) }], sliceInlines(inlines, at + length));
    }
    const left = { ...block, inlines: inlines.filter((inline) => inline.text) };
    changed.set(index, plain(left).trim() ? (isBox(left.type) ? boxLine(left.inlines) : serializeProse([left]).replace(/^>\s+/, "> ")) : "");
  }
  return editBlocks(prose, changed);
}
