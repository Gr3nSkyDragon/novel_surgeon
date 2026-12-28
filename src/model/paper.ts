import { inlinesText, parseProse, serializeProse, type Inline, type ProseBlock } from "./markdown";
import { buildFountain, parseFountain, runsOf, textOfRuns, type ScriptLine } from "./screenplay";
import type { Project } from "./types";

/**
 * How a chapter's words are kept, and how they are read as paragraphs. A
 * novel's are Markdown. A screenplay's are Fountain, and each of its lines is
 * a paragraph here, so what works on a book's paragraphs works on a script.
 */
export type Paper = { read: (text: string) => ProseBlock[]; write: (blocks: ProseBlock[]) => string };

export const PROSE: Paper = { read: parseProse, write: serializeProse };

export const lineBlock = ({ text, ...line }: ScriptLine): ProseBlock => ({ type: "paragraph", inlines: runsOf(text) as Inline[], line });
export const blockLine = (block: ProseBlock): ScriptLine => ({ type: "action", ...("line" in block ? block.line : {}), text: textOfRuns(block.type === "scene" ? [] : block.inlines) });

let last: { text: string; blocks: ProseBlock[] } | null = null;
export const SCRIPT: Paper = {
  read: (text) => {
    if (last?.text !== text) last = { text, blocks: parseFountain(text).lines.map(lineBlock) };
    return last.blocks;
  },
  write: (blocks) => buildFountain(blocks.map(blockLine)).trim(),
};

export const paperOf = (project: Pick<Project, "kind"> | null | undefined): Paper => (project?.kind === "screenplay" ? SCRIPT : PROSE);

/** Each paragraph's plain text, counted as marks and speeches count them. */
export const paperTexts = (project: Pick<Project, "kind">, text: string): string[] => paperOf(project).read(text).map((block) => (block.type === "scene" ? "" : inlinesText(block.inlines)));
