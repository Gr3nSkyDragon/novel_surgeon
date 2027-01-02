import { t } from "../i18n";
import { picturesIn } from "./pictures";
import { parseChanges, type EntryChange } from "./changes";
import { createId } from "./ids";
import { parseMaps, type WorldMap } from "./maps";
import { parseRelations, parseSpots, type Relation } from "./relations";
import { parseTree, type TreeLook } from "./familyTree";
import { forgetInScenes } from "./scenes";
import { parseStats, type StatTracker } from "./statTracker";
import { parseLanguages, type Language } from "./lexicon";
import { parseEntryTypes, typeOf, type EntryType } from "./entryTypes";
import type { Project } from "./types";

/*
 * The Story Bible: what a book is, rather than the order it happens in. Its
 * overview (logline, premise, elevator pitch, themes, main plot), and one list of entries for
 * its characters, places, races, things, groups and terms. The glossary is those
 * entries' one-line summaries, and can be printed at the back of the book.
 *
 * The ideas (kinds of entry, other names, the character sheet's sections)
 * follow StoryLine's Character and Codex models (see the README's credits);
 * the code here is Novel Surgeon's own.
 */

export type EntryKind = "character" | "place" | "race" | "thing" | "group" | "term";

export const ENTRY_KINDS: { id: EntryKind; label: string; plural: string }[] = [
  { id: "character", label: t("Character"), plural: t("Characters") },
  { id: "place", label: t("Place"), plural: t("Places") },
  { id: "race", label: t("Race"), plural: t("Races") },
  { id: "thing", label: t("Thing"), plural: t("Things") },
  { id: "group", label: t("Group"), plural: t("Groups") },
  { id: "term", label: t("Term"), plural: t("Terms") },
];

export type Tier = "main" | "side" | "minor";

export const TIERS: { id: Tier; label: string }[] = [
  { id: "main", label: t("Main") },
  { id: "side", label: t("Side") },
  { id: "minor", label: t("Minor") },
];

/** Suggestions for a character's role; any other wording is fine too. */
export const ROLES = [t("Protagonist"), t("Antagonist"), t("Deuteragonist"), t("Love interest"), t("Mentor"), t("Sidekick"), t("Foil"), t("Narrator"), t("Confidant"), t("Rival"), t("Suspect"), t("Victim"), t("Catalyst"), t("Supporting")];

export type Sheet = "short" | "full";

/** A field added by hand or from a template, kept in the order it was added. */
export type EntryField = { id: string; label: string; value: string };

export type Entry = {
  id: string;
  kind: EntryKind;
  /** The writer's own type, such as a ship or a god (see model/entryTypes). Its kind says what the rest of the app treats it as. */
  type?: string;
  /** The subgroup it is in, from the outside in: "House Vey/Servants". */
  folder?: string;
  name: string;
  /** Other names it goes by, found in the prose too. */
  aliases: string[];
  /** One line: the glossary's definition, and the card's tagline. */
  summary: string;
  /** The whole page, in the writer's own words. */
  page: string;
  /** The sheet's own fields (see SHEET_FIELDS and KIND_FIELDS), by key. Kept when the sheet hides them. */
  values: Record<string, string>;
  /** Fields from templates or added by hand. */
  extra: EntryField[];
  /** Characters only. The book's sheet when unset. */
  sheet?: Sheet;
  role?: string;
  tier?: Tier;
  /** Its place in its list, once the writer has dragged that list into an order. The rest follow by name. */
  place?: number;
  /** Its main picture, shown at the top of the page and in the list: a path inside the book's folder, such as "assets/1a2b….jpg". */
  picture?: string;
  /** Reference images, at the bottom of the page. */
  images?: string[];
  /** The same on every entry, across the books of a shelf, that is this one (see model/series). */
  seriesId?: string;
  /** Goes in the printed glossary. */
  inGlossary?: boolean;
  /** How the name is said, for Read Aloud. */
  say?: string;
  /** Only a capitalized match is the name ("Rose", not "rose"). */
  matchCase?: boolean;
  /** Phrases with the name in them that aren't it ("Dawnguard Saint" in a "Saint" entry). */
  exclude?: string[];
  /** What is different about it from some chapter on (see model/changes). */
  changes?: EntryChange[];
  /** Entries and chapters its notes link to without naming them. */
  links?: string[];
};

export type Theme = {
  id: string;
  /** The theme as a statement: "Grief can't be outrun." */
  statement: string;
  /** How it shows in the story. */
  shows: string;
  /** Where it is strongest. */
  chapterIds: string[];
};

export const OVERVIEW_FIELDS = [
  { key: "logline", label: t("Logline"), placeholder: t("The book in one sentence.") },
  { key: "premise", label: t("Premise"), placeholder: t("What if… and what it sets in motion.") },
  { key: "pitch", label: t("Elevator Pitch"), placeholder: t("The book in thirty seconds: who, what they want, what stands in the way, and why it matters.") },
  { key: "shape", label: t("Shape"), placeholder: t("A journey, a deadline, a single location…") },
  { key: "conflict", label: t("Main plot"), placeholder: t("The central conflict: who wants what, and what stands in the way.") },
  { key: "external", label: t("External conflict"), placeholder: t("The world, an enemy, or events against them.") },
  { key: "interpersonal", label: t("Interpersonal conflict"), placeholder: t("Who they clash with, and over what.") },
  { key: "internal", label: t("Internal conflict"), placeholder: t("What they fight in themselves.") },
  { key: "stakes", label: t("Stakes"), placeholder: t("What is lost if they fail.") },
  { key: "ending", label: t("Ending"), placeholder: t("How it ends, and what has changed.") },
  { key: "tone", label: t("Tone and genre"), placeholder: t("Dark, wry, hopeful… Literary, cozy mystery, epic fantasy…") },
  { key: "pov", label: t("Point of view and tense"), placeholder: t("Close third, past tense, alternating between…") },
  { key: "comps", label: t("Comparable titles"), placeholder: t("For readers of… One title to a line.") },
] as const;

export type OverviewKey = (typeof OVERVIEW_FIELDS)[number]["key"];

/** The main plot's conflict, layer by layer. Kept folded away until one is filled in. */
export const CONFLICT_LAYERS: readonly OverviewKey[] = ["external", "interpersonal", "internal"];

export type StoryBible = {
  overview: Partial<Record<OverviewKey, string>>;
  themes: Theme[];
  entries: Entry[];
  /** The book's character sheet. Short when unset. */
  sheet?: Sheet;
  /** Names found in the manuscript that the writer said need no entry. */
  ignoredNames?: string[];
  /** Who knows whom (see model/relations). */
  relations?: Relation[];
  /** Where entries were dragged to on the Relationships map, by id. */
  spots?: Record<string, { x: number; y: number }>;
  /** The Overview's reference images. */
  images?: string[];
  /** Maps of the world, with pins on them (see model/maps). */
  maps?: WorldMap[];
  /** How the family tree is shown (see model/familyTree). */
  tree?: TreeLook;
  /** The writer's own types of entry. */
  types?: EntryType[];
  /** Invented languages and their words (see model/lexicon). */
  languages?: Language[];
  /** Game stats, chapter by chapter (see model/statTracker). */
  stats?: StatTracker;
};

/** Pictures are named by their contents. */
export const PICTURE_PATH = /^assets\/[0-9a-f]{24}\.(?:jpg|png|webp|gif)$/;

const pictureList = (value: unknown): string[] => [...new Set((Array.isArray(value) ? value : []).filter((path): path is string => typeof path === "string" && PICTURE_PATH.test(path)))];

/** The Story Bible's pictures: the one at the top of each entry, and the reference images below. */
export function biblePictures(bible: StoryBible | undefined): { main: string[]; references: string[] } {
  const entries = bible?.entries ?? [];
  return {
    main: [...new Set(entries.flatMap((entry) => entry.picture ?? []))],
    references: [...new Set([...(bible?.images ?? []), ...entries.flatMap((entry) => entry.images ?? [])])],
  };
}

/** Every picture this book shows on its boards, in its Story Bible, its maps included, and in these chapters. */
export function bookPictures(project: Pick<Project, "boards" | "bible" | "pad">, texts: Record<string, string> = {}): string[] {
  const { main, references } = biblePictures(project.bible);
  return [...new Set([...project.boards.flatMap((board) => board.nodes.flatMap((node) => node.image ?? [])), ...main, ...references, ...(project.bible?.maps ?? []).flatMap((map) => [map.image, ...(map.drawing?.reference ? [map.drawing.reference.image] : [])]), ...picturesIn([...Object.values(texts), project.pad ?? ""])])];
}

/** Puts reference images on an entry's page, or on the Overview when there is no entry. */
export const addImages = (project: Project, entryId: string | null, paths: string[]): Project => withImages(project, entryId, (now) => pictureList([...now, ...paths]));
export const removeImage = (project: Project, entryId: string | null, path: string): Project => withImages(project, entryId, (now) => now.filter((item) => item !== path));

function withImages(project: Project, entryId: string | null, change: (now: string[]) => string[]): Project {
  const put = <T extends { images?: string[] }>({ images, ...rest }: T) => {
    const next = change(images ?? []);
    return { ...rest, ...(next.length ? { images: next } : {}) } as T;
  };
  return withBible(project, (current) => (entryId === null ? put(current) : { ...current, entries: current.entries.map((entry) => (entry.id === entryId ? put(entry) : entry)) }));
}

/* ---------- Sheets and fields ---------- */

export type FieldDef = { key: string; label: string; placeholder: string };
export type FieldSection = { title: string; fields: FieldDef[] };

/** The short character sheet: what drives them and how they change. */
export const SHORT_SHEET: FieldDef[] = [
  { key: "want", label: t("Want"), placeholder: t("What they are after, out loud.") },
  { key: "need", label: t("Need"), placeholder: t("What they really need, often without knowing it.") },
  { key: "flaw", label: t("Flaw"), placeholder: t("What stands in their own way.") },
  { key: "arc", label: t("Arc"), placeholder: t("Who they are at the start, what turns them, who they are at the end.") },
];

/** The comprehensive character sheet. Every short-sheet field is in it, so switching loses nothing. */
export const FULL_SHEET: FieldSection[] = [
  {
    title: t("Basics"),
    fields: [
      { key: "age", label: t("Age"), placeholder: t("Or when they were born.") },
      { key: "occupation", label: t("Occupation"), placeholder: t("What they do, and what they did before.") },
      { key: "from", label: t("Where they're from"), placeholder: t("Where they grew up, and where they live now.") },
      { key: "family", label: t("Family"), placeholder: t("Parents, siblings, partners, children.") },
    ],
  },
  {
    title: t("Looks"),
    fields: [
      { key: "appearance", label: t("Appearance"), placeholder: t("Height, build, hair, eyes, skin.") },
      { key: "marks", label: t("Distinguishing features"), placeholder: t("Scars, tattoos, birthmarks.") },
      { key: "style", label: t("Style"), placeholder: t("Clothes, things they carry, how they stand.") },
      { key: "quirks", label: t("Quirks"), placeholder: t("Habits and mannerisms.") },
    ],
  },
  {
    title: t("Personality"),
    fields: [
      { key: "personality", label: t("Personality"), placeholder: t("Three to five words.") },
      { key: "strengths", label: t("Strengths"), placeholder: t("Their best qualities.") },
      { key: "flaw", label: t("Flaw"), placeholder: t("What stands in their own way.") },
      { key: "fears", label: t("Fears"), placeholder: t("What they fear most.") },
      { key: "belief", label: t("Belief"), placeholder: t("What they believe about themselves.") },
      { key: "misbelief", label: t("Misbelief"), placeholder: t("What they wrongly believe about the world.") },
      { key: "voice", label: t("Voice"), placeholder: t("How they talk: words they use, words they never would.") },
    ],
  },
  {
    title: t("Motivation"),
    fields: [
      { key: "want", label: t("Want"), placeholder: t("What they are after, out loud.") },
      { key: "need", label: t("Need"), placeholder: t("What they really need, often without knowing it.") },
      { key: "arc", label: t("Arc"), placeholder: t("Who they are at the start, what turns them, who they are at the end.") },
    ],
  },
  {
    title: t("Backstory"),
    fields: [
      { key: "memories", label: t("Formative memories"), placeholder: t("What made them who they are.") },
      { key: "accomplishments", label: t("Triumphs and failures"), placeholder: t("What they did, and what they couldn't.") },
      { key: "secrets", label: t("Secrets"), placeholder: t("What they are hiding, and from whom.") },
    ],
  },
  {
    title: t("Relationships"),
    fields: [{ key: "relationships", label: t("Relationships"), placeholder: t("Allies, enemies, loves, debts. One to a line.") }],
  },
];

/** A few fields that suit each kind of world entry. */
export const KIND_FIELDS: Record<Exclude<EntryKind, "character">, FieldDef[]> = {
  place: [
    { key: "region", label: t("Where it is"), placeholder: t("Region, city, what is near it.") },
    { key: "feel", label: t("What it's like"), placeholder: t("Sights, sounds, smells, weather, and who is there.") },
    { key: "history", label: t("History"), placeholder: t("What happened here.") },
  ],
  race: [
    { key: "looks", label: t("What they look like"), placeholder: "Height, build, skin, eyes; how to tell one at a glance." },
    { key: "homeland", label: t("Where they live"), placeholder: t("Their lands, and where else they are found.") },
    { key: "culture", label: t("Ways and beliefs"), placeholder: t("Customs, faith, language, and what they prize or fear.") },
    { key: "gifts", label: t("Gifts and limits"), placeholder: t("What they can do that others can't, and what they can't.") },
    { key: "lifespan", label: t("Life and lifespan"), placeholder: t("How long they live, how they grow up, how they die.") },
    { key: "others", label: t("With other peoples"), placeholder: t("Allies, old enemies, what others think of them.") },
  ],
  thing: [
    { key: "what", label: t("What it does"), placeholder: t("What it is for, and what it can do.") },
    { key: "owner", label: t("Who has it"), placeholder: t("Who has it now, and who had it before.") },
    { key: "origin", label: t("Where it came from"), placeholder: t("Who made it, and how.") },
  ],
  group: [
    { key: "leader", label: t("Who leads it"), placeholder: t("Who is in charge, and how they got there.") },
    { key: "aims", label: t("What it wants"), placeholder: t("Its aims, open and hidden.") },
    { key: "members", label: t("Members"), placeholder: t("Who belongs, and how they join.") },
  ],
  term: [
    { key: "meaning", label: t("Meaning"), placeholder: t("What it means.") },
    { key: "usage", label: t("Usage"), placeholder: t("Who says it, and how. An example.") },
  ],
};

export function sheetOf(project: Project, entry: Entry): Sheet {
  return entry.sheet ?? bible(project).sheet ?? "short";
}

/** The sheet's own fields for an entry, in order, by section. */
export function sheetSections(project: Project, entry: Entry): FieldSection[] {
  const own = typeOf(project, entry);
  if (own) return [{ title: "", fields: own.fields.map(({ id, label }) => ({ key: id, label, placeholder: "" })) }];
  if (entry.kind !== "character") return [{ title: "", fields: KIND_FIELDS[entry.kind] }];
  return sheetOf(project, entry) === "full" ? FULL_SHEET : [{ title: "", fields: SHORT_SHEET }];
}

/** Every field an entry's sheet shows, its own and the extra ones, with what each says. */
export function visibleFields(project: Project, entry: Entry): { key: string; label: string; value: string; extra: boolean }[] {
  const own = sheetSections(project, entry).flatMap((section) => section.fields.map((field) => ({ key: field.key, label: field.label, value: entry.values[field.key] ?? "", extra: false })));
  return [...own, ...entry.extra.map((field) => ({ key: field.id, label: field.label, value: field.value, extra: true }))];
}

/** Filled fields the sheet doesn't show, which come back when it is switched. */
export function hiddenFields(project: Project, entry: Entry): string[] {
  const shown = new Set(sheetSections(project, entry).flatMap((section) => section.fields.map((field) => field.key)));
  return Object.entries(entry.values)
    .filter(([key, value]) => value.trim() && !shown.has(key))
    .map(([key]) => key);
}

/* ---------- Reading and changing ---------- */

export function emptyBible(): StoryBible {
  return { overview: {}, themes: [], entries: [] };
}

export function bible(project: Project): StoryBible {
  return project.bible ?? emptyBible();
}

function withBible(project: Project, change: (current: StoryBible) => StoryBible): Project {
  return { ...project, bible: change(bible(project)) };
}

/** Stops offering a name found in the manuscript as needing an entry, or starts again. */
export function ignoreName(project: Project, name: string, ignored = true): Project {
  return withBible(project, (current) => {
    const rest = (current.ignoredNames ?? []).filter((item) => item.toLowerCase() !== name.toLowerCase());
    const next = ignored ? [...rest, name] : rest;
    const { ignoredNames: _, ...others } = current;
    return next.length ? { ...others, ignoredNames: next } : others;
  });
}

export function setOverview(project: Project, key: OverviewKey, value: string): Project {
  return withBible(project, (current) => {
    const overview = { ...current.overview };
    if (value) overview[key] = value;
    else delete overview[key];
    return { ...current, overview };
  });
}

export function setBookSheet(project: Project, sheet: Sheet): Project {
  return withBible(project, (current) => ({ ...current, sheet: sheet === "short" ? undefined : sheet }));
}

/* Themes */

export function addTheme(project: Project): { project: Project; id: string } {
  const id = createId("theme");
  return { project: withBible(project, (current) => ({ ...current, themes: [...current.themes, { id, statement: "", shows: "", chapterIds: [] }] })), id };
}

export function updateTheme(project: Project, themeId: string, patch: Partial<Omit<Theme, "id">>): Project {
  return withBible(project, (current) => ({ ...current, themes: current.themes.map((theme) => (theme.id === themeId ? { ...theme, ...patch } : theme)) }));
}

export function removeTheme(project: Project, themeId: string): Project {
  return withBible(project, (current) => ({ ...current, themes: current.themes.filter((theme) => theme.id !== themeId) }));
}

export function toggleThemeChapter(project: Project, themeId: string, chapterId: string): Project {
  return withBible(project, (current) => ({
    ...current,
    themes: current.themes.map((theme) =>
      theme.id !== themeId ? theme : { ...theme, chapterIds: theme.chapterIds.includes(chapterId) ? theme.chapterIds.filter((id) => id !== chapterId) : [...theme.chapterIds, chapterId] },
    ),
  }));
}

/* Entries */

export function newEntry(kind: EntryKind, name = "", tier: Tier = "side"): Entry {
  return { id: createId("entry"), kind, name, aliases: [], summary: "", page: "", values: {}, extra: [], ...(kind === "character" ? { tier } : {}) };
}

export function addEntry(project: Project, kind: EntryKind, name = "", tier?: Tier): { project: Project; id: string } {
  const entry = newEntry(kind, name, tier);
  return { project: withBible(project, (current) => ({ ...current, entries: [...current.entries, entry] })), id: entry.id };
}

export function entryById(project: Project, id: string): Entry | undefined {
  return bible(project).entries.find((entry) => entry.id === id);
}

export function updateEntry(project: Project, entryId: string, patch: Partial<Omit<Entry, "id" | "values" | "extra">>): Project {
  return withBible(project, (current) => ({
    ...current,
    entries: current.entries.map((entry) => {
      if (entry.id !== entryId) return entry;
      const next: Entry = { ...entry, ...patch };
      // A character moved to another kind keeps its words, but sheets, roles and tiers are for characters.
      if (next.kind !== "character") {
        delete next.sheet;
        delete next.role;
        delete next.tier;
      }
      // Another kind is no longer the writer's own type, unless it is given one.
      if (patch.kind && !("type" in patch)) delete next.type;
      for (const [key, value] of Object.entries(patch)) if (value === undefined) delete next[key as keyof Entry];
      return next;
    }),
  }));
}

function withoutLink({ links = [], ...entry }: Entry, id: string): Entry {
  const left = links.filter((link) => link !== id);
  return left.length ? { ...entry, links: left } : entry;
}

/** Takes the link between two entries, or an entry and a chapter, away from both ends. */
export const unlink = (project: Project, one: string, other: string): Project =>
  withBible(project, (current) => ({ ...current, entries: current.entries.map((entry) => (entry.id === one ? withoutLink(entry, other) : entry.id === other ? withoutLink(entry, one) : entry)) }));

export function removeEntry(project: Project, entryId: string): Project {
  return withBible(forgetInScenes(project, entryId), (current) => {
    const { relations = [], spots = {}, ...rest } = current;
    const links = relations.filter((item) => item.from !== entryId && item.to !== entryId);
    const { [entryId]: _, ...places } = spots;
    // Its pins stay on the maps, under the name it had: the place is still drawn there.
    const name = rest.entries.find((entry) => entry.id === entryId)?.name.trim();
    const maps = rest.maps?.map((map) => ({ ...map, pins: map.pins.map((pin) => (pin.entryId === entryId ? { id: pin.id, x: pin.x, y: pin.y, ...(pin.label || name ? { label: pin.label || name } : {}) } : pin)) }));
    const entries = rest.entries.filter((entry) => entry.id !== entryId).map((entry) => (entry.links?.includes(entryId) ? withoutLink(entry, entryId) : entry));
    return { ...rest, entries, ...(links.length ? { relations: links } : {}), ...(Object.keys(places).length ? { spots: places } : {}), ...(maps ? { maps } : {}), ...(rest.stats ? { stats: { ...rest.stats, tracks: rest.stats.tracks.filter((track) => track.entryId !== entryId) } } : {}) };
  });
}

/** One of the sheet's own fields. */
export function setValue(project: Project, entryId: string, key: string, value: string): Project {
  return withBible(project, (current) => ({
    ...current,
    entries: current.entries.map((entry) => {
      if (entry.id !== entryId) return entry;
      const values = { ...entry.values };
      if (value) values[key] = value;
      else delete values[key];
      return { ...entry, values };
    }),
  }));
}

function editExtra(project: Project, entryId: string, change: (extra: EntryField[]) => EntryField[]): Project {
  return withBible(project, (current) => ({ ...current, entries: current.entries.map((entry) => (entry.id === entryId ? { ...entry, extra: change(entry.extra) } : entry)) }));
}

export function setExtra(project: Project, entryId: string, fieldId: string, patch: Partial<Omit<EntryField, "id">>): Project {
  return editExtra(project, entryId, (extra) => extra.map((field) => (field.id === fieldId ? { ...field, ...patch } : field)));
}

export function removeExtra(project: Project, entryId: string, fieldId: string): Project {
  return editExtra(project, entryId, (extra) => extra.filter((field) => field.id !== fieldId));
}

export function moveExtra(project: Project, entryId: string, fieldId: string, direction: -1 | 1): Project {
  return editExtra(project, entryId, (extra) => {
    const index = extra.findIndex((field) => field.id === fieldId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= extra.length) return extra;
    const next = [...extra];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
}

/**
 * Adds fields by name, after the ones there. A name the entry already shows
 * (its own or an extra one, in any case) is left out, so a template can be
 * added twice without doubling up.
 */
export function addFields(project: Project, entryId: string, labels: string[]): Project {
  const entry = entryById(project, entryId);
  if (!entry) return project;
  const taken = new Set(visibleFields(project, entry).map((field) => field.label.trim().toLowerCase()));
  const fresh: EntryField[] = [];
  for (const raw of labels) {
    const label = raw.trim();
    const key = label.toLowerCase();
    if (!label || taken.has(key)) continue;
    taken.add(key);
    fresh.push({ id: createId("field"), label, value: "" });
  }
  return fresh.length ? editExtra(project, entryId, (extra) => [...extra, ...fresh]) : project;
}

/** Entries of one kind, characters by tier, then in the writer's own order, then by name. */
export function entriesOf(project: Project, kind: EntryKind): Entry[] {
  const tierRank = (entry: Entry) => TIERS.findIndex((tier) => tier.id === (entry.tier ?? "side"));
  return bible(project)
    .entries.filter((entry) => entry.kind === kind)
    .sort((a, b) => (kind === "character" ? tierRank(a) - tierRank(b) : 0) || (a.place ?? Infinity) - (b.place ?? Infinity) || byName(a, b));
}

/** Puts an entry somewhere in its list, or a character among the main, side, or minor ones. With a subgroup ("" for none), the list is only what is in it. `index` counts the list without it. */
export function placeEntry(project: Project, id: string, index: number, tier?: Tier, folder?: string): Project {
  const moved = entryById(project, id);
  if (!moved) return project;
  const list = entriesOf(project, moved.kind).filter((entry) => entry.id !== id && entry.type === moved.type && (!tier || (entry.tier ?? "side") === tier) && (folder === undefined || (entry.folder ?? "") === folder));
  list.splice(index, 0, moved);
  const places = new Map(list.map((entry, place) => [entry.id, place]));
  return withBible(project, (current) => ({
    ...current,
    entries: current.entries.map((entry) => {
      if (!places.has(entry.id)) return entry;
      const next = { ...entry, place: places.get(entry.id), ...(entry.id === id && tier ? { tier } : {}) };
      if (entry.id !== id || folder === undefined) return next;
      const { folder: _, ...rest } = next;
      return folder ? { ...rest, folder } : rest;
    }),
  }));
}

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

export function byName(a: Entry, b: Entry): number {
  return collator.compare(a.name.trim() || "\uffff", b.name.trim() || "\uffff");
}

/** Every entry A to Z, or only those going in the printed glossary. */
export function glossary(project: Project, printedOnly = false): Entry[] {
  return bible(project)
    .entries.filter((entry) => (!printedOnly || entry.inGlossary) && entry.name.trim())
    .sort(byName);
}

/** Puts every entry of a kind in the printed glossary, or takes them all out. */
export function setKindInGlossary(project: Project, kind: EntryKind | "all", on: boolean): Project {
  return withBible(project, (current) => ({
    ...current,
    entries: current.entries.map((entry) => {
      if (kind !== "all" && entry.kind !== kind) return entry;
      const next = { ...entry };
      if (on) next.inGlossary = true;
      else delete next.inGlossary;
      return next;
    }),
  }));
}

/* ---------- Templates ---------- */

/** A set of field names to add to a sheet. */
export type FieldTemplate = { id: string; name: string; fields: string[] };

export const BUILT_IN_TEMPLATES: FieldTemplate[] = [
  { id: "want-need", name: t("Want and need"), fields: [t("Want"), t("Need"), t("Why they can't have both"), t("What they'll give up")] },
  { id: "looks", name: t("Looks"), fields: [t("Appearance"), t("Distinguishing features"), t("Style"), t("Quirks")] },
  { id: "voice", name: t("Voice and speech"), fields: [t("How they talk"), t("Words they use"), t("Words they'd never say"), t("Accent or dialect")] },
  { id: "backstory", name: t("Backstory"), fields: [t("Childhood"), t("Formative memories"), t("Wounds"), t("Secrets")] },
  { id: "arc", name: t("Arc"), fields: [t("At the start"), t("What turns them"), t("At the end")] },
  { id: "power", name: t("Power system"), fields: [t("Tier"), t("Requirement to advance"), t("Cost or risk"), t("Scarce resource"), t("Who controls it")] },
];

const MAX_TEMPLATE_FIELDS = 60;
const MAX_LABEL = 80;

/**
 * Field names from a character sheet written elsewhere. Its headings become
 * the fields; with no headings, each line does. Bullets, numbering and a
 * trailing colon come off, and repeats are left out.
 */
export function fieldsFromText(text: string): string[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const headings = lines.map((line) => /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1]).filter((line): line is string => !!line);
  // A top heading that opens the file is its title, not a field, when other headings follow.
  const titled = headings.length > 1 && /^\s{0,3}#\s/.test(lines.find((line) => line.trim()) ?? "");
  const source = headings.length ? (titled ? headings.slice(1) : headings) : lines;
  const seen = new Set<string>();
  const fields: string[] = [];
  for (const raw of source) {
    const label = raw
      .replace(/^\s*(?:[-*+•]|\d+[.)]|[a-z][.)])\s+/i, "")
      .replace(/[*_`]+/g, "")
      .replace(/\s*[:：]\s*$/, "")
      .trim()
      .slice(0, MAX_LABEL);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    fields.push(label);
    if (fields.length >= MAX_TEMPLATE_FIELDS) break;
  }
  return fields;
}

/** A template from a file: named after its title heading when it has one, else after the file. */
export function templateFromText(text: string, fileName: string): Omit<FieldTemplate, "id"> {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const first = lines.find((line) => line.trim()) ?? "";
  const headings = lines.filter((line) => /^\s{0,3}#{1,6}\s/.test(line)).length;
  const title = headings > 1 ? /^\s{0,3}#\s+(.+?)\s*#*\s*$/.exec(first)?.[1] : undefined;
  const name = (title ?? fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ")).trim().slice(0, 120) || t("Template");
  return { name, fields: fieldsFromText(text) };
}

export function parseTemplates(value: unknown): FieldTemplate[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): FieldTemplate[] => {
    const raw = item as Record<string, unknown> | null;
    if (!raw || typeof raw.id !== "string" || typeof raw.name !== "string" || !Array.isArray(raw.fields)) return [];
    const fields = raw.fields.filter((field): field is string => typeof field === "string" && !!field.trim()).map((field) => field.trim().slice(0, MAX_LABEL));
    return fields.length ? [{ id: raw.id, name: raw.name.trim().slice(0, 120) || t("Template"), fields: fields.slice(0, MAX_TEMPLATE_FIELDS) }] : [];
  });
}

/* ---------- Reading it back ---------- */

const text = (value: unknown, max = 100_000): string => (typeof value === "string" ? value.slice(0, max) : "");
const words = (value: unknown, max = 200): string[] =>
  Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, max))
        .filter(Boolean)
    : [];

/** A subgroup as it is kept: names with single slashes between them. */
export const folderPath = (value: unknown): string =>
  text(value, 400)
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .join("/");

function parseEntry(value: unknown, chapterIds: Set<string>): Entry | null {
  const raw = value as Record<string, unknown> | null;
  if (!raw || typeof raw.id !== "string") return null;
  const kind = ENTRY_KINDS.some((item) => item.id === raw.kind) ? (raw.kind as EntryKind) : "term";
  const values =
    raw.values && typeof raw.values === "object"
      ? Object.fromEntries(Object.entries(raw.values as Record<string, unknown>).filter(([, item]) => typeof item === "string" && item) as [string, string][])
      : {};
  const extra = (Array.isArray(raw.extra) ? raw.extra : []).flatMap((item): EntryField[] => {
    const field = item as Record<string, unknown> | null;
    return field && typeof field.id === "string" && typeof field.label === "string" ? [{ id: field.id, label: field.label.slice(0, MAX_LABEL), value: text(field.value) }] : [];
  });
  const entry: Entry = { id: raw.id, kind, name: text(raw.name, 300), aliases: words(raw.aliases), summary: text(raw.summary, 2000), page: text(raw.page), values, extra };
  if (kind === "character") {
    if (raw.sheet === "short" || raw.sheet === "full") entry.sheet = raw.sheet;
    if (typeof raw.role === "string" && raw.role.trim()) entry.role = raw.role.slice(0, 120);
    entry.tier = TIERS.some((tier) => tier.id === raw.tier) ? (raw.tier as Tier) : "side";
  }
  if (typeof raw.type === "string" && raw.type) entry.type = raw.type.slice(0, 100);
  const folder = folderPath(raw.folder);
  if (folder) entry.folder = folder;
  if (typeof raw.place === "number" && Number.isFinite(raw.place)) entry.place = raw.place;
  if (typeof raw.picture === "string" && PICTURE_PATH.test(raw.picture)) entry.picture = raw.picture;
  const images = pictureList(raw.images);
  if (images.length) entry.images = images;
  if (typeof raw.seriesId === "string" && raw.seriesId) entry.seriesId = raw.seriesId.slice(0, 100);
  if (raw.inGlossary === true) entry.inGlossary = true;
  if (typeof raw.say === "string" && raw.say.trim()) entry.say = raw.say.slice(0, 300);
  if (raw.matchCase === true) entry.matchCase = true;
  const exclude = words(raw.exclude);
  if (exclude.length) entry.exclude = exclude;
  const changes = parseChanges(raw.changes, chapterIds);
  if (changes) entry.changes = changes;
  const links = words(raw.links);
  if (links.length) entry.links = links;
  return entry;
}

export function parseBible(value: unknown, chapterIds: string[]): StoryBible | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const chapters = new Set(chapterIds);
  const overviewRaw = raw.overview && typeof raw.overview === "object" ? (raw.overview as Record<string, unknown>) : {};
  const overview: StoryBible["overview"] = {};
  for (const { key } of OVERVIEW_FIELDS) if (text(overviewRaw[key])) overview[key] = text(overviewRaw[key]);
  const themes = (Array.isArray(raw.themes) ? raw.themes : []).flatMap((item): Theme[] => {
    const theme = item as Record<string, unknown> | null;
    if (!theme || typeof theme.id !== "string") return [];
    return [{ id: theme.id, statement: text(theme.statement, 2000), shows: text(theme.shows), chapterIds: words(theme.chapterIds).filter((id) => chapters.has(id)) }];
  });
  const entries = (Array.isArray(raw.entries) ? raw.entries : []).map((item) => parseEntry(item, chapters)).filter((entry): entry is Entry => !!entry);
  const sheet = raw.sheet === "full" ? ("full" as const) : undefined;
  const ignoredNames = words(raw.ignoredNames).slice(0, 500);
  const images = pictureList(raw.images);
  const known = new Set(entries.map((entry) => entry.id));
  // Links and places mean nothing without their entries, so on their own they are no Story Bible.
  const relations = parseRelations(raw.relations, known, chapters);
  const spots = parseSpots(raw.spots, known);
  const maps = parseMaps(raw.maps, known);
  const types = parseEntryTypes(raw.types);
  const tree = parseTree(raw.tree);
  const languages = parseLanguages(raw.languages);
  const stats = parseStats(raw.stats, known);
  if (!Object.keys(overview).length && !themes.length && !entries.length && !sheet && !ignoredNames.length && !images.length && !maps && !types.length && !languages.length && !stats) return undefined;
  return { overview, themes, entries, ...(sheet ? { sheet } : {}), ...(ignoredNames.length ? { ignoredNames } : {}), ...(images.length ? { images } : {}), ...(relations.length ? { relations } : {}), ...(spots ? { spots } : {}), ...(maps ? { maps } : {}), ...(types.length ? { types } : {}), ...(tree ? { tree } : {}), ...(languages.length ? { languages } : {}), ...(stats ? { stats } : {}) };
}
