import { bible, entryById } from "./bible";
import { createId } from "./ids";
import { createEmptyProject, manuscriptOrder, withFilenames } from "./project";
import { ANSWERS, FORGERY, PAGES, SCRIPT, TIDYING, TUTORIAL_TITLE, WAYPOINTS, type PageKey } from "./tutorialScript";
import type { Project } from "./types";
import { cachedWordCount } from "./wordcache";

/**
 * Puck's tutorial: what comes after what, and how the app knows a thing was
 * done. It looks at the book itself, so any way of doing it counts. The words
 * are in tutorialScript.
 */

export type SceneId = Exclude<keyof typeof SCRIPT, "offer" | "leave">;
const PLANNING = ["sort", "fill", "clue", "landlord"] as const;
const WRITING = ["race", "scrap", "rent"] as const;
const EDITING = ["voice", "tidy"] as const;
const PUBLISHING = ["dress", "cover", "guestbook", "book"] as const;
const ERRANDS = [...PLANNING, ...WRITING, ...EDITING, ...PUBLISHING];
export type Task = "outline" | "room" | "suspect" | (typeof ERRANDS)[number];

/** What the tasks are measured by. */
export type Marks = { order: string; filled: number; ideas: number; people: string[]; words: number; sprints: number; goal: number; /** How the pages are dressed. */ look: string };
/** Words that count as having written something. */
const ENOUGH: Partial<Record<Task, number>> = { room: 10, scrap: 6 };

export type Tutorial = {
  /** new: never answered. left: skipped or stopped. Only "new" is ever offered. */
  status: "new" | "going" | "left" | "done";
  /** The tutorial's book: when it was made, which goes with it when it is renamed, and its place in the library. */
  made?: number;
  book?: string;
  scene: SceneId;
  writesFirst?: boolean;
  /** How the book was when the scene began. */
  before?: Marks;
  /** Errands finished. */
  did: Task[];
  /** The landlord's entry in the Story Bible. */
  landlord?: string;
  /** How the race came out. */
  race?: { you: number; puck: number };
  rent?: number;
  /** The page called a forgery. */
  accused?: string;
  /** The page Puck tidied, as it was and as he left it. */
  tidied?: Tidied;
};
export type Tidied = { id: string; before: string; after: string };

export const NEW_TUTORIAL: Tutorial = { status: "new", scene: "kind", did: [] };

export type Answer = { label: string; to: SceneId; writesFirst?: boolean; accused?: string; /** Moves the forgery to Cut Content. */ cut?: boolean };
type Step = {
  task?: Task;
  answers?: (state: Tutorial, project: Project) => Answer[];
  /** The box folds away before its last line, for looking around first. */
  look?: boolean;
  /** Where it goes on to. Nothing after it: the tutorial is over. */
  next?: (state: Tutorial) => SceneId;
  /** Where "Skip this part" goes, when not to `next`. */
  skip?: SceneId;
  /** The waypoint that is reached here. */
  reach?: (typeof WAYPOINTS)[number];
};

const first = ({ writesFirst }: Tutorial): SceneId => (writesFirst ? "fill" : "sort");
const hub = (): SceneId => "hub";
const desk = (): SceneId => "desk";
const bench = (): SceneId => "bench";
const counter = (): SceneId => "counter";
const left = (tasks: readonly (typeof ERRANDS)[number][], did: Task[]): Answer[] => tasks.filter((task) => !did.includes(task)).map((task) => ({ label: ANSWERS[task], to: task }));

export const STEPS: Record<SceneId, Step> = {
  kind: {
    answers: () => [
      { label: ANSWERS.planner, to: "outline", writesFirst: false },
      { label: ANSWERS.planster, to: "which" },
      { label: ANSWERS.pantser, to: "room", writesFirst: true },
    ],
    skip: "outline",
  },
  which: {
    answers: () => [
      { label: ANSWERS.planning, to: "outline", writesFirst: false },
      { label: ANSWERS.writing, to: "room", writesFirst: true },
    ],
    skip: "outline",
  },
  outline: { task: "outline", next: first },
  sort: { task: "sort", next: () => "sorted", skip: "hub" },
  sorted: { next: hub },
  fill: { task: "fill", next: () => "filled", skip: "hub" },
  filled: { next: hub },
  clue: { task: "clue", next: () => "clued", skip: "hub" },
  clued: { next: hub },
  landlord: { task: "landlord", next: () => "named", skip: "hub" },
  named: { next: hub },
  hub: {
    answers: ({ did }) => [...left(PLANNING, did), { label: ANSWERS.planned, to: "planned" as const }],
    skip: "planned",
  },
  planned: { reach: "Plan", next: ({ writesFirst }) => (writesFirst ? "suspect" : "room") },
  room: { task: "room", next: () => "roomed", skip: "desk" },
  roomed: { next: desk },
  race: { task: "race", next: ({ race }) => (race && race.you >= race.puck ? "won" : "lost"), skip: "desk" },
  won: { next: desk },
  lost: { next: desk },
  scrap: { task: "scrap", next: () => "scrapped", skip: "desk" },
  scrapped: { next: desk },
  rent: { task: "rent", next: () => "rented", skip: "desk" },
  rented: { next: desk },
  desk: {
    answers: ({ did }) => [...left(WRITING, did), { label: ANSWERS.written, to: "written" as const }],
    skip: "written",
  },
  written: { reach: "Write", next: ({ writesFirst }) => (writesFirst ? "outline" : "suspect") },
  suspect: { task: "suspect", next: () => "accuse", skip: "bench" },
  accuse: {
    look: true,
    answers: (_, project) => suspects(project).map(({ id, title }) => ({ label: title.trim() || "Untitled chapter", to: id === pageId(project, FORGERY) ? "caught" : "wrong", accused: id })),
    skip: "bench",
  },
  wrong: { next: () => "accuse", skip: "bench" },
  caught: {
    answers: () => [
      { label: ANSWERS.keep, to: "bench" },
      { label: ANSWERS.cut, to: "bench", cut: true },
    ],
    skip: "bench",
  },
  bench: {
    answers: ({ did }) => [...left(EDITING, did), { label: ANSWERS.edited, to: "edited" as const }],
    skip: "edited",
  },
  voice: { task: "voice", next: () => "voiced", skip: "bench" },
  voiced: { next: bench },
  tidy: { task: "tidy", next: () => "tidied", skip: "bench" },
  tidied: { next: bench },
  edited: { reach: "Edit", next: () => "pack" },
  pack: { next: counter },
  dress: { task: "dress", next: () => "dressed", skip: "counter" },
  dressed: { next: counter },
  cover: { task: "cover", next: () => "covered", skip: "counter" },
  covered: { next: counter },
  guestbook: { task: "guestbook", next: () => "signed", skip: "counter" },
  signed: { next: counter },
  book: { task: "book", next: () => "booked", skip: "counter" },
  booked: { next: counter },
  counter: {
    answers: ({ did }) => [...left(PUBLISHING, did), { label: ANSWERS.farewell, to: "farewell" as const }],
    skip: "farewell",
  },
  farewell: { reach: "Publish", next: () => "end" },
  end: {},
};

/** One of the pages Puck brought, by its key. Books made before pages had one go by the title. */
export function pageId(project: Project, key: PageKey): string | undefined {
  const { title } = PAGES.find((page) => page.key === key)!;
  return (project.chapters.find(({ id }) => id === `puck_${key}`) ?? project.chapters.find((chapter) => chapter.title === title))?.id;
}

/** The pages that could be the forgery: all Puck brought but the reader's own, in the book's order. */
export function suspects(project: Project): { id: string; title: string }[] {
  const brought = PAGES.filter(({ key }) => key !== "room").map(({ key }) => pageId(project, key));
  return manuscriptOrder(project).filter((id) => brought.includes(id)).map((id) => project.chapters.find((chapter) => chapter.id === id)!);
}

/** What Puck would do to a page: the reader's own if there is anything on it, or else the first with words. */
export function tidyUp(project: Project, texts: Record<string, string>): Tidied | null {
  const order = manuscriptOrder(project);
  const room = pageId(project, "room");
  const id = [room, ...order].find((item) => item && order.includes(item) && texts[item]?.trim());
  if (!id) return null;
  const before = texts[id];
  const grand = before.replace(/\p{L}+/gu, (word) => (Object.hasOwn(TIDYING.swaps, word) ? TIDYING.swaps[word] : word));
  return { id, before, after: `${TIDYING.first}\n\n${grand.trim()}\n\n${TIDYING.last}` };
}

const bare = (prose: string | undefined) => (prose ?? "").replace(/\s+/g, " ").trim();
/** Whether a page has the words it had before Puck tidied it, however they got there. */
export const isBack = ({ tidied }: Tutorial, texts: Record<string, string>): boolean => !!tidied && bare(texts[tidied.id]) === bare(tidied.before);
/** Whether a page is still just as Puck left it. */
export const isTidied = ({ tidied }: Tutorial, texts: Record<string, string>): boolean => !!tidied && bare(texts[tidied.id]) === bare(tidied.after);

/** Where skipping goes. Null when there is nothing left to skip to. */
export const skipTo = (state: Tutorial): SceneId | null => STEPS[state.scene].skip ?? STEPS[state.scene].next?.(state) ?? null;

/** What Puck says. The landlord goes by the name they have now, in case it was still being typed. */
export function linesOf(state: Tutorial, project: Project): string[] {
  const name = (state.landlord && entryById(project, state.landlord)?.name.trim()) || "Nobody";
  const titleOf = (id?: string) => project.chapters.find((chapter) => chapter.id === id)?.title.trim() || "Untitled chapter";
  const { you = 0, puck = 0 } = state.race ?? {};
  const said = { landlord: name, you, puck, rent: state.rent ?? 0, page: titleOf(state.accused), tidied: titleOf(state.tidied?.id) };
  return SCRIPT[state.scene].map((line) => line.replace(/\{(landlord|you|puck|rent|page|tidied)\}/g, (_, key: keyof typeof said) => said[key].toLocaleString()));
}

/** `goal` is the daily goal, which belongs to the app and not the book. */
export function marksOf(project: Project, texts: Record<string, string>, goal: number): Marks {
  const { entries } = bible(project);
  return {
    order: manuscriptOrder(project).join(" "),
    filled: entries.length + project.chapters.reduce((sum, chapter) => sum + chapter.beats.filter((beat) => beat.scene).length, 0),
    ideas: project.boards.reduce((sum, board) => sum + board.nodes.length, 0),
    people: entries.filter((entry) => entry.kind === "character" && entry.name.trim()).map((entry) => entry.id),
    words: manuscriptOrder(project).reduce((sum, id) => sum + cachedWordCount(texts[id] ?? ""), 0),
    sprints: project.sprints?.length ?? 0,
    goal,
    look: JSON.stringify(project.theme.page ?? {}),
  };
}

/** What is going on around the book. heard: something was read aloud in this scene. back: the tidied page has its own words again. covered: a cover was saved. signed: today is in the mood log. made: the book was previewed or exported. */
export type Here = { view: string; heard?: boolean; back?: boolean; covered?: boolean; signed?: boolean; made?: boolean };

export function taskDone(task: Task, before: Marks | undefined, now: Marks, { view, heard, back, covered, signed, made }: Here): boolean {
  if (task === "outline") return view === "outline";
  if (task === "suspect") return view === "analysis";
  if (task === "voice") return !!heard;
  if (task === "tidy") return !!back;
  if (task === "cover") return !!covered;
  if (task === "guestbook") return !!signed;
  if (task === "book") return !!made;
  if (!before) return false;
  if (task === "sort") return now.order !== before.order;
  if (task === "fill") return now.filled > before.filled;
  if (task === "clue") return now.ideas > before.ideas;
  if (task === "landlord") return now.people.some((id) => !before.people.includes(id));
  if (task === "dress") return now.look !== before.look;
  if (task === "race") return now.sprints > before.sprints;
  if (task === "rent") return now.goal > 0 && now.goal !== before.goal;
  return now.words >= before.words + ENOUGH[task]!;
}

/**
 * Puck's words so far in the race. He keeps close to the reader, now a little
 * ahead and now a little behind, and never takes a word back.
 */
export function puckWords(before: number, you: number, seconds: number): number {
  return Math.max(before, Math.floor(Math.max(0, you) * (0.97 + 0.12 * Math.sin(seconds / 19)) + Math.min(6, seconds / 10)));
}

/** On to a scene, remembering how the book is as it begins. */
export const enter = (state: Tutorial, scene: SceneId, now: Marks): Tutorial => ({ ...state, scene, before: now });

/** The scene's task is done. */
export function finishTask(state: Tutorial, now: Marks, race?: Tutorial["race"]): Tutorial {
  const { task, next } = STEPS[state.scene];
  if (!task || !next) return state;
  const added = task === "landlord" ? now.people.find((id) => !state.before?.people.includes(id)) : undefined;
  const after: Tutorial = {
    ...state,
    did: ERRANDS.filter((item) => item === task || state.did.includes(item)),
    landlord: added ?? state.landlord,
    race: task === "race" ? race : state.race,
    rent: task === "rent" ? now.goal : state.rent,
  };
  return enter(after, next(after), now);
}

/** The book the tutorial is played in. */
export function createTutorialBook(): { project: Project; texts: Record<string, string> } {
  const { project } = createEmptyProject(TUTORIAL_TITLE);
  const texts: Record<string, string> = {};
  const chapters = PAGES.map(({ key, title, synopsis, prose }) => {
    const id = `puck_${key}`;
    texts[id] = prose;
    return { id, title, synopsis, filename: "", colorTagId: null, beats: [] };
  });
  const book: Project = {
    ...project,
    chapters,
    acts: [{ ...project.acts[0], chapterIds: chapters.map(({ id }) => id) }],
    goals: { milestones: WAYPOINTS.map((name) => ({ id: createId("milestone"), name })) },
  };
  return { project: withFilenames(book).project, texts };
}

/** Checks a waypoint off in the book's Milestones. */
export function reachWaypoint(project: Project, name: string, day: string): Project {
  const milestones = project.goals?.milestones;
  if (!milestones?.some((item) => item.name === name && !item.done)) return project;
  return { ...project, goals: { ...project.goals, milestones: milestones.map((item) => (item.name === name && !item.done ? { ...item, done: day } : item)) } };
}

export function parseTutorial(value: unknown): Tutorial {
  if (!value || typeof value !== "object") return NEW_TUTORIAL;
  const raw = value as Partial<Tutorial>;
  if (!["going", "left", "done"].includes(raw.status ?? "")) return NEW_TUTORIAL;
  const { before, race, tidied } = raw;
  const counts = [before?.filled, before?.ideas, before?.words, before?.sprints, before?.goal];
  return {
    status: raw.status!,
    made: typeof raw.made === "number" ? raw.made : undefined,
    book: typeof raw.book === "string" ? raw.book : undefined,
    scene: typeof raw.scene === "string" && Object.hasOwn(STEPS, raw.scene) ? raw.scene : "kind",
    writesFirst: raw.writesFirst === true,
    before: before && typeof before.order === "string" && typeof before.look === "string" && Array.isArray(before.people) && counts.every((count) => typeof count === "number") ? before : undefined,
    did: Array.isArray(raw.did) ? ERRANDS.filter((task) => raw.did!.includes(task)) : [],
    landlord: typeof raw.landlord === "string" ? raw.landlord : undefined,
    race: typeof race?.you === "number" && typeof race.puck === "number" ? race : undefined,
    rent: typeof raw.rent === "number" ? raw.rent : undefined,
    accused: typeof raw.accused === "string" ? raw.accused : undefined,
    tidied: [tidied?.id, tidied?.before, tidied?.after].every((part) => typeof part === "string") ? tidied : undefined,
  };
}
