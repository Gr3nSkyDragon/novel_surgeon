# Scene marks font

`scene-marks.ttf` holds the typed scene break marks offered in Settings > Ornaments:
the asterism, fleurons, stars, diamonds, florettes and the fleur-de-lis. Most e-readers,
and some copies of Word, have no font with these characters and show an empty box, so
Novel Surgeon puts this font into each e-book and Word file whose scene breaks use one.

It is made by `scripts/build_scene_font.py` from three Noto fonts, unmodified from
Google's font repository (https://github.com/google/fonts), all under the SIL Open
Font License 1.1 (`scene-marks-OFL.txt`):

| Marks | Font |
|---|---|
| ❦ ❧ ☙ ✦ ✧ ✵ ❋ ◆ ◇ ❖ ✽ ❀ ✿ ❁ | Noto Sans Symbols 2 |
| ⁂ | Noto Serif |
| ⚜ | Noto Sans Symbols |

To offer another mark, add it to `CODEPOINTS` in the script and to `SCENE_TEXT` and
`SCENE_FONT_RANGE` in `src/model/ornaments.ts`, then run the script again.
