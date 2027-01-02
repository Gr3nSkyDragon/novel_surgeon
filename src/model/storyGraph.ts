import { t } from "../i18n";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * Idea Garden > Story Graph, at three sizes. A scene is rated at its beginning,
 * middle and end. How it ends rates one part of its chapter, and a part with
 * several scenes takes their average. How the chapter ends is added up, chapter
 * by chapter, into the rise and fall of the whole novel, and the step from its
 * middle to its end says which way it is heading.
 */
export type Rating = 1 | 2 | 3 | 4 | 5;
export type Part = "beginning" | "middle" | "end";
export type Arc = Partial<Record<Part, Rating>>;
/** Which way things are heading by the end of the chapter. */
export type Turn = "up" | "down";
export type Heading = Turn | "level";
/**
 * What the writer set on the chapter itself. `rating` is its end. `turn` is
 * from books made before chapters had a middle, and is used until there is one.
 */
export type ChapterMark = { beginning?: Rating; middle?: Rating; rating?: Rating; turn?: Turn };
/** A scene's ratings, by the id of its beat, and the part of the chapter it was put in. */
export type SceneMark = Arc & { part?: Part };
export type StoryGraph = { marks: Record<string, ChapterMark>; scenes?: Record<string, SceneMark>; /** One of Vonnegut's shapes, drawn behind the line to compare it with. */ shape?: StoryShapeId };

export const PARTS: { id: Part; label: string }[] = [
  { id: "beginning", label: t("Beginning") },
  { id: "middle", label: t("Middle") },
  { id: "end", label: t("End") },
];

export const RATINGS: { value: Rating; label: string; delta: number }[] = [
  { value: 1, label: t("Terrible"), delta: -2 },
  { value: 2, label: t("Bad"), delta: -1 },
  { value: 3, label: t("Mixed"), delta: 0 },
  { value: 4, label: t("Good"), delta: 1 },
  { value: 5, label: t("Amazing"), delta: 2 },
];

export type StoryShapeId = "man-in-a-hole" | "boy-meets-girl" | "cinderella" | "bad-to-worse" | "creation" | "old-testament" | "new-testament" | "which-way";
/** `points` are how far through the story, 0 to 1, and how good or bad things are, 1 to -1. */
export type StoryShape = { id: StoryShapeId; name: string; about: string; points: [t: number, v: number][] };

/** Kurt Vonnegut's shapes of stories. */
export const STORY_SHAPES: StoryShape[] = [
  { id: "man-in-a-hole", name: t("Man in a Hole"), about: t("Falls into trouble, and climbs out better off."), points: [[0, 0.1], [0.35, -0.8], [0.7, 0], [1, 0.7]] },
  { id: "boy-meets-girl", name: t("Boy Meets Girl"), about: t("Finds something wonderful, loses it, and gets it back."), points: [[0, 0], [0.3, 0.7], [0.65, -0.7], [1, 0.85]] },
  { id: "cinderella", name: t("Cinderella"), about: t("Rises from misery, loses it all at midnight, then wins for good."), points: [[0, -0.8], [0.25, -0.4], [0.55, 0.65], [0.75, -0.85], [1, 1]] },
  { id: "bad-to-worse", name: t("From Bad to Worse"), about: t("Starts low and keeps sinking."), points: [[0, -0.2], [0.35, -0.45], [0.7, -0.75], [1, -1]] },
  { id: "creation", name: t("Creation Story"), about: t("Rises steadily from nothing."), points: [[0, -0.9], [0.33, -0.3], [0.66, 0.35], [1, 0.9]] },
  { id: "old-testament", name: t("Old Testament"), about: t("Rises steadily, then falls for good."), points: [[0, -0.7], [0.4, 0.2], [0.65, 0.85], [0.8, -0.75], [1, -0.9]] },
  { id: "new-testament", name: t("New Testament"), about: t("Rises, falls suddenly, then climbs higher than ever."), points: [[0, -0.7], [0.35, 0.2], [0.55, 0.75], [0.72, -0.8], [1, 1]] },
  { id: "which-way", name: t("Which Way Is Up?"), about: t("Never says what is good news and what is bad."), points: [[0, 0], [0.25, 0.12], [0.5, -0.1], [0.75, 0.1], [1, 0]] },
];
export const storyShape = (id: unknown): StoryShape | undefined => STORY_SHAPES.find((shape) => shape.id === id);

export const HEADINGS: Record<Heading, string> = { up: "↗ Ascending", down: "↘ Descending", level: "→ Level" };

export function storyGraph(project: Project): StoryGraph {
  return project.storyGraph ?? { marks: {} };
}

export function ratingOf(value: Rating | undefined) {
  return RATINGS.find((item) => item.value === value);
}

/** The marks with one changed, or taken out once nothing is left in it. */
function patched<T extends object>(marks: Record<string, T>, id: string, patch: Partial<T>): Record<string, T> {
  const next = Object.fromEntries(Object.entries({ ...marks[id], ...patch }).filter(([, value]) => value !== undefined)) as T;
  const { [id]: _, ...rest } = marks;
  return Object.keys(next).length ? { ...rest, [id]: next } : rest;
}

/** The graph without its empty parts, or nothing when all of it is. */
function trimmed({ marks, scenes = {}, shape }: StoryGraph): StoryGraph | undefined {
  const some = Object.keys(scenes).length > 0;
  return some || shape || Object.keys(marks).length ? { marks, ...(some ? { scenes } : {}), ...(shape ? { shape } : {}) } : undefined;
}

const withGraph = (project: Project, graph: StoryGraph): Project => ({ ...project, storyGraph: trimmed(graph) });

/** Chooses the shape drawn behind the line, or none. The ratings stay as they are. */
export function setStoryShape(project: Project, shape: StoryShapeId | undefined): Project {
  return withGraph(project, { ...storyGraph(project), shape });
}

/** Rates one part of a chapter by hand, or clears it. */
export function setRating(project: Project, chapterId: string, part: Part, rating: Rating | undefined): Project {
  const graph = storyGraph(project);
  const patch: ChapterMark = part === "end" ? { rating } : part === "middle" ? { middle: rating, turn: undefined } : { beginning: rating };
  return withGraph(project, { ...graph, marks: patched(graph.marks, chapterId, patch) });
}

/** Rates a scene, or puts it in a part of its chapter. */
export function setSceneMark(project: Project, beatId: string, patch: SceneMark): Project {
  const graph = storyGraph(project);
  return withGraph(project, { ...graph, scenes: patched(graph.scenes ?? {}, beatId, patch) });
}

/** The scenes of a chapter in order, by the ids of their beats. One that is only written has none. */
export type SceneIds = (string | undefined)[];

/** Where a scene goes until the writer says: the first begins the chapter, the last ends it, the rest are its middle. */
export function usualPart(index: number, count: number): Part {
  return index === count - 1 ? "end" : index === 0 ? "beginning" : "middle";
}

export function scenePart(project: Project, scenes: SceneIds, index: number): Part {
  const id = scenes[index];
  return (id && storyGraph(project).scenes?.[id]?.part) || usualPart(index, scenes.length);
}

/** The average, to the nearest whole rating. */
export function averageRating(ratings: Rating[]): Rating | undefined {
  return ratings.length ? (Math.round(ratings.reduce<number>((sum, rating) => sum + rating, 0) / ratings.length) as Rating) : undefined;
}

export function headingOf({ middle, end }: Arc): Heading | undefined {
  if (!middle || !end) return undefined;
  return end > middle ? "up" : end < middle ? "down" : "level";
}

export type ChapterArc = { arc: Arc; /** How many rated scenes set each part. With none, it is rated by hand. */ from: Record<Part, number>; heading?: Heading };

export function chapterArc(project: Project, chapterId: string, scenes: SceneIds): ChapterArc {
  const graph = storyGraph(project);
  const mark = graph.marks[chapterId] ?? {};
  const ends: Record<Part, Rating[]> = { beginning: [], middle: [], end: [] };
  scenes.forEach((id, index) => {
    const end = id && graph.scenes?.[id]?.end;
    if (end) ends[scenePart(project, scenes, index)].push(end);
  });
  const arc: Arc = {
    beginning: averageRating(ends.beginning) ?? mark.beginning,
    middle: averageRating(ends.middle) ?? mark.middle,
    end: averageRating(ends.end) ?? mark.rating,
  };
  return { arc, from: { beginning: ends.beginning.length, middle: ends.middle.length, end: ends.end.length }, heading: arc.middle ? headingOf(arc) : mark.turn };
}

export type GraphPoint = {
  chapterId: string;
  /** How it ends. */
  rating?: Rating;
  heading?: Heading;
  arc: Arc;
  /** Its scenes set how it ends. */
  fromScenes: boolean;
  /** What this chapter adds: Terrible −2 to Amazing +2, nothing until it is rated. */
  delta: number;
  /** The running total before and after the chapter. */
  before: number;
  after: number;
};

const beatScenes = (project: Project, chapterId: string): SceneIds => project.chapters.find((chapter) => chapter.id === chapterId)?.beats.map((beat) => beat.id) ?? [];

/**
 * Every manuscript chapter in reading order, with the running total of good
 * and bad through it. `scenes` gives each chapter's scenes, where the words
 * have some that are not in the outline.
 */
export function graphPoints(project: Project, scenes: (chapterId: string) => SceneIds = (id) => beatScenes(project, id)): GraphPoint[] {
  let total = 0;
  return manuscriptOrder(project).map((chapterId) => {
    const { arc, from, heading } = chapterArc(project, chapterId, scenes(chapterId));
    const delta = ratingOf(arc.end)?.delta ?? 0;
    const before = total;
    total += delta;
    return { chapterId, rating: arc.end, heading, arc, fromScenes: from.end > 0, delta, before, after: total };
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
  const lean = (turn: Heading | undefined) => (turn === "up" ? bend : turn === "down" ? -bend : 0);
  const parts = [`M${x(0)},${y(points[0].before)}`];
  points.forEach((point, index) => {
    const x0 = x(index);
    const x1 = x(index + 1);
    const third = (x1 - x0) / 3;
    // Leaving the last chapter's end the way it was heading, arriving at this one's the way it turns.
    const leaving = lean(points[index - 1]?.heading);
    const arriving = lean(point.heading);
    parts.push(`C${x0 + third},${y(point.before + leaving)} ${x1 - third},${y(point.after - arriving)} ${x1},${y(point.after)}`);
  });
  return parts.join(" ");
}

/**
 * A story shape as one smooth SVG path from `x0` to `x1`, with the best of
 * fortune at `yTop` and the worst at `yBottom`. The line levels off at each
 * peak and low, so it never swings past them.
 */
export function shapePath({ points }: StoryShape, x0: number, x1: number, yTop: number, yBottom: number): string {
  const round = (value: number) => Math.round(value * 100) / 100;
  const x = (t: number) => round(x0 + t * (x1 - x0));
  const y = (v: number) => round(yTop + ((1 - v) / 2) * (yBottom - yTop));
  const slopes = points.slice(1).map(([t, v], at) => (v - points[at][1]) / (t - points[at][0]));
  // Between two slopes the same way, one no steeper than either allows; at a turn, level.
  const lean = points.map((_, at) => {
    const [before, after] = [slopes[at - 1] ?? slopes[at], slopes[at] ?? slopes[at - 1]];
    return before * after > 0 ? (2 * before * after) / (before + after) : 0;
  });
  return points
    .map(([t, v], at) => {
      if (!at) return `M${x(t)},${y(v)}`;
      const [t0, v0] = points[at - 1];
      const third = (t - t0) / 3;
      return `C${x(t0 + third)},${y(v0 + lean[at - 1] * third)} ${x(t - third)},${y(v - lean[at] * third)} ${x(t)},${y(v)}`;
    })
    .join(" ");
}

/** The line through a chapter's or a scene's rated parts, three across and five up, as an SVG path in a 3 by 5 box. */
export function arcPath(arc: Arc): string {
  const spots = PARTS.flatMap(({ id }, at) => (arc[id] ? [[at + 0.5, 5.5 - arc[id]]] : []));
  return spots
    .map(([x, y], at) => {
      if (!at) return `M${x},${y}`;
      const [x0, y0] = spots[at - 1];
      const half = (x0 + x) / 2;
      return `C${half},${y0} ${half},${y} ${x},${y}`;
    })
    .join(" ");
}

/** Read the Story Graph back from project.json, keeping only marks on chapters and scenes the book has. */
export function parseStoryGraph(value: unknown, chapterIds: string[], beatIds: string[] = []): StoryGraph | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as { marks?: unknown; scenes?: unknown; shape?: unknown };
  const rating = (item: unknown) => RATINGS.find((entry) => entry.value === item)?.value;
  const read = <T extends object>(from: unknown, ids: string[], one: (item: Record<string, unknown>) => T): Record<string, T> => {
    const known = new Set(ids);
    let marks: Record<string, T> = {};
    for (const [id, item] of Object.entries(from && typeof from === "object" ? from : {})) {
      if (known.has(id) && item && typeof item === "object") marks = patched(marks, id, one(item as Record<string, unknown>));
    }
    return marks;
  };
  const marks = read(raw.marks, chapterIds, (item): ChapterMark => ({
    beginning: rating(item.beginning),
    middle: rating(item.middle),
    rating: rating(item.rating),
    turn: item.turn === "up" || item.turn === "down" ? item.turn : undefined,
  }));
  const scenes = read(raw.scenes, beatIds, (item): SceneMark => ({
    beginning: rating(item.beginning),
    middle: rating(item.middle),
    end: rating(item.end),
    part: PARTS.find((part) => part.id === item.part)?.id,
  }));
  return trimmed({ marks, scenes, shape: storyShape(raw.shape)?.id });
}
