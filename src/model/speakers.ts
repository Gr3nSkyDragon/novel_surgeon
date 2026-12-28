import { bible, type Entry } from "./bible";
import { entryNames } from "./bibleMentions";
import { bareText } from "./markdown";
import { blockTexts } from "./notePins";
import { manuscriptOrder } from "./project";
import { paperTexts } from "./paper";
import { parseFountain, speakerOf } from "./screenplay";
import type { Project } from "./types";

/**
 * Who says what, for the table read. Speech is what is inside quotation marks;
 * whose it is comes from its tag ("said Mara"), from who acts beside it, or
 * failing those from who else is in the talk. The last two are guesses, and
 * marked so: the writer can put any of them right.
 */
export type Speech = {
  /** The paragraph, as pins count them, and where in its plain text. */
  block: number;
  from: number;
  to: number;
  /** A character's Story Bible id, or null when there is no telling. */
  who: string | null;
  /** Named by its tag, or set by the writer. */
  sure: boolean;
};

export type SpeechFix = { chapterId: string; /** How the speech begins, and which one it is when several begin so. */ text: string; nth: number; /** A character, or "" for the narrator. */ who: string };
export type TableRead = {
  on?: boolean;
  /** A voice for each character, by Story Bible id. The rest are read by the narrator. */
  voices: Record<string, string>;
  fixes?: SpeechFix[];
};

export type Gender = "she" | "he" | "they";
type Person = { id: string; pattern: string; names: string[]; matchCase: boolean; gender?: Gender };
export type Cast = Person[];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
const VERBS =
  "said|says|say|asked|asks|ask|replied|replies|answered|answers|whispered|whispers|shouted|shouts|called|calls|cried|cries|muttered|mutters|murmured|murmurs|snapped|snaps|yelled|yells|added|adds|agreed|agrees|admitted|admits|insisted|insists|repeated|repeats|began|begins|continued|continues|went on|goes on|told|tells|demanded|demands|begged|begs|growled|growls|hissed|hisses|sighed|sighs|laughed|laughs|groaned|groans|gasped|gasps|breathed|breathes|screamed|screams|barked|barks|offered|offers|suggested|suggests|warned|warns|explained|explains|observed|remarked|remarks|announced|announces|declared|declares|corrected|countered|interrupted|protested|promised|pleaded|mumbled|mumbles|stammered|croaked|drawled|joked|lied|managed|ventured|wondered|exclaimed|conceded|confessed|finished|echoed|prompted|pressed|urged|teased|grumbled|sobbed|spat|purred|sang|read|thought";
/** "quietly", "had", "only": what can stand between a name and its verb. */
const BETWEEN = "(?:\\s+(?:\\p{Ll}+ly|just|only|then|had|has|finally|still|once|never|also|at last|almost)){0,2}";

/** Every character by the names the prose may use: whole, other names, and a first or last name no one else has. */
export function castOf(project: Project, texts: Record<string, string> = {}): Cast {
  const entries = bible(project).entries.filter((entry) => entry.kind === "character" && entry.name.trim());
  const owners = new Map<string, Set<string>>();
  const parts = (entry: Entry) => entryNames(entry).flatMap((name) => name.split(/\s+/)).filter((word) => /^\p{Lu}\p{L}+$/u.test(word) && !/^(?:The|Of|Mr|Mrs|Ms|Dr|Miss|Sir|Lady|Lord|Captain|King|Queen|Prince|Princess|Father|Mother|Aunt|Uncle)$/.test(word));
  for (const entry of entries) for (const word of [...parts(entry), ...entryNames(entry)]) owners.set(word.toLowerCase(), (owners.get(word.toLowerCase()) ?? new Set()).add(entry.id));
  const cast = entries.map((entry): Person => {
    const names = [...new Set([...entryNames(entry), ...parts(entry)])].filter((name) => owners.get(name.toLowerCase())!.size === 1 || entryNames(entry).includes(name)).sort((a, b) => b.length - a.length);
    return { id: entry.id, names, pattern: names.map(escape).join("|"), matchCase: true };
  });
  // Whether a character is "she" or "he" is only read off the prose, from paragraphs that name nobody else.
  const seen = new Map(cast.map((person) => [person.id, { she: 0, he: 0, they: 0 }]));
  for (const id of manuscriptOrder(project)) {
    for (const text of blockTexts(texts[id] ?? "")) {
      const narration = outside(text);
      const there = cast.filter((person) => finder(person).test(narration));
      if (there.length !== 1) continue;
      const count = seen.get(there[0].id)!;
      count.she += narration.match(/\b(?:she|her|hers|herself)\b/gi)?.length ?? 0;
      count.he += narration.match(/\b(?:he|him|his|himself)\b/gi)?.length ?? 0;
    }
  }
  return cast.map((person) => {
    const { she, he } = seen.get(person.id)!;
    const gender: Gender | undefined = she > he * 2 ? "she" : he > she * 2 ? "he" : undefined;
    return gender ? { ...person, gender } : person;
  });
}

const finder = (person: Person) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${person.pattern})(?![\\p{L}\\p{N}])`, "u");

/** Where a paragraph's quotations are. One left open runs to the end: the speech goes on in the next paragraph. */
export function quotesIn(text: string): { from: number; to: number; open: boolean }[] {
  const quotes: { from: number; to: number; open: boolean }[] = [];
  let from = -1;
  for (let at = 0; at < text.length; at += 1) {
    const mark = text[at];
    if (from < 0 && (mark === "“" || mark === '"')) from = at;
    else if (from >= 0 && (mark === "”" || mark === '"')) {
      quotes.push({ from, to: at + 1, open: false });
      from = -1;
    }
  }
  if (from >= 0) quotes.push({ from, to: text.length, open: true });
  return quotes;
}

const outside = (text: string) => quotesIn(text).reduceRight((rest, { from, to }) => `${rest.slice(0, from)} ${rest.slice(to)}`, text);

type Tag = { who?: string; pronoun?: Gender | "I" };

/** Whose words the narration beside a quotation says they are. */
function tagIn(narration: string, cast: Cast, after: boolean): Tag | null {
  // Only the sentence that touches the quotation.
  const near = after ? (/^[^.!?]*[.!?]?/.exec(narration)?.[0] ?? "") : (/[^.!?]*$/.exec(narration)?.[0] ?? "");
  if (!near.trim()) return null;
  let best: { at: number; tag: Tag } | null = null;
  const look = (name: string, tag: Tag) => {
    for (const pattern of [`(?<![\\p{L}\\p{N}])(?:${VERBS})\\s+(?:${name})(?![\\p{L}\\p{N}])`, `(?<![\\p{L}\\p{N}])(?:${name})${BETWEEN}\\s+(?:${VERBS})(?![\\p{L}\\p{N}])`]) {
      const match = new RegExp(pattern, "u").exec(near);
      if (match && (!best || match.index < best.at)) best = { at: match.index, tag };
    }
  };
  for (const person of cast) look(person.pattern, { who: person.id });
  look("[Ss]he", { pronoun: "she" });
  look("[Hh]e", { pronoun: "he" });
  look("[Tt]hey", { pronoun: "they" });
  look("I", { pronoun: "I" });
  return (best as { at: number; tag: Tag } | null)?.tag ?? null;
}

/** Who a paragraph's narration is about: the one whose name begins a sentence of it. */
function actorIn(narration: string, cast: Cast): string | null {
  let best: { at: number; id: string } | null = null;
  for (const person of cast) {
    const match = new RegExp(`(?:^|[.!?]["”’]?\\s+)\\s*(?:${person.pattern})(?![\\p{L}\\p{N}]|[’']s\\b)`, "u").exec(narration);
    if (match && (!best || match.index < best.at)) best = { at: match.index, id: person.id };
  }
  return best?.id ?? null;
}

/** A word in quotation marks for its own sake, not said by anyone. */
const isSaid = (inner: string, whole: string, open: boolean) => open || !outside(whole).trim() || /[.,!?…—–-]["'’]?$/.test(bareText(inner).trim()) || inner.trim().split(/\s+/).length > 6;

export type SceneHint = { pov?: string; cast: string[] };

export function speechesIn(prose: string, cast: Cast, scenes: SceneHint[] = []): Speech[] {
  const speeches: Speech[] = [];
  let scene = 0;
  /** Those who have spoken in this talk, the latest last, and everyone named lately. */
  let talk: string[] = [];
  let named: string[] = [];
  let running: { who: string | null; sure: boolean } | null = null;
  let quiet = 0;
  const note = (id: string | null) => {
    if (id) named = [...named.filter((other) => other !== id), id];
  };
  blockTexts(prose).forEach((text, block) => {
    if (!text.trim()) {
      scene += 1;
      [talk, named, running, quiet] = [[], [], null, 0];
      return;
    }
    const quotes = quotesIn(text);
    const said = quotes.filter(({ from, to, open }) => {
      const beside = tagIn(text.slice(to), cast, true) ?? tagIn(text.slice(0, from), cast, false);
      return !!beside || isSaid(text.slice(from + 1, open ? to : to - 1), text, open);
    });
    const narration = outside(text);
    if (!said.length) {
      for (const person of cast) if (finder(person).test(narration)) note(person.id);
      running = null;
      // A long stretch without a word ends the talk.
      if ((quiet += 1) > 3) talk = [];
      return;
    }
    quiet = 0;
    const hint = scenes[scene];
    const last = talk.at(-1) ?? null;
    const ofGender = (gender: Gender) => [...new Set([...talk, ...named])].filter((id) => cast.find((person) => person.id === id)?.gender === gender).sort((a, b) => named.indexOf(a) - named.indexOf(b));
    const settle = (tag: Tag | null): { who: string; sure: boolean } | null => {
      if (!tag) return null;
      if (tag.who) return { who: tag.who, sure: true };
      if (tag.pronoun === "I") return hint?.pov ? { who: hint.pov, sure: true } : null;
      const fits = ofGender(tag.pronoun as Gender);
      if (!fits.length) return null;
      // "She said" again and again is one person, unless two of them are talking by turns.
      const others = fits.filter((id) => id !== last);
      return { who: fits.length > 1 && talk.includes(others.at(-1)!) ? others.at(-1)! : fits.at(-1)!, sure: fits.length === 1 };
    };
    const own = said.map(({ from, to }) => {
      const next = quotes.find((quote) => quote.from >= to)?.from ?? text.length;
      const before = [...quotes].reverse().find((quote) => quote.to <= from)?.to ?? 0;
      return settle(tagIn(text.slice(to, next), cast, true)) ?? settle(tagIn(text.slice(before, from), cast, false));
    });
    // One paragraph is one person's, so a tag on any part of it speaks for the rest.
    let paragraph = own.find((item) => item?.sure) ?? own.find(Boolean) ?? null as { who: string | null; sure: boolean } | null;
    if (!paragraph && running && /^\s*[“"]/.test(text)) paragraph = running;
    const actor = actorIn(narration, cast);
    if (!paragraph && actor) paragraph = { who: actor, sure: false };
    // “The bridge is out.” She hung her coat by the stove.
    const pronoun = /(?:^|[.!?]\s+)\s*(She|He)\s/.exec(narration)?.[1].toLowerCase() as Gender | undefined;
    if (!paragraph && pronoun) {
      const found = settle({ pronoun });
      if (found) paragraph = { who: found.who, sure: false };
    }
    if (!paragraph) {
      const pair = [...new Set([...talk].reverse())];
      const there = (hint?.cast ?? []).filter((id) => id !== last);
      // Turn and turn about; or whoever the prose named last; or the only other one there.
      const other = pair[1] ?? (last ? [...named].reverse().find((id) => id !== last) : named.length === 1 ? named[0] : undefined) ?? (last && there.length === 1 ? there[0] : undefined);
      if (other) paragraph = { who: other, sure: false };
    }
    said.forEach(({ from, to }, index) => {
      const found = own[index] ?? paragraph;
      speeches.push({ block, from, to, who: found?.who ?? null, sure: found?.sure ?? false });
    });
    const speaker = speeches.at(-1)!.who;
    if (speaker && speaker !== talk.at(-1)) talk = [...talk, speaker].slice(-6);
    for (const person of cast) if (finder(person).test(narration)) note(person.id);
    // Whoever is spoken to by name is likely to answer.
    for (const person of cast) if (person.id !== speaker && said.some(({ from, to }) => new RegExp(`(?:^|[,.!?“"]\\s*)(?:${person.pattern})\\s*[,.!?”"]`, "u").test(text.slice(from, to)))) note(person.id);
    note(speaker);
    running = said.at(-1)!.open ? { who: speaker, sure: speeches.at(-1)!.sure } : null;
  });
  return speeches;
}

/** Enough of a speech to know it by, after the words around it change. */
const opening = (text: string) => text.replace(/[“”"]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);

/** In a screenplay the name is over the words, so there is nothing to guess. */
function scriptSpeeches(project: Project, prose: string): Speech[] {
  const { lines } = parseFountain(prose);
  const texts = paperTexts(project, prose);
  let who: string | null = null;
  return lines.flatMap((line, block): Speech[] => {
    if (line.type === "character") who = speakerEntry(project, speakerOf(line.text))?.id ?? null;
    return line.type === "dialogue" ? [{ block, from: 0, to: texts[block].length, who, sure: true }] : [];
  });
}

/** Who in the Story Bible a screenplay means by "MARA": her whole name, another of her names, or a part no one else has. */
export function speakerEntry(project: Project, speaker: string): Entry | undefined {
  const name = speaker.toUpperCase();
  if (!name) return undefined;
  const people = bible(project).entries.filter((entry) => entry.kind === "character");
  const named = people.find((entry) => entryNames(entry).some((other) => other.toUpperCase() === name));
  if (named) return named;
  const partly = people.filter((entry) => entryNames(entry).some((other) => other.toUpperCase().split(/\s+/).includes(name)));
  return partly.length === 1 ? partly[0] : undefined;
}

/** A chapter's speeches, with the writer's own corrections. */
export function chapterSpeeches(project: Project, chapterId: string, prose: string, cast: Cast): Speech[] {
  if (project.kind === "screenplay") return scriptSpeeches(project, prose);
  const beats = project.chapters.find((chapter) => chapter.id === chapterId)?.beats ?? [];
  const found = speechesIn(prose, cast, beats.map((beat) => ({ pov: beat.scene?.pov, cast: [...new Set([...(beat.scene?.pov ? [beat.scene.pov] : []), ...(beat.scene?.cast ?? [])])] })));
  const fixes = (project.tableRead?.fixes ?? []).filter((fix) => fix.chapterId === chapterId);
  if (!fixes.length) return found;
  const blocks = blockTexts(prose);
  const seen = new Map<string, number>();
  return found.map((speech) => {
    const text = opening(blocks[speech.block].slice(speech.from, speech.to));
    const nth = seen.get(text) ?? 0;
    seen.set(text, nth + 1);
    const fix = fixes.find((item) => item.text === text && item.nth === nth);
    return fix ? { ...speech, who: fix.who || null, sure: true } : speech;
  });
}

export const tableRead = (project: Project): TableRead => project.tableRead ?? { voices: {} };

/** The writer says whose a speech is: a character, or "" for the narrator. */
export function fixSpeech(project: Project, chapterId: string, prose: string, speeches: Speech[], index: number, who: string): Project {
  const blocks = blockTexts(prose);
  const textOf = (speech: Speech) => opening(blocks[speech.block].slice(speech.from, speech.to));
  const text = textOf(speeches[index]);
  const nth = speeches.slice(0, index).filter((speech) => textOf(speech) === text).length;
  const read = tableRead(project);
  return { ...project, tableRead: { ...read, fixes: [...(read.fixes ?? []).filter((fix) => !(fix.chapterId === chapterId && fix.text === text && fix.nth === nth)), { chapterId, text, nth, who }] } };
}

export function setVoice(project: Project, id: string, voice: string | undefined): Project {
  const read = tableRead(project);
  const { [id]: _old, ...voices } = read.voices;
  return { ...project, tableRead: { ...read, voices: voice ? { ...voices, [id]: voice } : voices } };
}

export function parseTableRead(value: unknown, chapterIds: Set<string>): TableRead | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as { on?: unknown; voices?: unknown; fixes?: unknown };
  const voices = Object.fromEntries(Object.entries((raw.voices && typeof raw.voices === "object" ? raw.voices : {}) as Record<string, unknown>).filter((item): item is [string, string] => typeof item[1] === "string"));
  const fixes = (Array.isArray(raw.fixes) ? (raw.fixes as SpeechFix[]) : []).filter((fix) => fix && typeof fix.text === "string" && typeof fix.who === "string" && typeof fix.nth === "number" && chapterIds.has(fix.chapterId));
  return { ...(raw.on === true ? { on: true } : {}), voices, ...(fixes.length ? { fixes } : {}) };
}
