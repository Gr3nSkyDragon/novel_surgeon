import { t } from "../i18n";
import { withoutNotes } from "../model/markdown";
import { ECHO_WINDOW, NAME_ECHO_WINDOW } from "./types";
import { findEmotions, mayTell } from "./emotions";
import { FILTER_KINDS, MAX_FILTER_EXAMPLES, isFilter, mayFilter, findFilters, speechSpans, type FilterHit, type FilterKind } from "./filters";
import {
  BE_FORMS,
  CRUTCH_LABELS,
  CRUTCH_WORDS,
  ED_NOT_PASSIVE,
  IRREGULAR_PARTICIPLES,
  LY_EXCEPTIONS,
  PLAIN_TAGS,
  SPEECH_VERBS,
  STOP_WORDS,
  fictionRate,
  type CrutchCategory,
} from "./lexicon";

/* ------------------------------------------------------------------ */
/* Public shapes (plain data so they cross the worker boundary)        */
/* ------------------------------------------------------------------ */

export type StatsChapterInput = { id: string; title: string; prose: string; tagId: string | null };

export type Example = { chapterId: string; text: string };

export type WordRow = {
  word: string;
  count: number;
  per1k: number;
  /** Count in each chapter, in manuscript order. */
  byChapter: number[];
};

export type UniqueWord = { word: string; chapter: number };

export type CrutchRow = WordRow & {
  category: CrutchCategory;
  norm: number;
  /** per1k / norm. Above ~1.5 is worth a look. */
  ratio: number;
};

export type FilterRow = WordRow & { kind: FilterKind; norm: number; ratio: number; /** The wordings found ("she saw"), to light up in the text. */ phrases: string[] };

export type FilterExample = { chapterId: string; verb: string; kind: FilterKind; text: string; from: number; to: number };

export type DistinctiveRow = WordRow & {
  /** How many times more often than in published fiction. */
  lift: number;
  /** The word's rate per million words in published fiction. */
  fictionPerMillion: number;
  /** False when the word is rarer than the whole frequency list: then the lift is a minimum. */
  listed: boolean;
};

export type PhraseRow = { phrase: string; count: number; examples: Example[] };

export type EchoRow = { word: string; count: number; examples: Example[] };

export type ChapterSummary = {
  id: string;
  title: string;
  tagId: string | null;
  words: number;
  sentences: number;
  avgSentence: number;
  dialoguePct: number;
  adverbsPer1k: number;
  passivePer1k: number;
  crutchPer1k: number;
  /** Filter words per 1,000 words of narration. */
  filtersPer1k: number;
  grade: number;
  readingEase: number;
};

export type BookStats = {
  chapters: ChapterSummary[];
  totals: {
    words: number;
    uniqueWords: number;
    sentences: number;
    paragraphs: number;
    characters: number;
    readingMinutes: number;
    avgSentence: number;
    avgWordLength: number;
    avgParagraph: number;
    syllablesPerWord: number;
    readingEase: number;
    grade: number;
    lexicalDiversity: number;
    dialoguePct: number;
    questions: number;
    exclamations: number;
  };
  topWords: WordRow[];
  topWordsAll: WordRow[];
  distinctive: DistinctiveRow[];
  /**
   * Words that show up exactly once in the whole book, A to Z, with the
   * chapter each is in (an index in manuscript order). Numbers are left out.
   */
  unique: { words: UniqueWord[]; vocabulary: number };
  names: WordRow[];
  crutch: CrutchRow[];
  crutchByCategory: { category: CrutchCategory; label: string; tip: string; count: number; per1k: number; norm: number; words: string[] }[];
  /** Filter words in the narration (see analysis/filters). Rates are per 1,000 words of narration. */
  filters: {
    count: number;
    narrationWords: number;
    per1k: number;
    words: FilterRow[];
    kinds: { kind: FilterKind; count: number; per1k: number }[];
    /** Where each one is, in order. Long books keep the first MAX_FILTER_EXAMPLES of each chapter. */
    examples: FilterExample[];
  };
  /** Feelings named in the narration (see analysis/emotions). Apart from the filter words, whose rate is compared with novels counted without these. */
  emotions: { count: number; per1k: number; words: FilterRow[]; examples: FilterExample[] };
  adverbs: { count: number; per1k: number; top: WordRow[] };
  passive: { count: number; per1k: number; examples: Example[] };
  phrases: PhraseRow[];
  starters: { word: string; count: number; share: number }[];
  starterRuns: { word: string; length: number; example: Example }[];
  /** Ordinary words repeated close together. Names are kept apart, with a much tighter window. */
  echoes: { count: number; top: EchoRow[]; names: { count: number; top: EchoRow[] } };
  rhythm: {
    histogram: { label: string; min: number; max: number; count: number }[];
    variety: number;
    shortest: number;
    longest: number;
    longSentences: Example[];
    flatRuns: Example[];
  };
  dialogue: {
    tags: number;
    plainShare: number;
    topTags: { word: string; count: number }[];
    adverbTags: Example[];
  };
};

/* ------------------------------------------------------------------ */
/* Per-chapter profile                                                 */
/* ------------------------------------------------------------------ */

type Sentence = { text: string; words: number; first: string; firstRaw: string };

type Profile = {
  words: number;
  characters: number;
  syllables: number;
  paragraphs: number;
  sentences: Sentence[];
  questions: number;
  exclamations: number;
  dialogueWords: number;
  counts: Map<string, number>;
  /** How often a word appeared capitalized away from the start of a sentence. */
  midCaps: Map<string, number>;
  /** How often a word appeared in lower case. */
  lowers: Map<string, number>;
  crutch: Map<string, number>;
  adverbs: Map<string, number>;
  passive: string[];
  filters: FilterHit[];
  emotions: FilterHit[];
  echoes: Map<string, string[]>;
  /** The same, where the repeat opens a sentence, so its capital does not say whether it is a name. */
  openingEchoes: Map<string, string[]>;
  /** Capitalized words repeated very close together; which of them are names is settled for the whole book. */
  capEchoes: Map<string, string[]>;
  tags: Map<string, number>;
  adverbTags: string[];
  lexicalTokens: string[];
};

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu;
const ABBREVIATIONS = /\b(Mr|Mrs|Ms|Dr|St|Jr|Sr|Prof|Capt|Lt|Col|Gen|Sgt|Mt|vs|etc|e\.g|i\.e)\./g;

function cleanProse(prose: string): string[] {
  return withoutNotes(prose)
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) =>
      paragraph
        .split("\n")
        .map((line) => line.replace(/^\s*[>|]\s?/, ""))
        .filter((line) => !/^\s*((\*\s*){3,}|(-\s*){3,}|#\s*|:::\s*\w*)\s*$/.test(line))
        .join(" ")
        .replace(/[*_`#]|\\(?=[\\*>|#:\u2022^[\]-])/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
}

function splitSentences(paragraph: string): string[] {
  const guarded = paragraph.replace(ABBREVIATIONS, "$1\u0007");
  const pieces = guarded.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)/g) ?? [guarded];
  return pieces.map((piece) => piece.replace(/\u0007/g, ".").trim()).filter((piece) => /[\p{L}\p{N}]/u.test(piece));
}

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/’/g, "'");
}

export function syllables(word: string): number {
  const lower = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!lower) return 0;
  if (lower.length <= 3) return 1;
  const trimmed = lower.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

function isAdverb(word: string): boolean {
  return word.length > 4 && word.endsWith("ly") && !LY_EXCEPTIONS.has(word);
}

function excerptAround(text: string, start: number, end: number, radius = 48): string {
  const from = Math.max(0, start - radius);
  const to = Math.min(text.length, end + radius);
  return `${from > 0 ? "…" : ""}${text.slice(from, to).trim()}${to < text.length ? "…" : ""}`;
}

function bump(map: Map<string, number>, key: string, by = 1): void {
  map.set(key, (map.get(key) ?? 0) + by);
}

const crutchPhrases = Object.keys(CRUTCH_WORDS).filter((key) => key.includes(" "));
const crutchSingles = new Set(Object.keys(CRUTCH_WORDS).filter((key) => !key.includes(" ")));
/** "mara's" and "mara" are the same name. */
function nameKey(word: string): string {
  return word.replace(/'s$|'$/, "");
}

/** What there is to know about a word on its own. The same ones come up all through a book, so each is worked out once. */
type WordFacts = {
  word: string;
  syllables: number;
  lower: boolean;
  /** Capitalized, other than "I" and its contractions. */
  capital: boolean;
  stop: boolean;
  /** Worth noticing when it comes again soon after. */
  echoes: boolean;
  /** The name it would be, if it is one. */
  name: string | null;
  crutch: boolean;
  adverb: boolean;
  be: boolean;
  filter: boolean;
  emotion: boolean;
};

const knownWords = new Map<string, WordFacts>();

function factsOf(raw: string): WordFacts {
  const known = knownWords.get(raw);
  if (known) return known;
  const word = normalizeWord(raw);
  const stop = STOP_WORDS.has(word);
  const key = nameKey(word);
  const facts: WordFacts = {
    word,
    syllables: syllables(raw),
    lower: /^\p{Ll}/u.test(raw),
    capital: /^\p{Lu}/u.test(raw) && word !== "i" && !word.startsWith("i'"),
    stop,
    echoes: word.length >= 4 && !stop,
    name: key.length >= 2 && !STOP_WORDS.has(key) ? key : null,
    crutch: crutchSingles.has(word),
    adverb: isAdverb(word),
    be: BE_FORMS.has(word),
    filter: mayFilter(word),
    emotion: mayTell(word),
  };
  if (knownWords.size >= 50_000) knownWords.clear();
  knownWords.set(raw, facts);
  return facts;
}

/** Note an echo, keeping the first few examples. */
function addEcho(echoes: Map<string, string[]>, word: string, sentence: string, start: number, length: number): void {
  const list = echoes.get(word) ?? [];
  list.push(list.length < 4 ? excerptAround(sentence, start, start + length) : "");
  echoes.set(word, list);
}

export function profileChapter(prose: string): Profile {
  const profile: Profile = {
    words: 0,
    characters: 0,
    syllables: 0,
    paragraphs: 0,
    sentences: [],
    questions: 0,
    exclamations: 0,
    dialogueWords: 0,
    counts: new Map(),
    midCaps: new Map(),
    lowers: new Map(),
    crutch: new Map(),
    adverbs: new Map(),
    passive: [],
    filters: [],
    emotions: [],
    echoes: new Map(),
    openingEchoes: new Map(),
    capEchoes: new Map(),
    tags: new Map(),
    adverbTags: [],
    lexicalTokens: [],
  };
  const paragraphs = cleanProse(prose);
  profile.paragraphs = paragraphs.length;
  const recent = new Map<string, number>();
  const recentCaps = new Map<string, number>();
  let position = 0;

  for (const paragraph of paragraphs) {
    // Dialogue: words inside quotation marks.
    for (const quote of paragraph.matchAll(/[“"]([^”"]*)[”"]/g)) {
      profile.dialogueWords += (quote[1].match(WORD) ?? []).length;
    }
    // Most paragraphs have none of these words, and need no closer look.
    const told = paragraph.match(WORD)?.some((raw) => factsOf(raw).emotion) ? findEmotions(paragraph) : [];
    profile.emotions.push(...told);
    if (paragraph.match(WORD)?.some((raw) => factsOf(raw).filter)) {
      const words = [...paragraph.matchAll(WORD)].map((token) => ({ raw: token[0], word: factsOf(token[0]).word, at: token.index }));
      profile.filters.push(...findFilters(paragraph, words, speechSpans(paragraph), told.map((hit) => hit.span)));
    }
    // Dialogue tags just after a closing quote, or just before an opening one.
    for (const tag of paragraph.matchAll(
      /[”"][,.!?]?\s+(?:[\p{Lu}][\p{L}'’]*\s+|he\s+|she\s+|they\s+|i\s+|we\s+|you\s+)?([a-z]+)(?:\s+([a-z]+ly))?/giu,
    )) {
      const verb = tag[1].toLowerCase();
      if (!SPEECH_VERBS.has(verb)) continue;
      bump(profile.tags, verb);
      const adverb = tag[2]?.toLowerCase();
      if (adverb && isAdverb(adverb) && profile.adverbTags.length < 12) {
        profile.adverbTags.push(excerptAround(paragraph, tag.index ?? 0, (tag.index ?? 0) + tag[0].length, 30));
      }
    }
    for (const sentenceText of splitSentences(paragraph)) {
      const tokens = [...sentenceText.matchAll(WORD)];
      if (tokens.length === 0) continue;
      const facts = tokens.map((token) => factsOf(token[0]));
      const lowered = facts.map(({ word }) => word);
      profile.sentences.push({ text: sentenceText, words: tokens.length, first: lowered[0], firstRaw: tokens[0][0] });
      if (/\?["'”’)]*$/.test(sentenceText)) profile.questions += 1;
      if (/!["'”’)]*$/.test(sentenceText)) profile.exclamations += 1;

      tokens.forEach((token, index) => {
        const raw = token[0];
        const fact = facts[index];
        const { word, capital } = fact;
        profile.words += 1;
        profile.characters += raw.length;
        profile.syllables += fact.syllables;
        profile.lexicalTokens.push(word);
        bump(profile.counts, word);
        const start = token.index ?? 0;
        // A capital that no sentence or line of speech required: almost always a name.
        const named = capital && index > 0 && !/(?:["“'‘(\[]|[—–:…]\s*)$/.test(sentenceText.slice(0, start));
        if (named) bump(profile.midCaps, word);
        if (fact.lower) bump(profile.lowers, word);
        if (fact.crutch) bump(profile.crutch, word);
        if (fact.adverb) bump(profile.adverbs, word);

        // Echoes: the same content word again within a short window.
        if (fact.echoes && !named) {
          const last = recent.get(word);
          if (last !== undefined && position - last <= ECHO_WINDOW) addEcho(capital ? profile.openingEchoes : profile.echoes, word, sentenceText, start, raw.length);
          recent.set(word, position);
        }
        const key = fact.name;
        if (capital && key) {
          const last = recentCaps.get(key);
          if (last !== undefined && position - last <= NAME_ECHO_WINDOW) addEcho(profile.capEchoes, key, sentenceText, start, raw.length);
          recentCaps.set(key, position);
        }
        position += 1;

        // Passive voice: a form of "to be", maybe an adverb or "not", then a participle.
        if (fact.be) {
          let look = index + 1;
          if (lowered[look] === "not" || (lowered[look] && isAdverb(lowered[look]))) look += 1;
          const next = lowered[look];
          if (
            next &&
            ((next.endsWith("ed") && next.length > 4 && !ED_NOT_PASSIVE.has(next)) || IRREGULAR_PARTICIPLES.has(next)) &&
            profile.passive.length < 400
          ) {
            const end = tokens[look];
            profile.passive.push(
              excerptAround(sentenceText, token.index ?? 0, (end.index ?? 0) + end[0].length, 36),
            );
          }
        }
      });

      // Multi-word crutches.
      const joined = ` ${lowered.join(" ")} `;
      for (const phrase of crutchPhrases) {
        let from = joined.indexOf(` ${phrase} `);
        while (from >= 0) {
          bump(profile.crutch, phrase);
          from = joined.indexOf(` ${phrase} `, from + phrase.length + 1);
        }
      }
    }
  }
  return profile;
}

/** Every word of the book in order, as numbers, with where each chapter and sentence starts. */
type BookWords = { ids: Int32Array; words: string[]; /** How often each word comes up. */ counts: number[]; sentenceStarts: number[]; chapterStarts: number[] };

function bookWords(profiles: Profile[], counts: Map<string, number>): BookWords {
  const idOf = new Map<string, number>();
  for (const word of counts.keys()) idOf.set(word, idOf.size);
  const ids = new Int32Array(profiles.reduce((sum, profile) => sum + profile.lexicalTokens.length, 0));
  const sentenceStarts: number[] = [];
  const chapterStarts: number[] = [];
  let at = 0;
  for (const profile of profiles) {
    chapterStarts.push(at);
    let start = at;
    for (const sentence of profile.sentences) {
      sentenceStarts.push(start);
      start += sentence.words;
    }
    for (const word of profile.lexicalTokens) ids[at++] = idOf.get(word)!;
  }
  sentenceStarts.push(at);
  chapterStarts.push(at);
  return { ids, words: [...counts.keys()], counts: [...counts.values()], sentenceStarts, chapterStarts };
}

type Run = { phrase: string; count: number; /** Its first word in the book. */ at: number; sentence: number; size: number };

/**
 * Three- and four-word runs that come up at least `min` times and are not all
 * function words, in the order they first appear. A run can't be more common
 * than any part of it, so pairs are counted first, and longer runs only where
 * every part is common enough: nearly all runs in a book appear once.
 */
function commonRuns({ ids, words, counts, sentenceStarts }: BookWords, min: number): Run[] {
  const stop = words.map((word) => STOP_WORDS.has(word));
  // Each pass numbers the runs of its size that are common, for the next pass to build on.
  let shorter = new Int32Array(ids.length).fill(-1);
  for (let at = 0; at < ids.length; at += 1) if (counts[ids[at]] >= min) shorter[at] = ids[at];
  const found: Run[] = [];
  for (const size of [2, 3, 4]) {
    const seen = new Map<number, { number: number; count: number; at: number; sentence: number }>();
    const here: ({ number: number; count: number } | undefined)[] = new Array(ids.length);
    for (let sentence = 0; sentence + 1 < sentenceStarts.length; sentence += 1) {
      const end = sentenceStarts[sentence + 1] - size;
      for (let at = sentenceStarts[sentence]; at <= end; at += 1) {
        if (shorter[at] < 0 || shorter[at + 1] < 0) continue;
        // The run one word shorter, then the word that ends this one.
        const key = shorter[at] * words.length + ids[at + size - 1];
        let run = seen.get(key);
        if (!run) seen.set(key, (run = { number: seen.size, count: 0, at, sentence }));
        run.count += 1;
        here[at] = run;
      }
    }
    if (size > 2) {
      for (const { count, at, sentence } of seen.values()) {
        const run = ids.subarray(at, at + size);
        if (count >= min && !run.every((id) => stop[id])) found.push({ phrase: Array.from(run, (id) => words[id]).join(" "), count, at, sentence, size });
      }
    }
    const next = new Int32Array(ids.length).fill(-1);
    here.forEach((run, at) => {
      if (run && run.count >= min) next[at] = run.number;
    });
    shorter = next;
  }
  return found.sort((left, right) => left.sentence - right.sentence || left.size - right.size || left.at - right.at);
}

/** The words around the first place each of the first few chapters has a run. */
function runExamples(run: Run, { ids, chapterStarts }: BookWords, chapters: StatsChapterInput[], profiles: Profile[], limit = 3): Example[] {
  const wanted = ids.subarray(run.at, run.at + run.size);
  const examples: Example[] = [];
  for (let index = 0; index < profiles.length && examples.length < limit; index += 1) {
    let from = chapterStarts[index];
    search: for (const sentence of profiles[index].sentences) {
      for (let at = 0; at + run.size <= sentence.words; at += 1) {
        if (ids[from + at] !== wanted[0] || !wanted.every((id, step) => ids[from + at + step] === id)) continue;
        const tokens = [...sentence.text.matchAll(WORD)];
        const last = tokens[at + run.size - 1];
        examples.push({ chapterId: chapters[index].id, text: excerptAround(sentence.text, tokens[at].index, last.index + last[0].length, 40) });
        break search;
      }
      from += sentence.words;
    }
  }
  return examples;
}

/* ------------------------------------------------------------------ */
/* Book aggregation                                                    */
/* ------------------------------------------------------------------ */

/** Alphabetical order, with capitals and accents left aside. One collator for the whole list is many times faster than comparing strings by themselves. */
const sameLetters = new Intl.Collator(undefined, { sensitivity: "base" });

function per1k(count: number, words: number): number {
  return words > 0 ? (count / words) * 1000 : 0;
}

function round(value: number, places = 1): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function readability(words: number, sentences: number, syllableCount: number): { ease: number; grade: number } {
  if (words === 0 || sentences === 0) return { ease: 0, grade: 0 };
  const wordsPerSentence = words / sentences;
  const syllablesPerWord = syllableCount / words;
  return {
    ease: 206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord,
    grade: 0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59,
  };
}

/** Moving-average type/token ratio: lexical variety that does not shrink as the book grows. */
function mattr(tokens: Int32Array, vocabulary: number, window = 500): number {
  if (tokens.length === 0) return 0;
  if (tokens.length <= window) return new Set(tokens).size / tokens.length;
  const counts = new Int32Array(vocabulary);
  let unique = 0;
  for (let index = 0; index < window; index += 1) if (counts[tokens[index]]++ === 0) unique += 1;
  let total = unique / window;
  let samples = 1;
  for (let index = window; index < tokens.length; index += 1) {
    if (--counts[tokens[index - window]] === 0) unique -= 1;
    if (counts[tokens[index]]++ === 0) unique += 1;
    total += unique / window;
    samples += 1;
  }
  return total / samples;
}

/** How often published fiction uses a filter word, per 1,000 words. It counts dialogue too, so it runs a little high. */
export function filterNorm(verb: string): number {
  return fictionRate(verb === "appeared to" ? "appeared" : verb).perMillion / 1000;
}

/** Words outside quotation marks. */
function narration(profile: Profile): number {
  return Math.max(0, profile.words - profile.dialogueWords);
}

/** Hits counted under the word each is listed by. */
function tally(chapters: StatsChapterInput[], profiles: Profile[], narrationWords: number, from: "filters" | "emotions"): BookStats["emotions"] {
  const verbs = new Map<string, { kind: FilterKind; byChapter: number[]; phrases: Set<string> }>();
  const examples: FilterExample[] = [];
  profiles.forEach((profile, index) => {
    profile[from].forEach((hit, at) => {
      const entry = verbs.get(hit.verb) ?? { kind: hit.kind, byChapter: profiles.map(() => 0), phrases: new Set<string>() };
      entry.byChapter[index] += 1;
      entry.phrases.add(hit.phrase.toLowerCase());
      verbs.set(hit.verb, entry);
      if (at < MAX_FILTER_EXAMPLES) examples.push({ chapterId: chapters[index].id, verb: hit.verb, kind: hit.kind, text: hit.text, from: hit.from, to: hit.to });
    });
  });
  const total = (byChapter: number[]) => byChapter.reduce((sum, count) => sum + count, 0);
  const words: FilterRow[] = [...verbs]
    .map(([word, { kind, byChapter, phrases }]) => {
      const count = total(byChapter);
      const rate = per1k(count, narrationWords);
      const norm = filterNorm(word);
      return { word, count, per1k: round(rate, 2), byChapter, kind, norm: round(norm, 2), ratio: round(norm > 0 ? rate / norm : 0), phrases: [...phrases].slice(0, 400) };
    })
    .sort((left, right) => right.count - left.count || left.word.localeCompare(right.word));
  const count = words.reduce((sum, row) => sum + row.count, 0);
  return { count, per1k: round(per1k(count, narrationWords)), words, examples };
}

function filterStats(chapters: StatsChapterInput[], profiles: Profile[]): Pick<BookStats, "filters" | "emotions"> {
  const narrationWords = profiles.reduce((sum, profile) => sum + narration(profile), 0);
  const { words, ...filters } = tally(chapters, profiles, narrationWords, "filters");
  const kinds = (Object.keys(FILTER_KINDS) as FilterKind[])
    .filter((kind) => kind !== "emotion")
    .map((kind) => {
      const found = words.filter((row) => row.kind === kind).reduce((sum, row) => sum + row.count, 0);
      return { kind, count: found, per1k: round(per1k(found, narrationWords)) };
    });
  return { filters: { ...filters, narrationWords, words, kinds }, emotions: tally(chapters, profiles, narrationWords, "emotions") };
}

const HISTOGRAM = [
  { label: "1–5", min: 1, max: 5 },
  { label: "6–10", min: 6, max: 10 },
  { label: "11–15", min: 11, max: 15 },
  { label: "16–20", min: 16, max: 20 },
  { label: "21–30", min: 21, max: 30 },
  { label: "31–40", min: 31, max: 40 },
  { label: "41+", min: 41, max: Number.POSITIVE_INFINITY },
];

export function aggregate(chapters: StatsChapterInput[], profiles: Profile[]): BookStats {
  const totalWords = profiles.reduce((sum, profile) => sum + profile.words, 0);
  const counts = new Map<string, number>();
  const midCaps = new Map<string, number>();
  const lowers = new Map<string, number>();
  const crutch = new Map<string, number>();
  const adverbs = new Map<string, number>();
  const tags = new Map<string, number>();
  for (const profile of profiles) {
    for (const [word, count] of profile.counts) bump(counts, word, count);
    for (const [word, count] of profile.midCaps) bump(midCaps, word, count);
    for (const [word, count] of profile.lowers) bump(lowers, word, count);
    for (const [word, count] of profile.crutch) bump(crutch, word, count);
    for (const [word, count] of profile.adverbs) bump(adverbs, word, count);
    for (const [tag, count] of profile.tags) bump(tags, tag, count);
  }

  const byChapter = (word: string, source: (profile: Profile) => Map<string, number> = (profile) => profile.counts) =>
    profiles.map((profile) => source(profile).get(word) ?? 0);
  const row = (word: string, count: number, source?: (profile: Profile) => Map<string, number>): WordRow => ({
    word,
    count,
    per1k: round(per1k(count, totalWords), 2),
    byChapter: byChapter(word, source),
  });

  // A word is probably a name when it shows up capitalized mid-sentence and almost never in lower case.
  const isName = (word: string) => {
    const caps = midCaps.get(word) ?? 0;
    const total = counts.get(word) ?? 0;
    const lower = lowers.get(word) ?? 0;
    return caps >= 1 && total > 0 && lower / total <= 0.1 && !STOP_WORDS.has(word);
  };

  const sorted = [...counts.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const topWordsAll = sorted.slice(0, 30).map(([word, count]) => row(word, count));
  const topWords = sorted
    .filter(([word]) => !STOP_WORDS.has(word) && !/^\d+$/.test(word) && word.length > 1 && !isName(word))
    .slice(0, 30)
    .map(([word, count]) => row(word, count));
  const names = sorted
    .filter(([word, count]) => isName(word) && count >= 2)
    .slice(0, 12)
    .map(([word, count]) => ({ ...row(word, count), word: word.charAt(0).toUpperCase() + word.slice(1) }));

  const minCount = Math.max(3, Math.round(totalWords / 4000));
  const distinctive = sorted
    .filter(
      ([word, count]) =>
        count >= minCount && word.length > 3 && !STOP_WORDS.has(word) && !isName(word) && !/\d/.test(word) && !CRUTCH_WORDS[word] && !isFilter(word),
    )
    .map(([word, count]) => {
      const perMillion = (count / Math.max(1, totalWords)) * 1e6;
      const fiction = fictionRate(word);
      return { ...row(word, count), lift: round(perMillion / fiction.perMillion, 0), fictionPerMillion: fiction.perMillion, listed: fiction.listed };
    })
    .filter((item) => item.lift >= 4)
    // Favor words that are both unusual and frequent, not one-off rarities.
    .sort((left, right) => right.lift * Math.log2(right.count + 1) - left.lift * Math.log2(left.count + 1))
    .slice(0, 20);

  const unique: UniqueWord[] = sorted
    .filter(([word, count]) => count === 1 && !/^\d+$/.test(word))
    .map(([word]) => ({
      word: isName(word) ? word.charAt(0).toUpperCase() + word.slice(1) : word,
      chapter: profiles.findIndex((profile) => profile.counts.has(word)),
    }))
    .sort((left, right) => sameLetters.compare(left.word, right.word));

  const crutchRows: CrutchRow[] = [...crutch.entries()]
    .map(([word, count]) => {
      const meta = CRUTCH_WORDS[word];
      const rate = per1k(count, totalWords);
      return {
        ...row(word, count, (profile) => profile.crutch),
        category: meta.category,
        norm: meta.norm,
        ratio: round(meta.norm > 0 ? rate / meta.norm : 0, 1),
      };
    })
    .filter((item) => item.count >= 2)
    .sort((left, right) => right.ratio * Math.sqrt(right.count) - left.ratio * Math.sqrt(left.count))
    .slice(0, 24);

  const crutchByCategory = (Object.keys(CRUTCH_LABELS) as CrutchCategory[]).map((category) => {
    const entries = Object.entries(CRUTCH_WORDS).filter(([, meta]) => meta.category === category);
    const count = entries.reduce((sum, [word]) => sum + (crutch.get(word) ?? 0), 0);
    const norm = entries.reduce((sum, [, meta]) => sum + meta.norm, 0);
    return {
      category,
      label: CRUTCH_LABELS[category].label,
      tip: CRUTCH_LABELS[category].tip,
      count,
      per1k: round(per1k(count, totalWords), 2),
      norm: round(norm, 2),
      words: entries.map(([word]) => word).filter((word) => (crutch.get(word) ?? 0) > 0),
    };
  });

  const adverbTotal = [...adverbs.values()].reduce((sum, count) => sum + count, 0);
  const passiveExamples: Example[] = [];
  let passiveCount = 0;
  profiles.forEach((profile, index) => {
    passiveCount += profile.passive.length;
    for (const text of profile.passive.slice(0, 3)) {
      if (passiveExamples.length < 12) passiveExamples.push({ chapterId: chapters[index].id, text });
    }
  });

  const phraseMin = Math.max(3, Math.round(totalWords / 20000));
  const tokens = bookWords(profiles, counts);
  const phrases: PhraseRow[] = commonRuns(tokens, phraseMin)
    .sort((left, right) => right.count * right.size - left.count * left.size)
    .filter(({ phrase }, index, list) => !list.slice(0, index).some((other) => other.phrase.includes(phrase)))
    .slice(0, 15)
    .map((run) => ({ phrase: run.phrase, count: run.count, examples: runExamples(run, tokens, chapters, profiles) }));

  const allSentences = profiles.flatMap((profile, index) => profile.sentences.map((sentence) => ({ ...sentence, chapterId: chapters[index].id })));
  const sentenceCount = allSentences.length;
  const starterCounts = new Map<string, number>();
  for (const sentence of allSentences) bump(starterCounts, sentence.first);
  const starters = [...starterCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 10)
    .map(([word, count]) => ({ word, count, share: round((count / Math.max(1, sentenceCount)) * 100, 1) }));

  const starterRuns: BookStats["starterRuns"] = [];
  const flatRuns: Example[] = [];
  profiles.forEach((profile, index) => {
    const list = profile.sentences;
    let runStart = 0;
    for (let at = 1; at <= list.length; at += 1) {
      if (at < list.length && list[at].first === list[runStart].first) continue;
      const length = at - runStart;
      if (length >= 3 && starterRuns.length < 10) {
        starterRuns.push({
          word: list[runStart].firstRaw,
          length,
          example: { chapterId: chapters[index].id, text: list.slice(runStart, at).map((item) => item.text).join(" ").slice(0, 220) },
        });
      }
      runStart = at;
    }
    // Four or more sentences in a row within two words of each other read as monotone.
    let flatStart = 0;
    for (let at = 1; at <= list.length; at += 1) {
      const steady = at < list.length && Math.abs(list[at].words - list[flatStart].words) <= 2 && list[at].words >= 6;
      if (steady) continue;
      if (at - flatStart >= 4 && flatRuns.length < 6) {
        flatRuns.push({ chapterId: chapters[index].id, text: list.slice(flatStart, at).map((item) => item.text).join(" ").slice(0, 240) });
      }
      flatStart = at;
    }
  });
  starterRuns.sort((left, right) => right.length - left.length);

  const rankEchoes = (source: (profile: Profile) => Iterable<[string, string[]]>, limit: number) => {
    const totals = new Map<string, EchoRow>();
    profiles.forEach((profile, index) => {
      for (const [word, list] of source(profile)) {
        const entry = totals.get(word) ?? { word, count: 0, examples: [] };
        entry.count += list.length;
        for (const text of list) if (text && entry.examples.length < 3) entry.examples.push({ chapterId: chapters[index].id, text });
        totals.set(word, entry);
      }
    });
    const rows = [...totals.values()].sort((left, right) => right.count - left.count);
    return { count: rows.reduce((sum, entry) => sum + entry.count, 0), top: rows.slice(0, limit) };
  };
  const anyName = (word: string) => isName(word) || isName(nameKey(word)) || isName(`${nameKey(word)}'s`);
  // Names that are also words (Rose, Hunter): used as a name at least a few times, so a capital means the name.
  const doublesAsName = (word: string) => {
    const caps = midCaps.get(word) ?? 0;
    return caps >= 3 && caps / (counts.get(word) ?? 1) >= 0.05;
  };
  const wordEchoes = rankEchoes(
    (profile) => [
      ...[...profile.echoes].filter(([word]) => !anyName(word)),
      ...[...profile.openingEchoes].filter(([word]) => !anyName(word) && !doublesAsName(word)),
    ],
    12,
  );
  const nameEchoes = rankEchoes((profile) => [...profile.capEchoes].filter(([word]) => anyName(word) || doublesAsName(word)), 6);
  nameEchoes.top = nameEchoes.top.map((item) => ({ ...item, word: item.word.charAt(0).toUpperCase() + item.word.slice(1) }));

  const lengths = allSentences.map((sentence) => sentence.words);
  const mean = lengths.length ? lengths.reduce((sum, value) => sum + value, 0) / lengths.length : 0;
  const deviation = lengths.length
    ? Math.sqrt(lengths.reduce((sum, value) => sum + (value - mean) ** 2, 0) / lengths.length)
    : 0;
  const histogram = HISTOGRAM.map((bucket) => ({
    ...bucket,
    max: Number.isFinite(bucket.max) ? bucket.max : 9999,
    count: lengths.filter((value) => value >= bucket.min && value <= bucket.max).length,
  }));
  const longSentences = [...allSentences]
    .sort((left, right) => right.words - left.words)
    .filter((sentence) => sentence.words >= 35)
    .slice(0, 5)
    .map((sentence) => ({ chapterId: sentence.chapterId, text: t("{text} ({words} words)", { text: sentence.text, words: sentence.words }) }));

  const tagTotal = [...tags.values()].reduce((sum, count) => sum + count, 0);
  const plainTags = [...tags.entries()].filter(([word]) => PLAIN_TAGS.has(word)).reduce((sum, [, count]) => sum + count, 0);
  const adverbTags: Example[] = [];
  profiles.forEach((profile, index) => {
    for (const text of profile.adverbTags) if (adverbTags.length < 8) adverbTags.push({ chapterId: chapters[index].id, text });
  });

  const syllableTotal = profiles.reduce((sum, profile) => sum + profile.syllables, 0);
  const characterTotal = profiles.reduce((sum, profile) => sum + profile.characters, 0);
  const paragraphTotal = profiles.reduce((sum, profile) => sum + profile.paragraphs, 0);
  const dialogueTotal = profiles.reduce((sum, profile) => sum + profile.dialogueWords, 0);
  const bookReadability = readability(totalWords, sentenceCount, syllableTotal);

  const summaries: ChapterSummary[] = chapters.map((chapter, index) => {
    const profile = profiles[index];
    const chapterReadability = readability(profile.words, profile.sentences.length, profile.syllables);
    const crutchCount = [...profile.crutch.values()].reduce((sum, count) => sum + count, 0);
    const adverbCount = [...profile.adverbs.values()].reduce((sum, count) => sum + count, 0);
    return {
      id: chapter.id,
      title: chapter.title,
      tagId: chapter.tagId,
      words: profile.words,
      sentences: profile.sentences.length,
      avgSentence: round(profile.sentences.length ? profile.words / profile.sentences.length : 0),
      dialoguePct: round(profile.words ? (profile.dialogueWords / profile.words) * 100 : 0),
      adverbsPer1k: round(per1k(adverbCount, profile.words)),
      passivePer1k: round(per1k(profile.passive.length, profile.words)),
      crutchPer1k: round(per1k(crutchCount, profile.words)),
      filtersPer1k: round(per1k(profile.filters.length, narration(profile))),
      grade: round(Math.max(0, chapterReadability.grade)),
      readingEase: round(Math.max(0, Math.min(100, chapterReadability.ease))),
    };
  });

  return {
    chapters: summaries,
    totals: {
      words: totalWords,
      uniqueWords: counts.size,
      sentences: sentenceCount,
      paragraphs: paragraphTotal,
      characters: characterTotal,
      readingMinutes: Math.max(totalWords > 0 ? 1 : 0, Math.round(totalWords / 250)),
      avgSentence: round(mean),
      avgWordLength: round(totalWords ? characterTotal / totalWords : 0, 2),
      avgParagraph: round(paragraphTotal ? totalWords / paragraphTotal : 0),
      syllablesPerWord: round(totalWords ? syllableTotal / totalWords : 0, 2),
      readingEase: round(Math.max(0, Math.min(100, bookReadability.ease))),
      grade: round(Math.max(0, bookReadability.grade)),
      lexicalDiversity: round(mattr(tokens.ids, counts.size) * 100),
      dialoguePct: round(totalWords ? (dialogueTotal / totalWords) * 100 : 0),
      questions: profiles.reduce((sum, profile) => sum + profile.questions, 0),
      exclamations: profiles.reduce((sum, profile) => sum + profile.exclamations, 0),
    },
    topWords,
    topWordsAll,
    distinctive,
    unique: { words: unique, vocabulary: counts.size },
    names,
    crutch: crutchRows,
    crutchByCategory,
    ...filterStats(chapters, profiles),
    adverbs: {
      count: adverbTotal,
      per1k: round(per1k(adverbTotal, totalWords), 1),
      top: [...adverbs.entries()]
        .sort((left, right) => right[1] - left[1])
        .slice(0, 15)
        .map(([word, count]) => row(word, count, (profile) => profile.adverbs)),
    },
    passive: { count: passiveCount, per1k: round(per1k(passiveCount, totalWords), 1), examples: passiveExamples },
    phrases,
    starters,
    starterRuns: starterRuns.slice(0, 6),
    echoes: { ...wordEchoes, names: nameEchoes },
    rhythm: {
      histogram,
      variety: round(mean > 0 ? deviation / mean : 0, 2),
      shortest: lengths.length ? Math.min(...lengths) : 0,
      longest: lengths.length ? Math.max(...lengths) : 0,
      longSentences,
      flatRuns,
    },
    dialogue: {
      tags: tagTotal,
      plainShare: round(tagTotal ? (plainTags / tagTotal) * 100 : 0),
      topTags: [...tags.entries()]
        .sort((left, right) => right[1] - left[1])
        .slice(0, 8)
        .map(([word, count]) => ({ word, count })),
      adverbTags,
    },
  };
}

/** Profiles keyed by exact chapter text, so typing in one chapter re-profiles only that one. */
const profileCache = new Map<string, Profile>();

export function computeBookStats(chapters: StatsChapterInput[]): BookStats {
  const profiles = chapters.map((chapter) => {
    const hit = profileCache.get(chapter.prose);
    if (hit) return hit;
    const profile = profileChapter(chapter.prose);
    if (profileCache.size > 1000) {
      const oldest = profileCache.keys().next().value;
      if (oldest !== undefined) profileCache.delete(oldest);
    }
    profileCache.set(chapter.prose, profile);
    return profile;
  });
  return aggregate(chapters, profiles);
}
