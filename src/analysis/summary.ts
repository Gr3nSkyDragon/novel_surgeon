import { storyChecks } from "../model/continuity";
import type { ColorTag, Project } from "../model/types";
import { MODERN, NOVELS, novelSpread, spreadSentence } from "./baselines";
import { MIN_BOOK_WORDS, MIN_CHAPTERS, STARTED_WORDS } from "./chapterLength";
import type { BookStats, ChapterSummary } from "./stats";
import { ECHO_WINDOW } from "./types";

/** What the Insights page and the Insights report both say about a book, so they never disagree. */

export function fmt(value: number, places = 1): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: places, minimumFractionDigits: 0 });
}

/** Flesch's own description bands for his Reading Ease score (Flesch, 1948). */
export function easeLabel(ease: number): string {
  if (ease >= 90) return "Very easy";
  if (ease >= 80) return "Easy";
  if (ease >= 70) return "Fairly easy";
  if (ease >= 60) return "Standard";
  if (ease >= 50) return "Fairly difficult";
  if (ease >= 30) return "Difficult";
  return "Very difficult";
}

export const FICTION_YEARS = `${MODERN.years[0]}–${MODERN.years[1]}`;
export const FICTION_NAME = `published fiction (${FICTION_YEARS})`;

export type InsightsTab = "overview" | "words" | "filters" | "style" | "rhythm" | "structure" | "balance" | "dialogue" | "continuity" | "notes" | "history";

/** A pattern worth a look. The text marks its key words with **two stars**. */
export type Callout = { key: string; text: string; detail: string; terms?: string[]; label?: string; tab?: InsightsTab };

/** The story's own loose ends, first among what is worth a look. The rest are on the Continuity tab. */
export function storyCallouts(project: Project, texts: Record<string, string>): Callout[] {
  const hidden = new Set(project.dismissedCallouts ?? []);
  return storyChecks(project, texts)
    .filter((check) => !hidden.has(check.key))
    .slice(0, 4)
    .map(({ key, text, detail }) => ({ key, text, detail, tab: "continuity" }));
}

export function buildCallouts(stats: BookStats, hidden: Set<string>): Callout[] {
  const list: Callout[] = [];
  for (const row of stats.crutch.filter((item) => item.ratio >= 2 && item.count >= 4).slice(0, 3)) {
    list.push({
      key: `crutch-${row.word}`,
      text: `**“${row.word}”** shows up ${row.count} times, about ${fmt(row.ratio)}× its rate in published fiction.`,
      detail: `${fmt(row.per1k, 2)} per 1,000 words here; novels published ${FICTION_YEARS} average ${fmt(row.norm, 2)} (Google Books Ngram).`,
      terms: [row.word],
      tab: "words",
    });
  }
  const filterSpread = novelSpread("filtersPer1k");
  const leading = stats.filters.words[0];
  if (filterSpread && leading && stats.filters.per1k > filterSpread.p75 && stats.totals.words >= 1000) {
    list.push({
      key: "filters",
      text: `Filter words, led by **“${leading.word}”**, turn up ${fmt(stats.filters.per1k)} times per 1,000 words of narration, more than in three in four sampled novels.`,
      detail: spreadSentence(filterSpread, " per 1,000"),
      terms: stats.filters.words.flatMap((row) => row.phrases),
      label: "filter words",
      tab: "filters",
    });
  }
  const unusual = stats.distinctive[0];
  if (unusual && unusual.count >= 5) {
    list.push({
      key: `unusual-${unusual.word}`,
      text: `You lean on **“${unusual.word}”**: ${unusual.count} uses, ${unusual.listed ? "about" : "at least"} ${fmt(unusual.lift, 0)}× its rate in published fiction.`,
      detail: `${fmt((unusual.count / Math.max(1, stats.totals.words)) * 1e6, 0)} per million words here, against ${unusual.listed ? "" : "under "}${fmt(unusual.fictionPerMillion, 1)} in ${FICTION_NAME}.`,
      terms: [unusual.word],
      tab: "words",
    });
  }
  const starter = stats.starters[0];
  if (starter && starter.share >= 12 && stats.totals.sentences >= 20) {
    list.push({
      key: `starter-${starter.word.toLowerCase()}`,
      text: `${fmt(starter.share, 0)}% of sentences open with **“${starter.word}”**.`,
      detail: `${starter.count} sentences.`,
      tab: "rhythm",
    });
  }
  const passiveSpread = novelSpread("passivePer1k");
  if (passiveSpread && stats.passive.per1k > passiveSpread.p75 && stats.totals.words >= 1000) {
    list.push({
      key: "passive",
      text: `Possible passive voice about ${fmt(stats.passive.per1k)} times per 1,000 words, more than three in four sampled novels.`,
      detail: spreadSentence(passiveSpread, " per 1,000"),
      tab: "style",
    });
  }
  const adverbSpread = novelSpread("adverbsPer1k");
  if (adverbSpread && stats.adverbs.per1k > adverbSpread.p75 && stats.totals.words >= 1000) {
    list.push({
      key: "adverbs",
      text: `Adverbs ending in -ly appear ${fmt(stats.adverbs.per1k)} times per 1,000 words, more than three in four sampled novels.`,
      detail: spreadSentence(adverbSpread, " per 1,000"),
      terms: stats.adverbs.top.slice(0, 8).map((row) => row.word),
      label: "-ly adverbs",
      tab: "style",
    });
  }
  const echo = stats.echoes.top[0];
  if (echo && echo.count >= 4) {
    list.push({
      key: `echo-${echo.word}`,
      text: `**“${echo.word}”** repeats within a few lines of itself ${echo.count} times.`,
      detail: `Within about ${ECHO_WINDOW} words.`,
      terms: [echo.word],
      tab: "style",
    });
  }
  const varietySpread = novelSpread("sentenceVariety");
  if (varietySpread && stats.rhythm.variety < varietySpread.p10 && stats.totals.sentences >= 30) {
    list.push({
      key: "variety",
      text: `Sentence lengths are more even than in nine in ten sampled novels (variety ${fmt(stats.rhythm.variety, 2)}).`,
      detail: spreadSentence(varietySpread, "", 2),
      tab: "rhythm",
    });
  }
  const phrase = stats.phrases[0];
  if (phrase && phrase.count >= 4) {
    list.push({
      key: `phrase-${phrase.phrase}`,
      text: `The phrase **“${phrase.phrase}”** appears ${phrase.count} times.`,
      detail: `${phrase.count} uses.`,
      terms: [phrase.phrase],
      tab: "style",
    });
  }
  return list.filter((callout) => !hidden.has(callout.key)).slice(0, 6);
}

export const NO_TAG_COLOR = "#8b8f97";

/** Words and chapters under each tag, the biggest first. */
export function tagGroups(stats: BookStats, project: Project): { tag: ColorTag | null; words: number; chapters: number }[] {
  const byTag = new Map<string, { tag: ColorTag | null; words: number; chapters: number }>();
  for (const chapter of stats.chapters) {
    const tag = project.colorTags.find((item) => item.id === chapter.tagId) ?? null;
    const key = tag?.id ?? "none";
    const entry = byTag.get(key) ?? { tag, words: 0, chapters: 0 };
    entry.words += chapter.words;
    entry.chapters += 1;
    byTag.set(key, entry);
  }
  return [...byTag.values()].sort((left, right) => right.words - left.words);
}

export type SummaryKey = keyof Pick<ChapterSummary, "words" | "avgSentence" | "dialoguePct" | "grade" | "adverbsPer1k" | "passivePer1k" | "filtersPer1k" | "crutchPer1k" | "readingEase">;

export const SUMMARY_LABELS: Record<SummaryKey, string> = {
  words: "Words",
  avgSentence: "Avg sentence",
  dialoguePct: "Dialogue %",
  grade: "Grade level",
  adverbsPer1k: "Adverbs / 1k",
  passivePer1k: "Passive / 1k",
  filtersPer1k: "Filter words / 1k",
  crutchPer1k: "Crutch words / 1k",
  readingEase: "Reading ease",
};

/** A sentence that may hold links. */
export type Linked = (string | { label: string; href: string })[];

/** Where every comparison comes from. */
export const ABOUT_NUMBERS: { term: string; text: Linked }[] = [
  {
    term: "Your counts",
    text: ["Words, sentences, dialogue, adverbs, passives and repeats are counted directly in your text. Passive voice, filter words and -ly adverbs are found by pattern, so treat them as likely, not certain."],
  },
  {
    term: "Word rates in published fiction",
    text: [
      "Every “× its rate in published fiction” figure, crutch-word comparison and unusual-word score compares you with ",
      { label: "Google Books Ngram", href: MODERN.url },
      `, English Fiction corpus: ${fmt(MODERN.wordTokens / 1e9, 0)} billion words from novels published ${FICTION_YEARS} (${MODERN.license}). Google splits contractions (didn’t → did not), so its rates run about 2% low next to yours.`,
    ],
  },
  {
    term: "Novel ranges",
    text: [
      `Chapter lengths, sentence length, dialogue share and the adverb${novelSpread("filtersPer1k") ? ", passive and filter word" : " and passive"} ranges come from ${NOVELS.books} public-domain novels from `,
      { label: "Project Gutenberg", href: NOVELS.url },
      `, chosen by genre and measured with this same code. ${NOVELS.caveat}`,
    ],
  },
  {
    term: "Reading ease and grade",
    text: ["The Flesch Reading Ease and Flesch–Kincaid Grade formulas (Flesch, 1948; Kincaid et al., 1975), with the labels Flesch published. Syllables are counted by spelling rules, which are close for most words but not exact."],
  },
  {
    term: "Chapter length flags",
    text: [
      `A chapter is “short” or “long for this book” when it is more than 40% away from your median chapter, and “very” when it is about a third of that length or over twice it. The cutoffs are a rule of thumb chosen for Novel Surgeon, not a publishing standard. Nothing is flagged until the book has ${MIN_CHAPTERS} chapters of 300 words or more and ${MIN_BOOK_WORDS.toLocaleString()} words in all, and a chapter under ${STARTED_WORDS} words counts as not started.`,
    ],
  },
];
