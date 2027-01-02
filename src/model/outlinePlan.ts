import { t } from "../i18n";
import { inlinesText, parseInlines, withoutNotes } from "./markdown";
import { createId } from "./ids";
import { manuscriptOrder, withFilenames } from "./project";
import type { Act, Beat, Chapter, Project, SceneStatus } from "./types";
import { cachedWordCount } from "./wordcache";

/**
 * Building the manuscript from an outline written first, and bringing its
 * layout in line with an outline that has changed since. The writing itself is
 * never touched: chapters the outline still names keep their words wherever
 * they move, and any chapter with words that the outline no longer names goes
 * to Cut Content instead of away.
 */

/** `id` is the manuscript's own, where the outline came from it: the chapter is then found whatever it is called now. */
export type OutlineChapter = { id?: string; title: string; synopsis: string; beats: string[] };
/** An act of the outline. `title` is null when the outline has no acts, only chapters. */
export type OutlineAct = { id?: string; title: string | null; chapters: OutlineChapter[] };
export type Outline = OutlineAct[];

type Line =
  | { kind: "heading"; level: number; text: string }
  | { kind: "bullet"; depth: number; text: string }
  | { kind: "text"; text: string }
  | { kind: "blank" };

type Role = "act" | "chapter" | "beat";

const NUMBER_WORD =
  "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|final|last)";
const COUNT = `(?:\\d+|[ivxlc]+|${NUMBER_WORD}(?:[- ]${NUMBER_WORD})*)`;
/** "Act One", "Part 2", "Book III: The Sea", "Volume One". */
const ACT_TITLE = new RegExp(`^(?:act|part|book|volume)\\s+${COUNT}\\b`, "i");
/** "Chapter 12", "Ch. 3", "Prologue", "Epilogue: After". */
const CHAPTER_TITLE = new RegExp(`^(?:(?:chapter|ch\\.?)\\s+${COUNT}\\b|(?:prologue|epilogue|interlude|preface|afterword|foreword|introduction|coda)\\b)`, "i");
/** The lines the app's own outline export adds: counts, and a chapter's tag and words. */
const COUNTS_LINE = /^(?:[\d,]+\s+(?:acts?|chapters?|words?)\s*(?:·\s*)?)+$/i;
const TAG_LINE = /^(?:[^·]+·\s*)?[\d,]+\s+words?$/i;
const EXPORT_SUBTITLE = /^outline\s*·/i;

function plain(markdown: string): string {
  return inlinesText(parseInlines(withoutNotes(markdown.trim()))).replace(/\s+/g, " ").trim();
}

function readLines(source: string): Line[] {
  const lines: Line[] = [];
  for (const raw of source.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n")) {
    if (!raw.trim()) {
      lines.push({ kind: "blank" });
      continue;
    }
    const heading = /^\s*(#{1,6})\s+(.+?)\s*#*\s*$/.exec(raw);
    if (heading) {
      lines.push({ kind: "heading", level: heading[1].length, text: plain(heading[2]) });
      continue;
    }
    const bullet = /^(\s*)(?:[-*+•–]|\d+[.)]|[a-z][.)])\s+(.+)$/i.exec(raw);
    if (bullet) {
      lines.push({ kind: "bullet", depth: bullet[1].length, text: plain(bullet[2]) });
      continue;
    }
    lines.push({ kind: "text", text: plain(raw) });
  }
  return lines;
}

/** Indents become levels 0, 1, 2…, however many spaces each one uses. */
function bulletLevels(lines: Line[]): Map<number, number> {
  const depths = [...new Set(lines.flatMap((line) => (line.kind === "bullet" ? [line.depth] : [])))].sort((a, b) => a - b);
  return new Map(depths.map((depth, index) => [depth, index]));
}

/** A line on its own that names an act or a chapter, as a plain-text outline writes them. */
function namedRole(text: string): Role | null {
  if (text.length > 90) return null;
  if (ACT_TITLE.test(text)) return "act";
  if (CHAPTER_TITLE.test(text)) return "chapter";
  return null;
}

/**
 * Read an outline written in Markdown or plain text: headings, nested lists,
 * or lines such as "Act One" and "Chapter 3: The Storm". The two highest
 * levels are acts and chapters (one level alone is chapters); anything under a
 * chapter in a list is a beat, and its paragraphs are the synopsis. The app's
 * own outline export reads back in the same way.
 */
export function parseOutline(source: string, bookTitle = ""): Outline {
  let lines = readLines(source).filter((line) => {
    if (line.kind !== "text") return true;
    return !COUNTS_LINE.test(line.text) && !TAG_LINE.test(line.text) && !EXPORT_SUBTITLE.test(line.text);
  });
  // The book's own title at the top (as the export puts it) is not an act.
  const first = lines.find((line) => line.kind !== "blank");
  const headingLevels = [...new Set(lines.flatMap((line) => (line.kind === "heading" ? [line.level] : [])))].sort((a, b) => a - b);
  if (first?.kind === "heading" && bookTitle && first.text.toLowerCase() === bookTitle.trim().toLowerCase() && lines.filter((line) => line.kind === "heading" && line.level === first.level).length === 1) {
    lines = lines.filter((line) => line !== first);
    headingLevels.splice(0, headingLevels.length, ...new Set(lines.flatMap((line) => (line.kind === "heading" ? [line.level] : []))));
    headingLevels.sort((a, b) => a - b);
  }
  const headings = (level: number) => lines.flatMap((line) => (line.kind === "heading" && line.level === level ? [line.text] : []));
  const levels = bulletLevels(lines);
  const bulletsAt = (level: number) => lines.flatMap((line) => (line.kind === "bullet" && levels.get(line.depth) === level ? [line.text] : []));
  const allNamed = (titles: string[], role: Role) => titles.length > 0 && titles.every((title) => namedRole(title) === role);
  const titledLines = lines.some((line) => line.kind === "text" && namedRole(line.text) !== null);

  // Which heading level is acts, which is chapters; then what the list levels are.
  let actHeading: number | null = null;
  let chapterHeading: number | null = null;
  if (headingLevels.length >= 2) {
    if (allNamed(headings(headingLevels[0]), "chapter")) chapterHeading = headingLevels[0];
    else [actHeading, chapterHeading] = headingLevels;
  } else if (headingLevels.length === 1) {
    if (allNamed(headings(headingLevels[0]), "act")) actHeading = headingLevels[0];
    else chapterHeading = headingLevels[0];
  }
  const bulletDepths = levels.size;
  let bulletRoles: Role[];
  if (chapterHeading !== null || titledLines) bulletRoles = ["beat"];
  else if (actHeading !== null) bulletRoles = ["chapter", "beat"];
  else if (bulletDepths >= 3) bulletRoles = ["act", "chapter", "beat"];
  else if (bulletDepths === 2) bulletRoles = allNamed(bulletsAt(0), "act") ? ["act", "chapter"] : ["chapter", "beat"];
  else bulletRoles = ["chapter"];

  const roleOf = (line: Line): Role | "text" | null => {
    if (line.kind === "blank") return null;
    if (line.kind === "heading") {
      // A heading that says what it is wins over its level.
      const named = namedRole(line.text);
      if (named === "act" && actHeading === null && chapterHeading === line.level) return "chapter";
      if (line.level === actHeading) return "act";
      if (line.level === chapterHeading) return named === "act" && actHeading === null ? "act" : "chapter";
      if (chapterHeading !== null && line.level > chapterHeading) return "beat";
      if (actHeading !== null && line.level > actHeading) return "chapter";
      return named ?? "chapter";
    }
    if (line.kind === "bullet") return bulletRoles[Math.min(levels.get(line.depth) ?? 0, bulletRoles.length - 1)];
    return namedRole(line.text) ?? "text";
  };

  const outline: Outline = [];
  let act: OutlineAct | null = null;
  let chapter: OutlineChapter | null = null;
  let paragraph: string[] = [];
  const flush = () => {
    if (chapter && paragraph.length) chapter.synopsis = [chapter.synopsis, paragraph.join(" ")].filter(Boolean).join("\n\n");
    paragraph = [];
  };
  const currentAct = () => {
    if (!act) {
      act = { title: null, chapters: [] };
      outline.push(act);
    }
    return act;
  };
  for (const line of lines) {
    const role = roleOf(line);
    if (role === null) {
      flush();
      continue;
    }
    const text = line.kind === "blank" ? "" : line.text;
    if (role === "act") {
      flush();
      chapter = null;
      act = { title: text, chapters: [] };
      outline.push(act);
    } else if (role === "chapter") {
      flush();
      chapter = { title: text, synopsis: "", beats: [] };
      currentAct().chapters.push(chapter);
    } else if (role === "beat") {
      flush();
      if (chapter) chapter.beats.push(text);
    } else if (chapter) {
      paragraph.push(text);
    }
  }
  flush();
  // An act-less start ("Prologue" before "Act One") joins the first act rather than standing alone untitled.
  if (outline.length > 1 && outline[0].title === null) {
    outline[1].chapters.unshift(...outline[0].chapters);
    outline.shift();
  }
  return unnumberExport(outline.filter((item) => item.chapters.length > 0 || item.title !== null));
}

/** The export numbers chapters through the book ("1. The Ferry"); those are positions, not titles. */
function unnumberExport(outline: Outline): Outline {
  const chapters = outline.flatMap((act) => act.chapters);
  const numbered = chapters.length > 0 && chapters.every((chapter, index) => chapter.title.startsWith(`${index + 1}. `));
  if (!numbered) return outline;
  return outline.map((act) => ({
    ...act,
    chapters: act.chapters.map((chapter) => {
      const title = chapter.title.replace(/^\d+\.\s+/, "");
      return { ...chapter, title: title.toLowerCase() === t("Untitled Chapter").toLowerCase() ? "" : title };
    }),
  }));
}

/** An outline from a Word document (as mammoth gives it): headings, nested lists and paragraphs. */
export function outlineSourceFromHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: string[] = [];
  const walk = (node: Element, depth: number) => {
    for (const child of [...node.children]) {
      const tag = child.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) out.push("", `${"#".repeat(Number(tag[1]))} ${child.textContent?.trim() ?? ""}`, "");
      else if (tag === "ul" || tag === "ol") walk(child, depth);
      else if (tag === "li") {
        const own = [...child.childNodes]
          .filter((part) => !(part instanceof Element && /^(ul|ol)$/i.test(part.tagName)))
          .map((part) => part.textContent ?? "")
          .join("")
          .trim();
        if (own) out.push(`${"  ".repeat(depth)}- ${own}`);
        for (const list of [...child.children].filter((part) => /^(ul|ol)$/i.test(part.tagName))) walk(list, depth + 1);
      } else if (tag === "p") out.push(child.textContent?.trim() ?? "", "");
      else walk(child, depth);
    }
  };
  walk(doc.body, 0);
  return out.join("\n");
}

/** What happens to one chapter of the new layout. */
export type PlannedChapter = {
  id: string;
  title: string;
  /** Already in the manuscript (keeping its words), or a new, empty one. */
  status: "kept" | "new";
  /** The title it had, when the outline changes it. */
  renamedFrom?: string;
  words: number;
};

export type PlannedAct = { id: string; title: string; isNew: boolean; chapters: PlannedChapter[] };

export type OutlinePlan = {
  acts: PlannedAct[];
  /** Chapters with writing (or planning) the outline no longer names: they go to Cut Content. */
  cut: { id: string; title: string; words: number }[];
  /** Empty chapters with nothing in them that the outline no longer names: they go. */
  dropped: { id: string; title: string }[];
  /** Whether any chapter of the manuscript has words in it now. */
  hasWriting: boolean;
  counts: { acts: number; chapters: number; added: number; kept: number; moved: number; renamed: number };
  project: Project;
  texts: Record<string, string>;
};

function key(title: string): string {
  return title
    .toLowerCase()
    .replace(/[“”"'‘’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** "Chapter 3: The Storm" and "The Storm" and "4 - Storm" all come to "storm": what a chapter is, apart from where. */
function subtitleKey(title: string): string {
  const named = CHAPTER_TITLE.exec(title.trim());
  let rest = named ? title.trim().slice(named[0].length) : title.trim();
  rest = rest.replace(/^\s*\d+\s*(?=[:.\u2013\u2014-])/, "").replace(/^\s*[:.\u2013\u2014-]+\s*/, "");
  if (named && /^(?:chapter|ch)/i.test(named[0]) === false) rest = `${named[0]} ${rest}`;
  return key(rest).replace(/^(?:the|a|an) /, "");
}

function hasPlanning(chapter: Chapter): boolean {
  return chapter.synopsis.trim() !== "" || chapter.beats.some((beat) => beat.text.trim() !== "");
}

/**
 * Lay the manuscript out as the outline has it. Chapters are matched to the
 * outline by title, then by what the title says besides its number, so a
 * chapter keeps its words when the outline moves or renumbers it. Beats that are
 * new start with `newStatus`, when there is one.
 */
export function planFromOutline(project: Project, texts: Record<string, string>, outline: Outline, newStatus?: SceneStatus): OutlinePlan {
  const order = manuscriptOrder(project);
  const byId = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const existing = order.flatMap((id) => byId.get(id) ?? []);
  const words = (id: string) => cachedWordCount(texts[id] ?? "");
  const wanted = outline.flatMap((act) => act.chapters);
  const matched = new Map<OutlineChapter, Chapter>();
  const taken = new Set<string>();
  for (const item of wanted) {
    const found = item.id && !taken.has(item.id) && existing.find((chapter) => chapter.id === item.id);
    if (found) {
      matched.set(item, found);
      taken.add(found.id);
    }
  }
  for (const pick of [(title: string) => key(title), subtitleKey]) {
    for (const item of wanted) {
      if (matched.has(item)) continue;
      const want = pick(item.title);
      if (!want) continue;
      const found = existing.find((chapter) => !taken.has(chapter.id) && pick(chapter.title) === want);
      if (found) {
        matched.set(item, found);
        taken.add(found.id);
      }
    }
  }

  // A detailed outline (one with any synopsis or beats) is taken as written; one of titles alone leaves the planning as it is.
  const detailed = wanted.some((item) => item.synopsis.trim() || item.beats.length);
  const actsLeft = [...project.acts];
  const chapters: Chapter[] = [];
  const nextTexts = { ...texts };
  const planned: PlannedAct[] = [];
  const acts: Act[] = outline.map((item, index) => {
    let act: Act | undefined;
    if (item.title === null) act = index === 0 ? actsLeft[0] : undefined;
    else act = actsLeft.find((candidate) => candidate.id === item.id) ?? actsLeft.find((candidate) => key(candidate.title) === key(item.title!) && !outline.some((other) => other.id === candidate.id));
    if (act) actsLeft.splice(actsLeft.indexOf(act), 1);
    const id = act?.id ?? createId("act");
    const title = item.title ?? act?.title ?? t("Draft");
    const plannedChapters: PlannedChapter[] = [];
    const chapterIds = item.chapters.map((entry) => {
      const found = matched.get(entry);
      const title = entry.title.trim() || found?.title || t("Untitled Chapter");
      const beatsFrom = (old: Beat[]): Beat[] =>
        entry.beats.map((text, at) => {
          const same = old.find((beat) => beat.text.trim() === text.trim());
          if (same) return same;
          // With as many scenes as before, one with new wording is the same scene reworded, and keeps its details.
          const reworded = old.length === entry.beats.length && !entry.beats.some((other) => other.trim() === old[at].text.trim()) ? old[at] : undefined;
          return reworded ? { ...reworded, text } : { id: createId("beat"), text, ...(newStatus ? { scene: { status: newStatus } } : {}) };
        });
      if (found) {
        chapters.push({
          ...found,
          title,
          synopsis: detailed ? entry.synopsis : found.synopsis,
          beats: detailed ? beatsFrom(found.beats) : found.beats,
        });
        plannedChapters.push({ id: found.id, title, status: "kept", renamedFrom: found.title !== title ? found.title : undefined, words: words(found.id) });
        return found.id;
      }
      const chapterId = createId("ch");
      chapters.push({ id: chapterId, title, filename: "", colorTagId: null, synopsis: entry.synopsis, beats: beatsFrom([]) });
      nextTexts[chapterId] = "";
      plannedChapters.push({ id: chapterId, title, status: "new", words: 0 });
      return chapterId;
    });
    planned.push({ id, title, isNew: !act, chapters: plannedChapters });
    return { id, title, chapterIds };
  });

  const cut: OutlinePlan["cut"] = [];
  const dropped: OutlinePlan["dropped"] = [];
  for (const chapter of existing) {
    if (taken.has(chapter.id)) continue;
    if (words(chapter.id) > 0 || hasPlanning(chapter)) {
      cut.push({ id: chapter.id, title: chapter.title, words: words(chapter.id) });
      chapters.push(chapter);
    } else {
      dropped.push({ id: chapter.id, title: chapter.title });
      delete nextTexts[chapter.id];
    }
  }
  // Chapters already in Cut Content stay there, after the ones cut now.
  const cutIds = [...(project.cut ?? []), ...cut.map((item) => item.id)];
  for (const id of project.cut ?? []) {
    const chapter = byId.get(id);
    if (chapter) chapters.push(chapter);
  }
  const placedIds = new Set([...chapters.map((chapter) => chapter.id), ...dropped.map((item) => item.id)]);
  // Anything else the project holds (no act, not cut) is left as it was.
  for (const chapter of project.chapters) if (!placedIds.has(chapter.id)) chapters.push(chapter);

  const next = withFilenames({ ...project, chapters, acts, cut: cutIds }).project;
  const newOrder = acts.flatMap((act) => act.chapterIds);
  const keptIds = newOrder.filter((id) => taken.has(id));
  const oldKept = order.filter((id) => taken.has(id));
  const oldAct = new Map(project.acts.flatMap((act) => act.chapterIds.map((id) => [id, act.id] as const)));
  const newAct = new Map(acts.flatMap((act) => act.chapterIds.map((id) => [id, act.id] as const)));
  const flat = planned.flatMap((act) => act.chapters);
  return {
    acts: planned,
    cut,
    dropped,
    hasWriting: existing.some((chapter) => words(chapter.id) > 0),
    counts: {
      acts: acts.length,
      chapters: newOrder.length,
      added: flat.filter((chapter) => chapter.status === "new").length,
      kept: keptIds.length,
      moved: keptIds.filter((id, index) => oldKept[index] !== id || oldAct.get(id) !== newAct.get(id)).length,
      renamed: flat.filter((chapter) => chapter.renamedFrom !== undefined).length,
    },
    project: next,
    texts: nextTexts,
  };
}

/** The manuscript's layout as an outline, each part carrying its id. */
export function outlineOf(project: Project): Outline {
  const byId = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const cut = new Set(project.cut ?? []);
  return project.acts.map((act) => ({
    id: act.id,
    title: act.title,
    chapters: act.chapterIds
      .flatMap((id) => (cut.has(id) ? [] : byId.get(id) ?? []))
      .map(({ id, title, synopsis, beats }) => ({ id, title, synopsis, beats: beats.map((beat) => beat.text.trim()).filter(Boolean) })),
  }));
}

/** An outline to read and edit: acts and chapters as headings, the synopsis, then the beats. Reads back with parseOutline. */
export function outlineText(outline: Outline): string {
  return outline
    .map((act) => {
      const body = act.chapters.map((chapter) => {
        const parts = [`## ${chapter.title || t("Untitled Chapter")}`];
        if (chapter.synopsis.trim()) parts.push(chapter.synopsis.trim());
        if (chapter.beats.length) parts.push(chapter.beats.map((beat) => `- ${beat}`).join("\n"));
        return parts.join("\n\n");
      });
      return [...(act.title === null ? [] : [`# ${act.title || t("Untitled Act")}`]), ...body].join("\n\n");
    })
    .join("\n\n") + "\n";
}

export const outlineMarkdown = (project: Project): string => outlineText(outlineOf(project));

/** An outline read back from edited text, with the ids it had before wherever a title is still there. */
export function withIds(outline: Outline, from: Outline): Outline {
  const acts = from.filter((act) => act.id);
  const chapters = from.flatMap((act) => act.chapters).filter((chapter) => chapter.id);
  const claim = <T extends { id?: string; title: string | null }>(list: T[], title: string | null) => {
    const at = list.findIndex((item) => key(item.title ?? "") === key(title ?? ""));
    return at < 0 ? {} : { id: list.splice(at, 1)[0].id };
  };
  return outline.map((act) => ({ ...act, ...claim(acts, act.title), chapters: act.chapters.map((chapter) => ({ ...chapter, ...claim(chapters, chapter.title) })) }));
}
