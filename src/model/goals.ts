import { t, tn } from "../i18n";
/**
 * Writing goals. The daily goal and the hour the writing day ends belong to
 * the desk. The book goal and each day's tally belong to the book.
 *
 * A writing day can end after midnight: if the clock is before that hour, the
 * day is still yesterday, as NEO does. Hour 0 is midnight.
 */

export type DayTally = { start: number; end: number };

/** A point on the way to a finished book. Without a target, the writer ticks it off. */
export type Milestone = {
  id: string;
  name: string;
  /** The day to have it done by, as YYYY-MM-DD. */
  due?: string;
  /** Words in the book, or chapters finished. */
  target?: { of: "words" | "chapters"; count: number };
  /** The day it was reached. It stays reached if words are cut afterwards. */
  done?: string;
};

/** How far the book is: its words, and its finished chapters. */
export type BookProgress = { words: number; chapters: number };

export type BookGoals = {
  wordGoal?: number;
  milestones?: Milestone[];
  days?: Record<string, DayTally>;
};

export type DeskGoals = {
  dailyGoal: number;
  /** Hour the writing day ends, 0–23. 0 is midnight; 1–23 can fall after midnight. */
  dayEndsAt: number;
};

export const DEFAULT_DESK_GOALS: DeskGoals = { dailyGoal: 0, dayEndsAt: 0 };

/** The writing day a moment belongs to, as YYYY-MM-DD. */
export function writingDay(now = new Date(), dayEndsAt = 0): string {
  const date = new Date(now);
  const hour = clampHour(dayEndsAt);
  if (date.getHours() < hour) date.setDate(date.getDate() - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function clampHour(value: unknown): number {
  const hour = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(hour)) return 0;
  return Math.max(0, Math.min(23, Math.round(hour)));
}

export function clampGoal(value: unknown): number {
  const goal = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(goal) || goal < 0) return 0;
  return Math.round(goal);
}

export function dayWords(entry: DayTally | undefined): number {
  if (!entry || !Number.isFinite(entry.start) || !Number.isFinite(entry.end)) return 0;
  return Math.max(0, entry.end - entry.start);
}

/** Record the book's word count for this writing day. Opening a book seeds the day without counting those words as written. */
export function noteDay(goals: BookGoals | undefined, day: string, total: number, seed = false): BookGoals {
  const days = { ...(goals?.days ?? {}) };
  const entry = days[day];
  if (!entry || seed) days[day] = { start: entry && !seed ? entry.start : total, end: total };
  else days[day] = { start: entry.start, end: total };
  return { ...goals, days };
}

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

/** Whole days from one day to another, whatever the clocks do in between. */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export const targetMet = ({ target }: Milestone, progress: BookProgress) => !!target && target.count > 0 && progress[target.of] >= target.count;

/** Write down the day on any milestone the book has just reached. The same goals come back when there is none. */
export function reachMilestones(goals: BookGoals, progress: BookProgress, day: string): BookGoals {
  if (!goals.milestones?.some((item) => !item.done && targetMet(item, progress))) return goals;
  return { ...goals, milestones: goals.milestones.map((item) => (!item.done && targetMet(item, progress) ? { ...item, done: day } : item)) };
}

export type MilestoneRow = {
  milestone: Milestone;
  reached: boolean;
  /** 0 to 100, for one with a target. */
  percent?: number;
  /** Days until it is due: 0 is today, and less than 0 is late. */
  daysLeft?: number;
  /** What to write each day, today included, to be there in time. */
  perDay?: number;
};

/** The milestones with how each is going: the next one due first, those without a date after, and the reached ones last. */
export function milestoneRows(goals: BookGoals | undefined, progress: BookProgress, today: string): MilestoneRow[] {
  const rows = (goals?.milestones ?? []).map((milestone): MilestoneRow => {
    const { target, due } = milestone;
    const reached = !!milestone.done || targetMet(milestone, progress);
    const daysLeft = due ? daysBetween(today, due) : undefined;
    const left = target ? target.count - progress[target.of] : 0;
    return {
      milestone,
      reached,
      // Rounded down, so it never says 100% with words still to go.
      ...(target && target.count > 0 ? { percent: reached ? 100 : Math.min(100, Math.floor((progress[target.of] / target.count) * 100)) } : {}),
      ...(daysLeft !== undefined ? { daysLeft } : {}),
      ...(!reached && target?.of === "words" && left > 0 && daysLeft !== undefined && daysLeft >= 0 ? { perDay: Math.ceil(left / (daysLeft + 1)) } : {}),
    };
  });
  return rows.sort((a, b) => Number(a.reached) - Number(b.reached) || (a.milestone.due ?? "9999").localeCompare(b.milestone.due ?? "9999"));
}

/** How a milestone stands, in a few words. */
export function milestoneNote({ milestone, reached, daysLeft, perDay }: MilestoneRow): string {
  const day = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  if (reached) return milestone.done ? t("Reached {day}", { day: day(milestone.done) }) : t("Reached");
  if (daysLeft === undefined) return "";
  const when = daysLeft < 0 ? `${-daysLeft} ${daysLeft === -1 ? "day" : "days"} late` : daysLeft === 0 ? t("Due today") : tn(daysLeft, "Due tomorrow", "{daysLeft} days left", { daysLeft });
  return perDay ? t("{when}, {perDay} words a day", { when, perDay: perDay.toLocaleString() }) : when;
}

function parseMilestones(value: unknown): Milestone[] {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : []).flatMap((item): Milestone[] => {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id || seen.has(item.id)) return [];
    seen.add(item.id);
    const of = item.target?.of;
    return [{
      id: item.id,
      name: typeof item.name === "string" ? item.name : "",
      ...(isDay(item.due) ? { due: item.due } : {}),
      ...(of === "words" || of === "chapters" ? { target: { of, count: clampGoal(item.target.count) } } : {}),
      ...(isDay(item.done) ? { done: item.done } : {}),
    }];
  });
}

export function parseBookGoals(value: unknown): BookGoals | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as { wordGoal?: unknown; days?: unknown; milestones?: unknown };
  const goals: BookGoals = {};
  const wordGoal = clampGoal(raw.wordGoal);
  if (wordGoal) goals.wordGoal = wordGoal;
  const milestones = parseMilestones(raw.milestones);
  if (milestones.length) goals.milestones = milestones;
  if (raw.days && typeof raw.days === "object") {
    const days: Record<string, DayTally> = {};
    for (const [day, entry] of Object.entries(raw.days as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !entry || typeof entry !== "object") continue;
      const tally = entry as { start?: unknown; end?: unknown };
      if (typeof tally.start !== "number" || typeof tally.end !== "number") continue;
      days[day] = { start: tally.start, end: tally.end };
    }
    if (Object.keys(days).length) goals.days = days;
  }
  return goals.wordGoal || goals.days || goals.milestones ? goals : undefined;
}

export function parseDeskGoals(value: unknown): DeskGoals {
  if (!value || typeof value !== "object") return { ...DEFAULT_DESK_GOALS };
  const raw = value as { dailyGoal?: unknown; dayEndsAt?: unknown };
  return { dailyGoal: clampGoal(raw.dailyGoal), dayEndsAt: clampHour(raw.dayEndsAt) };
}

/** The last `count` writing days, oldest first, as NEO’s progress chart uses. */
export function lastWritingDays(dayEndsAt = 0, count = 30, now = new Date()): string[] {
  const days: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    days.push(writingDay(date, dayEndsAt));
  }
  return days;
}

export function hourLabel(hour: number): string {
  const value = clampHour(hour);
  if (value === 0) return t("Midnight");
  if (value === 12) return t("Noon");
  return value < 12 ? `${value}:00 AM` : `${value - 12}:00 PM`;
}
