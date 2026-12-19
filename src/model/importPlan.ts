import { chapterBreak, type Block } from "./blocks";
import { assignChapterNumbers, type NumberedDraft } from "./numbers";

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
      { level: 0, label: "Import as one chapter", titles: ["Entire document"] },
    ],
  };
}

function choiceFor(level: number, titles: string[]): SplitChoice {
  const named = titles.length > 0 && titles.every((title) => chapterBreak(title) !== null);
  return {
    level,
    label: named ? "Chapter titles in the text" : `Heading ${level}`,
    titles,
  };
}

export function splitBlocks(blocks: Block[], level: number): NumberedDraft[] {
  if (level <= 0) {
    const title = blocks.find((block) => block.type === "heading")?.text ?? "Chapter One";
    const prose = blocks.filter((block) => block.type !== "heading");
    return assignChapterNumbers([{ title, markdown: blocksToMarkdown(prose.length ? prose : blocks) }]);
  }
  const chapters: { title: string; blocks: Block[] }[] = [];
  const preamble: Block[] = [];
  let current: { title: string; blocks: Block[] } | null = null;
  for (const block of blocks) {
    if (block.type === "heading" && block.level === level) {
      if (current) chapters.push(current);
      current = { title: block.text, blocks: [] };
      continue;
    }
    if (block.type === "heading" && block.level < level) continue;
    if (!current) preamble.push(block);
    else current.blocks.push(block);
  }
  if (current) chapters.push(current);
  const drafts = chapters.map((chapter) => ({
    title: chapter.title,
    markdown: blocksToMarkdown(chapter.blocks),
  }));
  if (preamble.some((block) => block.type === "paragraph" && block.markdown.trim())) {
    drafts.unshift({ title: "Opening", markdown: blocksToMarkdown(preamble) });
  }
  if (drafts.length === 0) {
    drafts.push({ title: "Chapter One", markdown: blocksToMarkdown(blocks) });
  }
  return assignChapterNumbers(drafts);
}

function blocksToMarkdown(blocks: Block[]): string {
  return blocks
    .map((block) => {
      if (block.type === "heading") return block.text;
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
  return base || "Imported";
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
