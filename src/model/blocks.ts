import { isSceneMarker } from "./markdown";

export type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; markdown: string }
  | { type: "scene" };

export function blocksFromMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    if (!text) return;
    if (isSceneMarker(text)) blocks.push({ type: "scene" });
    else blocks.push({ type: "paragraph", markdown: text });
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
    if (isSceneMarker(line.trim()) && paragraph.length === 0) {
      blocks.push({ type: "scene" });
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

const CHAPTER_LINE =
  /^(chapter|part|book|section)\s+(\d+|[ivxlcdm]+|[a-z]+(?:[- ][a-z]+)*)\b(.*)$/i;
const FRONT_LINE = /^(prologue|epilogue|preface|afterword)\b(.*)$/i;

export function blocksFromPlain(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    if (!text) return;
    if (isSceneMarker(text)) blocks.push({ type: "scene" });
    else if (looksLikeHeading(text)) blocks.push({ type: "heading", level: 1, text });
    else blocks.push({ type: "paragraph", markdown: text });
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
    if ((CHAPTER_LINE.test(trimmed) || FRONT_LINE.test(trimmed)) && trimmed.length < 100 && paragraph.length === 0) {
      blocks.push({ type: "heading", level: 1, text: trimmed });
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

function looksLikeHeading(text: string): boolean {
  return text.length < 100 && (CHAPTER_LINE.test(text) || FRONT_LINE.test(text));
}

export function blocksFromHtml(html: string): Block[] {
  const blocks: Block[] = [];
  const pattern = /<(h[1-6]|p|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const tag = match[1].toLowerCase();
    const text = htmlInlineToMarkdown(match[2]);
    if (!text) continue;
    if (tag.startsWith("h")) {
      blocks.push({ type: "heading", level: Number(tag[1]), text });
      continue;
    }
    if (isSceneMarker(text)) blocks.push({ type: "scene" });
    else blocks.push({ type: "paragraph", markdown: text });
  }
  return blocks;
}

function htmlInlineToMarkdown(inner: string): string {
  return decodeEntities(inner)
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
    else if (isSceneMarker(text)) blocks.push({ type: "scene" });
    else if (looksLikeHeading(text)) blocks.push({ type: "heading", level: 1, text });
    else blocks.push({ type: "paragraph", markdown: text });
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
