# Novel Surgeon

A local writing desk for a book stored as a folder of Markdown chapters.

## Install

Windows and Mac installers are on the [Releases page](https://github.com/Gr3nSkyDragon/novel_surgeon/releases).

They are not signed with a paid certificate yet, so the first launch needs a nudge. On Windows choose *More info*, then *Run anyway*. On a Mac open *System Settings > Privacy & Security* and choose *Open Anyway*.

## Run from source

```powershell
npm install
npm run desktop
```

That opens Novel Surgeon in its own window. To use a browser instead, run `npm run dev` and open http://127.0.0.1:1420. `Open the sample book` opens a book in memory until you save it to your library.

## Where books are kept

New books are created in `Documents\Novel Surgeon`, and the welcome page lists every book there. Deleting a book moves it to a `Deleted` folder until you empty it. `Open a book folder from somewhere else` opens a book stored anywhere.

The app used to be called Bookplate. If you have a `Documents\Bookplate` folder and no `Documents\Novel Surgeon`, it keeps using the old one. To move over, close the app and rename the folder.

## Notes and dictation

The Notes button in the top bar opens a sidebar of notes, kept with the book but never part of it. A new note (Ctrl+Shift+L) is pinned to your cursor, or to the words you have selected. While you are on the manuscript, *On this page* shows only the notes for the text on screen, each beside its line, and they come and go as you scroll. Pins stay with their words when you edit around them. *All* lists every note, in a pile for each chapter. Notes can be colored, and each one has a flag in the page's margin.

Press Dictate (or Ctrl+Shift+D from anywhere in a book) and talk; words appear when you pause. *Put in chapter* copies a note in at your cursor.

Spoken commands: "new paragraph", "open quote" and "close quote".

Dictation understands English. It runs OpenAI's Whisper model on your own computer, so audio is never sent anywhere or saved. The model (about 80 MB) is downloaded from Hugging Face the first time.

## What a project folder contains

`project.json` keeps the order, tags, outline, boards, notes and theme. `chapters/` holds one Markdown file per chapter, with a zero-padded prefix so the files stay in reading order. `bluepencil.toml` points the Blue Pencil CLI at those chapters. Mood-board pictures live in `assets/`.

## Checks

```powershell
npm test
npm run build
```

## Making a release

Push a version tag:

```powershell
git tag v0.2.0
git push origin v0.2.0
```

GitHub Actions builds the Windows and Mac apps and puts them on a draft release; look it over and publish it. Every push to `main` builds them too, without a release: open the run on the Actions tab and download them from *Artifacts*. `npm run release` builds an installer for the computer you are on, in `release/`.

The packaged app is the Electron one. `src-tauri` is an unfinished alternative that cannot list the books folder yet.
