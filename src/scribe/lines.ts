/** How the words of a page are laid out: a line for each line on the page, or sentences that run on. */
export type Lines = "written" | "joined";

/** Starts something of its own: a bullet, a number, an arrow or a corner drawn to show it belongs to the line above. */
const OWN = /^\s*(?:[-–—*•·○◦▪■□☐✓✔→↳└<>]|\d{1,3}[.)]\s|[a-z][.)]\s|[A-Z][.)]\s(?=\S+\s))/;
/** Words with no capital inside a sentence. After a line that didn't end one, they start a thought of their own. */
const FRESH = /^(?:The|An?|And|But|Or|So|If|In|On|At|To|For|From|With|Who|What|When|Where|Why|How|She|He|They|We|It|This|That|These|Those|Is|Are|Was|Does|Do|Did|Can|Not|No|Maybe|Then|Also)\b/;
const ENDED = /[.!?…:;]["'”’)\]]*$/;

/**
 * Joins lines that only broke because the paper ended. Points, headings and
 * paragraphs keep lines of their own.
 */
export function joinLines(text: string): string {
  const lines = text.split("\n").map((line) => line.trimEnd());
  const widths = lines.map((line) => line.trim().length).filter(Boolean).sort((a, b) => a - b);
  /** A line much shorter than most ended because the writer ended it. */
  const full = (widths[Math.floor(widths.length * 0.75)] ?? 0) * 0.6;
  const out: string[] = [];
  let gap = false;
  let last = "";
  for (const whole of lines) {
    const line = whole.trim();
    if (!line) {
      gap = out.length > 0;
      continue;
    }
    const before = out.at(-1);
    const lower = /^\p{Ll}/u.test(line);
    const flows = before !== undefined && !OWN.test(line) && (lower ? !ENDED.test(before) || !gap : !gap && last.length >= full && (ENDED.test(before) || !FRESH.test(line)));
    if (flows) {
      // A word cut in two at the edge can't be told from one with a hyphen, so the hyphen stays.
      out[out.length - 1] = /\p{L}-$/u.test(before) ? before + line : `${before} ${line}`;
    } else {
      // Points follow each other closely; paragraphs keep their space.
      if (gap && !(OWN.test(line) && before !== undefined && OWN.test(before))) out.push("");
      // How far in a point stands says what it belongs to.
      out.push(OWN.test(line) ? whole : line);
    }
    gap = false;
    last = line;
  }
  return out.join("\n").trim();
}

/** The words both ways. What is changed in one stays there when looking at the other. */
export type Read = Record<Lines, string>;
export const bothWays = (text: string): Read => ({ written: text, joined: joinLines(text) });
