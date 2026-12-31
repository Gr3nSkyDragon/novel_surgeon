import { noteRef } from "./importInlines";
import { sameStyle, type Inline } from "./markdown";

/** One paragraph of an RTF file. */
export type RtfLine = { inlines: Inline[]; level: number; style: string };
export type RtfFile = { lines: RtfLine[]; /** Footnotes by their number. */ notes: Map<string, Inline[]> };

type State = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  hidden: boolean;
  /** How many characters stand in for each \u, for programs that can't show it. */
  spare: number;
  level: number;
  style: number;
  table: boolean;
  to: "text" | "skip" | "styles" | "list" | "note";
};

const SKIPPED = /^(fonttbl|colortbl|info|pict|nonshppict|object|datastore|xmlnstbl|header[lrf]?|footer[lrf]?|ftnsep|ftnsepc|listtable|listoverridetable|revtbl|rsidtbl|generator|themedata|template|fldinst|bkmkstart|bkmkend|annotation|atnid|atnauthor)$/;
const SAID: Record<string, string> = { tab: " ", emdash: "—", endash: "–", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”", bullet: "•", emspace: " ", enspace: " ", qmspace: " " };
const CONTROL = /\\([a-zA-Z]+)(-?\d+)? ?/y;

/** Reads RTF: the words with their bold and italic, heading levels, paragraph styles, tables and footnotes. */
export function readRtf(rtf: string): RtfFile {
  const lines: RtfLine[] = [];
  const notes = new Map<string, Inline[]>();
  const styles = new Map<number, string>();
  const stack: State[] = [];
  let state: State = { bold: false, italic: false, underline: false, strike: false, hidden: false, spare: 1, level: 0, style: -1, table: false, to: "text" };
  let runs: Inline[] = [];
  let cells: Inline[][] = [];
  let outside: { runs: Inline[]; depth: number } | null = null;
  let styleName = "";
  let page = "windows-1252";
  let bytes: number[] = [];
  let passing = 0;

  const add = (text: string) => {
    if (state.to === "styles") styleName += text;
    if (state.to === "skip" || state.to === "styles" || state.hidden) return;
    const last = runs[runs.length - 1];
    if (last && sameStyle(last, state)) last.text += text;
    else runs.push({ text, ...Object.fromEntries((["bold", "italic", "underline", "strike"] as const).filter((style) => state[style]).map((style) => [style, true])) });
  };
  /** Letters written as bytes are read together: some alphabets take two for one. */
  const settle = () => {
    if (!bytes.length) return;
    let text = new TextDecoder(page).decode(new Uint8Array(bytes));
    if (state.to === "list") text = text.replace(/·/g, "•");
    bytes = [];
    add(text);
  };
  const endLine = () => {
    // Inside a note or a table cell a new paragraph is only a space.
    if (outside || state.table) return add(" ");
    lines.push({ inlines: runs, level: state.level || headingLevel(styles.get(state.style)), style: styles.get(state.style) ?? "" });
    runs = [];
  };
  const say = (text: string) => {
    settle();
    if (passing > 0) passing -= 1;
    else add(text);
  };

  let index = 0;
  while (index < rtf.length) {
    const char = rtf[index];
    if (char === "{") {
      settle();
      passing = 0;
      stack.push({ ...state });
      index += 1;
      continue;
    }
    if (char === "}") {
      settle();
      passing = 0;
      if (state.to === "styles" && styleName) {
        styles.set(Math.max(0, state.style), styleName.replace(/;\s*$/, "").trim());
        styleName = "";
      }
      if (outside && stack.length === outside.depth) {
        const label = String(notes.size + 1);
        notes.set(label, runs);
        runs = outside.runs;
        outside = null;
        state = stack.pop() ?? state;
        add(noteRef(label));
      } else state = stack.pop() ?? state;
      index += 1;
      continue;
    }
    if (char === "\r" || char === "\n") {
      index += 1;
      continue;
    }
    if (char !== "\\") {
      say(char);
      index += 1;
      continue;
    }
    const next = rtf[index + 1] ?? "";
    if (next === "'") {
      const hex = rtf.slice(index + 2, index + 4);
      if (passing > 0) passing -= 1;
      else if (/^[0-9a-f]{2}$/i.test(hex)) bytes.push(Number.parseInt(hex, 16));
      index += 4;
      continue;
    }
    CONTROL.lastIndex = index;
    const word = CONTROL.exec(rtf);
    if (!word) {
      if (next === "*") state.to = "skip";
      else if (next === "\n" || next === "\r") {
        settle();
        if (state.to !== "skip") endLine();
      } else if (next === "~") say(" ");
      else if (next === "_") say("-");
      else if ("\\{}".includes(next)) say(next);
      index += 2;
      continue;
    }
    index += word[0].length;
    settle();
    const name = word[1];
    const value = word[2] === undefined ? null : Number(word[2]);
    const on = value !== 0;
    if (name === "u" && value !== null) {
      passing = 0;
      const code = value < 0 ? value + 65536 : value;
      // Word's round bullet comes from a symbol font.
      add(code === 0xf0b7 ? "•" : String.fromCharCode(code));
      passing = state.spare;
      continue;
    }
    if (name === "bin") {
      index += value ?? 0;
      continue;
    }
    passing = 0;
    if (state.to === "skip") continue;
    if (SKIPPED.test(name)) state.to = "skip";
    else if (name === "stylesheet") state.to = "styles";
    else if (name === "listtext" || name === "pntext") state.to = "list";
    else if (name === "footnote") {
      if (!outside) {
        outside = { runs, depth: stack.length };
        runs = [];
        state = { ...state, to: "note", bold: false, italic: false, underline: false, strike: false };
      }
    } else if (name === "ansicpg" && value) page = pageName(value);
    else if (name === "mac") page = "macintosh";
    else if (name === "uc") state.spare = value ?? 1;
    else if (name === "s") state.style = value ?? 0;
    else if (state.to === "styles") continue;
    else if (name === "b") state.bold = on;
    else if (name === "i") state.italic = on;
    else if (/^ul(d|db|w|wave|th|dash|dashd|dashdd)?$/.test(name)) state.underline = on;
    else if (name === "ulnone") state.underline = false;
    else if (name === "strike" || name === "striked") state.strike = on;
    else if (name === "v" || name === "deleted") state.hidden = on;
    else if (name === "plain") state = { ...state, bold: false, italic: false, underline: false, strike: false, hidden: false };
    else if (name === "pard") state = { ...state, level: 0, style: -1, table: false };
    else if (name === "outlinelevel") state.level = value !== null && value >= 0 && value < 6 ? value + 1 : 0;
    else if (name === "intbl") state.table = true;
    else if (name === "cell" || name === "nestcell") {
      cells.push(runs);
      runs = [];
    } else if (name === "row" || name === "nestrow") {
      const row = cells.filter((cell) => cell.some((run) => run.text.trim()));
      if (row.length) lines.push({ inlines: row.flatMap((cell, at) => (at ? [{ text: " — " }, ...cell] : cell)), level: 0, style: "" });
      cells = [];
    } else if (name === "par" || name === "line" || name === "sect" || name === "page") {
      if (state.to === "text" || state.to === "note") endLine();
    } else if (SAID[name]) add(SAID[name]);
  }
  settle();
  if (runs.length) {
    state.table = false;
    endLine();
  }
  return { lines, notes };
}

function headingLevel(style = ""): number {
  const level = /^heading ([1-6])\b/i.exec(style);
  return level ? Number(level[1]) : 0;
}

function pageName(value: number): string {
  const name = value === 10000 ? "macintosh" : value === 65001 ? "utf-8" : ({ 932: "shift_jis", 936: "gbk", 949: "euc-kr", 950: "big5" } as Record<number, string>)[value] ?? `windows-${value}`;
  try {
    new TextDecoder(name);
    return name;
  } catch {
    return "windows-1252";
  }
}
