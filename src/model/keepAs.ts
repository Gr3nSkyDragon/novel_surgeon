import { proseOf } from "../scribe/prose";
import { createId } from "./ids";
import { chapterLabel, countedChapters, readNumber } from "./chapterNumbers";
import { outlineMarkdown, outlineText, parseOutline, type Outline } from "./outlinePlan";
import { addChapter, addLoosePage, removeChapter } from "./project";
import type { Project } from "./types";

/** What loose words can become in a book. */
export type KeepKind = "loose" | "chapter" | "outline";
type Words = Record<string, string>;
export type Kept = { project: Project; texts: Words; /** The new page or chapter. An outline is several, or none. */ id?: string };

/** What a page is called when nobody has named it: how it begins. */
export function titleFrom(text: string, length = 40): string {
  const line = text.split("\n").map((part) => part.replace(/^[\s#>*•–—-]+/, "").trim()).find(Boolean) ?? "";
  return line.length > length ? `${line.slice(0, length).replace(/\s+\S*$/, "")}…` : line;
}

/** Prose as a loose page, or as a chapter at the end of the book. */
export function keepProse(project: Project, texts: Words, kind: "loose" | "chapter", prose: string, title = ""): Kept {
  const added = kind === "loose" ? addLoosePage(project, title) : addChapter(project);
  return { project: added.project, texts: { ...texts, [added.id]: prose.trim() }, id: added.id };
}

/** What the points at the top of a missive's outline are: what chapters are called, or the first beat of each. */
export type OutlineAs = { lines: "titles" | "beats"; numbers: "none" | "word" | "digit" };
export const AS_TITLES: OutlineAs = { lines: "titles", numbers: "none" };

/** Counts from `first`. A line that says which chapter it is, or that it is a prologue, stays the title. */
export function shapeOutline(outline: Outline, { lines, numbers }: OutlineAs, first = 1): Outline {
  let value = first;
  return outline.map((act) => ({
    ...act,
    chapters: act.chapters.map((chapter) => {
      const label = chapterLabel(value, numbers === "digit" ? "digit" : "word", chapter.title);
      if (!label) return chapter;
      value += 1;
      if (readNumber(chapter.title)) return chapter;
      if (lines === "beats") return { ...chapter, title: label, beats: [chapter.title, ...chapter.beats] };
      return numbers === "none" ? chapter : { ...chapter, title: `${label}: ${chapter.title}` };
    }),
  }));
}

const topAsChapters = (list: string) => list.replace(/^- /gm, "## ");

/** A missive's outline as text to look over. In a book with writing in it, it follows the chapters already there. */
export function outlineDraft(project: Project, texts: Words, list: string, as: OutlineAs): string {
  if (!Object.values(texts).some((words) => words.trim())) return outlineText(shapeOutline(parseOutline(list, project.title), as));
  return `${outlineMarkdown(project)}\n${outlineText(shapeOutline(parseOutline(topAsChapters(list), project.title), as, countedChapters(project) + 1))}`;
}

/**
 * A nested list onto the end of the book's outline: a chapter for each point
 * at the top, with what is under it as its beats. Nothing already in the book
 * moves, but the blank chapter a new book starts with makes way.
 */
export function keepOutline(project: Project, texts: Words, list: string, as: OutlineAs = AS_TITLES): Kept {
  const outline = parseOutline(topAsChapters(list), project.title);
  if (!outline.some((act) => act.chapters.length)) return { project, texts };
  const [only, ...others] = project.chapters;
  const blank = only && !others.length && !texts[only.id]?.trim() && !only.synopsis.trim() && !only.beats.length ? only.id : "";
  const chapters = shapeOutline(outline, as, blank ? 1 : countedChapters(project) + 1).flatMap((act) => act.chapters);
  let next = project;
  const words = { ...texts };
  for (const { title, synopsis, beats } of chapters) {
    const added = addChapter(next, title);
    next = { ...added.project, chapters: added.project.chapters.map((chapter) => (chapter.id === added.id ? { ...chapter, synopsis, beats: beats.map((text) => ({ id: createId("beat"), text })) } : chapter)) };
    words[added.id] = "";
  }
  if (!blank) return { project: next, texts: words };
  delete words[blank];
  return { project: removeChapter(next, blank), texts: words };
}

/** The scratchpad's page put with the loose ones, and a clean one in its place. Null when it is blank already. */
export function turnPad(project: Project, texts: Words): Kept | null {
  const pad = project.pad ?? "";
  if (!pad.trim()) return null;
  const kept = keepProse(project, texts, "loose", proseOf(pad, "joined"), titleFrom(pad));
  return { ...kept, project: { ...kept.project, pad: undefined } };
}
