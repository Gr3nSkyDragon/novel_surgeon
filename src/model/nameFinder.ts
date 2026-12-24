import { SPEECH_VERBS, STOP_WORDS } from "../analysis/lexicon";
import { speechSpans } from "../analysis/filters";
import type { EntryKind } from "./bible";
import type { BookText } from "./bibleMentions";

/**
 * The people and places a manuscript names, worked out from the prose alone:
 * which capitals are names, which names are one person ("Mara", "Mara Holt",
 * "Miss Holt"), and whether each is someone or somewhere. Nothing is looked up
 * and nothing leaves the computer, so every answer is a guess with a reason,
 * for the writer to keep or drop.
 */

export type FoundName = {
  name: string;
  /** The other ways the book names them. */
  aliases: string[];
  kind: EntryKind;
  count: number;
  /** Chapters it is named in. */
  chapters: number;
  /** Sure enough to be ticked to begin with. */
  sure: boolean;
  /** Also an ordinary word ("Rose"), so only a capital means the name. */
  matchCase: boolean;
  /** Where it first comes up, for showing in context. */
  first: { chapterId: string; text: string; at: number; length: number };
};

const words = (text: string) => new Set(text.split(/\s+/).filter(Boolean));

/** Dropped from a full name's front: "Mr. Sherlock Holmes" is Sherlock Holmes. */
const PLAIN_TITLES = words("Mr Mrs Ms Miss Mister Messrs Master Mx Madam Madame Monsieur Mme Mlle Mistress");
const TITLES = new Set([
  ...PLAIN_TITLES,
  ...words(`Cap'n Dr Doctor Prof Professor Sir Lady Lord Dame Captain Capt Colonel Col Major Maj General Gen Lieutenant Lt Sergeant Sgt Corporal Private Admiral
    Commander Inspector Detective Officer Sheriff Deputy Judge Justice Father Mother Brother Sister Reverend Rev Pastor Aunt Auntie Uncle Cousin Grandma Grandpa
    King Queen Prince Princess Duke Duchess Count Countess Earl Baron Baroness Emperor Empress President Senator Governor Mayor Squire Nurse Old Young Big Little Saint`),
]);
/** Capitalized without being anybody's name. */
const NOT_NAMES = words(`monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december
  christmas easter halloween thanksgiving god lord heaven hell jesus christ bible oh ah well yes no okay ok hello hey hi goodbye please thanks thank sir madam ma'am mister miss mrs mr ms
  mom mum dad daddy mama papa mommy mummy mother father grandma grandpa granny aunt uncle brother sister english french german spanish italian russian american british irish scottish
  welsh dutch chinese japanese indian latin greek roman european african asian mexican canadian australian christian catholic jewish muslim north south east west tv phd chapter part book
  prologue epilogue i'm i'll i've i'd ii iii iv vi vii viii ix internet black white dear poor eh hm hmm aye nay ha hush hurrah ugh huh um god's`);
const PLACE_WORDS = words(`Street Road Avenue Lane Drive Square Place Court Row Terrace Boulevard Highway Bridge House Hall Manor Castle Tower Palace Cottage Lodge Villa Mansion Estate Ranch Mill Farm Inn Hotel Tavern Pub Bar
  Cafe Café Park Garden Gardens Wood Woods Forest Moor River Lake Sea Ocean Bay Harbor Harbour Island Isle Islands Beach Coast Cape Point Hill Hills Mountain Mountains Mount Valley Creek
  Falls Field Fields Station Airport Port School Academy College University Hospital Church Cathedral Abbey Chapel Prison City Town Village County Kingdom Empire Desert Pass Gate Market`);
const GROUP_WORDS = words(`Guild Council Order Company Army Guard Legion Brotherhood Sisterhood Club Society Church Party Ministry Department Agency Bureau Corporation Corp Inc Committee Court Clan House
  Family League Alliance Union Police Navy Regiment Gang Crew Team Watch Tribe`);

const PEOPLE_DO = words(`was had did looked turned went came took gave got stood sat ran walked smiled nodded shook put held knew thought felt saw heard wanted seemed began kept left made found
  let set told spoke rose fell lay leaned stared glanced reached pulled pushed opened closed stopped started tried laughed frowned shrugged paused waited watched is has does looks turns goes comes
  takes says stands sits runs walks smiles nods shakes puts holds knows thinks feels sees hears wants would could might must will can may never always still only just himself herself`);

const CAPITAL = "\\p{Lu}[\\p{L}]*(?:[’'\\-]\\p{L}+)*";
const TITLE_DOT = "(?:Mrs?|Ms|Dr|St|Prof|Capt|Col|Maj|Gen|Lt|Sgt|Rev|Mme|Mlle|Messrs)\\.";
const WORD_OR_TITLE = `(?:${TITLE_DOT}|${CAPITAL})`;
/** Capitalized words in a row, with the little words that hold a name together ("Isle of Skye", "Anna de Vries"). */
const RUN = new RegExp(`(?<![\\p{L}\\p{N}’'])${WORD_OR_TITLE}(?:\\s+(?:(?:of|of the|de|de la|du|van|van der|von|del)\\s+)?${WORD_OR_TITLE})*`, "gu");
const ANY_WORD = /\p{L}+(?:[’'-]\p{L}+)*/gu;
/** What comes before a capital that the sentence asked for, so it proves nothing. */
export const OPENING = /(?:^|[.!?…:;]["”’')\]]*\s+|["“‘(\[—–]\s*|["”]\s+)$/u;

/** A word as it is looked up: no possessive, no dot, and one kind of apostrophe. */
const bare = (word: string) => word.replace(/[’']s?$/u, "").replace(/\.$/, "").replace(/’/g, "'");
export const isTitle = (word: string) => TITLES.has(bare(word));

type Use = { chapterId: string; text: string; at: number; length: number };
type Form = { words: string[]; uses: Use[] };

/** The capitals in the text that are names, by how they are written. */
function findForms(book: BookText): { forms: Map<string, Form>; lowers: Map<string, number> } {
  const mids = new Map<string, number>();
  const lowers = new Map<string, number>();
  const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
  // A line all in capitals is a heading or a shout, and says nothing about which words are names.
  const prose = book.filter(({ text }) => /\p{Ll}/u.test(text));
  for (const { text } of prose) {
    for (const match of text.matchAll(ANY_WORD)) {
      const word = bare(match[0]);
      if (/^\p{Ll}/u.test(word)) bump(lowers, word.toLowerCase());
      else if (!OPENING.test(text.slice(Math.max(0, match.index - 6), match.index))) bump(mids, word.toLowerCase());
    }
  }
  const nameWord = (word: string) => {
    const key = bare(word).toLowerCase();
    if (isTitle(word)) return true;
    if (key.length < 2 || STOP_WORDS.has(key) || NOT_NAMES.has(key) || /^\p{Lu}{4,}$/u.test(word)) return false;
    const mid = mids.get(key) ?? 0;
    const lower = lowers.get(key) ?? 0;
    return mid >= 1 && (lower <= mid * 0.15 || (mid >= 4 && lower <= mid));
  };
  const forms = new Map<string, Form>();
  for (const { chapterId, text } of prose) {
    for (const run of text.matchAll(RUN)) {
      const parts = [...run[0].matchAll(/\S+/g)].map((match) => ({ raw: match[0], at: run.index + match.index }));
      let group: typeof parts = [];
      const flush = () => {
        while (group.length && !/^\p{Lu}/u.test(group[group.length - 1].raw)) group.pop();
        while (group.length && !/^\p{Lu}/u.test(group[0].raw)) group.shift();
        if (group.length && group.length <= 6 && !group.every((part) => isTitle(part.raw))) {
          const last = group[group.length - 1];
          const clean = [...group.slice(0, -1).map((part) => part.raw), last.raw.replace(/[’']s?$/u, "")];
          const key = clean.map((word) => word.replace(/\.$/, "")).join(" ");
          const form = forms.get(key) ?? { words: clean.map((word) => word), uses: [] };
          form.uses.push({ chapterId, text, at: group[0].at, length: last.at + clean[clean.length - 1].length - group[0].at });
          forms.set(key, form);
        }
        group = [];
      };
      for (const part of parts) {
        const small = /^\p{Ll}/u.test(part.raw);
        // Part of a longer name, an everyday word counts ("Baskerville Hall", "East Egg"), if no sentence asked for its capital.
        const opens = part.at === run.index && OPENING.test(text.slice(Math.max(0, part.at - 6), part.at));
        const fits = small ? group.length > 0 : nameWord(part.raw) || (!opens && parts.length > 1 && !NOT_NAMES.has(bare(part.raw).toLowerCase().replace(/^(?:north|south|east|west|black|white|chapter|god|lord)$/, "")) && !/^\p{Lu}{4,}$/u.test(part.raw) && !STOP_WORDS.has(bare(part.raw).toLowerCase()) && !/^(?:I|God|Lord)(?:[’']|$)/.test(part.raw));
        if (!fits) flush();
        else {
          group.push(part);
          // "Mara's Harbor" is two names.
          if (/[’']s?$/u.test(part.raw)) flush();
        }
      }
      flush();
    }
  }
  return { forms, lowers };
}

type Shape = { key: string; form: Form; title: string | null; rest: string[]; placed: boolean };

function shapeOf(key: string, form: Form): Shape {
  let cut = 0;
  while (cut < form.words.length - 1 && isTitle(form.words[cut])) cut += 1;
  const rest = form.words.slice(cut);
  const end = rest[rest.length - 1];
  return { key, form, title: cut ? bare(form.words[0]) : null, rest, placed: form.words.length > 1 && (PLACE_WORDS.has(end) || GROUP_WORDS.has(end) || rest.includes("of") || /^(?:Mount|Lake|Cape|Port|Fort|New|St\.?|East|West|North|South)$/.test(form.words[0])) };
}

/** Puts the ways one person is named together. Two who share a surname stay two, and the surname alone goes to neither. */
function cluster(shapes: Shape[]): Shape[][] {
  const groups = new Map<string, Shape[]>();
  const put = (id: string, shape: Shape) => groups.set(id, [...(groups.get(id) ?? []), shape]);
  const people = shapes.filter((shape) => !shape.placed);
  for (const shape of shapes) if (shape.placed) put(`place:${shape.key}`, shape);
  const fulls = new Map<string, string[]>();
  for (const shape of people) if (shape.rest.length > 1) fulls.set(shape.rest.join(" "), shape.rest);
  // Two names side by side only once ("in London Lydia…") are not a full name when each is a name by itself.
  const alone = new Set(people.filter((shape) => shape.rest.length === 1 && !shape.title && shape.form.uses.length > 3).map((shape) => shape.rest[0]));
  const uses = (name: string) => people.filter((shape) => shape.rest.join(" ") === name).reduce((sum, shape) => sum + shape.form.uses.length, 0);
  const full = [...fulls.entries()].filter(([name, rest]) => uses(name) > 1 || !rest.every((word) => alone.has(word))).map(([name, rest]) => ({ name, rest, uses: uses(name) }));
  /** The one that is meant: the only one, or named far more than any other. */
  const clear = <T extends { uses: number }>(options: T[]): T | null => {
    const [first, second] = [...options].sort((a, b) => b.uses - a.uses);
    return first && (!second || first.uses >= second.uses * 4) ? first : null;
  };
  const honorifics = new Map<string, Map<string, number>>();
  for (const shape of people) {
    if (shape.rest.length !== 1 || !shape.title) continue;
    const said = honorifics.get(shape.rest[0]) ?? new Map<string, number>();
    honorifics.set(shape.rest[0], said.set(shape.title, (said.get(shape.title) ?? 0) + shape.form.uses.length));
  }
  const holder = (word: string): string | null => {
    const firsts = full.filter(({ rest }) => rest[0] === word);
    if (firsts.length) return clear(firsts)?.name ?? null;
    return clear(full.filter(({ rest }) => rest[rest.length - 1] === word || (rest.length > 2 && rest[1] === word)))?.name ?? null;
  };
  for (const shape of people) {
    if (shape.rest.length > 1) {
      put(shape.rest.join(" "), shape);
      continue;
    }
    const [word] = shape.rest;
    const owner = holder(word);
    const titles = [...(honorifics.get(word) ?? [])].map(([title, count]) => ({ title, uses: count }));
    // Mr. and Mrs. Holt are two people. "Holt" alone is whichever of them the book mostly means, if it is plain.
    if (titles.length > 1 && !full.some(({ name, rest }) => name === owner && rest[0] === word)) {
      const meant = shape.title ?? clear(titles)?.title;
      put(meant ? `${meant} ${word}` : `bare:${word}`, shape);
    } else put(owner ?? `bare:${word}`, shape);
  }
  return [...groups.values()];
}

/** Whether the uses of a name read like someone, somewhere, or something else. */
function kindOf(shapes: Shape[]): { kind: EntryKind; clear: boolean; weight: number } {
  let person = 0;
  let place = 0;
  let the = 0;
  let count = 0;
  for (const { form, title } of shapes) {
    for (const { text, at, length } of form.uses) {
      count += 1;
      const before = text.slice(Math.max(0, at - 24), at);
      const after = text.slice(at + length, at + length + 24);
      const next = /^\s+(\p{Ll}+)/u.exec(after)?.[1];
      const last = /(\p{L}+)[,]?\s+$/u.exec(before)?.[1]?.toLowerCase();
      if (title && title !== "Saint") person += 2;
      if (next && (SPEECH_VERBS.has(next) || PEOPLE_DO.has(next) || /[^e]ed$/.test(next))) person += 1;
      if (last && SPEECH_VERBS.has(last)) person += 1.5;
      if (/^,?\s+(?:who|whose|whom)\b/.test(after)) person += 2;
      // Spoken to: “Come here, Mara.”
      if (/,\s$/.test(before) && /^[.!?,]["”’]?/.test(after) && speechSpans(text).some(([from, to]) => at >= from && at < to)) person += 1;
      if (/\b(?:in|at|into|near|across|through|outside|throughout|around|reached|toward|towards|beyond)\s+(?:the\s+)?$/i.test(before)) place += 1;
      else if (/\b(?:to|from|left)\s+(?:the\s+)?$/i.test(before)) place += 0.5;
      if (/^,?\s+where\b/.test(after)) place += 2;
      if (/\b(?:the|a|an)\s+$/i.test(before)) the += 1;
    }
  }
  const end = shapes[0].rest[shapes[0].rest.length - 1];
  const start = bare(shapes[0].form.words[0]);
  const weight = Math.max(person, place) / count;
  if (shapes[0].placed && !(person > place * 2 && person / count > (PLACE_WORDS.has(end) ? 0.7 : 0.35))) {
    if (GROUP_WORDS.has(end) && !(PLACE_WORDS.has(end) && place >= person)) return { kind: "group", clear: true, weight };
    if (PLACE_WORDS.has(end) || /^(?:Mount|Lake|Cape|Port|Fort|New|St|East|West|North|South)$/.test(start) || place / count > 0.2) return { kind: "place", clear: PLACE_WORDS.has(end) || place / count > 0.2, weight };
  }
  if (the / count > 0.5) return { kind: /s$/.test(end) ? "group" : place / count > 0.4 ? "place" : "thing", clear: false, weight };
  if (person / count >= 0.12 && person >= place) return { kind: "character", clear: person >= 2, weight };
  if (place / count >= 0.2 && place > person) return { kind: "place", clear: place >= 2, weight };
  return { kind: person >= place ? "character" : "place", clear: false, weight };
}

const tidyName = (form: Form) => form.words.join(" ");

/** Everyone and everywhere the book names, most named first. */
export function findNames(book: BookText): FoundName[] {
  const { forms, lowers } = findForms(book);
  const size = book.reduce((sum, { text }) => sum + text.length, 0) / 5.7;
  const least = size < 15_000 ? 2 : 3;
  const place = new Map([...book].reverse().map(({ text }, index) => [text, -index]));
  const shapes = [...forms].map(([key, form]) => shapeOf(key, form));
  const singles = new Set(shapes.filter((shape) => shape.form.uses.length >= least).map((shape) => shape.rest[shape.rest.length - 1]));
  return cluster(shapes)
    // "The Holts" are the Holts already found.
    .filter((group) => !group.every(({ rest }) => rest.length === 1 && rest[0].endsWith("s") && singles.has(rest[0].slice(0, -1))))
    .flatMap((group): FoundName[] => {
      const uses = group.flatMap((shape) => shape.form.uses);
      if (uses.length < least) return [];
      const byUse = [...group].sort((a, b) => b.form.uses.length - a.form.uses.length);
      const longest = Math.max(...group.map((shape) => shape.rest.length));
      const best = longest > 1 ? byUse.find((shape) => shape.rest.length === longest)! : byUse[0];
      const plain = longest > 1 && best.title && PLAIN_TITLES.has(best.title);
      const name = plain ? best.rest.join(" ") : tidyName(best.form);
      const { kind, clear, weight } = kindOf(group);
      const others = [...new Set(byUse.map((shape) => (plain && shape.rest.length === longest ? shape.rest.join(" ") : tidyName(shape.form))))].filter((other) => other !== name);
      // A short form is found inside the longer ones, so those need no line of their own.
      const inside = (short: string, long: string) => short !== long && ` ${long} `.includes(` ${short} `);
      const aliases = others.filter((other) => !inside(name, other) && !others.some((short) => inside(short, other)));
      const single = [name, ...aliases].filter((item) => !/\s/.test(item));
      const everyday = single.some((item) => (lowers.get(item.toLowerCase()) ?? 0) > 0);
      const first = uses.reduce((a, b) => (place.get(b.text)! < place.get(a.text)! ? b : a));
      return [{ name, aliases, kind, count: uses.length, chapters: new Set(uses.map((use) => use.chapterId)).size, sure: clear && uses.length >= Math.max(least, Math.min(6, size / 12_000)) && !(everyday && (uses.length < 8 || weight < 0.2)), matchCase: everyday, first }];
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
