import { t } from "../i18n";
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
  if (ease >= 90) return t("Very easy");
  if (ease >= 80) return t("Easy");
  if (ease >= 70) return t("Fairly easy");
  if (ease >= 60) return t("Standard");
  if (ease >= 50) return t("Fairly difficult");
  if (ease >= 30) return t("Difficult");
  return t("Very difficult");
}

export const FICTION_YEARS = `${MODERN.years[0]}–${MODERN.years[1]}`;
export const FICTION_NAME = t("published fiction ({FICTION_YEARS})", { FICTION_YEARS });

export type InsightsTab = "overview" | "words" | "filters" | "style" | "rhythm" | "structure" | "balance" | "dialogue" | "continuity" | "notes" | "history";

/** A pattern worth a look. The text marks its key words with **two stars**. */
export type Callout = { key: string; text: string; detail?: string; terms?: string[]; label?: string; tab?: InsightsTab };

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
      text: t("**“{word}”** shows up {count} times, about {fmt}× its rate in published fiction.", { word: row.word, count: row.count, fmt: fmt(row.ratio) }),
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
      text: t("Filter words, led by **“{word}”**, turn up {fmt} times per 1,000 words of narration, more than in three in four sampled novels.", { word: leading.word, fmt: fmt(stats.filters.per1k) }),
      detail: spreadSentence(filterSpread, " per 1,000"),
      terms: stats.filters.words.flatMap((row) => row.phrases),
      label: t("filter words"),
      tab: "filters",
    });
  }
  const unusual = stats.distinctive[0];
  if (unusual && unusual.count >= 5) {
    list.push({
      key: `unusual-${unusual.word}`,
      text: (unusual.listed ? t("You lean on **“{word}”**: {count} uses, about {fmt}× its rate in published fiction.", { word: unusual.word, count: unusual.count, fmt: fmt(unusual.lift, 0) }) : t("You lean on **“{word}”**: {count} uses, at least {fmt}× its rate in published fiction.", { word: unusual.word, count: unusual.count, fmt: fmt(unusual.lift, 0) })),
      detail: t("{fmt} per million words here, against {x}{fmt2} in {FICTIONNAME}.", { fmt: fmt((unusual.count / Math.max(1, stats.totals.words)) * 1e6, 0), x: unusual.listed ? "" : t("under "), fmt2: fmt(unusual.fictionPerMillion, 1), FICTIONNAME: FICTION_NAME }),
      terms: [unusual.word],
      tab: "words",
    });
  }
  const starter = stats.starters[0];
  if (starter && starter.share >= 12 && stats.totals.sentences >= 20) {
    list.push({
      key: `starter-${starter.word.toLowerCase()}`,
      text: t("{share}% of sentences open with **“{word}”**.", { share: fmt(starter.share, 0), word: starter.word }),
      detail: t("{count} sentences.", { count: starter.count }),
      tab: "rhythm",
    });
  }
  const passiveSpread = novelSpread("passivePer1k");
  if (passiveSpread && stats.passive.per1k > passiveSpread.p75 && stats.totals.words >= 1000) {
    list.push({
      key: "passive",
      text: t("Possible passive voice about {fmt} times per 1,000 words, more than three in four sampled novels.", { fmt: fmt(stats.passive.per1k) }),
      detail: spreadSentence(passiveSpread, " per 1,000"),
      tab: "style",
    });
  }
  const adverbSpread = novelSpread("adverbsPer1k");
  if (adverbSpread && stats.adverbs.per1k > adverbSpread.p75 && stats.totals.words >= 1000) {
    list.push({
      key: "adverbs",
      text: t("Adverbs ending in -ly appear {fmt} times per 1,000 words, more than three in four sampled novels.", { fmt: fmt(stats.adverbs.per1k) }),
      detail: spreadSentence(adverbSpread, " per 1,000"),
      terms: stats.adverbs.top.slice(0, 8).map((row) => row.word),
      label: t("-ly adverbs"),
      tab: "style",
    });
  }
  const echo = stats.echoes.top[0];
  if (echo && echo.count >= 4) {
    list.push({
      key: `echo-${echo.word}`,
      text: t("**“{word}”** repeats within a few lines of itself {count} times.", { word: echo.word, count: echo.count }),
      detail: t("Within about {ECHOWINDOW} words.", { ECHOWINDOW: ECHO_WINDOW }),
      terms: [echo.word],
      tab: "style",
    });
  }
  const varietySpread = novelSpread("sentenceVariety");
  if (varietySpread && stats.rhythm.variety < varietySpread.p10 && stats.totals.sentences >= 30) {
    list.push({
      key: "variety",
      text: t("Sentence lengths are more even than in nine in ten sampled novels (variety {fmt}).", { fmt: fmt(stats.rhythm.variety, 2) }),
      detail: spreadSentence(varietySpread, "", 2),
      tab: "rhythm",
    });
  }
  const phrase = stats.phrases[0];
  if (phrase && phrase.count >= 4) {
    list.push({
      key: `phrase-${phrase.phrase}`,
      text: t("The phrase **“{phrase}”** appears {count} times.", { phrase: phrase.phrase, count: phrase.count }),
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
  words: t("Words"),
  avgSentence: t("Avg sentence"),
  dialoguePct: t("Dialogue %"),
  grade: t("Grade level"),
  adverbsPer1k: t("Adverbs / 1k"),
  passivePer1k: t("Passive / 1k"),
  filtersPer1k: t("Filter words / 1k"),
  crutchPer1k: t("Crutch words / 1k"),
  readingEase: t("Reading ease"),
};

/** A sentence that may hold links. */
export type Linked = (string | { label: string; href: string })[];

/** Where every comparison comes from. */
export const ABOUT_NUMBERS: { term: string; text: Linked }[] = [
  {
    term: t("Your counts"),
    text: [t("Words, sentences, dialogue, adverbs, passives and repeats are counted directly in your text. Passive voice, filter words and -ly adverbs are found by pattern, so treat them as likely, not certain.")],
  },
  {
    term: t("Word rates in published fiction"),
    text: [
      t("Every “× its rate in published fiction” figure, crutch-word comparison and unusual-word score compares you with "),
      { label: t("Google Books Ngram"), href: MODERN.url },
      t(", English Fiction corpus: {fmt} billion words from novels published {FICTIONYEARS} ({license}). Google splits contractions (didn’t → did not), so its rates run about 2% low next to yours.", { fmt: fmt(MODERN.wordTokens / 1e9, 0), FICTIONYEARS: FICTION_YEARS, license: MODERN.license }),
    ],
  },
  {
    term: t("Novel ranges"),
    text: [
      t("Chapter lengths, sentence length, dialogue share and the adverb{x} ranges come from {books} public-domain novels from ", { x: novelSpread("filtersPer1k") ? t(", passive and filter word") : t(" and passive"), books: NOVELS.books }),
      { label: t("Project Gutenberg"), href: NOVELS.url },
      t(", chosen by genre and measured with this same code. {caveat}", { caveat: NOVELS.caveat }),
    ],
  },
  {
    term: t("Reading ease and grade"),
    text: ["The Flesch Reading Ease and Flesch–Kincaid Grade formulas (Flesch, 1948; Kincaid et al., 1975), with the labels Flesch published. Syllables are counted by spelling rules, which are close for most words but not exact."],
  },
  {
    term: t("Chapter length flags"),
    text: [
      t("A chapter is “short” or “long for this book” when it is more than 40% away from your median chapter, and “very” when it is about a third of that length or over twice it. The cutoffs are a rule of thumb chosen for Novel Surgeon, not a publishing standard. Nothing is flagged until the book has {MINCHAPTERS} chapters of 300 words or more and {MINBOOKWORDS} words in all, and a chapter under {STARTEDWORDS} words counts as not started.", { MINCHAPTERS: MIN_CHAPTERS, MINBOOKWORDS: MIN_BOOK_WORDS.toLocaleString(), STARTEDWORDS: STARTED_WORDS }),
    ],
  },
];
