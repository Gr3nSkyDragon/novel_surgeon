import { manuscriptOrder } from "./project";
import { STRUCTURES, structureById, type Structure } from "./structures";
import type { Project } from "./types";

/**
 * A story structure laid over the book as it stands: where each turning point
 * would fall, going by its share of the words, and where the book has it when
 * a chapter or scene goes by its name.
 */
export type TurningPoint = {
  name: string;
  /** About how far into the book it usually falls, in percent of the words. */
  at: number;
  /** The word it falls on. */
  word: number;
  /** The chapter there, and how far into it, 0 to 1. */
  chapterId: string;
  index: number;
  into: number;
  /** Where this book has it, when a chapter or scene is named for it. */
  own?: { chapterId: string; at: number };
};

const plain = (text: string) => text.toLowerCase().replace(/^the\s+/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function turningPoints(structure: Structure, project: Project, chapters: { id: string; words: number }[]): TurningPoint[] {
  const total = chapters.reduce((sum, chapter) => sum + chapter.words, 0);
  if (!total) return [];
  const starts: number[] = [];
  chapters.reduce((sum, chapter) => (starts.push(sum), sum + chapter.words), 0);
  return structure.turns.map(([name, at]) => {
    const word = Math.round((total * at) / 100);
    // The last chapter that begins at or before it, passing over ones with nothing written.
    const index = Math.max(0, starts.reduce((found, start, i) => (start <= word && chapters[i].words > 0 ? i : found), -1));
    const named = chapters.findIndex(({ id }) => {
      const chapter = project.chapters.find((item) => item.id === id);
      return !!chapter && [chapter.title.replace(/^[^:]*:\s*/, ""), chapter.title, ...chapter.beats.map((beat) => beat.text)].some((text) => plain(text) === plain(name));
    });
    return {
      name,
      at,
      word,
      chapterId: chapters[index].id,
      index,
      into: Math.min(1, (word - starts[index]) / Math.max(1, chapters[index].words)),
      ...(named >= 0 && chapters[named].words ? { own: { chapterId: chapters[named].id, at: (starts[named] / total) * 100 } } : {}),
    };
  });
}

export type ActShare = { id: string; title: string; words: number; /** 0 to 1. */ share: number; /** How far into the book it begins, in percent. */ from: number };

/** Each act's part of the words. Acts with no chapters are left out. */
export function actShares(project: Project, words: Map<string, number>): ActShare[] {
  const inBook = new Set(manuscriptOrder(project));
  const acts = project.acts
    .map((act) => ({ act, ids: act.chapterIds.filter((id) => inBook.has(id)) }))
    .filter(({ ids }) => ids.length)
    .map(({ act, ids }) => ({ id: act.id, title: act.title.trim() || "Untitled section", words: ids.reduce((sum, id) => sum + (words.get(id) ?? 0), 0) }));
  const total = acts.reduce((sum, act) => sum + act.words, 0) || 1;
  let before = 0;
  return acts.map((act) => {
    const from = (before / total) * 100;
    before += act.words;
    return { ...act, share: act.words / total, from };
  });
}

/** The structure chosen for this book's charts. */
export const pacingStructure = (project: Project) => structureById(project.pacing ?? "");
export const parsePacing = (value: unknown): string | undefined => STRUCTURES.find((structure) => structure.id === value)?.id;
