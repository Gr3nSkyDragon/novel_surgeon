"""Build the pieces that come from other sites than Rapier and Wikimedia Commons.

- "Muse and lamps": https://publicdomainvectors.org/en/free-clipart/Vector-clip-art-of-woman-themed-decorative-divider/30131.html
  (dedicated to the public domain)
- "Printer's workshop": Louis Trinquier (1853-1922), from Nouveau dictionnaire encyclopédique universel
  illustré, Paris, 1885-1891, scanned by https://www.oldbookillustrations.com/illustrations/title-illustration-1/
  (public domain by age). The scan is traced into line art, so it prints sharply and takes any color.
- "Quill and laurels" (a tailpiece): William Harry Rogers (1825-1873), from Once a Week, vol. 6, London, 1862,
  scanned by https://www.oldbookillustrations.com/illustrations/quill-pencil/ (public domain by age). Traced the same way.

Writes public/ornaments/pieces/{muse-and-lamps,printers-workshop,quill-laurels}.svg. Their names and sizes are
listed in build_ornaments.py, which reads the size from the files: run this one first.
Takes a minute or two. Needs the fonttools, pillow, numpy and potracer packages:
  python scripts/build_headpieces.py
"""
import io
import re
import sys
import urllib.request
from pathlib import Path

PIECES = Path(__file__).resolve().parent.parent / "public/ornaments/pieces"
DIVIDER = "https://publicdomainvectors.org/download/30131"
ENGRAVING = "https://www.oldbookillustrations.com/site/assets/high-res/1885-1891/title-illustration-1-rawscan.jpg"
QUILL = "https://www.oldbookillustrations.com/site/assets/high-res/1862/quill-pencil-rawscan.jpg"


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; ornament-build)"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


class Outline:
    """Collects contours, then writes them as whole-number path data moved to the corner (0, 0)."""

    def __init__(self):
        self.contours = []

    def move(self, point):
        self.contours.append([point])

    def line(self, point):
        self.contours[-1].append(("l", point))

    def curve(self, a, b, point):
        self.contours[-1].append(("c", a, b, point))

    def save(self, name, width):
        points = [p for c in self.contours for step in c for p in ([step] if isinstance(step[0], (int, float)) else step[1:])]
        left, top = min(p[0] for p in points), min(p[1] for p in points)
        right, bottom = max(p[0] for p in points), max(p[1] for p in points)
        scale = width / (right - left)
        at = lambda p: (round((p[0] - left) * scale), round((p[1] - top) * scale))
        out = []
        for contour in self.contours:
            x, y = at(contour[0])
            out.append(f"M{x} {y}")
            for step in contour[1:]:
                numbers = []
                for point in step[1:]:
                    px, py = at(point)
                    numbers += [px - x, py - y]
                x, y = at(step[-1])
                if any(numbers):
                    out.append(step[0] + re.sub(r" -", "-", " ".join(map(str, numbers))))
            out.append("z")
        height = round((bottom - top) * scale)
        target = PIECES / f"{name}.svg"
        target.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}"><path d="{"".join(out)}"/></svg>\n', encoding="utf8", newline="\n")
        print(name, width, height, f"{target.stat().st_size // 1024} KB", flush=True)


def divider():
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.svgLib.path import parse_path

    path = re.search(r'\sd="([^"]+)"', fetch(DIVIDER).decode("utf8")).group(1)
    pen, outline = DecomposingRecordingPen({}), Outline()
    parse_path(path, pen)
    for command, points in pen.value:
        if command == "moveTo":
            outline.move(points[0])
        elif command == "lineTo":
            outline.line(points[0])
        elif command == "curveTo":
            outline.curve(*points)
        elif command == "qCurveTo":
            raise ValueError("unexpected curve")
    outline.save("muse-and-lamps", 2000)


def engraving(url=ENGRAVING, crop=(60, 70, 2445, 1825), name="printers-workshop", width=2400):
    import numpy
    import potrace
    from PIL import Image, ImageFilter

    scan = Image.open(io.BytesIO(fetch(url))).convert("L")
    # The drawing only: trim the bare paper around it.
    scan = scan.crop(crop)
    scan = scan.resize((1800, round(1800 * scan.height / scan.width)), Image.LANCZOS)
    # Compare with the paper's own tone nearby, since the page is darker toward its edges.
    paper = numpy.asarray(scan.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(40)), dtype=float)
    ink = numpy.asarray(scan, dtype=float) < paper * 0.7
    outline = Outline()
    # The tracer reads an array the way it reads a picture: true is white.
    for curve in potrace.Bitmap(~ink).trace(turdsize=6, opttolerance=0.5):
        outline.move((curve.start_point.x, curve.start_point.y))
        for segment in curve.segments:
            if segment.is_corner:
                outline.line((segment.c.x, segment.c.y))
                outline.line((segment.end_point.x, segment.end_point.y))
            else:
                outline.curve(*((p.x, p.y) for p in (segment.c1, segment.c2, segment.end_point)))
    outline.save(name, width)


if __name__ == "__main__":
    PIECES.mkdir(parents=True, exist_ok=True)
    which = sys.argv[1:] or ["divider", "engraving", "quill"]
    if "divider" in which:
        divider()
    if "engraving" in which:
        engraving()
    if "quill" in which:
        # The page's text shows through faintly around it; the crop keeps to the drawing.
        engraving(QUILL, (52, 22, 1352, 842), "quill-laurels", 1600)
