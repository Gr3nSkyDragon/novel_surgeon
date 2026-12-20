import { escapeText, isSceneMarker, unescapeText } from "./markdown";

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
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2].trim() });
      continue;
    }
    if (!line.trim()) {
      flush();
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
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2].trim() });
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
    const pieces = match[2].split(/<br\s*\/?>/i).map(htmlInlineToMarkdown).filter(Boolean);
    if (pieces.length === 0) continue;
    if (tag.startsWith("h")) {
      blocks.push({ type: "heading", level: Number(tag[1]), text: unescapeText(pieces.join(" ")) });
      continue;
    }
    for (const text of pieces) {
      if (isSceneMarker(unescapeText(text))) blocks.push({ type: "scene" });
      else pushProse(blocks, text.replace(/^>/, "\\>"));
    }
  }
  return blocks;
}

function htmlInlineToMarkdown(inner: string): string {
  // Asterisks typed in Word are the writer's own.
  return escapeText(decodeEntities(inner))
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<strong>([\s\S]*?)<\/strong>/gi, "**$1**")
    .replace(/<b>([\s\S]*?)<\/b>/gi, "**$1**")
    .replace(/<em>([\s\S]*?)<\/em>/gi, "*$1*")
    .replace(/<i>([\s\S]*?)<\/i>/gi, "*$1*")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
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
