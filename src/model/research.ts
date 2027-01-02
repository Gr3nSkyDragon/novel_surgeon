import { t } from "../i18n";
import { createId } from "./ids";
import type { Project } from "./types";

/**
 * What the writer gathered for the book: files, saved web pages and links. The
 * files are in the book's folder, under research/, named by their contents.
 * They are looked at in the Reference tab, and no export has them.
 */
export const RESEARCH_DIR = "research";
export type ResearchKind = "pdf" | "picture" | "page" | "text" | "link";
export type ResearchItem = { id: string; title: string; kind: ResearchKind; /** Its file inside the book's folder. Links have none. */ file?: string; url?: string; note?: string; at: number };

const KINDS: Record<string, ResearchKind> = {
  pdf: "pdf",
  png: "picture", jpg: "picture", jpeg: "picture", gif: "picture", webp: "picture",
  html: "page", htm: "page", xhtml: "page", mhtml: "page", mht: "page", webarchive: "page",
  md: "text", markdown: "text", txt: "text", rtf: "text", docx: "text",
};
export const RESEARCH_TYPES = Object.keys(KINDS).map((extension) => `.${extension}`).join(",");
export const RESEARCH_FILE = /^research\/[0-9a-f]{24}\.([a-z0-9]{2,10})$/;
export const KIND_NAMES: Record<ResearchKind, string> = { pdf: t("PDF"), picture: t("Picture"), page: t("Web Page"), text: t("Text"), link: t("Link") };

export const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";
/** What a file would be shown as, or null for one that can't be. */
export const researchKind = (name: string): ResearchKind | null => KINDS[extensionOf(name)] ?? null;

export const researchOf = (project: Project | null | undefined): ResearchItem[] => project?.research ?? [];

const withItems = (project: Project, items: ResearchItem[]): Project => {
  const { research: _, ...rest } = project;
  return items.length ? { ...rest, research: items } : rest;
};

export function addResearch(project: Project, item: Omit<ResearchItem, "id" | "at">, at = Date.now()): { project: Project; id: string } {
  // The same file twice is one item.
  const same = researchOf(project).find((other) => (item.file ? other.file === item.file : other.kind === "link" && other.url === item.url));
  if (same) return { project, id: same.id };
  const id = createId("res");
  return { project: withItems(project, [...researchOf(project), { ...item, id, at }]), id };
}

export function updateResearch(project: Project, id: string, patch: Partial<Pick<ResearchItem, "title" | "note" | "url">>): Project {
  return withItems(project, researchOf(project).map((item) => (item.id === id ? { ...item, ...patch } : item)));
}

export const removeResearch = (project: Project, id: string): Project => withItems(project, researchOf(project).filter((item) => item.id !== id));

/** A web address as typed, made whole; null for what isn't one. Only pages on the web, never a file or a script. */
export function webAddress(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && /\.|^localhost$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export const hostOf = (url: string | undefined) => (url ? (/^https?:\/\/(?:www\.)?([^/?#:]+)/.exec(url)?.[1] ?? "") : "");

export function parseResearch(value: unknown): ResearchItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.flatMap((raw: Partial<ResearchItem> | null) => {
    if (!raw || typeof raw.id !== "string") return [];
    const url = typeof raw.url === "string" ? webAddress(raw.url) : null;
    const file = typeof raw.file === "string" && RESEARCH_FILE.test(raw.file) ? raw.file : undefined;
    const kind = file ? researchKind(file) : url ? "link" : null;
    if (!kind) return [];
    return [{ id: raw.id, title: typeof raw.title === "string" ? raw.title : "", kind, ...(file ? { file } : {}), ...(url ? { url } : {}), ...(typeof raw.note === "string" && raw.note ? { note: raw.note } : {}), at: typeof raw.at === "number" ? raw.at : 0 }];
  });
  return items.length ? items : undefined;
}
