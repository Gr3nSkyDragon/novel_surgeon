import type { ScriptLine } from "./screenplay";

export type Inline = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  /** In a screenplay only (see model/paper). */
  underline?: boolean;
  /** A footnote, whose words are Markdown of their own. Its `text` is NOTE_MARK, so that it takes up one place in the paragraph. */
  note?: string;
};

/** Stands for a footnote in a paragraph's plain text. A character that shows as nothing, wherever that text is put. */
export const NOTE_MARK = "\u2060";
/** Plain text to show or say, without the places where footnotes are. */
export const bareText = (text: string) => text.replace(/\u2060/g, "");

export type ProseBlock =
  /** `line` is what a screenplay's line is (see model/paper). */
  | { type: "paragraph"; inlines: Inline[]; line?: Omit<ScriptLine, "text"> }
  | { type: "quote"; inlines: Inline[] }
  /** One line of a poem. `stanza` means there is a gap above it. */
  | { type: "verse"; inlines: Inline[]; stanza?: true }
  /** One line of a box: a text message, a letter, or a game's system window. `stanza` means it starts another box of the kind above it. */
  | { type: BoxType; inlines: Inline[]; stanza?: true }
  | { type: "scene" };

export type BoxType = "text" | "letter" | "system";
export const BOX_TYPES: { id: BoxType; label: string }[] = [
  { id: "text", label: "Text messages" },
  { id: "letter", label: "Letter or note" },
  { id: "system", label: "System box" },
];
export const isBox = (type: string): type is BoxType => BOX_TYPES.some((box) => box.id === type);

/** A box in Markdown opens with `:::text`, and closes with `:::`. */
const FENCE = /^:::\s*(text|letter|system)?\s*$/i;
type Fenced = { type: BoxType; /** Its first or last line, which only marks it. */ edge?: true };

/** Which lines are in a box. One that never closes, or has a scene break in it, is only words. */
export function fencedLines(lines: string[]): (Fenced | undefined)[] {
  const out: (Fenced | undefined)[] = [];
  let open = -1;
  let type: BoxType | undefined;
  for (let at = 0; at < lines.length; at += 1) {
    if (!lines[at].includes(":::") && !(type && isSceneMarker(lines[at]))) continue;
    const fence = FENCE.exec(lines[at].trim());
    if (fence?.[1]) [open, type] = [at, fence[1].toLowerCase() as BoxType];
    else if (fence && type) {
      for (let inside = open; inside <= at; inside += 1) out[inside] = { type, ...(inside === open || inside === at ? { edge: true } : {}) };
      type = undefined;
    } else if (isSceneMarker(lines[at])) type = undefined;
  }
  return out;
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
const ESCAPED = /\\([\\*>|#:\u2022^[\]-])/;
const isEscape = (input: string, at: number) => input[at] === "\\" && ESCAPED.test(input.slice(at, at + 2));

/** The characters a writer typed, saved so that they come back as typed. */
export function escapeText(text: string): string {
  return text.replace(/\\(?=[\\*>|#:\u2022^[\]-]|$)|\*|\^(?=\[)/g, "\\$&");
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
  return parseInlines(note).filter((inline) => inline.note === undefined);
}

/** A run as a comparison shows it: a footnote's own words, in brackets. */
export const shownText = (inline: Inline) => (inline.note === undefined ? inline.text : `[${inlinesText(noteInlines(inline.note))}]`);

/** Chapter Markdown with its footnotes left out, for whatever reads the story and nothing else. */
export function withoutNotes(markdown: string): string {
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
  return parseProse(markdown).flatMap((block) => (block.type === "scene" ? [] : block.inlines.flatMap((inline) => (inline.note === undefined ? [] : [inline.note]))));
}

/** The only characters that can mean something inside a paragraph: `*`, `\\` and `^`. Every other one is passed over. */
const isMark = (code: number) => code === 42 || code === 92 || code === 94;
const MARKS = /[*\\^]/;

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
  let plainFrom = 0;
  let index = 0;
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
  const styled = (mark: string, style: Omit<Inline, "text">): boolean => {
    const from = index + mark.length;
    const end = markAt(input, mark, from);
    // Marks around nothing are just asterisks.
    if (end <= from) return false;
    push(plainFrom, index, {});
    push(from, end, style);
    index = end + mark.length;
    plainFrom = index;
    return true;
  };
  while (index < input.length) {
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
    if (input.startsWith("***", index) && styled("***", { bold: true, italic: true })) continue;
    if (input.startsWith("**", index) && styled("**", { bold: true })) continue;
    if (input[index] === "*" && styled("*", { italic: true })) continue;
    index += 1;
  }
  push(plainFrom, input.length, {});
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
  if (isSceneMarker(source)) return { text: "", sourceAt: () => 0 };
  const lead = /^\s*(?:[>|]\s?)?/.exec(source)![0].length;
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
  const bare = withMarks(inlines, (text) => text);
  if (!/[*\\]|\^\[/.test(inlinesText(inlines)) || sameWords(parseInlines(bare), inlines)) return bare;
  return withMarks(inlines, escapeText);
}

/** Runs as Markdown with every asterisk and backslash of the writer's escaped, as an import brings them in. */
export function inlinesToMarkdown(inlines: Inline[]): string {
  return withMarks(inlines, escapeText);
}

/** The same words in the same styles, however they are split up. */
function sameWords(left: Inline[], right: Inline[]): boolean {
  const runs = (inlines: Inline[]) => {
    const out: [string, string][] = [];
    for (const { text, bold, italic, note } of inlines) {
      if (note !== undefined) {
        out.push(["note", note]);
        continue;
      }
      const style = `${bold ? "b" : ""}${italic ? "i" : ""}`;
      const last = out[out.length - 1];
      if (last?.[0] === style) last[1] += text;
      else if (text) out.push([style, text]);
    }
    return JSON.stringify(out);
  };
  return runs(left) === runs(right);
}

function withMarks(inlines: Inline[], write: (text: string) => string): string {
  return inlines
    .map((inline) => {
      if (inline.note !== undefined) return writeNote(inline.note);
      const text = write(inline.text);
      if (inline.bold && inline.italic) return `***${text}***`;
      if (inline.bold) return `**${text}**`;
      if (inline.italic) return `*${text}*`;
      return text;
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
    if (box) {
      blocks.push({ type: box.type, inlines: parseInlines(trimmed), ...(opened && blocks.at(-1)?.type === box.type ? { stanza: true } : {}) });
      opened = false;
      continue;
    }
    if (isSceneMarker(trimmed) && paragraph.length === 0) {
      blocks.push({ type: "scene" });
      continue;
    }
    if (trimmed.startsWith("|") && paragraph.length === 0) {
      if (trimmed === GAP) gap = true;
      else blocks.push({ type: "verse", inlines: parseInlines(trimmed.replace(/^\|\s?/, "")), ...(gap && blocks.at(-1)?.type === "verse" ? { stanza: true } : {}) });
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
export function lineBlocks(markdown: string): ({ block: number; offset: number } | null)[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: ({ block: number; offset: number } | null)[] = [];
  let block = 0;
  let inParagraph = false;
  let offset = 0;
  const fenced = fencedLines(lines);
  for (const [at, line] of lines.entries()) {
    const trimmed = line.trim();
    if (!trimmed || fenced[at]?.edge) {
      if (inParagraph) block += 1;
      inParagraph = false;
      offset = 0;
      out.push(null);
      continue;
    }
    if (fenced[at]) {
      out.push({ block, offset: -(line.length - line.trimStart().length) });
      block += 1;
      continue;
    }
    if (!inParagraph && isSceneMarker(trimmed)) {
      out.push(null);
      block += 1;
      continue;
    }
    if (!inParagraph && trimmed === GAP) {
      out.push(null);
      continue;
    }
    if (!inParagraph && /^[>|]/.test(trimmed)) {
      out.push({ block, offset: -(line.trimEnd().length - trimmed.replace(/^[>|]\s?/, "").length) });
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
export function blockSpans(markdown: string, gaps = false): { from: number; to: number }[] {
  const spans: { from: number; to: number }[] = [];
  let open = false;
  let at = 0;
  const lines = markdown.split("\n");
  const fenced = fencedLines(lines);
  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    const from = at + (line.length - line.trimStart().length);
    const to = from + trimmed.length;
    at += line.length + 1;
    if (!trimmed) open = false;
    else if (fenced[index]) {
      open = false;
      if (gaps || !fenced[index].edge) spans.push({ from, to });
    }
    else if (!open && !gaps && trimmed === GAP) continue;
    else if (open) spans[spans.length - 1].to = to;
    else {
      spans.push({ from, to });
      // A scene break, a quoted line and a line of poetry stand on their own.
      open = !isSceneMarker(trimmed) && !/^[>|]/.test(trimmed);
    }
  }
  return spans;
}

/** What only looks like a mark at the start of a line is saved as the writer's own. */
const asTyped = (text: string) => (isSceneMarker(text) || /^\s*(?:[>|]|:::)/.test(text) ? `\\${text.trimStart()}` : text);
/** One line of a box, without the marks around it. */
export const boxLine = (inlines: Inline[]): string => asTyped(serializeInlines(inlines));

export function serializeProse(blocks: ProseBlock[]): string {
  return blocks
    .map((block, index) => {
      if (block.type === "scene") return "---";
      if (isBox(block.type)) {
        const [above, below] = [blocks[index - 1], blocks[index + 1]];
        const starts = above?.type !== block.type || !!(block as { stanza?: true }).stanza;
        const ends = below?.type !== block.type || !!(below as { stanza?: true }).stanza;
        return `${starts ? `:::${block.type}\n\n` : ""}${boxLine(block.inlines)}${ends ? "\n\n:::" : ""}`;
      }
      if (block.type === "verse") return `${block.stanza && blocks[index - 1]?.type === "verse" ? `${GAP}\n\n` : ""}| ${serializeInlines(block.inlines)}`;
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
  if (inline.bold && inline.italic) return `<strong><em>${escaped}</em></strong>`;
  if (inline.bold) return `<strong>${escaped}</strong>`;
  if (inline.italic) return `<em>${escaped}</em>`;
  return escaped;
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
  attrs?: { joined?: boolean; /** On a footnote: its words. */ text?: string; /** On a box. */ kind?: BoxType };
};

export function proseToDoc(markdown: string): EditorDoc {
  const blocks = parseProse(markdown);
  if (blocks.length === 0) return { type: "doc", content: [{ type: "paragraph" }] };
  const content: EditorNode[] = [];
  blocks.forEach((block, index) => {
    if (block.type === "scene") return content.push({ type: "horizontalRule" });
    const paragraph: EditorNode = { type: "paragraph", content: inlinesToNodes(block.inlines) };
    if (block.type === "quote") return content.push({ type: "blockquote", content: [paragraph] });
    if (isBox(block.type)) {
      if (!("stanza" in block) && blocks[index - 1]?.type === block.type) return content[content.length - 1].content!.push(paragraph);
      return content.push({ type: "box", attrs: { kind: block.type }, content: [paragraph] });
    }
    if (block.type !== "verse") return content.push(paragraph);
    // The lines of a stanza share one block.
    if (!block.stanza && blocks[index - 1]?.type === "verse") return content[content.length - 1].content!.push(paragraph);
    return content.push({ type: "verse", content: [paragraph] });
  });
  return { type: "doc", content };
}

export function docToProse(doc: EditorDoc): string {
  const blocks: ProseBlock[] = [];
  const stanza = (node: EditorNode, type: "verse" | BoxType = "verse") => {
    let first = !node.attrs?.joined;
    for (const line of node.content ?? []) {
      const inlines = nodesToInlines(line.content ?? []);
      if (!inlines.some((inline) => inline.text.trim())) continue;
      blocks.push({ type, inlines, ...(first && blocks.at(-1)?.type === type ? { stanza: true } : {}) });
      first = false;
    }
  };
  for (const node of doc.content ?? []) {
    if (node.type === "verse") {
      stanza(node);
      continue;
    }
    if (node.type === "box") {
      stanza(node, node.attrs?.kind ?? "letter");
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
  return (doc.content ?? [])
    .map((node) => (node.content ?? []).map((part) => (part.type === "hardBreak" ? " " : (part.text ?? ""))).join("").trim())
    .filter(Boolean)
    .join("\n\n");
}

/** A Show Markdown page with its marks and scene breaks read, paragraph for paragraph. */
export function readSource(doc: EditorDoc): EditorDoc {
  let poem = false;
  let joins = false;
  const texts = (doc.content ?? []).map((node) => docToSource({ type: "doc", content: [node] }));
  const fenced = fencedLines(texts);
  const content = texts.map((text, index): EditorNode => {
    const box = fenced[index];
    if (box) {
      poem = false;
      const inside = !box.edge && !!text;
      const attrs = { kind: box.type, ...(joins && inside ? { joined: true } : {}) };
      if (text) joins = inside;
      return inside ? { type: "box", attrs, content: [{ type: "paragraph", content: inlinesToNodes(parseInlines(text)) }] } : { type: "paragraph" };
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
      if (inline.note !== undefined) return { type: "footnote", attrs: { text: inline.note } };
      const marks: { type: string }[] = [];
      if (inline.bold) marks.push({ type: "bold" });
      if (inline.italic) marks.push({ type: "italic" });
      return marks.length ? { type: "text", text: inline.text, marks } : { type: "text", text: inline.text };
    });
}

function nodesToInlines(nodes: EditorNode[]): Inline[] {
  return nodes
    .filter((node) => node.type === "hardBreak" || node.type === "footnote" || (node.type === "text" && node.text))
    .map((node) => node.type === "footnote" ? { text: NOTE_MARK, note: node.attrs?.text ?? "" } : ({
      // Chapters are saved one paragraph to a line, so a line break inside one becomes a space.
      text: node.type === "hardBreak" ? " " : (node.text ?? ""),
      bold: node.marks?.some((mark) => mark.type === "bold") || undefined,
      italic: node.marks?.some((mark) => mark.type === "italic") || undefined,
    }));
}
