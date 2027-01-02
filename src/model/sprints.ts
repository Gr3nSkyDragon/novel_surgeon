import { t } from "../i18n";
import type { Project } from "./types";

/**
 * Writing sprints: a timer and a word count for one sitting. Each finished
 * sprint is kept with the book it was written in; the usual length and target,
 * and how the dashboard is laid out, belong to the desk.
 */

export type SprintRecord = {
  id: string;
  /** When it started, in milliseconds since the epoch. */
  at: number;
  /** The length that was set, in minutes. */
  minutes: number;
  /** How long it actually ran, in seconds, pauses left out. */
  seconds: number;
  /** Words added to the book, less any taken out. */
  words: number;
  /** The word target, if one was set. */
  target?: number;
  /** Whether the timer ran out or the writer ended it sooner. */
  ended: "time" | "early";
};

export const SPRINT_LENGTHS = [5, 10, 15, 30, 45, 60];
/** How many sprints a book keeps: years of daily sprints, and still a small file. */
const KEPT = 1000;

/**
 * The cards of the dashboard at the top of the notes panel. The goals box
 * shows in goals dashboard mode, the others in sprint dashboard mode, and the
 * writer can put them in any order.
 */
export type DashCard = "goals" | "timer" | "words" | "pace";

export const DASH_CARDS: { id: DashCard; label: string; sprint: boolean }[] = [
  { id: "goals", label: t("Goals"), sprint: false },
  { id: "timer", label: t("Sprint Timer"), sprint: true },
  { id: "words", label: t("Words This Sprint"), sprint: true },
  { id: "pace", label: t("Sprint Pace"), sprint: true },
];

export const DEFAULT_LAYOUT: DashCard[] = DASH_CARDS.map((card) => card.id);

export type DeskSprints = { minutes: number; target: number; layout: DashCard[]; /** The timers to pick from, in minutes: the usual ones until the writer adds or removes some. */ lengths: number[] };

export const DEFAULT_DESK_SPRINTS: DeskSprints = { minutes: 15, target: 0, layout: DEFAULT_LAYOUT, lengths: SPRINT_LENGTHS };
/** The longest sprint, and the most timers kept. */
export const MAX_MINUTES = 600;
const MAX_TIMERS = 24;

/** Whole minutes, shortest first, each once. An empty list is the writer's choice and stays empty. */
export function normalizeLengths(value: unknown): number[] {
  if (!Array.isArray(value)) return SPRINT_LENGTHS;
  const lengths = value.filter((item): item is number => Number.isInteger(item) && item >= 1 && item <= MAX_MINUTES);
  return [...new Set(lengths)].sort((a, b) => a - b).slice(0, MAX_TIMERS);
}

/** Every card once, in the writer's order, with any new card at the end. */
export function normalizeLayout(value: unknown): DashCard[] {
  const known = DEFAULT_LAYOUT;
  const wanted = Array.isArray(value) ? value.filter((id): id is DashCard => known.includes(id as DashCard)) : [];
  const unique = [...new Set(wanted)];
  return [...unique, ...known.filter((id) => !unique.includes(id))];
}

export function parseDeskSprints(value: unknown): DeskSprints {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const minutes = Number(raw.minutes);
  const target = Number(raw.target);
  return {
    minutes: Number.isFinite(minutes) && minutes >= 1 ? Math.min(600, Math.round(minutes)) : DEFAULT_DESK_SPRINTS.minutes,
    target: Number.isFinite(target) && target > 0 ? Math.min(1_000_000, Math.round(target)) : 0,
    layout: normalizeLayout(raw.layout),
    lengths: normalizeLengths(raw.lengths),
  };
}

/** Move one card to a new place in the list: `index` counts the places before the move. */
export function moveCard(layout: DashCard[], id: DashCard, index: number): DashCard[] {
  const from = layout.indexOf(id);
  if (from < 0) return layout;
  const rest = layout.filter((item) => item !== id);
  const to = Math.max(0, Math.min(rest.length, index > from ? index - 1 : index));
  rest.splice(to, 0, id);
  return rest.every((item, at) => item === layout[at]) ? layout : rest;
}

/**
 * Move a card just before another, or after the last of `shown` when `before`
 * is null. Cards hidden from the dashboard keep their places among the rest.
 */
export function placeCard(layout: DashCard[], id: DashCard, before: DashCard | null, shown: DashCard[]): DashCard[] {
  if (before) return moveCard(layout, id, layout.indexOf(before));
  const last = shown.filter((card) => card !== id).at(-1);
  return last ? moveCard(layout, id, layout.indexOf(last) + 1) : layout;
}

/** Words a minute, rounded. Nothing for a sprint shorter than a few seconds. */
export function sprintPace(words: number, seconds: number): number {
  return seconds >= 5 ? Math.round((Math.max(0, words) * 60) / seconds) : 0;
}

/** 25:00, or 1:05:00 past an hour. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return hours ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}

export function addSprint(project: Project, record: SprintRecord): Project {
  return { ...project, sprints: [...(project.sprints ?? []), record].slice(-KEPT) };
}

/** Take one sprint out of the book's list. */
export function removeSprint(project: Project, id: string): Project {
  const sprints = (project.sprints ?? []).filter((record) => record.id !== id);
  return { ...project, sprints: sprints.length ? sprints : undefined };
}

export type SprintSummary = {
  count: number;
  words: number;
  /** The most words in one sprint, and the fastest pace of any sprint of five minutes or more. */
  bestWords: number;
  bestPace: number;
  averagePace: number;
  today: { count: number; words: number };
};

/** Totals and bests over a book's sprints. `today` is the writing day, as YYYY-MM-DD, with `dayOf` saying which day a sprint fell on. */
export function summarize(records: SprintRecord[], today?: string, dayOf?: (at: number) => string): SprintSummary {
  const long = records.filter((record) => record.seconds >= 300);
  const words = records.reduce((sum, record) => sum + Math.max(0, record.words), 0);
  const seconds = records.reduce((sum, record) => sum + record.seconds, 0);
  const todays = today && dayOf ? records.filter((record) => dayOf(record.at) === today) : [];
  return {
    count: records.length,
    words,
    bestWords: Math.max(0, ...records.map((record) => record.words)),
    bestPace: Math.max(0, ...long.map((record) => sprintPace(record.words, record.seconds))),
    averagePace: sprintPace(words, seconds),
    today: { count: todays.length, words: todays.reduce((sum, record) => sum + Math.max(0, record.words), 0) },
  };
}

/** Read a book's sprints from project.json, leaving out anything malformed. */
export function parseSprints(value: unknown): SprintRecord[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const number = (item: unknown) => (typeof item === "number" && Number.isFinite(item) ? item : null);
  const records = value.flatMap((item): SprintRecord[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const [at, minutes, seconds, words] = [number(raw.at), number(raw.minutes), number(raw.seconds), number(raw.words)];
    if (typeof raw.id !== "string" || at === null || minutes === null || seconds === null || words === null) return [];
    const target = number(raw.target);
    return [{ id: raw.id, at, minutes, seconds: Math.max(0, seconds), words: Math.round(words), ...(target && target > 0 ? { target } : {}), ended: raw.ended === "early" ? "early" : "time" }];
  });
  return records.length ? records.slice(-KEPT) : undefined;
}
