import { t } from "../i18n";
/**
 * A thesaurus that needs no connection, made from WordNet (see
 * scripts/build_thesaurus.mjs for the file). Words are found whatever form
 * they are in, and what is offered takes the same form: "walked" gives
 * "strolled", not "stroll".
 */
export type Part = "n" | "v" | "a" | "r";
export type Thesaurus = { senses: string[]; words: Map<string, string> };
export type SynonymGroup = {
  part: Part;
  meaning: string;
  /** Words that mean the same. */
  same: string[];
  /** Words for a particular kind of it ("stroll" and "march" for "walk"), or close to it. */
  near: string[];
};
export type Synonyms = { word: string; groups: SynonymGroup[] };

export const PART_NAMES: Record<Part, string> = { n: "noun", v: "verb", a: "adjective", r: "adverb" };

export function readThesaurus(text: string): Thesaurus {
  const [senses, words] = text.split("\n\n");
  return {
    senses: senses.split("\n"),
    words: new Map(words.split("\n").filter(Boolean).map((line) => line.split("\t") as [string, string])),
  };
}

/* ---------- The forms of a word ---------- */

/** Verbs whose past isn't "-ed": the verb, its past, and the form after "had" where that is another. */
const IRREGULAR = `arise arose arisen|awake awoke awoken|bear bore borne|beat beat beaten|become became become|begin began begun|bend bent|bet bet|bind bound|bite bit bitten|bleed bled|blow blew blown|break broke broken|breed bred|bring brought|build built|burst burst|buy bought|cast cast|catch caught|choose chose chosen|cling clung|come came come|cost cost|creep crept|cut cut|deal dealt|dig dug|do did done|draw drew drawn|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed|feel felt|fight fought|find found|flee fled|fling flung|fly flew flown|forsake forsook forsaken|forbid forbade forbidden|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got|give gave given|go went gone|grind ground|grow grew grown|hang hung|have had|hear heard|hide hid hidden|hit hit|hold held|hurt hurt|keep kept|kneel knelt|know knew known|lay laid|lead led|leap leapt|leave left|lend lent|let let|lie lay lain|light lit|lose lost|make made|mean meant|meet met|overcome overcame overcome|pay paid|put put|quit quit|read read|rend rent|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said|see saw seen|seek sought|sell sold|send sent|set set|shake shook shaken|shed shed|shine shone|shoot shot|show showed shown|shrink shrank shrunk|shut shut|sing sang sung|sink sank sunk|sit sat|slay slew slain|sleep slept|slide slid|sling slung|slink slunk|slit slit|speak spoke spoken|speed sped|spend spent|spin spun|spit spat|split split|spread spread|spring sprang sprung|stand stood|steal stole stolen|stick stuck|sting stung|stink stank stunk|stride strode stridden|strike struck|string strung|strive strove striven|swear swore sworn|sweep swept|swell swelled swollen|swim swam swum|swing swung|take took taken|teach taught|tear tore torn|tell told|think thought|throw threw thrown|thrust thrust|tread trod trodden|understand understood|undertake undertook undertaken|upset upset|wake woke woken|wear wore worn|weave wove woven|weep wept|win won|wind wound|withdraw withdrew withdrawn|withstand withstood|wring wrung|write wrote written`
  .split("|")
  .map((row) => row.split(" "))
  .map(([base, past, done = past]) => ({ base, past, done }));
const PLURALS: [string, string][] = [["man", "men"], ["woman", "women"], ["child", "children"], ["foot", "feet"], ["tooth", "teeth"], ["goose", "geese"], ["mouse", "mice"], ["person", "people"], ["life", "lives"], ["wife", "wives"], ["knife", "knives"], ["leaf", "leaves"], ["half", "halves"], ["wolf", "wolves"], ["shelf", "shelves"], ["thief", "thieves"], ["loaf", "loaves"], ["self", "selves"]];
const GRADES: Record<string, [string, "er" | "est"]> = { better: ["good", "er"], best: ["good", "est"], worse: ["bad", "er"], worst: ["bad", "est"] };
/** Two syllables, but the last is the one that is said, so its letter doubles: "admitted", though not "wandered". */
const LATE = /(?:mit|fer|cur|pel|bel|gin|get|got|cap|gret|bet|quip|cel)$/;

type Form = "base" | "s" | "past" | "done" | "ing" | "plural" | "er" | "est";
type Found = { word: string; part?: Part; form: Form };

const vowels = (word: string) => word.replace(/(?:[^laeiouy]es|[^t]ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g)?.length ?? 1;
const doubles = (word: string) => /[^aeiou][aeiou][bdgklmnprtvz]$/.test(word) && !/[aeiou]{2}.$/.test(word) && (vowels(word) === 1 || LATE.test(word));

function add(word: string, ending: "s" | "ed" | "ing" | "er" | "est"): string {
  if (ending === "s") return /(?:s|x|z|ch|sh)$/.test(word) ? t("{word}es", { word }) : /[^aeiou]y$/.test(word) ? t("{word}ies", { word: word.slice(0, -1) }) : /[^aeiou]o$/.test(word) ? t("{word}es", { word }) : `${word}s`;
  if (ending === "ing" && /ie$/.test(word)) return t("{word}ying", { word: word.slice(0, -2) });
  if (ending === "ing" && /[^eoy]e$/.test(word)) return t("{word}ing", { word: word.slice(0, -1) });
  if (ending !== "ing" && /e$/.test(word)) return word + ending.slice(1);
  if (ending !== "ing" && /[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}i${ending}`;
  if (/c$/.test(word)) return `${word}k${ending}`;
  return (doubles(word) ? word + word.slice(-1) : word) + ending;
}

/** What a word may be a form of. The word itself comes first. */
function basesOf(word: string, after: boolean): Found[] {
  const found: Found[] = [{ word, form: "base" }];
  for (const { base, past, done } of IRREGULAR) {
    if (word === past && word !== base) found.push({ word: base, part: "v", form: after && past === done ? "done" : "past" });
    else if (word === done && word !== base) found.push({ word: base, part: "v", form: "done" });
  }
  for (const [one, many] of PLURALS) if (word === many || (word.endsWith(many) && many.length > 3)) found.push({ word: word.slice(0, -many.length) + one, part: "n", form: "plural" });
  if (GRADES[word]) found.push({ word: GRADES[word][0], part: "a", form: GRADES[word][1] });
  const endings: [RegExp, "s" | "ed" | "ing" | "er" | "est", { part: Part; form: Form }[]][] = [
    [/s$/, "s", [{ part: "v", form: "s" }, { part: "n", form: "plural" }]],
    [/ed$/, "ed", [{ part: "v", form: after ? "done" : "past" }]],
    [/ing$/, "ing", [{ part: "v", form: "ing" }]],
    [/er$/, "er", [{ part: "a", form: "er" }]],
    [/est$/, "est", [{ part: "a", form: "est" }]],
  ];
  for (const [pattern, ending, forms] of endings) {
    if (!pattern.test(word)) continue;
    const stem = word.replace(pattern, "");
    // Whatever could be left, as long as adding the ending makes this word again.
    const stems = [stem, `${stem}e`, stem.replace(/e$/, ""), stem.slice(0, -1), stem.replace(/i$/, "y"), stem.replace(/ie$/, "y"), stem.replace(/y$/, "ie")];
    for (const base of new Set(stems)) if (base.length > 1 && add(base, ending) === word) for (const { part, form } of forms) found.push({ word: base, part, form });
  }
  return found;
}

/** Puts a word in a form: the verb of "walk out", the last word of "river bank". */
function shape(word: string, form: Form): string {
  if (form === "base") return word;
  const parts = word.split(" ");
  const change = (at: number, to: (one: string) => string) => parts.map((part, index) => (index === at ? to(part) : part)).join(" ");
  if (form === "plural") return change(parts.length - 1, (one) => PLURALS.find(([single]) => single === one)?.[1] ?? (/(?:[^f]fe|[aeo]lf)$/.test(one) ? one.replace(/fe?$/, "ves") : /[^s]s$/.test(one) ? one : /(?:[a-z]{2,}(?:man|woman))$/.test(one) ? one.replace(/man$/, "men") : add(one, "s")));
  if (form === "er" || form === "est") return parts.length === 1 && (vowels(word) === 1 || (vowels(word) === 2 && /[^aeiou]y$/.test(word))) ? add(word, form) : `${form === "er" ? "more" : "most"} ${word}`;
  if (form === "s") return change(0, (one) => (one === "have" ? "has" : add(one, "s")));
  if (form === "ing") return change(0, (one) => add(one, "ing"));
  return change(0, (one) => {
    const odd = IRREGULAR.find((verb) => one === verb.base || (one.length > verb.base.length + 1 && /^(?:be|over|under|out|re|un|up|with|fore|mis)$/.test(one.slice(0, -verb.base.length)) && one.endsWith(verb.base)));
    return odd ? one.slice(0, -odd.base.length) + odd[form === "done" ? "done" : "past"] : add(one, "ed");
  });
}

/** "Said" stays capital, and so does "SAID". */
function cased(word: string, like: string): string {
  if (like.length > 1 && like === like.toUpperCase() && like !== like.toLowerCase()) return word.toUpperCase();
  return /^\p{Lu}/u.test(like) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/** After these, "walked" is what was done, not what happened: "had walked", "was walked". */
const HELPERS = /\b(?:has|have|had|having|is|are|was|were|be|been|being|am|get|got|gets|\p{L}+['’](?:ve|d))(?:\s+(?:\p{L}+ly|not|never|just|already|always|only|also))*\s*$/iu;
const MOST_GROUPS = 8;
const MOST_NEAR = 40;

/** Other words for one, by meaning, the usual meanings first. `before` is what the sentence says up to it. */
export function synonymsOf(book: Thesaurus, asked: string, before = ""): Synonyms | null {
  const typed = asked.trim().replace(/\s+/g, " ").replace(/’/g, "'");
  const word = typed.toLowerCase();
  if (!word) return null;
  const groups: SynonymGroup[] = [];
  /** Only what a word is a kind of ("speak" for "whisper"): better than nothing, and worse than anything else. */
  const wider: SynonymGroup[] = [];
  const seen = new Set<number>();
  let known = "";
  const read = (index: number) => {
    const [part, meaning, words, narrow, alike, wide] = book.senses[index].split("\t");
    const list = (field: string) => (field ? field.split("|") : []);
    return { part: part as Part, meaning, words: list(words), near: [...list(narrow), ...list(alike)].map(Number), wide: list(wide).map(Number) };
  };
  const bases = basesOf(word, HELPERS.test(before));
  // "left" is "leave" more often than it is a side, so a form of a verb goes before the word as it stands.
  const forms = [...bases.slice(1).filter((base) => base.form === "past" || base.form === "done" || base.form === "ing"), bases[0], ...bases.slice(1).filter((base) => !["past", "done", "ing"].includes(base.form))];
  for (const { word: base, part, form } of forms) {
    const ids = book.words.get(base);
    if (!ids) continue;
    for (const index of ids.split("|").map(Number)) {
      if (seen.has(index)) continue;
      const sense = read(index);
      if (part && sense.part !== part) continue;
      seen.add(index);
      known ||= base;
      const taken = new Set([word, base]);
      const offer = (words: string[]) => words.filter((other) => !taken.has(other) && taken.add(other) && !(form === "er" && basesOf(other, false).some((one) => one.form === "er" && book.words.has(one.word)))).map((other) => cased(shape(other, form), typed));
      const same = offer(sense.words);
      const near = offer(sense.near.flatMap((other) => read(other).words.slice(0, 2))).slice(0, MOST_NEAR);
      if (!same.length && !near.length) {
        const wide = offer(sense.wide.flatMap((other) => read(other).words.slice(0, 2)));
        if (wide.length) wider.push({ part: sense.part, meaning: sense.meaning, same: [], near: wide });
      } else groups.push({ part: sense.part, meaning: sense.meaning, same, near });
    }
  }
  // A form of a verb that is hardly in the book itself still says what it was made of.
  const all = groups.length < 2 ? [...groups, ...wider] : groups;
  return all.length ? { word: known, groups: all.slice(0, MOST_GROUPS) } : null;
}
