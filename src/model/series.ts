import { t } from "../i18n";
import { addEntry, bible, entryById, FULL_SHEET, KIND_FIELDS, removeExtra, setExtra, setValue, updateEntry, type Entry, type EntryKind } from "./bible";
import type { StoryCalendar } from "./calendar";
import { storyChecks, type StoryCheck } from "./continuity";
import { spelledOut, typeOf, withType } from "./entryTypes";
import { createId } from "./ids";
import { cellKey, placeInStory, plotting, storyOrder, type Plotline, type StoryEvent } from "./plotting";
import { manuscriptOrder } from "./project";
import { addRelation, relationKind, relationsOf, updateRelation, type Relation } from "./relations";
import type { Setup } from "./setups";
import { momentRank, readMoment } from "./storyTime";
import type { Beat, Chapter, Project, SceneDetails } from "./types";

/**
 * The books of a shelf seen as one story. Each book keeps its own Story Bible,
 * so it can still be moved, exported and opened alone; what makes them a series
 * is knowing which entries are the same person or place, and keeping those in
 * step. Everything here is worked out from the books themselves.
 */
export type SeriesBook = { id: string; title: string; project: Project; texts: Record<string, string> };

export type SharedEntry = {
  /** The same however the shelf is ordered, unless its first book goes. */
  key: string;
  kind: EntryKind;
  name: string;
  /** Where it is, in the shelf's order: at most once to a book. */
  places: { bookId: string; entry: Entry }[];
};

/** Something of one book's, named so it can't be mistaken for another's: books made from a copy have the same ids inside. */
export const seriesId = (bookId: string, id: string) => `${bookId}~${id}`;
/** The book and the id inside it. A book's id is its folder's name, which may have a ~ of its own. */
export function fromSeriesId(value: string): { bookId: string; id: string } {
  const at = value.lastIndexOf("~");
  return { bookId: value.slice(0, Math.max(0, at)), id: value.slice(at + 1) };
}

/** The calendar a book goes by: its own, or the first one on the shelf. */
export const seriesCalendar = (books: SeriesBook[], bookId: string): StoryCalendar | undefined => books.find((book) => book.id === bookId)?.project.calendar ?? books.find((book) => book.project.calendar)?.project.calendar;

const tidy = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

/** Whether two entries of different books, neither yet tied to the other, are the same by name. */
function sameName(a: Entry, b: Entry): boolean {
  const [one, other] = [tidy(a.name), tidy(b.name)];
  if (!one || !other || a.kind !== b.kind) return false;
  return one === other || a.aliases.some((alias) => tidy(alias) === other) || b.aliases.some((alias) => tidy(alias) === one);
}

/**
 * Whether an entry goes with these. Entries the writer has tied together carry
 * the same `seriesId`, and ones told apart carry different ones; the rest go by name.
 */
function belongs(entry: Entry, places: SharedEntry["places"]): "tied" | "name" | null {
  const ties = places.map((place) => place.entry.seriesId).filter(Boolean);
  if (entry.seriesId && ties.length) return ties.includes(entry.seriesId) ? "tied" : null;
  return places.some((place) => sameName(place.entry, entry)) ? "name" : null;
}

/** Every entry of every book, with the ones that are the same put together. */
export function sharedEntries(books: SeriesBook[]): SharedEntry[] {
  const groups: SharedEntry[] = [];
  for (const book of books) {
    const entries = bible(book.project).entries;
    const taken = new Set<SharedEntry>();
    const homes = new Map<string, SharedEntry>();
    // Ties first, so a name never takes the place a tie holds.
    for (const how of ["tied", "name"] as const) {
      for (const entry of entries) {
        if (homes.has(entry.id)) continue;
        const home = groups.find((group) => !taken.has(group) && group.places.every((place) => place.bookId !== book.id) && belongs(entry, group.places) === how);
        if (!home) continue;
        taken.add(home);
        homes.set(entry.id, home);
      }
    }
    for (const entry of entries) {
      const home = homes.get(entry.id);
      if (home) home.places.push({ bookId: book.id, entry: spelledOut(book.project, entry) });
      else groups.push({ key: seriesId(book.id, entry.id), kind: entry.kind, name: entry.name.trim() || t("Unnamed"), places: [{ bookId: book.id, entry: spelledOut(book.project, entry) }] });
    }
  }
  return groups;
}

/** The same entry in another book, if it is there. */
export function counterpart(entry: Entry, project: Project): Entry | undefined {
  const entries = bible(project).entries;
  return (entry.seriesId && entries.find((item) => item.seriesId === entry.seriesId)) || entries.find((item) => !(item.seriesId && entry.seriesId) && sameName(entry, item));
}

/* ---------- What an entry says, field by field ---------- */

export type SeriesField = { key: string; label: string; /** Longer than a line. */ long?: boolean; picture?: boolean };

const VALUE_LABELS = new Map([...FULL_SHEET.flatMap((section) => section.fields), ...Object.values(KIND_FIELDS).flat()].map((field) => [field.key, field.label]));

/** Every field any of these entries has something in, the name always first. */
export function seriesFields(entries: Entry[]): SeriesField[] {
  const fields: SeriesField[] = [{ key: "name", label: t("Name") }];
  const add = (field: SeriesField) => {
    if (!fields.some((item) => item.key === field.key) && entries.some((entry) => readField(entry, field.key))) fields.push(field);
  };
  add({ key: "picture", label: t("Picture"), picture: true });
  add({ key: "aliases", label: t("Other names") });
  add({ key: "summary", label: t("In one line"), long: true });
  add({ key: "role", label: t("Role") });
  add({ key: "say", label: t("How it’s said") });
  for (const key of VALUE_LABELS.keys()) add({ key: `value:${key}`, label: VALUE_LABELS.get(key)!, long: true });
  for (const entry of entries) {
    for (const key of Object.keys(entry.values)) add({ key: `value:${key}`, label: VALUE_LABELS.get(key) ?? key, long: true });
    for (const field of entry.extra) add({ key: `extra:${tidy(field.label)}`, label: field.label.trim(), long: true });
  }
  add({ key: "page", label: t("Notes"), long: true });
  return fields;
}

export function readField(entry: Entry, key: string): string {
  if (key === "aliases") return entry.aliases.join(", ");
  if (key === "name" || key === "summary" || key === "page") return entry[key];
  if (key === "role" || key === "say" || key === "picture") return entry[key] ?? "";
  if (key.startsWith("value:")) return entry.values[key.slice(6)] ?? "";
  return entry.extra.find((field) => `extra:${tidy(field.label)}` === key)?.value ?? "";
}

/** Puts words in a field, by the same names. A field added by hand in one book is added to the other. */
export function writeField(project: Project, entryId: string, key: string, value: string, label = key.replace(/^extra:/, "")): Project {
  const entry = entryById(project, entryId);
  if (!entry || readField(spelledOut(project, entry), key) === value) return project;
  if (key === "aliases") return updateEntry(project, entryId, { aliases: value.split(",").map((name) => name.trim()).filter(Boolean) });
  if (key === "name" || key === "summary" || key === "page") return updateEntry(project, entryId, { [key]: value });
  if (key === "role" && entry.kind !== "character") return project;
  if (key === "role" || key === "say" || key === "picture") return updateEntry(project, entryId, { [key]: value || undefined });
  if (key.startsWith("value:")) return setValue(project, entryId, key.slice(6), value);
  const own = typeOf(project, entry)?.fields.find((item) => `extra:${tidy(item.label)}` === key);
  if (own) return setValue(project, entryId, own.id, value);
  const field = entry.extra.find((item) => `extra:${tidy(item.label)}` === key);
  if (field) return value ? setExtra(project, entryId, field.id, { value }) : removeExtra(project, entryId, field.id);
  return value ? updateExtras(project, entryId, [...entry.extra, { id: createId("field"), label, value }]) : project;
}

const updateExtras = (project: Project, entryId: string, extra: Entry["extra"]): Project => ({
  ...project,
  bible: { ...bible(project), entries: bible(project).entries.map((entry) => (entry.id === entryId ? { ...entry, extra } : entry)) },
});

export type FieldState = SeriesField & {
  /** What each book has, in the order of the entry's places. */
  values: string[];
  /** Same everywhere, missing somewhere, or books that say different things. */
  state: "same" | "gaps" | "differs";
};

export function compareFields(shared: SharedEntry): FieldState[] {
  const entries = shared.places.map((place) => place.entry);
  return seriesFields(entries).map((field) => {
    const values = entries.map((entry) => readField(entry, field.key));
    const said = new Set(values.map((value) => value.trim()).filter(Boolean));
    return { ...field, values, state: said.size > 1 ? "differs" : values.some((value) => !value.trim()) ? "gaps" : "same" };
  });
}

/* ---------- Keeping books in step ---------- */

export type SeriesChange = Map<string, (project: Project) => Project>;

const everywhere = (shared: SharedEntry, change: (project: Project, entry: Entry) => Project): SeriesChange =>
  new Map(shared.places.map(({ bookId, entry }) => [bookId, (project: Project) => change(project, entry)]));

/** Says the same thing about an entry in every book it is in. */
export function setEverywhere(shared: SharedEntry, field: Pick<SeriesField, "key" | "label">, value: string): SeriesChange {
  const tie = tieOf(shared);
  return everywhere(shared, (project, entry) => writeField(tied(project, entry.id, tie), entry.id, field.key, value, field.label));
}

/** Copies what one book has and another lacks. Nothing written is written over. */
export function fillGaps(shared: SharedEntry): SeriesChange {
  const tie = tieOf(shared);
  const gaps = compareFields(shared).filter((field) => field.state === "gaps");
  return everywhere(shared, (project, entry) =>
    gaps.reduce((next, field) => (readField(entry, field.key).trim() ? next : writeField(next, entry.id, field.key, field.values.find((value) => value.trim())!, field.label)), tied(project, entry.id, tie)),
  );
}

export const tieOf = (shared: SharedEntry): string => shared.places.find((place) => place.entry.seriesId)?.entry.seriesId ?? createId("series");

/** Marks an entry as the one that others share, so a new name in one book can't lose it. */
const tied = (project: Project, entryId: string, tie: string): Project => (entryById(project, entryId)?.seriesId === tie ? project : updateEntry(project, entryId, { seriesId: tie }));

/** Ties an entry's places together for good. */
export function holdTogether(shared: SharedEntry, tie: string): SeriesChange {
  return everywhere(shared, (project, entry) => tied(project, entry.id, tie));
}

/** Says two entries are one, whatever they are called. The second goes with the first; a book both are in keeps them apart. */
export function joinEntries(one: SharedEntry, other: SharedEntry): SeriesChange | null {
  if (one.places.some((place) => other.places.some((item) => item.bookId === place.bookId))) return null;
  const tie = tieOf(one);
  return new Map([...one.places, ...other.places].map(({ bookId, entry }) => [bookId, (project: Project) => tied(project, entry.id, tie)]));
}

/** Says an entry is someone else who has the same name. */
export function partEntry(shared: SharedEntry, bookId: string): SeriesChange {
  const tie = tieOf(shared);
  const own = createId("series");
  return everywhere(shared, (project, entry) => tied(project, entry.id, shared.places.find((place) => place.entry === entry)!.bookId === bookId ? own : tie));
}

/** An entry put in another book, with everything it says. Its ties to entries that are there too come with it. */
export function bringEntry(project: Project, from: Project, source: Entry, tie: string): { project: Project; id: string } {
  const there = counterpart({ ...source, seriesId: tie }, project);
  if (there) return { project: tied(project, there.id, tie), id: there.id };
  // What changes, and when, is told by the chapters of its own book.
  const whole = entryById(from, source.id) ?? source;
  const { id: _, extra, inGlossary: __, changes: ___, ...rest } = whole;
  const added = addEntry(withType(project, typeOf(from, whole)), source.kind, source.name);
  let next = updateEntry(added.project, added.id, { ...rest, seriesId: tie });
  next = updateExtras(next, added.id, extra.map((field) => ({ ...field, id: createId("field") })));
  next = { ...next, bible: { ...bible(next), entries: bible(next).entries.map((entry) => (entry.id === added.id ? { ...entry, values: { ...whole.values } } : entry)) } };
  for (const relation of relationsOf(from, source.id)) {
    const other = entryById(from, relation.from === source.id ? relation.to : relation.from);
    const end = other && counterpart(other, next);
    if (end && end.id !== added.id) next = link(next, relation.from === source.id ? added.id : end.id, relation.from === source.id ? end.id : added.id, relation);
  }
  return { project: next, id: added.id };
}

function link(project: Project, from: string, to: string, relation: Relation): Project {
  const there = relationsOf(project, from).some((item) => (item.from === to || item.to === to) && item.kind === relation.kind);
  if (there) return project;
  const added = addRelation(project, from, to, relation.kind);
  return relation.note ? updateRelation(added.project, added.id, { note: relation.note }) : added.project;
}

/**
 * Carries what changed in one book's Story Bible to another book on the shelf.
 * Only entries both have are touched, and only where the other book said what
 * this one used to say, or nothing: words that differ on purpose stay different.
 */
export function carryChanges(before: Project, after: Project, other: Project): Project {
  let next = other;
  if (before.bible === after.bible) return other;
  for (const entry of bible(after).entries) {
    const old = entryById(before, entry.id);
    if (!old || old === entry) continue;
    const twin = counterpart(old, next) ?? (entry.seriesId !== old.seriesId ? counterpart(entry, next) : undefined);
    if (!twin) continue;
    const [then, today, theirs] = [spelledOut(before, old), spelledOut(after, entry), spelledOut(next, twin)];
    for (const field of seriesFields([then, today])) {
      const [was, now, there] = [readField(then, field.key), readField(today, field.key), readField(theirs, field.key)];
      if (was !== now && now !== there && (there === was || !there.trim()) && !(field.key === "name" && !now.trim())) next = writeField(next, twin.id, field.key, now, field.label);
    }
  }
  const ends = (project: Project, relation: Relation) => [relation.from, relation.to].map((id) => entryById(project, id)).map((entry) => entry && counterpart(entry, next)?.id);
  const find = (id: string) => relationsOf(before).find((relation) => relation.id === id);
  for (const relation of relationsOf(after)) {
    const old = find(relation.id);
    if (old && old.kind === relation.kind && old.note === relation.note) continue;
    const [from, to] = ends(after, relation);
    if (!from || !to || from === to) continue;
    const there = old && relationsOf(next, from).find((item) => (item.from === to || item.to === to) && item.kind === old.kind);
    if (!there) {
      if (!old) next = link(next, from, to, relation);
    } else if ((there.note ?? "") === (old.note ?? "")) next = updateRelation(next, there.id, { kind: relation.kind, note: relation.note ?? "" });
  }
  return next;
}

/* ---------- One timeline ---------- */

/** Chapters and events of every book in the order they happen, as series ids. `saved` is how the writer laid the books' stories into each other. */
export function seriesOrder(books: SeriesBook[], saved: string[] = []): string[] {
  const own = new Map(books.map((book) => [book.id, storyOrder(book.project).map((id) => seriesId(book.id, id))]));
  const known = new Set([...own.values()].flat());
  const placed = [...new Set(saved)].filter((id) => known.has(id));
  const kept = new Set(placed);
  // A book's own Timeline always says the order inside it: the saved order only says which places are whose.
  const queues = new Map([...own].map(([id, items]) => [id, items.filter((item) => kept.has(item))]));
  const result = placed.map((id) => queues.get(fromSeriesId(id).bookId)!.shift()!);
  books.forEach((book, index) => {
    const items = own.get(book.id)!;
    if (!items.some((item) => kept.has(item))) {
      // A book not placed yet goes after the one before it on the shelf.
      const before = books.slice(0, index).flatMap((item) => own.get(item.id)!);
      result.splice(Math.max(-1, ...before.map((item) => result.indexOf(item))) + 1, 0, ...items);
      return;
    }
    items.forEach((item, at) => {
      if (kept.has(item)) return;
      const before = at > 0 ? result.indexOf(items[at - 1]) : -1;
      result.splice(before >= 0 ? before + 1 : result.indexOf(items.find((other) => kept.has(other))!), 0, item);
    });
  });
  return result;
}

/** Moves a chapter or event in the series' time. Where that changes its order inside its own book, the book's Timeline changes too. */
export function moveInSeries(books: SeriesBook[], order: string[], id: string, index: number): { order: string[]; change: SeriesChange } {
  const next = order.filter((item) => item !== id);
  next.splice(Math.max(0, Math.min(next.length, index)), 0, id);
  const { bookId, id: own } = fromSeriesId(id);
  const inside = next.filter((item) => fromSeriesId(item).bookId === bookId).map((item) => fromSeriesId(item).id);
  const book = books.find((item) => item.id === bookId);
  const moved = book && storyOrder(book.project).join() !== inside.join();
  return { order: next, change: new Map(moved ? [[bookId, (project: Project) => placeInStory(project, own, inside.indexOf(own))]] : []) };
}

/** When a chapter or event happens, as the writer put it: a chapter with no date goes by its first scene that has one. */
export function whenOf(project: Project, id: string, calendar = project.calendar): string {
  const { when, events } = plotting(project);
  const event = events.find((item) => item.id === id);
  if (event) return event.when ?? "";
  if (when[id]) return when[id];
  return project.chapters.find((chapter) => chapter.id === id)?.beats.find((beat) => readMoment(beat.scene?.when, calendar)?.year !== undefined)?.scene?.when ?? "";
}

/**
 * The books' stories laid into each other by their dates. The order inside each
 * book is left alone, and what has no year goes along with what comes before it.
 */
export function orderByDates(books: SeriesBook[]): string[] {
  let latest = -Infinity;
  const queues = books.map((book) => {
    const calendar = seriesCalendar(books, book.id);
    const items = storyOrder(book.project).map((id) => ({ id: seriesId(book.id, id), moment: readMoment(whenOf(book.project, id, calendar), calendar) }));
    const first = items.find((item) => item.moment?.year !== undefined)?.moment;
    // A book with no dates at all follows the one before it on the shelf.
    let last = first ? momentRank(first) : latest;
    const dated = items.map(({ id, moment }) => ({ id, at: (last = moment?.year !== undefined ? momentRank(moment) : last) }));
    latest = Math.max(latest, last);
    return dated;
  });
  const result: string[] = [];
  for (;;) {
    let next: (typeof queues)[number] | null = null;
    for (const queue of queues) if (queue.length && (!next || queue[0].at < next[0].at)) next = queue;
    if (!next) return result;
    result.push(next.shift()!.id);
  }
}

/* ---------- The whole series as one book ---------- */

export type BoundSeries = { project: Project; texts: Record<string, string>; shared: SharedEntry[]; /** The books each plotline is in, by its id here. */ lines: Map<string, Set<string>> };

/**
 * The series as one long book, to read and check but never to save: chapters in
 * reading order with an act for each book, shared entries as one, plotlines of
 * the same name as one, and everything's id marked with its book.
 */
export function bindSeries(books: SeriesBook[], saved: string[] = []): BoundSeries {
  const shared = sharedEntries(books);
  const entryKey = new Map(shared.flatMap((group) => group.places.map(({ bookId, entry }) => [seriesId(bookId, entry.id), group.key] as const)));
  const chapters: Chapter[] = [];
  const texts: Record<string, string> = {};
  const lines: Plotline[] = [];
  const lineBooks = new Map<string, Set<string>>();
  const cells: Record<string, string> = {};
  const when: Record<string, string> = {};
  const labels: Record<string, string> = {};
  const events: StoryEvent[] = [];
  const stops: string[] = [];
  const moments: string[] = [];
  const setups: Setup[] = [];
  const relations: Relation[] = [];
  const acts = books.map((book) => {
    const at = (id: string) => seriesId(book.id, id);
    const who = (id: string) => entryKey.get(at(id)) ?? at(id);
    const byId = new Map(book.project.chapters.map((chapter) => [chapter.id, chapter]));
    const reading = manuscriptOrder(book.project);
    for (const id of reading) {
      const chapter = byId.get(id)!;
      chapters.push({ ...chapter, id: at(id), title: `${chapter.title.trim() || t("Untitled chapter")} · ${book.title}`, colorTagId: null, beats: chapter.beats.map((beat) => bindBeat(beat, at, who)) });
      texts[at(id)] = book.texts[id] ?? "";
    }
    const grid = plotting(book.project);
    const lineIds = new Map(
      grid.lines.map((line) => {
        const same = line.name.trim() && lines.find((item) => tidy(item.name) === tidy(line.name));
        const id = same ? same.id : at(line.id);
        if (!same) lines.push({ ...line, id });
        lineBooks.set(id, new Set([...(lineBooks.get(id) ?? []), book.id]));
        return [line.id, id];
      }),
    );
    const cell = (key: string) => {
      const [chapterId, lineId] = key.split("|");
      return cellKey(at(chapterId), lineIds.get(lineId) ?? at(lineId));
    };
    for (const [key, text] of Object.entries(grid.cells)) cells[cell(key)] = text;
    for (const [id, text] of Object.entries(grid.when)) when[at(id)] = text;
    for (const [id, label] of Object.entries(grid.labels ?? {})) labels[at(id)] = label;
    stops.push(...(grid.stops ?? []).map(cell));
    moments.push(...(grid.moments ?? []).map(cell));
    events.push(...grid.events.map((event) => ({ ...event, id: at(event.id), ...(event.lineId ? { lineId: lineIds.get(event.lineId) } : {}) })));
    setups.push(...(book.project.setups ?? []).map((setup) => ({ ...setup, id: at(setup.id), from: at(setup.from), ...(setup.to ? { to: seriesId(setup.toBook ?? book.id, setup.to) } : {}), ...(setup.twist ? { twist: at(setup.twist) } : {}), toBook: undefined })));
    for (const relation of relationsOf(book.project)) {
      const [from, to] = [who(relation.from), who(relation.to)];
      if (from !== to && !relations.some((item) => item.kind === relation.kind && [item.from, item.to].includes(from) && [item.from, item.to].includes(to))) relations.push({ ...relation, id: at(relation.id), from, to });
    }
    return { id: at("act"), title: book.title, chapterIds: reading.map(at) };
  });
  const project: Project = {
    ...books[0].project,
    title: "",
    chapters,
    acts,
    cut: undefined,
    boards: [],
    setups,
    plotting: { lines, cells, when, ...(Object.keys(labels).length ? { labels } : {}), events, order: seriesOrder(books, saved), ...(stops.length ? { stops } : {}), ...(moments.length ? { moments } : {}) },
    bible: { overview: {}, themes: [], entries: shared.map(bindEntry), relations },
  };
  return { project, texts, shared, lines: lineBooks };
}

function bindBeat(beat: Beat, at: (id: string) => string, who: (id: string) => string): Beat {
  if (!beat.scene) return { ...beat, id: at(beat.id) };
  const { pov, place, cast, leaves } = beat.scene;
  const scene: SceneDetails = { ...beat.scene, ...(pov ? { pov: who(pov) } : {}), ...(place ? { place: who(place) } : {}), ...(cast ? { cast: cast.map(who) } : {}), ...(leaves ? { leaves: leaves.map(who) } : {}) };
  return { ...beat, id: at(beat.id), scene };
}

const TIER_RANK = { main: 0, side: 1, minor: 2 };

/** One entry out of the several books' own: every name it goes by, and the biggest part it has anywhere. */
function bindEntry(shared: SharedEntry): Entry {
  const entries = shared.places.map((place) => place.entry);
  const names = [...new Set(entries.flatMap((entry) => [entry.name.trim(), ...entry.aliases]).filter(Boolean))].filter((name) => name !== shared.name);
  const exclude = [...new Set(entries.flatMap((entry) => entry.exclude ?? []))];
  const role = entries.find((entry) => /\bnarrator\b/i.test(entry.role ?? ""))?.role ?? entries.find((entry) => entry.role)?.role;
  const tier = entries.map((entry) => entry.tier ?? "side").sort((a, b) => TIER_RANK[a] - TIER_RANK[b])[0];
  return {
    id: shared.key,
    kind: shared.kind,
    name: entries[0].name.trim(),
    aliases: names,
    summary: entries.find((entry) => entry.summary.trim())?.summary ?? "",
    page: "",
    values: {},
    extra: [],
    ...(shared.kind === "character" ? { tier } : {}),
    ...(role ? { role } : {}),
    ...(entries.some((entry) => entry.matchCase) ? { matchCase: true } : {}),
    ...(exclude.length ? { exclude } : {}),
  };
}

/* ---------- Continuity between the books ---------- */

/** What someone wants, or how they change, is a book's own business; these are facts, which should hold. */
const NOT_FACTS = new Set(["name", "picture", "aliases", "summary", "role", "page", "value:want", "value:need", "value:arc", "value:flaw", "value:age", "value:belief", "value:misbelief", "value:relationships", "value:others"]);

/**
 * What only shows with the books side by side. A slip inside one book is in that
 * book's own Insights, so it isn't said again here.
 */
export function seriesChecks(books: SeriesBook[], bound: BoundSeries): StoryCheck[] {
  const inSeveral = (key: string) => (bound.shared.find((group) => group.key === key)?.places.length ?? 0) > 1;
  const bookOf = (id: string) => fromSeriesId(id).bookId;
  const between = storyChecks(bound.project, bound.texts, { bookOf, calendarOf: (id) => seriesCalendar(books, bookOf(id)) }).filter(({ kind, about = [], chapterIds }) => {
    if (kind === "open") return true;
    if (kind === "line") return about.some((id) => (bound.lines.get(id)?.size ?? 0) > 1);
    if (kind === "vanished" || kind === "apart") return about.every(inSeveral);
    return new Set([...about, ...chapterIds].map(bookOf)).size > 1;
  });
  const titles = new Map(books.map((book) => [book.id, book.title]));
  const facts = bound.shared.flatMap((group): StoryCheck[] => {
    const differs = group.places.length > 1 ? compareFields(group).filter((field) => field.state === "differs" && !NOT_FACTS.has(field.key)) : [];
    if (!differs.length) return [];
    return [
      {
        kind: "facts",
        about: [group.key],
        key: `story-facts-${group.key}-${differs.map((field) => field.key).join("-")}`,
        text: t("**{name}** isn’t described the same way in every book: {map}.", { name: group.name, map: differs.map((field) => field.label.toLowerCase()).join(", ") }),
        detail: t("In {map}. See them side by side under Story Bible.", { map: group.places.map((place) => titles.get(place.bookId)).join(", ") }),
        chapterIds: [],
      },
    ];
  });
  const ties = bound.project.bible!.relations!.flatMap((relation): StoryCheck[] => {
    // Friends who become enemies are a story; enemies who are also friends in the same book are that book's.
    if (relation.kind !== "enemy") return [];
    const ally = bound.project.bible!.relations!.find((other) => other.kind === "ally" && bookOf(other.id) !== bookOf(relation.id) && [other.from, other.to].includes(relation.from) && [other.from, other.to].includes(relation.to));
    if (!ally) return [];
    const name = (id: string) => bound.shared.find((group) => group.key === id)?.name ?? t("Unnamed");
    return [
      {
        kind: "facts",
        about: [relation.from, relation.to],
        key: `story-ties-${relation.id}-${ally.id}`,
        text: t("**{name}** and **{name2}** are {label} in {get} and {label2} in {get2}.", { name: name(relation.from), name2: name(relation.to), label: relationKind("ally").label.toLowerCase(), get: titles.get(bookOf(ally.id)), label2: relationKind("enemy").label.toLowerCase(), get2: titles.get(bookOf(relation.id)) }),
        detail: t("Fine if something came between them. If not, one of the two links needs changing."),
        chapterIds: [],
      },
    ];
  });
  return [...between, ...facts, ...ties];
}
