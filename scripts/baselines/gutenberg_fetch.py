"""
Fetch a genre-balanced set of public-domain novels from Project Gutenberg.

Books are picked from the Gutenberg catalog (pg_catalog.csv, from
https://www.gutenberg.org/cache/epub/feeds/) by Library of Congress subject
heading, then downloaded from the PGLAF mirror (Gutenberg asks automated
tools to use mirrors), one request per second.

Only English novels are kept: books whose subjects mark them as juvenile,
short-story collections, poetry or drama are skipped, and so is any text under
MIN_WORDS words once downloaded (Gutenberg's genre shelves are full of
magazine short stories).

Usage:  python -I gutenberg_fetch.py <pg_catalog.csv> <out_dir>
Writes <out_dir>/<genre>/<id>.txt and <out_dir>/books.json.
"""

import csv
import json
import os
import random
import sys
import time
import urllib.request

MIRROR = "https://gutenberg.pglaf.org/cache/epub/{id}/pg{id}.txt"
PER_GENRE = 35
MAX_TRIES = 160
MIN_WORDS = 40000
SEED = 20261219

# First match wins, so a book lands in one genre only.
GENRES = [
    ("mystery", ["Detective and mystery"]),
    ("science fiction", ["Science fiction"]),
    ("fantasy", ["Fantasy fiction"]),
    ("horror", ["Horror tales", "Ghost stories"]),
    ("western", ["Western stories"]),
    ("romance", ["Love stories", "Romance fiction"]),
    ("adventure", ["Adventure stories"]),
    ("historical", ["Historical fiction"]),
    ("literary", ["Domestic fiction", "Psychological fiction", "Bildungsromans"]),
]
SKIP = ["Juvenile", "Short stories", "Poetry", "Drama", "Periodicals", "Anthologies", "Essays"]


def genre_of(subjects: list[str]) -> str | None:
    for genre, prefixes in GENRES:
        if any(subject.startswith(prefix) for subject in subjects for prefix in prefixes):
            return genre
    return None


def main(catalog: str, out_dir: str) -> None:
    pools: dict[str, list[dict]] = {genre: [] for genre, _ in GENRES}
    with open(catalog, encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            if row["Type"] != "Text" or row["Language"] != "en":
                continue
            subjects = [s.strip() for s in row["Subjects"].split(";") if s.strip()]
            if any(word in subject for subject in subjects for word in SKIP):
                continue
            genre = genre_of(subjects)
            if genre:
                pools[genre].append({"id": int(row["Text#"]), "title": row["Title"].replace("\n", " "), "authors": row["Authors"], "issued": row["Issued"]})

    rng = random.Random(SEED)
    books = []
    for genre, pool in pools.items():
        rng.shuffle(pool)
        folder = os.path.join(out_dir, genre)
        os.makedirs(folder, exist_ok=True)
        kept = tries = 0
        for book in pool:
            if kept >= PER_GENRE or tries >= MAX_TRIES:
                break
            tries += 1
            url = MIRROR.format(id=book["id"])
            try:
                request = urllib.request.Request(url, headers={"User-Agent": "novel-surgeon-baselines/1.0"})
                with urllib.request.urlopen(request, timeout=60) as response:
                    text = response.read().decode("utf-8", "replace")
            except Exception as error:  # noqa: BLE001 - a missing file just means try the next book
                print(f"skip {book['id']}: {error}", flush=True)
                time.sleep(1)
                continue
            time.sleep(1)
            if len(text.split()) < MIN_WORDS:
                continue
            # newline="" keeps the file's own line endings (Windows would otherwise turn \r\n into \r\r\n).
            with open(os.path.join(folder, f"{book['id']}.txt"), "w", encoding="utf-8", newline="") as out:
                out.write(text)
            books.append({**book, "genre": genre})
            kept += 1
        print(f"{genre}: kept {kept} of {tries} tried ({len(pool)} in catalog)", flush=True)

    with open(os.path.join(out_dir, "books.json"), "w", encoding="utf-8") as handle:
        json.dump(books, handle, indent=1)
    print(f"done: {len(books)} novels", flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
