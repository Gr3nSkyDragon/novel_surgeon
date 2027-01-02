import { t } from "../i18n";
import { parseEnglishNumber, parseRoman } from "./numbers";
import { roman } from "./pageNumbers";
import { isPrologueTitle, prologueSubtitle } from "./prologue";
import { manuscriptOrder, withFilenames } from "./project";
import type { Project } from "./types";

/**
 * Chapter numbers that keep themselves in order. Only a title that starts with
 * a number ("Chapter 12", "Chapter Twelve: The Storm", "12") is ever changed,
 * and only its number: the wording and style around it stay as written.
 */

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const WORD = `(?:${[...ONES, ...TENS].filter(Boolean).sort((a, b) => b.length - a.length).join("|")}|hundred|and)`;
const WORDS = new RegExp(`^${WORD}(?:[ -]${WORD})*(?=\\s*(?:$|[:.,\\-\\u2013\\u2014]))`, "i");
const ROMAN = /^[ivxlcdm]+(?=\s*(?:$|[:.,\-\u2013\u2014]))/i;

/** These sit between or around the chapters, so they do not use up a number. */
const UNCOUNTED = /^(?:prologue|preface|foreword|introduction|interlude|intermission|epilogue|afterword|part|book|coda|appendix|acknowledge?ments?)\b/i;

type Style = "digit" | "word" | "roman";
type Numbered = { lead: string; number: string; rest: string; value: number; style: Style };

export function readNumber(title: string): Numbered | null {
  const bare = /^\s*(\d{1,3})\.?\s*$/.exec(title);
  if (bare) return { lead: "", number: bare[1], rest: "", value: Number(bare[1]), style: "digit" };
  const start = /^\s*(?:chapter|ch\.?)\s+/i.exec(title);
  if (!start) return null;
  const lead = start[0];
  const body = title.slice(lead.length);
  const found = (number: string, value: number | null, style: Style): Numbered | null => (value ? { lead, number, rest: body.slice(number.length), value, style } : null);
  const digits = /^\d+(?![\p{L}\p{N}])/u.exec(body);
  if (digits) return found(digits[0], Number(digits[0]), "digit");
  const words = WORDS.exec(body);
  if (words) return found(words[0], parseEnglishNumber(words[0]), "word");
  const numeral = ROMAN.exec(body)?.[0];
  if (!numeral) return null;
  const value = parseRoman(numeral);
  return value && value < 400 && roman(value) === numeral.toLowerCase() ? found(numeral, value, "roman") : null;
}

function inWords(value: number): string {
  if (value < 20) return ONES[value];
  if (value < 100) return TENS[Math.floor(value / 10)] + (value % 10 ? `-${ONES[value % 10]}` : "");
  const left = value % 100;
  return t("{x} hundred{x2}", { x: ONES[Math.floor(value / 100)], x2: left ? ` ${inWords(left)}` : "" });
}

/** The number written the way another one is: digits, words or numerals, in the same case. */
function writeLike(model: Pick<Numbered, "number" | "style">, value: number): string {
  if (model.style === "digit" || value > 999) return String(value);
  const text = model.style === "roman" ? roman(value) : inWords(value);
  if (model.number === model.number.toUpperCase()) return text.toUpperCase();
  if (model.style === "roman" || model.number === model.number.toLowerCase()) return text;
  return text.replace(/[a-z]+/g, (word) => word[0].toUpperCase() + word.slice(1));
}

const counts = (title: string) => !UNCOUNTED.test(title.trim()) && !isPrologueTitle(title);

/** How many chapters of the book use up a number. */
export function countedChapters(project: Project): number {
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  return manuscriptOrder(project).filter((id) => counts(titles.get(id) ?? "")).length;
}

/** "Chapter One" or "Chapter 1". Null for a title that takes no number, such as a prologue. */
export function chapterLabel(value: number, style: "word" | "digit", title = ""): string | null {
  return counts(title) ? t("Chapter {writeLike}", { writeLike: writeLike({ number: "One", style }, value) }) : null;
}

/** The book with its numbered titles counted afresh. The same object when they were already right. */
export function numberChapters(project: Project): Project {
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  const renamed = new Map<string, string>();
  let count = 0;
  for (const id of manuscriptOrder(project)) {
    const title = titles.get(id) ?? "";
    if (!counts(title)) continue;
    count += 1;
    const numbered = readNumber(title);
    if (numbered && numbered.value !== count) renamed.set(id, numbered.lead + writeLike(numbered, count) + numbered.rest);
  }
  if (renamed.size === 0) return project;
  const chapters = project.chapters.map((chapter) => (renamed.has(chapter.id) ? { ...chapter, title: renamed.get(chapter.id)! } : chapter));
  return withFilenames({ ...project, chapters }).project;
}

/** Whether chapters are numbered for the writer. Until they choose, only a book already numbered in order is kept that way. */
export function autoNumbers(project: Project): boolean {
  return project.autoNumber ?? numberChapters(project) === project;
}

/** A change to the book, with its numbers kept in order if chapters came, went or moved. */
export function keepNumbered(before: Project, after: Project): Project {
  if (!autoNumbers(before) || after.autoNumber === false) return after;
  return manuscriptOrder(before).join() === manuscriptOrder(after).join() ? after : numberChapters(after);
}

/** For a whole book just imported: numbers that start over in each part are the writer's own, so they are left alone. */
export function respectNumbers(project: Project): Project {
  return project.autoNumber && numberChapters(project) !== project ? { ...project, autoNumber: false } : project;
}

/** A name for a new chapter, in the style of the book's last numbered one. */
export function nextChapterTitle(project: Project): string {
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  const value = project.chapters.length + 1;
  for (const id of manuscriptOrder(project).reverse()) {
    const numbered = readNumber(titles.get(id) ?? "");
    if (numbered) return numbered.lead + writeLike(numbered, value);
  }
  return t("Chapter {value}", { value });
}

const PROLOGUE = /^prologue\b/i;

/** The first chapter whose title is a prologue, however it is told apart ("First Prologue", "Book Two Prologue"). */
export function prologueId(project: Pick<Project, "chapters" | "acts" | "cut">): string | null {
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  return manuscriptOrder(project).find((id) => isPrologueTitle(titles.get(id) ?? "")) ?? null;
}

/** The first chapter that uses up a number: chapter 1, once the book is counted. */
export function firstCountedId(project: Pick<Project, "chapters" | "acts" | "cut">): string | null {
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  return manuscriptOrder(project).find((id) => !UNCOUNTED.test((titles.get(id) ?? "").trim()) && !isPrologueTitle(titles.get(id) ?? "")) ?? null;
}

function titleLike(project: Project, value: number): string {
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  for (const id of manuscriptOrder(project)) {
    const numbered = readNumber(titles.get(id) ?? "");
    if (numbered) return numbered.lead + writeLike(numbered, value);
  }
  return t("Chapter {value}", { value });
}

function withSubtitle(head: string, rest: string): string {
  const extra = rest.trim();
  if (!extra) return head;
  if (/^[:.]/.test(extra)) return `${head}${extra}`;
  if (/^[-\u2013\u2014]/.test(extra)) return `${head} ${extra}`;
  return `${head}: ${extra}`;
}

function renameAndCount(project: Project, chapterId: string, title: string): Project {
  const chapters = project.chapters.map((chapter) => (chapter.id === chapterId ? { ...chapter, title } : chapter));
  return withFilenames(numberChapters({ ...project, chapters, autoNumber: true })).project;
}

/**
 * Turn a prologue into chapter 1. Numbered titles after it shift up by one,
 * in the style each is already written in.
 */
export function prologueToChapter(project: Project, chapterId: string): Project {
  const chapter = project.chapters.find((item) => item.id === chapterId);
  if (!chapter || !isPrologueTitle(chapter.title)) return project;
  const title = chapter.title.trim();
  // "Prologue: Ash" keeps its own separator; "Second Prologue: Ash" keeps only "Ash".
  const rest = PROLOGUE.test(title) ? title.replace(PROLOGUE, "") : prologueSubtitle(title);
  const head = titleLike(project, 1);
  return renameAndCount(project, chapterId, rest.trim() ? withSubtitle(head, rest) : head);
}

/**
 * Turn chapter 1 into a prologue. Numbered titles after it shift down by one.
 * Only the first counted chapter can become the prologue.
 */
export function chapterToPrologue(project: Project, chapterId: string): Project {
  if (firstCountedId(project) !== chapterId) return project;
  const chapter = project.chapters.find((item) => item.id === chapterId);
  if (!chapter) return project;
  const numbered = readNumber(chapter.title);
  const rest = numbered ? numbered.rest : chapter.title.trim() && !/^chapter\b/i.test(chapter.title.trim()) ? chapter.title.trim() : "";
  return renameAndCount(project, chapterId, rest.trim() ? withSubtitle("Prologue", rest) : t("Prologue"));
}
