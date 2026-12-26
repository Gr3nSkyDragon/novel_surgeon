"""Make illustrated initials easier to read at the size of a drop cap.

Run once after build_ornaments.py, which writes the fonts afresh (needs numpy,
pillow, fonttools, and potracer):

- in the sets with a heavy black letter on a dark ground, the letter gets white
  space all around it and the ornament behind it is drawn finer;
- Art Nouveau's B and D, which came from another alphabet, are drawn on the
  ground the rest of the set shares.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import potrace
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

FONTS = Path(__file__).resolve().parent.parent / "public/fonts/dropcaps"
CAPITALS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
EDGE, SIDE = 40, 1120
# How thick a stroke is the letter's (to find it, and to be sure of it), the white around it, how much finer the ornament gets, and how wide a frame stays as it was.
DARK = {"behrens-1908": (24, 38, 24, 5, 0), "gothic-1880": (17, 28, 24, 5, 105)}
discs = {}


def disc(r):
    if r not in discs:
        y, x = np.ogrid[:SIDE, :SIDE]
        y, x = np.minimum(y, SIDE - y), np.minimum(x, SIDE - x)
        discs[r] = np.fft.rfft2((x * x + y * y <= r * r).astype(np.float32))
    return discs[r]


def grow(m, r):
    return np.fft.irfft2(np.fft.rfft2(m.astype(np.float32)) * disc(r), (SIDE, SIDE)) > 0.5


def shrink(m, r):
    return ~grow(~m, r)


def opened(m, r):
    return grow(shrink(m, r), r)


def letter_in(m, r, sure):
    """The strokes at least 2r wide that hang together with one at least 2*sure wide."""
    wide = opened(m, r)
    found = shrink(m, sure)
    while True:
        more = grow(found, 14) & wide
        if more.sum() - found.sum() < 50:
            return opened(grow(more, r // 2 + 4) & m, 8)
        found = more


def picture(name, letter):
    font = ImageFont.truetype(str(FONTS / f"initials-{name}.ttf"), 1000)
    left, top, *_ = font.getbbox(letter)
    image = Image.new("L", (SIDE, SIDE), 0)
    ImageDraw.Draw(image).text((EDGE - left, EDGE - top), letter, font=font, fill=255)
    return np.array(image) > 127, left - EDGE, font.getmetrics()[0] - top + EDGE


def outline(m, dx, top):
    pen = TTGlyphPen(None)
    to = Cu2QuPen(pen, 1.0)
    at = lambda p: (round(p.x + dx), round(top - p.y))
    # The tracer takes ink as False.
    for curve in potrace.Bitmap(~m).trace(turdsize=60, opttolerance=0.6):
        to.moveTo(at(curve.start_point))
        for part in curve.segments:
            if part.is_corner:
                to.lineTo(at(part.c))
                to.lineTo(at(part.end_point))
            else:
                to.curveTo(at(part.c1), at(part.c2), at(part.end_point))
        to.closePath()
    return pen.glyph()


def cleared(job):
    name, letter = job
    r, sure, white, finer, frame = DARK[name]
    m, dx, top = picture(name, letter)
    shape = letter_in(m, r, sure)
    ground = opened(shrink(m & ~grow(shape, white), finer), 2)
    if frame:
        ys, xs = np.where(m)
        inside = np.zeros_like(m)
        inside[ys.min() + frame : ys.max() - frame, xs.min() + frame : xs.max() - frame] = True
        ground |= m & ~inside & ~grow(shape, white)
    return name, letter, outline(shape | ground, dx, top)


def nouveau():
    shown = [picture("nouveau-initials", letter) for letter in "EFHIKLMNPTUVXYZ"]
    ground = sum(m.astype(int) for m, *_ in shown) >= len(shown) * 0.45
    _, dx, top = shown[0]
    ys, xs = np.where(ground)
    y0, y1, x0 = ys.min() + 70, ys.max() - 70, xs.min() + 190
    stroke, high = 108, y1 - y0
    made = []
    for letter in "BD":
        image = Image.new("L", (SIDE, SIDE), 0)
        pen = ImageDraw.Draw(image)

        def bowl(a, b, right):
            half = (b - a) // 2
            for grown, ink in ((0, 255), (stroke, 0)):
                box = (x0 + grown, a + grown, right - grown, b - grown)
                pen.rounded_rectangle(box, max(1, half - grown - 2), fill=ink, corners=(False, True, True, False))

        if letter == "D":
            bowl(y0, y1, x0 + 660)
        else:
            middle = y0 + int(high * 0.47)
            bowl(middle - stroke // 2, y1, x0 + 590)
            upper = Image.new("L", (SIDE, SIDE), 0)
            pen, lower = ImageDraw.Draw(upper), image
            bowl(y0, middle + stroke // 2, x0 + 540)
            image = Image.fromarray(np.maximum(np.array(lower), np.array(upper)))
        shape = np.array(image) > 127
        made.append(("nouveau-initials", letter, outline((ground & ~grow(shape, 12)) | (grow(shape, 14) & ~shape), dx, top)))
    return made


if __name__ == "__main__":
    with ProcessPoolExecutor(6) as pool:
        done = list(pool.map(cleared, [(name, letter) for name in DARK for letter in CAPITALS]))
    done += nouveau()
    for name in {item[0] for item in done}:
        path = FONTS / f"initials-{name}.ttf"
        font = TTFont(path, recalcTimestamp=False)
        for _, letter, glyph in (item for item in done if item[0] == name):
            glyph.recalcBounds(font["glyf"])
            font["glyf"][letter] = glyph
            font["hmtx"][letter] = (font["hmtx"][letter][0], glyph.xMin)
        font.save(path)
        print(name, path.stat().st_size // 1024, "KB")
