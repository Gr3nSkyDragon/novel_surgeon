"""Makes the chart maker's library of constellations (src/model/data/constellations.json).

Usage: python scripts/build_constellations.py <data>

<data> is the "data" folder of d3-celestial (https://github.com/ofrohn/d3-celestial),
by Olaf Frohn, under the BSD 3-Clause license: public/charts/constellations-license.txt.

Each constellation is laid flat as it looks from Earth, north up, in a box whose
longer side is 1000. `stars` are x, y, and brightness from 1 (faint) to 5, and
`links` are the pairs of stars that are joined.
"""
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
DATA = Path(sys.argv[1])
read = lambda name: json.loads((DATA / name).read_text())["features"]
names = {item["id"]: item["properties"] for item in read("constellations.json")}
bright = [(*item["geometry"]["coordinates"], item["properties"]["mag"]) for item in read("stars.6.json")]


def toward(ra, dec):
    a, d = math.radians(ra), math.radians(dec)
    return (math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d))


dot = lambda a, b: sum(x * y for x, y in zip(a, b))
MEANS = {"UMa": "Great Bear", "UMi": "Little Bear", "Pup": "Stern", "Cir": "Compasses", "Pyx": "Mariner's Compass", "Cap": "Sea Goat", "Aqr": "Water Bearer", "Oph": "Serpent Bearer"}
known = [(toward(ra, dec), mag) for ra, dec, mag in bright]
out = []
for item in read("constellations.lines.json"):
    ways = [[toward(*point) for point in way] for way in item["geometry"]["coordinates"]]
    spots, links = [], []
    for way in ways:
        before = None
        for point in way:
            at = next((index for index, spot in enumerate(spots) if dot(spot, point) > 0.9999999), None)
            if at is None:
                at = len(spots)
                spots.append(point)
            pair = before is not None and before != at and sorted((before, at))
            if pair and pair not in links:
                links.append(pair)
            before = at
    middle = [sum(spot[axis] for spot in spots) for axis in range(3)]
    long = math.sqrt(dot(middle, middle))
    middle = [value / long for value in middle]
    a, d = math.atan2(middle[1], middle[0]), math.asin(middle[2])
    east = (-math.sin(a), math.cos(a), 0)
    north = (-math.sin(d) * math.cos(a), -math.sin(d) * math.sin(a), math.cos(d))
    # Seen from inside the sky, east is to the left.
    flat = [(-dot(spot, east) / (1 + dot(spot, middle)), -dot(spot, north) / (1 + dot(spot, middle))) for spot in spots]
    left, top = min(x for x, _ in flat), min(y for _, y in flat)
    wide, high = max(x for x, _ in flat) - left, max(y for _, y in flat) - top
    scale = 1000 / max(wide, high)
    stars = []
    for (x, y), spot in zip(flat, spots):
        near, mag = max((dot(spot, star), -mag) for star, mag in known)
        mag = -mag if near > math.cos(math.radians(0.2)) else 5
        stars.append([round((x - left) * scale), round((y - top) * scale), 5 if mag < 1 else 4 if mag < 2 else 3 if mag < 3 else 2 if mag < 4.2 else 1])
    name, means = names[item["id"]]["name"], MEANS.get(item["id"]) or names[item["id"]]["en"]
    if item["id"] == "Ser":
        name = "Serpens Cauda" if math.degrees(a) % 360 > 255 else "Serpens Caput"
    out.append({"id": item["id"].lower(), "name": name, "means": means, "w": round(wide * scale), "h": round(high * scale), "stars": stars, "links": links})
# Serpens is in two parts.
count = {}
for item in out:
    count[item["id"]] = count.get(item["id"], 0) + 1
    if count[item["id"]] > 1:
        item["id"] += str(count[item["id"]])
out.sort(key=lambda item: item["name"])
(HERE / "src" / "model" / "data" / "constellations.json").write_text("[\n" + ",\n".join(json.dumps(item, separators=(",", ":"), ensure_ascii=False) for item in out) + "\n]\n")
print(len(out), [item["name"] for item in out if item["id"][-1].isdigit()], max(len(item["stars"]) for item in out))
