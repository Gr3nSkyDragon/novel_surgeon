import { t } from "../i18n";
import { bible, updateEntry, type Entry, type StoryBible } from "./bible";
import { bookMatches, plain, replaceEdits, type BookMatch } from "./find";
import { parseProse } from "./markdown";
import { cutOrder, manuscriptOrder } from "./project";
import { sceneOf } from "./versions";
import { isCustomLabel } from "./timeLabels";
import type { Project } from "./types";
import { applyEdits, type Edit } from "./words";

/**
 * Renaming someone, or somewhere, everywhere at once: in the manuscript, the
 * outline, the plot grid, the Story Bible, the boards and notes, and the words
 * kept to come back to: other versions, cut passages, and what chapters said
 * before a revision pass. Nothing changes until the writer has seen every place
 * and unticked what isn't it. The front and back pages are left alone, since the
 * names there are real people's, and so are snapshots, which are a record of how
 * a chapter was.
 */

/** One spelling to look for and what goes in its place. */
export type NamePair = { from: string; to: string };

export type RenameGroup = "manuscript" | "kept" | "outline" | "plot" | "bible" | "notes" | "cover";

export const RENAME_GROUPS: { id: RenameGroup; label: string }[] = [
  { id: "manuscript", label: t("Manuscript") },
  { id: "kept", label: t("Versions, Cut Passages, and Revisions") },
  { id: "outline", label: t("Outline") },
  { id: "plot", label: t("Plot Grid and Timeline") },
  { id: "bible", label: t("Story Bible") },
  { id: "notes", label: t("Boards and Notes") },
  { id: "cover", label: t("Back Cover") },
];

export type RenameHit = { id: string; group: RenameGroup; where: string; before: string; found: string; to: string; after: string };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
const upper = (text: string) => text.toLocaleUpperCase();
const capital = (text: string) => text.replace(/^\p{L}/u, upper);

/**
 * What else changes with a name. "Mara Holt" to "Nora Holt" also makes "Mara"
 * "Nora", wherever the first name stands alone or is part of a nickname. A
 * word that is in someone else's name too ("Holt", when Julian Holt is in the
 * book) is left for the writer to add.
 */
export function suggestPairs(project: Project, entry: Entry, newName: string): NamePair[] {
  const [from, to] = [tidy(entry.name), tidy(newName)];
  if (!from || !to || from === to) return [];
  const pairs: NamePair[] = [{ from, to }];
  const [old, now] = [from.split(" "), to.split(" ")];
  const others = new Set(bible(project).entries.filter((item) => item.id !== entry.id).flatMap((item) => [item.name, ...item.aliases]).flatMap((name) => tidy(name).toLowerCase().split(" ")));
  const words = new Map<string, string>();
  if (old.length === now.length && old.length > 1) {
    old.forEach((word, index) => {
      // Small words ("the", "of") are nobody's name.
      if (word !== now[index] && word !== word.toLowerCase() && !others.has(word.toLowerCase())) words.set(word, now[index]);
    });
  }
  const seen = new Set([from]);
  for (const alias of entry.aliases.map(tidy)) {
    if (!alias || seen.has(alias)) continue;
    seen.add(alias);
    pairs.push({ from: alias, to: alias.split(" ").map((word) => words.get(word) ?? word).join(" ") });
  }
  for (const [word, next] of words) if (!seen.has(word)) pairs.push({ from: word, to: next });
  return pairs;
}

type Finder = { pattern: RegExp; swap: (found: string) => string; /** Longer names of others, and phrases that aren't it. */ skip: RegExp | null };

const whole = (names: string[], flags: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...names].sort((a, b) => b.length - a.length).map((name) => escape(name).replace(/ /g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`, flags);

/**
 * Names are found as they are spelled, capitals and all, so renaming Rose
 * never touches "she rose"; and in capitals throughout, as in a heading.
 */
function finder(project: Project, entry: Entry, pairs: NamePair[]): Finder | null {
  const swaps = new Map<string, string>();
  const put = (from: string, to: string) => !swaps.has(from) && swaps.set(from, to);
  const real = pairs.map(({ from, to }) => ({ from: tidy(from), to: tidy(to) })).filter(({ from, to }) => from && to && from !== to);
  for (const { from, to } of real) put(from, to);
  for (const { from, to } of real) {
    put(capital(from), capital(to));
    // A one-letter name in capitals is only itself.
    if (from.length > 1) put(upper(from), upper(to));
  }
  if (!swaps.size) return null;
  const names = [...swaps.keys()];
  const contains = (longer: string) => names.some((name) => longer.length > name.length && whole([name], "iu").test(longer));
  const others = bible(project)
    .entries.filter((item) => item.id !== entry.id)
    .flatMap((item) => [item.name, ...item.aliases])
    .concat(entry.exclude ?? [])
    .map(tidy)
    .filter((name) => name && contains(name));
  return { pattern: whole(names, "gu"), swap: (found) => swaps.get(tidy(found)) ?? found, skip: others.length ? whole(others, "giu") : null };
}

function find(text: string, { pattern, skip }: Finder): { at: number; length: number }[] {
  if (!text) return [];
  const not = skip ? [...text.matchAll(skip)].map((match) => [match.index, match.index + match[0].length]) : [];
  return [...text.matchAll(pattern)].filter((match) => !not.some(([from, to]) => match.index >= from && match.index < to)).map((match) => ({ at: match.index, length: match[0].length }));
}

/** Runs every piece of writing that isn't a chapter's prose through `swap`, telling it where each one is, and whether it is prose: Markdown, as chapters are. */
type Swap = (group: RenameGroup, key: string, where: string, text: string, prose?: true) => string;

function mapWriting(project: Project, swap: Swap): Project {
  /** An optional text stays absent when it is. */
  const maybe = <K extends string>(item: { [P in K]?: string }, key: K, group: RenameGroup, id: string, where: string) => (item[key] ? { [key]: swap(group, id, where, item[key]!) } : {});
  const title = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title || t("Untitled Chapter")]));
  const next: Project = {
    ...project,
    chapters: project.chapters.map((chapter) => {
      const where = title.get(chapter.id)!;
      return {
        ...chapter,
        title: swap("outline", `title:${chapter.id}`, t("Chapter Title"), chapter.title),
        synopsis: swap("outline", `synopsis:${chapter.id}`, t("{where}, synopsis", { where }), chapter.synopsis),
        ...maybe(chapter, "subtitle", "outline", `subtitle:${chapter.id}`, t("{where}, subtitle", { where })),
        ...(chapter.epigraph ? { epigraph: { ...chapter.epigraph, ...maybe(chapter.epigraph, "quote", "outline", `epigraph:${chapter.id}`, t("{where}, epigraph", { where })), ...maybe(chapter.epigraph, "source", "outline", `epigraph-from:${chapter.id}`, t("{where}, epigraph", { where })) } } : {}),
        beats: chapter.beats.map((beat, index) => ({
          ...beat,
          text: swap("outline", `beat:${beat.id}`, t("{where}, beat {index}", { where, index: index + 1 }), beat.text),
          ...(beat.scene
            ? {
                scene: {
                  ...beat.scene,
                  ...maybe(beat.scene, "when", "outline", `when:${beat.id}`, t("{where}, beat {index}, when", { where, index: index + 1 })),
                  ...maybe(beat.scene, "irony", "outline", `irony:${beat.id}`, t("{where}, beat {index}, dramatic irony", { where, index: index + 1 })),
                  ...(beat.scene.label && isCustomLabel(beat.scene.label) ? maybe(beat.scene, "label", "outline", `label:${beat.id}`, t("{where}, beat {index}, label", { where, index: index + 1 })) : {}),
                },
              }
            : {}),
        })),
      };
    }),
    acts: project.acts.map((act) => ({ ...act, title: swap("outline", `act:${act.id}`, t("Act Title"), act.title) })),
    colorTags: project.colorTags.map((tag) => ({ ...tag, name: swap("outline", `tag:${tag.id}`, t("Color Tag"), tag.name) })),
    boards: project.boards.map((board) => {
      const where = t("Board “{name}”", { name: board.name });
      return {
        ...board,
        name: swap("notes", `board:${board.id}`, t("Board Name"), board.name),
        nodes: board.nodes.map((node) => ({ ...node, label: swap("notes", `label:${node.id}`, where, node.label), text: swap("notes", `text:${node.id}`, where, node.text) })),
        ...(board.groups ? { groups: board.groups.map((group) => ({ ...group, name: swap("notes", `group:${group.id}`, where, group.name) })) } : {}),
      };
    }),
    ...(project.scratch ? { scratch: project.scratch.map((note) => ({ ...note, text: swap("notes", `note:${note.id}`, "Note", note.text) })) } : {}),
    ...maybe(project, "pad", "notes", "pad", "Scratchpad"),
    ...(project.setups ? { setups: project.setups.map((setup) => ({ ...setup, text: swap("outline", `setup:${setup.id}`, "Setup", setup.text), ...(setup.changes ? { changes: swap("outline", `setup:${setup.id}:changes`, "Setup", setup.changes) } : {}) })) } : {}),
  };
  if (project.versions) {
    next.versions = project.versions.map((version) => {
      const home = (version.beatId && sceneOf(project, version.beatId)?.chapterId) || version.chapterId;
      const where = `${title.get(home) ?? t("Chapter")}, ${version.beatId ? t("scene version") : "version"} “${version.name}”`;
      return { ...version, name: swap("kept", `versionname:${version.id}`, t("Version Name"), version.name), prose: swap("kept", `version:${version.id}`, where, version.prose, true), ...(version.base ? { base: swap("kept", `versionbase:${version.id}`, t("{where}, before its changes", { where }), version.base, true) } : {}) };
    });
  }
  if (project.passages) {
    next.passages = project.passages.map((passage) => ({
      ...passage,
      from: swap("kept", `passagefrom:${passage.id}`, t("Cut Passage, Its Chapter"), passage.from),
      text: swap("kept", `passage:${passage.id}`, t("Cut from “{from}”", { from: passage.from }), passage.text, true),
    }));
  }
  if (project.revision) {
    const { passes, bases } = project.revision;
    const names = new Map(passes.map((pass) => [pass.id, pass.name]));
    next.revision = {
      ...project.revision,
      passes: passes.map((pass) => ({ ...pass, name: swap("kept", `pass:${pass.id}`, t("Revision Pass"), pass.name) })),
      bases: Object.fromEntries(
        Object.entries(bases).map(([id, list]) => [id, list.map((base) => ({ ...base, text: swap("kept", `base:${id}:${base.pass}`, t("{get}, before “{get2}”", { get: title.get(id) ?? t("Chapter"), get2: names.get(base.pass) }), base.text, true) }))]),
      ),
    };
  }
  if (project.paperback) next.paperback = { ...project.paperback, back: { ...project.paperback.back, text: swap("cover", "backcover", t("Back Cover"), project.paperback.back.text) } };
  if (project.plotting) {
    const { plotting: grid } = project;
    const lines = new Map(grid.lines.map((line) => [line.id, line.name || t("Untitled")]));
    next.plotting = {
      ...grid,
      lines: grid.lines.map((line) => ({ ...line, name: swap("plot", `line:${line.id}`, "Plotline", line.name), ...maybe(line, "note", "plot", `linenote:${line.id}`, t("Plotline “{name}”", { name: line.name })) })),
      cells: Object.fromEntries(
        Object.entries(grid.cells).map(([key, text]) => {
          const [chapterId, lineId] = key.split("|");
          return [key, swap("plot", `cell:${key}`, [title.get(chapterId), lines.get(lineId)].filter(Boolean).join(", "), text)];
        }),
      ),
      ...(grid.when ? { when: Object.fromEntries(Object.entries(grid.when).map(([id, text]) => [id, swap("plot", `chapterwhen:${id}`, t("{get}, when", { get: title.get(id) ?? t("Chapter") }), text)])) } : {}),
      ...(grid.labels ? { labels: Object.fromEntries(Object.entries(grid.labels).map(([id, text]) => [id, isCustomLabel(text) ? swap("plot", `chapterlabel:${id}`, t("{get}, label", { get: title.get(id) ?? t("Chapter") }), text) : text])) } : {}),
      ...(grid.events
        ? { events: grid.events.map((event) => ({ ...event, title: swap("plot", `event:${event.id}`, "Event", event.title), ...maybe(event, "when", "plot", `eventwhen:${event.id}`, t("Event “{title}”", { title: event.title })), ...maybe(event, "note", "plot", `eventnote:${event.id}`, t("Event “{title}”", { title: event.title })) })) }
        : {}),
    };
  }
  if (project.structure) next.structure = Object.fromEntries(Object.entries(project.structure).map(([key, answer]) => [key, { ...answer, ...maybe(answer, "note", "outline", `structure:${key}`, t("Structural Revision")) }]));
  if (project.bible) next.bible = mapBible(project.bible, (key, where, text) => swap("bible", key, where, text));
  return next;
}

function mapBible(book: StoryBible, swap: (key: string, where: string, text: string) => string): StoryBible {
  return {
    ...book,
    overview: Object.fromEntries(Object.entries(book.overview).map(([key, text]) => [key, swap(`overview:${key}`, "Overview", text)])),
    themes: book.themes.map((theme) => ({ ...theme, statement: swap(`theme:${theme.id}`, "Theme", theme.statement), shows: swap(`shows:${theme.id}`, "Theme", theme.shows) })),
    entries: book.entries.map((entry) => {
      const where = entry.name.trim() || t("Unnamed");
      const field = (key: string, text: string) => swap(`${entry.id}:${key}`, where, text);
      return {
        ...entry,
        name: field("name", entry.name),
        aliases: entry.aliases.map((alias, index) => swap(t("{id}:alias:{index}", { id: entry.id, index }), t("{where}, other names", { where }), alias)),
        summary: field("summary", entry.summary),
        page: field("page", entry.page),
        ...(entry.role ? { role: field("role", entry.role) } : {}),
        values: Object.fromEntries(Object.entries(entry.values).map(([key, text]) => [key, field(`value:${key}`, text)])),
        extra: entry.extra.map((item) => ({ ...item, label: field(`label:${item.id}`, item.label), value: field(`extra:${item.id}`, item.value) })),
      };
    }),
    ...(book.relations ? { relations: book.relations.map((relation) => (relation.note ? { ...relation, note: swap(`relation:${relation.id}`, "Relationship", relation.note) } : relation)) } : {}),
    ...(book.maps
      ? {
          maps: book.maps.map((map) => ({
            ...map,
            name: swap(`map:${map.id}`, t("Map Name"), map.name),
            pins: map.pins.map((pin) => (pin.label ? { ...pin, label: swap(`pin:${pin.id}`, t("Map “{name}”", { name: map.name }), pin.label) } : pin)),
          })),
        }
      : {}),
  };
}

const ROOM = 48;

function context(text: string, at: number, length: number): { before: string; found: string; after: string } {
  const flat = (part: string) => part.replace(/\s+/g, " ");
  let start = Math.max(0, at - ROOM);
  let end = Math.min(text.length, at + length + ROOM);
  // Whole words only at the cut ends.
  if (start > 0) start = Math.min(at, text.indexOf(" ", start) + 1 || at);
  if (end < text.length) end = Math.max(at + length, text.lastIndexOf(" ", end));
  return { before: flat(`${start > 0 ? "…" : ""}${text.slice(start, at)}`), found: text.slice(at, at + length), after: flat(`${text.slice(at + length, end)}${end < text.length ? "…" : ""}`) };
}

/** The book's words, Cut Content included: a chapter put back should not bring the old name with it. */
const proseOrder = (project: Project) => [...manuscriptOrder(project), ...cutOrder(project)];

function proseHits(order: string[], texts: Record<string, string>, look: Finder): { id: string; match: BookMatch }[] {
  const kept: { id: string; match: BookMatch }[] = [];
  const inBlock = new Map<string, Set<number>>();
  for (const match of bookMatches(order, texts, look.pattern)) {
    const key = `${match.chapterId}:${match.block}`;
    if (!inBlock.has(key)) {
      const text = look.skip ? plain(parseProse(texts[match.chapterId] ?? "")[match.block]) : "";
      inBlock.set(key, new Set(look.skip ? find(text, look).map((hit) => hit.at) : []));
    }
    if (!look.skip || inBlock.get(key)!.has(match.at)) kept.push({ id: `prose:${key}:${match.at}`, match });
  }
  return kept;
}

/** The same for one piece of prose kept outside the chapters. */
const keptHits = (key: string, text: string, look: Finder) => proseHits([key], { [key]: text }, look);

/** Every place the names are, in reading order. */
export function renameHits(project: Project, texts: Record<string, string>, entry: Entry, pairs: NamePair[]): RenameHit[] {
  const look = finder(project, entry, pairs);
  if (!look) return [];
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title || t("Untitled Chapter")]));
  const blocks = new Map<string, string[]>();
  const hits: RenameHit[] = proseHits(proseOrder(project), texts, look).map(({ id, match }) => {
    if (!blocks.has(match.chapterId)) blocks.set(match.chapterId, parseProse(texts[match.chapterId] ?? "").map(plain));
    const around = context(blocks.get(match.chapterId)![match.block], match.at, match.length);
    return { id, group: "manuscript", where: chapters.get(match.chapterId)!, ...around, to: look.swap(around.found) };
  });
  mapWriting(project, (group, key, where, text, prose) => {
    if (prose) {
      const kept = keptHits(key, text, look);
      const paragraphs = kept.length ? parseProse(text).map(plain) : [];
      for (const { id, match } of kept) {
        const around = context(paragraphs[match.block], match.at, match.length);
        hits.push({ id, group, where, ...around, to: look.swap(around.found) });
      }
      return text;
    }
    for (const { at, length } of find(text, look)) {
      const around = context(text, at, length);
      hits.push({ id: `${key}@${at}`, group, where, ...around, to: look.swap(around.found) });
    }
    return text;
  });
  return hits;
}

/** The book with the names changed everywhere but in the places skipped, and the edits that change its chapters. */
export function renameEverywhere(project: Project, texts: Record<string, string>, entry: Entry, pairs: NamePair[], skipped: Set<string>): { project: (current: Project) => Project; edits: Record<string, Edit[]>; count: number } {
  const look = finder(project, entry, pairs);
  if (!look) return { project: (current) => current, edits: {}, count: 0 };
  const taken = proseHits(proseOrder(project), texts, look).filter(({ id }) => !skipped.has(id));
  const edits: Record<string, Edit[]> = {};
  for (const chapterId of new Set(taken.map(({ match }) => match.chapterId))) {
    edits[chapterId] = replaceEdits(texts[chapterId] ?? "", taken.filter(({ match }) => match.chapterId === chapterId).map(({ match }) => match), look.swap);
  }
  let count = taken.length;
  mapWriting(project, (_, key, _where, text, prose) => {
    count += prose ? keptHits(key, text, look).filter(({ id }) => !skipped.has(id)).length : find(text, look).filter(({ at }) => !skipped.has(`${key}@${at}`)).length;
    return text;
  });
  const change = (current: Project) => {
    const renamed = mapWriting(current, (_, key, _where, text, prose) => {
      if (prose) {
        const matches = keptHits(key, text, look).filter(({ id }) => !skipped.has(id));
        return matches.length ? applyEdits(text, replaceEdits(text, matches.map(({ match }) => match), look.swap)).text : text;
      }
      let out = "";
      let from = 0;
      for (const { at, length } of find(text, look)) {
        if (skipped.has(`${key}@${at}`)) continue;
        out += text.slice(from, at) + look.swap(text.slice(at, at + length));
        from = at + length;
      }
      return out + text.slice(from);
    });
    const now = bible(renamed).entries.find((item) => item.id === entry.id);
    if (!now) return renamed;
    const aliases = now.aliases.filter((alias, index) => tidy(alias) !== tidy(now.name) && now.aliases.indexOf(alias) === index);
    // How the old name is said is wrong for the new one.
    const say = now.say && tidy(now.name) !== tidy(entry.name) ? { say: undefined } : {};
    return updateEntry(renamed, entry.id, { aliases, ...say });
  };
  return { project: change, edits, count };
}
