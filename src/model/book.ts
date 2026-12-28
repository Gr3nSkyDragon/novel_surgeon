import { noteInlines, parseProse, type Inline, type ProseBlock } from "./markdown";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

export type BookBlock =
  | { type: "paragraph"; inlines: Inline[]; opening: boolean }
  | { type: "quote"; inlines: Inline[]; opening: boolean }
  /** One line of a poem. `start` and `end` are the first and last of a stanza. */
  | { type: "verse"; inlines: Inline[]; opening: boolean; start: boolean; end: boolean }
  | { type: "scene" };

export type BookChapter = {
  id: string;
  title: string;
  blocks: BookBlock[];
};

/** A chapter's id as the name of a place in a Word file, which may only have letters, digits and underscores. */
export const chapterMark = (id: string) => `ch_${id.replace(/\W/g, "_")}`.slice(0, 40);

export function bookFromProject(project: Project, texts: Record<string, string>): BookChapter[] {
  return manuscriptOrder(project).map((id) => {
    const chapter = project.chapters.find((item) => item.id === id);
    const blocks = markOpening(parseProse(texts[id] ?? ""));
    return { id, title: chapter?.title ?? "Chapter", blocks };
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
    if (block.type === "scene") return { type: "scene" };
    const opening = !openingUsed;
    if (opening) openingUsed = true;
    if (block.type === "verse") return { type: "verse", inlines: verseInlines(block.inlines), opening, ...stanzaEnds(blocks, index) };
    return { ...block, opening };
  });
}

/** Whether a line of poetry is the first or the last of its stanza. */
export function stanzaEnds(blocks: ProseBlock[], index: number): { start: boolean; end: boolean } {
  const [here, above, below] = [blocks[index], blocks[index - 1], blocks[index + 1]];
  return { start: above?.type !== "verse" || (here.type === "verse" && !!here.stanza), end: below?.type !== "verse" || !!below.stanza };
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
