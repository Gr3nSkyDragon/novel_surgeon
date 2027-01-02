# The chart maker's pictures

Everything here was made by people, and none of it with AI. `scripts/build_chart_art.py` makes the figures and the painted planets from the originals, and `scripts/build_chart_symbols.py` the symbols. `scripts/build_chart_pack.py` makes the glowing stars, the astrolabes, and the last eight planets.

- **figures:** cut from *Urania's Mirror*, a set of constellation cards engraved by Sidney Hall around 1825. The scans are from the [Library of Congress](https://www.loc.gov/item/2002695513/), which knows of no restrictions on them in the United States. They are in the public domain.
- **planets:** `painted-0` to `painted-9` are from the [planets](https://opengameart.org/content/planets-8) by Kenney (CC0), and `painted-10` to `painted-17` from [20 CC0 Planet Sprites](https://opengameart.org/content/20-cc0-planet-sprites) by Wisedawn (CC0), with more contrast.

The shapes of the real constellations are in `src/model/data/constellations.json`. `scripts/build_constellations.py` makes them from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, under the BSD 3-Clause license, a copy of which is beside this file.

## Symbols

| Look | From | Terms |
|---|---|---|
| `cluster`, `comet`, `hole`, `storm`, `saturn`, `land`, `crescent` | Étienne Léopold Trouvelot, *The Trouvelot Astronomical Drawings*, 1881–1882, scans on [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:The_Trouvelot_Astronomical_Drawings) | Public domain |
| `sun` | [Vintage sun 04](https://openclipart.org/detail/249520) by Karolus_BR | CC0 |
| `sun-emblem` | [Sun Face Emblem](https://openclipart.org/detail/320183) by j4p4n | CC0 |
| `sun-flames` | [Sun face](https://openclipart.org/detail/319873) by hwpplayer1 | CC0 |
| `sun-waves` | [Sun face 3](https://openclipart.org/detail/291292) by Firkin | CC0 |
| `sun-uruguay` | [Sun symbol 2](https://openclipart.org/detail/249205) by Firkin | CC0 |
| `sun-disc` | [Sun Symbol Black](https://openclipart.org/detail/212635) by qubodup | CC0 |
| `sun-plain` | [Yazidi Sun 21 Rays](https://openclipart.org/detail/196027) by Magirly | CC0 |
| `sun-wheel` | [Tribal Sun symbol](https://openclipart.org/detail/318933) by Falco276 | CC0 |
| `craters` | [Vintage Planet](https://openclipart.org/detail/326068) by GDJ | CC0 |
| `bands`, `gas` | [Vintage Jupiter And Saturn](https://openclipart.org/detail/326063) by GDJ | CC0 |
| `saturn-drawn` | [Drawing of Saturn](https://openclipart.org/detail/309851) by j4p4n | CC0 |
| `glow-bright`, `glow-long`, `glow-crossed`, `glow-halo` | [Particle Pack](https://kenney.nl/assets/particle-pack) by Kenney | CC0 |
| `astrolabe` | [Astrolabe plan, fig. 3](https://commons.wikimedia.org/wiki/File:Astrolabe_plan_fig3.jpg) by François Nau, *Journal asiatique*, 1899, without the ring it hangs from | Public domain |
| `astrolabe-grid` | [Chaucer Astrolabe (Rete)](https://commons.wikimedia.org/wiki/File:Chaucer_Astrolabe_(Rete).svg) by Inductiveload, 2008, without the tab at its top | Public domain |

The plain stars are outlines in `src/model/data/chartMarks.json`. The ones named `rapier-` are from the [Rapier gallery](https://rapier.website/gallery#elements) (CC0), and the rest are from [Noto Sans Symbols 2](https://fonts.google.com/noto/specimen/Noto+Sans+Symbols+2), under the SIL Open Font License 1.1 in `../fonts/symbols/scene-marks-OFL.txt`.

The app itself draws the sky behind them, the lines between them, and the rings and belts.
