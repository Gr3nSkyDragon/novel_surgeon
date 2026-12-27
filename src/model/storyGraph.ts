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
export type StoryGraph = { marks: Record<string, ChapterMark>; scenes?: Record<string, SceneMark> };

export const PARTS: { id: Part; label: string }[] = [
  { id: "beginning", label: "Beginning" },
  { id: "middle", label: "Middle" },
  { id: "end", label: "End" },
];

export const RATINGS: { value: Rating; label: string; delta: number }[] = [
  { value: 1, label: "Terrible", delta: -2 },
  { value: 2, label: "Bad", delta: -1 },
  { value: 3, label: "Mixed", delta: 0 },
  { value: 4, label: "Good", delta: 1 },
  { value: 5, label: "Amazing", delta: 2 },
];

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

function withGraph(project: Project, { marks, scenes = {} }: StoryGraph): Project {
  const some = Object.keys(scenes).length > 0;
  return { ...project, storyGraph: some || Object.keys(marks).length ? { marks, ...(some ? { scenes } : {}) } : undefined };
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
  const raw = value as { marks?: unknown; scenes?: unknown };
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
  const some = Object.keys(scenes).length > 0;
  return some || Object.keys(marks).length ? { marks, ...(some ? { scenes } : {}) } : undefined;
}
