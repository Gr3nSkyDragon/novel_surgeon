# Ornaments

The headpieces, tailpieces and scene break marks offered in Settings > Ornaments.
Each is a one-color outline in `pieces/`, so it stays sharp at any size and takes
the color of the page. Novel Surgeon puts them into the exported file itself: a
Word document, e-book or PDF never depends on these files.

| Pieces | Source | Terms |
|---|---|---|
| `muse-and-lamps.svg` | [publicdomainvectors.org, no. 30131](https://publicdomainvectors.org/en/free-clipart/Vector-clip-art-of-woman-themed-decorative-divider/30131.html) | Public domain, as stated on that page |
| `printers-workshop.svg` | Louis Trinquier (1853–1922), from *Nouveau dictionnaire encyclopédique universel illustré*, Paris, 1885–1891. Traced from the scan at [Old Book Illustrations](https://www.oldbookillustrations.com/illustrations/title-illustration-1/) | The engraving is in the public domain by age |
| `three-dots.svg`, `three-diamonds.svg` | The circle and the diamond of [Noto Sans Symbols 2](https://fonts.google.com/noto/specimen/Noto+Sans+Symbols+2), three in a row | SIL Open Font License 1.1, in `../fonts/symbols/scene-marks-OFL.txt` |
| `commons-*.svg` | [Wikimedia Commons](https://commons.wikimedia.org): files from the categories [Typographic ornaments in SVG](https://commons.wikimedia.org/wiki/Category:Typographic_ornaments_in_SVG), [SVG text dividers](https://commons.wikimedia.org/wiki/Category:SVG_text_dividers) and [Fleurons in SVG](https://commons.wikimedia.org/wiki/Category:Fleurons_in_SVG). `scripts/build_commons_ornaments.py` names the file each one comes from | Only files marked public domain or CC0 on Commons; the script checks each license again when it runs |
| All others | [Rapier gallery](https://rapier.website/gallery#elements) | Rapier dedicates its tracings to the public domain, CC0 1.0 |

Rapier traced many of its pieces from a 1983 collection of old printers' ornament.
The scan of that book on archive.org carries its own non-commercial label, separate
from Rapier's dedication. `rapier-CC0.txt` has Rapier's full note on its sources.

`scripts/build_headpieces.py`, `scripts/build_commons_ornaments.py` and then
`scripts/build_ornaments.py` make these files again. To add a Rapier piece, list it in
`build_ornaments.py`; to add one from Commons, list it in `build_commons_ornaments.py`.
Commons pieces are drawn by Commons as pictures and traced into outlines, like the
printer's workshop engraving.
