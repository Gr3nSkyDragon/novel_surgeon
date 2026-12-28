import type { Project } from "./types";

/** What an EPUB says about itself, besides its title and author. */
export type EbookInfo = {
  /** The book's own identifier, the same in every export, so a reader replaces the old copy instead of adding another. */
  id?: string;
  /** A language tag, such as "en-GB". English when not set. */
  language?: string;
  description?: string;
  series?: string;
  /** Its place in the series: "2", or "2.5". */
  number?: string;
  /** What readers who use assistive technology are told, in place of the stock sentence. */
  accessibility?: string;
};

/** Those written left to right, as the book's pages are set. */
export const LANGUAGES = ["en", "en-US", "en-GB", "en-AU", "en-CA", "cs", "cy", "da", "de", "el", "es", "es-MX", "et", "fi", "fil", "fr", "fr-CA", "ga", "hr", "hu", "id", "is", "it", "ja", "ko", "la", "lt", "lv", "ms", "nb", "nl", "pl", "pt", "pt-BR", "ro", "ru", "sk", "sl", "sv", "tr", "uk", "vi", "zh-Hans", "zh-Hant"];

export const DEFAULT_ACCESSIBILITY = "The text can be read aloud, resized and searched. Chapters are listed in the contents.";

export const isSeriesNumber = (value: string) => /^\d+(\.\d+)?$/.test(value.trim());

/**
 * An identifier for a book that has none yet. Made from what is already unique
 * to it, so a book that is opened, exported and closed again gives the same one
 * next time, whether or not anything else was saved.
 */
export function bookIdentifier(project: Pick<Project, "createdAt" | "chapters">): string {
  const seed = `${project.createdAt ?? 0}|${project.chapters.map((chapter) => chapter.id).sort().join("|")}`;
  const hex = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b]
    .map((start) => {
      let hash = start;
      for (let at = 0; at < seed.length; at += 1) hash = Math.imul(hash ^ seed.charCodeAt(at), 0x01000193);
      hash ^= hash >>> 15;
      hash = Math.imul(hash, 0x2c1b3c6d);
      return ((hash ^ (hash >>> 13)) >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

export function withIdentifier(project: Project): Project {
  return project.ebook?.id ? project : { ...project, ebook: { ...project.ebook, id: bookIdentifier(project) } };
}

/** Changes the details. An emptied one goes back to its default. */
export function setEbook(project: Project, patch: Partial<EbookInfo>): Project {
  const next = Object.fromEntries(Object.entries({ ...project.ebook, ...patch }).filter(([, value]) => value)) as EbookInfo;
  return { ...project, ebook: next };
}

export function parseEbook(value: unknown): EbookInfo | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const out: EbookInfo = {};
  if (typeof raw.id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw.id)) out.id = raw.id;
  if (typeof raw.language === "string" && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(raw.language)) out.language = raw.language;
  for (const key of ["description", "series", "number", "accessibility"] as const) if (typeof raw[key] === "string" && raw[key]) out[key] = raw[key].slice(0, 4000);
  return Object.keys(out).length ? out : undefined;
}
