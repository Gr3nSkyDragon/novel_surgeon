import { t } from "../i18n";
import type { AlmanacSection } from "./almanac";
import { printedTree } from "./familyTree";
import { printedMaps, type PrintedMap } from "./maps";
import type { BookPageKind, ContentsPage, CopyrightPage, DedicationPage, FrontPageKind, LogoSize, Project, PublisherLogo } from "./types";

/**
 * Pages that belong to the book but not to the story: the copyright page,
 * the dedication, and the contents. They are kept in project.json, never
 * counted as chapters, and reach the exports as plain BookPages, as the back
 * pages do (model/backPages).
 */
export type ContentsChapter = { id: string; title: string };
export type ContentsAct = { title: string; chapters: ContentsChapter[] };

export type BookPage = {
  id: BookPageKind;
  title: string;
  /** Printed at the top of the page. Front pages have none, except contents. */
  heading?: string;
  /** Blank lines in the text split paragraphs; single line breaks are kept inside them. */
  paragraphs: string[];
  /** The glossary only: the Story Bible's entries chosen for print, A to Z, after the text. */
  terms?: { term: string; /** How to say it. */ say?: string; definition: string }[];
  /** The almanac only: its parts, each with its entries, after the text. */
  sections?: AlmanacSection[];
  /** Maps only: each prints on a page of its own. Exports leave out a map until its picture, pins and all, is drawn into `bytes`. */
  maps?: (PrintedMap & { bytes?: Uint8Array })[];
  /** A web address printed under the text, as a working link in e-books, Word and PDF. */
  link?: { label: string; href: string };
  /** Contents only: acts as sections, then the chapters in each. */
  contents?: { heading: string; acts: ContentsAct[] };
  /** Copyright only: the publisher's logo, under the text. Exports leave it out until its picture is loaded into `bytes`. */
  logo?: PublisherLogo & { bytes?: Uint8Array };
};

/** The square, in inches, a logo of each size fits inside. */
export const LOGO_INCHES: Record<LogoSize, number> = { small: 0.6, medium: 0.9, large: 1.3 };

export const LOGO_SIZES: { id: LogoSize; label: string }[] = [
  { id: "small", label: t("Small") },
  { id: "medium", label: t("Medium") },
  { id: "large", label: t("Large") },
];

/** How large a logo prints, in inches: as big as its size allows, keeping its shape. */
export function logoInches(logo: Pick<PublisherLogo, "w" | "h" | "size">): { width: number; height: number } {
  const side = LOGO_INCHES[logo.size] ?? LOGO_INCHES.medium;
  const [w, h] = [Math.max(1, logo.w), Math.max(1, logo.h)];
  const scale = side / Math.max(w, h);
  return { width: Math.round(w * scale * 100) / 100, height: Math.round(h * scale * 100) / 100 };
}

export const FRONT_PAGES: { id: FrontPageKind; label: string }[] = [
  { id: "copyright", label: t("Copyright page") },
  { id: "dedication", label: t("Dedication") },
  { id: "contents", label: t("Contents") },
  { id: "maps", label: t("Maps") },
];

export function newCopyrightPage(now = new Date()): CopyrightPage {
  return { author: "", year: String(now.getFullYear()), publisher: "", edition: "", isbn: "", credits: "", fiction: true, noAI: false };
}

/** The stock wording, filled in from the boxes. Lines with nothing to say are left out. */
export function stockCopyright(title: string, page: CopyrightPage): string {
  const author = page.author.trim();
  const imprint = [
    page.publisher.trim() && `Published by ${page.publisher.trim()}`,
    page.edition.trim(),
    page.isbn.trim() && `ISBN ${page.isbn.trim().replace(/^isbn:?\s*/i, "")}`,
  ].filter(Boolean);
  return [
    title.trim(),
    ["Copyright ©", page.year.trim(), author].filter(Boolean).join(" "),
    "All rights reserved. No part of this book may be reproduced, stored, or shared in any form or by any means without written permission from the copyright holder, except for brief quotations in a review.",
    page.fiction &&
      "This is a work of fiction. Names, characters, places, and events are products of the author’s imagination or are used fictitiously. Any resemblance to actual events or to actual people, living or dead, is coincidental.",
    page.noAI && "No part of this book may be used to train artificial intelligence systems without written permission from the copyright holder.",
    page.credits.trim(),
    imprint.join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** What the copyright page says: the writer's own wording if they changed it, otherwise the stock page. */
export function copyrightText(title: string, page: CopyrightPage): string {
  return page.text ?? stockCopyright(title, page);
}

export function contentsHeading(project: Project): string {
  return project.front?.contents?.heading?.trim() || "Contents";
}

/** Acts as sections, with the chapters that belong to each. Empty acts are left out, and chapters the writer keeps out. */
export function contentsActs(project: Project): ContentsAct[] {
  return project.acts
    .map((act) => ({
      title: act.title.trim() || "Act",
      chapters: act.chapterIds
        .map((id) => project.chapters.find((chapter) => chapter.id === id))
        .filter((chapter): chapter is NonNullable<typeof chapter> => !!chapter && !chapter.omitFromContents && !(project.cut ?? []).includes(chapter.id))
        .map((chapter) => ({ id: chapter.id, title: chapter.title.trim() || "Untitled chapter" })),
    }))
    .filter((act) => act.chapters.length > 0);
}

export function contentsParagraphs(project: Project): string[] {
  const heading = contentsHeading(project);
  const acts = contentsActs(project);
  if (acts.length === 0) return [];
  const lines = [heading];
  for (const act of acts) {
    if (acts.length > 1 || project.acts.length > 1) lines.push(act.title);
    lines.push(...act.chapters.map((chapter) => chapter.title));
  }
  return lines;
}

/** Is this page in the book right now? (A removed page keeps its wording, hidden.) */
export function hasFrontPage(project: Project, kind: FrontPageKind): boolean {
  const page = project.front?.[kind];
  return !!page && !page.hidden;
}

/** Put a page in the book, bringing back its old wording if it was there before. */
export function addFrontPage(project: Project, kind: FrontPageKind): Project {
  const front = project.front ?? {};
  if (kind === "copyright") return { ...project, front: { ...front, copyright: { ...(front.copyright ?? newCopyrightPage()), hidden: undefined } } };
  if (kind === "maps") return { ...project, front: { ...front, maps: { ...front.maps, hidden: undefined } } };
  if (kind === "contents") return { ...project, front: { ...front, contents: { ...(front.contents ?? {}), hidden: undefined } } };
  return { ...project, front: { ...front, dedication: { ...(front.dedication ?? { text: "" }), hidden: undefined } } };
}

export function removeFrontPage(project: Project, kind: FrontPageKind): Project {
  const page = project.front?.[kind];
  return page ? { ...project, front: { ...project.front, [kind]: { ...page, hidden: true } } } : project;
}

export function updateFrontPage(project: Project, kind: FrontPageKind, patch: Partial<CopyrightPage> & Partial<DedicationPage> & Partial<ContentsPage>): Project {
  const page = project.front?.[kind];
  return page ? { ...project, front: { ...project.front, [kind]: { ...page, ...patch } } } : project;
}

/** The pages to put before chapter one, in printed order. Empty ones are left out. */
export function frontPages(project: Project): BookPage[] {
  const pages: BookPage[] = [];
  const { copyright, dedication, contents, maps } = project.front ?? {};
  if (copyright && !copyright.hidden) {
    const page: BookPage = { id: "copyright", title: "Copyright", paragraphs: paragraphs(copyrightText(project.title, copyright)) };
    if (copyright.logo) page.logo = { ...copyright.logo };
    pages.push(page);
  }
  if (dedication && !dedication.hidden) pages.push({ id: "dedication", title: "Dedication", paragraphs: paragraphs(dedication.text) });
  if (contents && !contents.hidden) {
    const heading = contentsHeading(project);
    const acts = contentsActs(project);
    const lines = contentsParagraphs(project);
    if (lines.length) pages.push({ id: "contents", title: heading, heading, paragraphs: lines, contents: { heading, acts } });
  }
  if (maps && !maps.hidden) {
    const printed = [...printedMaps(project), ...(maps.tree ? printedTree(project, "Family Tree") : [])];
    if (printed.length) pages.push({ id: "maps", title: printed.length > 1 ? (printed.every((map) => map.chart) ? "Charts" : "Maps") : printed[0].name || (printed[0].chart ? "Chart" : "Map"), paragraphs: [], maps: printed });
  }
  // A copyright page with nothing but a logo still goes in.
  return pages.filter((page) => page.paragraphs.length > 0 || page.logo || page.maps);
}

/** The author named on the copyright page, for the e-book's details. */
export function bookAuthor(project: Project): string {
  return hasFrontPage(project, "copyright") ? (project.front?.copyright?.author.trim() ?? "") : "";
}

export function paragraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Read front pages from project.json, ignoring anything malformed. */
export function parseFront(value: unknown): Project["front"] {
  if (!value || typeof value !== "object") return undefined;
  const { copyright, dedication, contents, maps } = value as Record<string, Record<string, unknown> | undefined>;
  const text = (item: unknown) => (typeof item === "string" ? item : "");
  const front: NonNullable<Project["front"]> = {};
  if (copyright && typeof copyright === "object") {
    front.copyright = {
      hidden: copyright.hidden === true || undefined,
      author: text(copyright.author),
      year: text(copyright.year),
      publisher: text(copyright.publisher),
      edition: text(copyright.edition),
      isbn: text(copyright.isbn),
      credits: text(copyright.credits),
      fiction: copyright.fiction !== false,
      noAI: copyright.noAI === true,
      text: typeof copyright.text === "string" ? copyright.text : undefined,
      logo: parseLogo(copyright.logo),
    };
    if (!front.copyright.logo) delete front.copyright.logo;
  }
  if (dedication && typeof dedication === "object") front.dedication = { hidden: dedication.hidden === true || undefined, text: text(dedication.text) };
  if (contents && typeof contents === "object") {
    front.contents = { hidden: contents.hidden === true || undefined, heading: typeof contents.heading === "string" ? contents.heading : undefined };
  }
  if (maps && typeof maps === "object") front.maps = { hidden: maps.hidden === true || undefined, ...(maps.tree === true ? { tree: true as const } : {}) };
  return front;
}

function parseLogo(value: unknown): PublisherLogo | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { file, w, h, size, name } = value as Record<string, unknown>;
  // Only a picture in the book's own assets folder, never a path that climbs out of it.
  if (typeof file !== "string" || !/^assets\/[\w.-]+\.png$/.test(file)) return undefined;
  const dots = (item: unknown) => (typeof item === "number" && Number.isFinite(item) && item > 0 ? Math.round(item) : 0);
  if (!dots(w) || !dots(h)) return undefined;
  return { file, w: dots(w), h: dots(h), size: size === "small" || size === "large" ? size : "medium", name: typeof name === "string" ? name : "Logo" };
}
