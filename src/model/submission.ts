import { t } from "../i18n";
import type { Project } from "./types";

/** What Standard Manuscript Format puts on the title page and along the top of every page after it. */
export type Submission = {
  /** The name the book is by. */
  author: string;
  /** The writer's own name, address, email and so on, a line each. */
  contact: string;
  /** For the header: usually the author's last name. */
  surname: string;
  /** For the header: the title, or a few words of a long one. */
  title: string;
  font: string;
};

export const SUBMISSION_FONTS = ["Times New Roman", "Courier New"];

const SUFFIX = /^(?:jr|sr|ii|iii|iv|phd|md)\.?$/i;
/** "Ursula K. Le Guin" can't be told from "Ann B. Lee", so this is only a first guess the writer can change. */
export function surnameOf(author: string): string {
  const words = author.replace(/,/g, " ").trim().split(/\s+/).filter((word) => !SUFFIX.test(word));
  return words[words.length - 1] ?? "";
}

/** What the header holds until the writer says otherwise. */
export function submissionOf(project: Project, author: string, contact: string): Submission {
  const saved = project.submission ?? {};
  const name = saved.author ?? author;
  return { author: name, contact: saved.contact ?? contact, surname: saved.surname ?? surnameOf(name), title: saved.title ?? project.title.trim(), font: saved.font ?? SUBMISSION_FONTS[0] };
}

/** Editors want to know how long a book is, not how many words exactly. */
export function aboutWords(words: number): string {
  const step = words >= 40000 ? 1000 : words >= 1000 ? 100 : 10;
  return t("About {max} words", { max: Math.max(step, Math.round(words / step) * step).toLocaleString("en-US") });
}

export function parseSubmission(value: unknown): Partial<Submission> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const from = value as Record<string, unknown>;
  const out: Partial<Submission> = {};
  for (const key of ["author", "contact", "surname", "title"] as const) if (typeof from[key] === "string") out[key] = from[key];
  if (SUBMISSION_FONTS.includes(from.font as string)) out.font = from.font as string;
  return Object.keys(out).length ? out : undefined;
}
