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
