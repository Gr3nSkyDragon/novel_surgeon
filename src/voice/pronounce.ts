import { fromIpa, isIpa } from "./ipa";
import { romanHeadings, spellNumbers } from "./numbers";

/**
 * Writes a sentence as the sounds Kokoro reads. A port to TypeScript of the
 * English half of misaki (github.com/hexgrad/misaki, Apache 2.0), the library
 * Kokoro was trained with: its dictionaries, its stress and ending rules. In
 * place of its grammar tagger, a few rules of thumb tell "to record" from
 * "a record". Words it has never seen go to the guesser.
 */
type Kind = "NOUN" | "VERB" | "ADJ" | "VBD" | "None" | "DT";
type Said = Partial<Record<Kind, string>> & { usual: string };
type Accent = "us" | "gb";
export type Respelling = { word: string; as: string };

const VOWELS = new Set("AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻɐ");
const LONG = new Set("AIOQWYʤʧ");
const TAPS = new Set("AIOWYiuæɑəɛɪɹʊʌ");
const MAIN = "ˈ";
const LESS = "ˌ";

const words = (list: string) => new Set(list.split(" "));
const POINTERS = words("a an the my your his her its our their this that these those no any some each every another either neither what which whose one two three four five six ten many few several both other such much more of");
const DOERS = words("to will would could should can can't cannot may might must shall do does did don't doesn't didn't won't wouldn't couldn't shouldn't i you we they he she it who let let's i'll you'll we'll they'll he'll she'll it'll i'd you'd we'd they'd he'd she'd please never always");
const LINKS = words("is was were are be been being am isn't wasn't weren't aren't it's that's he's she's they're we're you're i'm seemed seem seems looked felt feel grew became so very too quite more most rather");
const HAVES = words("have had has having i've you've we've they've hadn't haven't hasn't been was were is be being");
const BE = words("was were is are be been being am it's that's");
const OBJECTS = words("the a an my your his her its our their this that these those it him them me us up down off out");
const INTO = words("into in under down for off behind through back beneath at over from toward towards headfirst");

/** Common in fiction, but missing from the dictionaries, or said there the rarer way. */
const BETTER: Record<string, string> = { bowed: "bˈWd", bowing: "bˈWɪŋ", Ms: "mˈɪz", shh: "ʃ", psst: "pˈɪst", "there'll": "ðˈɛɹəl", "that'll": "ðˈæɾəl", "ain't": "ˈAnt" };
/** Names no rule of English would get right. */
const NAMES: Record<string, string> = { niamh: "nˈiv", siobhan: "ʃəvˈɔn", caoimhe: "kˈivə", saoirse: "sˈɜɹʃə", aoife: "ˈifə", eoin: "ˈOɪn", sinead: "ʃənˈAd", aisling: "ˈæʃlɪŋ", ciaran: "kˈɪɹən", oisin: "ˌOʃˈin", grainne: "ɡɹˈɔnjə", tadhg: "tˈIɡ", padraig: "pˈɔdɹɪɡ", eilidh: "ˈAli", hermione: "hˌɜɹmˈIəni", xanthe: "zˈænθi", rhys: "ɹˈis", llewellyn: "luˈɛlən", maeve: "mˈAv", isla: "ˈIlə", elias: "əlˈIəs", aiden: "ˈAdᵊn", eleanor: "ˈɛlənəɹ" };

export class Pronouncer {
  private checked = new Map<string, string>();
  private rest = new Map<string, string>();
  private own = new Map<string, string>();
  private accent: Accent;
  /** While listing the words it does not know: how often each comes up. */
  private strangers: Map<string, number> | null = null;
  private guess: (word: string) => string;

  constructor(accent: Accent, dictionary: string, guess: (word: string) => string) {
    this.accent = accent;
    this.guess = guess;
    const [checked, rest] = dictionary.split("\n\n");
    for (const [list, into] of [
      [checked, this.checked],
      [rest, this.rest],
    ] as const) {
      for (const line of list.split("\n")) {
        const tab = line.indexOf("\t");
        if (tab > 0) into.set(line.slice(0, tab), line.slice(tab + 1));
      }
    }
    for (const [word, said] of Object.entries(BETTER)) this.checked.set(word, said);
    for (const [word, said] of Object.entries(NAMES)) this.checked.set(word, accent === "us" ? said : said.replace(/ɜɹ/g, "ɜː").replace(/ɪɹ/g, "ɪəɹ").replace(/O/g, "Q").replace(/æ/g, "a").replace(/ɔ/g, "ɔː"));
  }

  /** How the writer wants certain words said, spelled the way they sound ("KEE-va") or in IPA ("/ˈkiːvə/"). */
  setOwn(list: Respelling[]): void {
    this.own = new Map(list.filter((item) => item.word.trim() && item.as.trim()).map((item) => [plain(item.word.trim()).toLowerCase(), item.as.trim()]));
  }

  /** Names and other words it would only be guessing at, the most used first. */
  unsure(text: string): string[] {
    const found = (this.strangers = new Map());
    this.sounds(text);
    this.strangers = null;
    return [...found].filter(([word]) => word.length > 2).sort((left, right) => right[1] - left[1]).map(([word]) => word);
  }

  sounds(text: string): string {
    const tokens = split(tidy(text));
    const out: string[] = new Array(tokens.length);
    // Backwards, since "the", "to" and "a" depend on the sound that comes next.
    let vowelNext: boolean | null = null;
    for (let index = tokens.length - 1; index >= 0; index -= 1) {
      const token = tokens[index];
      if (!token.word) {
        out[index] = token.text;
        if (/[;:,.!?—…]/.test(token.text)) vowelNext = null;
        continue;
      }
      const said = this.word(token.text, tokens, index, vowelNext);
      out[index] = said;
      const first = [...said].find((sound) => sound !== MAIN && sound !== LESS);
      if (first) vowelNext = VOWELS.has(first);
    }
    const joined = tokens.map((token, index) => out[index] + (token.space ? " " : "")).join("");
    return joined.replace(/ɾ/g, "T").replace(/ʔ/g, "t").replace(/\s+/g, " ").trim();
  }

  private word(text: string, tokens: Token[], index: number, vowelNext: boolean | null): string {
    const own = this.ownWord(text);
    if (own) return own;
    const lower = text.toLowerCase();
    const near = (step: number) => {
      let at = index + step;
      // Quotation marks do not get between words; other marks end the phrase.
      while (tokens[at] && !tokens[at].word && /^[“”]$/.test(tokens[at].text)) at += Math.sign(step);
      return tokens[at]?.word ? tokens[at].text.toLowerCase() : "";
    };
    const small = this.smallWord(text, lower, near, vowelNext);
    if (small) return small;
    const stress = text === lower ? null : text.length > 1 && text === text.toUpperCase() ? 2 : 0.5;
    const whole = this.known(text, stress, (said) => this.choose(lower, said, near, vowelNext));
    if (whole) return whole;
    if (/[-]/.test(text)) return this.compound(text.split("-").filter(Boolean).map((part) => this.word(part, [{ text: part, word: true, space: false }], 0, null)));
    return this.stranger(text);
  }

  private ownWord(text: string): string | null {
    if (this.own.size === 0) return null;
    const [, stem, ending] = /^(.+?)('s|s'|')?$/.exec(text)!;
    const as = this.own.get(text.toLowerCase()) ?? this.own.get(stem.toLowerCase());
    if (!as) return null;
    const said = as
      .split(/\s+/)
      .map((piece) => {
        if (isIpa(as)) return fromIpa(piece, this.accent);
        const parts = piece.split(/[-·]/).filter(Boolean);
        if (parts.length < 2) return this.known(piece.toLowerCase(), null) ?? this.guess(piece.toLowerCase());
        // "KEE-va": the part in capitals carries the weight, or the first if none is.
        const loud = Math.max(0, parts.findIndex((part) => part.length > 1 && part === part.toUpperCase()));
        return parts.map((part, at) => {
          const flat = (this.known(part.toLowerCase(), null) ?? this.guess(part.toLowerCase())).replace(/[ˈˌ]/g, "");
          return at === loud && [...flat].some((sound) => VOWELS.has(sound)) ? mark(flat, MAIN) : flat;
        }).join("");
      })
      .join(" ");
    return ending && !this.own.has(text.toLowerCase()) ? this.withS(said) : said;
  }

  /** The little words, which change with what is around them. */
  private smallWord(text: string, lower: string, near: (step: number) => string, vowelNext: boolean | null): string | null {
    switch (lower) {
      case "a":
        return "ɐ";
      case "an":
        return "ɐn";
      case "am":
        return vowelNext === null ? (this.accent === "us" ? "æm" : "am") : "ɐm";
      case "i":
        return `${LESS}I`;
      case "to":
        return vowelNext === null ? "tu" : vowelNext ? "tʊ" : "tə";
      case "in":
        return `${vowelNext === null ? MAIN : ""}ɪn`;
      case "the":
        return vowelNext ? "ði" : "ðə";
      case "that":
        return vowelNext === null || near(-1) === "" || BE.has(near(1)) ? "ðˈæt".replace("æ", this.accent === "us" ? "æ" : "a") : "ðæt".replace("æ", this.accent === "us" ? "æ" : "a");
      case "used": {
        if (near(1) !== "to") return null;
        // "It was used to kill" keeps its z; "she was used to it" and "he used to run" do not.
        const habit = !BE.has(near(-1)) || /^(it|this|that|the|his|her|my|your|our|their|being|such|\w+ing)$/.test(near(2));
        return habit ? "jˈust" : null;
      }
      default:
        return text.length === 1 && /[a-z]/i.test(text) ? (read(this.checked.get(text.toUpperCase()))?.usual ?? null) : null;
    }
  }

  /** Which way to say a word that has more than one. */
  private choose(word: string, said: Said, near: (step: number) => string, vowelNext: boolean | null): string {
    if (said.None && vowelNext === null) return said.None;
    const [before, after] = [near(-1), near(1)];
    const pointed = POINTERS.has(before) || /^[a-z]+'s$/.test(before);
    const verb = said.VERB ?? said.VBD;
    switch (word) {
      case "read":
      case "reread":
        if (after === "" && POINTERS.has(near(-2))) return said.usual;
        return pointed || before === "" || (DOERS.has(before) && !/^(i|you|we|they|he|she|it|who|.+'d)$/.test(before)) ? said.usual : (said.VBD ?? said.usual);
      case "wound":
        return !pointed && OBJECTS.has(after) && after !== "that" ? (verb ?? said.usual) : HAVES.has(before) && /^(up|tight|around|round)$/.test(after) ? (verb ?? said.usual) : said.usual;
      case "live":
        return pointed && !/^(who|that|which)$/.test(before) ? said.usual : (verb ?? said.usual);
      case "lives":
        return pointed || /^(past|whole|previous|private|entire|lost)$/.test(before) ? said.usual : (verb ?? said.usual);
      case "close":
        if (pointed && (after === "" || after === "of")) return said.NOUN ?? said.usual;
        if (LINKS.has(before) || pointed || /^(to|enough|by|behind|beside|together)$/.test(after)) return said.usual;
        return DOERS.has(before) || (OBJECTS.has(after) && before !== "") || /^(the|your|my|his|her)$/.test(after) ? (verb ?? said.usual) : said.usual;
      case "dove":
        return !pointed && (DOERS.has(before) || INTO.has(after)) ? (verb ?? said.usual) : said.usual;
      case "bow":
      case "bows":
        return /^(deep|low|slight|small|little|stiff|formal|mocking|polite|courtly)$/.test(before) ? (verb ?? said.usual) : pointed ? said.usual : DOERS.has(before) ? (verb ?? said.usual) : said.usual;
      case "learned":
      case "unlearned":
        return /^(a|the|most|very)$/.test(before) && after !== "" ? (said.ADJ ?? said.usual) : said.usual;
      // Their other sayings are so rare that they are nearly always wrong.
      case "minute":
      case "bass":
      case "crooked":
      case "ragged":
      case "jagged":
      case "dogged":
      case "closer":
      case "arsenic":
      case "curate":
        return said.usual;
    }
    const thing = said.NOUN ?? said.ADJ ?? (verb ? said.usual : undefined);
    const deed = said.VERB ?? (said.NOUN || said.ADJ ? said.usual : undefined);
    if (pointed) return (before === "more" || after === "" ? (said.NOUN ?? thing) : thing) ?? said.usual;
    if (DOERS.has(before)) return deed ?? said.usual;
    if (LINKS.has(before)) return said.ADJ ?? (verb ? said.usual : deed) ?? said.usual;
    if (HAVES.has(before) || (before === "" && OBJECTS.has(after))) return deed ?? said.usual;
    // "The old record", "could not object": look one word further back.
    const earlier = before && near(-2);
    if (earlier && !word.endsWith("s")) {
      if (DOERS.has(earlier) && /^(not|never|always|only|just|also|\w+ly)$/.test(before)) return deed ?? said.usual;
      if (POINTERS.has(earlier) && !OBJECTS.has(after)) return thing ?? said.usual;
    }
    return said.usual;
  }

  /** A word from the dictionary, or built from one that is there. */
  private known(text: string, stress: number | null, choose: (said: Said) => string = (said) => said.usual): string | null {
    const lower = text.toLowerCase();
    // As written first (Polish, Reading), then without its capital.
    for (const form of text === lower ? [text] : text === text.toUpperCase() && text.length > 1 ? [this.checked.has(text) && text.length > 1 && !this.checked.has(lower) ? text : lower, lower, capital(lower)] : [text, lower]) {
      const said = this.look(form, choose);
      if (said) return weigh(said, stress);
    }
    if (text === lower) {
      const said = this.look(capital(lower), choose);
      if (said) return said;
    }
    for (const build of [this.stemS, this.stemEd, this.stemIng]) {
      const said = build.call(this, lower, choose);
      if (said) return weigh(said, stress);
    }
    const bare = plain(text);
    return bare === text ? null : this.known(bare, stress, choose);
  }

  private look(word: string, choose: (said: Said) => string): string | null {
    const entry = read(this.checked.get(word) ?? this.rest.get(word));
    return entry ? choose(entry) : null;
  }

  private has(word: string): boolean {
    return word.length > 1 && (this.checked.has(word) || this.rest.has(word) || this.checked.has(capital(word)) || this.rest.has(capital(word)));
  }

  private stem(word: string, choose: (said: Said) => string): string | null {
    return this.look(word, choose) ?? this.look(capital(word), choose);
  }

  private stemS(word: string, choose: (said: Said) => string): string | null {
    if (word.length < 3 || !/s'?$/.test(word)) return null;
    const tries = word.endsWith("s'") ? [word.slice(0, -1), word.slice(0, -2)] : word.endsWith("ss") ? [] : word.endsWith("'s") ? [word.slice(0, -2)] : [word.slice(0, -1), word.length > 4 && /es$/.test(word) && !/ies$/.test(word) ? word.slice(0, -2) : "", word.length > 4 && word.endsWith("ies") ? `${word.slice(0, -3)}y` : ""];
    const from = tries.find((item) => item && this.has(item));
    if (!from) return null;
    const said = this.stem(from, choose);
    return said && (word.endsWith("s'") && from === tries[0] ? said : this.withS(said));
  }

  private withS(said: string): string {
    const last = said.at(-1)!;
    if ("ptkfθ".includes(last)) return `${said}s`;
    if ("szʃʒʧʤ".includes(last)) return `${said}${this.accent === "us" ? "ᵻ" : "ɪ"}z`;
    return `${said}z`;
  }

  private stemEd(word: string, choose: (said: Said) => string): string | null {
    if (word.length < 4 || !word.endsWith("d") || word.endsWith("dd")) return null;
    const twin = /([bdfgklmnprtvz])\1ed$/.test(word) ? word.slice(0, -3) : "";
    const from = [word.slice(0, -1).endsWith("e") ? word.slice(0, -1) : "", word.length > 4 && word.endsWith("ed") && !word.endsWith("eed") ? word.slice(0, -2) : "", twin, word.endsWith("ied") ? `${word.slice(0, -3)}y` : ""].find((item) => item && this.has(item));
    const said = from && this.stem(from, choose);
    return said ? this.withD(said) : null;
  }

  private withD(said: string): string {
    const last = said.at(-1)!;
    if ("pkfθʃsʧ".includes(last)) return `${said}t`;
    const extra = this.accent === "us" ? "ᵻ" : "ɪ";
    if (last === "d") return `${said}${extra}d`;
    if (last !== "t") return `${said}d`;
    return this.accent === "us" && TAPS.has(said.at(-2) ?? "") ? `${said.slice(0, -1)}ɾᵻd` : `${said}${extra}d`;
  }

  private stemIng(word: string, choose: (said: Said) => string): string | null {
    const full = word.endsWith("in'") ? `${word.slice(0, -1)}g` : word;
    if (full.length < 5 || !full.endsWith("ing")) return null;
    const ending = full === word ? "ɪŋ" : "ɪn";
    if (full !== word && this.has(full)) return this.stem(full, choose)!.replace(/ŋ$/, "n");
    const from = [full.length > 5 ? full.slice(0, -3) : "", `${full.slice(0, -3)}e`, full.length > 5 && /([bcdgklmnprstvxz])\1ing$/.test(full) ? full.slice(0, -4) : ""].find((item) => item && this.has(item));
    const said = from && this.stem(from, choose);
    if (!said) return null;
    return this.accent === "us" && said.endsWith("t") && TAPS.has(said.at(-2) ?? "") ? `${said.slice(0, -1)}ɾ${ending}` : said + ending;
  }

  /** Two or more words joined by hyphens: the lighter half gives way. */
  private compound(parts: string[]): string {
    const strong = parts.map((said, at) => ({ at, main: said.includes(MAIN), weight: [...said].reduce((sum, sound) => sum + (LONG.has(sound) ? 2 : 1), 0) }));
    if (parts.length > 1 && strong.filter((part) => part.main).length > Math.floor((parts.length + 1) / 2)) {
      strong.sort((left, right) => Number(left.main) - Number(right.main) || left.weight - right.weight || left.at - right.at);
      for (const { at } of strong.slice(0, Math.floor(parts.length / 2))) parts[at] = weigh(parts[at], -0.5);
    }
    return parts.join("");
  }

  /** A word that is in no dictionary. */
  private stranger(text: string): string {
    const ending = /^(.{2,})('s|s'|'d|'ll|'ve|'re|')$/.exec(text);
    if (ending) {
      const stem = this.known(ending[1], null) ?? this.stranger(ending[1]);
      const add: Record<string, (said: string) => string> = { "'s": (said) => this.withS(said), "s'": (said) => this.withS(said), "'d": (said) => this.withD(said), "'ll": (said) => `${said}ᵊl`, "'ve": (said) => `${said}ᵊv`, "'re": (said) => `${said}ɹ`, "'": (said) => said };
      return add[ending[2]](stem);
    }
    const letters = plain(text).replace(/[^A-Za-z']/g, "");
    if (!letters) return "";
    const shouted = letters.length > 1 && letters === letters.toUpperCase();
    if (shouted && (letters.length < 4 || !/[AEIOUY]/.test(letters))) return this.spell(letters);
    // "Hmmmm", "Nooooo", "Aaargh": the same word with fewer letters may be known.
    const calm = letters.replace(/(.)\1{2,}/gi, "$1$1");
    const short = calm !== letters && (this.known(calm, null) ?? this.known(letters.replace(/(.)\1{2,}/gi, "$1"), null));
    if (short) return short;
    const word = shouted ? capital(letters.toLowerCase()) : calm;
    if (this.strangers) {
      this.strangers.set(word, (this.strangers.get(word) ?? 0) + 1);
      return "ə";
    }
    const said = this.guess(word);
    if (said) return said;
    return this.spell(letters);
  }

  private spell(letters: string): string {
    const each = [...letters.toUpperCase()].flatMap((letter) => read(this.checked.get(letter))?.usual ?? []);
    const lighter = each.join("").replaceAll(MAIN, LESS);
    const last = lighter.lastIndexOf(LESS);
    return last < 0 ? lighter : lighter.slice(0, last) + MAIN + lighter.slice(last + 1);
  }
}

function read(entry: string | undefined): Said | null {
  if (!entry) return null;
  const [usual, ...others] = entry.split("|");
  return { usual, ...Object.fromEntries(others.map((other) => other.split("="))) };
}

/** Raise or lower a word's stress, the way misaki does. */
export function weigh(said: string, stress: number | null): string {
  if (stress === null) return said;
  const marked = said.includes(MAIN) || said.includes(LESS);
  if (stress < 0 || (stress === 0 && said.includes(MAIN))) return said.replaceAll(LESS, "").replaceAll(MAIN, LESS);
  if (!marked) return [...said].some((sound) => VOWELS.has(sound)) ? mark(said, stress > 1 ? MAIN : LESS) : said;
  if (stress >= 1 && !said.includes(MAIN)) return said.replaceAll(LESS, MAIN);
  return said;
}

/** Stress goes right before the vowel. */
function mark(said: string, stress: string): string {
  const at = [...said].findIndex((sound) => VOWELS.has(sound));
  const sounds = [...said];
  sounds.splice(at, 0, stress);
  return sounds.join("");
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const plain = (word: string) => word.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/ø/g, "o").replace(/ß/g, "ss").replace(/ð/g, "th").replace(/þ/g, "th").replace(/ł/g, "l");

const SHORT: Record<string, string> = { Mr: "Mister", Mrs: "Missus", Ms: "Ms", Dr: "Doctor", Prof: "Professor", Capt: "Captain", Lt: "Lieutenant", Sgt: "Sergeant", Col: "Colonel", Gen: "General", Rev: "Reverend", Jr: "Junior", Sr: "Senior", vs: "versus", etc: "et cetera" };

/** Numbers and abbreviations as words, and one kind of every mark. */
export function tidy(text: string): string {
  const spoken = text
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[«»„]/g, '"')
    .replace(/\u00ad/g, "")
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Capt|Lt|Sgt|Col|Gen|Rev|Jr|Sr|vs|etc)\b\.?/g, (_, short: string) => SHORT[short])
    .replace(/\bSt\. ?(?=\p{Lu})/gu, "Saint ")
    .replace(/(?<=\p{Ll} )St\b(?=\.|$)/gu, "Street")
    .replace(/\bNo\. ?(?=\d)/g, "number ")
    .replace(/\be\.g\./gi, "for example")
    .replace(/\bi\.e\./gi, "that is")
    .replace(/\b(\d{1,2}(?::\d\d)?) ?([ap])\.?m\b\.?/gi, (_, time: string, half: string) => `${time} ${half.toUpperCase()}-M`)
    // Initials (J. R. Moore, U.S.) are letters, not the ends of sentences.
    .replace(/\b(?:\p{Lu}\.){2,}/gu, (letters) => letters.slice(0, -1).split(".").join("-"))
    .replace(/\b(\p{Lu})\.(?=\s?\p{Lu})/gu, "$1")
    .replace(/&/g, " and ")
    .replace(/@/g, " at ");
  return spellNumbers(romanHeadings(spoken))
    .replace(/\.{2,}|(?:\. ){2,}\./g, "…")
    .replace(/\s*(?:-{2,}|[–—―]| - )\s*/g, "—")
    .replace(/(^|[\s(—])"(?=[\p{L}\p{N}'…])/gu, "$1“")
    .replace(/"/g, "”")
    .replace(/[*_~^|<>[\]{}\\#=]/g, " ")
    .replace(/[/]/g, " ");
}

type Token = { text: string; word: boolean; space: boolean };

/** Words (apostrophes and hyphens included) and marks. Single quotes around speech become double ones. */
function split(text: string): Token[] {
  const tokens: Token[] = [];
  const pattern = /('?[\p{L}\p{M}]+(?:['-][\p{L}\p{M}]+)*'?)|([“”;:,.!?—…()])|(\s+)|(.)/gu;
  let quoted = 0;
  const push = (token: string, word: boolean) => tokens.push({ text: token, word, space: false });
  for (const [, word, sign, space, other] of text.matchAll(pattern)) {
    if (other === "'" && quoted > 0) {
      push("”", false);
      quoted -= 1;
    } else if (space) {
      const last = tokens.at(-1);
      if (last) last.space = true;
    } else if (sign) push(sign, false);
    else if (word) {
      const opens = word.startsWith("'") && !/^'(em|tis|twas|til|cause|bout|round|neath|twould|twere|twill|n|cos)$/i.test(word.replace(/'$/, ""));
      const bare = opens ? word.slice(1) : word;
      if (opens) {
        push("“", false);
        quoted += 1;
      }
      // A closing quote, unless it stands for a letter (goin', the boys').
      const closes = bare.endsWith("'") && quoted > 0;
      push(closes ? bare.slice(0, -1) : bare, true);
      if (closes) {
        push("”", false);
        quoted -= 1;
      }
    }
  }
  return tokens;
}
