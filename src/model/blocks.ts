import { NOTE_REF, decodeEntities, isBreak, noteRef, paragraphMarkdown, readInlines, tidyInlines } from "./importInlines";
import { readRtf } from "./importRtf";
import { BOX_DESIGNS, NOTE_MARK, boxName, boxOfWord, boxWord, cellLine, fencedLines, inlinesText, inlinesToMarkdown, tableLines, writeTable, type BoxDesign, type Inline } from "./markdown";

export type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; markdown: string }
  | { type: "scene" };

const NUMBER_WORD =
  "(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|and)";
const CHAPTER_LEAD = new RegExp(
  `^(?:(?:chapter|part|book|section|ch)\\.?\\s+(?:\\d+|[ivxlcdm]+|${NUMBER_WORD}(?:[- ]${NUMBER_WORD})*)|(?:prologue|epilogue|preface|afterword|foreword|introduction))\\b`,
  "i",
);

export function chapterBreak(raw: string): { title: string; body: string } | null {
  const text = raw
    .replace(/[*_`\\]/g, "")
    .replace(/^[“"']|[”"']$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const match = CHAPTER_LEAD.exec(text);
  if (!match) return null;
  const after = text.slice(match[0].length);
  const separated = after.length === 0 || /^\s*[:.\u2013\u2014\-–—]/.test(after);
  const rest = after.replace(/^\s*[:.\u2013\u2014\-–—]+\s*/, "").trim();
  if (!rest) return { title: text, body: "" };
  if (!separated) {
    if (rest.split(/\s+/).length <= 6 && !/[.?!]/.test(rest) && text.length <= 80) {
      return { title: text, body: "" };
    }
    return null;
  }
  if (rest.length <= 60 && !/[.?!]/.test(rest)) return { title: text, body: "" };
  return { title: match[0].trim(), body: rest };
}

const words = (inlines: Inline[]) => inlinesText(inlines).replace(/\s+/g, " ").trim();

/** A paragraph, unless it is a scene break or a chapter's title that was never made a heading. */
function pushProse(blocks: Block[], inlines: Inline[], lean = false): void {
  const tidy = tidyInlines(inlines);
  const text = words(tidy);
  if (!text) return;
  if (isBreak(text)) {
    blocks.push({ type: "scene" });
    return;
  }
  const chapter = chapterBreak(text);
  if (!chapter) {
    blocks.push({ type: "paragraph", markdown: paragraphMarkdown(tidy, lean) });
    return;
  }
  blocks.push({ type: "heading", level: 1, text: chapter.title });
  if (chapter.body) blocks.push({ type: "paragraph", markdown: chapter.body });
}

/** A line of a quotation. One in italics from end to end only had its style's look, which quotations have here anyway. */
function quotation(inlines: Inline[]): string {
  const styled = inlines.every((inline) => inline.italic || !inline.text.trim());
  return `> ${paragraphMarkdown(styled ? inlines.map(({ italic: _, ...inline }) => inline) : inlines).replace(/^\\(?=[>|])/, "")}`;
}

/** Puts each footnote where the text mentions it. One on a heading goes to the paragraph after it, and one mentioned nowhere to the end. */
function placeNotes(blocks: Block[], notes: Map<string, Inline[]>): Block[] {
  const left = new Set(notes.keys());
  const written = (label: string) => {
    left.delete(label);
    return inlinesToMarkdown([{ text: NOTE_MARK, note: inlinesToMarkdown(tidyInlines((notes.get(label) ?? []).map((inline) => ({ ...inline, text: inline.text.replace(NOTE_REF, "") })))) }]);
  };
  let waiting: string[] = [];
  const out = blocks.map((block): Block => {
    if (block.type === "scene") return block;
    if (block.type === "heading") {
      const text = block.text.replace(NOTE_REF, (_, label: string) => {
        if (notes.has(label)) waiting.push(label);
        return "";
      });
      return { ...block, text: text.replace(/\s+/g, " ").trim() };
    }
    let markdown = block.markdown.replace(NOTE_REF, (_, label: string) => (notes.has(label) ? written(label) : `[${label}]`));
    if (waiting.length && markdown !== "|") {
      markdown += waiting.map(written).join("");
      waiting = [];
    }
    return { ...block, markdown };
  });
  if (left.size) {
    const rest = [...left].map(written).join("");
    const last = out[out.length - 1];
    if (last?.type === "paragraph") last.markdown += rest;
    else out.push({ type: "paragraph", markdown: rest });
  }
  return out;
}

const HEADING = /^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?(?:\s*\{[#.][^}]*\})?\s*$/;
const LIST = /^\s*(?:([-+*•])|(\d{1,9})([.)]))\s+(\S.*)$/;
const RULED = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const COLUMNS = /^-{2,}(\s+-{2,})+$/;
const HTML_BREAK = /<br\s*\/?>/gi;

/** Whether every line is a paragraph: long lines, and never a blank one between two of them. */
function lineByLine(lines: string[]): boolean {
  let long = false;
  let side = 0;
  for (let at = 0; at < lines.length; at += 1) {
    const [here, next] = [lines[at].trim(), lines[at + 1]?.trim() ?? ""];
    if (here.length > 100) long = true;
    if (here && next && !/^[>|#]/.test(here)) side += 1;
    const after = lines[at + 2]?.trim() ?? "";
    const prose = (line: string) => line && !/^[>|#]/.test(line) && !isBreak(line) && !chapterBreak(line);
    if (prose(here) && !next && prose(after)) return false;
  }
  return long && side > 0;
}

export function blocksFromMarkdown(source: string): Block[] {
  let text = source.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  // What a notes app keeps at the top of a file: its date, tags and so on.
  const front = /^---\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
  if (front && front[1].split("\n").every((line) => /^(\s*$|[\w -]+:|\s+\S|- |#)/.test(line)) && /^[\w -]+:/m.test(front[1])) text = text.slice(front[0].length);
  text = text.replace(/<!--[\s\S]*?-->/g, "");
  const links = new Set<string>();
  const notes = new Map<string, Inline[]>();
  const lines: string[] = [];
  let note: { label: string; text: string } | null = null;
  const endNote = () => {
    if (note) notes.set(note.label, readInlines(note.text));
    note = null;
  };
  let fence = "";
  for (const line of text.split("\n")) {
    if (/^ {0,3}(```|~~~)/.test(line)) fence = fence ? "" : line;
    const began = fence ? null : /^ {0,3}\[\^([^\]\s]+)\]:\s*(.*)$/.exec(line);
    if (began) {
      endNote();
      note = { label: began[1], text: began[2] };
      continue;
    }
    if (note) {
      // A note goes on for as long as its lines are set in, or until a blank one.
      if (/^(\t| {2,})\S/.test(line) || (line.trim() && lines[lines.length - 1] !== undefined && !/^[#>|]/.test(line) && note.text)) {
        note.text += ` ${line.trim()}`;
        continue;
      }
      if (!line.trim()) {
        lines.push("");
        continue;
      }
      endNote();
    }
    const link = fence ? null : /^ {0,3}\[([^\]^][^\]]*)\]:\s*\S+(\s+["'(].*["')])?\s*$/.exec(line);
    if (link) links.add(link[1].toLowerCase());
    else lines.push(line);
  }
  endNote();
  return placeNotes(markdownBlocks(lines, links, false), notes);
}

function markdownBlocks(lines: string[], links: Set<string>, quoted: boolean): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list = false;
  /** Inside a table drawn with dashes, where each line is a row. */
  let columns = false;
  const eachLine = !quoted && lineByLine(lines);
  const fenced = quoted ? [] : fencedLines(lines);
  const read = (text: string) => readInlines(text, { links });
  /** A table that starts on this line. Says how many lines it took. */
  const pushTable = (at: number): number => {
    const end = lines.findIndex((line, index) => index > at && (!line.includes("|") || !!fenced[index]?.edge));
    // Other apps leave the outer bars off, and need only one dash.
    const own = lines.slice(at, end < 0 ? undefined : end).map((line, index) => `|${line.trim().replace(/^\||(?<!\\)\|$/g, "")}|`.replace(/-+/g, (dashes) => (index === 1 ? "---" : dashes)));
    const rows = tableLines(own);
    const stop = rows.findIndex((row, index) => !row || (index > 0 && row.start));
    const mine = rows.slice(0, stop < 0 ? undefined : stop);
    if ((mine[0]?.cells.length ?? 0) < 2) return 0;
    const text = (row: number) => mine[row]!.cells.map(({ from, to }) => cellLine(tidyInlines(read(own[row].slice(from, to)))));
    blocks.push({ type: "paragraph", markdown: writeTable(mine.flatMap((_, row) => (row === 1 ? [] : [text(row)])), mine[0]!.aligns) });
    return mine.length;
  };
  const push = (inlines: Inline[]) => {
    if (!quoted) return pushProse(blocks, inlines, true);
    const tidy = tidyInlines(inlines);
    if (isBreak(words(tidy))) blocks.push({ type: "scene" });
    else if (tidy.length) blocks.push({ type: "paragraph", markdown: paragraphMarkdown(tidy, true) });
  };
  const flush = () => {
    if (paragraph.length) push(read(paragraph.join(" ")));
    paragraph = [];
    list = false;
  };
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at];
    const trimmed = line.trim();
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence && !isBreak(trimmed.replace(/`/g, ""))) {
      const end = lines.findIndex((other, index) => index > at && other.trim().startsWith(fence[1]));
      if (end > 0) {
        flush();
        for (const code of lines.slice(at + 1, end)) if (code.trim()) push([{ text: code }]);
        at = end;
        continue;
      }
    }
    const box = fenced[at];
    if (box) {
      flush();
      if (box.edge) blocks.push({ type: "paragraph", markdown: trimmed === ":::" ? trimmed : `:::${boxName(box)}` });
      else if (box.type !== "text" && trimmed.includes("|") && RULED.test(lines[at + 1] ?? "") && lines[at + 1].includes("|")) {
        const taken = pushTable(at);
        if (taken) at += taken - 1;
        else blocks.push({ type: "paragraph", markdown: paragraphMarkdown(tidyInlines(read(trimmed)), true) });
      } else if (trimmed) {
        const side = box.type === "text" ? (/^[<>]\s+(?=\S)/.exec(trimmed)?.[0] ?? "") : "";
        blocks.push({ type: "paragraph", markdown: `${side && `${side[0]} `}${paragraphMarkdown(tidyInlines(read(trimmed.slice(side.length))), true)}` });
      }
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const text = words(read(heading[2]));
      if (text) blocks.push({ type: "heading", level: heading[1].length, text });
      continue;
    }
    if (!trimmed) {
      flush();
      columns = false;
      continue;
    }
    if (columns && !COLUMNS.test(trimmed)) {
      flush();
      push(read(trimmed.replace(/ {2,}/g, " — ")));
      continue;
    }
    // A line under a title makes it a heading. Under a sentence, dashes are a scene break.
    if (paragraph.length === 1 && !list && /^(=+|-{2,})$/.test(trimmed)) {
      const title = words(read(paragraph[0]));
      if (trimmed[0] === "=" || (title.length <= 80 && !/[.!?…,;:"'”’]$/.test(title))) {
        paragraph = [];
        if (title) blocks.push({ type: "heading", level: trimmed[0] === "=" ? 1 : 2, text: title });
        continue;
      }
    }
    // The lines of a table drawn with dashes.
    if (COLUMNS.test(trimmed)) {
      flush();
      columns = true;
      continue;
    }
    if (isBreak(trimmed) || /^<hr\s*\/?>$/i.test(trimmed)) {
      flush();
      blocks.push({ type: "scene" });
      continue;
    }
    if (trimmed.includes("|") && lines[at + 1]?.includes("|") && RULED.test(lines[at + 1])) {
      flush();
      const taken = quoted ? 0 : pushTable(at);
      if (taken) {
        at += taken - 1;
        continue;
      }
      for (let row = at; row < lines.length && lines[row].includes("|"); row += 1) {
        at = row;
        if (RULED.test(lines[row])) continue;
        const cells = lines[row].trim().replace(/^\||(?<!\\)\|$/g, "").split(/(?<!\\)\|/).map((cell) => tidyInlines(read(cell))).filter((cell) => cell.length);
        push(cells.flatMap((cell, index) => (index ? [{ text: " — " }, ...cell] : cell)));
      }
      continue;
    }
    if (trimmed.startsWith("|") && !paragraph.length) {
      // A line of poetry stands on its own, with the spaces that set it in.
      const [, side = "", gap, verse] = /^\|([>^](?=\s))?\s?(\s*)(.*)$/.exec(trimmed)!;
      const inlines = tidyInlines(read(verse));
      blocks.push({ type: "paragraph", markdown: inlines.length ? `|${side} ${gap}${paragraphMarkdown(inlines, true).replace(/^\\(?=[>|])/, "")}` : "|" });
      continue;
    }
    if (/^ {0,3}>/.test(line)) {
      flush();
      const inside: string[] = [];
      for (; at < lines.length && lines[at].trim(); at += 1) {
        if (!/^ {0,3}>/.test(lines[at]) && (!inside.at(-1)?.trim() || HEADING.test(lines[at]) || isBreak(lines[at]) || LIST.test(lines[at]))) break;
        inside.push(lines[at].replace(/^ {0,3}> ?/, ""));
      }
      at -= 1;
      for (const block of markdownBlocks(inside, links, true)) {
        if (block.type === "scene") blocks.push(block);
        else if (block.type === "heading") blocks.push({ type: "paragraph", markdown: `> ${paragraphMarkdown([{ text: block.text }], true)}` });
        else blocks.push({ type: "paragraph", markdown: /^[>|]/.test(block.markdown) ? block.markdown : `> ${block.markdown}` });
      }
      continue;
    }
    const item = LIST.exec(line);
    // A number starts a list in the middle of a paragraph only if it is 1: otherwise it may be a year.
    if (item && (!paragraph.length || list || item[1] || item[2] === "1")) {
      flush();
      const task = /^\[([ xX])\]\s+/.exec(item[4]);
      const mark = task ? (task[1] === " " ? "☐" : "☑") : item[2] ? `${item[2]}${item[3]}` : item[1] === "-" ? "-" : "•";
      paragraph.push(`${mark.replace(/[-.)]/, "\\$&")} ${task ? item[4].slice(task[0].length) : item[4]}`);
      list = true;
    } else {
      if (!quoted && !paragraph.length && chapterBreak(words(read(trimmed)))) {
        push(read(trimmed));
        continue;
      }
      // A first line set in starts a paragraph, as in a printed book.
      if (!list && paragraph.length && /^(\t| {4,}|[\u2003\u3000])/.test(line)) flush();
      paragraph.push(trimmed);
    }
    // Two spaces or a backslash at the end of a line, or an HTML break, keep it a line of its own.
    const last = paragraph.length - 1;
    const parts = paragraph[last].split(HTML_BREAK);
    paragraph[last] = parts[0];
    for (const part of parts.slice(1)) {
      flush();
      paragraph.push(part);
    }
    if (/\S {2,}$/.test(line) || /(?<!\\)\\$/.test(trimmed)) {
      paragraph[paragraph.length - 1] = paragraph[paragraph.length - 1].replace(/\\$/, "");
      flush();
    } else if (eachLine) flush();
  }
  flush();
  return blocks;
}

export function blocksFromPlain(source: string): Block[] {
  const lines = source.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const filled = lines.map((line) => line.trim().length).filter(Boolean);
  // Long lines are whole paragraphs. Short ones were wrapped at the width of the longest.
  const whole = filled.filter((length) => length > 100).length > filled.length * 0.1;
  const width = Math.max(0, ...filled.filter((length) => length <= 100));
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(" ");
    paragraph = [];
    const quote = /^>\s*/.exec(text);
    if (quote) blocks.push({ type: "paragraph", markdown: `> ${paragraphMarkdown(tidyInlines(readInlines(text.slice(quote[0].length).replace(/ > ?/g, " "), { plain: true })), true)}` });
    else pushProse(blocks, readInlines(text, { plain: true }), true);
  };
  lines.forEach((line, at) => {
    const trimmed = line.trim();
    const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({ type: "heading", level: heading[1].length, text: words(readInlines(heading[2], { plain: true })) });
      return;
    }
    if (!trimmed) return flush();
    // The lines of a table drawn with dashes.
    if (COLUMNS.test(trimmed)) return flush();
    if (isBreak(trimmed) || LIST.test(line) || /^(\t| {2,}|\u3000)\S/.test(line)) flush();
    paragraph.push(trimmed);
    const next = lines[at + 1]?.trim() ?? "";
    // The next word had room on this line, so the paragraph was over.
    const ended = /[.!?…]["'”’)*_]*$/.test(trimmed) && trimmed.length + 1 + next.split(/\s/)[0].length <= width - 2;
    if (whole || ended || isBreak(trimmed) || (paragraph.length === 1 && chapterBreak(trimmed))) flush();
  });
  flush();
  return blocks;
}

const closed = (block: Block | undefined) => block?.type === "paragraph" && block.markdown === ":::";

/** Reads the HTML a Word file is turned into. Nothing with words in it is left out: list items, table rows and footnotes too. */
export function blocksFromHtml(html: string): Block[] {
  const blocks: Block[] = [];
  const notes = new Map<string, Inline[]>();
  const lists: { ordered: boolean; count: number }[] = [];
  let runs: Inline[] = [];
  let kind = "p";
  let mark = "";
  let note = "";
  let bold = 0;
  let italic = 0;
  let underline = 0;
  let strike = 0;
  let row: Inline[][] | null = null;
  /** The rows of a table so far, whether the first is headings, and the box it is in. */
  let table: { rows: Inline[][][]; head: boolean; box: string } | null = null;
  let link = false;
  /** The kind of box the last paragraph was in. */
  let boxed = "";
  /** Inside the number that stands for a footnote. */
  let ref = false;
  const flush = () => {
    const raw = inlinesText(runs);
    const tidy = tidyInlines(runs);
    runs = [];
    if (!tidy.length) return;
    if (note) {
      notes.set(note, [...(notes.get(note) ?? []), ...(notes.has(note) ? [{ text: " " }] : []), ...tidy]);
      return;
    }
    if (row) {
      const cell = row[row.length - 1];
      if (cell) cell.push(...(cell.length ? [{ text: " " }] : []), ...tidy);
      const inside = /^box-(letter|system)/.exec(kind);
      if (table && inside) table.box = inside[1];
      return;
    }
    if (mark) {
      blocks.push({ type: "paragraph", markdown: paragraphMarkdown([{ text: `${mark} ` }, ...tidy]) });
      mark = "";
      return;
    }
    // A title is plain words: a heading Word made bold must not bring its asterisks along.
    if (/^h\d$/.test(kind)) blocks.push({ type: "heading", level: Number(kind[1]), text: words(tidy) });
    else if (kind === "blockquote") blocks.push({ type: "paragraph", markdown: quotation(tidy) });
    else if (kind.startsWith("box-")) {
      const [, type, ...more] = kind.split("-");
      const start = more.includes("start");
      const side = more.includes("left") ? "> " : more.includes("right") ? "< " : "";
      const look = more.filter((word) => !/^(start|left|right)$/.test(word)).join("-");
      const name = boxName({ type: type as "text", look });
      // The box above is opened again for its next line.
      if (!start && boxed === name && closed(blocks.at(-1))) blocks.pop();
      else blocks.push({ type: "paragraph", markdown: `:::${name}` });
      // The export starts a system dialogue's lines with their caret.
      if (look === "caret" && tidy[0]?.bold) tidy[0] = { ...tidy[0], text: tidy[0].text.replace(/^[<>]\s*/, "") };
      if (tidy[0] && !tidy[0].text) tidy.shift();
      if (tidy[0]) tidy[0] = { ...tidy[0], text: tidy[0].text.trimStart() };
      blocks.push({ type: "paragraph", markdown: side + paragraphMarkdown(type === "text" && tidy[0]?.bold && /:\s*$/.test(tidy[0].text) ? [{ ...tidy[0], bold: undefined }, ...tidy.slice(1)] : tidy) }, { type: "paragraph", markdown: ":::" });
      boxed = name;
      return;
    }
    else if (kind === "verse" || kind === "stanza") {
      if (kind === "stanza") blocks.push({ type: "paragraph", markdown: "|" });
      blocks.push({ type: "paragraph", markdown: `| ${" ".repeat(/^\u00a0*/.exec(raw)![0].length)}${paragraphMarkdown(tidy).replace(/^\\(?=[>|])/, "")}` });
    } else pushProse(blocks, tidy);
  };
  for (const token of html.split(/(<[^>]*>)/)) {
    const tag = /^<(\/?)\s*([a-z0-9]+)/i.exec(token);
    if (!tag) {
      const text = token.replace(/&nbsp;/g, "\u00a0");
      if (text && !link) runs.push({ text: ref ? noteRef(text.replace(/[[\]\s]/g, "")) : decodeEntities(text), ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}), ...(underline ? { underline: true } : {}), ...(strike ? { strike: true } : {}) });
      continue;
    }
    const closes = !!tag[1];
    const name = tag[2].toLowerCase();
    const step = closes ? -1 : token.endsWith("/>") ? 0 : 1;
    if (name === "strong" || name === "b") bold = Math.max(0, bold + step);
    else if (name === "em" || name === "i") italic = Math.max(0, italic + step);
    else if (name === "u" || name === "ins") underline = Math.max(0, underline + step);
    else if (name === "s" || name === "strike" || name === "del") strike = Math.max(0, strike + step);
    // The arrow that leads from a note back to its number.
    else if (name === "a") {
      link = !closes && /href="#[^"]*note-ref-/.test(token);
      ref = !closes && /id="[^"]*note-ref-/.test(token);
    }
    else if (name === "br") flush();
    else if (/^(p|h[1-6]|blockquote|div)$/.test(name)) {
      flush();
      kind = closes ? "p" : (/class="(verse|stanza|box-[a-z0-9-]+)"/.exec(token)?.[1] ?? name);
    } else if (name === "ul" || name === "ol") {
      flush();
      if (closes) lists.pop();
      else lists.push({ ordered: name === "ol", count: 0 });
    } else if (name === "li") {
      flush();
      mark = "";
      note = "";
      const list = lists[lists.length - 1];
      if (closes || !list) continue;
      list.count += 1;
      if (/id="[^"]*note-\d+"/.test(token)) note = String(list.count);
      else mark = list.ordered ? `${list.count}.` : "•";
    } else if (name === "tr") {
      flush();
      if (closes && row && table) table.rows.push(row);
      row = closes ? null : [];
    } else if (name === "table") {
      flush();
      const { rows = [], head = false, box = "" }: { rows?: Inline[][][]; head?: boolean; box?: string } = (closes && table) || {};
      table = closes ? null : { rows: [], head: false, box: "" };
      const width = Math.max(0, ...rows.map((cells) => cells.filter((cell) => cell.length).length));
      // One row, or one column, only held words in place.
      if (rows.length < 2 || width < 2) {
        for (const cells of rows.map((list) => list.filter((cell) => cell.length))) if (cells.length) pushProse(blocks, cells.flatMap((cell, at) => (at ? [{ text: " — " }, ...cell] : cell)));
        continue;
      }
      // What a heading cell has in bold is only its look.
      const plain = (cell: Inline[], at: number) => cellLine(head && !at ? cell.map(({ bold: _, ...inline }) => inline) : cell);
      const markdown = writeTable(rows.map((cells, at) => cells.map((cell) => plain(cell, at))), [], head);
      if (box && boxed === box && closed(blocks.at(-1))) blocks.pop();
      else if (box) blocks.push({ type: "paragraph", markdown: `:::${box}` });
      blocks.push({ type: "paragraph", markdown }, ...(box ? [{ type: "paragraph" as const, markdown: ":::" }] : []));
      boxed = box;
      kind = "p";
    } else if (name === "td" || name === "th") {
      flush();
      if (!closes) row?.push([]);
      if (!closes && name === "th" && table && !table.rows.length) table.head = true;
    }
  }
  flush();
  return placeNotes(blocks, notes);
}

const QUOTES = /^(intense quote|quote|quotations|block text|block quotation)/i;
function styleRules(design: BoxDesign): string[] {
  const sides = design.type === "text" ? ([undefined, "left", "right"] as const) : [undefined];
  return sides.flatMap((side) => ["", " Start"].map((start) => `p[style-name='${boxWord({ ...design, side })}${start}'] => p.box-${boxName(design).replaceAll(" ", "-")}${side ? `-${side}` : ""}${start && "-start"}:fresh`));
}
/** The styles a Word file can give a paragraph that mean more here than ordinary prose. */
export const WORD_STYLES = [
  ...["Quote", "Intense Quote", "Quotations", "Block Text", "Block Quotation"].map((name) => `p[style-name='${name}'] => blockquote:fresh`),
  "u => u",
  "p[style-name='Poetry'] => p.verse:fresh",
  "p[style-name='Verse'] => p.verse:fresh",
  "p[style-name='Poetry Stanza'] => p.stanza:fresh",
  ...BOX_DESIGNS.flatMap(styleRules),
];

export function blocksFromRtf(rtf: string): Block[] {
  const blocks: Block[] = [];
  const { lines, notes } = readRtf(rtf);
  for (const { inlines, level, style } of lines) {
    const tidy = tidyInlines(inlines);
    if (!tidy.length) continue;
    if (level) blocks.push({ type: "heading", level, text: words(tidy) });
    else if (QUOTES.test(style)) blocks.push({ type: "paragraph", markdown: quotation(tidy) });
    else pushProse(blocks, tidy);
  }
  return placeNotes(blocks, notes);
}

/** A text file's words, whichever of the usual ways it was saved. */
export function decodeText(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] && bytes[1] === 0 && bytes[3] === 0)) return new TextDecoder("utf-16le").decode(data);
  if ((bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0 && bytes[1] && bytes[2] === 0)) return new TextDecoder("utf-16be").decode(data);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}

export async function blocksFromFile(name: string, data: ArrayBuffer): Promise<Block[]> {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "docx") {
    const mammoth = await import("mammoth");
    const { default: JSZip } = await import("jszip");
    // A design that was added has a style only that file knows.
    const styles = (await JSZip.loadAsync(data).then((zip) => zip.file("word/styles.xml")?.async("string")).catch(() => "")) ?? "";
    const own = [...new Set(styles.match(/Own Message [0-9a-f]{6,}|AI Message [a-z]+/g))].flatMap((word) => styleRules(boxOfWord(word)!));
    const result = await mammoth.convertToHtml({ arrayBuffer: data }, { styleMap: [...WORD_STYLES, ...own] });
    return blocksFromHtml(result.value);
  }
  if (extension === "rtf") return blocksFromRtf(new TextDecoder("windows-1252").decode(data));
  const text = decodeText(data);
  if (extension === "md" || extension === "markdown") return blocksFromMarkdown(text);
  return blocksFromPlain(text);
}
