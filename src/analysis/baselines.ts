// Measured reference figures for Insights, so every comparison has a source.
//
// Two datasets, both built by scripts/baselines/:
//  * Modern word rates: Google Books Ngram, English Fiction, 2000–2019 (see lexicon.ts).
//  * Novel-level figures (chapter length, sentence length, dialogue, adverbs...):
//    public-domain novels from Project Gutenberg, measured with Bookplate's own
//    statistics code. Older fiction, so treat them as a reference, not a rule.

import crutchNorms from "./data/crutch-norms.json";
import gutenberg from "./data/gutenberg-baselines.json";

export type Spread = { n: number; p10: number; p25: number; median: number; p75: number; p90: number; mean: number };

type GenreSummary = {
  books: number;
  booksWithChapters: number;
  bookWords: Spread | null;
  chapterWords: Spread | null;
  chaptersPerBook: Spread | null;
  metrics: Record<string, Spread | null>;
};

const data = gutenberg as unknown as {
  source: string;
  url: string;
  method: string;
  caveat: string;
  measuredAt: string;
  all: GenreSummary;
  genres: Record<string, GenreSummary>;
};

export const NOVELS = {
  source: data.source,
  url: data.url,
  method: data.method,
  caveat: data.caveat,
  books: data.all.books,
  all: data.all,
};

/** Source of the modern word rates (the same corpus as the 30,000-word table, without loading it). */
export const MODERN = {
  name: crutchNorms.source,
  years: crutchNorms.years as [number, number],
  wordTokens: crutchNorms.wordTokens,
  url: crutchNorms.url,
  license: crutchNorms.license,
};

/** Genres with enough novels to compare against, in a friendly order. */
export const GENRES = Object.entries(data.genres)
  .filter(([, summary]) => (summary.chapterWords?.n ?? 0) >= 50)
  .map(([id, summary]) => ({ id, label: id.charAt(0).toUpperCase() + id.slice(1), summary }))
  .sort((left, right) => left.label.localeCompare(right.label));

export function genreSummary(id: string | undefined | null): GenreSummary | null {
  return id ? data.genres[id] ?? null : null;
}

export type NovelMetric =
  | "avgSentence"
  | "sentenceVariety"
  | "dialoguePct"
  | "grade"
  | "readingEase"
  | "adverbsPer1k"
  | "passivePer1k"
  | "plainTagShare"
  | "avgParagraph";

/** How a figure spreads across the sampled novels (one value per novel). */
export function novelSpread(metric: NovelMetric): Spread | null {
  return data.all.metrics[metric] ?? null;
}

/** "The middle half of 315 public-domain novels: 12–16" for a metric. */
export function spreadSentence(spread: Spread | null, unit = "", places = 1): string {
  if (!spread) return "";
  const f = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: places });
  return `In ${spread.n} public-domain novels measured the same way, the middle half sit between ${f(spread.p25)} and ${f(spread.p75)}${unit} (median ${f(spread.median)}${unit}).`;
}

/** Quartiles and Tukey fences for a list of numbers (the usual box-plot rule for outliers). */
export function quartiles(values: number[]): { q1: number; median: number; q3: number; low: number; high: number; mean: number } | null {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const at = (p: number) => {
    const position = (sorted.length - 1) * p;
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
  };
  const q1 = at(0.25);
  const q3 = at(0.75);
  const spread = q3 - q1;
  return { q1, median: at(0.5), q3, low: q1 - 1.5 * spread, high: q3 + 1.5 * spread, mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length };
}
