"""Build the small font that the typed scene break marks are set in.

Most e-readers have no font with fleurons, florettes or the asterism, and show an
empty box instead. So the marks offered in Settings > Ornaments are drawn from
three Noto fonts, all under the SIL Open Font License 1.1, and put into one small
font that Novel Surgeon carries inside every e-book and Word file that uses them:

- Noto Sans Symbols 2: every mark except the two below
- Noto Serif: the asterism (U+2042)
- Noto Sans Symbols: the fleur-de-lis (U+269C)

The fonts come unmodified from Google's font repository (https://github.com/google/fonts).
The result is public/fonts/symbols/scene-marks.ttf, with its license beside it.
Keep CODEPOINTS in step with SCENE_TEXT in src/model/ornaments.ts.

Usage (needs the fonttools package): python scripts/build_scene_font.py
"""

import io
import urllib.request
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "fonts" / "symbols"
BASE = "https://raw.githubusercontent.com/google/fonts/main/ofl"
SOURCES = {
    "symbols2": f"{BASE}/notosanssymbols2/NotoSansSymbols2-Regular.ttf",
    "serif": f"{BASE}/notoserif/NotoSerif%5Bwdth%2Cwght%5D.ttf",
    "symbols": f"{BASE}/notosanssymbols/NotoSansSymbols%5Bwght%5D.ttf",
}
LICENSES = [f"{BASE}/notosanssymbols2/OFL.txt", f"{BASE}/notoserif/OFL.txt"]

# Each mark, and the font it is taken from.
CODEPOINTS = {
    0x2042: "serif",  # asterism
    0x2766: "symbols2",  # floral heart
    0x2767: "symbols2",  # rotated floral heart bullet
    0x2619: "symbols2",  # reversed rotated floral heart bullet
    0x2726: "symbols2",  # black four pointed star
    0x2727: "symbols2",  # white four pointed star
    0x2735: "symbols2",  # eight pointed pinwheel star
    0x274B: "symbols2",  # heavy eight teardrop-spoked propeller asterisk
    0x25C6: "symbols2",  # black diamond
    0x25C7: "symbols2",  # white diamond
    0x2756: "symbols2",  # black diamond minus white x
    0x273D: "symbols2",  # heavy teardrop-spoked asterisk
    0x2740: "symbols2",  # white florette
    0x273F: "symbols2",  # black florette
    0x2741: "symbols2",  # eight petalled outlined black florette
    0x269C: "symbols",  # fleur-de-lis
}

FAMILY = "Novel Surgeon Scene Marks"


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; scene-font-build)"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def main():
    fonts = {key: TTFont(io.BytesIO(fetch(url))) for key, url in SOURCES.items()}
    for font in fonts.values():
        assert font["head"].unitsPerEm == 1000
    glyphs, metrics, cmap = {}, {}, {}
    empty = TTGlyphPen(None).glyph()
    glyphs[".notdef"], metrics[".notdef"] = empty, (500, 0)
    glyphs["space"], metrics["space"] = empty, (260, 0)
    cmap[0x20] = "space"
    for code, key in CODEPOINTS.items():
        font = fonts[key]
        source = font.getBestCmap()[code]
        # The variable fonts are read at their default, the regular weight.
        glyph_set = font.getGlyphSet()
        # Components point at glyphs this font won't have, so they are drawn out in full.
        recording = DecomposingRecordingPen(glyph_set)
        glyph_set[source].draw(recording)
        pen, bounds = TTGlyphPen(None), BoundsPen(None)
        recording.replay(pen)
        recording.replay(bounds)
        name = f"uni{code:04X}"
        glyphs[name] = pen.glyph()
        metrics[name] = (font["hmtx"][source][0], round(bounds.bounds[0]) if bounds.bounds else 0)
        cmap[code] = name
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(list(glyphs))
    builder.setupCharacterMap(cmap)
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics(metrics)
    builder.setupHorizontalHeader(ascent=1069, descent=-293)
    builder.setupNameTable({
        "copyright": "Copyright 2022 The Noto Project Authors (https://github.com/notofonts/symbols, https://github.com/notofonts/latin-greek-cyrillic)",
        "familyName": FAMILY, "styleName": "Regular", "uniqueFontIdentifier": f"{FAMILY} 1.0", "fullName": FAMILY,
        "psName": "NovelSurgeonSceneMarks-Regular", "version": "Version 1.0",
        "licenseDescription": "This Font Software is licensed under the SIL Open Font License, Version 1.1.",
        "licenseInfoURL": "https://openfontlicense.org",
    })
    builder.setupOS2(ulCodePageRange1=1, fsSelection=64, achVendID="NSRG", sTypoAscender=1069, sTypoDescender=-293, sTypoLineGap=0, usWinAscent=1069, usWinDescent=293, fsType=0)
    builder.setupPost()
    # A fixed date, so the same source always gives the same file.
    builder.font["head"].created = builder.font["head"].modified = 3818000000
    OUT.mkdir(parents=True, exist_ok=True)
    builder.save(OUT / "scene-marks.ttf")
    # The two license files differ only in the projects they name; the Symbols one names the source of all but one mark.
    texts = [fetch(url).decode("utf8") for url in LICENSES]
    serif_copyright = texts[1].splitlines()[0]
    license_text = texts[0].replace("\n\nThis Font Software", f"\n{serif_copyright}\n\nThis Font Software", 1)
    (OUT / "scene-marks-OFL.txt").write_text(license_text, encoding="utf8", newline="\n")
    print(f"Wrote {OUT / 'scene-marks.ttf'} ({(OUT / 'scene-marks.ttf').stat().st_size} bytes, {len(CODEPOINTS)} marks)")


if __name__ == "__main__":
    main()
