"""Measure the real height of every capital and digit in the bundled drop cap fonts.

Browsers size a drop cap by the capital height a font *claims* in its OS/2
table. Several of these fonts claim far too little, so their letters came out
two to four times too tall. Novel Surgeon scales by these measured heights instead.

Reads the glyph boxes straight from the font files (no extra packages) and
writes src/model/data/dropcap-heights.json, in fractions of the font size:
above the baseline, below it, and (if any) how far a swash reaches out to the
left of where the letter begins. Also writes
the room each font's lines take above and below the baseline (dropcap-lines.json),
which places the letter in e-books and Word files.
Run it again after adding a font: python scripts/measure_dropcap_fonts.py
"""
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"


def character_map(data, start):
    count = struct.unpack_from(">H", data, start + 2)[0]
    for index in range(count):
        platform, encoding, offset = struct.unpack_from(">HHL", data, start + 4 + index * 8)
        at = start + offset
        if (platform, encoding) not in ((3, 1), (0, 3), (0, 4), (0, 1)) or struct.unpack_from(">H", data, at)[0] != 4:
            continue
        doubled = struct.unpack_from(">H", data, at + 6)[0]
        ends, starts = at + 14, at + 16 + doubled
        deltas, ranges = starts + doubled, starts + 2 * doubled

        def glyph(code):
            for segment in range(0, doubled, 2):
                if struct.unpack_from(">H", data, ends + segment)[0] < code:
                    continue
                first = struct.unpack_from(">H", data, starts + segment)[0]
                if first > code:
                    return 0
                delta = struct.unpack_from(">H", data, deltas + segment)[0]
                offset = struct.unpack_from(">H", data, ranges + segment)[0]
                if offset == 0:
                    return (code + delta) & 0xFFFF
                found = struct.unpack_from(">H", data, ranges + segment + offset + 2 * (code - first))[0]
                return (found + delta) & 0xFFFF if found else 0
            return 0

        return glyph
    raise ValueError("no usable character map")


def find_tables(data):
    tables = {}
    for index in range(struct.unpack_from(">H", data, 4)[0]):
        tag, _, offset, _ = struct.unpack_from(">4sLLL", data, 12 + index * 16)
        tables[tag.decode()] = offset
    return tables


def line_room(path):
    data = path.read_bytes()
    tables = find_tables(data)
    units = struct.unpack_from(">H", data, tables["head"] + 18)[0]
    ascent, descent = struct.unpack_from(">hh", data, tables["hhea"] + 4)
    return [round(ascent / units, 3), round(-descent / units, 3)]


def measure(path):
    data = path.read_bytes()
    tables = find_tables(data)
    units = struct.unpack_from(">H", data, tables["head"] + 18)[0]
    long_offsets = struct.unpack_from(">h", data, tables["head"] + 50)[0]
    glyph = character_map(data, tables["cmap"])

    def place(index):
        if long_offsets:
            return struct.unpack_from(">L", data, tables["loca"] + index * 4)[0]
        return struct.unpack_from(">H", data, tables["loca"] + index * 2)[0] * 2

    heights = {}
    for letter in LETTERS:
        index = glyph(ord(letter))
        if not index or place(index) == place(index + 1):
            continue
        left, low, _, high = struct.unpack_from(">4h", data, tables["glyf"] + place(index) + 2)
        heights[letter] = [round(high / units, 3), round(max(0, -low) / units, 3)]
        if left / units < -0.005:
            heights[letter].append(round(-left / units, 3))
    return heights


def save(name, values):
    rows = [f'  "{font}": {json.dumps(value, separators=(",", ":"))}' for font, value in values.items()]
    target = ROOT / "src/model/data" / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf8", newline="\n")


files = sorted((ROOT / "public/fonts/dropcaps").glob("*.ttf"))
save("dropcap-heights.json", {path.stem: measure(path) for path in files})
save("dropcap-lines.json", {path.stem: line_room(path) for path in files})
print(f"Measured {len(files)} fonts")
