"""Makes the typefaces a book can be set in (public/fonts/text), and the ones from K. M. Alexander.

Usage: python scripts/build_text_fonts.py <downloads>

<downloads> holds, from https://github.com/google/fonts (ofl/ebgaramond,
ofl/cormorantgaramond, ofl/crimsonpro, ofl/librecaslontext, ofl/vollkorn,
ofl/alegreya, ofl/literata, ofl/imfellenglish, ofl/sortsmillgoudy, and
ofl/stardosstencil), the files named below and each one's OFL.txt as
<name>-OFL.txt, and from https://kmalexander.com/free-stuff/typefaces/
the .otf files of Kauffer Hand and Myer Scratch.

Libre Baskerville's license reserves its name for copies nobody has changed, so
its four files are the ones Google makes, as they are in the npm package
@expo-google-fonts/libre-baskerville.

E-readers and Word want one file for each style, so those that come as one
adjustable file are cut into four, with the alphabets of Europe and their small
capitals and figures. Needs fonttools.
"""
import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent / "public" / "fonts"
TEXT = ROOT / "text"
FROM = Path(sys.argv[1])
# Latin, its accents, Greek, Cyrillic, punctuation, money, arrows, and ligatures.
LETTERS = [*range(0x20, 0x250), *range(0x2B0, 0x530), *range(0x1E00, 0x2070), *range(0x2070, 0x2200), 0x2212, 0x25CA, 0x2766, 0x2767, *range(0xFB00, 0xFB07)]


def name_as(font: TTFont, family: str, style: str) -> None:
    table = font["name"]
    table.names = [record for record in table.names if record.nameID in (0, 5, 7, 8, 9, 11, 13, 14)]
    for which, value in ((1, family), (2, style), (3, f"{family} {style}"), (4, f"{family} {style}"), (6, f"{family}-{style}".replace(" ", ""))):
        table.setName(value, which, 3, 1, 0x409)
    bold, italic = "Bold" in style, "Italic" in style
    font["OS/2"].fsSelection = (font["OS/2"].fsSelection & ~0b1100001) | (italic << 0) | (bold << 5) | ((not bold and not italic) << 6)
    font["OS/2"].usWeightClass = 700 if bold else 400
    font["head"].macStyle = bold | (italic << 1)


def styles(name: str, family: str) -> None:
    for file, slant in ((f"{name}.ttf", ""), (f"{name}i.ttf", "Italic")):
        for weight, thick in ((400, ""), (700, "Bold")):
            source = TTFont(FROM / file)
            # Drawn for the size of a book's text, where a typeface changes with its size.
            sizes = {"opsz": 12} if any(axis.axisTag == "opsz" for axis in source["fvar"].axes) else {}
            font = instancer.instantiateVariableFont(source, {"wght": weight, **sizes})
            options = subset.Options(layout_features=[*subset.Options().layout_features, "smcp", "c2sc", "onum", "lnum", "tnum", "pnum"], name_IDs=["*"], notdef_outline=True)
            cut = subset.Subsetter(options)
            cut.populate(unicodes=LETTERS)
            cut.subset(font)
            style = f"{thick} {slant}".strip() or "Regular"
            name_as(font, family, style)
            font.save(TEXT / f"{family.lower().replace(' ', '-')}-{style.lower().replace(' ', '-')}.ttf")


def curved(source: Path, target: Path, family: str) -> None:
    """The same letters in TrueType outlines, which e-readers and Word take."""
    font = TTFont(source)
    order, drawn = font.getGlyphOrder(), font.getGlyphSet()
    glyphs = {}
    for glyph in order:
        pen = TTGlyphPen(drawn)
        drawn[glyph].draw(Cu2QuPen(pen, font["head"].unitsPerEm / 1000, reverse_direction=True))
        glyphs[glyph] = pen.glyph()
    font["loca"] = newTable("loca")
    font["glyf"] = glyf = newTable("glyf")
    glyf.glyphOrder, glyf.glyphs = order, glyphs
    for glyph in order:
        width, _ = font["hmtx"][glyph]
        glyphs[glyph].recalcBounds(glyf)
        font["hmtx"][glyph] = (width, getattr(glyphs[glyph], "xMin", 0))
    font["maxp"].tableVersion = 0x00010000
    for field in ("maxZones", "maxTwilightPoints", "maxStorage", "maxFunctionDefs", "maxInstructionDefs", "maxStackElements", "maxSizeOfInstructions", "maxComponentElements"):
        setattr(font["maxp"], field, 1 if field == "maxZones" else 0)
    font["post"].formatType = 3.0
    for table in ("CFF ", "VORG", "DSIG"):
        if table in font:
            del font[table]
    font.sfntVersion = "\0\1\0\0"
    name_as(font, family, "Regular")
    font.save(target)


(TEXT / "licenses").mkdir(parents=True, exist_ok=True)
styles("ebg", "EB Garamond")
styles("cor", "Cormorant Garamond")
styles("crimson", "Crimson Pro")
styles("caslon", "Libre Caslon Text")
styles("vollkorn", "Vollkorn")
styles("alegreya", "Alegreya")
styles("literata", "Literata")
for weight, slant, style in ((400, "", "regular"), (400, "_Italic", "italic"), (700, "", "bold"), (700, "_Italic", "bold-italic")):
    shutil.copy(FROM / f"basker-{weight}{slant}.ttf", TEXT / f"libre-baskerville-{style}.ttf")
shutil.copy(FROM / "fell.ttf", TEXT / "im-fell-english-regular.ttf")
shutil.copy(FROM / "felli.ttf", TEXT / "im-fell-english-italic.ttf")
shutil.copy(FROM / "goudy.ttf", TEXT / "sorts-mill-goudy-text-regular.ttf")
shutil.copy(FROM / "goudyi.ttf", TEXT / "sorts-mill-goudy-text-italic.ttf")
for name, file in (("ebg", "eb-garamond"), ("cor", "cormorant-garamond"), ("fell", "im-fell-english"), ("goudy", "sorts-mill-goudy-text"), ("crimson", "crimson-pro"), ("basker", "libre-baskerville"), ("caslon", "libre-caslon-text"), ("vollkorn", "vollkorn"), ("alegreya", "alegreya"), ("literata", "literata")):
    shutil.copy(FROM / f"{name}-OFL.txt", TEXT / "licenses" / f"{file}.txt")
shutil.copy(FROM / "stardos.ttf", ROOT / "dropcaps" / "stardos-stencil.ttf")
shutil.copy(FROM / "stardos-OFL.txt", ROOT / "dropcaps" / "licenses" / "stardos-stencil.txt")
shutil.copy(TEXT / "cormorant-garamond-bold.ttf", ROOT / "dropcaps" / "cormorant-garamond.ttf")
shutil.copy(FROM / "cor-OFL.txt", ROOT / "dropcaps" / "licenses" / "cormorant-garamond.txt")
curved(FROM / "KaufferHand-Title.otf", ROOT / "dropcaps" / "kauffer-hand-title.ttf", "Kauffer Hand Title")
curved(FROM / "KaufferHand.otf", ROOT / "maps" / "kauffer-hand.ttf", "Kauffer Hand")
curved(FROM / "KaufferHand-Italic.otf", ROOT / "maps" / "kauffer-hand-italic.ttf", "Kauffer Hand Italic")
curved(FROM / "MyerScratch.otf", ROOT / "maps" / "myer-scratch.ttf", "Myer Scratch")
