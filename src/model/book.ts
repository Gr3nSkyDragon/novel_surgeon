import { quoteBlocks, quoteText } from "./bookLanguage";
import { alike, escapeHtml, inlinesText, isBox, isCell, tableAt, type Cell, type CellAlign, noteInlines, parseProse, standsAlone, type Side, type BoxLook, type BoxType, type Inline, type ProseBlock } from "./markdown";
import type { Opening } from "./openings";
import { sliceInlines } from "./passages";
import { readPicture, type Picture } from "./pictures";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

export type BookBlock =
  | { type: "paragraph"; inlines: Inline[]; opening: boolean }
  | { type: "quote"; inlines: Inline[]; opening: boolean }
  /** One line of a poem. `start` and `end` are the first and last of a stanza. */
  | { type: "verse"; inlines: Inline[]; opening: boolean; start: boolean; end: boolean; side?: "center" | "right" }
  /** One line of a box. In text messages, `sender` is who wrote it, already taken off its words, and `right` which side it is on. */
  | { type: BoxType; inlines: Inline[]; opening: boolean; start: boolean; end: boolean; sender?: string; right?: true; /** The writer's own choice of side. */ side?: "left" | "right"; look?: BoxLook }
  | BookTable
  | Extract<ProseBlock, { type: "scene" | "picture" }>;
/** A whole table. `inlines` are all its words, for what counts or looks through them. `start` and `end` are for the box it is in. */
export type BookTable = { type: "table"; rows: { head?: true; cells: { inlines: Inline[]; align?: CellAlign }[] }[]; inlines: Inline[]; box?: BoxType; start: boolean; end: boolean };
export type BoxLine = Extract<BookBlock, { type: BoxType }>;
export const isBoxLine = (block: BookBlock): block is BoxLine => isBox(block.type);

export type BookChapter = {
  id: string;
  title: string;
  blocks: BookBlock[];
  /** Out of the contents an e-reader shows. */
  omit?: true;
} & Opening;

/** A chapter's id as the name of a place in a Word file, which may only have letters, digits and underscores. */
export const chapterMark = (id: string) => `ch_${id.replace(/\W/g, "_")}`.slice(0, 40);

/** `asTyped` leaves the quotation marks alone, for a copy whose words will come back. */
export function bookFromProject(project: Project, texts: Record<string, string>, asTyped = false): BookChapter[] {
  const quotes = asTyped ? undefined : project.quotes;
  return manuscriptOrder(project).map((id) => {
    const chapter = project.chapters.find((item) => item.id === id);
    const blocks = markOpening(quoteBlocks(parseProse(texts[id] ?? ""), quotes));
    const { subtitle, epigraph, omitFromContents } = chapter ?? {};
    return { id, title: quoteText(chapter?.title ?? "Chapter", quotes), blocks, ...(subtitle ? { subtitle: quoteText(subtitle, quotes) } : {}), ...(epigraph ? { epigraph: { ...epigraph, ...(epigraph.quote ? { quote: quoteText(epigraph.quote, quotes) } : {}) } } : {}), ...(omitFromContents ? { omit: true as const } : {}) };
  });
}

/** Numbers a chapter's footnotes as an export comes to them, and keeps them for the list at its end. Empty ones are left out. */
export function noteCounter(write: (number: number) => string, /** What to put where a picture stands inside a paragraph. */ picture?: (picture: Picture) => string): { notes: Inline[][]; mark: (note: string) => string } {
  const notes: Inline[][] = [];
  return {
    notes,
    mark: (note) => {
      const inset = readPicture(note);
      if (inset) return picture?.(inset) ?? "";
      const inlines = noteInlines(note);
      if (!inlines.some((inline) => inline.text.trim())) return "";
      notes.push(inlines);
      return write(notes.length);
    },
  };
}

function markOpening(blocks: ProseBlock[]): BookBlock[] {
  let openingUsed = false;
  return blocks.flatMap((block, index): BookBlock | BookBlock[] => {
    if (standsAlone(block)) return block;
    if (isCell(block)) {
      openingUsed = true;
      return tableOf(blocks, index) ?? [];
    }
    const opening = !openingUsed;
    if (opening) openingUsed = true;
    if (isBox(block.type)) {
      const { type, inlines, look, side } = block as Extract<ProseBlock, { type: BoxType }> & { side?: "left" | "right" };
      const { sender, right } = type === "text" ? messageAt(blocks, index) : {};
      return { type, inlines: sender ? sliceInlines(inlines, senderLength(inlinesText(inlines))) : inlines, opening, ...stanzaEnds(blocks, index), ...(sender ? { sender } : {}), ...(right ? { right } : {}), ...(type === "text" && side ? { side } : {}), ...(look ? { look } : {}) };
    }
    if (block.type === "verse") return { type: "verse", inlines: verseInlines(block.inlines), opening, ...stanzaEnds(blocks, index), ...(block.side ? { side: block.side } : {}) };
    return { type: block.type, inlines: block.inlines, opening } as BookBlock;
  });
}

/** The table that starts here. Null anywhere else. */
export function tableOf(blocks: ProseBlock[], index: number): BookTable | null {
  const rows = tableAt(blocks, index);
  if (!rows) return null;
  const cells = rows.map((row) => row.map((at) => blocks[at] as Cell));
  const { box } = cells[0][0];
  return {
    type: "table",
    rows: cells.map((row) => ({ ...(row[0].head ? { head: true as const } : {}), cells: row.map(({ inlines, align }) => ({ inlines, ...(align ? { align } : {}) })) })),
    inlines: cells.flat().flatMap(({ inlines }) => [...inlines, { text: " " }]),
    ...(box ? { box } : {}),
    start: stanzaEnds(blocks, index).start,
    end: stanzaEnds(blocks, rows.at(-1)!.at(-1)!).end,
  };
}

/**
 * A table as HTML. Where a screen may be too narrow for its columns, each cell
 * of one with more than two also says what column it is in, so that its rows
 * can be stacked.
 */
export function tableHtml({ rows }: BookTable, words: (inlines: Inline[]) => string): string {
  const head = rows[0].head ? rows[0].cells.map(({ inlines }) => inlinesText(inlines).trim()) : [];
  const stacks = rows[0].cells.length > 2;
  const row = ({ head: top, cells }: BookTable["rows"][number]) =>
    `<tr>${cells.map(({ inlines, align }, at) => (top ? `<th scope="col"${align ? ` class="${align}"` : ""}>${words(inlines)}</th>` : `<td${align ? ` class="${align}"` : ""}${stacks && head[at] ? ` data-label="${escapeHtml(head[at])}"` : ""}>${words(inlines)}</td>`)).join("")}</tr>`;
  const [top, body] = [rows.filter(({ head: first }) => first), rows.filter(({ head: first }) => !first)];
  return `<table${stacks ? ` class="wide"` : ""}>${top.length ? `<thead>${top.map(row).join("")}</thead>` : ""}${body.length ? `<tbody>${body.map(row).join("")}</tbody>` : ""}</table>`;
}

/** Who a text message is from, when it starts with their name: "Mara: Where are you?" */
export const senderOf = (text: string): string => /^\s*([^\s:.!?][^:.!?\n]{0,39}?)\s*:(?=\s|$)/.exec(text)?.[1] ?? "";
/** How much of a message its sender's name takes up, colon and space included. */
export const senderLength = (text: string): number => (senderOf(text) ? /^[^:]*:\s*/.exec(text)![0].length : 0);

/**
 * Which messages are responses, on the right. The writer's own choice is for that
 * message alone. Otherwise the second person to write is across from the first, and
 * a message with no name is from whoever wrote the last one.
 */
export function sidesOf(messages: string[], chosen: (string | null | undefined)[] = []): boolean[] {
  const people = new Map<string, boolean>();
  let last = "";
  let side = false;
  return messages.map((text, index) => {
    const name = senderOf(text).toLowerCase();
    last = name || last;
    if (name) side = people.get(name) ?? (people.size === 1 && ![...people.values()][0]);
    if (last) people.set(last, side);
    return chosen[index] ? chosen[index] === "right" : side;
  });
}

function messageAt(blocks: ProseBlock[], index: number): { sender: string; right?: true } {
  let from = index;
  while (!stanzaEnds(blocks, from).start) from -= 1;
  const here = blocks.slice(from, index + 1);
  const texts = here.map((block) => (block.type === "scene" ? "" : inlinesText(block.inlines)));
  return { sender: senderOf(texts[index - from]), ...(sidesOf(texts, here.map((block) => ("side" in block ? block.side : null)))[index - from] ? { right: true } : {}) };
}

/** The class of a scene break: it goes below a picture at the side, unless that one lets it stand beside it. */
export function sceneClass(blocks: (ProseBlock | BookBlock)[], index: number): "scene" | "scene beside" {
  for (let at = index - 1; at >= 0; at -= 1) {
    const block = blocks[at];
    const last = block.type === "picture" ? block : block.type === "scene" ? null : block.inlines.flatMap(({ note }) => (note && readPicture(note)) || []).at(-1);
    if (last) return last.scenes ? "scene beside" : "scene";
  }
  return "scene";
}

/** The classes that lay a line of a box out, on the page and in what is exported. */
export const boxClass = ({ type, start, end, right, look }: Pick<BoxLine, "type" | "start" | "end" | "right" | "look">) => `box box-${type}${look ? ` ${look}` : ""}${start ? " start" : ""}${end ? " end" : ""}${right ? " right" : ""}`;
/** The same for a line of a chapter that isn't being exported. */
export const boxClassAt = (blocks: ProseBlock[], index: number): string => boxClass({ type: blocks[index].type as BoxType, look: (blocks[index] as { look?: BoxLook }).look, ...stanzaEnds(blocks, index), ...(blocks[index].type === "text" ? { right: messageAt(blocks, index).right } : {}) });
/** The words of a line of a box, with its sender's name in bold: enough to follow it where the bubbles don't show. */
export const boxWords = (html: string, sender?: string) => (sender ? `<b class="sender">${escapeHtml(sender)}:</b> ${html}` : html);

/** Whether a line of poetry, or of a box, is the first or the last of its stanza. */
export function stanzaEnds(blocks: ProseBlock[], index: number): { start: boolean; end: boolean } {
  const [here, above, below] = [blocks[index], blocks[index - 1], blocks[index + 1]];
  return { start: !alike(above, here) || "stanza" in here, end: !alike(below, here) || "stanza" in below };
}

/** The spaces that set a line in, as ones that a page won't drop. */
export function verseInlines(inlines: Inline[]): Inline[] {
  let leading = true;
  return inlines.map((inline) => {
    if (!leading) return inline;
    leading = !inline.text.trim();
    return { ...inline, text: inline.text.replace(/^ +/, (spaces) => "\u00a0".repeat(spaces.length)) };
  });
}

/** The class that lays a line of poetry out, on the page and in what is exported. */
export const verseClass = ({ start, end, side }: { start: boolean; end: boolean; side?: Side }) => `verse${start ? " start" : ""}${end ? " end" : ""}${side ? ` ${side}` : ""}`;
/** The same for a line of a chapter that isn't being exported. */
export const verseClassAt = (blocks: ProseBlock[], index: number): string => verseClass({ ...stanzaEnds(blocks, index), side: (blocks[index] as { side?: Side }).side });
