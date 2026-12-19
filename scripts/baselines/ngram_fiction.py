"""
Build Novel Surgeon's fiction word-frequency table from Google Books Ngram.

Source: Google Books Ngram Viewer dataset, English Fiction, version 3
(20200217), 1-grams. https://storage.googleapis.com/books/ngrams/books/datasetsv3.html
License: Creative Commons Attribution 3.0 (https://creativecommons.org/licenses/by/3.0/).

The 1-gram file (~940 MB gzip) is streamed and never written to disk. For the
years YEAR_FROM..YEAR_TO it sums each token's match count, then:

  * drops part-of-speech-tagged duplicates (tokens containing "_"),
  * folds case,
  * keeps word tokens (letters, with inner apostrophes or hyphens),
  * measures punctuation tokens separately, so rates can be given per word
    instead of per token (Ngram counts punctuation as tokens).

Output (JSON, in the scratch directory given as the first argument):
  { meta, words: total word tokens, tokens: all tokens, punctuation: {...},
    top: [[word, count], ...] }   # most frequent TOP_N words

Usage:  python -I ngram_fiction.py <output.json>
"""

import gzip
import json
import re
import sys
import time
import urllib.request
from collections import Counter

URL = "http://storage.googleapis.com/books/ngrams/books/20200217/eng-fiction/1-00000-of-00001.gz"
YEAR_FROM, YEAR_TO = 2000, 2019
TOP_N = 40000

WORD = re.compile(r"^[a-z]+(?:['’-][a-z]+)*$")
PUNCT = re.compile(r"^[^\w\s]+$")


def main(out_path: str) -> None:
    words: Counter[str] = Counter()
    punctuation: Counter[str] = Counter()
    other = 0
    total_words = 0
    lines = 0
    started = time.time()
    request = urllib.request.Request(URL, headers={"User-Agent": "novel-surgeon-baselines/1.0"})
    with urllib.request.urlopen(request) as response:
        with gzip.GzipFile(fileobj=response) as stream:
            for raw in stream:
                lines += 1
                if lines % 2_000_000 == 0:
                    print(f"{lines:,} lines, {len(words):,} words, {time.time() - started:.0f}s", flush=True)
                line = raw.decode("utf-8", "replace").rstrip("\n")
                token, _, rest = line.partition("\t")
                if "_" in token:
                    continue
                count = 0
                for cell in rest.split("\t"):
                    year, match, _volumes = cell.split(",")
                    y = int(year)
                    if YEAR_FROM <= y <= YEAR_TO:
                        count += int(match)
                if count == 0:
                    continue
                lowered = token.lower()
                if WORD.match(lowered):
                    words[lowered.replace("’", "'")] += count
                    total_words += count
                elif PUNCT.match(token):
                    punctuation[token] += count
                else:
                    other += count

    total_punct = sum(punctuation.values())
    result = {
        "meta": {
            "source": "Google Books Ngram, English Fiction (v3, 2020-02-17), 1-grams",
            "license": "CC BY 3.0",
            "years": [YEAR_FROM, YEAR_TO],
            "lines": lines,
            "seconds": round(time.time() - started),
        },
        "words": total_words,
        "punctuation": total_punct,
        "other": other,
        "tokens": total_words + total_punct + other,
        "punctuationTop": punctuation.most_common(40),
        "top": words.most_common(TOP_N),
    }
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(result, handle)
    print(f"done: {lines:,} lines, {total_words:,} word tokens, {total_punct:,} punctuation tokens -> {out_path}")


if __name__ == "__main__":
    main(sys.argv[1])
