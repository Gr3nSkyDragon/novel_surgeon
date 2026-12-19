/**
 * Which chapters stray from the book's usual length.
 *
 * The yardstick is the median chapter, not the mean, so one enormous chapter
 * cannot drag the "usual" length up and hide the others. Used by both the
 * sidebar and Insights, so they always agree on the rule.
 */

/** Below this a chapter is a blank page or a few notes: never flagged. */
export const STARTED_WORDS = 50;
/** Chapters shorter than this do not count toward the usual length. */
const COUNTED_WORDS = 300;
/** A book needs this many counted chapters, and this many words in all, before anything is flagged. */
export const MIN_CHAPTERS = 5;
export const MIN_BOOK_WORDS = 10_000;

/** More than 40% away from the usual length is flagged... */
const SHORT = 0.6;
const LONG = 1.4;
/** ...and these mark the ones that stray the furthest. */
const VERY_SHORT = 0.35;
const VERY_LONG = 2;
/** A difference smaller than this is never worth a flag. */
const MIN_GAP = 300;

export type LengthNorm = { typical: number; low: number; high: number };
export type LengthFlag = { side: "short" | "long"; far: boolean };

/** The book's usual chapter length, or null while the book is too small to say. */
export function lengthNorm(words: number[]): LengthNorm | null {
  const counted = words.filter((value) => value >= COUNTED_WORDS).sort((a, b) => a - b);
  const total = words.reduce((sum, value) => sum + value, 0);
  if (counted.length < MIN_CHAPTERS || total < MIN_BOOK_WORDS) return null;
  const middle = counted.length / 2;
  const typical = counted.length % 2 ? counted[Math.floor(middle)] : (counted[middle - 1] + counted[middle]) / 2;
  return {
    typical: Math.round(typical),
    low: Math.max(0, Math.round(Math.min(typical * SHORT, typical - MIN_GAP))),
    high: Math.round(Math.max(typical * LONG, typical + MIN_GAP)),
  };
}

export function lengthFlag(words: number, norm: LengthNorm | null): LengthFlag | null {
  if (!norm || words < STARTED_WORDS) return null;
  if (words < norm.low) return { side: "short", far: words < norm.typical * VERY_SHORT };
  if (words > norm.high) return { side: "long", far: words > norm.typical * VERY_LONG };
  return null;
}

export type LengthRow = { id: string; index: number; title: string; words: number; book?: "short" | "long"; far?: boolean; genre?: "short" | "long" };

/** Every chapter's length against the book's own usual chapter and, if given, a genre's. */
export function lengthRows(chapters: { id: string; title: string; words: number }[], genre: { p10: number; p90: number } | null): LengthRow[] {
  const norm = lengthNorm(chapters.map((chapter) => chapter.words));
  return chapters.map((chapter, index) => {
    const row: LengthRow = { id: chapter.id, index, title: chapter.title, words: chapter.words };
    const strays = lengthFlag(chapter.words, norm);
    if (strays) {
      row.book = strays.side;
      row.far = strays.far;
    }
    if (genre && norm && chapter.words >= STARTED_WORDS) {
      if (chapter.words < genre.p10) row.genre = "short";
      else if (chapter.words > genre.p90) row.genre = "long";
    }
    return row;
  });
}
