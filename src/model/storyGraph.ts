import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * Idea Garden > Story Graph: how each chapter leaves things, good or bad, and
 * which way they are heading at its end, added up chapter by chapter into the
 * rise and fall of the whole novel.
 */
export type Rating = 1 | 2 | 3 | 4 | 5;
/** Which way things are heading by the end of the chapter. */
export type Turn = "up" | "down";
export type ChapterMark = { rating?: Rating; turn?: Turn };
export type StoryGraph = { marks: Record<string, ChapterMark> };

export const RATINGS: { value: Rating; label: string; delta: number }[] = [
  { value: 1, label: "Terrible", delta: -2 },
  { value: 2, label: "Bad", delta: -1 },
  { value: 3, label: "Mixed", delta: 0 },
  { value: 4, label: "Good", delta: 1 },
  { value: 5, label: "Amazing", delta: 2 },
];

export const TURNS: { value: Turn; label: string }[] = [
  { value: "up", label: "Ascending" },
  { value: "down", label: "Descending" },
];

export function storyGraph(project: Project): StoryGraph {
  return project.storyGraph ?? { marks: {} };
}

export function ratingOf(value: Rating | undefined) {
  return RATINGS.find((item) => item.value === value);
}

function setMark(project: Project, chapterId: string, patch: ChapterMark): Project {
  const marks = { ...storyGraph(project).marks };
  const next: ChapterMark = { ...marks[chapterId], ...patch };
  for (const key of Object.keys(next) as (keyof ChapterMark)[]) if (next[key] === undefined) delete next[key];
  if (Object.keys(next).length) marks[chapterId] = next;
  else delete marks[chapterId];
  return { ...project, storyGraph: Object.keys(marks).length ? { marks } : undefined };
}

/** Rates a chapter, or clears its rating. */
export function setRating(project: Project, chapterId: string, rating: Rating | undefined): Project {
  return setMark(project, chapterId, { rating });
}

export function setTurn(project: Project, chapterId: string, turn: Turn | undefined): Project {
  return setMark(project, chapterId, { turn });
}

export type GraphPoint = {
  chapterId: string;
  rating?: Rating;
  turn?: Turn;
  /** What this chapter adds: Terrible −2 to Amazing +2, nothing until it is rated. */
  delta: number;
  /** The running total before and after the chapter. */
  before: number;
  after: number;
};

/** Every manuscript chapter in reading order, with the running total of good and bad through it. */
export function graphPoints(project: Project): GraphPoint[] {
  const { marks } = storyGraph(project);
  let total = 0;
  return manuscriptOrder(project).map((chapterId) => {
    const { rating, turn } = marks[chapterId] ?? {};
    const delta = ratingOf(rating)?.delta ?? 0;
    const before = total;
    total += delta;
    return { chapterId, rating, turn, delta, before, after: total };
  });
}

export type GraphSummary = { rated: number; end: number; high: GraphPoint | null; low: GraphPoint | null };

/** How far along the rating is, where the story ends up, and its best and worst moments. */
export function graphSummary(points: GraphPoint[]): GraphSummary {
  const rated = points.filter((point) => point.rating);
  let high: GraphPoint | null = null;
  let low: GraphPoint | null = null;
  for (const point of rated) {
    if (!high || point.after > high.after) high = point;
    if (!low || point.after < low.after) low = point;
  }
  return { rated: rated.length, end: points.at(-1)?.after ?? 0, high, low };
}

/**
 * The line through the chapters as one SVG path. Each chapter runs from its
 * running total before to after; its turn bends the end of its stretch, so a
 * bad chapter that ends on an upturn dips below where it lands and climbs back
 * to it. Neighbors join smoothly. `x` and `y` place a chapter boundary and a
 * total on the drawing.
 */
export function graphPath(points: GraphPoint[], x: (index: number) => number, y: (total: number) => number, bend = 0.75): string {
  if (!points.length) return "";
  const lean = (turn: Turn | undefined) => (turn === "up" ? bend : turn === "down" ? -bend : 0);
  const parts = [`M${x(0)},${y(points[0].before)}`];
  points.forEach((point, index) => {
    const x0 = x(index);
    const x1 = x(index + 1);
    const third = (x1 - x0) / 3;
    // Leaving the last chapter's end the way it was heading, arriving at this one's the way it turns.
    const leaving = lean(points[index - 1]?.turn);
    const arriving = lean(point.turn);
    parts.push(`C${x0 + third},${y(point.before + leaving)} ${x1 - third},${y(point.after - arriving)} ${x1},${y(point.after)}`);
  });
  return parts.join(" ");
}

/** Read the Story Graph back from project.json, keeping only marks on chapters the book has. */
export function parseStoryGraph(value: unknown, chapterIds: string[]): StoryGraph | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = (value as { marks?: unknown }).marks;
  if (!raw || typeof raw !== "object") return undefined;
  const known = new Set(chapterIds);
  const marks: Record<string, ChapterMark> = {};
  for (const [id, item] of Object.entries(raw as Record<string, unknown>)) {
    if (!known.has(id) || !item || typeof item !== "object") continue;
    const { rating, turn } = item as Record<string, unknown>;
    const mark: ChapterMark = {};
    if (typeof rating === "number" && RATINGS.some((entry) => entry.value === rating)) mark.rating = rating as Rating;
    if (turn === "up" || turn === "down") mark.turn = turn;
    if (Object.keys(mark).length) marks[id] = mark;
  }
  return Object.keys(marks).length ? { marks } : undefined;
}
