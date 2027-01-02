import { t } from "../i18n";
import { escapeHtml, inlinesText, inlinesToHtml, isBox, isCell, parseProse, tableAt, type Cell, type Inline } from "./markdown";
import { createId } from "./ids";
import { noteCounter, senderLength, senderOf, stanzaEnds, verseInlines } from "./book";
import { sliceInlines } from "./passages";
import { openingOf, type Opening } from "./openings";
import { pictureWords } from "./pictures";
import { manuscriptOrder } from "./project";
import type { Chapter, Project } from "./types";

/**
 * Posting a book online a chapter at a time: a chapter copied the way serial
 * sites take it, the days each will go up, and how far the finished ones will
 * last. Days are plain calendar days, "2026-03-09", so no time zone moves them.
 */
export const COPY_FORMATS = [
  { id: "rich", label: t("Rich text"), about: t("Paste into most sites’ editors") },
  { id: "html", label: t("HTML"), about: t("For a site’s HTML or source box") },
  { id: "text", label: t("Plain text"), about: t("No bold or italics") },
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
/** How chapters are copied for one site. */
export type PostStyle = {
  format: CopyFormat;
  /** Copy the chapter's title above it. Most sites have a box of their own for that. */
  title?: boolean;
  /** Added above and below every chapter copied. */
  before?: string;
  after?: string;
};
export type SerialSite = PostStyle & { id: string; name: string };
/** Sites writers often post to, to choose from. Any other can be typed. */
export const SITE_IDEAS = ["Royal Road", "Wattpad", "Scribble Hub", "Patreon", "Substack", "Ream", "Tapas", "Archive of Our Own"];

/** Its own style is for every site that has none of its own. */
export type Serial = PostStyle & {
  /** Weekdays to post on, 0 for Sunday. */
  days: number[];
  sites?: SerialSite[];
  /** The site chapters are copied for now. */
  site?: string;
  /** How many finished chapters the writer likes to have waiting. */
  reserve?: number;
  posts: Record<string, SerialPost>;
};

export const serial = (project: Project): Serial => project.serial ?? { days: [1, 4], format: "rich", posts: {} };

/* ---------- Sites ---------- */

/** The site chapters are being copied for, if one is chosen. */
export const siteOf = (plan: Serial): SerialSite | undefined => plan.sites?.find((site) => site.id === plan.site);
export const postStyle = (plan: Serial): PostStyle => siteOf(plan) ?? plan;

/** Changes how chapters are copied for the chosen site, or for all the others. */
export function setPostStyle(project: Project, patch: Partial<PostStyle>): Project {
  const plan = serial(project);
  const site = siteOf(plan);
  return setSerial(project, site ? { sites: plan.sites!.map((item) => (item === site ? { ...item, ...patch } : item)) } : patch);
}

/** A site of its own, starting from how chapters are copied now, and chosen. One of the same name is only chosen. */
export function addSite(project: Project, name: string): Project {
  const called = name.trim().slice(0, 80);
  if (!called) return project;
  const plan = serial(project);
  const there = plan.sites?.find((site) => site.name.toLowerCase() === called.toLowerCase());
  if (there) return setSerial(project, { site: there.id });
  const { format, title, before, after } = postStyle(plan);
  const site: SerialSite = { id: createId("site"), name: called, format, title, before, after };
  return setSerial(project, { sites: [...(plan.sites ?? []), site], site: site.id });
}

export function removeSite(project: Project, id: string): Project {
  const plan = serial(project);
  const sites = (plan.sites ?? []).filter((site) => site.id !== id);
  return setSerial(project, { sites: sites.length ? sites : undefined, site: plan.site === id ? undefined : plan.site });
}

/* ---------- Copying ---------- */

export type PostText = { html: string; text: string };

const BREAK = "* * *";

/** Plain tags only, with nothing a site's editor would strip or trip over. */
export function chapterForPosting(chapter: { title: string } & Opening, prose: string, { title, before, after }: Pick<PostStyle, "title" | "before" | "after"> = {}): PostText {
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
  const { subtitle, quote, source } = openingOf(chapter);
  if (title && subtitle) {
    html.push(`<p><em>${escapeHtml(subtitle)}</em></p>`);
    text.push(subtitle);
  }
  if (quote.length) {
    html.push(`<blockquote><p><em>${quote.map(escapeHtml).join("<br>")}</em></p>${source ? `<p>${escapeHtml(source)}</p>` : ""}</blockquote>`);
    text.push([...quote, source].filter(Boolean).join("\n"));
  }
  const blocks = parseProse(prose);
  const { notes, mark } = noteCounter((number) => `<sup>${number}</sup>`, (picture) => escapeHtml(pictureWords(picture)));
  const counted = noteCounter((number) => `[${number}]`, pictureWords);
  const plain = (inlines: Inline[]) => inlines.map((inline) => (inline.note === undefined ? inline.text : counted.mark(inline.note))).join("");
  blocks.forEach((block, index) => {
    if (block.type === "scene") {
      html.push(`<p style="text-align: center">${BREAK}</p>`);
      text.push(BREAK);
      return;
    }
    if (block.type === "picture") {
      // Sites keep their own copies of pictures, so this marks where to add it.
      html.push(`<p>${escapeHtml(pictureWords(block))}</p>`);
      text.push(pictureWords(block));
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
    if (isBox(block.type)) {
      const { start, end } = stanzaEnds(blocks, index);
      const sender = block.type === "text" ? senderOf(inlinesText(block.inlines)) : "";
      const words = sender ? sliceInlines(block.inlines, senderLength(inlinesText(block.inlines))) : block.inlines;
      const line = `<p>${sender ? `<strong>${escapeHtml(sender)}:</strong> ` : ""}${inlinesToHtml(words, false, mark)}</p>`;
      // Sites keep a quotation set in, and nothing else that would mark a box off.
      html.push(`${start ? "<blockquote>" : ""}${line}${end ? "</blockquote>" : ""}`);
      text.push(plain(block.inlines));
      return;
    }
    if (isCell(block)) {
      const rows = tableAt(blocks, index);
      if (!rows) return;
      const cells = (row: number[]) => row.map((at) => blocks[at] as Cell);
      const drawn = rows.map((row) => `<tr>${cells(row).map(({ head, align, inlines }) => `<${head ? "th" : "td"}${align ? ` style="text-align: ${align}"` : ""}>${inlinesToHtml(inlines, false, mark)}</${head ? "th" : "td"}>`).join("")}</tr>`);
      const { start } = stanzaEnds(blocks, index);
      const { end } = stanzaEnds(blocks, rows.at(-1)!.at(-1)!);
      html.push(`${block.box && start ? "<blockquote>" : ""}<table>${drawn.join("")}</table>${block.box && end ? "</blockquote>" : ""}`);
      text.push(rows.map((row) => cells(row).map(({ inlines }) => plain(inlines)).join(" | ")).join("\n"));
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

/* ---------- Calendar ---------- */

const calendarText = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Calendar lines hold 75 bytes. The rest goes on lines of its own, each begun with a space, without cutting a letter in two. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  const lines: string[] = [];
  let part = "";
  let size = 0;
  for (const letter of line) {
    const length = bytes.encode(letter).length;
    if (size + length > 75) {
      lines.push(part);
      part = " ";
      size = 1;
    }
    part += letter;
    size += length;
  }
  return [...lines, part].join("\r\n");
}

/** The days still to come as a calendar file: an all-day event for each chapter. Imported again, it moves the events it made before. */
export function serialCalendar(project: Project, now = new Date()): { text: string; count: number } {
  const plan = serial(project);
  const site = siteOf(plan)?.name;
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const events = manuscriptOrder(project).flatMap((id) => {
    const { date, posted } = plan.posts[id] ?? {};
    if (!date || posted) return [];
    const title = project.chapters.find((chapter) => chapter.id === id)?.title.trim() || t("Untitled chapter");
    return [[
      "BEGIN:VEVENT",
      `UID:${id}-${project.createdAt ?? 0}@novel-surgeon`,
      `DTSTAMP:${stamp}`,
      // Of two copies of an event, calendars keep the one with the higher number.
      `SEQUENCE:${Math.floor(now.getTime() / 1000) - 1_700_000_000}`,
      `DTSTART;VALUE=DATE:${date.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${addDays(date, 1).replace(/-/g, "")}`,
      `SUMMARY:${calendarText(t("Post {title}", { title }))}`,
      `DESCRIPTION:${calendarText([project.title.trim() || "Untitled", site].filter(Boolean).join(", "))}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]];
  });
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Novel Surgeon//Web Serial//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${calendarText(project.title.trim() || "Untitled")}`, ...events.flat(), "END:VCALENDAR"];
  return { text: `${lines.map(fold).join("\r\n")}\r\n`, count: events.length };
}

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dateOf(value).getTime());

const parseStyle = (raw: Record<string, unknown>): PostStyle => ({
  format: COPY_FORMATS.find((format) => format.id === raw.format)?.id ?? "rich",
  ...(raw.title === true ? { title: true } : {}),
  ...(typeof raw.before === "string" && raw.before ? { before: raw.before } : {}),
  ...(typeof raw.after === "string" && raw.after ? { after: raw.after } : {}),
});

export function parseSerial(value: unknown, chapterIds: Set<string>): Serial | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const posts: Serial["posts"] = {};
  const sites = (Array.isArray(raw.sites) ? raw.sites : []).flatMap((item: Record<string, unknown> | null): SerialSite[] => (item && typeof item.id === "string" && typeof item.name === "string" && item.name ? [{ id: item.id, name: item.name, ...parseStyle(item) }] : []));
  for (const [id, item] of Object.entries((raw.posts && typeof raw.posts === "object" ? raw.posts : {}) as Record<string, SerialPost | null>)) {
    if (!chapterIds.has(id) || !item) continue;
    posts[id] = { ...(isDay(item.date) ? { date: item.date } : {}), ...(isDay(item.posted) ? { posted: item.posted } : {}), ...(typeof item.finished === "boolean" ? { finished: item.finished } : {}) };
  }
  return {
    days: [...new Set((Array.isArray(raw.days) ? raw.days : []).filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].sort(),
    ...parseStyle(raw),
    ...(sites.length ? { sites } : {}),
    ...(sites.some((site) => site.id === raw.site) ? { site: raw.site as string } : {}),
    ...(typeof raw.reserve === "number" && raw.reserve > 0 ? { reserve: Math.round(raw.reserve) } : {}),
    posts,
  };
}
