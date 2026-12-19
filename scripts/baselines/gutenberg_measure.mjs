// Measure the Gutenberg novel sample with Novel Surgeon's own statistics code, so
// the baselines are counted exactly the way a writer's manuscript is.
//
// Usage:
//   npx rolldown src/analysis/stats.ts --format esm --file <scratch>/stats.mjs
//   node scripts/baselines/gutenberg_measure.mjs <scratch>/stats.mjs <texts dir> src/analysis/data/gutenberg-baselines.json
//
// <texts dir> is what gutenberg_fetch.py wrote: <genre>/<id>.txt plus books.json.
// Only summaries are written out (no text from the books).

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [statsBundle, textsDir, outFile] = process.argv.slice(2);
const { computeBookStats } = await import(pathToFileURL(statsBundle).href);

/** Chapters shorter than this are treated as mis-splits (tables of contents, part titles). */
const MIN_CHAPTER_WORDS = 200;
/** A book needs this many real chapters before its chapter lengths count. */
const MIN_CHAPTERS = 5;

const HEADINGS = [
  { name: "chapter word", test: /^\s*(chapter|chap\.)\s+([0-9]+|[ivxlcdm]+\b|[a-z]+(-[a-z]+)?\b)/i },
  { name: "roman numeral", test: /^\s*[IVXLC]{1,8}\.?\s*$/ },
  { name: "roman with title", test: /^\s*[IVXLC]{1,8}\.\s+[A-Z][^a-z]{0,70}$/ },
  { name: "number", test: /^\s*\d{1,3}\.?\s*$/ },
];

function stripGutenberg(text) {
  // Any run of carriage returns before a newline is one line break (\r\r\n comes from text-mode copies on Windows).
  const normalized = text.replace(/\r+\n/g, "\n").replace(/\r/g, "\n");
  const startMatch = /\*{3}\s*START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i.exec(normalized);
  const endIndex = normalized.search(/\*{3}\s*END OF (THE|THIS) PROJECT GUTENBERG/i);
  const body = normalized.slice(startMatch ? startMatch.index + startMatch[0].length : 0, endIndex >= 0 ? endIndex : normalized.length);
  // Drop illustration captions and transcriber notes in square brackets.
  return body.replace(/^\s*\[(Illustration|Transcriber|Footnote)[^\]]*\]\s*$/gim, "");
}

function splitChapters(body) {
  const lines = body.split("\n");
  let best = null;
  for (const heading of HEADINGS) {
    const hits = [];
    for (let index = 0; index < lines.length; index += 1) {
      const previousBlank = index === 0 || lines[index - 1].trim() === "";
      if (previousBlank && heading.test.test(lines[index])) hits.push(index);
    }
    if (hits.length >= MIN_CHAPTERS && (!best || hits.length > best.hits.length)) best = { heading, hits };
  }
  if (!best) return null;
  const chunks = [];
  for (let i = 0; i < best.hits.length; i += 1) {
    const from = best.hits[i] + 1;
    const to = i + 1 < best.hits.length ? best.hits[i + 1] : lines.length;
    chunks.push({ title: lines[best.hits[i]].trim(), prose: lines.slice(from, to).join("\n").trim() });
  }
  return { pattern: best.heading.name, chunks };
}

function percentiles(values) {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const at = (p) => {
    const position = (sorted.length - 1) * p;
    const low = Math.floor(position);
    const high = Math.ceil(position);
    return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
  };
  const round = (value) => Math.round(value * 100) / 100;
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return { n: sorted.length, p10: round(at(0.1)), p25: round(at(0.25)), median: round(at(0.5)), p75: round(at(0.75)), p90: round(at(0.9)), mean: round(mean) };
}

const books = JSON.parse(readFileSync(join(textsDir, "books.json"), "utf8"));
const measured = [];
let skippedChapters = 0;
for (const book of books) {
  const text = readFileSync(join(textsDir, book.genre, `${book.id}.txt`), "utf8");
  const body = stripGutenberg(text);
  const split = splitChapters(body);
  // Without chapters, measure the prose as one block (still good for sentence and word statistics).
  const chunks = split ? split.chunks : [{ title: "Whole book", prose: body }];
  const inputs = chunks.map((chunk, index) => ({ id: String(index), title: chunk.title, prose: chunk.prose, tagId: null }));
  const stats = computeBookStats(inputs);
  const chapterWords = split ? stats.chapters.map((chapter) => chapter.words).filter((words) => words >= MIN_CHAPTER_WORDS) : [];
  if (split) skippedChapters += stats.chapters.length - chapterWords.length;
  measured.push({
    id: book.id,
    genre: book.genre,
    words: stats.totals.words,
    chapterWords: chapterWords.length >= MIN_CHAPTERS ? chapterWords : [],
    pattern: split?.pattern ?? null,
    metrics: {
      avgSentence: stats.totals.avgSentence,
      sentenceVariety: stats.rhythm.variety,
      dialoguePct: stats.totals.dialoguePct,
      grade: stats.totals.grade,
      readingEase: stats.totals.readingEase,
      adverbsPer1k: stats.adverbs.per1k,
      passivePer1k: stats.passive.per1k,
      filtersPer1k: stats.filters.per1k,
      plainTagShare: stats.dialogue.plainShare,
      avgParagraph: stats.totals.avgParagraph,
      ...Object.fromEntries(stats.crutchByCategory.map((item) => [`crutch_${item.category}`, item.per1k])),
    },
  });
  process.stdout.write(".");
}
process.stdout.write("\n");

function summarize(group) {
  const withChapters = group.filter((book) => book.chapterWords.length > 0);
  const metricNames = Object.keys(group[0]?.metrics ?? {});
  return {
    books: group.length,
    booksWithChapters: withChapters.length,
    bookWords: percentiles(group.map((book) => book.words)),
    chapterWords: percentiles(withChapters.flatMap((book) => book.chapterWords)),
    chaptersPerBook: percentiles(withChapters.map((book) => book.chapterWords.length)),
    metrics: Object.fromEntries(metricNames.map((name) => [name, percentiles(group.map((book) => book.metrics[name]))])),
  };
}

const genres = [...new Set(measured.map((book) => book.genre))];
const result = {
  source: "Project Gutenberg (public-domain texts), sampled by Library of Congress subject heading",
  url: "https://www.gutenberg.org/",
  method:
    "Novels of 40,000+ words, up to 35 per genre, picked at random (fixed seed) from Gutenberg's catalog by subject and downloaded from the PGLAF mirror. " +
    "Each was measured with Novel Surgeon's own statistics code. Chapters were found from their headings; chapters under " +
    `${MIN_CHAPTER_WORDS} words were dropped as mis-splits, and books with fewer than ${MIN_CHAPTERS} chapters left out of chapter figures. ` +
    "Prose figures are per book (one value per novel), chapter figures pool every chapter in the genre.",
  caveat: "Public-domain fiction is mostly older (largely 1850s–1920s), so modern conventions can differ: today's thrillers, for example, often use shorter chapters.",
  measuredAt: new Date().toISOString().slice(0, 10),
  skippedChapters,
  all: summarize(measured),
  genres: Object.fromEntries(genres.map((genre) => [genre, summarize(measured.filter((book) => book.genre === genre))])),
};
writeFileSync(outFile, `${JSON.stringify(result, null, 1)}\n`);
console.log(`measured ${measured.length} books (${measured.filter((book) => book.chapterWords.length).length} with chapters) -> ${outFile}`);
