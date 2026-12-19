# Insights baselines

Every comparison in Insights ("× its rate in published fiction", the dashed
ticks, chapter-length bands, the adverb and passive ranges) comes from the
tables in `src/analysis/data/`. These scripts rebuild them. Only derived
numbers are kept in the repo; no book text is stored.

## Modern word rates — Google Books Ngram

Source: Google Books Ngram Viewer dataset v3 (2020-02-17), English Fiction,
books published 2000–2019. License: CC BY 3.0.
<https://storage.googleapis.com/books/ngrams/books/datasetsv3.html>

```sh
# Streams the ~940 MB 1-gram file and sums word counts (nothing is saved but the summary).
python -I scripts/baselines/ngram_fiction.py <scratch>/ngram_fiction.json
# Writes fiction-words.json (30,000 most frequent words) and crutch-norms.json
# (single words from the summary; phrases looked up in the same corpus).
python -I scripts/baselines/build_word_tables.py <scratch>/ngram_fiction.json .
```

Rates are per word: punctuation tokens (about 16% of the corpus) are left out
of the total. Google expands contractions (didn't → did not), so its word total
runs roughly 2% above a writer's own count.

## Novel ranges — Project Gutenberg

Source: public-domain novels from Project Gutenberg, chosen by Library of
Congress subject heading (mystery, science fiction, fantasy, horror, western,
romance, adventure, historical, literary), up to 35 novels of 40,000+ words
per genre, downloaded from the PGLAF mirror at one request per second.

```sh
curl -o <scratch>/pg_catalog.csv https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv
python -I scripts/baselines/gutenberg_fetch.py <scratch>/pg_catalog.csv <scratch>/texts
npx rolldown src/analysis/stats.ts --format esm --file <scratch>/stats.mjs
node scripts/baselines/gutenberg_measure.mjs <scratch>/stats.mjs <scratch>/texts src/analysis/data/gutenberg-baselines.json
```

The novels are measured with Novel Surgeon's own statistics code, so the figures
are counted exactly the way a manuscript is. They are mostly 1850s–1920s
fiction; modern conventions can differ.
