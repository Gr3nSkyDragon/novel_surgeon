import { inlinesText, inlinesToMarkdown, isSceneMarker, parseInlines, type Inline } from "./markdown";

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

/** A Markdown heading as a title: the words, without the marks around them. */
function headingText(markdown: string): string {
  return inlinesText(parseInlines(markdown.trim())).replace(/\s+/g, " ").trim();
}

function pushProse(blocks: Block[], text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  if (isSceneMarker(trimmed)) {
    blocks.push({ type: "scene" });
    return;
  }
  const chapter = chapterBreak(trimmed);
  if (chapter) {
    blocks.push({ type: "heading", level: 1, text: chapter.title });
    if (chapter.body) blocks.push({ type: "paragraph", markdown: chapter.body });
    return;
  }
  blocks.push({ type: "paragraph", markdown: trimmed });
}

export function blocksFromMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    pushProse(blocks, text);
  };
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line.trim());
    if (heading) {
      flush();
      blocks.push({ type: "heading", level: heading[1].length, text: headingText(heading[2]) });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    // A line of poetry stands on its own.
    if (line.trim().startsWith("|") && paragraph.length === 0) {
      blocks.push({ type: "paragraph", markdown: line.trim() });
      continue;
    }
    if (chapterBreak(line.trim()) && paragraph.length === 0) {
      flush();
      pushProse(blocks, line.trim());
      continue;
    }
    if (isSceneMarker(line.trim()) && paragraph.length === 0) {
      blocks.push({ type: "scene" });
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

export function blocksFromPlain(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    if (!text) return;
    pushProse(blocks, text);
  };
  for (const line of lines) {
    const trimmed = line.trim();
    const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({ type: "heading", level: heading[1].length, text: headingText(heading[2]) });
      continue;
    }
    if (!trimmed) {
      flush();
      continue;
    }
    if (chapterBreak(trimmed) && paragraph.length === 0) {
      pushProse(blocks, trimmed);
      continue;
    }
    if (isSceneMarker(trimmed) && paragraph.length === 0) {
      blocks.push({ type: "scene" });
      continue;
    }
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
}

export function blocksFromHtml(html: string): Block[] {
  const blocks: Block[] = [];
  const pattern = /<(h[1-6]|p|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const tag = match[1].toLowerCase();
    const pieces = match[2]
      .split(/<br\s*\/?>/i)
      .map(htmlInlines)
      .filter((inlines) => inlines.length > 0);
    if (pieces.length === 0) continue;
    if (tag.startsWith("h")) {
      // A title is plain words: a heading Word made bold must not bring its asterisks along.
      blocks.push({ type: "heading", level: Number(tag[1]), text: pieces.map(inlinesText).join(" ") });
      continue;
    }
    for (const inlines of pieces) {
      if (isSceneMarker(inlinesText(inlines))) blocks.push({ type: "scene" });
      // Asterisks typed in Word are the writer's own, so they are escaped.
      else pushProse(blocks, inlinesToMarkdown(inlines).replace(/^[>|]/, "\\$&"));
    }
  }
  return blocks;
}

/**
 * The runs of one line of Word's HTML, with their bold and italic. Styles are
 * followed through nesting, runs that look the same are joined, empty runs are
 * dropped and spaces are kept outside the marks, so no stray asterisks are left.
 */
function htmlInlines(inner: string): Inline[] {
  const runs: Inline[] = [];
  let bold = 0;
  let italic = 0;
  const add = (text: string) => {
    if (!text) return;
    const style = { bold: bold > 0, italic: italic > 0 };
    const last = runs[runs.length - 1];
    if (last && !!last.bold === style.bold && !!last.italic === style.italic) last.text += text;
    else runs.push({ text, ...(style.bold ? { bold: true } : {}), ...(style.italic ? { italic: true } : {}) });
  };
  for (const token of inner.split(/(<[^>]*>)/)) {
    const tag = /^<(\/?)\s*([a-z0-9]+)/i.exec(token);
    if (!tag) {
      add(decodeEntities(token).replace(/\s+/g, " "));
      continue;
    }
    const step = tag[1] ? -1 : token.endsWith("/>") ? 0 : 1;
    const name = tag[2].toLowerCase();
    if (name === "strong" || name === "b") bold = Math.max(0, bold + step);
    else if (name === "em" || name === "i") italic = Math.max(0, italic + step);
  }
  // Spaces at the edge of a styled run go outside its marks.
  const out: Inline[] = [];
  const push = (inline: Inline) => {
    if (!inline.text) return;
    const last = out[out.length - 1];
    if (last && !!last.bold === !!inline.bold && !!last.italic === !!inline.italic) last.text += inline.text;
    else out.push({ ...inline });
  };
  for (const run of runs) {
    if (!run.bold && !run.italic) {
      push(run);
      continue;
    }
    const [, lead, words, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text)!;
    push({ text: lead });
    push({ ...run, text: words });
    push({ text: trail });
  }
  // Collapse the spaces where runs meet, and trim the line.
  const joined: Inline[] = [];
  for (const inline of out) {
    const before = joined[joined.length - 1]?.text.endsWith(" ") ?? true;
    const text = before ? inline.text.replace(/^ +/, "") : inline.text;
    if (text) joined.push({ ...inline, text });
  }
  const last = joined[joined.length - 1];
  if (last) {
    last.text = last.text.replace(/ +$/, "");
    if (!last.text) joined.pop();
  }
  return joined;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function blocksFromRtf(rtf: string): Block[] {
  const lines = rtfToLines(rtf);
  const blocks: Block[] = [];
  for (const line of lines) {
    const text = line.text.trim();
    if (!text) continue;
    if (line.level) blocks.push({ type: "heading", level: line.level, text });
    else pushProse(blocks, text);
  }
  return blocks;
}

type RtfLine = { text: string; level: number };

function rtfToLines(rtf: string): RtfLine[] {
  const lines: RtfLine[] = [];
  let text = "";
  let level = 0;
  let skipUntil = -1;
  let depth = 0;
  let index = 0;
  const flush = () => {
    lines.push({ text, level });
    text = "";
    level = 0;
  };
  while (index < rtf.length) {
    const char = rtf[index];
    if (char === "{") {
      depth += 1;
      const ahead = rtf.slice(index + 1, index + 16);
      if (/^\\(\*|fonttbl|colortbl|stylesheet|info|pict|datastore|xmlnstbl)/.test(ahead)) {
        skipUntil = depth;
      }
      index += 1;
      continue;
    }
    if (char === "}") {
      if (depth === skipUntil) skipUntil = -1;
      depth -= 1;
      index += 1;
      continue;
    }
    if (char === "\\") {
      if (rtf[index + 1] === "\\") {
        if (skipUntil < 0) text += "\\";
        index += 2;
        continue;
      }
      if (rtf[index + 1] === "'") {
        const hex = rtf.slice(index + 2, index + 4);
        if (skipUntil < 0 && /^[0-9a-fA-F]{2}$/.test(hex)) text += String.fromCharCode(Number.parseInt(hex, 16));
        index += 4;
        continue;
      }
      const word = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(index));
      if (!word) {
        index += 1;
        continue;
      }
      const control = word[1];
      const argument = word[2] ? Number(word[2]) : undefined;
      if (control === "par" || control === "line") flush();
      if (control === "outlinelevel" && argument !== undefined && argument >= 0 && argument < 6) level = argument + 1;
      if (control === "tab" && skipUntil < 0) text += " ";
      index += word[0].length;
      continue;
    }
    if (char === "\n" || char === "\r") {
      index += 1;
      continue;
    }
    if (skipUntil < 0) text += char;
    index += 1;
  }
  if (text.trim()) flush();
  return lines;
}

export async function blocksFromFile(name: string, data: ArrayBuffer): Promise<Block[]> {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.convertToHtml({ arrayBuffer: data });
    return blocksFromHtml(result.value);
  }
  const text = new TextDecoder("utf-8").decode(data);
  if (extension === "rtf") return blocksFromRtf(text);
  if (extension === "md" || extension === "markdown") return blocksFromMarkdown(text);
  return blocksFromPlain(text);
}
