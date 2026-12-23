/**
 * Where Vim's movement keys go, worked out on a chapter's plain text: one line
 * for each paragraph. The page itself is moved by components/vimKeys.ts.
 */
type Kind = "space" | "word" | "mark";

const kindOf = (char: string | undefined): Kind => (!char || /\s/.test(char) ? "space" : /[\p{L}\p{M}\p{N}_'’]/u.test(char) ? "word" : "mark");

/** w: the start of the next word. */
export function nextWord(text: string, at: number): number {
  const kind = kindOf(text[at]);
  let to = at;
  if (kind !== "space") while (to < text.length && kindOf(text[to]) === kind) to += 1;
  while (to < text.length && kindOf(text[to]) === "space") to += 1;
  return to;
}

/** e: the last letter of this word, or of the next one. */
export function wordEnd(text: string, at: number): number {
  let to = at + 1;
  while (to < text.length && kindOf(text[to]) === "space") to += 1;
  if (to >= text.length) return lastChar(text);
  const kind = kindOf(text[to]);
  while (to + 1 < text.length && kindOf(text[to + 1]) === kind) to += 1;
  return to;
}

/** b: the start of this word, or of the one before. */
export function previousWord(text: string, at: number): number {
  let to = at - 1;
  while (to > 0 && kindOf(text[to]) === "space") to -= 1;
  if (to <= 0) return 0;
  const kind = kindOf(text[to]);
  while (to > 0 && kindOf(text[to - 1]) === kind) to -= 1;
  return to;
}

export const paragraphStart = (text: string, at: number): number => text.lastIndexOf("\n", at - 1) + 1;
export function paragraphEnd(text: string, at: number): number {
  const end = text.indexOf("\n", at);
  return end < 0 ? text.length : end;
}

/** }: the next paragraph, or the end of the last one. */
export function nextParagraph(text: string, at: number): number {
  const end = paragraphEnd(text, at);
  return end >= text.length - 1 ? lastChar(text) : end + 1;
}

/** {: the start of this paragraph, or of the one before. */
export function previousParagraph(text: string, at: number): number {
  const start = paragraphStart(text, at);
  return start < at || start === 0 ? start : paragraphStart(text, start - 1);
}

function sentenceStarts(text: string): number[] {
  const starts = [0];
  for (const match of text.matchAll(/\n+|[.!?…]+["'”’)\]]*[^\S\n]+/g)) starts.push(match.index + match[0].length);
  return starts.filter((start) => start < text.length);
}

/** ): the next sentence. */
export const nextSentence = (text: string, at: number): number => sentenceStarts(text).find((start) => start > at) ?? lastChar(text);
/** (: the start of this sentence, or of the one before. */
export const previousSentence = (text: string, at: number): number => sentenceStarts(text).filter((start) => start < at).at(-1) ?? 0;

/** The last place the cursor can rest: on the last letter, not after it. */
export const lastChar = (text: string): number => rest(text, text.replace(/\n$/, "").length);

/** While moving, the cursor sits on a letter: from the end of a paragraph it steps back onto the last one. */
export function rest(text: string, at: number): number {
  const place = Math.max(0, Math.min(at, text.length));
  const atEnd = place === text.length || text[place] === "\n";
  return atEnd && place > 0 && text[place - 1] !== "\n" ? place - 1 : place;
}
