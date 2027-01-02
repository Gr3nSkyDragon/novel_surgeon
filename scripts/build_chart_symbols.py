"""Makes the chart maker's stars, suns, deep sky, and planets (public/charts/symbols).

Nothing here is drawn by this script. It only cuts out what people made:

Usage: python scripts/build_chart_symbols.py <prints> <clipart> <font>

<prints> holds Trouvelot's prints from Wikimedia Commons, 1920 dots wide, as
cluster.jpg, comet.jpg, eclipse.jpg, jupiter.jpg, saturn.jpg, mars.jpg, and
moon.jpg. <clipart> holds the Openclipart pictures, as <number>.png, 2400 dots
on the long side. <font> is NotoSansSymbols2-Regular.ttf from
https://github.com/google/fonts. public/charts/README.md names each one.
Needs Pillow, numpy, and fonttools.

In a cutout that takes the writer's color, white is where the color goes and
black is the line over it.
"""
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.append(str(Path.home() / "AppData/Roaming/Python/Python313/site-packages")) if sys.flags.isolated else None
import numpy as np
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "public" / "charts" / "symbols"
MARKS = HERE / "src" / "model" / "data" / "chartMarks.json"
PIECES = HERE / "public" / "ornaments" / "pieces"
LONG = 800

# Look, and the picture it is cut from. "lines" are black lines around open paper, "shape" is one solid color.
LINES = {"sun": "249520", "sun-emblem": "320183", "sun-flames": "319873", "sun-uruguay": "249205", "craters": "326068"}
SHAPES = {"sun-disc": "212635", "sun-plain": "196027", "sun-wheel": "318933"}
# Each planet of 326063: the part of the picture it is in, in shares of its width and height.
PAIR = {"bands": (0.0, 0.085, 1.0, 0.475), "gas": (0.0, 0.66, 1.0, 0.985)}
# Look, print, and the middle and radius of its disc, in dots.
DISCS = {"storm": "jupiter", "land": "mars", "crescent": "moon"}
# Noto's own shapes. The number is how much of its size a mark fills.
GLYPHS = {
    "dot": ("25CF", 0.55), "four": ("2726", 1), "four-open": ("2727", 1), "five": ("2605", 1), "six": ("2736", 1),
    "eight": ("2738", 1), "eight-fine": ("2737", 1), "eight-thin": ("2734", 1), "burst": ("2735", 1), "twelve": ("2739", 1),
    "sixteen": ("273A", 1), "ringed": ("25C9", 0.88), "circled": ("2609", 0.88), "rays": ("2600", 1), "sun-open": ("263C", 1), "comet-mark": ("2604", 1),
}
RAPIER = {"rapier-star": "dividers-293", "rapier-compass": "corners-093", "rapier-fine": "corners-094", "rapier-crossed": "corners-090"}


def outside(solid: Image.Image) -> Image.Image:
    """What can be reached from the edge without crossing anything solid. Found on a small copy, as flooding is slow."""
    small = solid.resize((solid.width // 2, solid.height // 2), Image.BOX)
    room = Image.new("L", (small.width + 2, small.height + 2), 0)
    room.paste(small.point(lambda v: 255 if v > 90 else 0), (1, 1))
    ImageDraw.floodfill(room, (0, 0), 128)
    return room.crop((1, 1, small.width + 1, small.height + 1)).point(lambda v: 255 if v == 128 else 0).resize(solid.size, Image.BILINEAR)


def save(name: str, light: Image.Image, body: Image.Image) -> None:
    box = body.point(lambda v: 255 if v > 12 else 0).getbbox()
    light, body = light.crop(box), body.crop(box)
    picture = Image.merge("RGBA", (light, light, light, body))
    picture.thumbnail((LONG, LONG), Image.LANCZOS)
    picture.save(OUT / f"{name}.webp", quality=88, method=6)
    print(name, picture.size)


def clip(path: Path) -> Image.Image:
    picture = Image.open(path).convert("RGBA")
    picture.thumbnail((1100, 1100), Image.LANCZOS)
    return picture


def lined(name: str, picture: Image.Image, close: int = 5) -> None:
    alpha = picture.getchannel("A")
    ink = ImageChops.multiply(alpha, picture.convert("L").point(lambda v: 255 - min(255, v * 2)))
    # Small gaps in the outline are closed while finding what is inside it.
    wide = alpha.filter(ImageFilter.MaxFilter(close))
    inside = ImageChops.invert(outside(wide)).filter(ImageFilter.MinFilter(close))
    save(name, ImageChops.invert(ink), ImageChops.lighter(inside.filter(ImageFilter.GaussianBlur(0.8)), alpha))


def largest(picture: Image.Image, box) -> Image.Image:
    """The one thing in this part of a picture that is biggest, without the small moons and signs around it."""
    w, h = picture.size
    part = picture.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
    alpha = part.getchannel("A").filter(ImageFilter.MaxFilter(5)).point(lambda v: 255 if v > 90 else 0)
    ImageDraw.floodfill(alpha, seed := max(((x, part.height // 2) for x in range(part.width) if alpha.getpixel((x, part.height // 2)) == 255), key=lambda at: -abs(at[0] - part.width // 2)), 128)
    keep = alpha.point(lambda v: 255 if v == 128 else 0)
    part.putalpha(ImageChops.multiply(part.getchannel("A"), keep))
    return part


def grey(path: Path):
    return np.asarray(Image.open(path).convert("L")).astype(np.float32)


def plate(light):
    """The dark picture, without the pale margin it is printed in."""
    rows, columns = (np.where((light < 110).mean(axis=axis) > 0.5)[0] for axis in (1, 0))
    return rows[0] + 12, rows[-1] - 12, columns[0] + 12, columns[-1] - 12


def glowing(name: str, path: Path, weigh, strong: float, dark=None) -> None:
    """Light on a dark ground: how light it is becomes how solid it is. `weigh` fades out what lies around it."""
    light = grey(path)
    top, bottom, left, right = plate(light)
    part = light[top:bottom, left:right]
    y, x = np.mgrid[0 : part.shape[0], 0 : part.shape[1]]
    base = np.percentile(part, 30)
    body = np.clip((part - base) / (np.percentile(part, 99.8) - base) * strong, 0, 1) * weigh(x / part.shape[1], y / part.shape[0], part.shape[1] / part.shape[0])
    shade = np.full(part.shape, 255.0)
    if dark:
        cx, cy, r = dark(part)
        disc = np.clip(r - np.hypot(x - cx, y - cy) + 0.5, 0, 1)
        body, shade = np.maximum(body, disc), shade * (1 - disc)
    save(name, Image.fromarray(shade.astype(np.uint8)), Image.fromarray((body * 255).astype(np.uint8)))


def painted(name: str, path: Path, mask) -> None:
    picture = Image.open(path).convert("RGB")
    top, bottom, left, right = plate(grey(path))
    picture = picture.crop((left, top, right, bottom))
    body = mask(np.asarray(picture.getchannel("R")).astype(np.float32))
    picture.putalpha(body)
    picture = picture.crop(body.getbbox())
    picture.thumbnail((LONG, LONG), Image.LANCZOS)
    picture.save(OUT / f"{name}.webp", quality=88, method=6)
    print(name, picture.size)


def disc(part, over: float, round_=False):
    """The round thing in a print. Jupiter is wider than it is tall, so each way is measured alone. The moon is `round_`, as its dark side runs into the night."""
    solid = (part > over) & (part < 250)
    rows, columns = (np.where(solid.mean(axis=axis) > 0.06)[0] for axis in (1, 0))
    (y0, y1), (x0, x1) = (rows[0], rows[-1]), (columns[0], columns[-1])
    if round_:
        y1 = y0 + x1 - x0
    y, x = np.mgrid[0 : part.shape[0], 0 : part.shape[1]]
    wide, high = (x1 - x0) / 2, (y1 - y0) / 2
    print("  disc", part.shape, (x0 + x1) // 2, (y0 + y1) // 2, wide, high)
    out = np.hypot((x - (x0 + x1) / 2) / wide, (y - (y0 + y1) / 2) / high)
    return Image.fromarray((np.clip((0.995 - out) * wide, 0, 1) * 255).astype(np.uint8))


def ringed(part):
    solid = Image.fromarray(((part > 62) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(5))
    return solid.filter(ImageFilter.MinFilter(7)).filter(ImageFilter.GaussianBlur(1))


def marks(font: Path) -> None:
    face = TTFont(font)
    glyphs, names = face.getGlyphSet(), face.getBestCmap()
    listed = {}
    for look, (code, fills) in GLYPHS.items():
        name = names[int(code, 16)]
        pen, bounds = SVGPathPen(glyphs), BoundsPen(glyphs)
        glyphs[name].draw(pen)
        glyphs[name].draw(bounds)
        x0, y0, x1, y1 = bounds.bounds
        listed[look] = {"d": pen.getCommands(), "x": (x0 + x1) / 2, "y": (y0 + y1) / 2, "r": round(max(x1 - x0, y1 - y0) / 2 / fills, 1), "up": True}
    # A five-pointed star turns around its middle, which is lower than the middle of its box.
    five = listed["five"]
    five["y"] = round(five["y"] + five["r"] * (1 / 1.902 * 2 * 0.9511 - 1) - five["r"] * 0.1, 1)
    for look, piece in RAPIER.items():
        svg = (PIECES / f"{piece}.svg").read_text()
        w, h = map(float, re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg).groups())
        listed[look] = {"d": " ".join(re.findall(r'\bd="([^"]+)"', svg)), "x": w / 2, "y": h / 2, "r": max(w, h) / 2}
    MARKS.write_text(json.dumps(listed, indent=1) + "\n", newline="\n")


ease = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))


def around(cx, cy, wide, high):
    return lambda x, y, flat: ease((1 - np.hypot((x - cx) * flat / wide, (y - cy) / high)) * 2.2)


def tail(x, y, flat):
    """Along the comet, from its head up to where the print ends."""
    along = np.clip((0.755 - y) / 0.755, 0, 1)
    middle, wide = 0.769 - along * 0.235, 0.05 + along * 0.115
    return ease((1 - np.abs(x - middle) / wide) * 2) * ease((0.79 - y) * 25) * ease(y * 5)


def make(look: str, prints: Path, art: Path) -> None:
    if look in LINES:
        lined(look, clip(art / f"{LINES[look]}.png"), 9 if look == "sun" else 5)
    elif look in SHAPES:
        alpha = clip(art / f"{SHAPES[look]}.png").getchannel("A")
        save(look, Image.new("L", alpha.size, 255), alpha)
    elif look == "sun-waves":
        # A sun and a Saturn left open on black plates: the plate is taken away.
        plated = clip(art / "291292.png").getchannel("A")
        x0, y0, x1, y1 = plated.getbbox()
        sun = ImageChops.invert(plated.crop((x0 + 12, y0 + 12, x1 - 12, y1 - 12)))
        save(look, Image.new("L", sun.size, 255), sun)
    elif look == "saturn-drawn":
        plated = clip(art / "309851.png").getchannel("A")
        bare = ImageChops.invert(plated.crop((16, 30, plated.width - 16, plated.height - 30)))
        save(look, bare, ImageChops.invert(outside(bare)).filter(ImageFilter.GaussianBlur(0.8)))
    elif look in PAIR:
        lined(look, largest(Image.open(art / "326063.png").convert("RGBA"), PAIR[look]), 7)
    elif look == "cluster":
        glowing(look, prints / "cluster.jpg", around(0.5, 0.5, 0.56, 0.5), 0.95)
    elif look == "comet":
        glowing(look, prints / "comet.jpg", tail, 1.5)
    elif look == "hole":
        glowing(look, prints / "eclipse.jpg", around(0.5, 0.5, 0.68, 0.5), 1.35, lambda part: (0.5 * part.shape[1], 0.5 * part.shape[0], 0.15 * part.shape[0]))
    elif look == "saturn":
        painted(look, prints / "saturn.jpg", ringed)
    else:
        painted(look, prints / f"{DISCS[look]}.jpg", lambda part: disc(part, 34 if look == "crescent" else 60, look == "crescent"))


if __name__ == "__main__":
    prints, art, font = map(Path, sys.argv[1:4])
    OUT.mkdir(parents=True, exist_ok=True)
    marks(font)
    looks = sys.argv[4:] or [*LINES, *SHAPES, "sun-waves", "saturn-drawn", *PAIR, "cluster", "comet", "hole", "saturn", *DISCS]
    with ProcessPoolExecutor(4) as pool:
        for look, work in [(look, pool.submit(make, look, prints, art)) for look in looks]:
            if work.exception():
                print(look, "failed:", repr(work.exception()))
