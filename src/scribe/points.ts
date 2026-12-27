import { isOwn, wholes } from "./lines";
import type { Row } from "./rows";

/** A point of an outline, and how many it is under. */
export type Placed = { text: string; depth: number };

const MARK = /^\s*(?:([-–—*•·○◦▪■□☐✓✔]+|->|[→↳└<>])|\(?(\d{1,3}|[a-z]|[A-Z]|[ivxl]{2,5}|[IVXL]{2,5})[.)])\s*/;
const CORNER = /^[↳└<]$/;
const ARROW = /^(?:->|[→>])$/;
const hangs = (style: Style) => style === "corner" || style === "arrow";
/** Lines closer than this to each other, as a part of the page's width, start at the same place. */
const NEAR = 0.02;
/** The same, for two lines with the same mark. */
const ALIKE = 0.035;

/**
 * Which rows of the page each line was read from. A reader may join rows, and
 * a row may be a smudge, so the longest lines are matched to the most writing.
 */
export function matchRows(lines: string[], rows: Row[]): (Row | null)[] | null {
  if (!lines.length || rows.length < lines.length * 0.7) return null;
  const letters = lines.reduce((sum, line) => sum + line.trim().length, 0);
  const widest = Math.max(...rows.map((row) => row.ink));
  const ink = rows.reduce((sum, row) => sum + row.ink, 0);
  let best = Infinity;
  let found: (Row | null)[] | null = null;
  for (const part of [0.8, 0.87, 0.94, 1]) {
    const each = (ink * part) / letters;
    // cost[line][row]: the first lines matched to the first rows.
    const cost = Array.from({ length: lines.length + 1 }, () => new Float64Array(rows.length + 1).fill(Infinity));
    const from = Array.from({ length: lines.length + 1 }, () => new Int32Array(rows.length + 1));
    cost[0][0] = 0;
    for (let line = 0; line <= lines.length; line += 1) {
      for (let row = 0; row <= rows.length; row += 1) {
        // Not writing, or not read.
        if (row > 0 && cost[line][row - 1] + rows[row - 1].ink < cost[line][row]) [cost[line][row], from[line][row]] = [cost[line][row - 1] + rows[row - 1].ink, 0];
        if (!line) continue;
        const wanted = lines[line - 1].trim().length * each;
        let sum = 0;
        for (let used = 1; used <= Math.min(row, 40); used += 1) {
          sum += rows[row - used].ink;
          // A line only goes on in another row when the first is full.
          if (used > 1 && rows[row - used].ink < widest * 0.45) continue;
          const total = cost[line - 1][row - used] + Math.abs(sum - wanted);
          if (total < cost[line][row]) [cost[line][row], from[line][row]] = [total, used];
          if (sum > wanted * 2 + 0.3) break;
        }
      }
    }
    const total = cost[lines.length][rows.length];
    if (total >= best) continue;
    best = total;
    found = lines.map(() => null);
    for (let line = lines.length, row = rows.length; line > 0; ) {
      const used = from[line][row];
      if (used === 0) row -= 1;
      else {
        found[line - 1] = rows[row - used];
        row -= used;
        line -= 1;
      }
    }
  }
  // Too much left over to trust.
  return best < ink * 0.35 ? found : null;
}

type Style = "number" | "letter" | "roman" | "LETTER" | "ROMAN" | "corner" | "arrow" | "dot" | "none";
type Level = { style: Style; at: number | null; count: string };

/** Where each line starts. Only the writing may slope, or the whole page may: whichever puts the lines at the fewest places is right. */
function margins(rows: (Row | null)[]): (number | null)[] {
  const tried = [0, 0.5, 1].map((part) => {
    const lefts = rows.map((row) => row && row.left + row.lean * part);
    const sorted = lefts.filter((left) => left !== null).sort((a, b) => a - b);
    return { lefts, loose: sorted.reduce((sum, left, index) => sum + (index ? Math.min(left - sorted[index - 1], NEAR * 1.5) : 0), 0) };
  });
  return tried.sort((a, b) => a.loose - b.loose)[0].lefts;
}

/** The kind of number a mark is. An "i." after "h." is a letter; otherwise it starts i, ii, iii. */
function styleOf(count: string, open: Level[]): Style {
  if (/^\d/.test(count)) return "number";
  const upper = count === count.toUpperCase();
  const [letter, roman]: [Style, Style] = upper ? ["LETTER", "ROMAN"] : ["letter", "roman"];
  if (count.length > 1) return roman;
  if (!/[ivxl]/i.test(count)) return letter;
  if (open.some((level) => level.style === letter && level.count.charCodeAt(0) + 1 === count.charCodeAt(0))) return letter;
  return open.some((level) => level.style === roman) || /i/i.test(count) ? roman : letter;
}

/**
 * The points of a page, each under the one it belongs to. Numbers and letters
 * say it best, then how far in a line stands: as measured on the page,
 * or else as the reader wrote it.
 */
export function pointsOf(text: string, rows: Row[] = []): Placed[] {
  const lines = text.split("\n");
  const all = wholes(text);
  const indents = lines.map((line) => /^\s*/.exec(line)![0].replace(/\t/g, "    ").length);
  const starts = all.map(({ from }) => indents[from]);
  const written = new Set(starts).size > 1;
  const filled = lines.flatMap((line, index) => (line.trim() ? [index] : []));
  const matched = matchRows(filled.map((index) => lines[index]), rows);
  const lefts = matched && margins(all.map(({ from }) => matched[filled.indexOf(from)]));
  const near = (one: Style, other: Style) => (!matched ? 1 : one === other ? ALIKE : NEAR);

  const open: Level[] = [];
  return all.flatMap(({ text: whole, gap }, index) => {
    const mark = MARK.exec(whole);
    const words = whole.slice(mark?.[0].length ?? 0).trim();
    if (!words) return [];
    const count = mark?.[2] ?? "";
    const style: Style = !mark ? "none" : count ? styleOf(count, open) : CORNER.test(mark[1]) ? "corner" : ARROW.test(mark[1]) ? "arrow" : "dot";
    const at = lefts ? lefts[index] : written ? starts[index] : null;
    const same = open.map((level) => level.style).lastIndexOf(style);
    const top = open.at(-1);
    let depth: number;
    if (count) depth = same >= 0 ? same : open.length;
    // Back beside the last one with this mark, whatever came between.
    else if (style !== "none" && same >= 0 && at !== null && open[same].at !== null && Math.abs(open[same].at - at) <= near(style, style)) depth = same;
    else if (at !== null && open.every((level) => level.at !== null)) {
      depth = open.length;
      while (depth > 0 && open[depth - 1].at! > at + near(open[depth - 1].style, style)) depth -= 1;
      if (depth > 0 && open[depth - 1].at! >= at - near(open[depth - 1].style, style)) depth -= 1;
      // A corner or an arrow is under what comes before it, however little further in it stands.
      if (hangs(style) && depth === open.length - 1 && top?.style !== style) depth = open.length;
    } else if (style === "none") depth = gap || !isOwn(all[index - 1]?.text ?? "") ? 0 : open.length;
    else depth = same >= 0 ? same : open.length;
    open.length = Math.min(open.length, depth);
    open.push({ style, at, count });
    return [{ text: words, depth: open.length - 1 }];
  });
}

/** The points as a nested list, which both apps' outlines read. */
export const outlineText = (points: Placed[]) => points.map(({ text, depth }) => `${"    ".repeat(depth)}- ${text}`).join("\n");
export const outlineOf = (text: string, rows?: Row[]) => outlineText(pointsOf(text, rows));
