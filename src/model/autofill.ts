import { t, tn } from "../i18n";
import { speechSpans } from "../analysis/filters";
import { SPEECH_VERBS } from "../analysis/lexicon";
import { bible, entryById, newEntry, updateEntry, type Entry, type EntryKind, type OverviewKey, type Tier } from "./bible";
import { entryNames, type BookText } from "./bibleMentions";
import { plain } from "./find";
import { createId } from "./ids";
import { headingOf } from "./splitChapter";
import { parseProse } from "./markdown";
import { findNames, isTitle, OPENING, type FoundName } from "./nameFinder";
import { manuscriptOrder } from "./project";
import { addRelation, relationsOf, updateRelation, type RelationKind } from "./relations";
import { setScene } from "./scenes";
import type { Project, SceneDetails } from "./types";

/**
 * Fills the Story Bible and the scenes in from the manuscript, for writers who
 * write first. It only ever fills what is empty, and only from what the prose
 * says outright: who is named, where, beside whom, in whose head. What the
 * story means (themes, wants, the logline) and what people are like can't be counted
 * out of the words, and are left to the writer.
 *
 * It goes in two steps, since the second depends on the first: names, which
 * the writer keeps, changes or drops; then what the kept names say about the
 * scenes, the relationships and the overview.
 */

/* ---------- Names ---------- */

export type NamePick = {
  /** The entry it becomes, so what follows can point at it before it is made. */
  id: string;
  found: FoundName;
  /** Already in the Story Bible, by any of its names: only what is missing is added. */
  entry?: Entry;
  newAliases: string[];
};

/** What the writer made of a name: a kind of entry, the same as another name's, or left out. */
export type NameChoice = { kind: EntryKind } | { sameAs: string } | null;

const lower = (name: string) => name.trim().toLowerCase();

/** The names worth offering: those with no entry, and those whose entry lacks one of the names the book uses. */
export function proposeNames(project: Project, book: BookText): NamePick[] {
  const byName = new Map<string, Entry>();
  for (const entry of bible(project).entries) for (const name of entryNames(entry)) byName.set(lower(name), entry);
  const ignored = new Set((bible(project).ignoredNames ?? []).map(lower));
  const taken = new Set<string>();
  return findNames(book).flatMap((found): NamePick[] => {
    const names = [found.name, ...found.aliases];
    const entry = names.map((name) => byName.get(lower(name))).find(Boolean);
    if (entry) {
      if (taken.has(entry.id)) return [];
      taken.add(entry.id);
      const newAliases = names.filter((name) => !byName.has(lower(name)) && !ignored.has(lower(name)));
      return newAliases.length ? [{ id: entry.id, found, entry, newAliases }] : [];
    }
    if (ignored.has(lower(found.name))) return [];
    return [{ id: createId("entry"), found, newAliases: found.aliases.filter((name) => !ignored.has(lower(name))) }];
  });
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const either = (names: string[]) => [...names].sort((a, b) => b.length - a.length).map((name) => escape(name).replace(/\s+/g, "\\s+")).join("|");

const spokenAt = (text: string, at: number) => speechSpans(text).some(([from, to]) => at >= from && at < to);

/** Main, side, or minor, by how often the book names someone beside whoever it names most. */
export const tierFor = (count: number, top: number): Tier => (count >= top * 0.3 ? "main" : count >= Math.max(5, top * 0.04) ? "side" : "minor");

/** The names the writer kept, put in the Story Bible. Nothing already written there is changed. */
export function withNames(project: Project, picks: NamePick[], choice: (pick: NamePick) => NameChoice): Project {
  const chosen = new Map(picks.map((pick) => [pick.id, choice(pick)]));
  const top = Math.max(1, ...picks.flatMap((pick) => (isKind(chosen.get(pick.id), "character") ? [pick.found.count] : [])));
  const entries = new Map(bible(project).entries.map((entry) => [entry.id, entry]));
  for (const pick of picks) {
    const made = chosen.get(pick.id);
    if (!made || "sameAs" in made) continue;
    if (pick.entry) {
      entries.set(pick.id, { ...pick.entry, aliases: [...pick.entry.aliases, ...pick.newAliases] });
      continue;
    }
    const { count, matchCase, name } = pick.found;
    entries.set(pick.id, {
      ...newEntry(made.kind, name),
      id: pick.id,
      aliases: pick.newAliases,
      ...(matchCase ? { matchCase: true } : {}),
      ...(made.kind === "character" ? { tier: tierFor(count, top) } : {}),
    });
  }
  for (const pick of picks) {
    const made = chosen.get(pick.id);
    const owner = made && "sameAs" in made ? entries.get(made.sameAs) : undefined;
    if (!owner) continue;
    const known = new Set([owner.name, ...owner.aliases].map(lower));
    entries.set(owner.id, { ...owner, aliases: [...owner.aliases, ...[pick.found.name, ...pick.found.aliases].filter((name) => !known.has(lower(name)))] });
  }
  return { ...project, bible: { ...bible(project), entries: [...entries.values()] } };
}

const isKind = (choice: NameChoice | undefined, kind: EntryKind) => !!choice && "kind" in choice && choice.kind === kind;

/* ---------- Reading the scenes ---------- */

type Hit = { entry: Entry; at: number; end: number; spoken: boolean };
type Line = { text: string; hits: Hit[] };
export type ReadScene = { chapterId: string; scene: number; lines: Line[] };

/** One look for every name at once. Capitals always count here, since a guess should not rest on "rose". */
function finder(entries: Entry[]): (text: string) => Hit[] {
  const owners = new Map<string, Entry>();
  for (const entry of entries) for (const name of entryNames(entry)) if (!owners.has(name)) owners.set(name.replace(/\s+/g, " "), entry);
  if (!owners.size) return () => [];
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}’'])(?:${either([...owners.keys()])})(?![\\p{L}\\p{N}])`, "gu");
  return (text) => {
    const spans = speechSpans(text);
    return [...text.matchAll(pattern)].flatMap((match) => {
      const entry = owners.get(match[0].replace(/\s+/g, " "));
      // The "Holt" in "Rodger Holt" is Rodger, whom nobody has been told about.
      const before = /(\p{Lu}[\p{L}’'-]*)\s+$/u.exec(text.slice(Math.max(0, match.index - 24), match.index));
      if (before && !/\s/.test(match[0]) && !isTitle(before[1]) && !OPENING.test(text.slice(0, match.index - before[0].length))) return [];
      return entry ? [{ entry, at: match.index, end: match.index + match[0].length, spoken: spans.some(([from, to]) => match.index >= from && match.index < to) }] : [];
    });
  };
}

/** The book scene by scene, with who and where each line names. Scenes are counted as beats are (see model/beats). */
export function readScenes(project: Project, texts: Record<string, string>): ReadScene[] {
  const find = finder(bible(project).entries);
  return manuscriptOrder(project).flatMap((chapterId) => {
    const scenes: ReadScene[] = [{ chapterId, scene: 0, lines: [] }];
    for (const block of parseProse(texts[chapterId] ?? "")) {
      if (block.type === "scene") scenes.push({ chapterId, scene: scenes.length, lines: [] });
      else {
        const text = plain(block).trim();
        if (text) scenes[scenes.length - 1].lines.push({ text, hits: find(text) });
      }
    }
    return scenes.filter((scene) => scene.lines.length);
  });
}

const words = (text: string) => new Set(text.split(/\s+/).filter(Boolean));
/** Only the one whose head we are in can be said to do these. */
const INSIDE = words(`thought felt knew wondered realized realised remembered wanted hoped wished feared decided supposed imagined noticed heard saw recognized recognised understood believed
  guessed considered recalled thinks feels knows wonders realizes remembers wants hopes wishes fears decides notices hears sees`);

/** Speaks, acts, or is told of often enough to be in the room, not only talked about. */
function presentIn(lines: Line[]): Map<string, number> {
  const weight = new Map<string, number>();
  for (const { text, hits } of lines) {
    for (const { entry, at, end, spoken } of hits) {
      if (entry.kind !== "character" || spoken) continue;
      const next = /^\s+(\p{Ll}+)/u.exec(text.slice(end, end + 24))?.[1] ?? "";
      const last = /(\p{Ll}+)\s+$/u.exec(text.slice(Math.max(0, at - 16), at))?.[1] ?? "";
      const speaks = (SPEECH_VERBS.has(next) || SPEECH_VERBS.has(last)) && /[”"]/.test(text);
      const absent = /\b(?:about|of|like|than|without)\s+$/.test(text.slice(Math.max(0, at - 10), at)) || next === "had";
      weight.set(entry.id, (weight.get(entry.id) ?? 0) + (speaks ? 2 : absent ? 0.4 : /^[’']s\b/.test(text.slice(end, end + 2)) ? 0.7 : 1));
    }
  }
  return weight;
}

/** First person when the telling, outside of speech, keeps saying "I". */
export function isFirstPerson(lines: { text: string }[]): boolean {
  let first = 0;
  let count = 0;
  for (const { text } of lines) {
    const told = narration(text);
    count += told.split(/\s+/).length;
    first += told.match(/\b(?:I|my|me)\b/g)?.length ?? 0;
  }
  return first >= 2 && first / Math.max(1, count) > 0.012;
}

const narration = (text: string) => {
  let out = "";
  let at = 0;
  for (const [from, to] of speechSpans(text)) {
    out += `${text.slice(at, from)} `;
    at = to;
  }
  return out + text.slice(at);
};

function povOf(lines: Line[], present: Map<string, number>, telling: { narrator?: string; first: boolean }): string | undefined {
  if (isFirstPerson(lines)) return telling.narrator;
  // A book told by "I" has no one else's head to be in: a scene without an "I" is still the narrator's to tell.
  if (telling.first) return undefined;
  const score = new Map<string, number>();
  const add = (id: string, points: number) => score.set(id, (score.get(id) ?? 0) + points);
  let told: string | null = null;
  for (const { text, hits } of lines) {
    const people = hits.filter((hit) => hit.entry.kind === "character" && !hit.spoken);
    for (const { entry, end } of people) {
      add(entry.id, 0.15);
      const does = /^\s+(?:had\s+|could\s+|\p{Ll}+ly\s+)?(\p{Ll}+)/u.exec(text.slice(end, end + 40))?.[1];
      if (does && INSIDE.has(does)) add(entry.id, 3);
    }
    // "She wondered" is whoever the telling named last.
    for (const match of text.matchAll(/\b(?:he|she|they)\s+(?:had\s+|could\s+|[a-z]+ly\s+)?([a-z]+)/gi)) {
      if (!INSIDE.has(match[1].toLowerCase()) || spokenAt(text, match.index)) continue;
      const near = people.filter((hit) => hit.at < match.index).at(-1)?.entry.id ?? told;
      if (near) add(near, 1);
    }
    told = people.at(-1)?.entry.id ?? told;
  }
  const [best, next] = [...score].sort((a, b) => b[1] - a[1]);
  // Whoever sees a scene is one of the people most in it.
  const most = Math.max(0, ...present.values());
  return best && best[1] >= 3 && best[1] >= (next?.[1] ?? 0) * 1.5 && (present.get(best[0]) ?? 0) >= most * 0.4 ? best[0] : undefined;
}

function placeOf(lines: Line[]): string | undefined {
  const score = new Map<string, number>();
  lines.forEach(({ text, hits }, index) => {
    for (const { entry, at, spoken } of hits) {
      if (entry.kind !== "place" || spoken) continue;
      const before = text.slice(Math.max(0, at - 24), at);
      const there = /\b(?:in|at|into|inside|reached|entered|through|across|around|outside)\s+(?:the\s+)?$/i.test(before);
      // Remembered, wished for or passing by: "when she had lived in India".
      const sentence = text.slice(Math.max(text.lastIndexOf(". ", at), 0), at + 60);
      const away = /\b(?:had|when|used to|would|always|never|if|like|once|ever|back)\b/i.test(sentence);
      const elsewhere = /\b(?:from|of|about|left|for|to)\s+(?:the\s+)?$/i.test(before);
      score.set(entry.id, (score.get(entry.id) ?? 0) + (there ? 2 : elsewhere ? 0.3 : 0.8) * (away ? 0.3 : 1) * (index < 4 ? 1.5 : 1));
    }
  });
  const [best, next] = [...score].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= 2 && best[1] >= (next?.[1] ?? 0) * 1.4 ? best[0] : undefined;
}

const NUMBER = "(?:\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|some|a few|many)";
const DAY = "(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day";
const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
const HOUR = "(?:morning|afternoon|evening|night|day|week|month|year|spring|summer|autumn|fall|winter|dawn|dusk|noon|midnight)";
const WHEN = [
  new RegExp(`\\b(?:the|that|early the|late the|early that|late that|early next|late next)?\\s*(?:next|following|same)\\s+${HOUR}\\b`, "i"),
  new RegExp(`\\b${NUMBER}\\s+(?:minute|hour|day|night|week|month|year)s?\\s+(?:later|after)\\b`, "i"),
  new RegExp(`\\b(?:(?:early|late)\\s+)?(?:on|by|that)\\s+(?:the\\s+)?(?:${DAY}(?:\\s+(?:morning|afternoon|evening|night))?|(?:\\d+(?:st|nd|rd|th)?\\s+of\\s+)?${MONTH}(?:\\s+\\d+(?:st|nd|rd|th)?)?)\\b`),
  new RegExp(`\\b(?:(?:early|late)\\s+)?(?:in|that)\\s+(?:the\\s+)?(?:early\\s+|late\\s+)?(?:${MONTH}|spring|summer|autumn|winter|morning|afternoon|evening)\\b`),
  new RegExp(`\\b(?:(?:early|late)\\s+that\\s+${HOUR}|that\\s+(?:same\\s+)?(?:morning|afternoon|evening|night))\\b`, "i"),
  /\b(?:at|by|before|after)\s+(?:dawn|dusk|noon|midnight|sunrise|sunset|daybreak|nightfall)\b/i,
];

/** The first words of a scene that say when it is, as the writer put them. */
export function whenOf(lines: { text: string }[]): string | undefined {
  const [head] = lines;
  // A dateline: a short line of its own with a date or a time in it.
  if (head && head.text.length < 60 && !/[“"]/.test(head.text) && new RegExp(`\\b(?:${MONTH}\\s+\\d|\\d+(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}|${DAY}|Day\\s+(?:\\d|[A-Z])|\\d{1,2}:\\d\\d|\\d{4}$)`).test(head.text)) return head.text.replace(/[.:]$/, "");
  let opening = "";
  for (const { text } of lines.slice(0, 3)) opening += `${narration(text)} `;
  opening = opening.slice(0, 320);
  const found = WHEN.map((pattern) => pattern.exec(opening)).filter((match) => match !== null).sort((a, b) => a.index - b.index)[0];
  if (!found) return undefined;
  const text = found[0].trim().replace(/\s+/g, " ").replace(/^(?:on|in|by)\s+(?:the\s+)?(?=[A-Z])/i, "");
  return `${text[0].toUpperCase()}${text.slice(1)}`;
}

/* ---------- Scenes ---------- */

export type ScenePick = {
  key: string;
  chapterId: string;
  scene: number;
  /** The beat it belongs to; none when the outline has no beat for the scene yet. */
  beatId?: string;
  /** For a new beat: the scene's own opening words, in quotation marks. */
  text?: string;
  /** Only what is empty now. */
  details: SceneDetails;
};

const OPENING_ROOM = 90;

function openingWords(lines: Line[]): string {
  // Not a typed heading or a dateline.
  const text = (lines.find((line) => /\p{Ll}/u.test(line.text) && line.text.split(/\s+/).length > 3 && !headingOf(line.text)) ?? lines[0]).text;
  const sentence = /^.*?(?<!\b(?:Mrs?|Ms|Dr|St|Prof|Capt|Col|Lt|Sgt|Rev|No))[.!?…]["”’']*(?=\s|$)/.exec(text)?.[0] ?? text;
  const cut = sentence.length <= OPENING_ROOM ? sentence : `${sentence.slice(0, sentence.lastIndexOf(" ", OPENING_ROOM)).replace(/[,;:—–-]+$/, "")}…`;
  return `“${cut.replace(/^[“"]|[”"]$/g, "").replace(/[“”]/g, "’").trim()}”`;
}

/** The character whose role says they tell the book. */
export function narratorOf(project: Project): Entry | undefined {
  return bible(project).entries.find((entry) => entry.kind === "character" && /\bnarrator\b/i.test(entry.role ?? ""));
}

/** How much of the book is told by an "I", from 0 to 1. */
export function firstPersonShare(scenes: { lines: { text: string }[] }[]): number {
  return scenes.length ? scenes.filter((scene) => isFirstPerson(scene.lines)).length / scenes.length : 0;
}

export function proposeScenes(project: Project, scenes: ReadScene[]): ScenePick[] {
  const narrator = narratorOf(project)?.id;
  const telling = { narrator, first: firstPersonShare(scenes) > 0.6 };
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  return scenes.flatMap(({ chapterId, scene, lines }): ScenePick[] => {
    const beats = chapters.get(chapterId)?.beats ?? [];
    const beat = beats[scene];
    const has = beat?.scene ?? {};
    const weights = presentIn(lines);
    const pov = povOf(lines, weights, telling);
    const place = placeOf(lines);
    const when = whenOf(lines);
    const present = [...weights].filter(([id, weight]) => weight >= 2 || id === pov).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id]) => id);
    if (pov && !present.includes(pov)) present.unshift(pov);
    const details: SceneDetails = {
      ...(!has.pov && pov ? { pov } : {}),
      ...(!has.place && place ? { place } : {}),
      ...(!has.cast?.length && present.length ? { cast: present } : {}),
      ...(!has.when?.trim() && when ? { when } : {}),
      ...(!has.status ? { status: "draft" as const } : {}),
    };
    if (beat && !Object.keys(details).length) return [];
    return [{ key: `${chapterId}:${scene}`, chapterId, scene, ...(beat ? { beatId: beat.id } : { text: openingWords(lines) }), details }];
  });
}

/* ---------- Relationships ---------- */

export type RelationPick = { key: string; from: string; to: string; kind: RelationKind; note?: string; why: string; sure: boolean };

const KIN = `(?:(?:step|half-|foster |adopted |great-|grand|god)?(?:mother|father|sister|brother|daughter|son|parent|child)|twin|aunt|uncle|cousin|niece|nephew|mom|mum|dad|(?:mother|father|sister|brother|son|daughter)-in-law)`;
const TIES: { kind: RelationKind; words: string }[] = [
  { kind: "family", words: KIN },
  { kind: "romance", words: "(?:wife|husband|fianc[ée]e?|girlfriend|boyfriend|lover|mistress|bride|ex-wife|ex-husband)" },
  { kind: "enemy", words: "(?:enemy|rival|nemesis|archenemy)" },
  { kind: "ally", words: "(?:(?:best |old |oldest |closest )?friend|ally|partner|mentor|apprentice|companion|confidant)" },
];

/** Ties the prose states outright, then those who keep turning up in the same scenes. */
export function proposeRelations(project: Project, scenes: ReadScene[]): RelationPick[] {
  const people = bible(project).entries.filter((entry) => entry.kind === "character");
  const picks = new Map<string, RelationPick>();
  const pair = (a: string, b: string) => [a, b].sort().join("|");
  const linked = new Set(relationsOf(project).map((item) => pair(item.from, item.to)));
  const add = (from: string, to: string, kind: RelationKind, why: string, sure: boolean, note?: string) => {
    if (from === to || linked.has(pair(from, to))) return;
    const key = `${pair(from, to)}|${kind}`;
    if (!picks.has(key)) picks.set(key, { key, from, to, kind, why, sure, ...(note ? { note } : {}) });
  };
  for (const { lines } of scenes) {
    for (const { text, hits } of lines) {
      const here = hits.filter((hit) => hit.entry.kind === "character");
      here.slice(1).forEach((right, index) => {
        const left = here[index];
        if (left.entry.id === right.entry.id || right.at - left.end > 60) return;
        const between = text.slice(left.end, right.at);
        const after = text.slice(right.end, right.end + 40);
        const mark = (at: string) => new RegExp(at, "u");
        for (const { kind, words: tie } of TIES) {
          // "Mara's brother Julian", "Julian, Mara's brother", "Julian was Mara's brother"
          const found = mark(`^[’']s\\s+(?:\\p{Ll}+\\s+)?(${tie}),?\\s+$`).exec(between) ?? (/^,\s+$|^\s+(?:was|is)\s+$/.test(between) ? mark(`^[’']s\\s+(?:\\p{Ll}+\\s+)?(${tie})\\b`).exec(after) : null);
          if (!found) continue;
          const [whose, who] = /^[’']s/.test(between) ? [left, right] : [right, left];
          add(whose.entry.id, who.entry.id, kind, excerpt(text, left.at, right.end + (after.length ? 24 : 0)), true, `${who.entry.name} is ${whose.entry.name}’s ${found[1]}`);
        }
      });
    }
  }
  const stated = new Set([...picks.values()].map((pick) => pair(pick.from, pick.to)));
  const surname = (entry: Entry) => {
    const parts = entry.name.trim().split(/\s+/);
    return parts.length > 1 && !isTitle(parts[0]) ? parts.at(-1)! : null;
  };
  let namesakes = 0;
  people.forEach((a, index) => {
    for (const b of people.slice(index + 1)) {
      if (surname(a) && surname(a) === surname(b) && !stated.has(pair(a.id, b.id)) && namesakes < 12) {
        namesakes += 1;
        stated.add(pair(a.id, b.id));
        add(a.id, b.id, "family", t("Both are named {a}", { a: surname(a) }), false);
      }
    }
  });
  const narrator = narratorOf(project)?.id;
  const together = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const { lines } of scenes) {
    const here = [...presentIn(lines)].filter(([, weight]) => weight >= 2).map(([id]) => id);
    // The one saying "I" is there without being named.
    if (narrator && !here.includes(narrator) && isFirstPerson(lines)) here.push(narrator);
    for (const id of here) seen.set(id, (seen.get(id) ?? 0) + 1);
    here.forEach((a, index) => here.slice(index + 1).forEach((b) => together.set(pair(a, b), (together.get(pair(a, b)) ?? 0) + 1)));
  }
  [...together]
    .sort((a, b) => b[1] - a[1])
    .forEach(([key, count]) => {
      const [a, b] = key.split("|");
      if (stated.has(key) || count < Math.min(2, scenes.length)) return;
      add(a, b, "knows", t("In {count} together", { count: tn(count, "one scene", "{count} scenes", { count }) }), count >= 3 && count >= Math.min(seen.get(a)!, seen.get(b)!) * 0.25);
    });
  return [...picks.values()].slice(0, 80);
}

function excerpt(text: string, from: number, to: number): string {
  const start = from <= 30 ? 0 : text.indexOf(" ", from - 30) + 1;
  const end = to + 12 >= text.length ? text.length : Math.max(to, text.lastIndexOf(" ", to + 12));
  return `“${start ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}”`;
}

/* ---------- Overview ---------- */

export type OverviewPick = { key: OverviewKey; label: string; value: string };

/** Person and tense, counted from the telling, and whose eyes the scenes are seen through. */
export function proposeOverview(project: Project, scenes: ReadScene[], picks: ScenePick[]): OverviewPick[] {
  if (bible(project).overview.pov?.trim() || !scenes.length) return [];
  const lines = scenes.flatMap((scene) => scene.lines);
  const told = lines.map(({ text }) => narration(text)).join(" ");
  if (told.split(/\s+/).length < 200) return [];
  const count = (pattern: RegExp) => told.match(pattern)?.length ?? 0;
  const past = count(/\b(?:was|were|had|did|said|went|came|looked|took|could)\b/g);
  const present = count(/\b(?:is|are|has|does|says|goes|comes|looks|takes|can|am)\b/g);
  const tense = past > present * 2 ? t("past tense") : present > past * 2 ? t("present tense") : t("mixed tenses");
  const firsts = firstPersonShare(scenes);
  const person = firsts > 0.6 ? t("First person") : firsts < 0.2 ? t("Third person") : t("First and third person");
  const eyes = new Map<string, number>();
  const beats = new Map(project.chapters.flatMap((chapter) => chapter.beats.map((beat) => [beat.id, beat] as const)));
  for (const pick of picks) {
    const id = pick.details.pov ?? (pick.beatId ? beats.get(pick.beatId)?.scene?.pov : undefined);
    if (id) eyes.set(id, (eyes.get(id) ?? 0) + 1);
  }
  const all = [...eyes.values()].reduce((sum, value) => sum + value, 0);
  const names = [...eyes].filter(([, value]) => value >= Math.max(2, all * 0.1) || scenes.length < 6).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => entryById(project, id)?.name.trim()).filter(Boolean);
  return [{ key: "pov", label: t("Point of View and Tense"), value: `${person}, ${tense}${all >= scenes.length * 0.4 && names.length ? t(". Seen mostly through {x}.", { x: names.length > 1 ? t("{names} and {at}", { names: names.slice(0, -1).join(", "), at: names.at(-1) }) : names[0] }) : "."}` }];
}

/* ---------- Everything together ---------- */

export type Findings = { project: Project; /** Told by an "I" that no character has been named as. */ needsNarrator: boolean; scenes: ScenePick[]; relations: RelationPick[]; overview: OverviewPick[] };

/** What the kept names say about the rest of the book. `project` has the names in it. */
export function proposeRest(project: Project, texts: Record<string, string>, narratorId?: string): Findings {
  if (narratorId && !narratorOf(project)) project = updateEntry(project, narratorId, { role: entryById(project, narratorId)?.role?.trim() ? `${entryById(project, narratorId)!.role!.trim()}, narrator` : "Narrator" });
  const read = readScenes(project, texts);
  const scenes = proposeScenes(project, read);
  return { project, needsNarrator: firstPersonShare(read) > 0.2 && !narratorOf(project), scenes, relations: proposeRelations(project, read), overview: proposeOverview(project, read, scenes) };
}

/** Puts in all that was kept. What the writer has already filled in stays as it is. */
export function fillIn(findings: Findings, skipped: Set<string>): Project {
  let next = findings.project;
  for (const pick of findings.overview) {
    if (!skipped.has(pick.key)) next = { ...next, bible: { ...bible(next), overview: { ...bible(next).overview, [pick.key]: pick.value } } };
  }
  for (const pick of findings.relations) {
    if (skipped.has(pick.key)) continue;
    const added = addRelation(next, pick.from, pick.to, pick.kind);
    next = pick.note && added.id ? updateRelation(added.project, added.id, { note: pick.note }) : added.project;
  }
  for (const pick of findings.scenes) {
    if (skipped.has(pick.key)) continue;
    let { beatId } = pick;
    if (!beatId) {
      beatId = createId("beat");
      const beat = { id: beatId, text: pick.text ?? "" };
      next = {
        ...next,
        chapters: next.chapters.map((chapter) => {
          if (chapter.id !== pick.chapterId) return chapter;
          const beats = [...chapter.beats];
          // Beats stand for scenes by their place, so an empty one keeps the place of a scene that was passed over.
          while (beats.length < pick.scene) beats.push({ id: createId("beat"), text: "" });
          return { ...chapter, beats: [...beats, beat] };
        }),
      };
    }
    next = setScene(next, pick.chapterId, beatId, pick.details);
  }
  return next;
}
