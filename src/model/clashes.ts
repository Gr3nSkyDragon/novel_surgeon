import { createId } from "./ids";
import { blockMarkdown, isCell, parseProse, serializeProse } from "./markdown";
import type { Project } from "./types";

/**
 * A paragraph written differently on the desktop and on the phone since they
 * last matched. The book keeps the desktop's; the phone's waits here until the
 * writer has chosen (see model/mergeText and components/ClashesDialog).
 */
export type Clash = { id: string; chapterId: string; /** Where it was, for when the words themselves can't be found. */ block: number; /** Empty where that side took the paragraph out. */ mine: string; theirs: string };
export type Side = "mine" | "theirs" | "both";

/** The ones in chapters that are still here. */
export const clashesOf = (project: Project): Clash[] => (project.clashes ?? []).filter((clash) => project.chapters.some((chapter) => chapter.id === clash.chapterId));

export function withoutClash(project: Project, id: string): Project {
  const { clashes = [], ...rest } = project;
  const left = clashes.filter((clash) => clash.id !== id);
  return left.length ? { ...rest, clashes: left } : rest;
}

/** The chapter's words once one is chosen. Words that have moved or changed since are left alone, and the phone's go beside where they were. */
export function settled(text: string, { block, mine, theirs }: Clash, side: Side): string {
  if (side === "mine") return text;
  const blocks = parseProse(text);
  const print = (index: number) => (isCell(blocks[index]) ? blockMarkdown(blocks[index]) : serializeProse([blocks[index]]));
  const near = blocks.map((_, index) => index).sort((a, b) => Math.abs(a - block) - Math.abs(b - block));
  const at = mine ? (near.find((index) => print(index) === mine) ?? -1) : -1;
  const put = parseProse(theirs);
  const cell = blocks[at];
  if (isCell(cell)) {
    // A cell keeps its place in the table, whatever it says.
    const words = put.flatMap((block) => (block.type === "scene" ? [] : block.inlines));
    blocks[at] = { ...cell, inlines: side === "both" ? [...cell.inlines, { text: " " }, ...words] : words };
  } else if (at >= 0) blocks.splice(side === "both" ? at + 1 : at, side === "both" ? 0 : 1, ...put);
  else if (put.length && !blocks.some((_, index) => print(index) === theirs)) blocks.splice(Math.min(block, blocks.length), 0, ...put);
  return serializeProse(blocks);
}

export function parseClashes(raw: unknown, chapterIds: Set<string>): Clash[] | undefined {
  const list = (Array.isArray(raw) ? raw : []).flatMap((item): Clash[] => {
    if (!item || typeof item !== "object" || !chapterIds.has(item.chapterId) || typeof item.mine !== "string" || typeof item.theirs !== "string") return [];
    return [{ id: typeof item.id === "string" ? item.id : createId("clash"), chapterId: item.chapterId, block: Number.isInteger(item.block) && item.block >= 0 ? item.block : 0, mine: item.mine, theirs: item.theirs }];
  });
  return list.length ? list : undefined;
}
