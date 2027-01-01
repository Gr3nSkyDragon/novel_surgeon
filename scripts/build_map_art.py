"""Makes the map maker's stamps and papers (public/maps) from the packs they come in.

Usage: python scripts/build_map_art.py <stamps> <papers>

<stamps> holds one folder for each of K. M. Alexander's PNG packs, unzipped and
named as in GROUPS and PICKS (https://kmalexander.com/free-stuff/fantasy-map-brushes/
and https://kmalexander.com/free-stuff/decorative-assets/), and an "openclipart"
folder with the numbered pictures in PICKS (https://openclipart.org/image/800px/<number>).
<papers> holds the pictures named in PAPERS. public/maps/README.md says where
each comes from. Needs Pillow.
"""
import json
import random
import re
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent.parent
OUT = HERE / "public" / "maps"
LIST = HERE / "src" / "model" / "data" / "mapStamps.json"
TORN = HERE / "src" / "model" / "data" / "tornPapers.json"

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
    ("marks", "janssonius", r"/Cartouches/Ships$", 6, 320, "Ships"),
    ("marks", "myer", r"/Cartouches/Ships$", 5, 150, "Small ships"),
    ("marks", "de-fer-cartography", r"/Cartouches/Animals$", 8, 170, "Animals"),
]
# Name, pack, and how far to turn each so that north is up: on their own maps, many point elsewhere.
COMPASSES = [
    ("Compass roses", [
        ("aubers", "Compass Rose", 0),
        ("homann", "Compass Rose", 1),
        ("donia", "Large Compass", 140),
        ("gomboust", "Compass Rose 001", -113),
        ("gomboust", "Compass Rose 002", -117),
        ("janssonius", "Compass 002", 90),
        ("de-fer-settlement", "Compass", -23),
        ("van-der-aa", "Compass", -61),
        ("de-fer-cartography", "Compass", 0),
        ("donia", "Small Compass", 118),
        ("kensett", "Compass", -3),
    ]),
    ("Compasses", [
        ("ogilby", "Complex Compass 001", 34),
        ("ogilby", "Complex Compass 003", 52),
        ("ogilby", "Complex Compass 010", 73),
        ("ogilby", "Complex Compass 013", 86),
        ("ogilby", "Complex Compass 015", 101),
        ("ogilby", "Combined Compass 002", 9),
        ("ogilby", "Compass 002", 3),
        ("ogilby", "Compass 007", 22),
        ("ogilby", "Compass 011", 88),
        ("ogilby", "Compass 017", 125),
        ("ogilby", "Compass 026", -139),
        ("ogilby", "Compass 028", -130),
        ("de-fer-battlefield", "Compass", 3),
        ("harrewyn", "Compass Rose 001", 0),
    ]),
]
# How tall a compass usually is.
COMPASS = 380
# Names with their places on the maps they came from are turned the right way up.
WRITTEN = [("coronelli", f"{name}Compass", turn) for name, turn in [("English", 0), ("Latin", 0), ("French", 0), ("Italian", 0), ("Dutch", 0), ("Greek", 180)]]
COMPASSES.append(("Named winds", WRITTEN))


def openclipart(*numbers: int) -> list[tuple[str, str]]:
    return [("openclipart", str(number)) for number in numbers]


def of(pack: str, *names: str) -> list[tuple[str, str]]:
    return [(pack, name) for name in names]


def frames(*numbers: int) -> list[tuple[str, str]]:
    return [("frames", f"FancyFrames_{number:03}") for number in numbers]


# Chosen one by one: kind, name, how large each usually is (the side of a square as big), and which.
PICKS = [
    ("frames", "Ornate", 620, frames(1, 3, 5, 7, 8, 17, 18, 20, 22, 26, 29, 32, 39, 44, 45, 47, 49, 6)),
    ("frames", "Plain", 560, frames(9, 10, 11, 12, 14, 30, 34, 35, 38, 40, 41)),
    ("frames", "Strapwork", 560, frames(2, 4, 13, 24, 25, 28, 31, 43)),
    ("frames", "Wreaths and serpents", 560, frames(15, 16, 46, 33, 36)),
    ("frames", "Cloths and scrolls", 560, frames(19, 21) + openclipart(263028, 269821, 267670, 190112)),
    ("heraldry", "Heraldic beasts", 230, openclipart(18016, 18019, 18024, 18014, 18023, 18018, 18017, 18020, 18021, 18012, 18022, 18013, 18015, 18025, 338102, 338106)),
    ("heraldry", "Blank shields", 300, frames(23, 2, 5)),
    ("heraldry", "Arms, crowns, and helms", 230, of("donia", "Coat of Arms") + openclipart(332702) + of("gomboust", "Crown", "Helm") + of("vischer", "Big Crown", "Eagle")),
    ("heraldry", "Crosses", 130, [("openclipart", f"217248#{index}") for index in range(9)]),
    ("heraldry", "Emblems", 100, of("gomboust", "Cross", "Fleur-de-lis 001", "Star 001")),
    ("heraldry", "Flags", 90, of("lisle", "Flag 001", "Flag 007", "Flag 012", "Flag 014", "Flag 018", "Flag 020", "Flag 025", "Flag 028", "Flag 029", "Flag 030")),
    ("heraldry", "Seals", 230, openclipart(326893, 326895)),
    ("ships", "Tall ships", 300, of("zannoni", *(f"SingleShips_{n}" for n in (1, 3, 4, 10, 16, 17, 18, 19, 21, 23, 37, 38, 39, 44)))),
    ("ships", "Lateen sails", 260, of("zannoni", *(f"SingleShips_{n}" for n in (2, 5, 7, 8, 9, 11, 12, 14, 15, 24, 36, 40, 41, 42)))),
    ("ships", "Warships", 240, of("bellin", *(f"Ship{n}" for n in (1, 5, 8, 10, 11, 13, 14, 16, 18, 21, 22, 24, 25, 28, 31, 32, 33, 37)))),
    ("ships", "Fleets and battles", 460, of("zannoni", *(f"ShipGroups_{n}" for n in (1, 2, 3, 4)))),
    ("ships", "Grand ships", 360, of("homann", "Ship 001", "Ship 002", "Ship 003")),
    ("ships", "Canoes", 130, of("de-fer-cartography", "Canoe 001", "Canoe 002", "Canoe 003", "Canoe 004", "Canoe 006")),
    ("ships", "Anchors and lighthouses", 90, of("bellin", "Anchorage2", "Anchorage4", "Anchorage5", "Lighthouse001", "Lighthouse002")),
    ("sea", "Serpents", 330, of("monsters", "Monstrous Sea Serpent", "Sea Serpent Wrecking Ship", "Side-eye Serpent", "Living His Best Life", "Tired Sea Beast", "Derpy Beast", "Sea Snake", "Duck Snake", "Parrot Fish", "Real-Happy-To-Be-Here Serpent")),
    ("sea", "Monsters", 330, of("monsters", "Excited Sea Monster", "Grumpy Frog Beast", "Spouty", "Spouting Frog Beast", "Annoyed Creature", "Ol' Frill Eye", "Clawed Freakout Beast", "Naughty Fish", "Snaggletooth", "Beast of Panic", "Hieronymus Bosch Fish", "Intense Flower Beast", "Good Lord, What Is It", "The Devourers", "Rage Spouting Seahorse", "Bat Seal", "Weird Ray", "Sea Lion", "Tusked Sea Turtle", "Giant Man-Eating Lobster", "Giant Seahorse vs Giant Lobster", "Sea Unicorn")),
    ("sea", "Merfolk and sea gods", 340, of("monsters", "Mermaid", "Thicc Mermaid", "One Merman Band", "Ophiotaurus w: Dinner", "Posiden Riding Seahorse", "Poseidon with Seahorse", "Old Man")),
    ("sea", "Whales and dolphins", 280, of("monsters", "Whale Sinks Ship", "Orcas Attacking Baleen Whale", "Pair of Baleen Whales, Clearly", "Puking Whale", "Breaching Whale", "Big Spouting Beast", "Woodpecker Whale", "Absolute Unit Porpoise", "Long Dolphin", "Plotting Porpoise 001", "Coy Porpoise")),
    ("sea", "Fish and shellfish", 190, of("monsters", "Monster Swordfish", "Happy and Splashy", "Triceratops Fish", "Flounder", "Crab", "Happy Bird Fish", "Dog-Faced Fish", "Catfish Creature")),
    ("beasts", "Mythical beasts", 280, of("monsters", "Griffin", "Goatee Unicorn") + openclipart(315816, 246928, 330893)),
    ("beasts", "Exotic beasts", 210, of("monsters", "Camel", "Decent Elephant", "Pretty Good Lion", "Rhinoceros", "Long-necked Cheetah", "Monkey", "Goat")),
    ("beasts", "Winds and a globe", 420, of("winds", "01 - North Wind", "02 - North North East Wind", "03 - North East Wind", "04 - East Wind", "05 - South East Wind", "06 - South South East Wind", "07 - South Wind", "08 - South South West Wind", "09 - South West Wind", "10 - West Wind", "11 - North West Wind", "12 - North North West Wind", "13 - Globe")),
    ("beasts", "Cherubs and angels", 190, of("janssonius", "Flying Babies", "Flying Baby Head") + of("hogenburg", "Angels_2", "Angels_4")),
    ("beasts", "Riders and kings", 190, of("gomboust", "Fancy Horse Boi") + of("vischer", "Quirinus") + of("janssonius", "Mr. Beardo", "Mr. Mustache") + of("blaeu", "Wagon Man", "Saint George Fighting a Dog")),
]
# Red wax, drawn again in black and white.
SEALS = {"326893", "326895"}
# Groups that are offered with others of their kind. Their ids stay as they were, since maps use them.
MOVED = {"marks-ships": "ships", "marks-small-ships": "ships", "marks-animals": "beasts"}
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
    ("hide", "hide.webp", (0.005, 0.012, 0.995, 0.995)),
    ("golden", "golden.png", (0.1, 0.1, 0.94, 0.84)),
    ("olive", "olive.png", (0.06, 0.06, 0.94, 0.94)),
    ("yellow", "yellow.png", (0.14, 0.14, 0.88, 0.86)),
    ("leathery", "leathery.png", (0.06, 0.06, 0.94, 0.94)),
    ("ashen", "ashen.png", (0.12, 0.14, 0.84, 0.84)),
    ("cream", "cream.png", (0.02, 0.02, 0.98, 0.98)),
    ("folded", "folded.png", (0.02, 0.02, 0.98, 0.98)),
    ("old-map", "old-map.png", (0.09, 0.1, 0.9, 0.9)),
    ("brown", "brown.jpg", (0.01, 0.01, 0.97, 0.97)),
    ("warm", "warm.jpg", (0.01, 0.01, 0.97, 0.97)),
    ("straw", "straw.png", (0.01, 0.01, 0.99, 0.99)),
]


def trimmed(file: Path) -> Image.Image:
    picture = Image.open(file).convert("RGBA")
    box = picture.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
    return picture.crop(box) if box else picture


def save(piece: Image.Image, shrink: float, file: Path, firm: int = 80) -> None:
    if shrink < 1:
        piece = piece.resize((max(1, round(piece.width * shrink)), max(1, round(piece.height * shrink))), Image.LANCZOS)
    # Only how much ink there is matters: its color is chosen on the map.
    ink = Image.new("RGBA", piece.size, (0, 0, 0, 0))
    ink.putalpha(piece.getchannel("A"))
    ink.save(file, quality=1, alpha_quality=firm, method=6)


def compass(home: Path, pack: str, name: str, turn: int) -> Image.Image:
    (file,) = [file for file in (home / pack).rglob(f"{name}.png") if "__MACOSX" not in file.parts]
    picture = Image.open(file).convert("RGBA")
    # Leaves out the faint paper around some of them.
    ink = picture.getchannel("A").point(lambda a: 0 if a < 70 else min(255, round((a - 70) * 1.5)))
    picture.putalpha(ink)
    picture = picture.rotate(turn, expand=True, resample=Image.BICUBIC)
    return picture.crop(picture.getchannel("A").getbbox())


def seal(wax: Image.Image) -> Image.Image:
    """A wax seal as an engraver would cut it: outlines, a solid device, and hatching where the rim is in shadow."""
    wax = wax.crop(wax.getchannel("A").getbbox())
    big = Image.new("RGBA", (wax.width + 40, wax.height + 40))
    big.paste(wax, (20, 20))
    there = big.getchannel("A").point(lambda a: 255 if a > 128 else 0)
    edge = ImageChops.subtract(there.filter(ImageFilter.MaxFilter(5)), there.filter(ImageFilter.MinFilter(11)))
    # The flat disc is the middle of it, and darker than the wax around it. What is pressed into it is darker again.
    red = big.getchannel("R").filter(ImageFilter.MedianFilter(5))
    disc = Image.new("L", big.size)
    dark = red.point(lambda v: 255 if v < 106 else 0)
    middle = dark.crop((round(big.width * 0.15), round(big.height * 0.1), round(big.width * 0.85), round(big.height * 0.9)))
    left, top, right, bottom = (round(big.width * 0.15), round(big.height * 0.1), 0, 0)
    box = middle.getbbox()
    left, top, right, bottom = left + box[0], top + box[1], left + box[2], top + box[3]
    draw = ImageDraw.Draw(disc)
    draw.ellipse((left, top, right, bottom), fill=255)
    ring = ImageChops.subtract(disc, disc.filter(ImageFilter.MinFilter(11)))
    inside = disc.filter(ImageFilter.MinFilter(31))
    device = ImageChops.multiply(red.point(lambda v: 255 if v < 60 else 0), inside)
    hatch = Image.new("L", big.size)
    lines = ImageDraw.Draw(hatch)
    for at in range(-big.height, big.width, 13):
        lines.line((at, big.height, at + big.height, 0), fill=255, width=4)
    rim = ImageChops.subtract(there, disc)
    shadow = ImageChops.multiply(ImageChops.multiply(red.point(lambda v: 255 if v < 116 else 0), rim), hatch)
    ink = Image.new("RGBA", big.size)
    ink.putalpha(ImageChops.lighter(ImageChops.lighter(edge, ring), ImageChops.lighter(device, shadow)))
    return ink


def chosen(home: Path, pack: str, name: str) -> Image.Image:
    name, _, cell = name.partition("#")
    found = [file for file in (home / pack).rglob("*.png") if file.stem == name and "__MACOSX" not in file.parts]
    assert found, f"{pack} {name}: nothing there"
    picture = Image.open(found[0]).convert("RGBA")
    if cell:
        across, down, side = int(cell) % 3, int(cell) // 3, picture.width // 3
        picture = picture.crop((across * side, down * side, (across + 1) * side, (down + 1) * side))
    if name in SEALS:
        picture = seal(picture)
    elif pack == "openclipart":
        # Some are filled in with yellow or tan. Only their lines are ink.
        red, green, blue, there = picture.split()
        light = ImageChops.lighter(ImageChops.lighter(red, green), blue).point(lambda v: min(255, round(v * 1.25)))
        picture.putalpha(ImageChops.multiply(there, ImageChops.invert(light)))
    box = picture.getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
    return picture.crop(box)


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
            save(piece, min(1, scale * SPARE), out / f"{group}-{index}.webp")
            entries.append([size[0], size[1]])
        groups.append({"id": group, "kind": kind, "name": name, "pack": pack, "sizes": entries})
    for name, picked in COMPASSES:
        group = slug(f"marks {name}")
        entries = []
        for index, (pack, file, turn) in enumerate(picked):
            piece = compass(home, pack, file, turn)
            scale = COMPASS / piece.height
            save(piece, min(1, scale * SPARE), out / f"{group}-{index}.webp")
            entries.append([round(piece.width * scale), COMPASS])
        at = next((i for i, one in enumerate(groups) if one["kind"] == "marks" and "compass" not in one["id"]), len(groups))
        groups.insert(at, {"id": group, "kind": "marks", "name": name, "pack": "+".join(dict.fromkeys(pack for pack, _, _ in picked)), "sizes": entries})
    saving = ThreadPoolExecutor()
    waits = []
    for kind, name, side, which in PICKS:
        group = slug(f"{kind} {name}")
        entries = []
        for index, (pack, file) in enumerate(which):
            piece = chosen(home, pack, file)
            scale = side / (piece.width * piece.height) ** 0.5
            # Large ones are rarely drawn larger still, and their shading takes up the most room.
            large = side > 400
            waits.append(saving.submit(save, piece, min(1, scale * (1.25 if large else 1.5)), out / f"{group}-{index}.webp", 35 if large else 60))
            entries.append([round(piece.width * scale), round(piece.height * scale)])
        groups.append({"id": group, "kind": kind, "name": name, "pack": "+".join(dict.fromkeys(pack for pack, _ in which)), "sizes": entries})
    for wait in waits:
        wait.result()
    for group in groups:
        group["kind"] = MOVED.get(group["id"], group["kind"])
    LIST.write_text("[\n" + ",\n".join("  " + json.dumps(group, separators=(",", ":")) for group in groups) + "\n]\n")
    print(sum(len(group["sizes"]) for group in groups), "stamps in", len(groups), "groups")


def papers(home: Path) -> None:
    out = OUT / "paper"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    own = {}
    for name, file, (left, top, right, bottom) in PAPERS:
        sheet = Image.open(home / file).convert("RGBA")
        w, h = sheet.size
        crop = [round(w * left), round(h * top), round(w * right), round(h * bottom)]
        # Firm edges, without the shadow some sheets were given.
        sheet.putalpha(sheet.getchannel("A").point(lambda a: max(0, min(255, (a - 190) * 5))))
        edge = sheet.getchannel("A").getbbox()
        if sheet.getchannel("A").getextrema()[0] < 128:
            # It was torn when it came. That is kept, and where to cut it for clean edges is noted.
            sheet = sheet.crop(edge)
            crop = [crop[0] - edge[0], crop[1] - edge[1], crop[2] - edge[0], crop[3] - edge[1]]
            w, h = sheet.size
            own[name] = [round(crop[0] / w, 4), round(crop[1] / h, 4), round(crop[2] / w, 4), round(crop[3] / h, 4)]
            small = sheet.crop(crop)
        else:
            sheet = small = sheet.crop(crop)
        if sheet.height > sheet.width:
            sheet = small = sheet.transpose(Image.ROTATE_90)
        sheet.thumbnail((2000, 2000), Image.LANCZOS)
        sheet.save(out / f"{name}.webp", quality=82, method=6)
        small = small.copy()
        small.thumbnail((180, 180), Image.LANCZOS)
        small.save(out / f"{name}-small.webp", quality=80, method=6)
    TORN.write_text(json.dumps(own, indent=2) + "\n")


stamps(Path(sys.argv[1]))
papers(Path(sys.argv[2]))
