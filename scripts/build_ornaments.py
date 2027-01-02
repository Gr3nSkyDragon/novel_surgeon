"""Build the bundled ornaments and illustrated initials from the Rapier gallery,
and list the ornaments from elsewhere alongside them.

Rapier (https://rapier.website/gallery, https://github.com/jackskip22/rapier)
dedicates these tracings of old printers' ornament to the public domain (CC0 1.0).
This script takes the ones picked below from one fixed version of its repository:

- headpieces, tailpieces and scene breaks become SVG files in public/ornaments/pieces,
  listed in src/model/data/ornaments.json;
- the letter sets become small fonts in public/fonts/dropcaps (initials-*.ttf), so a
  chapter can open with one exactly as it would with any other drop cap font.

Usage (needs the fonttools package; build_headpieces.py needs a few more):
  python scripts/build_headpieces.py
  python scripts/build_commons_ornaments.py
  python scripts/build_ornaments.py
  python scripts/clear_initials.py
  python scripts/measure_dropcap_fonts.py
"""
import gzip
import io
import json
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

from build_commons_ornaments import PIECES_FROM_COMMONS

ROOT = Path(__file__).resolve().parent.parent
VERSION = "b8f931b780e2db84b33d655f8c4b2ff672c4f87e"
BASE = f"https://raw.githubusercontent.com/jackskip22/rapier/{VERSION}"
PIECES = ROOT / "public/ornaments/pieces"
FONTS = ROOT / "public/fonts/dropcaps"
INDEX = ROOT / "src/model/data/ornaments.json"
CAPITALS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

PACKS = (
    [f"bands-{n}" for n in range(1, 11)]
    + [f"dividers-{n}" for n in range(1, 4)]
    + [f"ornaments-{n}" for n in range(1, 6)]
    + ["tailpieces-1", "tailpieces-2", "flourishes-1", "vignettes-1", "flowers-1", "rosettes-1", "arabesques-1"]
)

# Rapier's id for each piece, and the name it goes by here.
HEADS = {
    "bands-055": "Pen flourish", "bands-169": "Long loops", "bands-129": "Lattice", "bands-124": "Ribbon",
    "bands-134": "Knotted vine", "bands-172": "Braided vine", "bands-163": "Rose briar", "bands-155": "Oak leaves",
    "bands-157": "Thistle branch", "bands-366": "Flower scroll", "dividers-003": "Dragon vine", "dividers-004": "Leafy vine",
    "bands-588": "Pediment", "bands-159": "Peacock crest", "bands-130": "Scrollwork shelf", "bands-128": "Pierced leaves",
    "bands-077": "Urn and acanthus", "bands-075": "Cherubs", "bands-074": "Renaissance scroll", "bands-035": "Acanthus scroll",
    "bands-170": "Pomegranates", "bands-093": "Mask", "bands-095": "Winged crown", "bands-092": "Arrows",
    "bands-091": "Palm fronds", "frames-021": "Outspread wings", "dividers-012": "Egyptian wings", "dividers-008": "Interlaced beasts",
    "bands-014": "Serpents", "bands-008": "Tulip panel", "bands-011": "Peony panel", "bands-061": "Bird panel",
    "bands-065": "Vine panel", "bands-067": "Dolphin panel", "bands-108": "Dragon scroll panel", "bands-109": "Dove panel",
    "bands-037": "Cameo panel", "bands-115": "Art Nouveau panel", "bands-116": "Lily panel", "bands-118": "Briar panel",
    "bands-119": "Dahlia panel", "bands-121": "Strapwork", "bands-595": "Laurel rope", "bands-698": "Fretwork",
    "bands-697": "Rolling wave", "bands-644": "Crests", "bands-714": "Pinwheels", "bands-639": "Dragonflies",
    "bands-719": "Stars", "bands-716": "Snowflakes", "bands-725": "Thistles",
    "bands-709": "Fleur-de-lis row",
}
TAILS = {
    "tailpieces-013": "Pen loop", "tailpieces-014": "Ribbon loop", "tailpieces-015": "Scrolls", "tailpieces-016": "Woven scroll",
    "tailpieces-020": "Falling flourish", "tailpieces-021": "Knotted flourish", "tailpieces-022": "Heart flourish", "tailpieces-030": "Bold flourish",
    "tailpieces-032": "Looped diamond", "tailpieces-033": "Tall knot", "tailpieces-034": "Round knot", "tailpieces-025": "Compass knot",
    "tailpieces-143": "Fine scrollwork", "tailpieces-149": "Tracery", "flourishes-004": "Cradle", "tailpieces-107": "Braid",
    "tailpieces-117": "Coiled ribbon", "tailpieces-109": "Shell wings", "tailpieces-110": "Shell", "vignettes-032": "Wave",
    "vignettes-047": "Whorl", "tailpieces-122": "Fleuron", "tailpieces-123": "Leaf fleuron", "tailpieces-124": "Open fleuron",
    "tailpieces-144": "Cross knot", "tailpieces-136": "Leaf pendant", "tailpieces-137": "Crossed leaves", "tailpieces-111": "Laurel pendant",
    "tailpieces-083": "Lily pendant", "tailpieces-079": "Tulip swag", "tailpieces-085": "Flower pendant", "tailpieces-120": "Cicada",
    "tailpieces-090": "Pendant", "tailpieces-077": "Spirals", "tailpieces-082": "Ladder scrolls", "tailpieces-036": "Bat wing and grapes",
    "tailpieces-054": "Wall bracket", "tailpieces-057": "Rose", "tailpieces-059": "Vase of flowers", "tailpieces-061": "Fruit basket",
    "tailpieces-084": "Flower basket", "tailpieces-094": "Urn", "tailpieces-101": "Bowl of roses", "tailpieces-174": "Potted tree",
    "tailpieces-135": "Wild vine", "tailpieces-130": "Branch", "tailpieces-132": "Oak branch", "tailpieces-133": "Bird on a branch",
    "tailpieces-139": "Cherub", "tailpieces-056": "Wreath", "corners-024": "Ivy wreath", "tailpieces-091": "Ribbon wreath",
    "tailpieces-118": "Laurel crown", "tailpieces-065": "Horns of plenty", "tailpieces-066": "Moth", "tailpieces-148": "Grapes",
    "tailpieces-096": "Garden gate", "tailpieces-042": "Ram's shield", "tailpieces-075": "Quatrefoil", "vignettes-045": "Swans",
    "vignettes-020": "Garland", "tailpieces-049": "Urn scroll", "tailpieces-044": "Acanthus pendant", "tailpieces-003": "Strapwork knot",
}
SCENES = {
    "dividers-293": "Star", "corners-093": "Compass star", "corners-094": "Fine compass", "corners-090": "Crossed points",
    "ornaments-043": "Four feathers", "ornaments-359": "Engraved diamond", "ornaments-888": "Daisy", "frames-297": "Curled flower",
    "frames-296": "Four curls", "ornaments-397": "Four loops", "ornaments-395": "Loop knot", "bands-615": "Infinity",
    "ornaments-335": "Rose", "ornaments-593": "Lily", "vignettes-034": "Camellia", "vignettes-033": "Chrysanthemum",
    "flowers-036": "Lily pad", "dividers-179": "Two sprigs", "arabesques-004": "Arabesque", "arabesques-016": "Tulip",
    "arabesques-020": "Palmette", "arabesques-025": "Iris", "arabesques-008": "Candelabrum", "arabesques-033": "Fleur-de-lis",
    "arabesques-009": "Carnation", "arabesques-027": "Curled leaves", "ornaments-339": "Crossed bones", "ornaments-357": "Hen",
    "bands-048": "Pen rule", "bands-054": "Spiral rule", "bands-049": "Swash", "bands-051": "Tapered swash",
    "flourishes-008": "Single loop", "bands-140": "Lace knot", "bands-168": "Bow",
    "dividers-001": "Hairline curl", "dividers-090": "Ring rule", "corners-074": "Hanging diamonds", "dividers-118": "Old rule",
    "dividers-300": "Scroll rule", "dividers-401": "Turned rule", "dividers-654": "Tapered rule", "dividers-672": "Dotted rule",
    "dividers-675": "Beaded rule", "dividers-677": "Spindle rule", "dividers-681": "Spool rule", "dividers-152": "Pointed diamonds",
    "dividers-529": "Two leaves", "dividers-531": "Two dark leaves", "dividers-596": "Scrolls and diamond", "dividers-597": "Scrolls and eye",
    "dividers-414": "Pearls", "dividers-522": "Stepping stones", "dividers-413": "Crown scroll", "dividers-417": "Bat",
    "dividers-288": "Acorns", "dividers-289": "Clovers", "bands-655": "Clasp", "dividers-528": "Crossed reeds",
}
# Three of a mark in a row, from Noto Sans Symbols 2 (SIL Open Font License 1.1): (id, name, height, mark).
NOTO = "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssymbols2/NotoSansSymbols2-Regular.ttf"
TYPED = [("three-dots", "Three dots", 80, 0x25CF), ("three-diamonds", "Three diamonds", 120, 0x25C6)]

# Headpieces from elsewhere, written by build_headpieces.py.
OTHERS = {"printers-workshop": "Printer’s workshop", "muse-and-lamps": "Muse and lamps"}

# Other pieces that are not headpieces, written by build_headpieces.py, and the pieces
# from Wikimedia Commons, written by build_commons_ornaments.py: (id, name, use).
OTHERS_BY_USE = [("quill-laurels", "Quill and laurels", "tail")] + [(f"commons-{slug}", name, use) for _, slug, name, use in PIECES_FROM_COMMONS]

# Letter set: the name shown, and its era. Rapier has no drawing yet for some letters of some sets.
# Its other sets were left out because their letters cannot be told apart at the size of a drop cap.
LETTERS = {
    "arabesque": "Arabesque", 
    "behrens-1908": "Behrens 1908", "english-15th": "English, 15th century",
    "field": "Wildflowers", "fine-1532": "Oronce Fine 1532", 
    "gothic-1880": "Gothic 1880", "gothic": "Gothic", "illuminated-1490": "Illuminated 1490", "late-gothic": "Late Gothic",
    "leaf": "Leaf", "neogothic": "Neo-Gothic", "nouveau-initials": "Art Nouveau", "relief": "Relief",
    
    "sugar": "Gingerbread 1890", "tuscan-1845": "Tuscan 1845",
    "versteegh": "Versteegh", "walthari": "Walthari",
}

# Everything here came over the network: only plain path data gets through.
PATH = re.compile(r"^(?:M-?\d+(?: |(?=-))-?\d+|[lc](?:[ ]?-?\d+)+|z)+$")


def fetch(path):
    request = urllib.request.Request(f"{BASE}/{path}", headers={"User-Agent": "ornament-build"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def pack(path):
    return json.loads(gzip.decompress(fetch(path)))


def checked(path):
    if not PATH.match(path):
        raise ValueError("unexpected path data")
    return path


def draw(path, pen, dx, top):
    """Replay a path (M, l, c, z, whole numbers) into a font pen, turned the right way up."""
    x = y = 0
    for command, numbers in re.findall(r"([Mlcz])([^Mlcz]*)", path):
        n = [int(v) for v in re.findall(r"-?\d+", numbers)]
        if command == "M":
            x, y = n
            pen.moveTo((x + dx, top - y))
        elif command == "l":
            for i in range(0, len(n), 2):
                x, y = x + n[i], y + n[i + 1]
                pen.lineTo((x + dx, top - y))
        elif command == "c":
            for i in range(0, len(n), 6):
                points = [(x + n[i + k] + dx, top - (y + n[i + k + 1])) for k in (0, 2, 4)]
                pen.curveTo(*points)
                x, y = x + n[i + 4], y + n[i + 5]
        else:
            pen.closePath()


def build_font(name, title, data):
    missing = set(data.get("soon") or [])
    glyphs, metrics, cmap = {}, {}, {}
    blank = TTGlyphPen(None).glyph()
    for glyph in (".notdef", "space"):
        glyphs[glyph], metrics[glyph] = blank, (data.get("space", 300), 0)
    cmap[32] = "space"
    for letter in CAPITALS:
        if letter in missing or letter not in data["glyphs"]:
            continue
        advance, path = data["glyphs"][letter]
        pen = TTGlyphPen(None)
        draw(checked(path), Cu2QuPen(pen, 0.8), 0, 1000)
        glyphs[letter] = pen.glyph()
        glyphs[letter].recalcBounds(None)
        metrics[letter] = (advance, glyphs[letter].xMin)
        cmap[ord(letter)] = cmap[ord(letter.lower())] = letter
    family = title.replace(",", "").replace("ö", "oe") + " Initials"
    if len(family) > 31:
        raise ValueError(f"Windows does not accept a font name this long: {family}")
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(list(glyphs))
    builder.setupCharacterMap(cmap)
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics(metrics)
    builder.setupHorizontalHeader(ascent=1020, descent=-120)
    builder.setupNameTable({
        "copyright": "Public domain (CC0 1.0)", "familyName": family, "styleName": "Regular", "uniqueFontIdentifier": f"{family} 1.0",
        "fullName": family, "psName": "NovelSurgeonInitials-" + re.sub(r"[^A-Za-z0-9]", "", name.title()), "version": "Version 1.0",
        "description": f"Traced by Rapier ({data.get('source', '')[:150]})", "licenseDescription": "CC0 1.0 Universal",
        "licenseInfoURL": "https://creativecommons.org/publicdomain/zero/1.0/",
    })
    # Word ignores an embedded font that does not say it covers Latin text (the code page bit).
    builder.setupOS2(ulCodePageRange1=1, ulUnicodeRange1=1, fsSelection=64, achVendID="NSRG", sTypoAscender=1020, sTypoDescender=-120, usWinAscent=1020, usWinDescent=120, sCapHeight=1000, sxHeight=1000, fsType=0)
    builder.setupPost()
    # A fixed date, so the same source always gives the same file.
    builder.font["head"].created = builder.font["head"].modified = 3818000000
    builder.font.recalcTimestamp = False
    builder.save(FONTS / f"initials-{name}.ttf")
    return "".join(sorted(missing))


class PlainPen(BasePen):
    """Writes an outline the way every other piece here is written: M, and then l, c, and z from point to point."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.out, self.at = [], (0, 0)

    def put(self, command, *points):
        x, y = self.at if command != "M" else (0, 0)
        self.out.append(command + " ".join(f"{value:.1f}".removesuffix(".0") for px, py in points for value in (px - x, py - y)))
        self.at = tuple(round(value, 1) for value in points[-1])

    def _moveTo(self, point):
        self.put("M", point)

    def _lineTo(self, point):
        self.put("l", point)

    def _curveToOne(self, *points):
        self.put("c", *points)

    def _closePath(self):
        self.out.append("z")


def typed(font, height, mark):
    """A mark of the font's three times over, `height` tall, across a width of 1000."""
    glyphs, name = font.getGlyphSet(), font.getBestCmap()[mark]
    bounds, pen = BoundsPen(glyphs), PlainPen(glyphs)
    glyphs[name].draw(bounds)
    x0, y0, x1, y1 = bounds.bounds
    scale = height / (y1 - y0)
    for x in (200, 500, 800):
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x - (x0 + x1) / 2 * scale, y1 * scale)))
    return "".join(pen.out)


def main():
    PIECES.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        packs = list(pool.map(lambda n: pack(f"site/plugins/elements/elements-{n}.json.gz"), PACKS))
        sets = list(pool.map(lambda n: pack(f"site/plugins/lettersets/{n}.json.gz"), LETTERS))
        notices = list(pool.map(lambda n: fetch(f"src/draw/vendor-notices/{n}-CC0.txt"), ("luidl-huber-ornaments", "british-library-letters")))
    found = {item["id"]: item for data in packs for item in data["items"]}
    index = []

    def piece(slug, name, use, width, height, path):
        (PIECES / f"{slug}.svg").write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}"><path d="{path}"/></svg>\n', encoding="utf8", newline="\n"
        )
        index.append({"id": slug, "name": name, "use": use, "w": width, "h": height})

    noto = TTFont(io.BytesIO(urllib.request.urlopen(NOTO, timeout=60).read()))
    for slug, name, height, mark in TYPED:
        piece(slug, name, "scene", 1000, height, typed(noto, height, mark))
    for slug, name in OTHERS.items():
        width, height = re.search(r'width="(\d+)" height="(\d+)"', (PIECES / f"{slug}.svg").read_text(encoding="utf8")).groups()
        index.append({"id": slug, "name": name, "use": "head", "w": int(width), "h": int(height)})
    for use, picks in (("scene", SCENES), ("head", HEADS), ("tail", TAILS)):
        for source, name in picks.items():
            item = found[source]
            piece(source, name, use, int(item["w"]), int(item["h"]), checked(item["path"]))
    for slug, name, use in OTHERS_BY_USE:
        width, height = re.search(r'width="(\d+)" height="(\d+)"', (PIECES / f"{slug}.svg").read_text(encoding="utf8")).groups()
        index.append({"id": slug, "name": name, "use": use, "w": int(width), "h": int(height)})
    for stale in {path.stem for path in PIECES.glob("*.svg")} - {row["id"] for row in index}:
        (PIECES / f"{stale}.svg").unlink()
    INDEX.write_text("[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in index) + "\n]\n", encoding="utf8", newline="\n")
    for (name, title), data in zip(LETTERS.items(), sets):
        missing = build_font(name, title, data)
        if missing:
            print(f"{name}: no drawing for {' '.join(missing)}")
    for folder in (ROOT / "public/ornaments", FONTS / "licenses"):
        (folder / "rapier-CC0.txt").write_bytes(b"\n\n".join(notices))
    print(f"{len(index)} pieces, {len(sets)} letter sets")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    main()
