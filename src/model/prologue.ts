/**
 * Whether a chapter is a prologue. Besides "Prologue" itself, an omnibus or a
 * long book may tell its prologues apart: "First Prologue", "Prologue II",
 * "The Ferryman Prologue", "Book Two Prologue: Ash". The word counts where a
 * prologue's name puts it, first, last or just before a colon or dash, so
 * "The Prologue Problem" stays a chapter, and so does "Chapter 3: The Prologue".
 */
const WORD = "(?:prologue|preface)";
const LEADS = new RegExp(`^${WORD}\\b`, "i");
const ENDS = new RegExp(`\\b${WORD}\\s*(?:[ivxlc]+|\\d+)?\\s*$`, "i");
const BEFORE_SUBTITLE = new RegExp(`\\b${WORD}\\s*(?:[ivxlc]+|\\d+)?\\s*[:.\\u2013\\u2014-]`, "i");
const NUMBERED_CHAPTER = /^(?:chapter|ch\.)\s+\S/i;

export function isPrologueTitle(title: string): boolean {
  const text = title.trim();
  if (NUMBERED_CHAPTER.test(text)) return false;
  return LEADS.test(text) || ENDS.test(text) || BEFORE_SUBTITLE.test(text);
}

/** What a prologue's title says besides being a prologue: "Prologue: Ash" and "Second Prologue: Ash" both give "Ash". */
export function prologueSubtitle(title: string): string {
  const text = title.trim();
  const after = new RegExp(`\\b${WORD}\\s*(?:[ivxlc]+|\\d+)?\\s*[:.\\u2013\\u2014-]+\\s*(.*)$`, "i").exec(text);
  if (after) return after[1].trim();
  // "Prologue The Night" (no separator) keeps the words after it; "First Prologue" has none.
  const lead = new RegExp(`^${WORD}\\b\\s*(.*)$`, "i").exec(text);
  return lead ? lead[1].trim() : "";
}
