import { kept, t } from "../i18n";
/** The daily mood log: one entry for each writing day, for the writer rather than any one book. */

export const MOODS = [
  { value: 1, face: "😞", label: t("Rough") },
  { value: 2, face: "😕", label: t("Low") },
  { value: 3, face: "😐", label: t("Okay") },
  { value: 4, face: "🙂", label: t("Good") },
  { value: 5, face: "😄", label: t("Great") },
] as const;

export const WEATHER = [kept("Sunny"), kept("Partly cloudy"), kept("Cloudy"), kept("Rainy"), kept("Stormy"), kept("Snowy"), kept("Foggy"), kept("Windy")] as const;

export type TempUnit = "F" | "C";
export type MoodEntry = {
  mood: number;
  weather?: string;
  temp?: number;
  unit?: TempUnit;
  note?: string;
  /** When it was written down. */
  at: number;
};
/** Entries by writing day, as YYYY-MM-DD. */
export type MoodLog = Record<string, MoodEntry>;

export function parseMoodLog(value: unknown): MoodLog {
  const log: MoodLog = {};
  if (!value || typeof value !== "object") return log;
  for (const [day, raw] of Object.entries(value as Record<string, Partial<MoodEntry> | null>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !raw || !MOODS.some((mood) => mood.value === raw.mood)) continue;
    const entry: MoodEntry = { mood: raw.mood!, at: typeof raw.at === "number" ? raw.at : 0 };
    if (typeof raw.weather === "string" && raw.weather.trim()) entry.weather = raw.weather.trim().slice(0, 40);
    if (typeof raw.temp === "number" && Number.isFinite(raw.temp)) {
      entry.temp = raw.temp;
      entry.unit = raw.unit === "C" ? "C" : "F";
    }
    if (typeof raw.note === "string" && raw.note.trim()) entry.note = raw.note.trim().slice(0, 2000);
    log[day] = entry;
  }
  return log;
}

/** What was typed in the temperature box, or undefined when it is not a number. */
export function parseTemp(text: string): number | undefined {
  const value = Number(text.trim().replace(",", ".").replace("\u2212", "-"));
  return text.trim() && Number.isFinite(value) ? value : undefined;
}
