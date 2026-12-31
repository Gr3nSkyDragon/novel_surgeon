import { alike, escapeHtml, inlinesText, isBox, noteInlines, parseProse, standsAlone, type BoxLook, type BoxType, type Inline, type ProseBlock } from "./markdown";
import type { Opening } from "./openings";
import { sliceInlines } from "./passages";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

export type BookBlock =
  | { type: "paragraph"; inlines: Inline[]; opening: boolean }
  | { type: "quote"; inlines: Inline[]; opening: boolean }
  /** One line of a poem. `start` and `end` are the first and last of a stanza. */
  | { type: "verse"; inlines: Inline[]; opening: boolean; start: boolean; end: boolean }
  /** One line of a box. In text messages, `sender` is who wrote it, already taken off its words, and `right` which side it is on. */
  | { type: BoxType; inlines: Inline[]; opening: boolean; start: boolean; end: boolean; sender?: string; right?: true; look?: BoxLook }
  | Extract<ProseBlock, { type: "scene" | "picture" }>;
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

export function bookFromProject(project: Project, texts: Record<string, string>): BookChapter[] {
  return manuscriptOrder(project).map((id) => {
    const chapter = project.chapters.find((item) => item.id === id);
    const blocks = markOpening(parseProse(texts[id] ?? ""));
    const { subtitle, epigraph, omitFromContents } = chapter ?? {};
    return { id, title: chapter?.title ?? "Chapter", blocks, ...(subtitle ? { subtitle } : {}), ...(epigraph ? { epigraph } : {}), ...(omitFromContents ? { omit: true as const } : {}) };
  });
}

/** Numbers a chapter's footnotes as an export comes to them, and keeps them for the list at its end. Empty ones are left out. */
export function noteCounter(write: (number: number) => string): { notes: Inline[][]; mark: (note: string) => string } {
  const notes: Inline[][] = [];
  return {
    notes,
    mark: (note) => {
      const inlines = noteInlines(note);
      if (!inlines.some((inline) => inline.text.trim())) return "";
      notes.push(inlines);
      return write(notes.length);
    },
  };
}

function markOpening(blocks: ProseBlock[]): BookBlock[] {
  let openingUsed = false;
  return blocks.map((block, index) => {
    if (standsAlone(block)) return block;
    const opening = !openingUsed;
    if (opening) openingUsed = true;
    if (isBox(block.type)) {
      const { type, inlines, look } = block as Extract<ProseBlock, { type: BoxType }>;
      const { sender, right } = type === "text" ? messageAt(blocks, index) : {};
      return { type, inlines: sender ? sliceInlines(inlines, senderLength(inlinesText(inlines))) : inlines, opening, ...stanzaEnds(blocks, index), ...(sender ? { sender } : {}), ...(right ? { right } : {}), ...(look ? { look } : {}) };
    }
    if (block.type === "verse") return { type: "verse", inlines: verseInlines(block.inlines), opening, ...stanzaEnds(blocks, index) };
    return { type: block.type, inlines: block.inlines, opening } as BookBlock;
  });
}

/** Who a text message is from, when it starts with their name: "Mara: Where are you?" */
export const senderOf = (text: string): string => /^\s*([^\s:.!?][^:.!?\n]{0,39}?)\s*:(?=\s|$)/.exec(text)?.[1] ?? "";
/** How much of a message its sender's name takes up, colon and space included. */
export const senderLength = (text: string): number => (senderOf(text) ? /^[^:]*:\s*/.exec(text)![0].length : 0);

/** The second person to write in a conversation is on the right, and everyone else on the left. A message with no name is from whoever wrote the last one. */
export function sidesOf(messages: string[]): boolean[] {
  const people: string[] = [];
  let last = "";
  return messages.map((text) => {
    last = senderOf(text).toLowerCase() || last;
    if (last && !people.includes(last)) people.push(last);
    return people.length > 1 && people[1] === last;
  });
}

function messageAt(blocks: ProseBlock[], index: number): { sender: string; right?: true } {
  let from = index;
  while (!stanzaEnds(blocks, from).start) from -= 1;
  const texts = blocks.slice(from, index + 1).map((block) => (block.type === "scene" ? "" : inlinesText(block.inlines)));
  return { sender: senderOf(texts[index - from]), ...(sidesOf(texts)[index - from] ? { right: true } : {}) };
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
export const verseClass = ({ start, end }: { start: boolean; end: boolean }) => `verse${start ? " start" : ""}${end ? " end" : ""}`;
