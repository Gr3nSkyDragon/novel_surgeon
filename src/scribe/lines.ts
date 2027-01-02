import { t } from "../i18n";
import { outlineOf } from "./points";
import type { Row } from "./rows";

/** How the words of a page are laid out: a line for each line on the page, sentences that run on, or points under points. */
export type Lines = "written" | "joined" | "outline";

/** Starts something of its own: a bullet, a number, an arrow or a corner drawn to show it belongs to the line above. */
const OWN = /^\s*(?:[-–—*•·○◦▪■□☐✓✔→↳└<>]|\d{1,3}[.)]\s|(?:[a-z]|[ivxl]{2,5})[.)]\s|(?:[A-Z]|[IVXL]{2,5})[.)]\s(?=\S+\s))/;
/** Words with no capital inside a sentence. After a line that didn't end one, they start a thought of their own. */
const FRESH = /^(?:The|An?|And|But|Or|So|If|In|On|At|To|For|From|With|Who|What|When|Where|Why|How|She|He|They|We|It|This|That|These|Those|Is|Are|Was|Does|Do|Did|Can|Not|No|Maybe|Then|Also)\b/;
const ENDED = /[.!?…:;]["'”’)\]]*$/;

/** Whether a line has a mark in front that makes it a point. */
export const isOwn = (line: string) => OWN.test(line);

/** What the page says once lines that only broke because the paper ended are put together: `from` is the first line of each, `gap` a space above it. */
export type Whole = { text: string; from: number; gap: boolean };
export function wholes(text: string): Whole[] {
  const lines = text.split("\n").map((line) => line.trimEnd());
  const widths = lines.map((line) => line.trim().length).filter(Boolean).sort((a, b) => a - b);
  /** A line much shorter than most ended because the writer ended it. */
  const full = (widths[Math.floor(widths.length * 0.75)] ?? 0) * 0.6;
  const out: Whole[] = [];
  let gap = false;
  let last = "";
  lines.forEach((whole, from) => {
    const line = whole.trim();
    if (!line) {
      gap = out.length > 0;
      return;
    }
    const before = out.at(-1);
    const lower = /^\p{Ll}/u.test(line);
    const flows = before && !OWN.test(line) && (lower ? !ENDED.test(before.text) || !gap : !gap && last.length >= full && (ENDED.test(before.text) || !FRESH.test(line)));
    if (flows) {
      // A word cut in two at the edge can't be told from one with a hyphen, so the hyphen stays.
      before.text = /\p{L}-$/u.test(before.text) ? before.text + line : `${before.text} ${line}`;
    } else {
      out.push({ text: whole, from, gap });
    }
    gap = false;
    last = line;
  });
  return out;
}

/**
 * Joins lines that only broke because the paper ended. Points, headings and
 * paragraphs keep lines of their own.
 */
export function joinLines(text: string): string {
  const all = wholes(text);
  return all
    .map(({ text: line, gap }, index) => {
      const own = OWN.test(line);
      // Points follow each other closely; paragraphs keep their space. How far in a point stands says what it belongs to.
      return (gap && !(own && OWN.test(all[index - 1].text)) ? "\n" : "") + (own ? line : line.trim());
    })
    .join("\n")
    .trim();
}

/** What each is called in the apps. */
export const WAYS: [Lines, string][] = [["written", t("Lines")], ["joined", t("Sentences")], ["outline", t("Outline")]];
export const linesOf = (kept: unknown): Lines => (kept === "written" || kept === "outline" ? kept : "joined");

/** The words each way. What is changed in one stays there when looking at another. */
export type Read = Record<Lines, string>;
export const everyWay = (text: string, rows?: Row[]): Read => ({ written: text, joined: joinLines(text), outline: outlineOf(text, rows) });
