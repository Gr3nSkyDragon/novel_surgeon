import type { BookPageKind, ContentsPage, CopyrightPage, DedicationPage, FrontPageKind, Project } from "./types";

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
  /** A web address printed under the text, as a working link in e-books, Word and PDF. */
  link?: { label: string; href: string };
  /** Contents only: acts as sections, then the chapters in each. */
  contents?: { heading: string; acts: ContentsAct[] };
};

export const FRONT_PAGES: { id: FrontPageKind; label: string }[] = [
  { id: "copyright", label: "Copyright page" },
  { id: "dedication", label: "Dedication" },
  { id: "contents", label: "Contents" },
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

/** Acts as sections, with the chapters that belong to each. Empty acts are left out. */
export function contentsActs(project: Project): ContentsAct[] {
  return project.acts
    .map((act) => ({
      title: act.title.trim() || "Act",
      chapters: act.chapterIds
        .map((id) => project.chapters.find((chapter) => chapter.id === id))
        .filter((chapter): chapter is NonNullable<typeof chapter> => !!chapter && !(project.cut ?? []).includes(chapter.id))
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
  const { copyright, dedication, contents } = project.front ?? {};
  if (copyright && !copyright.hidden) pages.push({ id: "copyright", title: "Copyright", paragraphs: paragraphs(copyrightText(project.title, copyright)) });
  if (dedication && !dedication.hidden) pages.push({ id: "dedication", title: "Dedication", paragraphs: paragraphs(dedication.text) });
  if (contents && !contents.hidden) {
    const heading = contentsHeading(project);
    const acts = contentsActs(project);
    const lines = contentsParagraphs(project);
    if (lines.length) pages.push({ id: "contents", title: heading, heading, paragraphs: lines, contents: { heading, acts } });
  }
  return pages.filter((page) => page.paragraphs.length > 0);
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
  const { copyright, dedication, contents } = value as Record<string, Record<string, unknown> | undefined>;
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
    };
  }
  if (dedication && typeof dedication === "object") front.dedication = { hidden: dedication.hidden === true || undefined, text: text(dedication.text) };
  if (contents && typeof contents === "object") {
    front.contents = { hidden: contents.hidden === true || undefined, heading: typeof contents.heading === "string" ? contents.heading : undefined };
  }
  return front;
}
