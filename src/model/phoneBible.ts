import { t, tn } from "../i18n";
import type { Entry, OverviewKey, StoryBible, Theme } from "./bible";
import type { Relation } from "./relations";
import type { PhoneMarks } from "./types";

/**
 * The Story Bible coming home from the phone, one field at a time: a new flaw
 * written on the phone and a new age written here both stay. A field changed
 * in both places keeps both versions. An entry deleted there goes here too, if
 * nothing was done to it here since.
 */
export type Fields = Record<string, string>;
type Item = { id: string; fields: Fields };

/** Marks this book's Story Bible as one the phone has seen. Books opened by older phone apps have no such mark. */
export const BIBLE = "bible";
const OVERVIEW = "o";
/** The same, for relationships. */
const RELATIONS = "relations";
const relationMark = (id: string, field?: string) => mark(`${RELATIONS}:${id}`, field);
const relationFields = ({ from, to, kind, note }: Relation): Fields => filled({ from, to, kind, note });
const mark = (id: string, field?: string) => `${BIBLE}:${id}${field === undefined ? "" : `:${field}`}`;

const list = (words: string[] | undefined) => (words ?? []).map((word) => word.trim()).filter(Boolean).join(", ");
/** Each reference image is a field of its own, so those added in both places all stay. */
const imageFields = (images: string[] | undefined): Fields => Object.fromEntries((images ?? []).map((path) => [`i.${path}`, "yes"]));
const withImage = (images: string[] | undefined, path: string, value: string) => [...(images ?? []).filter((item) => item !== path), ...(value ? [path] : [])];
const filled = (fields: Record<string, string | undefined>): Fields => Object.fromEntries(Object.entries(fields).filter((pair): pair is [string, string] => !!pair[1]?.trim()));

function entryFields(entry: Entry): Fields {
  return filled({
    kind: entry.kind,
    name: entry.name,
    aliases: list(entry.aliases),
    summary: entry.summary,
    page: entry.page,
    role: entry.role,
    tier: entry.tier,
    picture: entry.picture,
    sheet: entry.sheet,
    say: entry.say,
    inGlossary: entry.inGlossary ? "yes" : "",
    matchCase: entry.matchCase ? "yes" : "",
    exclude: list(entry.exclude),
    ...imageFields(entry.images),
    ...Object.fromEntries(Object.entries(entry.values).map(([key, value]) => [`v.${key}`, value])),
    ...Object.fromEntries(entry.extra.flatMap((field) => [[`l.${field.id}`, field.label], [`x.${field.id}`, field.value]])),
  });
}

function withField(entry: Entry, key: string, value: string): Entry {
  const [part, name] = [key.slice(0, 2), key.slice(2)];
  if (part === "v.") {
    const { [name]: _, ...values } = entry.values;
    return { ...entry, values: value ? { ...values, [name]: value } : values };
  }
  if (part === "l." || part === "x.") {
    // A field keeps its name: one with words in it and no name could not be told apart.
    if (part === "l." && !value) return entry;
    const patch = part === "l." ? { label: value } : { value };
    const extra = entry.extra.some((field) => field.id === name) ? entry.extra.map((field) => (field.id === name ? { ...field, ...patch } : field)) : [...entry.extra, { id: name, label: "", value: "", ...patch }];
    return { ...entry, extra };
  }
  if (part === "i.") return { ...entry, images: withImage(entry.images, name, value) };
  if (key === "aliases" || key === "exclude") return { ...entry, [key]: value.split(",").map((word) => word.trim()).filter(Boolean) };
  if (key === "name" || key === "summary" || key === "page") return { ...entry, [key]: value };
  const { [key as keyof Entry]: _, ...rest } = entry;
  if (!value) return key === "kind" ? entry : (rest as Entry);
  return { ...rest, [key]: key === "inGlossary" || key === "matchCase" ? true : value } as Entry;
}

const themeFields = (theme: Theme): Fields => filled({ statement: theme.statement, shows: theme.shows });
const items = (bible: StoryBible | undefined): { overview: Item; entries: Item[]; themes: Item[] } => ({
  overview: { id: OVERVIEW, fields: { ...filled({ ...bible?.overview }), ...imageFields(bible?.images) } },
  entries: (bible?.entries ?? []).map((entry) => ({ id: entry.id, fields: entryFields(entry) })),
  themes: (bible?.themes ?? []).map((theme) => ({ id: theme.id, fields: themeFields(theme) })),
});
export const whole = (fields: Fields) => JSON.stringify(Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1)));

export type Print = (words: string) => string;

/**
 * What to do with one field from the phone. `take` is changed there and not
 * here, `both` is changed in both places, and anything else leaves the one here.
 * Remembers in `brought` that it came. A field the phone got from here and then
 * set to something it had sent before is a change like any other.
 */
export function weigh(id: string, value: string, held: string, base: PhoneMarks, brought: PhoneMarks, print: Print): "skip" | "take" | "both" {
  const blank = print("");
  const [next, ours] = [print(value.trim()), print(held.trim())];
  const [was, had] = [base[id]?.text ?? blank, brought[id]?.text];
  if (next === was) return "skip";
  const verdict = next === ours ? "skip" : ours === was ? "take" : next === had ? "skip" : ours === had ? "take" : "both";
  brought[id] = { ...brought[id], text: next, title: "" };
  return verdict;
}

export function bibleMarks(bible: StoryBible | undefined, print: Print): PhoneMarks {
  const { overview, entries, themes } = items(bible);
  const marks: PhoneMarks = { [BIBLE]: { text: "1", title: "" } };
  for (const item of [overview, ...entries, ...themes]) {
    marks[mark(item.id)] = { text: print(whole(item.fields)), title: "" };
    for (const [field, value] of Object.entries(item.fields)) marks[mark(item.id, field)] = { text: print(value.trim()), title: "" };
  }
  marks[mark(RELATIONS)] = { text: "1", title: "" };
  for (const relation of bible?.relations ?? []) {
    marks[relationMark(relation.id)] = { text: print(whole(relationFields(relation))), title: "" };
    for (const [field, value] of Object.entries(relationFields(relation))) marks[relationMark(relation.id, field)] = { text: print(value), title: "" };
  }
  return marks;
}

/** Links between entries. One removed on the phone goes here too, if it is still as the phone had it. */
function takeRelations(bible: StoryBible, theirs: StoryBible, base: PhoneMarks, brought: PhoneMarks, print: Print): Relation[] | null {
  if (!base[mark(RELATIONS)]) return null;
  const here = bible.relations ?? [];
  const phone = theirs.relations ?? [];
  const [known, there] = [new Set(bible.entries.map((entry) => entry.id)), new Set(theirs.entries.map((entry) => entry.id))];
  // An entry deleted there stays here, and so do its links.
  let list = here.filter((item) => phone.some((other) => other.id === item.id) || !there.has(item.from) || !there.has(item.to) || base[relationMark(item.id)]?.text !== print(whole(relationFields(item))));
  let changed = list.length !== here.length;
  for (const item of phone) {
    const now = relationFields(item);
    const old = list.find((other) => other.id === item.id);
    if (!old) {
      const seen = [base[relationMark(item.id)]?.text, brought[relationMark(item.id)]?.text].includes(print(whole(now)));
      const twin = list.some((other) => other.kind === item.kind && [other.from, other.to].sort().join() === [item.from, item.to].sort().join());
      if (seen || twin || !known.has(item.from) || !known.has(item.to)) continue;
      list = [...list, item];
      changed = true;
    } else {
      let next = old;
      if (weigh(relationMark(item.id, "kind"), item.kind, old.kind, base, brought, print) === "take") next = { ...next, kind: item.kind };
      const verdict = weigh(relationMark(item.id, "note"), item.note ?? "", old.note ?? "", base, brought, print);
      const note = verdict === "take" ? item.note : verdict === "both" && item.note ? `${old.note}; ${FROM.toLowerCase()}: ${item.note}` : old.note;
      if (note !== old.note) {
        const { note: _, ...rest } = next;
        next = note ? { ...rest, note } : rest;
      }
      if (next !== old) {
        list = list.map((other) => (other === old ? next : other));
        changed = true;
      }
    }
    brought[relationMark(item.id)] = { text: print(whole(now)), title: "" };
  }
  return changed ? list : null;
}

/** Choices, not words: when both places changed one, the one here stands. */
const CHOICES = ["kind", "tier", "picture", "sheet", "inGlossary", "matchCase"];
const FROM = "From the phone";

/** `brought` is added to: it remembers what the phone has sent, so that the same file twice changes nothing. */
export function takeBible(here: StoryBible | undefined, theirs: StoryBible, base: PhoneMarks, brought: PhoneMarks, print: Print): { bible: StoryBible; news: string[]; /** Entries deleted on the phone, still to be taken out of the book. */ gone: string[] } {
  let bible: StoryBible = here ?? { overview: {}, themes: [], entries: [] };
  const mine = items(bible);
  const phone = items(theirs);
  const blank = print("");
  const count = { added: 0, updated: 0, both: 0 };
  const seen = (item: Item) => {
    for (const [field, value] of Object.entries(item.fields)) brought[mark(item.id, field)] = { text: print(value.trim()), title: "" };
    brought[mark(item.id)] = { text: print(whole(item.fields)), title: "" };
  };

  /** Brings one item's changed fields in through `write`. `aside` keeps the phone's version of a short field, such as a name. */
  const merge = (now: Item, old: Item, write: (field: string, value: string) => void, aside: (field: string, value: string) => void) => {
    let [updated, both] = [false, false];
    for (const field of new Set([...Object.keys(old.fields), ...Object.keys(now.fields)])) {
      const [value, ours] = [now.fields[field] ?? "", old.fields[field] ?? ""];
      const id = mark(now.id, field);
      const [next, held] = [print(value.trim()), print(ours.trim())];
      const [was, had] = [base[id]?.text ?? blank, brought[id]];
      if (next === was || next === had?.text) continue;
      brought[id] = { text: next, title: "" };
      if (next === held) continue;
      if (held === was || held === had?.text) {
        write(field, value);
        updated = true;
        continue;
      }
      if (!value.trim() || CHOICES.includes(field) || /^[li]\./.test(field)) continue;
      both = true;
      if (field === "aliases" || field === "exclude") write(field, [...new Set([...ours.split(", "), ...value.split(", ")])].filter(Boolean).join(", "));
      else if (["name", "role", "say"].includes(field)) aside(field, value);
      else {
        const line = `${FROM}: ${value.trim()}`;
        const last = had?.words && `${FROM}: ${had.words}`;
        write(field, last && ours.includes(last) ? ours.replace(last, () => line) : [ours.trimEnd(), line].filter(Boolean).join("\n\n"));
        brought[id] = { text: next, title: "", words: value.trim() };
      }
    }
    if (both) count.both += 1;
    else if (updated) count.updated += 1;
  };

  let overview: Record<string, string> = { ...bible.overview };
  let overviewChanged = false;
  const before = { ...count };
  merge(phone.overview, mine.overview, (field, value) => {
    overviewChanged = true;
    if (field.startsWith("i.")) {
      bible = { ...bible, images: withImage(bible.images, field.slice(2), value) };
      return;
    }
    overview = { ...overview, [field]: value };
    if (!value) delete overview[field];
  }, () => {});
  bible = { ...bible, overview: overview as Partial<Record<OverviewKey, string>> };
  Object.assign(count, before);

  /** Deleted here, with nothing new written in it on the phone since. */
  const gone = (item: Item) => [base[mark(item.id)]?.text, brought[mark(item.id)]?.text].includes(print(whole(item.fields)));
  for (const entry of theirs.entries) {
    const now = phone.entries.find((item) => item.id === entry.id)!;
    const old = mine.entries.find((item) => item.id === entry.id);
    if (!old) {
      if (gone(now) || !Object.keys(now.fields).some((field) => field === "picture" || !CHOICES.includes(field))) continue;
      bible = { ...bible, entries: [...bible.entries, entry] };
      count.added += 1;
      seen(now);
      continue;
    }
    let next = bible.entries.find((item) => item.id === entry.id)!;
    const asides: string[] = [];
    merge(now, old, (field, value) => (next = withField(next, field, value)), (field, value) => asides.push(`${FROM}, ${{ name: "name", role: "role", say: "how it's said" }[field]}: ${value.trim()}`));
    if (asides.length) next = { ...next, page: [next.page.trimEnd(), ...asides].filter(Boolean).join("\n\n") };
    bible = { ...bible, entries: bible.entries.map((item) => (item.id === entry.id ? next : item)) };
  }
  let themesChanged = false;
  const entryCount = { ...count };
  for (const theme of theirs.themes) {
    const now = phone.themes.find((item) => item.id === theme.id)!;
    const old = mine.themes.find((item) => item.id === theme.id);
    if (!old) {
      if (gone(now) || !Object.keys(now.fields).length) continue;
      bible = { ...bible, themes: [...bible.themes, theme] };
      themesChanged = true;
      seen(now);
      continue;
    }
    merge(now, old, (field, value) => {
      bible = { ...bible, themes: bible.themes.map((item) => (item.id === theme.id ? { ...item, [field]: value } : item)) };
      themesChanged = true;
    }, () => {});
  }

  // Deleted there, and still as the phone had it.
  const left = (list: Item[], there: { id: string }[]) => list.filter((item) => base[mark(item.id)] && !there.some((other) => other.id === item.id) && gone(item)).map((item) => item.id);
  const [entriesGone, themesGone] = [left(mine.entries, theirs.entries), left(mine.themes, theirs.themes)];
  if (themesGone.length) {
    bible = { ...bible, themes: bible.themes.filter((theme) => !themesGone.includes(theme.id)) };
    themesChanged = true;
  }

  const relations = takeRelations(bible, theirs, base, brought, print);
  if (relations) {
    const { relations: _, ...rest } = bible;
    bible = relations.length ? { ...rest, relations } : rest;
  }

  const news: string[] = [];
  const entries = (number: number) => tn(number, "{number} Story Bible entry", "{number} Story Bible entries", { number });
  if (entryCount.added) news.push(t("{entries} added", { entries: entries(entryCount.added) }));
  if (entryCount.updated) news.push(t("{entries} updated", { entries: entries(entryCount.updated) }));
  if (entryCount.both) news.push(t("{both} changed in both places, so both versions are kept", { both: entries(entryCount.both) }));
  if (entriesGone.length) news.push(t("{entries} deleted", { entries: entries(entriesGone.length) }));
  if (overviewChanged || themesChanged) news.push(overviewChanged && themesChanged ? t("Story Bible overview and themes updated") : overviewChanged ? t("Story Bible overview updated") : t("Story Bible themes updated"));
  if (relations) news.push(t("relationships updated"));
  return { bible: news.length ? bible : here ?? bible, news, gone: entriesGone };
}
