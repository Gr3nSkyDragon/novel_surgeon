/**
 * Writing goals. The daily goal and the hour the writing day ends belong to
 * the desk. The book goal and each day's tally belong to the book.
 *
 * A writing day can end after midnight: if the clock is before that hour, the
 * day is still yesterday, as NEO does. Hour 0 is midnight.
 */

export type DayTally = { start: number; end: number };

export type BookGoals = {
  wordGoal?: number;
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

export function parseBookGoals(value: unknown): BookGoals | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as { wordGoal?: unknown; days?: unknown };
  const goals: BookGoals = {};
  const wordGoal = clampGoal(raw.wordGoal);
  if (wordGoal) goals.wordGoal = wordGoal;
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
  return goals.wordGoal || goals.days ? goals : undefined;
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
  if (value === 0) return "Midnight";
  if (value === 12) return "Noon";
  return value < 12 ? `${value}:00 AM` : `${value - 12}:00 PM`;
}
