import { t } from "../i18n";
/**
 * Writing history: when and how a book grew.
 *
 * Kept in history.json beside project.json. It never stores the prose: only
 * counts (words added and removed, by day and hour), active minutes, and a
 * log of fingerprints. Each log entry holds the manuscript's word count, a
 * SHA-256 fingerprint of its text at that moment, and the previous entry's
 * fingerprint, so entries cannot be reordered or edited without breaking the
 * chain. That makes it a record of the writing process (gradual typing over
 * months versus text arriving in large blocks), not proof on its own.
 */

export const HISTORY_FILE = "history.json";

/** One day's writing, in local time. */
export type DayLog = {
  /** Words that arrived a few at a time in the editor. */
  typed: number;
  /** Words that arrived in one large block in the editor (paste, drop). */
  pasted: number;
  /** Words brought in with Import. */
  imported: number;
  /** Words deleted. */
  removed: number;
  /** Minutes with at least one edit. */
  minutes: number;
  /** Words added (typed + pasted) in each hour of the day, 0–23. */
  hours: number[];
};

export type LogEntry = {
  /** When, in milliseconds since the epoch. */
  t: number;
  /** Words in the manuscript (Cut Content not included). */
  words: number;
  /** SHA-256 of the manuscript text at that moment, hex. */
  text: string;
  /** SHA-256 of `${previous hash}|${t}|${words}|${text}`, hex. */
  hash: string;
};

export type WritingHistory = {
  version: 1;
  /** When the history began: the book's creation, or the first edit Novel Surgeon saw. */
  startedAt: number;
  days: Record<string, DayLog>;
  log: LogEntry[];
};

/** A single change in the editor that added this many words or more counts as pasted. */
export const PASTE_WORDS = 25;
/** Snapshots in the log are at least this far apart (unless the book is closed). */
export const LOG_EVERY_MS = 5 * 60 * 1000;

export function emptyHistory(startedAt = Date.now()): WritingHistory {
  return { version: 1, startedAt, days: {}, log: [] };
}

export function parseHistory(raw: string | null): WritingHistory | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<WritingHistory>;
    if (data.version !== 1 || typeof data.startedAt !== "number") return null;
    const days: Record<string, DayLog> = {};
    for (const [key, day] of Object.entries(data.days ?? {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !day) continue;
      days[key] = {
        typed: num(day.typed),
        pasted: num(day.pasted),
        imported: num(day.imported),
        removed: num(day.removed),
        minutes: num(day.minutes),
        hours: Array.from({ length: 24 }, (_, hour) => num(day.hours?.[hour])),
      };
    }
    const log = (Array.isArray(data.log) ? data.log : []).filter(
      (entry): entry is LogEntry => Boolean(entry) && typeof entry.t === "number" && typeof entry.words === "number" && typeof entry.hash === "string" && typeof entry.text === "string",
    );
    return { version: 1, startedAt: data.startedAt, days, log };
  } catch {
    return null;
  }
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

export function dayKey(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function emptyDay(): DayLog {
  return { typed: 0, pasted: 0, imported: 0, removed: 0, minutes: 0, hours: Array(24).fill(0) };
}

export function dayOf(history: WritingHistory, at: number): DayLog {
  const key = dayKey(at);
  history.days[key] ??= emptyDay();
  return history.days[key];
}

const WORD = /[A-Za-z0-9À-ɏ]+(?:['’-][A-Za-z0-9À-ɏ]+)*/g;

export function countWords(text: string): number {
  return text.match(WORD)?.length ?? 0;
}

/**
 * How many words one edit added and removed. Only the changed stretch is
 * counted (widened to whole words), so it stays fast on long chapters and
 * typing inside a word does not count as a new word.
 */
export function editDelta(before: string, after: string): { added: number; removed: number; inserted: number } {
  if (before === after) return { added: 0, removed: 0, inserted: 0 };
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && before.charCodeAt(start) === after.charCodeAt(start)) start += 1;
  let end = 0;
  while (end < shortest - start && before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)) end += 1;
  const inserted = after.length - end - start;
  // Widen to word boundaries so a half-typed word is compared as a whole.
  while (start > 0 && /\S/.test(before[start - 1])) start -= 1;
  let beforeEnd = before.length - end;
  let afterEnd = after.length - end;
  while (beforeEnd < before.length && /\S/.test(before[beforeEnd]) && afterEnd < after.length) {
    beforeEnd += 1;
    afterEnd += 1;
  }
  const net = countWords(after.slice(start, afterEnd)) - countWords(before.slice(start, beforeEnd));
  return { added: Math.max(0, net), removed: Math.max(0, -net), inserted: Math.max(0, inserted) };
}

/** Record one edit made in the editor at `at`. Returns true if anything changed. */
export function recordEdit(history: WritingHistory, before: string, after: string, at: number, lastMinute: { value: number }): boolean {
  const { added, removed, inserted } = editDelta(before, after);
  const day = dayOf(history, at);
  const minute = Math.floor(at / 60000);
  if (minute !== lastMinute.value) {
    lastMinute.value = minute;
    day.minutes += 1;
  }
  if (added) {
    if (added >= PASTE_WORDS || inserted >= PASTE_WORDS * 8) day.pasted += added;
    else day.typed += added;
    day.hours[new Date(at).getHours()] += added;
  }
  if (removed) day.removed += removed;
  return true;
}

export function recordImport(history: WritingHistory, words: number, at: number): void {
  if (words > 0) dayOf(history, at).imported += words;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function chainInput(previous: string, entry: Pick<LogEntry, "t" | "words" | "text">): string {
  return `${previous}|${entry.t}|${entry.words}|${entry.text}`;
}

/** Add a snapshot to the log (if the manuscript changed). Returns true when one was added. */
export async function appendLog(history: WritingHistory, manuscript: string, at: number): Promise<boolean> {
  const words = countWords(manuscript);
  const text = await sha256(manuscript);
  const last = history.log[history.log.length - 1];
  if (last && last.text === text) return false;
  const entry = { t: at, words, text };
  history.log.push({ ...entry, hash: await sha256(chainInput(last?.hash ?? "", entry)) });
  return true;
}

/** Check the fingerprint chain. Returns the index of the first broken entry, or -1 if it is whole. */
export async function verifyLog(log: LogEntry[]): Promise<number> {
  let previous = "";
  for (let index = 0; index < log.length; index += 1) {
    const entry = log[index];
    if ((await sha256(chainInput(previous, entry))) !== entry.hash) return index;
    if (index > 0 && entry.t < log[index - 1].t) return index;
    previous = entry.hash;
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Summaries for the History tab                                       */
/* ------------------------------------------------------------------ */

export type HistorySummary = {
  startedAt: number;
  daysWritten: number;
  minutes: number;
  added: number;
  typed: number;
  pasted: number;
  imported: number;
  removed: number;
  byMonth: { key: string; label: string; added: number; minutes: number }[];
  byHour: number[];
  byWeekday: number[];
  bestDay: { key: string; added: number } | null;
  bestMonth: { key: string; label: string; added: number } | null;
  longestStreak: number;
  currentStreak: number;
  last7: number;
  last30: number;
};

export function summarize(history: WritingHistory, now = Date.now()): HistorySummary {
  const keys = Object.keys(history.days).sort();
  const byHour = Array(24).fill(0) as number[];
  const byWeekday = Array(7).fill(0) as number[];
  const months = new Map<string, { added: number; minutes: number }>();
  let typed = 0;
  let pasted = 0;
  let imported = 0;
  let removed = 0;
  let minutes = 0;
  let bestDay: { key: string; added: number } | null = null;
  const active = new Set<string>();
  let last7 = 0;
  let last30 = 0;
  for (const key of keys) {
    const day = history.days[key];
    const added = day.typed + day.pasted;
    typed += day.typed;
    pasted += day.pasted;
    imported += day.imported;
    removed += day.removed;
    minutes += day.minutes;
    day.hours.forEach((value, hour) => (byHour[hour] += value));
    const date = parseDay(key);
    byWeekday[date.getDay()] += added;
    const month = key.slice(0, 7);
    const entry = months.get(month) ?? { added: 0, minutes: 0 };
    entry.added += added;
    entry.minutes += day.minutes;
    months.set(month, entry);
    if (added > 0 || day.minutes > 0) active.add(key);
    if (!bestDay || added > bestDay.added) bestDay = { key, added };
    const age = (startOfDay(now) - date.getTime()) / 86400000;
    if (age < 7) last7 += added;
    if (age < 30) last30 += added;
  }
  const byMonth = fillMonths(months, history.startedAt, now);
  const bestMonth = byMonth.reduce<HistorySummary["bestMonth"]>((best, month) => (month.added > (best?.added ?? 0) ? month : best), null);
  return {
    startedAt: history.startedAt,
    daysWritten: active.size,
    minutes,
    added: typed + pasted,
    typed,
    pasted,
    imported,
    removed,
    byMonth,
    byHour,
    byWeekday,
    bestDay: bestDay && bestDay.added > 0 ? bestDay : null,
    bestMonth,
    ...streaks(active, now),
    last7,
    last30,
  };
}

export function parseDay(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function startOfDay(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function fillMonths(months: Map<string, { added: number; minutes: number }>, startedAt: number, now: number) {
  const out: HistorySummary["byMonth"] = [];
  const first = [...months.keys()].sort()[0];
  const start = first ? parseDay(`${first}-01`) : new Date(startedAt);
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  const end = new Date(now);
  while (cursor.getFullYear() < end.getFullYear() || (cursor.getFullYear() === end.getFullYear() && cursor.getMonth() <= end.getMonth())) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    const value = months.get(key) ?? { added: 0, minutes: 0 };
    out.push({ key, label: cursor.toLocaleDateString(undefined, { month: "short", year: "2-digit" }), ...value });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return out;
}

function streaks(active: Set<string>, now: number): { longestStreak: number; currentStreak: number } {
  const sorted = [...active].sort();
  let longest = 0;
  let run = 0;
  let previous: number | null = null;
  for (const key of sorted) {
    const time = parseDay(key).getTime();
    run = previous !== null && Math.round((time - previous) / 86400000) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = time;
  }
  let current = 0;
  const cursor = new Date(startOfDay(now));
  // Today not written yet still keeps yesterday's streak alive.
  if (!active.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  while (active.has(dayKey(cursor.getTime()))) {
    current += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { longestStreak: longest, currentStreak: current };
}

/* Wording for the figures above */

export const WEEKDAYS = [t("Sunday"), t("Monday"), t("Tuesday"), t("Wednesday"), t("Thursday"), t("Friday"), t("Saturday")];

export function peak(values: number[]): number {
  return values.reduce((best, value, index) => (value > values[best] ? index : best), 0);
}

export function hourName(hour: number): string {
  const date = new Date(2000, 0, 1, hour);
  const from = date.toLocaleTimeString(undefined, { hour: "numeric" });
  date.setHours(hour + 1);
  return `${from}–${date.toLocaleTimeString(undefined, { hour: "numeric" })}`;
}

export function hourShort(hour: number): string {
  return new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: "numeric" }).replace(/\s?([AP])M/i, (_, half: string) => half.toLowerCase());
}

export function monthName(key: string): string {
  return parseDay(`${key}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function duration(minutes: number): string {
  if (minutes < 60) return t("{minutes} min", { minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? t("{hours} h {rest} min", { hours, rest }) : `${hours} h`;
}
