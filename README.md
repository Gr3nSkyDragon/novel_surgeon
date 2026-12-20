# Novel Surgeon

A local writing desk for a book stored as a folder of Markdown chapters.

## Install

Windows and Mac installers are on the [Releases page](https://github.com/Gr3nSkyDragon/novel_surgeon/releases). Windows also has a standalone `.exe` that runs without installing.

They are not signed with a paid certificate yet, so the first launch needs a nudge. On Windows choose *More info*, then *Run anyway*. On a Mac open *System Settings > Privacy & Security* and choose *Open Anyway*.

New versions download by themselves and wait. A green *Restart to update* appears in the sidebar; nothing is installed, and the app never restarts, until you choose it. Your work is saved first. Turn this off under *Settings > Desk*. Version 0.1.0 does not have this yet, so update that one by hand.

## Run from source

```powershell
npm install
npm run desktop
```

That opens Novel Surgeon in its own window. To use a browser instead, run `npm run dev` and open http://127.0.0.1:1420. `Open the sample book` opens a book in memory until you save it to your library.

## Where books are kept

New books are created in `Documents\Novel Surgeon`, and the welcome page lists every book there. Deleting a book moves it to a `Deleted` folder until you empty it. `Open a book folder from somewhere else` opens a book stored anywhere.

The app used to be called Bookplate. If you have a `Documents\Bookplate` folder and no `Documents\Novel Surgeon`, it keeps using the old one. To move over, close the app and rename the folder.

## Exporting

Tools > Export offers what the page you are on can make:

| Page | Exports |
|---|---|
| Write | The novel as a Word document, a plain Word manuscript, an EPUB, a regular PDF, a paperback PDF for KDP, or an MP3 audiobook |
| Outline | The outline as Word or PDF |
| Idea board, Mood board | The whole board as a PNG picture or a PDF |
| Insights | A report with every figure, as Word or PDF |

Fonts, drop caps and ornaments are embedded in the exported files.

## Book design

*Settings > Ornaments* puts a headpiece above each chapter, a tailpiece below it, and a mark at each scene break. All are scaled to fit the text column. *Settings > Drop cap* has typefaces and illustrated alphabets. Where they come from is listed in [public/ornaments](public/ornaments/README.md) and [public/fonts/dropcaps](public/fonts/dropcaps/README.md).

Both have *Add your own*. Ornaments can be any picture: the white around it is trimmed, and it prints in the ornament color or in its own colors. Drop caps can be a font file, or pictures of letters named after their letter (`B.png`); they print in one color. What you add is offered in every book on this computer, and copied into each book that uses it. Only add art you have the right to publish.

Front pages (copyright, dedication) and back pages (about the author, author website, other works) are in the sidebar, around the chapters.

## Notes and dictation

The Notes button in the top bar opens a sidebar of notes, kept with the book but never part of it. A new note (Ctrl+Shift+L) is pinned to your cursor, or to the words you have selected. While you are on the manuscript, *On this page* shows only the notes for the text on screen, each beside its line, and they come and go as you scroll. Pins stay with their words when you edit around them. *All* lists every note, in a pile for each chapter. Notes can be colored, and each one has a flag in the page's margin.

The Outline, each board and Insights keep notes of their own: open the sidebar there to see them.

Press Dictate (or Ctrl+Shift+D from anywhere in a book) and talk; words appear when you pause. *Put in chapter* copies a note in at your cursor.

Spoken commands: "new paragraph", "open quote" and "close quote".

Dictation understands English. It runs OpenAI's Whisper model on your own computer, so audio is never sent anywhere or saved. The model (about 80 MB) is downloaded from Hugging Face the first time.

## Reading aloud and MP3s

*Read aloud* (Ctrl+Shift+Space) reads the book from your cursor, or from the top of the page, and highlights each line as it goes. The bar at the bottom steps between lines and has the voice, the speed, and *How names are said*, where you can spell out an invented name the way it sounds (`KEE-va`).

*Export > MP3 audiobook* reads the whole book, or the chapters you pick, into MP3 files: one for each chapter in a zip, or one for the whole book with chapter marks. It runs in the background while you write. Finished chapters are kept on your computer, so after a stop, or a change to one chapter, only what is missing is read again.

The natural voices are [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0). They run on your own computer, on the graphics card where that is quicker, so the manuscript is never sent anywhere. The model (about 330 MB) is downloaded from Hugging Face the first time. The voices that came with your computer also work for reading aloud, without a download, but cannot make MP3s. What the pronunciation lists and the MP3 encoder are built on is listed in [public/voice](public/voice/README.md).

## Insights

Insights reads the whole book and shows its word choice, filter words, style, rhythm and structure, next to measured figures from published fiction. *Filter words* lists every "she saw", "he felt" and "seemed" in the narration, in its sentence. Where the figures come from is at the bottom of the page.

## What a project folder contains

`project.json` keeps the order, tags, outline, boards, notes and theme. `chapters/` holds one Markdown file per chapter, with a zero-padded prefix so the files stay in reading order. `bluepencil.toml` points the Blue Pencil CLI at those chapters. Mood-board pictures live in `assets/`.

## Checks

```powershell
npm test
npm run build
```

## Making a release

Raise the version in `package.json`, then push a version tag. Installed copies find the release by its number, so it must be higher than the last one:

```powershell
git tag v0.4.0
git push origin v0.4.0
```

GitHub Actions builds the Windows and Mac apps and publishes a release with them, including a standalone Windows exe beside the Setup installer. The tag needs its own push: a plain `git push` leaves it behind. Every push to `main` builds them too, without a release: open the run on the Actions tab and download them from *Artifacts*. `npm run release` builds the apps for the computer you are on, in `release/`.

The packaged app is the Electron one. `src-tauri` is an unfinished alternative that cannot list the books folder yet.
