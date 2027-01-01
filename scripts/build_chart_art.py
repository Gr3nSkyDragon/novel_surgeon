"""Makes the chart maker's constellation figures and planets (public/charts).

Usage: python scripts/build_chart_art.py <cards> <planets> [<figure> ...]

<cards> holds the Library of Congress's scans of Urania's Mirror (London, about
1825), engraved by Sidney Hall: the largest copy of each, as <number>.jpg, made
2600 dots long, where <number> is the one in its address,
https://www.loc.gov/item/<number>/.
<planets> holds the "Planets" folder of Kenney's Planets pack
(https://kenney.nl/assets/planets). Needs Pillow, numpy, and opencv-python.

A figure is what is left of a card once the bare paper around it has been
flooded away, so the names and stars beside it go too. `at` is a dot inside each
part of it. `holes` are in paper that it surrounds. `keep` and `cut` are
outlines that part it from a figure it touches. All are shares of the card's
width and height, in hundredths.
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "public" / "charts"
LIST = HERE / "src" / "model" / "data" / "chartArt.json"
FIGURES = json.loads((Path(__file__).resolve().parent / "chartFigures.json").read_text())
LONG = 900


def outline(shape, points):
    mask = np.zeros(shape, np.uint8)
    cv2.fillPoly(mask, [np.array([[x * shape[1] / 100, y * shape[0] / 100] for x, y in points], np.int32)], 255)
    return mask > 0


def figure(card: Path, at, holes=(), keep=None, cut=None, turn=0, close=7, near=17, thin=13, **_):
    image = cv2.imread(str(card))
    shape = image.shape[:2]
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB).astype(np.float32)
    light = lab[..., 0] > 120
    flat = cv2.GaussianBlur(lab, (0, 0), 1.2)
    # Measured from the lightest large tone on the card: the medians are pulled by the figures themselves.
    bare = lab[light]
    counts, edges = np.histogram(bare[:, 0], 64, (120, 255))
    tone = edges[counts.argmax()] + 1
    around = np.abs(bare[:, 0] - tone) < 4
    base = np.array([tone, np.median(bare[around, 1]), np.median(bare[around, 2])])
    off = np.sqrt(((flat[..., 0] - base[0]) * 0.6) ** 2 + ((flat[..., 1] - base[1]) * 1.6) ** 2 + ((flat[..., 2] - base[2]) * 1.1) ** 2)
    # Thin lines of ink count too, however faint.
    line = cv2.GaussianBlur(lab[..., 0], (0, 0), 12) - cv2.GaussianBlur(lab[..., 0], (0, 0), 1.2)
    solid = ((off > near) | (line > 9)).astype(np.uint8)
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close, close)))
    if keep:
        solid[~outline(shape, keep)] = 0
    if cut:
        solid[outline(shape, cut)] = 0
    # The bare paper of a card is its largest clear space.
    count, labels, stats, _ = cv2.connectedComponentsWithStats((solid == 0).astype(np.uint8), connectivity=4)
    gone = labels == 1 + stats[1:, cv2.CC_STAT_AREA].argmax()
    for x, y in holes:
        here = labels[int(y * shape[0] / 100), int(x * shape[1] / 100)]
        if here:
            gone |= labels == here
        else:
            print("  no paper at", card.stem, x, y)
    left = (~gone).astype(np.uint8)
    # Parts it from the thin lines and the names that touch it, and then gives back the edge that this wore away.
    round_ = lambda wide: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (wide, wide))
    left = cv2.dilate(cv2.morphologyEx(left, cv2.MORPH_OPEN, round_(thin)), round_(5)) & left
    count, labels, stats, _ = cv2.connectedComponentsWithStats(left, connectivity=8)
    mask = np.zeros(shape, np.uint8)
    for x, y in at:
        here = labels[int(y * shape[0] / 100), int(x * shape[1] / 100)]
        if here:
            mask[labels == here] = 255
        else:
            print("  nothing at", card.stem, x, y)
    mask = cv2.GaussianBlur(mask, (0, 0), 1.1)
    # The scans are yellow with age: as white as the paper once was.
    rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB).astype(np.float32)
    white = np.median(rgb[light][around], axis=0)
    rgb = np.clip(rgb * (np.array([247, 240, 222]) / white), 0, 255).astype(np.uint8)
    cutout = Image.fromarray(np.dstack([rgb, mask]))
    box = Image.fromarray(mask).point(lambda v: 255 if v > 40 else 0).getbbox()
    cutout = cutout.crop(box)
    if turn:
        cutout = cutout.rotate(turn, expand=True)
    cutout.thumbnail((LONG, LONG), Image.LANCZOS)
    return cutout


if __name__ == "__main__":
    cards, planets = map(Path, sys.argv[1:3])
    (OUT / "figures").mkdir(parents=True, exist_ok=True)
    (OUT / "planets").mkdir(parents=True, exist_ok=True)

    def make(item):
        if only and item["id"] not in only:
            picture = Image.open(OUT / "figures" / f"{item['id']}.webp")
            return {"id": item["id"], "name": item["name"], "w": picture.width, "h": picture.height}
        picture = figure(cards / f"{item['card']}.jpg", **{key: value for key, value in item.items() if key not in ("card", "id", "name")})
        picture.save(OUT / "figures" / f"{item['id']}.webp", quality=82, method=6)
        return {"id": item["id"], "name": item["name"], "w": picture.width, "h": picture.height}

    only = sys.argv[3:]
    with ThreadPoolExecutor(4) as pool:
        listed = list(pool.map(make, FIGURES))
    for index in range(10):
        planet = Image.open(planets / f"planet0{index}.png").convert("RGBA")
        planet.thumbnail((420, 420), Image.LANCZOS)
        planet.save(OUT / "planets" / f"painted-{index}.webp", quality=88, method=6)
    LIST.write_text(json.dumps(listed, indent=1) + "\n")
