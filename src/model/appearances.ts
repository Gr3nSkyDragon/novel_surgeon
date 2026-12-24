import type { Entry } from "./bible";
import type { Mentions } from "./bibleMentions";
import { onLine, plotting } from "./plotting";
import { sceneIds } from "./scenes";
import type { Project } from "./types";

/** One row of the appearances grid: someone, somewhere or a plotline, against every chapter in order. */
export type Appearance = {
  id: string;
  cells: AppearanceCell[];
  /** Chapters it is in. */
  chapters: number;
  /** The longest run of chapters it is missing from, between two it is in. */
  gap: number;
  /** Chapters since it was last seen, at the end of the book. */
  since: number;
};

export type AppearanceCell = {
  chapterId: string;
  /** Times it is named in the chapter. */
  count: number;
  /** A scene's details say it is there, whether or not it is named. */
  planned: boolean;
  /** A scene of the chapter is seen through these eyes. */
  pov: boolean;
  /** Missing here, though it is in the book before and after. The number is how long the run is. */
  gap: number;
};

/** A run this long or longer is worth a look. */
export const LONG_GAP = 3;

function row(id: string, cells: Omit<AppearanceCell, "gap">[]): Appearance {
  const here = cells.flatMap((cell, index) => (cell.count || cell.planned ? [index] : []));
  const gaps = new Array<number>(cells.length).fill(0);
  let longest = 0;
  here.slice(1).forEach((index, at) => {
    const run = index - here[at] - 1;
    longest = Math.max(longest, run);
    gaps.fill(run, here[at] + 1, index);
  });
  return { id, cells: cells.map((cell, index) => ({ ...cell, gap: gaps[index] })), chapters: here.length, gap: longest, since: here.length ? cells.length - 1 - here.at(-1)! : 0 };
}

/** Where a Story Bible entry is: named in the prose, or put in a scene. */
export function entryAppearance(project: Project, order: string[], entry: Entry, mentions: Mentions): Appearance {
  const counts = new Map(mentions.chapters.map(({ id, count }) => [id, count]));
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  return row(
    entry.id,
    order.map((chapterId) => {
      const beats = chapters.get(chapterId)?.beats ?? [];
      return { chapterId, count: counts.get(chapterId) ?? 0, planned: beats.some((beat) => sceneIds(beat.scene).includes(entry.id)), pov: beats.some((beat) => beat.scene?.pov === entry.id) };
    }),
  );
}

/** Where a plotline is: the chapters it has a cell or a stop in on the Plot Grid. */
export function lineAppearance(project: Project, order: string[], lineId: string): Appearance {
  const grid = plotting(project);
  return row(lineId, order.map((chapterId) => ({ chapterId, count: 0, planned: onLine(grid, chapterId, lineId), pov: false })));
}

/** How many scenes each entry sees: the book's points of view, most first. */
export function povCounts(project: Project, order: string[]): { id: string; scenes: number }[] {
  const counts = new Map<string, number>();
  const inBook = new Set(order);
  for (const chapter of project.chapters) {
    if (!inBook.has(chapter.id)) continue;
    for (const beat of chapter.beats) if (beat.scene?.pov) counts.set(beat.scene.pov, (counts.get(beat.scene.pov) ?? 0) + 1);
  }
  return [...counts].map(([id, scenes]) => ({ id, scenes })).sort((a, b) => b.scenes - a.scenes);
}
