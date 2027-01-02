# Drop cap typefaces

These fonts ship with Novel Surgeon for drop caps. The `initials-*.ttf` files are
illustrated alphabets, described at the end; the rest are typefaces. Each typeface is free to use, embed and
redistribute under the license in `licenses/<file>.txt`: the SIL Open Font
License 1.1 for all but two, which are under the Apache License 2.0
(Special Elite and Smokum). They come unmodified from Google's font repository,
https://github.com/google/fonts; `scripts/fetch_dropcap_fonts.sh` downloads them again.
`scripts/build_text_fonts.py` makes three more: Kauffer Hand, by K. M. Alexander (CC0 1.0),
Cormorant Garamond, used on maps, and Stardos Stencil.

| Genre | Fonts |
|---|---|
| Fantasy | Cinzel Decorative, Uncial Antiqua, MedievalSharp, Almendra Display, Almendra, Macondo Swash Caps, Fondamento, Kings |
| Blackletter | UnifrakturMaguntia, UnifrakturCook, Pirata One, Grenze Gotisch |
| Horror | Creepster, Nosifer, Butcherman, Eater, Jolly Lodger, Griffy |
| Science fiction | Orbitron, Audiowide, Michroma, Oxanium, Zen Dots |
| Romance | Great Vibes, Pinyon Script, Parisienne, Alex Brush, Rouge Script |
| Mystery & thriller | Special Elite, Poiret One, Limelight, Abril Fatface, Federo, Stardos Stencil |
| Historical | IM Fell English SC, IM Fell French Canon SC, Playfair Display SC, Cinzel, Sorts Mill Goudy, Kauffer Hand |
| Literary | Bodoni Moda, DM Serif Display, Libre Caslon Display, Gloock, Della Respira |
| Western | Rye, Smokum, Ewert, Sancreek, Holtwood One SC |
| Playful & retro | Henny Penny, Mystery Quest, Fascinate, Monoton |

## Illustrated initials

`initials-*.ttf` are old printers' decorated alphabets from the
[Rapier gallery](https://rapier.website/gallery#letters), which dedicates its tracings to
the public domain (CC0 1.0, `licenses/rapier-CC0.txt`, with its note on where the
drawings come from). `scripts/build_ornaments.py` turns the outlines into fonts with
capital letters only, and `scripts/clear_initials.py` then makes three of them easier to
read. Sets that stay hard to read at the size of a drop cap are left out. Some alphabets never had every letter; a chapter that starts with
a missing one gets a plain letter instead, and Settings says which are missing.

After changing any font here, run `scripts/measure_dropcap_fonts.py`: it measures the
letters so that each fills its lines exactly.
