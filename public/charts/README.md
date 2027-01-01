# The chart maker's pictures

None of these were made with AI. `scripts/build_chart_art.py` makes them from the originals.

- **figures:** cut from *Urania's Mirror*, a set of constellation cards engraved by Sidney Hall around 1825. The scans are from the [Library of Congress](https://www.loc.gov/item/2002695513/), which knows of no restrictions on them in the United States. They are in the public domain.
- **planets:** from the [planets](https://opengameart.org/content/planets-8) by Kenney (CC0).

The shapes of the real constellations are in `src/model/data/constellations.json`. `scripts/build_constellations.py` makes them from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, under the BSD 3-Clause license, a copy of which is beside this file.

Everything else on a chart is drawn by the app.
