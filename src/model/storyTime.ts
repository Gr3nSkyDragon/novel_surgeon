import { hasCalendar, readOwnDate, type StoryCalendar } from "./calendar";

/**
 * Reading "when" as the writer put it: "Day 3, dawn", "12 March 1888, 6 pm",
 * "Tuesday night". Only what can be told for certain is read; everything else
 * ("later", "that winter") is left alone, so it can never raise a false alarm.
 */
export type Moment = {
  day?: number;
  year?: number;
  month?: number;
  date?: number;
  /** Hours since midnight. */
  time?: number;
  /** A clock time, not only a part of the day. */
  exact?: boolean;
  /** Names a day in some way, a weekday included. */
  dated: boolean;
  /** In the story's own calendar: which one, how many months it has, and which era, from the first. */
  own?: string;
  months?: number;
  era?: number;
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = `(${MONTHS.map((month) => `${month.slice(0, 3)}(?:${month.slice(3)})?`).join("|")})\\.?`;
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const PARTS: [RegExp, number][] = [
  [/\b(?:dawn|sunrise|daybreak)\b/, 5],
  [/\bafternoon\b/, 15],
  [/\bmorning\b/, 9],
  [/\b(?:noon|midday)\b/, 12],
  [/\b(?:dusk|sunset|evening)\b/, 19],
  [/\bnight\b/, 22],
];

const monthOf = (word: string) => MONTHS.findIndex((month) => month.startsWith(word.slice(0, 3))) + 1;

export function readMoment(value: string | undefined, calendar?: StoryCalendar): Moment | null {
  const text = value?.trim().toLowerCase();
  if (!text) return null;
  const moment: Moment = { dated: false };
  const day = /\bday\s+(\d{1,5}|[a-z]+)\b/.exec(text);
  if (day) {
    const count = /^\d/.test(day[1]) ? Number(day[1]) : NUMBERS.indexOf(day[1]);
    if (count >= 0) moment.day = count;
  }
  const own = hasCalendar(calendar) ? readOwnDate(text, calendar) : null;
  const iso = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(text);
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?![a-z])`).exec(text);
  const monthFirst = new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])\\b`).exec(text);
  if (own) Object.assign(moment, own);
  else if (iso) [moment.year, moment.month, moment.date] = iso.slice(1).map(Number);
  else {
    if (dayFirst) [moment.date, moment.month] = [Number(dayFirst[1]), monthOf(dayFirst[2])];
    else if (monthFirst) [moment.month, moment.date] = [monthOf(monthFirst[1]), Number(monthFirst[2])];
    const year = /\b(1\d{3}|2\d{3})\b(?!\s*(?:hours|hrs))/.exec(text);
    if (year) {
      moment.year = Number(year[1]);
      const month = new RegExp(`\\b${MONTH},?\\s+${year[1]}\\b`).exec(text);
      if (month && !moment.month) moment.month = monthOf(month[1]);
    }
  }
  const clock = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/.exec(text) ?? /\b(\d{1,2}):(\d{2})\b/.exec(text);
  const hour = clock && Number(clock[1]);
  if (clock && hour !== null && hour < 24 && Number(clock[2] ?? 0) < 60) {
    moment.time = (clock[3] ? (hour % 12) + (clock[3].startsWith("p") ? 12 : 0) : hour) + Number(clock[2] ?? 0) / 60;
    moment.exact = true;
  } else {
    const part = PARTS.find(([pattern]) => pattern.test(text));
    // "Midnight" could be either end of the day, so it is left out.
    if (part) moment.time = part[1];
  }
  moment.dated = !!own?.dated || moment.day !== undefined || moment.date !== undefined || /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/.test(text);
  return moment.dated || moment.year !== undefined || moment.month !== undefined ? moment : null;
}

/** Where a dated moment stands among others, as a number of years. For putting in order, once both have a year. */
export const momentRank = (moment: Moment): number => (moment.era ?? 0) * 1e8 + (moment.year ?? 0) + (moment.month ?? 0) / 100 + (moment.date ?? 0) / 1e5;

/** Below zero when `a` is certainly before `b`, above when certainly after, 0 when the same or impossible to tell. */
export function compareMoments(a: Moment, b: Moment): number {
  if (a.day !== undefined || b.day !== undefined) {
    if (a.day === undefined || b.day === undefined) return 0;
    if (a.day !== b.day) return a.day - b.day;
  } else {
    if (a.own !== b.own) return 0;
    if (a.year !== undefined && b.year !== undefined && a.era !== b.era) return a.era === undefined || b.era === undefined ? 0 : a.era - b.era;
    if ((a.year === undefined) !== (b.year === undefined)) return 0;
    if (a.year !== b.year) return a.year! - b.year!;
    if (a.month === undefined || b.month === undefined) return 0;
    if (a.month !== b.month) {
      const apart = a.month - b.month;
      // With no year, December then January is a new year, not a step back.
      return a.year === undefined && Math.abs(apart) > (a.months ?? 12) / 2 ? 0 : apart;
    }
    if (a.date === undefined || b.date === undefined) return 0;
    if (a.date !== b.date) return a.date - b.date;
  }
  return a.time === undefined || b.time === undefined ? 0 : a.time - b.time;
}
