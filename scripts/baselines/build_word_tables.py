"""
Turn the Ngram 1-gram summary (from ngram_fiction.py) into the tables the app
ships, and look up the multi-word crutch phrases in the same corpus.

  src/analysis/data/fiction-words.json  most frequent fiction words, per million words
  src/analysis/data/crutch-norms.json   each crutch word or phrase, per 1,000 words

Rates are per *word*: Ngram counts punctuation as tokens, so token rates are
scaled by tokens / words measured in the 1-gram file. Phrases come from the
Ngram Viewer's JSON endpoint (same corpus, case-insensitive), averaged over the
same years.

Usage:  python -I build_word_tables.py <ngram_fiction.json> <repo root>
"""

import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

KEEP_WORDS = 30000
CORPUS = "en-fiction-2019"


def crutch_entries(lexicon_path: str) -> list[str]:
    text = open(lexicon_path, encoding="utf-8").read()
    block = text[text.index("export const CRUTCH_WORDS") :]
    block = block[: block.index("\n};")]
    return [m.group(1) or m.group(2) for m in re.finditer(r'^\s+(?:"([^"]+)"|([a-z\']+)):\s*\{', block, re.M)]


def phrase_rates(phrases: list[str], years: list[int]) -> dict[str, float]:
    rates: dict[str, float] = {}
    for start in range(0, len(phrases), 8):
        batch = phrases[start : start + 8]
        query = urllib.parse.urlencode(
            {
                "content": ",".join(batch),
                "year_start": years[0],
                "year_end": years[1],
                "corpus": CORPUS,
                "smoothing": 0,
                "case_insensitive": "true",
            }
        )
        request = urllib.request.Request(f"https://books.google.com/ngrams/json?{query}", headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(request, timeout=60) as response:
            series = json.load(response)
        for item in series:
            # Case-insensitive queries return one "(All)" total plus each casing.
            if item.get("type") == "CASE_INSENSITIVE" or (item.get("type") == "NGRAM" and item["ngram"] in batch):
                name = item["ngram"].removesuffix(" (All)")
                values = item["timeseries"]
                rates[name] = sum(values) / len(values)
        time.sleep(1.5)
    return rates


def significant(value: float, digits: int = 3) -> float:
    return float(f"{value:.{digits}g}")


def main(summary_path: str, root: str) -> None:
    summary = json.load(open(summary_path, encoding="utf-8"))
    words_total = summary["words"]
    token_scale = summary["tokens"] / words_total
    years = summary["meta"]["years"]
    counts = dict(summary["top"])
    source = {
        "source": "Google Books Ngram Viewer dataset, English Fiction (version 3, 2020-02-17)",
        "url": "https://storage.googleapis.com/books/ngrams/books/datasetsv3.html",
        "license": "CC BY 3.0",
        "years": years,
        "wordTokens": words_total,
        "punctuationShare": round(summary["punctuation"] / summary["tokens"], 4),
        "note": "Rates are per word: punctuation tokens are left out of the total. Google expands contractions "
        "(didn't -> did not), so its word total runs roughly 2% above a writer's own count.",
    }

    data_dir = os.path.join(root, "src", "analysis", "data")
    os.makedirs(data_dir, exist_ok=True)

    top = summary["top"][:KEEP_WORDS]
    with open(os.path.join(data_dir, "fiction-words.json"), "w", encoding="utf-8") as handle:
        json.dump(
            {
                **source,
                "unit": "per million words",
                "words": " ".join(word for word, _ in top),
                "rates": [significant(count / words_total * 1e6) for _, count in top],
            },
            handle,
            separators=(",", ":"),
        )

    entries = crutch_entries(os.path.join(root, "src", "analysis", "lexicon.ts"))
    phrases = [entry for entry in entries if " " in entry]
    looked_up = phrase_rates(phrases, years)
    rates: dict[str, float] = {}
    missing = []
    for entry in entries:
        if " " in entry:
            share = looked_up.get(entry)
            value = share * token_scale * 1000 if share is not None else None
        else:
            count = counts.get(entry)
            value = count / words_total * 1000 if count is not None else None
        if value is None:
            missing.append(entry)
        else:
            rates[entry] = significant(value)
    with open(os.path.join(data_dir, "crutch-norms.json"), "w", encoding="utf-8") as handle:
        json.dump({**source, "unit": "per 1,000 words", "rates": rates}, handle, indent=1)
    print(f"wrote {len(top)} words, {len(rates)} crutch rates; missing: {missing}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
