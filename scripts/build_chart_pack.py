"""Adds the glowing stars, the astrolabe, the astrolabe grid, and eight of the painted planets to public/charts.

Nothing here is drawn by this script. It only cuts out what people made:

Usage: python scripts/build_chart_pack.py <planets> <stars> <plan> <rete>

<planets> holds Wisedawn's 1.png to 20.png, and <stars> Kenney's star_06.png to
star_09.png. <plan> is François Nau's astrolabe, as Astrolabe_plan_fig3.jpg.
<rete> is Inductiveload's Chaucer_Astrolabe_(Rete).svg as a PNG 2400 dots wide,
without path3494 and path3278, which are the tab at its top, and with the gap it
leaves in the outer ring, path3313, closed along the same circle.
public/charts/README.md says where each is from. Needs Pillow and numpy.

Everything but the planets takes the writer's color, so only its shape is kept.
"""
import sys
from pathlib import Path

sys.path.append(str(Path.home() / "AppData/Roaming/Python/Python313/site-packages")) if sys.flags.isolated else None
import numpy as np
from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "public" / "charts"
# In the order of the painted planets, after the ten by Kenney.
PLANETS = [2, 4, 5, 6, 8, 17, 18, 20]
STARS = {"glow-bright": 6, "glow-long": 7, "glow-crossed": 8, "glow-halo": 9}
# The round part of the plan, without the ring it hangs from: its middle and its two radii, in dots.
ROUND = (788, 1109, 762, 768)


def shape(name: str, body, size: int) -> None:
    """White, and as solid as `body` is, from 0 to 1."""
    picture = Image.new("RGBA", (body.shape[1], body.shape[0]), "white")
    picture.putalpha(Image.fromarray((np.clip(body, 0, 1) * 255).astype(np.uint8)))
    picture.thumbnail((size, size), Image.LANCZOS)
    picture.save(OUT / "symbols" / f"{name}.webp", quality=88, alpha_quality=70, method=6)
    print(name, picture.size)


def planet(index: int, path: Path) -> None:
    """Its colors, spread over more of the way from dark to light, as they come out too dark in print."""
    picture = Image.open(path).convert("RGBA")
    picture = picture.crop(picture.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox())
    alpha = picture.getchannel("A")
    color = np.asarray(picture.convert("RGB")).astype(np.float32)
    light = np.asarray(picture.convert("L")).astype(np.float32)
    low, high = np.percentile(light[np.asarray(alpha) > 127], (2, 98))
    wanted = np.clip((light - low) / (high - low), 0, 1.15) * 205 + 25
    color *= (wanted / np.maximum(light, 6))[..., None]
    # What is too bright for a color turns paler, and keeps its hue.
    over = np.maximum(color.max(axis=2, keepdims=True), 255)
    color = color * 255 / over + (1 - 255 / over) * 90
    done = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8)).convert("RGBA")
    done.putalpha(alpha)
    done.thumbnail((420, 420), Image.LANCZOS)
    done.save(OUT / "planets" / f"painted-{index}.webp", quality=88, method=6)
    print(f"painted-{index}", path.name, done.size)


if __name__ == "__main__":
    planets, stars, plan, rete = map(Path, sys.argv[1:5])
    for at, number in enumerate(PLANETS):
        planet(10 + at, planets / f"{number}.png")
    for look, number in STARS.items():
        star = Image.open(stars / f"star_0{number}.png").convert("RGBA")
        body = np.asarray(star.getchannel("A")).astype(np.float32) * np.asarray(star.convert("L")) / 255 / 255
        rows, columns = (np.where(body.max(axis=axis) > 0.05)[0] for axis in (1, 0))
        # Its middle stays in the middle.
        far = max(256 - rows[0], rows[-1] - 256, 256 - columns[0], columns[-1] - 256)
        shape(look, body[max(0, 256 - far) : 256 + far, max(0, 256 - far) : 256 + far], 512)
    ink = 1 - np.asarray(Image.open(plan).convert("L").filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
    cx, cy, wide, high = ROUND
    y, x = np.mgrid[0 : ink.shape[0], 0 : ink.shape[1]]
    ink *= np.clip((1.006 - np.hypot((x - cx) / wide, (y - cy) / high)) * wide, 0, 1)
    shape("astrolabe", ink[cy - high - 8 : cy + high + 8, cx - wide - 8 : cx + wide + 8], 1300)
    drawn = Image.open(rete).convert("RGBA")
    flat = np.asarray(Image.alpha_composite(Image.new("RGBA", drawn.size, "white"), drawn).convert("L")).astype(np.float32)
    lines = 1 - flat / 255
    rows, columns = (np.where(lines.max(axis=axis) > 0.3)[0] for axis in (1, 0))
    print("rete", rows[0], rows[-1], columns[0], columns[-1])
    shape("astrolabe-grid", lines[rows[0] : rows[-1] + 1, columns[0] : columns[-1] + 1], 2400)
