import { sayingParts } from "../voice/ipa";
import { bible, type Entry } from "./bible";
import { plain } from "./find";
import { lexiconSayings } from "./lexicon";
import { paperOf } from "./paper";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * Where the Story Bible's entries turn up in the manuscript: which chapters
 * name each one, and how often, and the names the prose uses that have no
 * entry yet. A name is found as a whole word, by its name or any of its other
 * names; capitals count only when the entry says so, and phrases it lists as
 * not being it ("Dawnguard Saint" for "Saint") are left out.
 */

/** The book's text, read once: each paragraph's plain words, in reading order. */
export type BookText = { chapterId: string; text: string }[];

export function bookText(project: Project, texts: Record<string, string>): BookText {
  return manuscriptOrder(project).flatMap((chapterId) => paperOf(project).read(texts[chapterId] ?? "").map((block) => ({ chapterId, text: plain(block) })).filter((block) => block.text));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Any run of spaces in a name matches any run of spaces in the prose. */
const spaced = (name: string) => escape(name.trim()).replace(/\s+/g, "\\s+");

/** The names an entry goes by, longest first so "Mara Holt" is found before "Mara". */
export function entryNames(entry: Entry): string[] {
  const seen = new Set<string>();
  const later = (entry.changes ?? []).flatMap((change) => (change.key === "name" ? change.value : []));
  return [entry.name, ...entry.aliases, ...later]
    .map((name) => name.trim())
    .filter((name) => name && !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase()))
    .sort((left, right) => right.length - left.length);
}

function wordsPattern(names: string[], matchCase: boolean): RegExp | null {
  if (!names.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(spaced).join("|")})(?![\\p{L}\\p{N}])`, matchCase ? "gu" : "giu");
}

/** A pattern for an entry's names, whole words only; none for an entry with no name. */
export function entryPattern(entry: Entry): RegExp | null {
  return wordsPattern(entryNames(entry), !!entry.matchCase);
}

export type Mentions = {
  count: number;
  /** The chapters that name it, in manuscript order, with how often. */
  chapters: { id: string; count: number }[];
  /** Where it first comes up. */
  first?: { chapterId: string; text: string; at: number; length: number };
};

const NONE: Mentions = { count: 0, chapters: [] };

export function entryMentions(book: BookText, entry: Entry): Mentions {
  const pattern = entryPattern(entry);
  if (!pattern) return NONE;
  const exclude = wordsPattern((entry.exclude ?? []).map((phrase) => phrase.trim()).filter(Boolean), false);
  const counts = new Map<string, number>();
  let first: Mentions["first"];
  let count = 0;
  for (const { chapterId, text } of book) {
    const skip = exclude ? [...text.matchAll(exclude)].map((match) => [match.index!, match.index! + match[0].length]) : [];
    for (const match of text.matchAll(pattern)) {
      const at = match.index!;
      if (skip.some(([from, to]) => at >= from && at < to)) continue;
      count += 1;
      counts.set(chapterId, (counts.get(chapterId) ?? 0) + 1);
      first ??= { chapterId, text, at, length: match[0].length };
    }
  }
  return { count, chapters: [...counts].map(([id, value]) => ({ id, count: value })), first };
}

/** How often each entry is named in the book, by id. */
export function mentionCounts(project: Project, book: BookText): Map<string, number> {
  return new Map(bible(project).entries.map((entry) => [entry.id, entryMentions(book, entry).count]));
}

/** The sentence a mention is in, trimmed to about a line, for showing it in context. */
export function mentionContext(first: NonNullable<Mentions["first"]>, room = 70): { before: string; name: string; after: string } {
  const { text, at, length } = first;
  let start = Math.max(0, at - room);
  let end = Math.min(text.length, at + length + room);
  // Whole words only at the cut ends.
  if (start > 0) start = Math.min(at, text.indexOf(" ", start) + 1 || at);
  if (end < text.length) end = Math.max(at + length, text.lastIndexOf(" ", end));
  return {
    before: `${start > 0 ? "…" : ""}${text.slice(start, at).trimStart()}`,
    name: text.slice(at, at + length),
    after: `${text.slice(at + length, end).trimEnd()}${end < text.length ? "…" : ""}`,
  };
}

/** Everything an entry's own page says, as one text. */
const saidBy = (entry: Entry) => [entry.summary, entry.page, ...Object.values(entry.values), ...entry.extra.map((field) => field.value)].filter(Boolean).join("\n");

/** What an entry has to do with others: those its page names, those whose pages name it, and those it was linked with. */
export function linkedWith(project: Project, entry: Entry): { entries: { entry: Entry; tied: boolean }[]; chapterIds: string[] } {
  const own = saidBy(entry);
  const pattern = entryPattern(entry);
  const entries = bible(project).entries.flatMap((other) => {
    if (other.id === entry.id) return [];
    const tied = !!entry.links?.includes(other.id) || !!other.links?.includes(entry.id);
    return tied || (own && entryPattern(other)?.test(own)) || (pattern && new RegExp(pattern.source, pattern.flags).test(saidBy(other))) ? [{ entry: other, tied }] : [];
  });
  const chapters = new Set(entry.links ?? []);
  return { entries, chapterIds: manuscriptOrder(project).filter((id) => chapters.has(id)) };
}

/**
 * Names the book uses (as Insights finds them) that no entry covers. A name
 * counts as covered when it is an entry's name or other name, or one of the
 * words in one ("Holt" for "Mara Holt").
 */
export function namesWithoutEntry(project: Project, names: string[]): string[] {
  const covered = new Set<string>();
  for (const entry of bible(project).entries) {
    for (const name of entryNames(entry)) {
      covered.add(name.toLowerCase());
      for (const word of name.toLowerCase().split(/\s+/)) covered.add(word);
    }
  }
  const ignored = new Set((bible(project).ignoredNames ?? []).map((name) => name.toLowerCase()));
  return names.filter((name) => !covered.has(name.toLowerCase()) && !ignored.has(name.toLowerCase()));
}

/**
 * How the Story Bible says its names and the words of its languages, for Read Aloud, which goes word by
 * word: a one-word name takes the whole saying, a longer one pairs its words
 * with the saying's ("Ciaran Holt" with "KEER-an HOLT"). Sayings set in Read
 * Aloud itself come after, so they win.
 */
export function bibleSayings(project: Project): { word: string; as: string }[] {
  const names = bible(project).entries.flatMap((entry) => {
    const said = entry.say?.trim();
    const name = entry.name.trim();
    if (!said || !name) return [];
    const words = name.split(/\s+/);
    if (words.length === 1) return [{ word: name, as: said }];
    const parts = sayingParts(said);
    return parts.length === words.length ? words.map((word, index) => ({ word, as: parts[index] })) : [];
  });
  return [...lexiconSayings(project), ...names];
}

/** Every saying Read Aloud should use: the Story Bible's, then the writer's own on top. */
export function allSayings(project: Project | null | undefined): { word: string; as: string }[] | undefined {
  if (!project) return undefined;
  const fromBible = bibleSayings(project);
  if (!fromBible.length) return project.sayings;
  return [...fromBible, ...(project.sayings ?? [])];
}

/** Whether "How it's said" can reach Read Aloud: one word, or as many words as the name. */
export function sayingFits(entry: Entry): boolean {
  const said = entry.say?.trim();
  if (!said) return true;
  const words = entry.name.trim().split(/\s+/).length;
  return words === 1 || sayingParts(said).length === words;
}
