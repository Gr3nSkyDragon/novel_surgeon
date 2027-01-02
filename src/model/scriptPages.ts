import { t } from "../i18n";
import { continued, shownRuns, type Run, type ScriptLine } from "./screenplay";

/**
 * Lays a script out on US Letter pages the way the industry does: 12-point
 * Courier, ten letters to the inch and six lines to it, so 54 lines a page.
 * Everything is counted in letters and lines, which is what makes a page about
 * a minute and lets a scene be measured in eighths.
 */
export const PAGE_LINES = 54;
/** Letters from the left edge of the paper, and how many fit. */
const COLUMNS: Record<ScriptLine["type"], { left: number; width: number; above: number }> = {
  scene: { left: 15, width: 60, above: 2 },
  action: { left: 15, width: 60, above: 1 },
  character: { left: 37, width: 33, above: 1 },
  parenthetical: { left: 31, width: 25, above: 0 },
  dialogue: { left: 25, width: 35, above: 0 },
  transition: { left: 15, width: 60, above: 1 },
  shot: { left: 15, width: 60, above: 1 },
};
export const columnOf = (type: ScriptLine["type"]) => COLUMNS[type];

export type Row = { /** Counted from the top of the page's text. */ y: number; left: number; runs: Run[]; /** The line of the script it belongs to; -1 for (MORE) and the like. */ line: number };
export type ScriptPage = { rows: Row[]; /** Lines used. */ used: number };
/** Where a page starts: at a line, or part way through one, with what is repeated there. */
export type PageStart = { page: number; line: number; /** Into the line's plain text. */ at: number; /** Empty lines left at the foot of the page before. */ spare: number; /** A speech goes on: whose. */ speaker?: string };
export type ScriptLayout = { pages: ScriptPage[]; starts: PageStart[]; /** Where each line begins, in lines from the start of the script. */ tops: number[]; /** How many lines there are in all. */ length: number };

/** The stretches of text on each row. A row breaks at a space, or after a hyphen or dash, as the editor's does. */
export function wrap(text: string, width: number): [number, number][] {
  const rows: [number, number][] = [];
  let start = 0;
  for (const part of text.split("\n")) {
    const end = start + part.length;
    let from = start;
    while (end - from > width) {
      const room = text.slice(from, from + width + 1);
      let cut = -1;
      for (const match of room.matchAll(/ +|[-–—]+(?=[^\s\d])/g)) {
        const stop = match[0][0] === " " ? match.index : match.index + match[0].length;
        if (stop > 0 && stop <= width) cut = stop;
      }
      if (cut <= 0) cut = width;
      rows.push([from, from + cut]);
      from += cut;
      while (from < end && text[from] === " ") from += 1;
    }
    rows.push([from, end]);
    start = end + 1;
  }
  return rows;
}

export function sliceRuns(runs: Run[], from: number, to: number): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const run of runs) {
    const text = run.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (text) out.push({ ...run, text });
    at += run.text.length;
  }
  return out;
}

const lengthOf = (runs: Run[]) => runs.reduce((sum, run) => sum + run.text.length, 0);

type Shape = { left: number; width: number; above: number; runs: Run[]; text: string; rows: [number, number][] };
/** A line wraps the same way until it is changed, and typing changes only one. */
const shapes = new WeakMap<ScriptLine, Shape>();

export function layOut(lines: ScriptLine[]): ScriptLayout {
  const contd = continued(lines);
  const pages: ScriptPage[] = [{ rows: [], used: 0 }];
  const starts: PageStart[] = [];
  const tops: number[] = [];
  let speaker = "";
  let started = false;

  const shaped = lines.map((line, index) => {
    const again = contd.has(index) ? undefined : shapes.get(line);
    if (again) return again;
    let runs = shownRuns(line);
    if (line.type === "character" && contd.has(index)) runs = [...runs, { text: t(" (CONT'D)") }];
    if (line.type === "parenthetical") runs = [{ text: "(" }, ...runs, { text: ")" }];
    const text = runs.map((run) => run.text).join("");
    const shape: Shape = { ...COLUMNS[line.type], runs, text, rows: wrap(text, COLUMNS[line.type].width) };
    if (!contd.has(index)) shapes.set(line, shape);
    return shape;
  });
  const page = () => pages[pages.length - 1];
  const newPage = (line: number, at: number, more?: string) => {
    starts.push({ page: pages.length + 1, line, at, spare: PAGE_LINES - page().used, ...(more ? { speaker: more } : {}) });
    pages.push({ rows: [], used: 0 });
  };
  const extra = (left: number, text: string) => {
    page().rows.push({ y: page().used, left, runs: [{ text }], line: -1 });
    page().used += 1;
  };

  lines.forEach((line, index) => {
    const shape = shaped[index];
    if (line.type === "character") speaker = shape.text.replace(/ \(CONT'D\)$/, "");
    const above = started && page().used > 0 ? shape.above : 0;
    // What must not be left alone at the foot of a page: a heading without its scene, a name without its speech.
    let need = above + Math.min(shape.rows.length, 2);
    if (line.type === "scene" || line.type === "shot") {
      const next = shaped[index + 1];
      if (next) need = above + shape.rows.length + next.above + Math.min(2, next.rows.length) + (lines[index + 1].type === "character" ? 2 : 0);
    } else if (line.type === "character") {
      need = above + shape.rows.length;
      for (let at = index + 1; at < lines.length; at += 1) {
        if (lines[at].type === "parenthetical") need += shaped[at].rows.length;
        else {
          if (lines[at].type === "dialogue") need += Math.min(2, shaped[at].rows.length) + (shaped[at].rows.length > 2 ? 1 : 0);
          break;
        }
      }
    } else if (line.type === "parenthetical") need = shape.rows.length + (lines[index + 1]?.type === "dialogue" ? 2 : 0);
    let gapAbove = 0;
    const inSpeech = line.type === "dialogue" || line.type === "parenthetical";
    if (page().used + need > PAGE_LINES && page().used > 0) {
      const goesOn = inSpeech && speaker && lines[index - 1]?.type !== "character" ? speaker : undefined;
      if (goesOn && page().used < PAGE_LINES) extra(COLUMNS.character.left, "(MORE)");
      newPage(index, 0, goesOn);
      if (goesOn) extra(COLUMNS.character.left, `${goesOn} (CONT'D)`);
    } else {
      page().used += above;
      gapAbove = above;
    }
    tops[index] = (pages.length - 1) * PAGE_LINES + page().used;

    let row = 0;
    while (row < shape.rows.length) {
      const left = shape.rows.length - row;
      const more = line.type === "dialogue" ? 1 : 0;
      const room = PAGE_LINES - page().used;
      let take = left;
      if (left > room) {
        take = room - more;
        // Never one row on its own on either side.
        if (left - take < 2) take = left - 2;
        if (take < 2 && page().used > 0 && !(line.type === "dialogue" && take === 1 && row === 0 && left < 4)) take = 0;
        // Going over whole, it takes the empty line above it along.
        if (take <= 0 && row === 0) page().used -= gapAbove;
        if (take <= 0 && page().used === 0) take = Math.min(left, room);
      }
      for (let count = 0; count < take; count += 1, row += 1) {
        const [from, to] = shape.rows[row];
        const runs = sliceRuns(shape.runs, from, to);
        const width = lengthOf(runs);
        const x = line.type === "transition" ? shape.left + shape.width - width : line.center ? shape.left + Math.floor((shape.width - width) / 2) : shape.left;
        if (width) page().rows.push({ y: page().used, left: x, runs, line: index });
        page().used += 1;
      }
      if (row < shape.rows.length) {
        const whole = row === 0;
        const goesOn = line.type === "dialogue" ? speaker : undefined;
        if (goesOn && page().used < PAGE_LINES) extra(COLUMNS.character.left, "(MORE)");
        newPage(index, shape.rows[row][0], goesOn);
        if (goesOn) extra(COLUMNS.character.left, `${goesOn} (CONT'D)`);
        if (whole) tops[index] = (pages.length - 1) * PAGE_LINES + page().used;
      }
    }
    started = true;
  });
  return { pages, starts, tops, length: (pages.length - 1) * PAGE_LINES + page().used };
}

/** A length in eighths of a page: never none, as a scene is always at least an eighth. */
export const eighths = (lines: number) => Math.max(1, Math.round((lines / PAGE_LINES) * 8));

export function eighthsText(count: number): string {
  const whole = Math.floor(count / 8);
  const rest = count % 8;
  return rest ? `${whole ? `${whole} ` : ""}${rest}/8` : String(whole);
}

/** Each scene's length, from its heading to the next. */
export function sceneLengths(layout: ScriptLayout, scenes: { at: number; end: number }[]): number[] {
  return scenes.map((scene) => eighths((layout.tops[scene.end] ?? layout.length) - (layout.tops[scene.at] ?? 0)));
}

/** About a minute a page. */
export function runtime(layout: ScriptLayout): string {
  const minutes = Math.round(layout.length / PAGE_LINES);
  if (minutes < 1) return t("Under a minute");
  return minutes < 60 ? t("About {minutes} min", { minutes }) : t("About {floor} h {minutes} min", { floor: Math.floor(minutes / 60), minutes: minutes % 60 });
}
