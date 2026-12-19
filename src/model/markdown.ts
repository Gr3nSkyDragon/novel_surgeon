export type Inline = {
  text: string;
  bold?: boolean;
  italic?: boolean;
};

export type ProseBlock =
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "quote"; inlines: Inline[] }
  | { type: "scene" };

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

export function parseInlines(input: string): Inline[] {
  const inlines: Inline[] = [];
  let buffer = "";
  let index = 0;
  const push = (extra?: Inline) => {
    if (buffer) inlines.push({ text: buffer });
    buffer = "";
    if (extra?.text) inlines.push(extra);
  };
  while (index < input.length) {
    if (input.startsWith("***", index)) {
      const end = input.indexOf("***", index + 3);
      if (end !== -1) {
        push({ text: input.slice(index + 3, end), bold: true, italic: true });
        index = end + 3;
        continue;
      }
    }
    if (input.startsWith("**", index)) {
      const end = input.indexOf("**", index + 2);
      if (end !== -1) {
        push({ text: input.slice(index + 2, end), bold: true });
        index = end + 2;
        continue;
      }
    }
    if (input[index] === "*") {
      const end = input.indexOf("*", index + 1);
      if (end !== -1 && end > index + 1) {
        push({ text: input.slice(index + 1, end), italic: true });
        index = end + 1;
        continue;
      }
    }
    buffer += input[index];
    index += 1;
  }
  push();
  return inlines;
}

export function serializeInlines(inlines: Inline[]): string {
  return inlines
    .map((inline) => {
      if (inline.bold && inline.italic) return `***${inline.text}***`;
      if (inline.bold) return `**${inline.text}**`;
      if (inline.italic) return `*${inline.text}*`;
      return inline.text;
    })
    .join("");
}

export function parseProse(markdown: string): ProseBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ProseBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    if (!text) return;
    if (isSceneMarker(text)) blocks.push({ type: "scene" });
    else blocks.push({ type: "paragraph", inlines: parseInlines(text) });
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    if (isSceneMarker(trimmed) && paragraph.length === 0) {
      blocks.push({ type: "scene" });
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
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (inParagraph) block += 1;
      inParagraph = false;
      offset = 0;
      out.push(null);
      continue;
    }
    if (!inParagraph && isSceneMarker(trimmed)) {
      out.push(null);
      block += 1;
      continue;
    }
    if (!inParagraph && trimmed.startsWith(">")) {
      out.push({ block, offset: -(line.length - trimmed.replace(/^>\s?/, "").length) });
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

export function serializeProse(blocks: ProseBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === "scene") return "---";
      if (block.type === "quote") return `> ${serializeInlines(block.inlines)}`;
      return serializeInlines(block.inlines);
    })
    .join("\n\n")
    .trim();
}

export function wordCount(markdown: string): number {
  const plain = parseProse(markdown)
    .flatMap((block) => (block.type === "scene" ? [] : [serializeInlines(block.inlines)]))
    .join(" ")
    .trim();
  if (!plain) return 0;
  return plain.split(/\s+/).length;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** @param dropCap The class for a span around the first letter or digit, if it should stand out. */
export function inlinesToHtml(inlines: Inline[], dropCap: string | false = false): string {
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

function inlineHtml(inline: Inline): string {
  return marked(inline.text, inline);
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
};

export function proseToDoc(markdown: string): EditorDoc {
  const blocks = parseProse(markdown);
  if (blocks.length === 0) return { type: "doc", content: [{ type: "paragraph" }] };
  return {
    type: "doc",
    content: blocks.map((block) => {
      if (block.type === "scene") return { type: "horizontalRule" };
      const paragraph: EditorNode = { type: "paragraph", content: inlinesToNodes(block.inlines) };
      if (block.type === "quote") return { type: "blockquote", content: [paragraph] };
      return paragraph;
    }),
  };
}

export function docToProse(doc: EditorDoc): string {
  const blocks: ProseBlock[] = [];
  for (const node of doc.content ?? []) {
    if (node.type === "horizontalRule") {
      blocks.push({ type: "scene" });
      continue;
    }
    if (node.type === "blockquote") {
      const paragraph = node.content?.find((child) => child.type === "paragraph");
      blocks.push({ type: "quote", inlines: nodesToInlines(paragraph?.content ?? []) });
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

function inlinesToNodes(inlines: Inline[]): EditorNode[] {
  return inlines
    .filter((inline) => inline.text.length > 0)
    .map((inline) => {
      const marks: { type: string }[] = [];
      if (inline.bold) marks.push({ type: "bold" });
      if (inline.italic) marks.push({ type: "italic" });
      return marks.length ? { type: "text", text: inline.text, marks } : { type: "text", text: inline.text };
    });
}

function nodesToInlines(nodes: EditorNode[]): Inline[] {
  return nodes
    .filter((node) => node.type === "text" && node.text)
    .map((node) => ({
      text: node.text ?? "",
      bold: node.marks?.some((mark) => mark.type === "bold") || undefined,
      italic: node.marks?.some((mark) => mark.type === "italic") || undefined,
    }));
}
