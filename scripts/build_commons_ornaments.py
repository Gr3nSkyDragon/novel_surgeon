"""Build the headpieces, tailpieces and scene breaks taken from Wikimedia Commons.

Each piece below is a file on Wikimedia Commons (https://commons.wikimedia.org) in one of
these categories: Typographic ornaments in SVG, SVG text dividers, Fleurons in SVG. Only
files marked public domain or CC0 are used, so a book never needs to credit them. The
script asks Commons for each file's license again and stops if one has changed.

Commons draws each file as a picture, which is then traced into one-color outlines like
the rest of the ornaments, so it takes any color and prints sharply. Writes
public/ornaments/pieces/commons-*.svg. build_ornaments.py lists them, reading their
sizes from the files: run this one first. Takes a few minutes.
Needs the fonttools, pillow, numpy and potracer packages:
  python scripts/build_commons_ornaments.py
"""

import io
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://commons.wikimedia.org/w/api.php"
# Wikimedia asks scripts to name themselves: https://meta.wikimedia.org/wiki/User-Agent_policy
AGENT = {"User-Agent": "NovelSurgeonOrnamentBuild/1.0 (https://www.mediawiki.org/wiki/API:Etiquette) python"}
FREE = {"Public domain", "CC0", "No restrictions"}

# Commons file, the id here, its name in Settings, and what it is used for.
PIECES_FROM_COMMONS = [
    # Headpieces
    ("1552 grotesque headpiece.svg", "grotesque-1552", "Grotesque, 1552", "head"),
    ("Agricultural headpiece by Heinrich Vogeler.svg", "harvesters", "Harvesters", "head"),
    ("Arabesque headpiece from Serlio 1551.svg", "serlio-band", "Serlio arabesque", "head"),
    ("Basket headpiece by P.-Eug. Vibert.svg", "flower-basket", "Vibert basket", "head"),
    ("Book decoration BPPvii.svg", "scrolled-band", "Scrolled band", "head"),
    ("Bookman Ornament 4858 (bookshelf).svg", "bookshelf", "Bookshelf", "head"),
    ("Bookman Ornament 7242 (bookshelf).svg", "griffins-books", "Griffins and books", "head"),
    ("Bookman Ornament 8401 (hourglass and book).svg", "hourglass-book", "Hourglass and book", "head"),
    ("Cecil Rhodes will cover fleuron.svg", "nouveau-crest", "Art Nouveau crest", "head"),
    ("Cleland ornament 7201 (grotesque with cherubs).svg", "cherubs-urn", "Cherubs and urn", "head"),
    ("Cleland ornament 9616 (wreath with ribbons).svg", "wreath-ribbons", "Wreath and ribbons", "head"),
    ("Crown tailpiece, Velhagen & Klasings Monatshefte, 1911–1912, 01.svg", "crown", "Crown", "head"),
    ("De Vinne foliage tracery headpiece.svg", "foliage-tracery", "Foliage tracery", "head"),
    ("Dragon-slayer headpiece.svg", "dragon-slayer", "Dragon-slayer", "head"),
    ("English Illustrated Magazine grotesque headpice.svg", "knotted-beasts", "Knotted beasts", "head"),
    ("Foliage headpiece 2 by P.-Eug. Vibert.svg", "vibert-foliage", "Vibert foliage", "head"),
    ("Grotesque foliage with horizontal lines.svg", "grotesque-foliage", "Grotesque foliage", "head"),
    ("Harpel’s train ornament 119.svg", "steam-train", "Steam train", "head"),
    ("Headpiece with cranes by Robert Engels.svg", "cranes", "Cranes", "head"),
    ("Headpiece with spiderweb and roses.svg", "spiderweb-roses", "Spiderweb and roses", "head"),
    ("Headpiece, Deutsche Kunst und Dekoration, 1902.svg", "jugendstil-band", "Jugendstil band", "head"),
    ("Hungarian Art Nouveau floral headpiece, 1901, 01.svg", "hungarian-flowers", "Hungarian flowers", "head"),
    ("Jugendstil title frame, 1902.svg", "jugendstil-fan", "Jugendstil fan", "head"),
    ("Medea (Webster 1868) p5.svg", "flower-vine", "Flower vine", "head"),
    ("OFFT D019 Page decoration.svg", "fairy-castle", "Fairy castle", "head"),
    ("OFFT D087 Good Little Henry trace.svg", "mountain-arch", "Mountain arch", "head"),
    ("Ornament with candelabra and fruit bowls, 1912.svg", "candelabra", "Candelabra", "head"),
    ("Peacock headpiece by Heinrich Vogeler, 1902.svg", "peacock-frieze", "Peacock frieze", "head"),
    ("Revue de photographie floral headpiece 01.svg", "flower-frieze", "Flower frieze", "head"),
    ("Sailing headpiece by Heinrich Vogeler.svg", "sails-poplars", "Sails and poplars", "head"),
    ("Tailpiece, Velhagen & Klasings Monatshefte, 1912–1913, 01.svg", "lace-band", "Lace band", "head"),
    ("The Wish fleuron.svg", "scroll-frieze", "Scroll frieze", "head"),
    ("Trophées de gloire headpiece with sea and forts.svg", "harbor", "Harbor", "head"),
    ("Violet headpiece by P.-Eug. Vibert.svg", "violets", "Violets", "head"),
    # Tailpieces
    ("Adam Asnyk grafika 3.svg", "scroll-fleuron", "Scroll fleuron", "tail"),
    ("AnathomiaAMaisCorrecta Tailpiece1.svg", "pen-flourish", "Calligraphic flourish", "tail"),
    ("Antologia poetów obcych p0012.svg", "flower-spray", "Flower spray", "tail"),
    ("Arabesque tailpiece from Serlio 1551.svg", "serlio-pendant", "Serlio pendant", "tail"),
    ("Bookman Ornament 14401 (books, branch, candle).svg", "books-candle", "Books and candle", "tail"),
    ("Chappell & Co fleuron.svg", "leaf-cluster", "Leaf cluster", "tail"),
    ("Coupe de Lingerie - 016.svg", "acanthus", "Acanthus", "tail"),
    ("Cul-de-lampe à la pomme de pin.svg", "pine-cone", "Pine cone", "tail"),
    ("Drama fleuron from Poems, Letters, etc., etc. Ascribed to Robert Burns. 1809.svg", "drama-masks", "Masks of drama", "tail"),
    ("Es ist ein Ros entsprungen-0005 decoration.svg", "rule-scroll", "Rule and scroll", "tail"),
    ("Es ist ein Ros entsprungen-0006 decoration.svg", "rule-heart", "Rule and heart", "tail"),
    ("Feyrabendt endpiece, 1583.svg", "endpiece-1583", "Endpiece, 1583", "tail"),
    ("Finis from Pantographia.svg", "finis", "Finis", "tail"),
    ("Foliage tailpiece by P.-Eug. Vibert.svg", "vibert-leaves", "Vibert leaves", "tail"),
    ("Grotesque tailpiece from Arboretum sacrum.svg", "grotesque-mask", "Grotesque mask", "tail"),
    ("Grotesque tailpiece, 1580.svg", "grotesque-1580", "Grotesque, 1580", "tail"),
    ("Homaranismo-hilelismo-01.svg", "arrowed-scroll", "Arrowed scroll", "tail"),
    ("Introduction page-end fleuron.svg", "satyr", "Satyr", "tail"),
    ("J. Howe & Co. books, 1830.svg", "open-book", "Open book", "tail"),
    ("J. Howe & Co. dock with merchandise, 1830.svg", "ship-dock", "Ship at the dock", "tail"),
    ("La juĝo de Oziris 03.svg", "shell", "Scallop", "tail"),
    ("Mythologie illustree 1841 (133918263) fleuron.svg", "feathered-scroll", "Feathered scroll", "tail"),
    ("Open book with candles.svg", "book-candles", "Book and candles", "tail"),
    ("Peacock tailpiece by Heinrich Vogeler, 1902.svg", "peacock", "Peacock", "tail"),
    ("Revue de photographie floral tailpiece 01.svg", "pansies", "Pansies", "tail"),
    ("Revue de photographie floral title.svg", "nouveau-pendant", "Nouveau pendant", "tail"),
    ("SVG Typographic ornament-87.svg", "acanthus-scroll", "Acanthus curl", "tail"),
    ("Shadowland foliage tailpiece.svg", "leaf-garland", "Leaf garland", "tail"),
    ("Tailpiece with bird and fruit by Otto Eckmann.svg", "bird-fruit", "Bird and fruit", "tail"),
    ("Tailpiece, p. 323, from Roma antica, 1661.svg", "cherub-head", "Cherub head", "tail"),
    ("The Star page-end fleuron.svg", "star-leaves", "Star leaves", "tail"),
    ("The Wish page-end fleuron.svg", "lamp", "Lamp", "tail"),
    ("Trophées de gloire floral endpiece.svg", "flower-cartouche", "Flower cartouche", "tail"),
    ("Twentieth Century Ornament 21 (lyre with laurels).svg", "lyre-laurels", "Lyre and laurels", "tail"),
    ("Twentieth Century Ornament 26 (lion facing right).svg", "lion", "Lion", "tail"),
    ("Twentieth Century Ornament 78 (endpiece with winged wheel).svg", "winged-wheel", "Winged wheel", "tail"),
    ("Typographic ornament 01.svg", "lily-fountain", "Lily fountain", "tail"),
    # Scene breaks
    ("Abstract floral dash, Ingall’s.svg", "floral-dash", "Floral dash", "scene"),
    ("Art Nouveau headpiece, 1904.svg", "nouveau-dash", "Nouveau dash", "scene"),
    ("Bajki (Adam Mickiewicz)grafika str 007.svg", "curl-dash", "Curl dash", "scene"),
    ("Barat En passant par la Lorraine separateur.svg", "lorraine-loops", "Lorraine loops", "scene"),
    ("Book decoration BPPxii.svg", "knot-band", "Knot band", "scene"),
    ("CulDeLampe Fleuron.svg", "two-curls", "Two curls", "scene"),
    ("Deco pag5.svg", "scroll-curl", "Scroll curl", "scene"),
    ("Decorative text divider - central flare.svg", "central-flare", "Central flare", "scene"),
    ("Dogmoj-de-hilelismo-02.svg", "dotted-rule", "Beaded rule", "scene"),
    ("Dr Esperanto - Język międzynarodowy page 01.svg", "pen-rule", "Pen nib rule", "scene"),
    ("El la konstituciaj tagoj02.svg", "paired-scrolls", "Paired scrolls", "scene"),
    ("Es ist ein Ros entsprungen-title page decoration 001.svg", "wheel-arrows", "Wheel and arrows", "scene"),
    ("Fleuron5.svg", "fleuron-scroll", "Fleuron scroll", "scene"),
    ("Harpel’s flourish 5.svg", "harpel-flourish", "Harpel flourish", "scene"),
    ("Henryk Sienkiewicz-Humoreski z teki Worszyłły str 365.svg", "leaf-berries", "Leaf and berries", "scene"),
    ("Histoire socialiste-Jean Jaures-Illustration-Fin-Tome I.svg", "wave-knot", "Wave knot", "scene"),
    ("La cuestión catalana, Nuestro Tiempo (mayo de 1903) p. 719.svg", "small-frieze", "Small frieze", "scene"),
    ("Little Red Riding Hood pg 11.svg", "bud-scroll", "Bud scroll", "scene"),
    ("Loop Ornament Black V.svg", "quatrefoil-loops", "Quatrefoil loops", "scene"),
    ("Načepnaść 5 border.svg", "bar-bead", "Bar and bead", "scene"),
    ("Ornament.svg", "wheel-rule", "Wheel rule", "scene"),
    ("Ornamento 4.svg", "laurel-target", "Laurel and target", "scene"),
    ("Osmanlıca matbu ayraç 3.svg", "ottoman-rule", "Ottoman rule", "scene"),
    ("Page12 prefazione del dialetto napoletano.svg", "sprig-chain", "Sprig chain", "scene"),
    ("Pani Anielska page06a.svg", "little-swash", "Little swash", "scene"),
    ("Picturesque New Guinea - Half-title page ornament 2.svg", "leaf-knot", "Leaf knot", "scene"),
    ("Ribbon Ornament Black Left Down.svg", "ribbon-swash", "Ribbon swash", "scene"),
    ("Riom - Les Femmes poètes bretonnes, 1892 (page 26 crop).svg", "breton-scroll", "Breton scroll", "scene"),
    ("Riversdale - Vers l’amour, 1903, ornement p 43 - simple.svg", "iron-scroll", "Iron scroll", "scene"),
    ("Riversdale - Vers l’amour, 1903, ornement simple p 52.svg", "iron-cross", "Iron cross scroll", "scene"),
    ("Stanisław Antoni Wotowski - Tajemnice masonerji i masonów shape 024b.svg", "dot-triangle", "Dot triangle", "scene"),
    ("SéparateurLesRécréationsDeLaCartomancie.svg", "cartomancy-scroll", "Cartomancy scroll", "scene"),
    ("The librarian's copyright companion chapter divsor.svg", "twin-curls", "Twin curls", "scene"),
    ("Władysław Orkan - Nad urwiskiem ornament 007.svg", "arrow-rule", "Arrow rule", "scene"),
    ("Œuvres de Froissart (de Lettenhove) Séparateur 2.svg", "loop-rule", "Loop rule", "scene"),
    ("Ŝirjaev - Forta impreso, 1914 (page 7 crop).svg", "ring-chain", "Ring chain", "scene"),
]

# How wide each kind is drawn by Commons before tracing, and written out.
DRAW_WIDTH = {"head": 1920, "tail": 1280, "scene": 1280}
SAVE_WIDTH = {"head": 2400, "tail": 1600, "scene": 1000}


def fetch(url):
    for _ in range(10):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=90) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            time.sleep(int(error.headers.get("retry-after") or 5) + 1)
    raise RuntimeError(f"Commons kept refusing {url}")


def licenses(titles):
    """Each file's license as Commons states it now, and the address of its page."""
    found = {}
    for start in range(0, len(titles), 40):
        params = {
            "action": "query", "format": "json", "prop": "imageinfo", "iiprop": "extmetadata|url",
            "iiextmetadatafilter": "LicenseShortName", "titles": "|".join(f"File:{title}" for title in titles[start:start + 40]),
        }
        data = json.loads(fetch(f"{API}?{urllib.parse.urlencode(params)}"))
        names = {item["to"]: item["from"] for item in data["query"].get("normalized", [])}
        for page in data["query"]["pages"].values():
            info = (page.get("imageinfo") or [{}])[0]
            title = names.get(page["title"], page["title"]).removeprefix("File:")
            found[title] = (info.get("extmetadata", {}).get("LicenseShortName", {}).get("value"), info.get("descriptionurl"))
        time.sleep(1)
    return found


def trace(title, slug, use):
    # Imported here, so build_ornaments.py can read the list above without these packages.
    import numpy
    import potrace
    from PIL import Image

    from build_headpieces import Outline

    url = f"https://commons.wikimedia.org/wiki/Special:FilePath/{urllib.parse.quote(title)}?width={DRAW_WIDTH[use]}"
    picture = Image.open(io.BytesIO(fetch(url))).convert("LA")
    pixels = numpy.asarray(picture, dtype=float)
    # Ink is whatever is drawn and dark; paper, and white drawn over ink, are not.
    ink = (pixels[..., 1] > 128) & (pixels[..., 0] < 140)
    outline = Outline()
    # The tracer reads an array the way it reads a picture: true is white.
    for curve in potrace.Bitmap(~ink).trace(turdsize=4, opttolerance=0.4):
        outline.move((curve.start_point.x, curve.start_point.y))
        for segment in curve.segments:
            if segment.is_corner:
                outline.line((segment.c.x, segment.c.y))
                outline.line((segment.end_point.x, segment.end_point.y))
            else:
                outline.curve(*((p.x, p.y) for p in (segment.c1, segment.c2, segment.end_point)))
    outline.save(f"commons-{slug}", SAVE_WIDTH[use])


def main():
    titles = [title for title, *_ in PIECES_FROM_COMMONS]
    stated = licenses(titles)
    unfree = [f"{title}: {stated.get(title, ('missing',))[0]}" for title in titles if stated.get(title, (None,))[0] not in FREE]
    if unfree:
        sys.exit("Not public domain or CC0 any more:\n" + "\n".join(unfree))
    # Two at a time, to stay well inside what Commons allows a script.
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda item: trace(item[0], item[1], item[3]), PIECES_FROM_COMMONS))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    main()
