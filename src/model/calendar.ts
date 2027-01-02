import { t } from "../i18n";
import type { Moment } from "./storyTime";
import { plotting } from "./plotting";
import type { Project } from "./types";

/**
 * A calendar of the story's own: its months, the days of its week, and its
 * eras. Dates stay in the writer's words ("12 Frostmoon 1024 TA"), and this is
 * what lets them be read, compared and put in order.
 */
export type CalendarMonth = { name: string; days: number };
/** `back`: its years count down to what came after, as BC does. */
export type CalendarEra = { name: string; short?: string; back?: boolean };
export type StoryCalendar = { months: CalendarMonth[]; week: string[]; eras: CalendarEra[] };

/** A date picked from the calendar. A month and day are counted from 1, an era from 0. */
export type CalendarDate = { weekday?: number; date?: number; month?: number; year?: number; era?: number };

const LIMIT = { months: 60, week: 40, eras: 40, name: 80, days: 999 };
const tidy = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
const escaped = (text: string) => tidy(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
/** The words standing on their own, not inside a longer word. */
const alone = (text: string) => `(?<![\\p{L}\\p{N}])${text}(?![\\p{L}\\p{N}])`;

export const hasCalendar = (calendar: StoryCalendar | undefined): calendar is StoryCalendar => !!calendar && (calendar.months.length > 0 || calendar.eras.length > 0);

/** The same for two books whose dates can be compared, whatever they call their weekdays. */
export const calendarKey = (calendar: StoryCalendar): string => [calendar.months.map((month) => tidy(month.name)).join("|"), calendar.eras.map((era) => tidy(era.name)).join("|")].join("/");

/** Which of these names is in the text, and the words around it. The longest wins, so "High Frost" isn't read as "Frost". */
function find(text: string, names: { index: number; name: string }[]): { index: number; at: number; end: number } | null {
  let best: { index: number; at: number; end: number } | null = null;
  for (const { index, name } of names) {
    if (!tidy(name)) continue;
    const found = new RegExp(alone(escaped(name)), "u").exec(text);
    if (found && (!best || found[0].length > best.end - best.at)) best = { index, at: found.index, end: found.index + found[0].length };
  }
  return best;
}

const blank = (text: string, from: number, to: number) => `${text.slice(0, from)}${"\u0000".repeat(to - from)}${text.slice(to)}`;

/** What a date in the story's own calendar says. Null when nothing of the calendar is in it. */
export function readOwnDate(value: string, calendar: StoryCalendar): Omit<Moment, "time" | "exact" | "day"> | null {
  let text = value.toLowerCase();
  const era = find(text, calendar.eras.flatMap((item, index) => [{ index, name: item.name }, ...(item.short ? [{ index, name: item.short }] : [])]));
  if (era) text = blank(text, era.at, era.end);
  const month = find(text, calendar.months.map((item, index) => ({ index, name: item.name })));
  if (month) text = blank(text, month.at, month.end);
  const weekday = find(text, calendar.week.map((name, index) => ({ index, name })));
  if (weekday) text = blank(text, weekday.at, weekday.end);
  // A clock time and "Day 3" have numbers of their own.
  text = text.replace(/\b\d{1,2}:\d{2}\b|\b\d{1,2}\s*(?:am|pm|a\.m\.|p\.m\.)|\bday\s+\d+/g, (found) => "\u0000".repeat(found.length));
  let date: number | undefined;
  if (month) {
    const before = /(\d{1,3})(?:st|nd|rd|th)?(?:\s+(?:day\s+)?of)?(?:\s+the)?[\s,]*$/.exec(text.slice(0, month.at));
    const after = /^[\s,]*(\d{1,3})(?:st|nd|rd|th)?(?![\d])/.exec(text.slice(month.end));
    const days = calendar.months[month.index].days;
    const fits = (number: string | undefined) => number !== undefined && Number(number) >= 1 && Number(number) <= days;
    if (before && fits(before[1])) {
      date = Number(before[1]);
      text = blank(text, before.index, before.index + before[1].length);
    } else if (after && fits(after[1]) && /\d/.test(text.slice(month.end + after[0].length))) {
      // "Frostmoon 12, 1024" has a day; "Frostmoon 12" could be the year, so see below.
      date = Number(after[1]);
      const from = month.end + after[0].lastIndexOf(after[1]);
      text = blank(text, from, from + after[1].length);
    }
  }
  const said = /\byear\s+(\d{1,7})\b/.exec(text) ?? (month || era ? /(?<![\p{L}\p{N}])(\d{1,7})(?:st|nd|rd|th)?(?![\p{L}\p{N}])/u.exec(text) : null);
  let year = said ? Number(said[1]) : undefined;
  // With no era and no "year", a small number after a month is its day.
  if (month && date === undefined && year !== undefined && !era && !/\byear\b/.test(text) && year >= 1 && year <= calendar.months[month.index].days) [date, year] = [year, undefined];
  if (!month && !era && !weekday && year === undefined) return null;
  const only = calendar.eras.length === 1 ? 0 : undefined;
  const which = year === undefined ? undefined : (era?.index ?? only);
  return {
    own: calendarKey(calendar),
    months: calendar.months.length,
    dated: date !== undefined || !!weekday,
    ...(year === undefined ? {} : { year: which !== undefined && calendar.eras[which].back ? -year : year }),
    ...(which === undefined ? {} : { era: which }),
    ...(month ? { month: month.index + 1 } : {}),
    ...(date === undefined ? {} : { date }),
  };
}

/** A picked date as words: "Moonday, 12 Frostmoon 1024 TA". */
export function writeDate(calendar: StoryCalendar, { weekday, date, month, year, era }: CalendarDate): string {
  const named = month ? calendar.months[month - 1]?.name.trim() : undefined;
  const age = era !== undefined ? calendar.eras[era] : undefined;
  const when = [named && date ? date : "", named ?? "", year === undefined ? "" : named || age ? year : t("year {year}", { year }), age ? age.short?.trim() || age.name.trim() : ""].filter((part) => part !== "").join(" ");
  return [weekday === undefined ? "" : (calendar.week[weekday]?.trim() ?? ""), when].filter(Boolean).join(", ");
}

/** What the picker starts from: whatever the words already say. */
export function pickedDate(calendar: StoryCalendar, value: string): CalendarDate {
  const read = readOwnDate(value, calendar);
  const weekday = find(value.toLowerCase(), calendar.week.map((name, index) => ({ index, name })))?.index;
  return { weekday, date: read?.date, month: read?.month, year: read?.year === undefined ? undefined : Math.abs(read.year), era: read?.era };
}

/** Puts words in place of a date and keeps the rest, such as the time of day: "…, dawn". */
export function replaceDate(calendar: StoryCalendar, value: string, date: CalendarDate): string {
  const part = /(?:^|[\s,])((?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)|\d{1,2}:\d{2}|dawn|sunrise|daybreak|(?:early |late )?(?:morning|afternoon|evening|night)|noon|midday|dusk|sunset|midnight)\s*$/i.exec(value);
  return [writeDate(calendar, date), part?.[1]].filter(Boolean).join(", ");
}

/* ---------- Changing it ---------- */

/** Drops what has no name. Undefined when nothing is left, so a book without a calendar carries none. */
export function tidyCalendar({ months, week, eras }: StoryCalendar): StoryCalendar | undefined {
  const name = (text: string) => text.trim().replace(/\s+/g, " ").slice(0, LIMIT.name);
  const next: StoryCalendar = {
    months: months.map((month) => ({ name: name(month.name), days: Math.min(LIMIT.days, Math.max(1, Math.round(month.days) || 30)) })).filter((month) => month.name).slice(0, LIMIT.months),
    week: week.map(name).filter(Boolean).slice(0, LIMIT.week),
    eras: eras.map((era) => ({ name: name(era.name), ...(era.short && name(era.short) ? { short: name(era.short) } : {}), ...(era.back ? { back: true } : {}) })).filter((era) => era.name).slice(0, LIMIT.eras),
  };
  return next.months.length || next.week.length || next.eras.length ? next : undefined;
}

export type Renames = [from: string, to: string][];

/** Changes the calendar, and any name that was changed in it in every date of the book. */
export function setCalendar(project: Project, calendar: StoryCalendar | undefined, renames: Renames = []): Project {
  const { calendar: _, ...rest } = project;
  const next: Project = calendar ? { ...rest, calendar } : rest;
  const names = new Map(renames.filter(([from, to]) => tidy(from) && to.trim() && from.trim() !== to.trim()).map(([from, to]) => [tidy(from), to.trim()]));
  if (!names.size) return next;
  // All in one pass, so two months that swap names don't both end up with one.
  const pattern = new RegExp(alone(`(?:${[...names.keys()].sort((a, b) => b.length - a.length).map(escaped).join("|")})`), "giu");
  const say = (text: string) => text.replace(pattern, (found) => names.get(tidy(found)) ?? found);
  const grid = project.plotting;
  return {
    ...next,
    ...(grid ? { plotting: { ...plotting(project), when: Object.fromEntries(Object.entries(grid.when).map(([id, text]) => [id, say(text)])), events: grid.events.map((event) => (event.when ? { ...event, when: say(event.when) } : event)) } } : {}),
    chapters: project.chapters.map((chapter) => (chapter.beats.some((beat) => beat.scene?.when) ? { ...chapter, beats: chapter.beats.map((beat) => (beat.scene?.when ? { ...beat, scene: { ...beat.scene, when: say(beat.scene.when) } } : beat)) } : chapter)),
  };
}

export function parseCalendar(value: unknown): StoryCalendar | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const list = (item: unknown): Record<string, unknown>[] => (Array.isArray(item) ? item.filter((one) => one && typeof one === "object") : []);
  const text = (item: unknown) => (typeof item === "string" ? item : "");
  return tidyCalendar({
    months: list(raw.months).map((month) => ({ name: text(month.name), days: typeof month.days === "number" && Number.isFinite(month.days) ? month.days : 30 })),
    week: (Array.isArray(raw.week) ? raw.week : []).map(text),
    eras: list(raw.eras).map((era) => ({ name: text(era.name), short: text(era.short), back: era.back === true })),
  });
}
