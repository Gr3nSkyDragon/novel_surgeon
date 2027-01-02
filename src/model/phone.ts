import { many, t, tn } from "../i18n";
import { blockMarkdown, isCell, parseProse, serializeProse } from "./markdown";
import { PICTURE_PATH, emptyBible, parseBible, removeEntry, type StoryBible } from "./bible";
import { moveNotePins } from "./notePins";
import { mergeProse } from "./mergeText";
import { parseBoards } from "./board";
import { outlineOf, type Outline, type OutlineChapter } from "./outlinePlan";
import { cutChapter, isCut, isLoose, manuscriptOrder, removeChapter, withFilenames } from "./project";
import { BIBLE, bibleMarks, takeBible } from "./phoneBible";
import { SCENES, sceneMarks, scenesTouched, takeScenes } from "./phoneScenes";
import { parseScratch } from "./scratch";
import { createId } from "./ids";
import type { Board, Chapter, PhoneMark, PhoneMarks, Project, ScratchNote } from "./types";
import { carryPins } from "./words";

/**
 * A book that has been out on the phone, coming home. Each chapter is
 * compared with how it was when it left, so only what the phone changed comes
 * in. A chapter written in on both sides is joined paragraph by paragraph;
 * where both changed the same words, the ones here stay in the book and the
 * phone's wait to be chosen (see clashes). Where nobody knows what the two
 * started from, the phone's whole chapter goes in Cut Content instead. What was
 * deleted on the phone goes here too, if nothing was done to it here since; a
 * chapter only goes as far as Cut Content.
 */
export type Copy = { project: Project; texts: Record<string, string> };
export type Homecoming = {
  updated: string[];
  added: string[];
  /** Changed in both places: the phone's version was put in Cut Content. */
  both: string[];
  /** Deleted on the phone, still here because it was changed here. */
  kept: string[];
  /** Deleted on the phone, and out of the book here. */
  removed: string[];
  /** Paragraphs changed in both places, waiting for a choice. */
  clashes: number;
  /** What came in besides chapters, each said in a few words. */
  also: string[];
};

/** A chapter's words as a short fingerprint. How the Markdown happens to be spaced makes no difference. */
const printOf = (text: string) => hash(serializeProse(parseProse(text)));

export function hash(words: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let at = 0; at < words.length; at += 1) {
    const code = words.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${words.length}-${(b >>> 0).toString(36)}-${(a >>> 0).toString(36)}`;
}

export function marksOf({ project, texts }: Copy): PhoneMarks {
  return {
    ...Object.fromEntries(project.chapters.map((chapter) => [chapter.id, { text: printOf(texts[chapter.id] ?? ""), title: chapter.title }])),
    ...pageMarks({ notes: project.scratch ?? [], boards: project.boards, pads: [{ id: PAD, text: project.pad ?? "" }] }),
    ...bibleMarks(project.bible, hash),
    ...sceneMarks(project, hash),
  };
}

type BookLike = { createdAt?: number; chapters: { id: string }[] };
/** Whether these are two copies of one book: made at the same moment or, for books too old to know when that was, with a chapter in common. */
export function sameBook(left: BookLike, right: BookLike): boolean {
  if (left.createdAt && right.createdAt) return left.createdAt === right.createdAt;
  const ids = new Set(left.chapters.map((chapter) => chapter.id));
  return right.chapters.some((chapter) => ids.has(chapter.id));
}

/** Says whether a book has changed in anything the phone gets, in a few letters. */
export function stateOf({ project, texts }: Copy): string {
  const { revision: _, versions: _versions, phone: _phone, ...rest } = project;
  return hash(JSON.stringify([rest, project.chapters.map((chapter) => texts[chapter.id] ?? "")]));
}

/** Marks a book whose snapshots the phone has seen. */
export const SNAPSHOTS = "snapshots";
/** Stands for words nobody has a record of, so that two versions which differ are both kept. */
const UNKNOWN: PhoneMark = { text: "?", title: "" };
const unknown = (items: { id: string }[]): PhoneMarks => Object.fromEntries(items.map(({ id }) => [id, UNKNOWN]));

/** Whether the phone last had this from a different desktop than the one called `at`. */
const fromElsewhere = (from: string | undefined, at: string | undefined) => !!from && !!at && from !== at;

/**
 * The book as the phone first had it from the desktop called `at`. One begun on
 * the phone was never sent there, so it is as the phone last sent it. One the
 * phone had from another desktop says nothing about this one, where older words
 * would otherwise pass for changes.
 */
export function firstSeen(phone: Project, desk: Project, at?: string): PhoneMarks {
  const { base = {}, desk: from, others } = phone.phone ?? {};
  if (!fromElsewhere(from, at)) return Object.keys(base).length ? base : { ...desk.phone?.brought };
  const had = others?.[at!];
  if (had) return had;
  return { ...bibleMarks(undefined, hash), [SCENES]: { text: "1", title: "" }, [SNAPSHOTS]: { text: "1", title: "" }, ...unknown([...(phone.scratch ?? []), ...phone.boards, { id: PAD }]), ...desk.phone?.brought };
}

/** The same for pages that come on their own. */
export const pagesFirstSeen = (pages: PageFile, at: string): PhoneMarks =>
  fromElsewhere(pages.desk, at) ? { ...bibleMarks(undefined, hash), ...unknown([...pages.notes, ...pages.boards, ...pages.pads]) } : pages.base;

/** How many other desktops a phone remembers. */
const OTHERS = 2;
/** What the phone remembers of each desktop, once it has the book from the one in `now`. */
export function rememberDesks(before: Project["phone"], now: Project["phone"]): Project["phone"] {
  const past = { ...before?.others, ...(before?.desk && before.base ? { [before.desk]: before.base } : {}) };
  const others = Object.entries(past).filter(([id]) => id !== now?.desk).slice(-OTHERS);
  return { ...now, others: others.length ? Object.fromEntries(others) : undefined };
}

const clashMark = (id: string) => `clash:${id}`;
const goneMark = (id: string) => `gone:${id}`;

/** Before a book is compared with a desktop's: the words that its changed chapters started from, out of the copy it came in, so that both sides' work can be joined. */
export function withStart({ project, texts }: Copy, start: Record<string, string>): Project {
  const { base, brought } = project.phone ?? {};
  if (!base) return project;
  const marks = { ...base };
  for (const { id } of project.chapters) {
    const [mark, words] = [base[id], start[id]];
    if (!mark || words === undefined || printOf(words) !== mark.text) continue;
    marks[id] = { ...mark, after: brought?.[id]?.text ?? "", ...(printOf(texts[id] ?? "") === mark.text ? {} : { words }) };
  }
  return { ...project, phone: { ...project.phone, base: marks } };
}

/**
 * The desktop's book with the phone's work brought into it. `at` is which
 * desktop that is. `onPhone` is for the phone, taking a newer copy in: there a
 * chapter that was deleted is gone.
 */
export function bringHome(desk: Copy, phone: Copy, at?: string, onPhone = false): Copy & { report: Homecoming } {
  const brought: PhoneMarks = { ...desk.project.phone?.brought };
  const seen = firstSeen(phone.project, desk.project, at);
  const base = fromElsewhere(phone.project.phone?.desk, at) ? seen : phone.project.phone?.base ?? {};
  const report: Homecoming = { updated: [], added: [], both: [], kept: [], removed: [], clashes: 0, also: [] };
  const texts = { ...desk.texts };
  let project = desk.project;
  /** Chapters whose words were changed in both places just now. */
  const clashed = new Set<string>();
  const find = (id: string) => project.chapters.find((chapter) => chapter.id === id);
  const update = (chapter: Chapter, text: string) => {
    project = carryPins(project, chapter.id, texts[chapter.id] ?? "", text);
    texts[chapter.id] = text;
    report.updated.push(chapter.title);
  };
  const add = (chapter: Chapter, text: string, after: string | undefined, cut: boolean, loose = false) => {
    project = insert(project, chapter, after, cut);
    if (loose) project = { ...project, loose: [...(project.loose ?? []), chapter.id] };
    texts[chapter.id] = text;
  };

  const order = [...phone.project.acts.flatMap((act) => act.chapterIds), ...(phone.project.cut ?? [])];
  let before: string | undefined;
  for (const id of order) {
    const theirs = phone.project.chapters.find((chapter) => chapter.id === id);
    if (!theirs) continue;
    const text = phone.texts[id] ?? "";
    const now: PhoneMark = { text: printOf(text), title: theirs.title };
    const [was, had] = [base[id], brought[id]];
    const ours = find(id);
    const cut = !!phone.project.cut?.includes(id);
    delete brought[goneMark(id)];
    // Whether the phone sent this chapter after it last got a copy. An older phone app doesn't say.
    const later = had && was?.after !== undefined && had.text !== was.after;
    const changed = was?.after === undefined ? now.text !== was?.text && now.text !== had?.text : now.text !== (later ? had : was).text;
    /** To be told what changes next time. Once the phone has a new copy, that says it. */
    const sent: PhoneMark = now.text === was?.text ? now : { ...now, words: text };
    if (!ours) {
      // Deleted here, and nothing new was written in it since.
      if ((now.text === was?.text || now.text === had?.text) && !scenesTouched(theirs, seen, brought, hash)) continue;
      // Its scenes are put in below, with everyone else's.
      add(seen[SCENES] ? { ...theirs, beats: [] } : theirs, text, before, cut, isLoose(phone.project, id));
      report.added.push(theirs.title);
      brought[id] = sent;
    } else {
      const mine = printOf(texts[id] ?? "");
      if (theirs.title !== ours.title && [was?.title, had?.title].includes(ours.title) && ![was?.title, had?.title].includes(theirs.title)) {
        project = { ...project, chapters: project.chapters.map((chapter) => (chapter.id === id ? { ...chapter, title: theirs.title } : chapter)) };
        if (now.text === mine || now.text === was?.text || now.text === had?.text) report.updated.push(theirs.title);
      }
      // Sent back just as it came, a chapter leaves only its mark here; the phone still has the words.
      const start = later && had.text !== was.text ? had.words : was?.words;
      if (now.text === mine) brought[id] = sent;
      else if (changed) {
        if (mine === was?.text || mine === had?.text) update(find(id)!, text);
        else if (start !== undefined) {
          const { blocks, clashes } = mergeProse(parseProse(start), parseProse(texts[id] ?? ""), parseProse(text));
          const merged = serializeProse(blocks);
          if (printOf(merged) !== mine) update(find(id)!, merged);
          const words = (block: ReturnType<typeof parseProse>[number] | null) => (block ? (isCell(block) ? blockMarkdown(block) : serializeProse([block])) : "");
          for (const clash of clashes) {
            const [ours, other] = [words(clash.mine), words(clash.theirs)];
            const key = hash(`${id}\n${ours}\n${other}`);
            if (brought[clashMark(key)]) continue;
            brought[clashMark(key)] = { text: "1", title: "" };
            project = { ...project, clashes: [...(project.clashes ?? []), { id: key, chapterId: id, block: clash.block, mine: ours, theirs: other }] };
            report.clashes += 1;
          }
        } else {
          // Later versions from the phone go to the same second copy, until that one is changed here too.
          const second = find(`${id}-phone`);
          const free = second && printOf(texts[second.id] ?? "") === brought[second.id]?.text;
          const copyId = second && !free ? createId("ch") : `${id}-phone`;
          if (free) update(second, text);
          else add({ ...theirs, id: copyId, title: t("{title} (from phone)", { title: theirs.title }), beats: [], synopsis: "" }, text, undefined, true);
          brought[copyId] = { ...now, title: t("{title} (from phone)", { title: theirs.title }) };
          report.both.push(theirs.title);
          clashed.add(id);
        }
        brought[id] = sent;
      } else if (now.text === was?.text && !had) {
        // Untouched on the phone: this one stands.
      } else brought[id] = now.text === had?.text ? { ...sent, words: sent.words && (had.words ?? sent.words) } : sent;
    }
    if (!cut) before = id;
  }
  // Found on the phone the last time, and met with a choice there: those not settled here yet.
  for (const clash of phone.project.clashes ?? []) {
    if (brought[clashMark(clash.id)] || !find(clash.chapterId)) continue;
    brought[clashMark(clash.id)] = { text: "1", title: "" };
    project = { ...project, clashes: [...(project.clashes ?? []), clash] };
    report.clashes += 1;
  }
  for (const id of Object.keys(base)) {
    const ours = find(id);
    if (!ours || order.includes(id)) continue;
    const mine = printOf(texts[id] ?? "");
    const put = project.cut?.includes(id) && !isLoose(project, id);
    // Taken out here once already, so if it is in the book now, it was put back.
    const back = brought[goneMark(id)] && !put;
    if (back || (mine !== base[id].text && mine !== brought[id]?.text)) {
      if (!put) report.kept.push(ours.title);
      continue;
    }
    if (onPhone) {
      if (!isCut(project, id) && manuscriptOrder(project).length < 2) continue;
      project = removeChapter(project, id);
      delete texts[id];
      continue;
    }
    brought[goneMark(id)] = { text: "1", title: "" };
    if (put) continue;
    project = cutChapter(project, id);
    report.removed.push(ours.title);
  }
  const planned = takeScenes(desk.project, project, phone.project, clashed, seen, brought, hash);
  const home = withFilenames({ ...planned.project, phone: { brought } }).project;
  // New notes are pinned to the phone's words, which may read differently here.
  const known = new Set((desk.project.scratch ?? []).map((note) => note.id));
  const pinned = new Set((phone.project.scratch ?? []).flatMap((note) => (note.pin && !known.has(note.id) ? note.pin.chapterId : [])));
  const scratch = [...pinned].reduce((notes, id) => (texts[id] === undefined ? notes.map((note) => (note.pin?.chapterId === id ? unpinned(note) : note)) : moveNotePins(notes, id, phone.texts[id] ?? "", texts[id])), phone.project.scratch ?? []);
  // An empty scratchpad is only news if there was something on it: its page may have gone to the loose ones.
  const pad = phone.project.pad ?? "";
  const pads = pad || seen[PAD] ? [{ id: PAD, text: pad }] : [];
  const pages = takePages(home, { notes: scratch, boards: phone.project.boards, pads, bible: seen[BIBLE] ? phone.project.bible ?? emptyBible() : undefined }, seen);
  return { project: pages.project, texts, report: { ...report, also: [...planned.news, ...pages.news] } };
}

const unpinned = ({ pin: _, ...note }: ScratchNote): ScratchNote => note;

/** A chapter put in after another one, wherever that is, or at the front of the book. */
function insert(project: Project, chapter: Chapter, after: string | undefined, cut: boolean): Project {
  const chapters = [...project.chapters, { ...chapter, colorTagId: project.colorTags.some((tag) => tag.id === chapter.colorTagId) ? chapter.colorTagId : null }];
  if (cut) return { ...project, chapters, cut: [...(project.cut ?? []), chapter.id] };
  const place = (ids: string[], at: number) => [...ids.slice(0, at), chapter.id, ...ids.slice(at)];
  if (after && project.cut?.includes(after)) return { ...project, chapters, cut: place(project.cut, project.cut.indexOf(after) + 1) };
  if (!project.acts.length) return { ...project, chapters, acts: [{ id: createId("act"), title: t("Draft"), chapterIds: [chapter.id] }] };
  const home = Math.max(0, project.acts.findIndex((act) => after && act.chapterIds.includes(after)));
  return {
    ...project,
    chapters,
    acts: project.acts.map((act, index) => (index === home ? { ...act, chapterIds: place(act.chapterIds, after ? act.chapterIds.indexOf(after) + 1 : 0) } : act)),
  };
}

/** What happened, in a sentence or two. */
export function homecomingText({ updated, added, both, kept, removed, clashes, also }: Homecoming): string {
  const count = (list: string[]) => many(list.length, "chapter");
  const parts: string[] = [];
  if (updated.length) parts.push(t("{count} updated", { count: count(updated) }));
  if (added.length) parts.push(t("{count} added", { count: count(added) }));
  if (both.length) parts.push((both.length > 1 ? t("{count} changed in both places, so the phone's version is in Cut Content as “{x} (from phone)” and so on", { count: count(both), x: both[0] }) : t("{count} changed in both places, so the phone's version is in Cut Content as “{x} (from phone)”", { count: count(both), x: both[0] })));
  if (removed.length) parts.push(tn(removed.length, "{count} deleted there is in Cut Content", "{count} deleted there are in Cut Content", { count: count(removed) }));
  parts.push(...also);
  if (clashes) parts.push(tn(clashes, "{clashes} paragraph changed in both places", "{clashes} paragraphs changed in both places", { clashes }));
  if (!parts.length) parts.push(t("Nothing new from the phone"));
  const said = `${sentence(parts)}.`;
  return kept.length ? tn(kept.length, "{said} {count} deleted on the phone is still here.", "{said} {count} deleted on the phone are still here.", { said, count: count(kept) }) : said;
}

const sentence = (parts: string[]) => parts.join(", ").replace(/^./, (letter) => letter.toUpperCase());

/** The desktop's one scratchpad, among the phone's many pages. */
export const PAD = "pad";
export type PadPage = { id: string; title?: string; text: string; /** As it was when the phone opened it. */ was?: string };
export type Pages = { notes: ScratchNote[]; boards: Board[]; pads: PadPage[]; bible?: StoryBible };

/** The same whatever order an item's parts were written in, and whether an empty one was written at all. */
function plain(value: unknown): string {
  return JSON.stringify(value, (_, part) => {
    if (!part || typeof part !== "object" || Array.isArray(part)) return part;
    return Object.fromEntries(Object.entries(part).filter(([, item]) => item !== undefined && !(item && typeof item === "object" && Object.keys(item).length === 0)).sort(([a], [b]) => (a < b ? -1 : 1)));
  });
}
const boardPrint = ({ id: _, ...board }: Board) => hash(plain(board));
/** What a phone or a book from when there were mood boards may have marked one of them with, now that it is read as a board like any other. */
const moodPrint = (board: Board) => boardPrint({ ...board, kind: "mood" as Board["kind"] });
const wordPrint = (text: string) => hash(text.trim());
const notePrint = ({ text, color }: ScratchNote) => (color ? hash(`${text.trim()}\n${color}`) : wordPrint(text));

export function pageMarks({ notes, boards, pads }: Omit<Pages, "bible">): PhoneMarks {
  return {
    ...Object.fromEntries(notes.map((note) => [note.id, { text: notePrint(note), title: "" }])),
    ...Object.fromEntries(boards.map((board) => [board.id, { text: boardPrint(board), title: board.name }])),
    ...Object.fromEntries(pads.map((pad) => [pad.id, { text: wordPrint(pad.text), title: "" }])),
  };
}

/**
 * What to do with one page from the phone, by the same rule as a chapter.
 * `now` is the phone's version and `mine` the one here, if there is one; `was`
 * is how the phone first had it, and `had` the last version it sent.
 */
function judge(now: string, mine: string | undefined, was?: string, had?: string): "skip" | "same" | "add" | "update" | "both" {
  if (mine === undefined) return now === was || now === had ? "skip" : "add";
  if (now === mine) return "same";
  // Nothing says who changed it, so the one here stands.
  if (now === was || now === had || (!was && !had)) return "skip";
  return mine === was || mine === had ? "update" : "both";
}

/** Notes, boards and scratchpad pages brought into a book. Sending a page again updates it, and nothing written here is lost. */
export function takePages(book: Project, pages: Pages, base: PhoneMarks): { project: Project; news: string[] } {
  const brought: PhoneMarks = { ...book.phone?.brought };
  const news: string[] = [];

  // The old mark means the same as the new one, so a board nobody touched doesn't look changed.
  const settled = new Map([...book.boards, ...pages.boards].map((board) => [moodPrint(board), boardPrint(board)]));
  const known = { ...base };
  for (const marks of [known, brought])
    for (const board of pages.boards) {
      const print = settled.get(marks[board.id]?.text);
      if (print) marks[board.id] = { ...marks[board.id], text: print };
    }

  /** Notes and boards alike: put each one in its place in the list, or beside the one here if both changed. */
  function take<T extends { id: string }>(here: T[], theirs: T[], print: (item: T) => string, merge: (mine: T, item: T) => T, second: (item: T) => T, title: (item: T) => string, blank: (item: T) => boolean = () => false) {
    // Deleted on the phone, and still as the phone had it.
    const isGone = (item: T) => !!known[item.id] && !blank(item) && !theirs.some((other) => other.id === item.id) && [known[item.id].text, brought[item.id]?.text].includes(print(item));
    let list = here.filter((item) => !isGone(item));
    const removed = here.filter(isGone);
    const [added, updated, both]: T[][] = [[], [], []];
    for (const item of theirs) {
      const now = print(item);
      const mine = list.find((one) => one.id === item.id);
      const verdict = judge(now, mine && print(mine), known[item.id]?.text, brought[item.id]?.text);
      if (verdict === "skip") continue;
      if (verdict === "add") added.push(item);
      if (verdict === "update") {
        list = list.map((one) => (one === mine ? merge(mine, item) : one));
        updated.push(item);
      }
      if (verdict === "both") {
        const twin = second(item);
        const old = list.find((one) => one.id === twin.id);
        const free = old && print(old) === brought[twin.id]?.text;
        const copy = old && !free ? { ...twin, id: createId("copy") } : twin;
        if (free) list = list.map((one) => (one === old ? copy : one));
        else list = [...list, copy];
        brought[copy.id] = { text: print(copy), title: "" };
        both.push(item);
      }
      brought[item.id] = { text: now, title: title(item) };
    }
    return { list, added, updated, both, removed };
  }

  const notes = take(
    book.scratch ?? [],
    pages.notes.filter((note) => note.text.trim()).map((note) => (note.pin && !book.chapters.some((chapter) => chapter.id === note.pin!.chapterId) ? unpinned(note) : note)),
    notePrint,
    ({ color: _, ...mine }, note) => ({ ...mine, text: note.text, ...(note.color ? { color: note.color } : {}) }),
    (note) => ({ id: `${note.id}-phone`, text: note.text, createdAt: note.createdAt, ...(note.color ? { color: note.color } : {}), ...(note.page ? { page: note.page } : {}) }),
    () => "",
    (note) => !note.text.trim(),
  );
  if (notes.added.length) news.push(t("{count} added", { count: many(notes.added.length, "note") }));
  if (notes.removed.length) news.push(t("{count} deleted", { count: many(notes.removed.length, "note") }));
  if (notes.updated.length) news.push(t("{count} updated", { count: many(notes.updated.length, "note") }));
  if (notes.both.length) news.push(t("{count} changed in both places, so both versions are kept", { count: many(notes.both.length, "note") }));

  const boards = take(
    book.boards,
    pages.boards,
    boardPrint,
    (_, board) => board,
    (board) => ({ ...board, id: `${board.id}-phone`, name: t("{name} (from phone)", { name: board.name }) }),
    (board) => board.name,
  );
  const named = (list: Board[]) => list.map((board) => `“${board.name}”`).join(" and ");
  if (boards.added.length) news.push(t("board {added} added", { added: named(boards.added) }));
  if (boards.removed.length) news.push(t("board {removed} deleted", { removed: named(boards.removed) }));
  if (boards.updated.length) news.push(t("board {updated} updated", { updated: named(boards.updated) }));
  if (boards.both.length) news.push(t("board {named} changed in both places, so the phone's version is beside it", { named: named(boards.both) }));

  // Pages go into the one scratchpad, each where it already is, or at the end.
  let pad = book.pad ?? "";
  let padded = false;
  const put = (text: string) => {
    if (!text.trim()) return;
    pad = [pad.trimEnd(), text.trim()].filter(Boolean).join("\n\n");
    padded = true;
  };
  const newLines = (text: string, before: string) => {
    const seen = new Set(`${pad}\n${before}`.split("\n").map((line) => line.trim()));
    return text.split("\n").filter((line) => line.trim() && !seen.has(line.trim())).join("\n");
  };
  for (const page of pages.pads) {
    const now = wordPrint(page.text);
    const had = brought[page.id];
    if (page.id === PAD) {
      const verdict = judge(now, wordPrint(pad), base[PAD]?.text, had?.text);
      if (verdict === "skip") continue;
      if (verdict === "update") [pad, padded] = [page.text, true];
      if (verdict === "both") put(newLines(page.text, page.was ?? ""));
      brought[PAD] = { text: now, title: "" };
      continue;
    }
    if (!page.text.trim() || now === had?.text) continue;
    const title = page.title?.trim();
    const words = [title && !page.text.trim().startsWith(title) ? title : "", page.text.trim()].filter(Boolean).join("\n");
    if (had?.words && pad.includes(had.words)) [pad, padded] = [pad.replace(had.words, () => words), true];
    else put(had?.words ? newLines(words, had.words) : words);
    brought[page.id] = { text: now, title: title ?? "", words };
  }
  if (padded) news.push(t("scratchpad updated"));

  const story = pages.bible && takeBible(book.bible, pages.bible, base, brought, hash);
  if (story) news.push(...story.news);

  const scratch = notes.added.length ? [...notes.added, ...notes.list] : notes.list;
  const next: Project = { ...book, ...(story?.news.length ? { bible: story.bible } : {}) };
  return {
    project: { ...(story?.gone ?? []).reduce(removeEntry, next), ...(book.scratch || scratch.length ? { scratch } : {}), boards: [...boards.list, ...boards.added], ...(padded ? { pad } : {}), phone: { ...book.phone, brought } },
    news,
  };
}

/**
 * An outline from the phone. `was` is each chapter as the phone first had it,
 * so that what has changed here since is not undone.
 */
export type PhoneOutline = { outline: Outline; was: Record<string, string> };
const chapterPrint = (chapter: OutlineChapter) => hash(plain([chapter.title.trim(), chapter.beats]));
export const outlineMarks = (outline: Outline): Record<string, string> => Object.fromEntries(outline.flatMap((act) => act.chapters).flatMap((chapter) => (chapter.id ? [[chapter.id, chapterPrint(chapter)]] : [])));

/** The phone's outline with the desktop's own changes since put into it: chapters added here, and beats and titles written here. */
export function joinOutline(project: Project, { outline, was }: PhoneOutline): Outline {
  const desk = outlineOf(project);
  const here = new Map(desk.flatMap((act) => act.chapters).map((chapter) => [chapter.id!, chapter]));
  const named = new Set(outline.flatMap((act) => act.chapters).map((chapter) => chapter.id));
  const joined = outline.map((act) => ({
    ...act,
    chapters: act.chapters.flatMap((chapter): OutlineChapter[] => {
      const mine = chapter.id ? here.get(chapter.id) : undefined;
      const before = chapter.id ? was[chapter.id] : undefined;
      if (!mine) return before && before === chapterPrint(chapter) ? [] : [{ ...chapter, id: undefined }];
      if (before === chapterPrint(chapter)) return [mine];
      if (before === chapterPrint(mine)) return [{ ...chapter, synopsis: mine.synopsis }];
      return [{ ...chapter, synopsis: mine.synopsis, beats: [...chapter.beats, ...mine.beats.filter((beat) => !chapter.beats.includes(beat))] }];
    }),
  }));
  if (!Object.keys(was).length) return joined;
  // Chapters the phone has never seen go in after the one they follow here.
  let before: string | undefined;
  for (const chapter of desk.flatMap((act) => act.chapters)) {
    if (!named.has(chapter.id) && !was[chapter.id!]) {
      const home = joined.find((act) => act.chapters.some((item) => item.id === before)) ?? joined[0];
      if (home) home.chapters.splice(before ? home.chapters.findIndex((item) => item.id === before) + 1 : 0, 0, chapter);
      else joined.push({ title: null, chapters: [chapter] });
    }
    if (joined.some((act) => act.chapters.some((item) => item.id === chapter.id))) before = chapter.id;
  }
  return joined;
}

/** Whether two outlines lay the book out alike, whatever ids they go by. */
export const sameOutline = (left: Outline, right: Outline): boolean => {
  const layout = (outline: Outline) => JSON.stringify(outline.map((act) => [act.title?.trim() ?? "", act.chapters.map((chapter) => [chapter.title.trim(), chapter.beats.map((beat) => beat.trim())])]));
  return layout(left) === layout(right);
};

/** Pages sent on their own, without a book: what the phone app shares from every tab but Write. */
export type PageFile = Pages & {
  kind: "novel-surgeon-pages";
  /** The desktop book these were opened from, if they were. */
  book?: { title: string; chapters: string[] };
  base: PhoneMarks;
  /** Which desktop that was. */
  desk?: string;
  outline?: PhoneOutline;
  /** Pictures added to these boards on the phone, by their file in the book, in base64. */
  pictures?: Record<string, string>;
};
/** A picture's file: its name is made from what is in it, so the same picture is never stored twice. */
export { PICTURE_PATH };

export const writePages = (file: Partial<PageFile>): string => JSON.stringify({ notes: [], boards: [], pads: [], base: {}, ...file, kind: "novel-surgeon-pages" });

/** Null when the file is something else, such as a whole book. */
export function readPages(text: string): PageFile | null {
  if (!text.startsWith("{")) return null;
  let raw: Partial<PageFile>;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (raw.kind !== "novel-surgeon-pages") return null;
  const words = (value: unknown): value is string => typeof value === "string";
  const list = <T,>(value: T[] | undefined): T[] => (Array.isArray(value) ? value.filter(Boolean) : []);
  const spot = (value: unknown) => typeof value === "number" && Number.isFinite(value);
  return {
    kind: "novel-surgeon-pages",
    book: raw.book && words(raw.book.title) ? { title: raw.book.title, chapters: list(raw.book.chapters).filter(words) } : undefined,
    base: parsePhone({ base: raw.base })?.base ?? {},
    desk: words(raw.desk) ? raw.desk : undefined,
    notes: parseScratch(raw.notes),
    boards: parseBoards(raw.boards)
      .filter((board) => words(board.id) && words(board.name) && board.kind === "brainstorm")
      .map((board) => ({ ...board, nodes: board.nodes.filter((node) => words(node.id) && words(node.label) && words(node.text) && spot(node.x) && spot(node.y)) })),
    pictures: Object.fromEntries(Object.entries(raw.pictures ?? {}).filter(([path, data]) => PICTURE_PATH.test(path) && words(data))),
    bible: parseBible(raw.bible, list(raw.book?.chapters).filter(words)),
    pads: list(raw.pads).filter((pad) => words(pad.id) && words(pad.text)),
    outline: raw.outline && {
      was: Object.fromEntries(Object.entries(raw.outline.was ?? {}).filter(([, mark]) => words(mark))),
      outline: list(raw.outline.outline).map((act) => ({
        id: words(act.id) ? act.id : undefined,
        title: words(act.title) ? act.title : null,
        chapters: list(act.chapters).map((chapter) => ({ id: words(chapter.id) ? chapter.id : undefined, title: String(chapter.title ?? ""), synopsis: String(chapter.synopsis ?? ""), beats: list(chapter.beats).filter(words) })),
      })),
    },
  };
}

export function parsePhone(raw: unknown): Project["phone"] {
  const read = (value: unknown): PhoneMarks | undefined => {
    if (!value || typeof value !== "object") return undefined;
    const marks = Object.entries(value).filter(([, mark]) => typeof mark?.text === "string" && typeof mark?.title === "string");
    return marks.length ? Object.fromEntries(marks) : undefined;
  };
  const data = (raw ?? {}) as { base?: unknown; brought?: unknown; desk?: unknown; others?: unknown };
  const [base, brought] = [read(data.base), read(data.brought)];
  const desk = typeof data.desk === "string" ? data.desk : undefined;
  const others = Object.entries(data.others ?? {}).flatMap(([id, marks]) => (read(marks) ? [[id, read(marks)!] as const] : []));
  return base || brought || desk ? { ...(base && { base }), ...(brought && { brought }), ...(desk && { desk }), ...(others.length && { others: Object.fromEntries(others) }) } : undefined;
}
