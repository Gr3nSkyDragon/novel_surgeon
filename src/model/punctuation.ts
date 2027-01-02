import { CJK, quoteMarks, restyleQuotes, type QuoteStyle } from "./bookLanguage";

/** Curly quotes, dashes and ellipses in place of the straight ones on the keyboard. */

/** The marks of the book that is open, which everything typed or brought in gets. */
let marks: QuoteStyle = "curly";
export const setQuoteMarks = (style: QuoteStyle): void => void (marks = style);

/** The straight quote just typed after `before`, in marks other than the English ones: how many characters it takes the place of, and with what. */
function typedQuote(before: string, quote: "'" | '"', style: QuoteStyle): { take: number; put: string } {
  const [outer, inner] = quoteMarks(style);
  const { open, close } = (quote === '"') === (style !== "single") ? outer : inner;
  const [opener, closer] = [open.trim(), close.trim()];
  const count = (mark: string) => before.split(mark).length - 1;
  const isOpen = opener === closer ? count(opener) % 2 === 1 : before.lastIndexOf(opener) > before.lastIndexOf(closer);
  if (quote === "'" && !isOpen && LETTER.test(before) && !CJK.test(before.slice(-1))) return { take: 1, put: "\u2019" };
  // A space typed inside the mark gives way to the mark's own.
  const spare = isOpen && close !== closer ? (/\s*$/.exec(before)?.[0].length ?? 0) : 0;
  return { take: 1 + spare, put: isOpen ? close : open };
}

const OPENERS = /[\s([{<\u2018\u201c\u2013-]$/;
const LETTER = /[\p{L}\p{N}]$/u;
/** Words that start with an apostrophe, not an opening quote. */
const CLIPPED = /(^|[\s(\u201c\u2014])\u2018((?:tis|twas|twere|twill|em|til|till|cause|cuz|bout|round|neath|n)(?![\p{L}])|\d)/giu;

/** The mark a straight quote should be, from what comes before it in the paragraph. */
export function curly(before: string, quote: "'" | '"'): string {
  const [open, close] = quote === '"' ? ["\u201c", "\u201d"] : ["\u2018", "\u2019"];
  if (quote === "'" && LETTER.test(before)) return close;
  if (!before || OPENERS.test(before)) return open;
  if (/\u2014$/.test(before)) {
    // After a dash it closes speech that was cut short, if any is open.
    return before.lastIndexOf(open) > before.lastIndexOf(close) ? close : open;
  }
  return close;
}

/** A whole piece of text set with proper marks. `before` is what it follows. */
export function smarten(text: string, before = ""): string {
  let out = before;
  const dashed = text.replace(/\.\.\./g, "\u2026").replace(/(^|[^-])--(?=[^-]|$)/g, "$1\u2014");
  for (const character of dashed) {
    if (character === "\n") out += character;
    else if (character === "'" || character === '"') out += curly(out.slice(out.lastIndexOf("\n") + 1), character);
    else out += character;
  }
  const english = out.slice(before.length).replace(CLIPPED, "$1\u2019$2");
  if (marks === "curly") return english;
  // Read with the line before it, so that a mark there is closed here.
  const from = before.lastIndexOf("\n") + 1;
  return english.split("\n").map((line, index) => restyleQuotes(index ? ["", line] : [before.slice(from), line], marks)[1]).join("\n");
}

/**
 * What to change as a character is typed: how many characters to take back
 * (the typed one included) and what to put there. `text` is the paragraph up
 * to and including it.
 */
export function typedPunctuation(text: string): { take: number; put: string } | null {
  const before = text.slice(0, -1);
  const typed = text.slice(-1);
  if (typed === '"' || typed === "'") return marks === "curly" ? { take: 1, put: curly(before, typed) } : typedQuote(before, typed, marks);
  if (marks !== "curly" && LETTER.test(typed)) {
    // A letter after what closed a quote inside a word: it was an apostrophe.
    const { open, close } = quoteMarks(marks)[marks === "single" ? 0 : 1];
    if (/[\u2018\u2019\u203a]/.test(close) && close !== "\u2019" && before.endsWith(close) && LETTER.test(before.slice(0, -1)) && before.includes(open)) return { take: 2, put: `\u2019${typed}` };
  }
  // Two hyphens alone at the start of a line may be on their way to a scene break.
  if (text.endsWith("--") && text.length > 2 && !text.endsWith("---")) return { take: 2, put: "\u2014" };
  if (text.endsWith("...")) return { take: 3, put: "\u2026" };
  if (/\u2018\d$/.test(text) && !LETTER.test(text.slice(0, -2))) return { take: 2, put: `\u2019${typed}` };
  const clipped = /\u2018([\p{L}]+)[^\p{L}]$/u.exec(text);
  if (clipped) {
    const fixed = text.slice(clipped.index).replace(CLIPPED, "$1\u2019$2");
    if (fixed !== clipped[0]) return { take: clipped[0].length, put: fixed };
  }
  return null;
}
