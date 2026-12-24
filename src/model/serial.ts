import { escapeHtml, inlinesText, inlinesToHtml, parseProse, type Inline } from "./markdown";
import { noteCounter, stanzaEnds, verseInlines } from "./book";
import { manuscriptOrder } from "./project";
import type { Chapter, Project } from "./types";

/**
 * Posting a book online a chapter at a time: a chapter copied the way serial
 * sites take it, the days each will go up, and how far the finished ones will
 * last. Days are plain calendar days, "2026-03-09", so no time zone moves them.
 */
export const COPY_FORMATS = [
  { id: "rich", label: "Rich text", about: "Paste into most sites’ editors" },
  { id: "html", label: "HTML", about: "For a site’s HTML or source box" },
  { id: "text", label: "Plain text", about: "No bold or italics" },
] as const;
export type CopyFormat = (typeof COPY_FORMATS)[number]["id"];

export type SerialPost = {
  /** The day it is to go up. */
  date?: string;
  /** The day it did. */
  posted?: string;
  /** The writer's own word on whether it is finished. Without it, it is once every scene is marked done. */
  finished?: boolean;
};
export type Serial = {
  /** Weekdays to post on, 0 for Sunday. */
  days: number[];
  format: CopyFormat;
  /** Copy the chapter's title above it. Most sites have a box of their own for that. */
  title?: boolean;
  /** Added above and below every chapter copied. */
  before?: string;
  after?: string;
  /** How many finished chapters the writer likes to have waiting. */
  reserve?: number;
  posts: Record<string, SerialPost>;
};

export const serial = (project: Project): Serial => project.serial ?? { days: [1, 4], format: "rich", posts: {} };

/* ---------- Copying ---------- */

export type PostText = { html: string; text: string };

const BREAK = "* * *";

/** Plain tags only, with nothing a site's editor would strip or trip over. */
export function chapterForPosting(chapter: { title: string }, prose: string, { title, before, after }: Pick<Serial, "title" | "before" | "after"> = {}): PostText {
  const html: string[] = [];
  const text: string[] = [];
  const note = (words: string | undefined, end: boolean) => {
    const paragraphs = (words ?? "").split(/\n+/).map((line) => line.trim()).filter(Boolean);
    if (!paragraphs.length) return;
    if (end) {
      html.push("<hr>");
      text.push(BREAK);
    }
    html.push(...paragraphs.map((line) => `<p>${escapeHtml(line)}</p>`));
    text.push(...paragraphs);
    if (!end) {
      html.push("<hr>");
      text.push(BREAK);
    }
  };
  note(before, false);
  const name = chapter.title.trim();
  if (title && name) {
    html.push(`<h2>${escapeHtml(name)}</h2>`);
    text.push(name);
  }
  const blocks = parseProse(prose);
  const { notes, mark } = noteCounter((number) => `<sup>${number}</sup>`);
  const counted = noteCounter((number) => `[${number}]`);
  const plain = (inlines: Inline[]) => inlines.map((inline) => (inline.note === undefined ? inline.text : counted.mark(inline.note))).join("");
  blocks.forEach((block, index) => {
    if (block.type === "scene") {
      html.push(`<p style="text-align: center">${BREAK}</p>`);
      text.push(BREAK);
      return;
    }
    if (block.type === "verse") {
      const { start, end } = stanzaEnds(blocks, index);
      const line = verseInlines(block.inlines);
      // A stanza is one paragraph, its lines broken inside it.
      if (start) {
        html.push(`<p>${inlinesToHtml(line, false, mark)}`);
        text.push(plain(line));
      } else {
        html[html.length - 1] += `<br>${inlinesToHtml(line, false, mark)}`;
        text[text.length - 1] += `\n${plain(line)}`;
      }
      if (end) html[html.length - 1] += "</p>";
      return;
    }
    const inner = inlinesToHtml(block.inlines, false, mark);
    html.push(block.type === "quote" ? `<blockquote><p>${inner}</p></blockquote>` : `<p>${inner}</p>`);
    text.push(plain(block.inlines));
  });
  notes.forEach((words, index) => {
    html.push(`${index ? "" : "<hr>\n"}<p><small>${index + 1}. ${inlinesToHtml(words)}</small></p>`);
    text.push(`[${index + 1}] ${inlinesText(words)}`);
  });
  note(after, true);
  return { html: html.join("\n"), text: text.join("\n\n") };
}

/* ---------- Planning ---------- */

const pad = (value: number) => String(value).padStart(2, "0");
export const dayOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
/** Noon, so that no change of the clocks moves it to another day. */
export const dateOf = (day: string) => new Date(`${day}T12:00:00`);
export function addDays(day: string, count: number): string {
  const date = dateOf(day);
  date.setDate(date.getDate() + count);
  return dayOf(date);
}
export const daysBetween = (from: string, to: string) => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86_400_000);

export function setPost(project: Project, chapterId: string, patch: Partial<SerialPost>): Project {
  const plan = serial(project);
  const next = Object.fromEntries(Object.entries({ ...plan.posts[chapterId], ...patch }).filter(([, value]) => value !== undefined)) as SerialPost;
  const { [chapterId]: _old, ...posts } = plan.posts;
  return { ...project, serial: { ...plan, posts: Object.keys(next).length ? { ...posts, [chapterId]: next } : posts } };
}

export const setSerial = (project: Project, patch: Partial<Omit<Serial, "posts">>): Project => ({ ...project, serial: { ...serial(project), ...patch } });

/** Every chapter not posted yet, in order, onto the chosen weekdays from a day on. */
export function fillDates(project: Project, from: string): Project {
  const { days, posts } = serial(project);
  if (!days.length) return project;
  let day = from;
  let next = project;
  for (const id of manuscriptOrder(project)) {
    if (posts[id]?.posted) continue;
    while (!days.includes(dateOf(day).getDay())) day = addDays(day, 1);
    next = setPost(next, id, { date: day });
    day = addDays(day, 1);
  }
  return next;
}

export type SerialRow = { chapter: Chapter; post: SerialPost; finished: boolean; words: number; /** Its day has gone by. */ late: boolean };
export type SerialPlan = {
  rows: SerialRow[];
  posted: number;
  /** Finished and not posted. */
  reserve: number;
  /** Of those, how many can go up one after another before an unfinished one is in the way. */
  ready: number;
  /** The first chapter to post that isn't finished, when there is one. */
  short?: SerialRow;
  next?: SerialRow;
};

const isDone = (chapter: Chapter) => chapter.beats.length > 0 && chapter.beats.every((beat) => beat.scene?.status === "done");

/** How many of the book's chapters are finished, by the same rule everywhere. */
export const finishedChapters = (project: Project) =>
  manuscriptOrder(project).filter((id) => {
    const post = project.serial?.posts[id];
    const chapter = project.chapters.find((item) => item.id === id);
    return !!post?.posted || (post?.finished ?? (!!chapter && isDone(chapter)));
  }).length;

export function serialPlan(project: Project, words: (id: string) => number, today: string): SerialPlan {
  const { posts } = serial(project);
  const rows = manuscriptOrder(project).flatMap((id): SerialRow[] => {
    const chapter = project.chapters.find((item) => item.id === id);
    if (!chapter) return [];
    const post = posts[id] ?? {};
    return [{ chapter, post, finished: !!post.posted || (post.finished ?? isDone(chapter)), words: words(id), late: !post.posted && !!post.date && post.date < today }];
  });
  const waiting = rows.filter((row) => !row.post.posted);
  const gap = waiting.findIndex((row) => !row.finished);
  return {
    rows,
    posted: rows.length - waiting.length,
    reserve: waiting.filter((row) => row.finished).length,
    ready: gap < 0 ? waiting.length : gap,
    ...(gap >= 0 ? { short: waiting[gap] } : {}),
    ...(waiting.length ? { next: waiting[0] } : {}),
  };
}

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dateOf(value).getTime());

export function parseSerial(value: unknown, chapterIds: Set<string>): Serial | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const posts: Serial["posts"] = {};
  for (const [id, item] of Object.entries((raw.posts && typeof raw.posts === "object" ? raw.posts : {}) as Record<string, SerialPost | null>)) {
    if (!chapterIds.has(id) || !item) continue;
    posts[id] = { ...(isDay(item.date) ? { date: item.date } : {}), ...(isDay(item.posted) ? { posted: item.posted } : {}), ...(typeof item.finished === "boolean" ? { finished: item.finished } : {}) };
  }
  return {
    days: [...new Set((Array.isArray(raw.days) ? raw.days : []).filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].sort(),
    format: COPY_FORMATS.find((format) => format.id === raw.format)?.id ?? "rich",
    ...(raw.title === true ? { title: true } : {}),
    ...(typeof raw.before === "string" && raw.before ? { before: raw.before } : {}),
    ...(typeof raw.after === "string" && raw.after ? { after: raw.after } : {}),
    ...(typeof raw.reserve === "number" && raw.reserve > 0 ? { reserve: Math.round(raw.reserve) } : {}),
    posts,
  };
}
