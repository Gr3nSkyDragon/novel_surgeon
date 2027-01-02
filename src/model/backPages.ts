import { t } from "../i18n";
import { almanac, parseAlmanac } from "./almanac";
import { glossary } from "./bible";
import { printedTree } from "./familyTree";
import { FRONT_PAGES, addFrontPage, bookAuthor, hasFrontPage, paragraphs, removeFrontPage, type BookPage } from "./frontPages";
import { printedLexicon } from "./lexicon";
import type { BackPage, BackPageKind, BookPageKind, Project } from "./types";

/**
 * Pages after the last chapter. Each one is a heading and some text, kept in
 * project.json like the front pages. To add another kind, give it a name in
 * BackPageKind and a row here; the sidebar, the editor and every export follow
 * this list. The glossary's and the dictionary's entries come from the Story Bible, and the almanac's
 * from there and the Timeline.
 */
export const BACK_PAGES: { id: BackPageKind; label: string; placeholder: string }[] = [
  { id: "family", label: t("Family Tree"), placeholder: "" },
  { id: "almanac", label: t("Almanac"), placeholder: t("An optional line before the entries.") },
  { id: "glossary", label: t("Glossary"), placeholder: t("An optional line before the list.") },
  { id: "lexicon", label: t("Dictionary"), placeholder: t("An optional line before the words.") },
  { id: "about", label: t("About the Author"), placeholder: t("Your name lives in…") },
  { id: "website", label: t("Author Website"), placeholder: t("Sign up for news and a free short story at:") },
  { id: "works", label: t("Other Works"), placeholder: t("One title to a line…") },
];

/** The heading a page has until the writer changes it. */
export function stockHeading(project: Project, kind: BackPageKind): string {
  if (kind === "family") return "Family Tree";
  if (kind === "almanac") return "Almanac";
  if (kind === "glossary") return "Glossary";
  if (kind === "lexicon") return "Dictionary";
  if (kind === "about") return "About the Author";
  if (kind === "website") return "Visit the Author Online";
  const author = bookAuthor(project);
  return author ? `Also by ${author}` : "Also by the Author";
}

/** A page's name as used mid-sentence: "about the author page", "dedication". */
export function bookPageLabel(kind: BookPageKind): string {
  const label = [...FRONT_PAGES, ...BACK_PAGES].find((page) => page.id === kind)?.label.toLowerCase() ?? kind;
  return isBackPage(kind) ? t("{label} page", { label }) : label;
}

export function isBackPage(kind: BookPageKind): kind is BackPageKind {
  return BACK_PAGES.some((page) => page.id === kind);
}

/** Is this page, front or back, in the book right now? */
export function hasBookPage(project: Project, kind: BookPageKind): boolean {
  if (!isBackPage(kind)) return hasFrontPage(project, kind);
  const page = project.back?.[kind];
  return !!page && !page.hidden;
}

/** Put a page in the book, bringing back its old wording if it was there before. */
export function addBookPage(project: Project, kind: BookPageKind): Project {
  if (!isBackPage(kind)) return addFrontPage(project, kind);
  const page = project.back?.[kind] ?? { text: "", ...(kind === "lexicon" ? { say: true } : {}) };
  return { ...project, back: { ...project.back, [kind]: { ...page, hidden: undefined } } };
}

export function removeBookPage(project: Project, kind: BookPageKind): Project {
  if (!isBackPage(kind)) return removeFrontPage(project, kind);
  return updateBackPage(project, kind, { hidden: true });
}

export function updateBackPage(project: Project, kind: BackPageKind, patch: Partial<BackPage>): Project {
  const page = project.back?.[kind];
  return page ? { ...project, back: { ...project.back, [kind]: { ...page, ...patch } } } : project;
}

/** The glossary's entries as printed: the Story Bible's entries marked for print, A to Z. */
export function glossaryTerms(project: Project): NonNullable<BookPage["terms"]> {
  const say = project.back?.glossary?.say;
  return glossary(project, true).map((entry) => ({ term: entry.name.trim(), definition: entry.summary.trim(), ...(say && entry.say?.trim() ? { say: entry.say.trim() } : {}) }));
}

/** The pages to put after the last chapter, in printed order. Ones with only a heading are left out, and a glossary or an almanac with no entries. */
export function backPages(project: Project): BookPage[] {
  return BACK_PAGES.flatMap(({ id, label }): BookPage[] => {
    const page = project.back?.[id];
    if (!page || page.hidden) return [];
    if (id === "family") {
      const heading = (page.heading ?? stockHeading(project, id)).trim();
      const maps = printedTree(project, heading);
      return maps.length ? [{ id, title: heading || label, paragraphs: [], maps }] : [];
    }
    const link = id === "website" ? webLink(page.url ?? "") : undefined;
    const text = paragraphs(page.text);
    const terms = id === "glossary" ? glossaryTerms(project) : undefined;
    const sections = id === "almanac" ? almanac(project) : id === "lexicon" ? printedLexicon(project) : undefined;
    if (sections ? sections.length === 0 : terms ? terms.length === 0 : text.length === 0 && !link) return [];
    const heading = (page.heading ?? stockHeading(project, id)).trim();
    return [{ id, title: heading || label, heading: heading || undefined, paragraphs: text, link, ...(terms ? { terms } : {}), ...(sections ? { sections } : {}) }];
  });
}

/** A typed web address, as shown (no https://) and as followed. Only web addresses become links. */
export function webLink(typed: string): BookPage["link"] {
  const address = typed.trim();
  if (!address || /\s/.test(address)) return undefined;
  const href = /^https?:\/\//i.test(address) ? address : `https://${address}`;
  try {
    const url = new URL(href);
    if (!url.hostname.includes(".")) return undefined;
  } catch {
    return undefined;
  }
  return { label: address.replace(/^https?:\/\//i, "").replace(/\/$/, ""), href };
}

/** Read back pages from project.json, ignoring anything malformed. */
export function parseBack(value: unknown): Project["back"] {
  if (!value || typeof value !== "object") return undefined;
  const back: NonNullable<Project["back"]> = {};
  for (const { id } of BACK_PAGES) {
    const page = (value as Record<string, Partial<BackPage> | undefined>)[id];
    if (!page || typeof page !== "object") continue;
    back[id] = {
      hidden: page.hidden === true || undefined,
      text: typeof page.text === "string" ? page.text : "",
      ...(typeof page.heading === "string" ? { heading: page.heading } : {}),
      ...(typeof page.url === "string" ? { url: page.url } : {}),
      ...(page.say === true ? { say: true } : {}),
      ...(page.brief === true ? { brief: true } : {}),
    };
    const chosen = id === "almanac" ? parseAlmanac(page.almanac) : undefined;
    if (chosen) back[id]!.almanac = chosen;
  }
  return back;
}
