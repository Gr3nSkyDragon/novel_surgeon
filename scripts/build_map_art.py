"""Makes the map maker's stamps and papers (public/maps) from the packs they come in.

Usage: python scripts/build_map_art.py <stamps> <papers>

<stamps> holds one folder for each of K. M. Alexander's PNG packs, unzipped and
named as in GROUPS (https://kmalexander.com/free-stuff/fantasy-map-brushes/).
<papers> holds the pictures named in PAPERS. public/maps/README.md says where
each comes from. Needs Pillow.
"""
import json
import random
import re
import shutil
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "public" / "maps"
LIST = HERE / "src" / "model" / "data" / "mapStamps.json"

# kind, pack, the folders in it, how many to take, how wide a usual one is on a map 2700 dots across, and a name when the folder's own won't do
GROUPS = [
    ("mountains", "homann", r"/Mountains$", 16, 230, "Bold"),
    ("mountains", "van-der-aa", r"/Mountain Range$", 8, 480, "Bold ranges"),
    ("mountains", "walser", r"/Mountains ", 14, 200, "Rounded"),
    ("mountains", "widman", r"/Mountains$", 16, 110, "Small"),
    ("mountains", "popple", r"/Mountains$", 12, 280, "Fine"),
    ("mountains", "popple", r"/Mountain Range$", 10, 520, "Fine ranges"),
    ("mountains", "vischer", r"/Mountains$", 10, 380, "Crags"),
    ("mountains", "blaeu", r"/Mountain$", 12, 210, "Rocky"),
    ("mountains", "lumbia", r"/(Large|Medium) Mountains$", 18, 260, "Sketched"),
    ("mountains", "aubers", r"/Volcanos", 3, 140, "Volcanoes"),
    ("hills", "walser", r"/Hills ", 12, 190, "Rounded"),
    ("hills", "mercator-settlement", r"/Single Hills$", 12, 200, "Shaded"),
    ("hills", "vischer", r"/Regular Hills$", 14, 260, "Wooded"),
    ("hills", "popple", r"/Hills$", 10, 180, "Fine"),
    ("hills", "janssonius", r"/Hills$", 8, 200, "Palms"),
    ("hills", "lumbia", r"/Hills$", 14, 150, "Sketched"),
    ("hills", "blaeu", r"/Caves$", 6, 170, "Caves"),
    ("slopes", "zatta", r"/(North|East|South|West) Facing$", 20, 130, "Hatching"),
    ("slopes", "hyacinth", r"/(Mountian|Large Mountain) Ranges$", 14, 320, "Ridges"),
    ("slopes", "lumbia", r"/Cliffs (Left|Right)$", 14, 240, "Cliffs"),
    ("forests", "widman", r"/Forest$", 14, 190, "Leafy"),
    ("forests", "popple", r"/Round Forests$", 10, 210, "Round"),
    ("forests", "popple", r"/Tall Forests$", 10, 230, "Tall"),
    ("forests", "mercator-settlement", r"/Small Forest$", 10, 150, "Evergreen"),
    ("forests", "harrewyn", r"/Forests$", 12, 190, "Dense"),
    ("forests", "muller", r"/Forests$", 12, 240, "Scattered"),
    ("trees", "homann", r"/Trees$", 12, 48, "Small"),
    ("trees", "mercator-settlement", r"/Trees$", 10, 62, "Evergreen"),
    ("trees", "janssonius", r"/Palm Trees$", 10, 46, "Palms"),
    ("trees", "myer", r"/Individual Trees$", 10, 84, "Broadleaf"),
    ("trees", "lumbia", r"/Pine$", 8, 60, "Sketched pines"),
    ("trees", "lumbia", r"/Maple$", 8, 64, "Sketched maples"),
    ("trees", "lumbia", r"/(Acacia|Cyprus|Jungle)$", 10, 84, "Sketched, savanna"),
    ("trees", "lumbia", r"/Bonetree$", 8, 72, "Dead"),
    ("wild", "vischer", r"/Wetlands$", 10, 150, "Reeds"),
    ("wild", "de-fer-cartography", r"/Swamps$", 10, 230, "Swamps"),
    ("wild", "harrewyn", r"/Marshland$", 10, 170, "Marshes"),
    ("wild", "popple", r"/Scrub$", 8, 180, "Scrub"),
    ("wild", "lumbia", r"/Cacti$", 8, 54, "Cacti"),
    ("wild", "muller", r"/Lakes$", 12, 160, "Lakes"),
    ("fields", "vischer", r"/Furrowed Fields$", 6, 260, "Furrows"),
    ("fields", "vischer", r"/Vineyards$", 6, 220, "Vineyards"),
    ("fields", "homann", r"/Fields$", 8, 220, "Plots"),
    ("towns", "muller", r"/Cities with Walls$", 12, 150, "Walled cities"),
    ("towns", "mercator-settlement", r"/(Towns|Large Towns)$", 14, 120, "Towns"),
    ("towns", "harrewyn", r"/Villages/Basic$", 12, 120, "Villages"),
    ("towns", "harrewyn", r"/Castles/Basic$", 12, 120, "Castles"),
    ("towns", "homann", r"/Forts$", 8, 130, "Forts"),
    ("towns", "blaeu", r"/Ruins/Elevated$", 8, 120, "Ruins"),
    ("towns", "ogilby", r"/Steepled Churches$", 8, 72, "Churches"),
    ("towns", "ogilby", r"/Windmills$", 8, 52, "Windmills"),
    ("towns", "blaeu", r"/Tents/Group$", 6, 180, "Camps"),
    ("marks", "ogilby", r"/(Complex|Simple) Compass$", 14, 300, "Compasses"),
    ("marks", "janssonius", r"/Cartouches/Ships$", 6, 320, "Ships"),
    ("marks", "myer", r"/Cartouches/Ships$", 5, 150, "Small ships"),
    ("marks", "de-fer-cartography", r"/Cartouches/Animals$", 8, 170, "Animals"),
]
# Poor cuts, or not what their folder says.
SKIP: set[str] = set()
# How much larger than its usual size a stamp is kept, so that it can be drawn bigger and stay sharp.
SPARE = 1.6

# id, file, and the part of it to use (left, top, right, bottom, as shares)
PAPERS = [
    ("plain", "pale.jpg", (0.03, 0.03, 0.94, 0.98)),
    ("tan", "tan.jpg", (0, 0, 1, 1)),
    ("woven", "woven.png", (0, 0, 1, 1)),
    ("creased", "creased.png", (0.02, 0.02, 0.98, 0.98)),
    ("worn", "worn.png", (0, 0, 1, 1)),
    ("aged", "aged.png", (0.04, 0.04, 0.96, 0.96)),
    ("spotted", "spotted.png", (0.06, 0.06, 0.94, 0.94)),
    ("clouded", "clouded.png", (0.14, 0.14, 0.94, 0.92)),
    ("golden", "golden.png", (0.1, 0.1, 0.94, 0.84)),
]


def trimmed(file: Path) -> Image.Image:
    picture = Image.open(file).convert("RGBA")
    box = picture.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
    return picture.crop(box) if box else picture


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def stamps(home: Path) -> None:
    out = OUT / "stamps"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    groups = []
    for kind, pack, where, count, wide, name in GROUPS:
        found = [file for file in sorted((home / pack).rglob("*.png")) if re.search(where, file.parent.as_posix())]
        assert found, f"{pack} {where}: nothing there"
        pieces = [(file, trimmed(file)) for file in found]
        pieces = [(file, piece) for file, piece in pieces if f"{pack}/{file.name}" not in SKIP]
        widths = sorted(piece.width for _, piece in pieces)
        scale = wide / widths[len(widths) // 2]
        # The odd giants and crumbs of a folder would stand out on a map.
        usual = [(file, piece) for file, piece in pieces if 0.45 * wide <= piece.width * scale <= 2.2 * wide]
        random.Random(f"{pack}{name}").shuffle(usual)
        group = slug(f"{kind} {name}")
        entries = []
        for index, (file, piece) in enumerate(usual[:count]):
            size = (max(1, round(piece.width * scale)), max(1, round(piece.height * scale)))
            shrink = min(1, scale * SPARE)
            if shrink < 1:
                piece = piece.resize((max(1, round(piece.width * shrink)), max(1, round(piece.height * shrink))), Image.LANCZOS)
            # Only how much ink there is matters: its color is chosen on the map.
            ink = Image.new("RGBA", piece.size, (0, 0, 0, 0))
            ink.putalpha(piece.getchannel("A"))
            ink.save(out / f"{group}-{index}.webp", quality=1, alpha_quality=80, method=6)
            entries.append([size[0], size[1]])
        groups.append({"id": group, "kind": kind, "name": name, "pack": pack, "sizes": entries})
    LIST.write_text("[\n" + ",\n".join("  " + json.dumps(group, separators=(",", ":")) for group in groups) + "\n]\n")
    print(sum(len(group["sizes"]) for group in groups), "stamps in", len(groups), "groups")


def papers(home: Path) -> None:
    out = OUT / "paper"
    out.mkdir(parents=True, exist_ok=True)
    for name, file, (left, top, right, bottom) in PAPERS:
        sheet = Image.open(home / file).convert("RGB")
        w, h = sheet.size
        sheet = sheet.crop((round(w * left), round(h * top), round(w * right), round(h * bottom)))
        if sheet.height > sheet.width:
            sheet = sheet.transpose(Image.ROTATE_90)
        sheet.thumbnail((2000, 2000), Image.LANCZOS)
        sheet.save(out / f"{name}.webp", quality=82, method=6)


stamps(Path(sys.argv[1]))
papers(Path(sys.argv[2]))
