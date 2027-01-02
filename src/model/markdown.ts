import { FOUND_ART, isAiArt } from "./boxArt";
import { isPlace, pictureWidth, pictureWords, readPicture, writePicture, type Picture } from "./pictures";
import type { ScriptLine } from "./screenplay";

export type Inline = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  /**
   * A footnote, whose words are Markdown of their own. Its `text` is NOTE_MARK, so that it takes up one place in the paragraph.
   * When those words are nothing but a picture, it is no footnote: the picture stands there, with the paragraph around it.
   */
  note?: string;
};

/** Whether two runs are set the same way. Footnotes are never joined to anything. */
export const sameStyle = (left: Omit<Inline, "text">, right: Omit<Inline, "text">) =>
  left.note === undefined && right.note === undefined && !!left.bold === !!right.bold && !!left.italic === !!right.italic && !!left.underline === !!right.underline && !!left.strike === !!right.strike;

/** Stands for a footnote in a paragraph's plain text. A character that shows as nothing, wherever that text is put. */
export const NOTE_MARK = "\u2060";
/** Plain text to show or say, without the places where footnotes are. */
export const bareText = (text: string) => text.replace(/\u2060/g, "");

export type ProseBlock =
  /** `line` is what a screenplay's line is (see model/paper). */
  | { type: "paragraph"; inlines: Inline[]; line?: Omit<ScriptLine, "text"> }
  | { type: "quote"; inlines: Inline[] }
  /** One line of a poem. `stanza` means there is a gap above it. */
  | { type: "verse"; inlines: Inline[]; stanza?: true; side?: "center" | "right" }
  /** One line of a box: a text message, a letter, or a game's system window. `stanza` means it starts another box of the kind above it. */
  | { type: BoxType; inlines: Inline[]; stanza?: true; look?: BoxLook; /** Where the writer put a message: a response is on the right. */ side?: "left" | "right" }
  /** One cell of a table. Cells come one after another, a row at a time, even the empty ones. */
  | Cell
  /** A picture on a line of its own. It has no words. */
  | ({ type: "picture"; inlines: Inline[] } & Picture)
  | { type: "scene" };

export type CellAlign = "center" | "right";
export type Cell = {
  type: "cell";
  inlines: Inline[];
  /** It starts a table. */
  table?: true;
  /** It starts a row. */
  row?: true;
  /** It is in the row of headings at the top. */
  head?: true;
  align?: CellAlign;
  /** The box its table is in. */
  box?: BoxType;
  /** That box starts with it, right after another of its kind. */
  stanza?: true;
};
export const isCell = (block: object | null | undefined): block is Cell => (block as { type?: string } | undefined)?.type === "cell";

/** What stands between paragraphs and has no words: a scene break or a picture. */
export const standsAlone = (block: ProseBlock | null | undefined): block is Extract<ProseBlock, { type: "scene" | "picture" }> => block?.type === "scene" || block?.type === "picture";

export type BoxType = "text" | "letter" | "system";
/** The drawing a conversation has, as it is written after `:::text`: "bracketed". Without one it has a plain border. */
export type BoxLook = string;
export type BoxDesign = { type: BoxType; look?: BoxLook };
/** Which side a line is on. */
export type Side = "left" | "center" | "right";

/** A design that isn't part of the app. Where it is missing, its messages have a plain border. */
export const isOwn = (id: string) => /^own-[0-9a-f]{6,}$/.test(id);
const isAdded = (id: string) => isOwn(id) || isAiArt(id);
export const isArt = (id: string) => isAdded(id) || FOUND_ART.some((design) => design.id === id);

/** Looks that have another name now. */
const OLD: Record<string, string> = { panel: "ai-dialogue", "ai-system": "caret", "ai-roundsystem": "caret", "ai-roundplainbubble": "ai-roundbubble", "ai-squareplainbubble": "ai-squarebubble", "ai-roundplaindialogue": "ai-rounddialogue", "ai-squareplaindialogue": "ai-dialogue", round: "", square: "", plain: "", bordered: "" };
/** The words after a box's kind, tidied. Null when they are not a look it can have. */
function lookFrom(type: BoxType, words: string[]): BoxLook | undefined | null {
  const looks = words.map((word) => OLD[word] ?? word).filter(Boolean);
  if (!looks.length || (type === "text" && looks.length === 1 && isArt(looks[0]))) return looks[0];
  return null;
}

/** Every box there is, and what its style is called in a Word file. */
export const BOX_DESIGNS: (BoxDesign & { word: string })[] = [
  { type: "text", word: "Text Message" },
  ...FOUND_ART.map(({ id, word }) => ({ type: "text" as const, look: id, word })),
  { type: "system", word: "System Box" },
  { type: "letter", word: "Letter" },
];
type Sided = BoxDesign & { /** The side the writer chose for a message. */ side?: "left" | "right" };
/** What a box's style is called in a Word file: "Comic Message", or "Comic Message Right" for one put on that side. */
export const boxWord = ({ type, look, side }: Sided): string =>
  (look && isAdded(look) ? `${isOwn(look) ? "Own" : "AI"} Message ${look.slice(look.indexOf("-") + 1)}` : BOX_DESIGNS.find((design) => design.type === type && design.look === look)!.word) + (side ? ` ${side[0].toUpperCase()}${side.slice(1)}` : "");
/** The box a Word style is for. */
export function boxOfWord(name: string): Sided | undefined {
  const [, word, side] = /^(.*?)(?: (left|right))?(?: start)?$/.exec(name.toLowerCase())!;
  const own = word.replace(/^(own|ai) message (\S+)$/, "$1-$2");
  const design = isAdded(own) ? { type: "text" as const, look: own } : BOX_DESIGNS.find((item) => item.word.toLowerCase() === word);
  return design && { type: design.type, ...(design.look ? { look: design.look } : {}), ...(side ? { side: side as "left" | "right" } : {}) };
}
export const boxName = ({ type, look }: BoxDesign) => (look ? `${type} ${look}` : type);
export const isBox = (type: string): type is BoxType => type === "text" || type === "letter" || type === "system";

/** Whether two lines side by side could be in one box, or one poem. */
export const alike = (left: object | undefined, right: object) => {
  const [a, b] = [left, right] as { type: string; look?: string; box?: string }[];
  return !!a && (a.box ?? a.type) === (b.box ?? b.type) && a.look === b.look;
};

/** A box in Markdown opens with `:::text`, or `:::text bracketed` for a drawn one, and closes with `:::`. */
const FENCE = /^:::\s*(?:(text|letter|system)((?:\s+[a-z0-9-]+)*))?\s*$/i;
type Fenced = BoxDesign & { /** Its first or last line, which only marks it. */ edge?: true };

/** Which lines are in a box. One that never closes, or has a scene break in it, is only words. */
export function fencedLines(lines: string[]): (Fenced | undefined)[] {
  const out: (Fenced | undefined)[] = [];
  let open = -1;
  let box: BoxDesign | undefined;
  for (let at = 0; at < lines.length; at += 1) {
    if (!lines[at].includes(":::") && !(box && isSceneMarker(lines[at]))) continue;
    const fence = FENCE.exec(lines[at].trim());
    const type = fence?.[1]?.toLowerCase() as BoxType | undefined;
    const look = type && lookFrom(type, fence![2].toLowerCase().split(/\s+/).filter(Boolean));
    if (look === null) continue;
    if (type) {
      open = at;
      box = { type, ...(look ? { look } : {}) };
    } else if (fence && box) {
      for (let inside = open; inside <= at; inside += 1) out[inside] = { ...box, ...(inside === open || inside === at ? { edge: true } : {}) };
      box = undefined;
    } else if (isSceneMarker(lines[at])) box = undefined;
  }
  return out;
}

type Span = { from: number; to: number };
/** A line of a table: where each of its cells is in it. `bare` is the line under the headings, or a row of headings with no words. */
type TableLine = { cells: Span[]; aligns: (CellAlign | undefined)[]; start: boolean; head?: true; bare?: true };

/** The cells of a line that starts and ends with a bar. */
function cellsIn(line: string): Span[] | null {
  const end = line.trimEnd().length;
  const start = line.length - line.trimStart().length;
  if (line[start] !== "|" || end - start < 2 || line[end - 1] !== "|") return null;
  const cells: Span[] = [];
  let from = start + 1;
  for (let at = from; at < end; at += 1) {
    const note = noteSpan(line, at);
    if (note) at = note - 1;
    else if (isEscape(line, at)) at += 1;
    else if (line[at] === "|") {
      const text = line.slice(from, at);
      const lead = text.trim() ? text.length - text.trimStart().length : Math.min(1, text.length);
      cells.push({ from: from + lead, to: from + lead + text.trim().length });
      from = at + 1;
    }
  }
  return from === end ? cells : null;
}

const RULE = /^\|(?:\s*:?-{3,}:?\s*\|)+$/;

/** Which lines are a table: a row of headings, a line of dashes under it, and the rows after that. */
export function tableLines(lines: string[], fenced = fencedLines(lines)): (TableLine | undefined)[] {
  const out: (TableLine | undefined)[] = [];
  const ruleAt = (at: number, size: number) => {
    const line = lines[at]?.trim() ?? "";
    return RULE.test(line) && line.split("|").length - 2 === size ? line.split("|").slice(1, -1).map((cell) => cell.trim()) : null;
  };
  for (let at = 0; at < lines.length; at += 1) {
    if (!lines[at].includes("|") || fenced[at]?.edge || fenced[at]?.type === "text") continue;
    const cells = cellsIn(lines[at]);
    const rule = cells && ruleAt(at + 1, cells.length);
    if (!rule) continue;
    const aligns = rule.map((mark): CellAlign | undefined => (/^:.*:$/.test(mark) ? "center" : mark.endsWith(":") ? "right" : undefined));
    const named = cells.some(({ from, to }) => to > from);
    out[at] = { cells, aligns, start: true, head: true, ...(named ? {} : { bare: true }) };
    out[at + 1] = { cells: [], aligns, start: false, bare: true };
    let next = at + 2;
    for (; next < lines.length && !fenced[next]?.edge; next += 1) {
      const row = cellsIn(lines[next]);
      if (!row || ruleAt(next + 1, row.length)) break;
      // Every row is as long as the first.
      const last = row.at(-1)!.to;
      out[next] = { cells: cells.map((_, index) => row[index] ?? { from: last, to: last }), aligns, start: false };
    }
    at = next - 1;
  }
  return out;
}

/** Whether a line has a table's first cells: its headings, or the row under empty ones. */
const startsTable = (tables: (TableLine | undefined)[], at: number) => !!tables[at]?.start || (!!tables[at - 1]?.bare && !!tables[at - 2]?.bare && !tables[at]?.bare);

/** The words of a cell as they stand between its bars. */
export function cellLine(inlines: Inline[]): string {
  const text = serializeInlines(inlines).replace(/\s+/g, " ").trim();
  let out = "";
  for (let at = 0; at < text.length; at += 1) {
    const note = noteSpan(text, at);
    if (note) {
      out += text.slice(at, note);
      at = note - 1;
    } else if (isEscape(text, at)) out += text[at] + text[(at += 1)];
    else out += text[at] === "|" ? "\\|" : text[at];
  }
  return out;
}

/** The cells of the table that starts here, row by row, as their places among the blocks. Null anywhere else. */
export function tableAt(blocks: object[], index: number): number[][] | null {
  const goesOn = (at: number) => at > 0 && isCell(blocks[at]) && isCell(blocks[at - 1]) && !(blocks[at] as Cell).table && alike(blocks[at - 1], blocks[at]) && !(blocks[at] as Cell).stanza;
  if (!isCell(blocks[index]) || goesOn(index)) return null;
  const rows: number[][] = [[index]];
  for (let at = index + 1; goesOn(at); at += 1) {
    if ((blocks[at] as Cell).row) rows.push([at]);
    else rows[rows.length - 1].push(at);
  }
  return rows;
}

/** A table from the words of its cells, which are Markdown themselves. */
export function writeTable(rows: string[][], aligns: (CellAlign | undefined)[] = [], head = true): string {
  const width = Math.max(...rows.map((row) => row.length));
  const line = (texts: string[]) => `| ${Array.from({ length: width }, (_, at) => texts[at] ?? "").join(" | ")} |`;
  const rule = line(Array.from({ length: width }, (_, at) => (aligns[at] === "center" ? ":---:" : aligns[at] ? "---:" : "---")));
  return [line(head ? rows[0] : []), rule, ...rows.slice(head ? 1 : 0).map(line)].join("\n");
}

/** A whole table as Markdown. Rows that are short, as a cut can leave them, are filled up. */
function tableText(blocks: ProseBlock[], rows: number[][]): string {
  const cells = rows.map((row) => row.map((at) => blocks[at] as Cell));
  const longest = cells.reduce((best, row) => (row.length > best.length ? row : best));
  return writeTable(cells.map((row) => row.map((cell) => cellLine(cell.inlines))), longest.map(({ align }) => align), cells[0].some((cell) => cell.head));
}

/** In a conversation, `>` starts a message and `<` a response, on the side it points in from. */
const MESSAGE = /^([<>])\s+(?=\S)/;
/** A line of poetry starts with a bar, which can say that it is centered (`|^ `) or at the right (`|> `). */
const VERSE = /^\|(?:([>^])(?=\s))?\s?/;
/** What comes before the words of a quotation, a line of poetry or a message. */
const LEAD = /^(?:\|(?:[>^](?=\s))?\s?|>\s?|<\s+(?=\S))/;

function messageLine(type: BoxType, text: string): { side?: "left" | "right"; inlines: Inline[] } {
  const mark = type === "text" ? MESSAGE.exec(text) : null;
  return mark ? { side: mark[1] === ">" ? "left" : "right", inlines: parseInlines(text.slice(mark[0].length)) } : { inlines: parseInlines(text) };
}

const ID_COMMENT = /^<!--\s*studio:id=([A-Za-z0-9_-]+)\s*-->\n?/;

export function splitChapterFile(raw: string): { id: string | null; prose: string } {
  const text = raw.replace(/^\uFEFF/, "");
  const match = ID_COMMENT.exec(text);
  if (!match) return { id: null, prose: text.trim() };
  return { id: match[1], prose: text.slice(match[0].length).trim() };
}

export function joinChapterFile(id: string, prose: string): string {
  const body = prose.replace(/^\uFEFF/, "").trim();
  return `<!-- studio:id=${id} -->\n\n${body}${body ? "\n" : ""}`;
}

export function isSceneMarker(text: string): boolean {
  const trimmed = text.trim();
  return trimmed === "---" || trimmed === "***" || trimmed === "* * *" || trimmed === "#" || trimmed === "•••";
}

/**
 * A backslash before one of these makes it an ordinary character: how the
 * writer's own asterisks are saved without turning into italics.
 */
const ESCAPED = /\\([\\*>|#:\u2022^[\]~<-])/;
const isEscape = (input: string, at: number) => input[at] === "\\" && ESCAPED.test(input.slice(at, at + 2));

/** The characters a writer typed, saved so that they come back as typed. */
export function escapeText(text: string): string {
  return text.replace(/\\(?=[\\*>|#:\u2022^[\]~<-]|$)|\*|\^(?=\[)|~(?=~)|<(?=\/?u>)/g, "\\$&");
}

/** Markdown with the backslashes of `escapeText` taken out again. */
export function unescapeText(markdown: string): string {
  return markdown.replace(new RegExp(ESCAPED, "g"), "$1");
}

/** Where a footnote that begins here ends: `^[its words]`, just past the bracket that closes it. 0 when there is none. */
export function noteSpan(input: string, at: number): number {
  if (input[at] !== "^" || input[at + 1] !== "[") return 0;
  let depth = 0;
  for (let index = at + 1; index < input.length; index += 1) {
    if (isEscape(input, index)) index += 1;
    else if (input[index] === "[") depth += 1;
    else if (input[index] === "]") {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return 0;
}

/** A footnote as it is saved. Its brackets are escaped only when they don't match up. */
function writeNote(note: string): string {
  const text = note.replace(/\s+/g, " ").trim();
  const whole = `^[${text}]`;
  if (noteSpan(whole, 0) === whole.length) return whole;
  let out = "";
  for (let at = 0; at < text.length; at += 1) {
    if (isEscape(text, at)) out += text[at] + text[(at += 1)];
    else out += /[[\]]/.test(text[at]) || (text[at] === "\\" && at === text.length - 1) ? `\\${text[at]}` : text[at];
  }
  return `^[${out}]`;
}

/** The words of a footnote. One inside another is left out. */
export function noteInlines(note: string): Inline[] {
  if (readPicture(note)) return [];
  return parseInlines(note).filter((inline) => inline.note === undefined);
}

/** A run as a comparison shows it: a footnote's own words, in brackets. */
export function shownText(inline: Inline): string {
  if (inline.note === undefined) return inline.text;
  const picture = readPicture(inline.note);
  return picture ? pictureWords(picture) : `[${inlinesText(noteInlines(inline.note))}]`;
}

/** Chapter Markdown with its footnotes and pictures left out, for whatever reads the story and nothing else. */
export function withoutNotes(markdown: string): string {
  // Their lines stay, so that every other line keeps its number.
  if (markdown.includes("](assets/")) markdown = markdown.split("\n").map((line) => (readPicture(line) ? "" : line)).join("\n");
  if (!markdown.includes("^[")) return markdown;
  let out = "";
  for (let at = 0; at < markdown.length; at += 1) {
    const end = noteSpan(markdown, at);
    if (end) at = end - 1;
    else if (isEscape(markdown, at)) out += markdown[at] + markdown[(at += 1)];
    else out += markdown[at];
  }
  return out;
}

/** The footnotes in a chapter, in order. */
export function notesIn(markdown: string): string[] {
  if (!markdown.includes("^[")) return [];
  return parseProse(markdown).flatMap((block) => (block.type === "scene" ? [] : block.inlines.flatMap((inline) => (inline.note === undefined || readPicture(inline.note) ? [] : [inline.note]))));
}

/** The only characters that can mean something inside a paragraph: `*`, `\\`, `^`, `~` and `<`. Every other one is passed over. */
const isMark = (code: number) => code === 42 || code === 92 || code === 94 || code === 126 || code === 60;
const MARKS = /[*\\^~<]/;

/** Where a closing mark is, passing over escaped characters and footnotes. */
function markAt(input: string, mark: string, from: number): number {
  for (let at = from; at < input.length; at += 1) {
    if (!isMark(input.charCodeAt(at))) continue;
    const note = noteSpan(input, at);
    if (note) at = note - 1;
    else if (isEscape(input, at)) at += 1;
    else if (input.startsWith(mark, at)) return at;
  }
  return -1;
}

/**
 * A run of text with one style, and where its first character is in the
 * Markdown. `more` carries on the run before it, past a backslash.
 */
type SourceInline = { inline: Inline; from: number; more?: boolean; /** Where a footnote ends. */ to?: number };

function scanInlines(input: string): SourceInline[] {
  // Most paragraphs are plain words.
  if (!MARKS.test(input)) return input ? [{ inline: { text: input }, from: 0, more: false }] : [];
  const found: SourceInline[] = [];
  const push = (from: number, to: number, style: Omit<Inline, "text">) => {
    let start = from;
    let more = false;
    for (let at = from; at < to; at += 1) {
      if (!isMark(input.charCodeAt(at))) continue;
      const end = noteSpan(input, at);
      if (end && end <= to) {
        if (at > start) found.push({ inline: { text: input.slice(start, at), ...style }, from: start, more });
        found.push({ inline: { text: NOTE_MARK, note: input.slice(at + 2, end - 1) }, from: at, to: end });
        start = end;
        more = false;
        at = end - 1;
        continue;
      }
      if (!isEscape(input, at)) continue;
      if (at > start) {
        found.push({ inline: { text: input.slice(start, at), ...style }, from: start, more });
        more = true;
      }
      start = at + 1;
      at += 1;
    }
    if (to > start) found.push({ inline: { text: input.slice(start, to), ...style }, from: start, more });
  };
  /** Underlines and strikethroughs can have bold and italics in them. Inside those, an asterisk is only an asterisk. */
  const scan = (from: number, to: number, style: Omit<Inline, "text">, stars: boolean) => {
    let plainFrom = from;
    let index = from;
    const styled = (open: string, close: string, more: Omit<Inline, "text">): boolean => {
      const start = index + open.length;
      const end = markAt(input, close, start);
      // Marks around nothing are just symbols.
      if (end <= start || end + close.length > to) return false;
      // Tildes hug the words they strike out, so "Hiii~~ byeee~~" is left alone.
      if (more.strike && (/\s/.test(input[start]) || /\s/.test(input[end - 1]))) return false;
      push(plainFrom, index, style);
      scan(start, end, { ...style, ...more }, stars && open[0] !== "*");
      index = end + close.length;
      plainFrom = index;
      return true;
    };
    while (index < to) {
      if (!isMark(input.charCodeAt(index))) {
        index += 1;
        continue;
      }
      const note = noteSpan(input, index);
      if (note) {
        index = note;
        continue;
      }
      if (isEscape(input, index)) {
        index += 2;
        continue;
      }
      if (stars && input.startsWith("***", index) && styled("***", "***", { bold: true, italic: true })) continue;
      if (stars && input.startsWith("**", index) && styled("**", "**", { bold: true })) continue;
      if (stars && input[index] === "*" && styled("*", "*", { italic: true })) continue;
      if (input.startsWith("~~", index) && styled("~~", "~~", { strike: true })) continue;
      if (input.startsWith("<u>", index) && styled("<u>", "</u>", { underline: true })) continue;
      index += 1;
    }
    push(plainFrom, to, style);
  };
  scan(0, input.length, {}, true);
  return found;
}

export function parseInlines(input: string): Inline[] {
  const out: Inline[] = [];
  for (const { inline, more } of scanInlines(input)) {
    if (more) out[out.length - 1].text += inline.text;
    else out.push(inline);
  }
  return out;
}

/** The words themselves, without their styles. */
export function inlinesText(inlines: Inline[]): string {
  return inlines.map((inline) => inline.text).join("");
}

/**
 * One paragraph of Markdown as the reader sees it, with a way back: where each
 * character of the plain text is in the Markdown.
 */
export function plainText(source: string): { text: string; sourceAt: (offset: number) => number } {
  if (isSceneMarker(source) || readPicture(source)) return { text: "", sourceAt: () => 0 };
  return plainFrom(source, source.length - source.trimStart().replace(LEAD, "").length);
}
/** The same for the words of one cell, where nothing at the start means anything. */
export const plainCell = (source: string) => plainFrom(source, 0);

function plainFrom(source: string, lead: number): { text: string; sourceAt: (offset: number) => number } {
  const parts = scanInlines(source.slice(lead));
  return {
    text: parts.map((part) => part.inline.text).join(""),
    sourceAt: (offset) => {
      let left = offset;
      for (const part of parts) {
        if (left <= part.inline.text.length) return lead + (part.to && left ? part.to : part.from + left);
        left -= part.inline.text.length;
      }
      return source.length;
    },
  };
}

export function serializeInlines(inlines: Inline[]): string {
  // Backslashes go in only where the writer's own symbols would be read as marks.
  const bare = withMarks(inlines, false);
  if (!/[*\\~]|\^\[|<\/?u>/.test(inlinesText(inlines)) || sameWords(parseInlines(bare), inlines)) return bare;
  return withMarks(inlines, true);
}

/** Runs as Markdown with every asterisk and backslash of the writer's escaped, as an import brings them in. */
export function inlinesToMarkdown(inlines: Inline[]): string {
  return withMarks(inlines, true);
}

/** The same words in the same styles, however they are split up. A line through a space is no different from none. */
function sameWords(left: Inline[], right: Inline[]): boolean {
  const runs = (inlines: Inline[]) => {
    const out: [string, string][] = [];
    for (const { text, bold, italic, underline, strike, note } of inlines) {
      if (note !== undefined) {
        out.push(["note", note]);
        continue;
      }
      const base = `${bold ? "b" : ""}${italic ? "i" : ""}${underline ? "u" : ""}`;
      for (const part of strike ? text.split(/(\s+)/) : [text]) {
        const style = strike && part.trim() ? `${base}s` : base;
        const last = out[out.length - 1];
        if (last?.[0] === style) last[1] += part;
        else if (part) out.push([style, part]);
      }
    }
    return JSON.stringify(out);
  };
  return runs(left) === runs(right);
}

/** Runs side by side that share an underline or a strikethrough, so one pair of marks goes around them all. A footnote stays with the words before it. */
function stretches(inlines: Inline[], style: "underline" | "strike"): { on: boolean; runs: Inline[] }[] {
  const out: { on: boolean; runs: Inline[] }[] = [];
  for (const inline of inlines) {
    const last = out[out.length - 1];
    if (last && (inline.note !== undefined || last.on === !!inline[style])) last.runs.push(inline);
    else out.push({ on: !!inline[style], runs: [inline] });
  }
  return out;
}

function withMarks(inlines: Inline[], escape: boolean): string {
  const words = (inline: Inline) => {
    if (inline.note !== undefined) return writeNote(inline.note);
    const text = escape ? escapeText(inline.text) : inline.text;
    if (inline.bold && inline.italic) return `***${text}***`;
    if (inline.bold) return `**${text}**`;
    if (inline.italic) return `*${text}*`;
    return text;
  };
  const underlined = (runs: Inline[]) =>
    stretches(runs, "underline")
      .map((stretch) => {
        const text = stretch.runs.map(words).join("");
        return stretch.on && text ? `<u>${text}</u>` : text;
      })
      .join("");
  const struck = stretches(inlines, "strike");
  return struck
    .map(({ on, runs }, index) => {
      let text = underlined(runs);
      // A tilde of the writer's own right before ours.
      if (escape && (on || struck[index + 1]?.on)) text = text.replace(/~$/, "\\~");
      if (!on || !text.trim()) return text;
      const [, before, inner, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
      return `${before}~~${inner}~~${after}`;
    })
    .join("");
}

/** Between stanzas: a line of poetry with nothing on it. */
const GAP = "|";

export function parseProse(markdown: string): ProseBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ProseBlock[] = [];
  let paragraph: string[] = [];
  let gap = false;
  const fenced = fencedLines(lines);
  const tables = tableLines(lines, fenced);
  let opened = false;
  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    if (!text) return;
    if (isSceneMarker(text)) blocks.push({ type: "scene" });
    else blocks.push({ type: "paragraph", inlines: parseInlines(text) });
  };
  for (const [at, line] of lines.entries()) {
    const trimmed = line.trim();
    const box = fenced[at];
    if (!trimmed || box?.edge) {
      flush();
      if (box) opened ||= !!box.edge;
      continue;
    }
    const row = tables[at];
    if (row) {
      flush();
      gap = false;
      const first = startsTable(tables, at);
      row.cells.forEach(({ from, to }, index) => {
        if (row.bare) return;
        blocks.push({
          type: "cell",
          inlines: parseInlines(line.slice(from, to)),
          ...(first && !index ? { table: true as const } : {}),
          ...(index ? {} : { row: true as const }),
          ...(row.head ? { head: true as const } : {}),
          ...(row.aligns[index] ? { align: row.aligns[index] } : {}),
          ...(box ? { box: box.type } : {}),
          ...(box && first && !index && opened && alike(blocks.at(-1), box) ? { stanza: true as const } : {}),
        });
      });
      if (!row.bare) opened = false;
      continue;
    }
    if (box) {
      blocks.push({ type: box.type, ...messageLine(box.type, trimmed), ...(box.look ? { look: box.look } : {}), ...(opened && alike(blocks.at(-1), box) ? { stanza: true } : {}) });
      opened = false;
      continue;
    }
    if (isSceneMarker(trimmed) && paragraph.length === 0) {
      blocks.push({ type: "scene" });
      continue;
    }
    const picture = paragraph.length === 0 && readPicture(trimmed);
    if (picture) {
      blocks.push({ type: "picture", inlines: [], ...picture });
      continue;
    }
    if (trimmed.startsWith("|") && paragraph.length === 0) {
      if (trimmed === GAP) gap = true;
      else {
        const [lead, mark] = VERSE.exec(trimmed)!;
        blocks.push({ type: "verse", inlines: parseInlines(trimmed.slice(lead.length)), ...(gap && blocks.at(-1)?.type === "verse" ? { stanza: true } : {}), ...(mark ? { side: mark === "^" ? "center" : "right" } : {}) });
      }
      if (trimmed !== GAP) gap = false;
      continue;
    }
    if (trimmed.startsWith(">") && paragraph.length === 0) {
      blocks.push({ type: "quote", inlines: parseInlines(trimmed.replace(/^>\s?/, "")) });
      continue;
    }
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
}

/**
 * Where each line of a chapter's Markdown ends up in the editor: which
 * top-level block, and how many characters into that block's text the line
 * starts. Mirrors parseProse exactly. Lines that make no text (blank lines,
 * scene breaks) map to null.
 */
export function lineBlocks(markdown: string): ({ block: number; offset: number; /** In a table, where each cell is in the line. */ cells?: Span[] } | null)[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: ReturnType<typeof lineBlocks> = [];
  let block = 0;
  let inParagraph = false;
  let offset = 0;
  const fenced = fencedLines(lines);
  const tables = tableLines(lines, fenced);
  for (const [at, line] of lines.entries()) {
    const trimmed = line.trim();
    const row = tables[at];
    if (row) {
      if (inParagraph) block += 1;
      inParagraph = false;
      offset = 0;
      out.push(row.bare ? null : { block, offset: 0, cells: row.cells });
      if (!row.bare) block += row.cells.length;
      continue;
    }
    if (!trimmed || fenced[at]?.edge) {
      if (inParagraph) block += 1;
      inParagraph = false;
      offset = 0;
      out.push(null);
      continue;
    }
    if (fenced[at]) {
      const lead = fenced[at]!.type === "text" ? (MESSAGE.exec(trimmed)?.[0].length ?? 0) : 0;
      out.push({ block, offset: -(line.length - line.trimStart().length) - lead });
      block += 1;
      continue;
    }
    if (!inParagraph && (isSceneMarker(trimmed) || readPicture(trimmed))) {
      out.push(null);
      block += 1;
      continue;
    }
    if (!inParagraph && trimmed === GAP) {
      out.push(null);
      continue;
    }
    if (!inParagraph && /^[>|]/.test(trimmed)) {
      out.push({ block, offset: -(line.trimEnd().length - trimmed.replace(LEAD, "").length) });
      block += 1;
      continue;
    }
    // Leading spaces are trimmed away, so columns shift by that much.
    out.push({ block, offset: offset - (line.length - line.trimStart().length) });
    offset += trimmed.length + 1;
    inParagraph = true;
  }
  return out;
}

/** Where each block of parseProse is in the Markdown it came from. The gaps between stanzas and the edges of boxes are not blocks, but can be asked for. */
export function blockSpans(markdown: string, gaps = false): (Span & { cell?: true })[] {
  const spans: (Span & { cell?: true })[] = [];
  let open = false;
  let at = 0;
  const lines = markdown.split("\n");
  const fenced = fencedLines(lines);
  const tables = tableLines(lines, fenced);
  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    const start = at;
    const from = at + (line.length - line.trimStart().length);
    const to = from + trimmed.length;
    at += line.length + 1;
    const row = tables[index];
    if (!trimmed) open = false;
    else if (row) {
      open = false;
      if (gaps) spans.push({ from, to });
      else if (!row.bare) spans.push(...row.cells.map((cell) => ({ from: start + cell.from, to: start + cell.to, cell: true as const })));
    } else if (fenced[index]) {
      open = false;
      if (gaps || !fenced[index].edge) spans.push({ from, to });
    }
    else if (!open && !gaps && trimmed === GAP) continue;
    else if (open) spans[spans.length - 1].to = to;
    else {
      spans.push({ from, to });
      // A scene break, a picture, a quoted line and a line of poetry stand on their own.
      open = !isSceneMarker(trimmed) && !readPicture(trimmed) && !/^[>|]/.test(trimmed);
    }
  }
  return spans;
}

/** What only looks like a mark at the start of a line is saved as the writer's own. */
const asTyped = (text: string) => (isSceneMarker(text) || /^\s*(?:[>|]|<\s|:::)/.test(text) ? `\\${text.trimStart()}` : text);
const SIDE_MARKS: Record<string, string> = { left: "> ", right: "< " };
/** One line of a box, without the marks around it. */
export const boxLine = ({ inlines, side = "" }: { inlines: Inline[]; side?: string }): string => `${SIDE_MARKS[side] ?? ""}${asTyped(serializeInlines(inlines))}`;

/** One block that isn't a table's, or the words of a cell, in place of what its block had before. */
export const blockMarkdown = (block: ProseBlock): string => (isCell(block) ? cellLine(block.inlines) : isBox(block.type) ? boxLine(block as { inlines: Inline[] }) : serializeProse([block]).replace(/^>\s+/, "> "));

export function serializeProse(blocks: ProseBlock[]): string {
  return blocks
    .flatMap((block, index) => {
      if (block.type === "scene") return "---";
      if (block.type === "picture") return writePicture(block);
      if (isCell(block)) {
        const rows = tableAt(blocks, index);
        if (!rows) return [];
        if (!block.box) return tableText(blocks, rows);
        const [above, below] = [blocks[index - 1], blocks[rows.at(-1)!.at(-1)! + 1]];
        const starts = !alike(above, block) || !!block.stanza;
        const ends = !alike(below, block) || !!(below as { stanza?: true }).stanza;
        return `${starts ? `:::${block.box}\n\n` : ""}${tableText(blocks, rows)}${ends ? "\n\n:::" : ""}`;
      }
      if (isBox(block.type)) {
        const [above, below] = [blocks[index - 1], blocks[index + 1]];
        const starts = !alike(above, block) || !!(block as { stanza?: true }).stanza;
        const ends = !alike(below, block) || !!(below as { stanza?: true }).stanza;
        return `${starts ? `:::${boxName(block as BoxDesign)}\n\n` : ""}${boxLine(block as { inlines: Inline[] })}${ends ? "\n\n:::" : ""}`;
      }
      if (block.type === "verse") return `${block.stanza && blocks[index - 1]?.type === "verse" ? `${GAP}\n\n` : ""}|${block.side === "center" ? "^" : block.side === "right" ? ">" : ""} ${serializeInlines(block.inlines)}`;
      if (block.type === "quote") return `> ${serializeInlines(block.inlines)}`;
      return asTyped(serializeInlines(block.inlines));
    })
    .join("\n\n")
    .trim();
}

export function wordCount(markdown: string): number {
  let count = 0;
  for (const block of parseProse(markdown)) {
    if (block.type === "scene") continue;
    let inWord = false;
    for (const { text } of block.inlines) {
      for (let at = 0; at < text.length; at += 1) {
        const code = text.charCodeAt(at);
        if (code === 0x2060) continue;
        // Written without spaces, so each character is counted, as their publishers do.
        if (code >= 0x3040 && (code <= 0x30ff || (code >= 0x3400 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xd840 && code <= 0xd87f))) {
          count += 1;
          inWord = false;
          continue;
        }
        // Their marks are no words.
        if ((code >= 0x3000 && code <= 0x303f) || (code >= 0xff00 && code <= 0xff0f) || (code >= 0xff1a && code <= 0xff20)) {
          inWord = false;
          continue;
        }
        // The second half of a character counted above.
        if (code >= 0xdc00 && code <= 0xdfff && !inWord) continue;
        const space = code === 32 || (code < 33 ? code >= 9 && code <= 13 : code >= 0xa0 && /\s/.test(text[at]));
        if (!space && !inWord) count += 1;
        inWord = !space;
      }
    }
  }
  return count;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * @param dropCap The class for a span around the first letter or digit, if it should stand out.
 * @param mark What to put where a footnote is. Without it, footnotes are left out.
 */
export function inlinesToHtml(inlines: Inline[], dropCap: string | false = false, mark?: (note: string) => string): string {
  const inlineHtml = (inline: Inline) => (inline.note === undefined ? marked(inline.text, inline) : (mark?.(inline.note) ?? ""));
  if (!dropCap) return inlines.map(inlineHtml).join("");
  let dropped = false;
  return inlines
    .map((inline) => {
      if (dropped) return inlineHtml(inline);
      const found = /[\p{L}\p{N}]/u.exec(inline.text);
      if (!found) return inlineHtml(inline);
      dropped = true;
      const end = found.index + found[0].length;
      // A quote mark opening a line of speech stays with the big letter, as it does in print.
      return `<span class="${dropCap}">${marked(inline.text.slice(0, end), inline)}</span>${marked(inline.text.slice(end), inline)}`;
    })
    .join("");
}

function marked(text: string, inline: Inline): string {
  if (!text) return "";
  const escaped = escapeHtml(text);
  let html = inline.italic ? `<em>${escaped}</em>` : escaped;
  if (inline.bold) html = `<strong>${html}</strong>`;
  if (inline.underline) html = `<u>${html}</u>`;
  return inline.strike ? `<s>${html}</s>` : html;
}

export type EditorDoc = {
  type: "doc";
  content: EditorNode[];
};

export type EditorNode = {
  type: string;
  content?: EditorNode[];
  text?: string;
  marks?: { type: string }[];
  /** On a stanza read from Show Markdown: it goes on from the line above. */
  attrs?: { /** On a cell of a table. */ align?: CellAlign | null; joined?: boolean; /** On a footnote: its words. */ text?: string; /** On a box. */ kind?: BoxType; look?: BoxLook | null; /** On a line of poetry or a message. */ side?: Side | null } & { /** On a picture. */ [key in keyof Picture]?: Picture[key] | null };
};

const pictureOf = ({ src, alt, place, width, ratio, own, apart, scenes }: NonNullable<EditorNode["attrs"]>): Picture | null =>
  src ? { src, ...(alt ? { alt } : {}), place: isPlace(place) ? place : "center", width: pictureWidth(width ?? 100), ratio: ratio || 1.5, ...(own ? { own: true as const } : {}), ...(apart ? { apart: true as const } : {}), ...(scenes ? { scenes: true as const } : {}) } : null;

export function proseToDoc(markdown: string): EditorDoc {
  const blocks = parseProse(markdown);
  if (blocks.length === 0) return { type: "doc", content: [{ type: "paragraph" }] };
  const content: EditorNode[] = [];
  blocks.forEach((block, index) => {
    if (block.type === "scene") return content.push({ type: "horizontalRule" });
    if (block.type === "picture") {
      const { type, inlines: _none, ...attrs } = block;
      return content.push({ type, attrs });
    }
    if (isCell(block)) {
      const rows = tableAt(blocks, index);
      if (!rows) return 0;
      const table = tableNode(blocks, rows);
      if (!block.box) return content.push(table);
      if (!block.stanza && alike(blocks[index - 1], block)) return content[content.length - 1].content!.push(table);
      return content.push({ type: "box", attrs: { kind: block.box }, content: [table] });
    }
    const side = "side" in block ? block.side : undefined;
    const paragraph: EditorNode = { type: "paragraph", ...(side ? { attrs: { side } } : {}), content: inlinesToNodes(block.inlines) };
    if (block.type === "quote") return content.push({ type: "blockquote", content: [paragraph] });
    if (isBox(block.type)) {
      if (!("stanza" in block) && alike(blocks[index - 1], block)) return content[content.length - 1].content!.push(paragraph);
      return content.push({ type: "box", attrs: { kind: block.type, ...("look" in block && block.look ? { look: block.look } : {}) }, content: [paragraph] });
    }
    if (block.type !== "verse") return content.push(paragraph);
    // The lines of a stanza share one block.
    if (!block.stanza && blocks[index - 1]?.type === "verse") return content[content.length - 1].content!.push(paragraph);
    return content.push({ type: "verse", content: [paragraph] });
  });
  return { type: "doc", content };
}

const tableNode = (blocks: ProseBlock[], rows: number[][]): EditorNode => ({
  type: "table",
  content: rows.map((row) => ({
    type: "tableRow",
    content: row.map((at) => {
      const { head, align, inlines } = blocks[at] as Cell;
      return { type: head ? "tableHeader" : "tableCell", ...(align ? { attrs: { align } } : {}), content: [{ type: "paragraph", content: inlinesToNodes(inlines) }] };
    }),
  })),
});

/** The cells of a table on the page. A row of headings that are all empty is left out, as it is when it is read back. */
function cellsOf(table: EditorNode, box?: BoxType): Cell[] {
  const rows = (table.content ?? []).map((row) => (row.content ?? []).map((cell) => ({ cell, inlines: trimmedInlines((cell.content ?? []).flatMap((line) => nodesToInlines(line.content ?? []))) })));
  const headed = !!rows[0]?.length && rows[0].every(({ cell }) => cell.type === "tableHeader");
  const named = headed && rows[0].some(({ inlines }) => inlines.length > 0);
  return rows.slice(headed && !named ? 1 : 0).flatMap((row, at) =>
    row.map(({ cell, inlines }, index): Cell => ({
      type: "cell",
      inlines,
      ...(at || index || table.attrs?.joined ? {} : { table: true as const }),
      ...(index ? {} : { row: true as const }),
      ...(named && !at ? { head: true as const } : {}),
      ...(cell.attrs?.align === "center" || cell.attrs?.align === "right" ? { align: cell.attrs.align } : {}),
      ...(box ? { box } : {}),
    })),
  );
}

/** Without the spaces at its ends, which a cell can't keep. */
function trimmedInlines(inlines: Inline[]): Inline[] {
  const out = inlines.filter((inline) => inline.text).map((inline) => ({ ...inline }));
  while (out.length && !(out[0].text = out[0].text.trimStart())) out.shift();
  while (out.length && !(out[out.length - 1].text = out[out.length - 1].text.trimEnd())) out.pop();
  return out;
}

export function docToProse(doc: EditorDoc): string {
  const blocks: ProseBlock[] = [];
  const stanza = (node: EditorNode, type: "verse" | BoxType = "verse", look?: BoxLook | null) => {
    let first = !node.attrs?.joined;
    for (const line of node.content ?? []) {
      if (line.type === "table") {
        // A conversation has only messages in it, so a table there stands on its own.
        const cells = cellsOf(line, type === "verse" || type === "text" ? undefined : type);
        if (cells[0]?.box && first && alike(blocks.at(-1), cells[0])) cells[0].stanza = true;
        blocks.push(...cells);
        first = type === "text";
        continue;
      }
      const inlines = nodesToInlines(line.content ?? []);
      if (!inlines.some((inline) => inline.text.trim())) continue;
      const side = line.attrs?.side;
      const placed = side && side !== (type === "verse" ? "left" : "center") && (type === "verse" || type === "text");
      blocks.push({ type, inlines, ...(placed ? { side } : {}), ...(look ? { look } : {}), ...(first && alike(blocks.at(-1), { type, look: look ?? undefined }) ? { stanza: true } : {}) } as ProseBlock);
      first = false;
    }
  };
  for (const node of doc.content ?? []) {
    if (node.type === "verse") {
      stanza(node);
      continue;
    }
    if (node.type === "box") {
      stanza(node, node.attrs?.kind ?? "letter", node.attrs?.look);
      continue;
    }
    if (node.type === "table") {
      blocks.push(...cellsOf(node));
      continue;
    }
    if (node.type === "picture") {
      const picture = pictureOf(node.attrs ?? {});
      if (picture) blocks.push({ type: "picture", inlines: [], ...picture });
      continue;
    }
    if (node.type === "horizontalRule") {
      blocks.push({ type: "scene" });
      continue;
    }
    if (node.type === "blockquote") {
      for (const child of node.content ?? []) {
        if (child.type === "verse") {
          stanza(child);
          continue;
        }
        const inlines = nodesToInlines(child.content ?? []);
        if (inlines.length) blocks.push({ type: "quote", inlines });
      }
      continue;
    }
    if (node.type === "paragraph") {
      const inlines = nodesToInlines(node.content ?? []);
      if (inlines.length === 0) continue;
      blocks.push({ type: "paragraph", inlines });
    }
  }
  return serializeProse(blocks);
}

/** The chapter for Show Markdown: every paragraph is the Markdown itself, asterisks and all. */
export function sourceToDoc(markdown: string): EditorDoc {
  const content = blockSpans(markdown, true).map(({ from, to }) => ({
    type: "paragraph",
    content: [{ type: "text", text: markdown.slice(from, to).replace(/\s*\n\s*/g, " ") }],
  }));
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

export function docToSource(doc: EditorDoc): string {
  const lines = (doc.content ?? []).map((node) => (node.content ?? []).map((part) => (part.type === "hardBreak" ? " " : (part.text ?? ""))).join("").trim()).filter(Boolean);
  const tables = tableLines(lines);
  return lines.map((line, at) => `${at ? (tables[at] && !tables[at].start ? "\n" : "\n\n") : ""}${line}`).join("");
}

/** A Show Markdown page with its marks and scene breaks read, paragraph for paragraph. */
export function readSource(doc: EditorDoc): EditorDoc {
  let poem = false;
  let joins = false;
  const texts = (doc.content ?? []).map((node) => docToSource({ type: "doc", content: [node] }));
  const fenced = fencedLines(texts);
  const tables = tableLines(texts, fenced);
  const content = texts.map((text, index): EditorNode => {
    const box = fenced[index];
    const row = tables[index];
    if (row) {
      poem = false;
      if (row.bare) return { type: "paragraph" };
      const cells = row.cells.map(({ from, to }, at): EditorNode => ({ type: row.head ? "tableHeader" : "tableCell", ...(row.aligns[at] ? { attrs: { align: row.aligns[at] } } : {}), content: [{ type: "paragraph", content: inlinesToNodes(parseInlines(text.slice(from, to))) }] }));
      const table: EditorNode = { type: "table", ...(startsTable(tables, index) ? {} : { attrs: { joined: true } }), content: [{ type: "tableRow", content: cells }] };
      if (!box) return table;
      const inside = { kind: box.type, ...(joins ? { joined: true } : {}) };
      joins = true;
      return { type: "box", attrs: inside, content: [table] };
    }
    if (box) {
      poem = false;
      const inside = !box.edge && !!text;
      const attrs = { kind: box.type, ...(box.look ? { look: box.look } : {}), ...(joins && inside ? { joined: true } : {}) };
      if (text) joins = inside;
      const { side, inlines } = messageLine(box.type, text);
      return inside ? { type: "box", attrs, content: [{ type: "paragraph", ...(side ? { attrs: { side } } : {}), content: inlinesToNodes(inlines) }] } : { type: "paragraph" };
    }
    const read = proseToDoc(text).content[0];
    const joined = poem && read.type === "verse";
    if (text) poem = read.type === "verse";
    return joined ? { ...read, attrs: { joined } } : read;
  });
  return { type: "doc", content };
}

function inlinesToNodes(inlines: Inline[]): EditorNode[] {
  return inlines
    .filter((inline) => inline.text.length > 0)
    .map((inline) => {
      const picture = inline.note === undefined ? null : readPicture(inline.note);
      if (picture) return { type: "inset", attrs: picture };
      if (inline.note !== undefined) return { type: "footnote", attrs: { text: inline.note } };
      const marks: { type: string }[] = [];
      if (inline.bold) marks.push({ type: "bold" });
      if (inline.italic) marks.push({ type: "italic" });
      if (inline.underline) marks.push({ type: "underline" });
      if (inline.strike) marks.push({ type: "strike" });
      return marks.length ? { type: "text", text: inline.text, marks } : { type: "text", text: inline.text };
    });
}

function nodesToInlines(nodes: EditorNode[]): Inline[] {
  return nodes
    .filter((node) => node.type === "hardBreak" || node.type === "footnote" || (node.type === "inset" && node.attrs?.src) || (node.type === "text" && node.text))
    .map((node) => node.type === "inset" ? { text: NOTE_MARK, note: writePicture(pictureOf(node.attrs!)!) } : node.type === "footnote" ? { text: NOTE_MARK, note: node.attrs?.text ?? "" } : ({
      // Chapters are saved one paragraph to a line, so a line break inside one becomes a space.
      text: node.type === "hardBreak" ? " " : (node.text ?? ""),
      bold: node.marks?.some((mark) => mark.type === "bold") || undefined,
      italic: node.marks?.some((mark) => mark.type === "italic") || undefined,
      underline: node.marks?.some((mark) => mark.type === "underline") || undefined,
      strike: node.marks?.some((mark) => mark.type === "strike") || undefined,
    }));
}
