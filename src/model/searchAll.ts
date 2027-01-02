import { t } from "../i18n";
import type { View } from "../state/studio";
import { kindName } from "./entryTypes";
import { bible, ENTRY_KINDS, OVERVIEW_FIELDS, visibleFields } from "./bible";
import { plain } from "./find";
import { languages } from "./lexicon";
import { paperOf } from "./paper";
import { hostOf, KIND_NAMES, researchOf } from "./research";
import type { Project } from "./types";

/** Finding anything in a book by its name, or by the words in it. */
export type Place =
  | { kind: "chapter"; id: string; block?: number; at?: number; length?: number }
  | { kind: "outline"; id: string }
  | { kind: "entry" | "note" | "board" | "item"; id: string }
  | { kind: "view"; view: View }
  | { kind: "overview" }
  | { kind: "language" };
export type Hit = { place: Place; title: string; /** What it is, in a word or two. */ what: string; context?: { before: string; found: string; after: string } };

const ROOM = 60;
const flat = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

/** How well a name answers what was typed, from 0 for not at all. */
export function nameScore(name: string, query: string): number {
  const [text, sought] = [flat(name).trim(), flat(query).trim()];
  if (!text || !sought) return 0;
  if (text === sought) return 100;
  if (text.startsWith(sought)) return 90;
  const words = text.split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  if (` ${words.join(" ")}`.includes(` ${sought}`)) return 75;
  const parts = sought.split(/\s+/);
  // Every part begins a word of it, in any order: "ven mar" for "Mara Venn".
  if (parts.every((part) => words.some((word) => word.startsWith(part)))) return 65;
  if (text.includes(sought)) return sought.length > 1 ? 45 : 0;
  return 0;
}

/** Everything in the book that has a name, best answers first. */
export function findNames(project: Project, query: string): (Hit & { score: number })[] {
  const hits: (Hit & { score: number })[] = [];
  const add = (score: number, hit: Hit) => score > 0 && hits.push({ ...hit, score });
  const cut = new Set(project.cut ?? []);
  for (const chapter of project.chapters) add(nameScore(chapter.title, query), { place: { kind: "chapter", id: chapter.id }, title: chapter.title, what: cut.has(chapter.id) ? t("Cut") : t("Chapter") });
  for (const entry of bible(project).entries) {
    const alias = Math.max(0, ...entry.aliases.map((name) => nameScore(name, query)));
    add(Math.max(nameScore(entry.name, query), alias - 5), { place: { kind: "entry", id: entry.id }, title: entry.name, what: kindName(project, entry, ENTRY_KINDS) });
  }
  for (const { name, words } of languages(project)) {
    for (const word of words) add(Math.max(0, ...[word.word, ...(word.forms ?? [])].map((form) => nameScore(form, query))) - 1, { place: { kind: "language" }, title: word.word, what: name.trim() || t("Language") });
  }
  for (const board of project.boards) add(nameScore(board.name, query), { place: { kind: "board", id: board.id }, title: board.name || t("Untitled board"), what: t("Board") });
  for (const item of researchOf(project)) add(nameScore(item.title || hostOf(item.url), query), { place: { kind: "item", id: item.id }, title: item.title || hostOf(item.url), what: KIND_NAMES[item.kind] });
  return hits.sort((left, right) => right.score - left.score);
}

/** A pattern for the words as typed: any capitals, any spaces between, and either kind of quotation mark. */
export function wordsSought(query: string): RegExp | null {
  const text = query.trim();
  if (text.length < 2) return null;
  const source = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+").replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]');
  return new RegExp(source, "iu");
}

function around(text: string, pattern: RegExp): Hit["context"] {
  const match = pattern.exec(text);
  if (!match) return undefined;
  const [at, end] = [match.index, match.index + match[0].length];
  let start = Math.max(0, at - ROOM);
  if (start) start = Math.min(at, text.indexOf(" ", start) + 1 || at);
  let stop = Math.min(text.length, end + ROOM);
  if (stop < text.length) stop = Math.max(end, text.lastIndexOf(" ", stop));
  const line = (part: string) => part.replace(/\s+/g, " ");
  return { before: `${start ? "…" : ""}${line(text.slice(start, at))}`, found: line(match[0]), after: `${line(text.slice(end, stop))}${stop < text.length ? "…" : ""}` };
}

/** Where the words are written: in the chapters, the outline, the Story Bible, notes, boards, research and the scratchpad. A few to a chapter, so that one can't crowd out the rest. */
export function findWords(project: Project, texts: Record<string, string>, query: string, limit = 40): Hit[] {
  const pattern = wordsSought(query);
  if (!pattern) return [];
  const hits: Hit[] = [];
  const look = (place: Place, title: string, what: string, text: string | undefined) => {
    const context = text ? around(text, pattern) : undefined;
    if (context) hits.push({ place, title: title.trim() || t("Untitled"), what, context });
    return !!context;
  };
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const cut = project.cut ?? [];
  for (const id of [...project.acts.flatMap((act) => act.chapterIds).filter((id) => !cut.includes(id)), ...cut]) {
    const chapter = chapters.get(id);
    if (!chapter) continue;
    let found = 0;
    // A quick look first: most chapters don't have it. Marks inside the words can hide it, so only plain-looking ones are passed over.
    const prose = texts[id] ?? "";
    if (pattern.test(prose) || /[*_\\]/.test(prose)) {
      let title = chapter.title;
      for (const [block, item] of paperOf(project).read(prose).entries()) {
        if (item.type === "paragraph" && item.line?.type === "scene") title = plain(item);
        const text = plain(item);
        const match = pattern.exec(text);
        if (!match) continue;
        look({ kind: "chapter", id, block, at: match.index, length: match[0].length }, title, cut.includes(id) ? "Cut" : project.kind === "screenplay" ? "Script" : "Chapter", text);
        if ((found += 1) >= (project.kind === "screenplay" ? 12 : 3)) break;
      }
    }
    look({ kind: "outline", id }, chapter.title, "Outline", [chapter.synopsis, ...chapter.beats.map((beat) => beat.text)].filter(Boolean).join("\n"));
    if (hits.length >= limit) return hits.slice(0, limit);
  }
  for (const entry of bible(project).entries) {
    look({ kind: "entry", id: entry.id }, entry.name, kindName(project, entry, ENTRY_KINDS), [entry.summary, ...visibleFields(project, entry).map((field) => field.value), entry.page, ...(entry.changes ?? []).map((change) => change.value)].filter(Boolean).join("\n"));
  }
  look({ kind: "overview" }, "Overview", t("Story Bible"), [...OVERVIEW_FIELDS.map(({ key }) => bible(project).overview[key]), ...bible(project).themes.flatMap((theme) => [theme.statement, theme.shows])].filter(Boolean).join("\n"));
  for (const language of languages(project)) {
    look({ kind: "language" }, language.name, "Language", language.notes);
    for (const word of language.words) look({ kind: "language" }, word.word, language.name.trim() || "Language", [word.meaning, word.etymology, word.morphology].filter(Boolean).join("\n"));
  }
  for (const note of project.scratch ?? []) look({ kind: "note", id: note.id }, chapters.get(note.pin?.chapterId ?? "")?.title ?? "Note", "Note", note.text);
  for (const board of project.boards) look({ kind: "board", id: board.id }, board.name || t("Untitled board"), "Board", board.nodes.map((node) => [node.label, node.text].filter(Boolean).join(": ")).join("\n"));
  for (const item of researchOf(project)) look({ kind: "item", id: item.id }, item.title || hostOf(item.url), KIND_NAMES[item.kind], item.note);
  look({ kind: "view", view: "scratchpad" }, "Scratchpad", "Scratchpad", project.pad);
  return hits.slice(0, limit);
}
