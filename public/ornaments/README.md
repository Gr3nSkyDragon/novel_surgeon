# Ornaments

The headpieces, tailpieces and scene break marks offered in Settings > Ornaments.
Each is a one-color outline in `pieces/`, so it stays sharp at any size and takes
the color of the page. Novel Surgeon puts them into the exported file itself: a
Word document, e-book or PDF never depends on these files.

| Pieces | Source | Terms |
|---|---|---|
| `muse-and-lamps.svg` | [publicdomainvectors.org, no. 30131](https://publicdomainvectors.org/en/free-clipart/Vector-clip-art-of-woman-themed-decorative-divider/30131.html) | Public domain, as stated on that page |
| `printers-workshop.svg` | Louis Trinquier (1853–1922), from *Nouveau dictionnaire encyclopédique universel illustré*, Paris, 1885–1891. Traced from the scan at [Old Book Illustrations](https://www.oldbookillustrations.com/illustrations/title-illustration-1/) | The engraving is in the public domain by age |
| `three-dots.svg`, `three-diamonds.svg`, `short-rule.svg` | Drawn for Novel Surgeon | Same as the app |
| All others | [Rapier gallery](https://rapier.website/gallery#elements) | Rapier dedicates its tracings to the public domain, CC0 1.0 |

Rapier traced many of its pieces from a 1983 collection of old printers' ornament.
The scan of that book on archive.org carries its own non-commercial label, separate
from Rapier's dedication. `rapier-CC0.txt` has Rapier's full note on its sources.

`scripts/build_headpieces.py` and then `scripts/build_ornaments.py` make these files
again. To add a Rapier piece, list it in `build_ornaments.py`.
