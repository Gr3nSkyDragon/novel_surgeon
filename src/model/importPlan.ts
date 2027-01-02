import { t } from "../i18n";
import { chapterBreak, type Block } from "./blocks";
import { paragraphMarkdown } from "./importInlines";
import { assignChapterNumbers, type ImportedAct, type NumberedDraft } from "./numbers";

export type SplitChoice = {
  level: number;
  label: string;
  titles: string[];
};

export type SplitPreview = {
  auto: boolean;
  choices: SplitChoice[];
};

export function previewSplit(blocks: Block[]): SplitPreview {
  const byLevel = new Map<number, string[]>();
  for (const block of blocks) {
    if (block.type !== "heading") continue;
    const titles = byLevel.get(block.level) ?? [];
    titles.push(block.text);
    byLevel.set(block.level, titles);
  }
  const candidates = [...byLevel.entries()].filter(([, titles]) => titles.length >= 2);
  if (candidates.length === 1) {
    const [level, titles] = candidates[0];
    return { auto: true, choices: [choiceFor(level, titles)] };
  }
  if (candidates.length > 1) {
    return {
      auto: false,
      choices: candidates
        .sort((left, right) => left[0] - right[0])
        .map(([level, titles]) => choiceFor(level, titles)),
    };
  }
  const sparse = [...byLevel.entries()].sort((left, right) => left[0] - right[0]);
  return {
    auto: false,
    choices: [
      ...sparse.map(([level, titles]) => choiceFor(level, titles)),
      { level: 0, label: t("Import as One Chapter"), titles: [t("Entire Document")] },
    ],
  };
}

function choiceFor(level: number, titles: string[]): SplitChoice {
  const named = titles.length > 0 && titles.every((title) => chapterBreak(title) !== null);
  return {
    level,
    label: named ? t("Chapter Titles in the Text") : t("Heading {level}", { level }),
    titles,
  };
}

/** "Part Two" on its own above the chapters: the name of an act rather than a chapter. */
const PART = /^(part|book|act)\s+\S/i;

export function splitBlocks(blocks: Block[], level: number): NumberedDraft[] {
  if (level <= 0) {
    const heading = blocks.find((block) => block.type === "heading");
    const prose = blocks.filter((block) => block !== heading);
    return assignChapterNumbers([{ title: heading?.text ?? t("Chapter One"), markdown: blocksToMarkdown(prose.length ? prose : blocks) }]);
  }
  // One heading above the chapters is the book's title. Several are its parts.
  const above = blocks.filter((block) => block.type === "heading" && block.level < level).length;
  const chapters: { title: string; blocks: Block[]; act?: ImportedAct }[] = [];
  const preamble: Block[] = [];
  let current: (typeof chapters)[number] | null = null;
  let act: ImportedAct | undefined;
  let waiting: Block[] = [];
  blocks.forEach((block, at) => {
    const next = blocks[at + 1];
    const part = block.type === "heading" && (block.level < level ? above > 1 : block.level === level && PART.test(block.text) && next?.type === "heading" && next.level === level && !PART.test(next.text));
    if (part || (block.type === "heading" && block.level < level)) {
      if (part) act = { at: (act?.at ?? -1) + 1, title: block.text };
      current = null;
      return;
    }
    if (block.type === "heading" && block.level === level) {
      // What stands between a part's name and its first chapter opens that chapter.
      current = { title: block.text, blocks: waiting, ...(act ? { act } : {}) };
      waiting = [];
      chapters.push(current);
      return;
    }
    if (current) current.blocks.push(block);
    else if (chapters.length || act) waiting.push(block);
    else preamble.push(block);
  });
  if (waiting.length) (chapters[chapters.length - 1]?.blocks ?? preamble).push(...waiting);
  const drafts: { title: string; markdown: string; act?: ImportedAct }[] = chapters.map((chapter) => ({
    title: chapter.title,
    markdown: blocksToMarkdown(chapter.blocks),
    ...(chapter.act ? { act: chapter.act } : {}),
  }));
  if (preamble.some((block) => block.type === "paragraph" && block.markdown.trim())) {
    drafts.unshift({ title: t("Opening"), markdown: blocksToMarkdown(preamble) });
  }
  if (drafts.length === 0) {
    drafts.push({ title: t("Chapter One"), markdown: blocksToMarkdown(blocks) });
  }
  return assignChapterNumbers(drafts);
}

export function blocksToMarkdown(blocks: Block[]): string {
  return blocks
    .map((block) => {
      if (block.type === "heading") return paragraphMarkdown([{ text: block.text }], true);
      if (block.type === "scene") return "---";
      return block.markdown;
    })
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

/** One file of a multi-file import: a single chapter, or an act whose headings are its chapters. */
export type ImportPiece =
  | { kind: "chapter"; source: string; title: string; markdown: string }
  | { kind: "act"; source: string; title: string; chapters: NumberedDraft[] };

/** "03_the-long-road.docx" -> "03 the long road" */
export function titleFromFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  return base || t("Imported");
}

/** Files in the order a person would expect: "Chapter 2" before "Chapter 10". */
export function naturalOrder<T extends { name: string }>(files: T[]): T[] {
  return [...files].sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: "base" }));
}

/**
 * How one file of several is brought in. A file with two or more headings at
 * one level is split at the most frequent such level (chapters outnumber
 * parts) and becomes an act; anything else is one chapter.
 */
export function pieceFromBlocks(name: string, blocks: Block[]): ImportPiece {
  const counts = new Map<number, number>();
  for (const block of blocks) if (block.type === "heading") counts.set(block.level, (counts.get(block.level) ?? 0) + 1);
  const candidates = [...counts.entries()].filter(([, count]) => count >= 2).sort((left, right) => right[1] - left[1] || left[0] - right[0]);
  if (candidates.length > 0) {
    const level = candidates[0][0];
    // A single heading above the chapter level (like "Part One") names the act better than the file does.
    const above = blocks.filter((block) => block.type === "heading" && block.level < level);
    const title = above.length === 1 && above[0].type === "heading" ? above[0].text : titleFromFilename(name);
    return { kind: "act", source: name, title, chapters: splitBlocks(blocks, level) };
  }
  const heading = blocks.find((block) => block.type === "heading");
  const prose = blocks.filter((block) => block !== heading);
  return {
    kind: "chapter",
    source: name,
    title: heading?.type === "heading" ? heading.text : titleFromFilename(name),
    markdown: blocksToMarkdown(prose.length ? prose : blocks),
  };
}

/** The heading an import would take as the only chapter's title. */
export function ownHeading(blocks: Block[]): string | null {
  const heading = blocks.find((block) => block.type === "heading");
  return heading?.type === "heading" && heading.text.trim() ? heading.text : null;
}

/** Whether every way of splitting a document leaves it as one chapter, so there is nothing to ask. */
export function oneChapterOnly(blocks: Block[], preview: SplitPreview): boolean {
  return preview.choices.every((choice) => splitBlocks(blocks, choice.level).length === 1);
}
