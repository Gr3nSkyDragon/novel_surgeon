# Novel Surgeon

Plan, write, edit, and publish a novel in one app, for Windows, Mac, and Linux. No account and no cloud: a book is a folder of Markdown chapters on your own computer.

[Website](https://novelsurgeon.com) · [Download](https://github.com/Gr3nSkyDragon/novel_surgeon/releases/latest)

## What it does

- **Plan:** outline and scene cards, more than 60 story structures and your own, a Story Bible with relationships and maps, star charts, and solar systems you can draw in the app, idea boards, Plot Grid, Plotlines, Timeline with a calendar you can invent, and Story Graph. A research library keeps links, pictures, and files with the book. A shelf of books can share one series.
- **Write:** one chapter at a time or the whole book as one page, with notes, footnotes, a thesaurus, dictation, sprints, goals, and a minimal mode. *Ctrl+P* goes to anything, does anything, and searches every book.
- **Revise:** revision passes, alternate versions, snapshots, comments and tracked changes brought in from Word, and Insights into word choice, pacing, dialogue, and continuity.
- **Publish:** Word (with Standard Manuscript Format), EPUB, PDF, KDP paperbacks with covers, MP3 audiobooks, and web serial posts.
- **Screenplays:** a script editor that opens and saves PDF, Fountain, and Final Draft files, with snapshots, revision passes, a Story Bible, and Read Aloud. One can start from a novel's scenes.
- **Import:** Word, Markdown, RTF, plain text, Scrivener projects, and notes from Obsidian or a folder of Markdown.
- **[Novel Surgeon: Apprentice](mobile/README.md):** a lite studio for Android and iPhone that trades whole projects with the desktop over Wi-Fi or as a file, or keeps in step by itself.
- **Scribe:** Missives, photos of handwriting sent from Apprentice or added on the desktop, scanned PDFs too. Those taken together make a stack. A model on your own computer reads one, or a whole stack, and each can be saved as a loose page, a chapter, or an outline whose lines name chapters or are their beats.

## Install

Get the app from the [latest release](https://github.com/Gr3nSkyDragon/novel_surgeon/releases/latest). It isn't signed with a paid certificate, so the first launch needs a nudge:

- **Windows:** choose *More info*, then *Run anyway*.
- **Mac:** open *System Settings > Privacy & Security* and choose *Open Anyway*.
- **Linux (beta):** for Intel and AMD computers. Allow the `.AppImage` to run as a program in its Properties, then open it. On Ubuntu, Debian, and Mint, you can install the `.deb` instead.
- **Android 8 or newer:** open the `.apk` and allow your browser to install apps.
- **iPhone, iOS 16 or newer:** add `https://novelsurgeon.com/altstore.json` as a source in [AltStore](https://altstore.io).

Desktop updates download by themselves, and install only when you choose *Restart to Update*. The `.deb` and the standalone Windows `.exe` only tell you there is a new version.

## Your files

Books are in `Documents/Novel Surgeon`, or a folder you choose in *Settings > Books and Backups*, one folder each:

| Path | Holds |
|---|---|
| `chapters/` | A Markdown file for each chapter, in reading order |
| `project.json` | Everything else: outline, Story Bible, boards, notes, settings |
| `snapshots/` | Saved snapshots, by chapter |
| `assets/` | Pictures |
| `bluepencil.toml` | Points the Blue Pencil CLI at the chapters |

Pictures in `Spare Covers`, beside the books, are covers without a book yet.

Books are backed up daily and on closing, to `Backups` beside them or a folder you choose there too. A `.novelsurgeon` file is a zip of the book's folder.

Dictation, the natural voices, and Insights run on your computer. The speech model (80 MB) and voices (340 MB) are downloaded from Hugging Face the first time you use them.

## Development

```sh
npm install
npm run desktop    # the app in its own window
npm run dev        # in a browser, at http://127.0.0.1:1420
npm test
npm run build
npm run release    # builds the apps for this computer, in release/
```

Apprentice is in [mobile](mobile/README.md), with its own commands.

Colors, shapes and wording follow [DESIGN.md](DESIGN.md).

### Releasing

Raise the version in `package.json`, then push a tag with the same number. The tag needs its own push:

```sh
git tag v1.2.3
git push origin v1.2.3
```

GitHub Actions builds the desktop and phone apps and publishes the release. If no Mac is free, it retries by itself for about 5 hours. Pushes to `main` only run the tests. For apps without a release, choose *Run workflow* on the Actions tab.

### Website

`website/` is plain HTML with no build step. Its Apothecary page is made from the app's list: run `npm run apothecary` after changing `src/model/apothecary.ts`. The sample book is the app itself, built into `website/demo` from `demo/`: run `npm run demo` before a release. On Cloudflare Pages, use production branch `main`, root directory `website`, output directory `/`, and no framework or build command. Every push to `main` updates it.

## License

The code is under the [Apache License 2.0](LICENSE): copy it, change it, and use it in your own projects, free or paid.

The names "Novel Surgeon" and "Novel Surgeon: Apprentice", and their logos and icons, are not. If you share your own version, give it a different name and icon. See [TRADEMARKS.md](TRADEMARKS.md).

Everything under Credits keeps its own license.

## Credits

The app lists these too, under *Settings > Credits*.

- [Blue Pencil](https://github.com/writerslogic/bluepencil) by David Condrey, WritersLogic (Apache 2.0): the analysis behind Insights and line notes.
- [Harper](https://github.com/Automattic/harper) by Elijah Potter and Automattic (Apache 2.0): the grammar check.
- [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad (Apache 2.0), [converted by onnx-community](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX): the natural voices. Pronunciation lists and the MP3 encoder are credited in [public/voice](public/voice/README.md).
- [Whisper](https://github.com/openai/whisper) by OpenAI (MIT): dictation.
- [llama.cpp](https://github.com/ggml-org/llama.cpp) by Georgi Gerganov and the ggml authors (MIT): the engine that runs Scribe.
- [Xiaomi-OCR-0](https://huggingface.co/prithivMLmods/Xiaomi-OCR-0-GGUF) by Xiaomi (Apache 2.0), converted by prithivMLmods: Scribe's Light reader.
- [GLM-OCR](https://huggingface.co/zai-org/GLM-OCR) by Z.ai (MIT), [converted by ggml-org](https://huggingface.co/ggml-org/GLM-OCR-GGUF): Scribe's Quick reader, and the one on the phone.
- [Qwen3.5 9B](https://huggingface.co/Qwen/Qwen3.5-9B) by the Qwen team at Alibaba (Apache 2.0), [converted by Unsloth](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF): Scribe's Careful reader.
- [Fantasy map brushes](https://kmalexander.com/free-stuff/fantasy-map-brushes/) by K. M. Alexander (CC0): the map maker's stamps, with his [decorative assets](https://kmalexander.com/free-stuff/decorative-assets/) and [typefaces](https://kmalexander.com/free-stuff/typefaces/), and heraldry from [Openclipart](https://openclipart.org) (all CC0). Its papers, by Sunshineq, Kenney, Nia Mi, 810, Q_x, Luke.RUSTLTD, VWolfdog, cron, and Flixberry Entertainment (all CC0), are credited in [public/maps](public/maps/README.md), and its lettering in [public/fonts/maps](public/fonts/maps/README.md).
- *Urania's Mirror*, from the [Library of Congress](https://www.loc.gov/item/2002695513/) (public domain): the chart maker's figures. Its planets, comet, cluster, and eclipse are cut from [Étienne Léopold Trouvelot's drawings](https://commons.wikimedia.org/wiki/Category:The_Trouvelot_Astronomical_Drawings) (public domain), its suns and engraved planets come from [Openclipart](https://openclipart.org) (CC0), and its stars from [Noto Sans Symbols 2](https://fonts.google.com/noto/specimen/Noto+Sans+Symbols+2) (SIL Open Font License 1.1), [Rapier](https://rapier.website/gallery) (CC0), and [Kenney](https://kenney.nl/assets/particle-pack) (CC0). Its painted planets are by [Kenney](https://opengameart.org/content/planets-8) and [Wisedawn](https://opengameart.org/content/20-cc0-planet-sprites) (both CC0), its astrolabes by [François Nau](https://commons.wikimedia.org/wiki/File:Astrolabe_plan_fig3.jpg) and [Inductiveload](https://commons.wikimedia.org/wiki/File:Chaucer_Astrolabe_(Rete).svg) (both public domain), and its constellations are from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn ([BSD 3-Clause](public/charts/constellations-license.txt)). See [public/charts](public/charts/README.md).
- [WordNet 3.1](https://wordnet.princeton.edu) by Princeton University ([WordNet License](public/thesaurus/LICENSE.txt)): the thesaurus.
- [Courier Prime](https://quoteunquoteapps.com/courierprime/) (SIL Open Font License): the screenplay typeface.
- [pdf.js](https://github.com/mozilla/pdf.js) by Mozilla (Apache 2.0): reads scripts from PDFs.
- [Fountain](https://fountain.io): the format scripts are saved in.
- Message designs made by people: [Fantasy UI Borders](https://kenney.nl/assets/fantasy-ui-borders) by Kenney, [Pixel Speech Bubbles](https://opengameart.org/content/pixel-speech-bubbles) by TokyoGeisha, and [Comic speech balloons](https://opengameart.org/content/comic-speech-balloons) by Rawdanitsu (all CC0), and [augmented-ui](https://github.com/propjockey/augmented-ui) by James0x57 and PropJockey (BSD 2-Clause). See [message designs](public/bubbles/README.md).
- EB Garamond, Cormorant Garamond, Crimson Pro, Libre Baskerville, Libre Caslon Text, Vollkorn, Alegreya, Literata, IM Fell English, and Sorts Mill Goudy, for the text of books: see [text typefaces](public/fonts/text/README.md).
- Ornaments, drop caps, and symbols: see [ornaments](public/ornaments/README.md), [drop caps](public/fonts/dropcaps/README.md), and [symbols](public/fonts/symbols/README.md).
- Story structures: Gustav Freytag (Freytag's Pyramid), Blake Snyder (*Save the Cat!*), Joseph Campbell and Christopher Vogler (the Hero's Journey), Dan Wells (Seven-Point Structure), Dan Harmon (the Story Circle), Gwen Hayes (*Romancing the Beat*), Kenn Adams (the Story Spine), John Gardner (the Fichtean Curve), Kat O'Keeffe (the 27-Chapter Method), Frank Daniel (the Eight-Sequence Structure), Lester Dent (the Pulp Formula), Maureen Murdock (the Heroine's Journey), Kim Hudson (the Virgin's Promise), and K. M. Weiland (the change, flat, disillusionment, fall, and corruption arcs). The descriptions are Novel Surgeon's own.

Inspiration, with none of their code used:

- [StoryLine](https://github.com/PixeroJan/obsidian-storyline) by Jan Sandström (MIT): the Plot Grid, Plotlines, Timeline, and Story Bible.
- [NEO](https://github.com/hughhowey/neo) by Hugh Howey: poetry and the screenplay pages.
- [LocalSend](https://github.com/localsend/localsend) by Tien Do Nam (Apache 2.0): trading projects between the phone and the desktop over Wi-Fi.
- [BYOK Studio](https://byok.io/studio).
