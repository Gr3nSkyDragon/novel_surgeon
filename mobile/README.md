# Novel Surgeon Apprentice

A pocket companion to the desktop app, for getting ideas down while they are fresh.

- **Projects**, behind the button at the top left, are the same as the desktop's: a book with its own scratchpad, notes, outline, boards, and Story Bible. Opening one changes every tab to it, and nothing is shared between two. A project has one page in each tab, and any number of boards. A book whose file has a cover shows it in the list, and as the first page of the reader (`src/Cover.tsx`). *Loose pages* are for what has no book yet; the arrow beside one moves it into a project. Work from before there were projects is sorted into its book, and the rest is loose (`src/model/projects.ts`).
- **Scratchpad** opens first, with the cursor ready.
- **Notes** are short and quick, typed or dictated. The dots at the foot of a note drag it up or down, and the circle gives it a color, which goes to the desktop with it. The order stays on the phone. *Keep recording* saves the sound with a dictated note, to play back or share. Off, the sound is never saved.
- **Write** is a simplified version of the desktop's writing page: one chapter at a time, with bold, italics, scene breaks and footnotes (tap a number to read or change one). Enter works as in the desktop's *Enter, Enter, Enter*: once for a paragraph, twice for a scene break, three times for a new chapter. Chapters can be added, renamed, moved and deleted, and numbered titles count themselves. *Read aloud* starts at the cursor and goes on through the book, with the voices on the phone that need no network. The book button opens the *reader*: the whole book as pages to turn, with a bookmark, text size, font and page color kept on the phone. Nothing can be edited there; *Edit here* goes back to Write at that page.
- **Scenes**, behind the chapter button in Write, has the book as cards, one to a scene: what happens, how far along it is, point of view, place, who is there, and when. A card moves with its words, also into the next chapter. *Setups and payoffs* lists what is planted and what still waits to be paid off. People and places come from the book's Story Bible, and new ones go into it (`src/ScenesScreen.tsx`, `src/model/scenes.ts`). A scene's words are the same here and in Outline; a scene added in one shows in the other after the next copy from the desktop.
- **Snapshots**, beside it, keep a chapter's words under a name, to compare or restore. They go to the desktop and come from it with the whole book, and are kept apart from the pages (`src/snaps.ts`). One deleted on the phone stays on the desktop.
- **Outline** is numbered and lettered (1, a, i). Enter makes the next point: once for the same level, twice for a sub level, three times for one level up, four for two levels up, and so on to the top. Backspace takes a press back. Under the point are buttons to add one and to move or delete it, blank or not. *Settings*, at the foot of the Projects list, can also show an *Add* row that jumps straight to any level.
- **Board** is freeform, for brainstorming. Ideas stay where they are put. Tap to add, with Enter for a new row and *Done* or a tap elsewhere to finish. Drag to move an idea with what it is connected to, hold first to move it alone. To connect a selected idea, drag from its round link button to another idea, or tap *Connect* and then the others; an empty spot makes a new, connected one. The same again disconnects. Resting one idea on another works too. The picture button puts a photo from the camera or the phone in an idea, or on the board by itself; pictures go to the desktop with the board. Also: hold on empty space and circle ideas to select or group them, pinch to resize or zoom.
- **Story Bible** has the desktop's Overview, Characters, and World: the same entries, with short or comprehensive sheets, extra fields, and themes. Every entry can have a main picture and reference images, from the camera or the phone (`src/PictureSheet.tsx`, `src/References.tsx`). When a desktop book has Story Bible pictures this phone doesn't, it asks whether to bring in all, the main ones, or none (`src/BookPictures.tsx`). Those left out are still named in the book, so sending it back removes nothing. *Relationships*, on an entry's page, are the links the desktop draws on its map. How names are said, templates, and the printed glossary stay on the desktop.

**Dictation** works in every mode. Words show as they are said and settle at each pause (*Settings > Show words as you speak* turns that off). "New paragraph", "open quote" and "close quote" work as on the desktop. In the Story Bible, words go where you last tapped; on a list, they name a new entry. It understands English and runs on the phone: sound is never sent anywhere. On an iPhone it is the phone's own recognizer, held to on-device use. On Android the engine is [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0) with the [Moonshine](https://github.com/moonshine-ai/moonshine) base English model (MIT).

*Settings*, at the foot of the Projects list, has the dictation and Enter options, page color, fonts, theme, and accent. The colors match the desktop's until others are picked; they come over with each transfer over Wi-Fi. The fonts that come with the app are under the SIL Open Font License.

The *Desktop* button at the top of every tab sends and receives. *Send over Wi-Fi* and *Receive over Wi-Fi* need *Tools > Apprentice* open on the desktop, which the phone looks for by itself. The first time, both show a number to compare (`src/model/meet.ts`), or the QR code there can be scanned. *Send as a file* makes a file for the desktop's *Import Files*. Notes and scratchpad pages go into the open book's own, boards arrive as boards, and an outline opens in a dialog that shows what would change first. Sending a page again updates it; if the desktop changed it too, both versions are kept. In the Story Bible, a field changed in both places keeps the desktop's words, with the phone's under them. A single chapter comes in as a new one each time.

The desktop listens only while *Tools > Apprentice* is open, and only to its own network. Everything is encrypted with a key that only the two have, from pairing (`src/model/link.ts` on both sides; `electron/link.cjs` and `Wire.java`, `Finder.java` and `DesktopPlugin.swift` only carry the bytes).

**Desktop books** come in over Wi-Fi or with *Import from a file*, from the file the desktop makes with *Tools > Export > Novel Surgeon Project*. The whole project comes: the book's notes, scratchpad, outline, boards, and Story Bible open in the other tabs (`src/model/pages.ts`). Text is shown plain, with no ornamentation. How the book looks (page style, ornaments, drop caps, fonts, front and back pages, covers) is remembered in the book's `look`, and put back untouched whenever the book leaves; its picture and font files stay in the original file, which is kept too. To bring the work home, choose *Whole project*, from any tab. An outline changed on the phone goes along as a second file, since the desktop shows what it would move before it does. The rules are in the desktop's `src/model/phone.ts`: only what changed on the phone comes in, a chapter changed in both places keeps the desktop's version and puts the phone's in Cut Content, and nothing written is deleted, so an entry deleted on the phone comes back with the next copy from the desktop. Scenes and setups follow the same rules one field at a time (`phoneScenes.ts`), as do snapshots (`phoneSnapshots.ts`); a setup or relationship removed on the phone is removed on the desktop if nothing was done to it there since. Moved chapters are carried over only by sending the outline. Opening a newer desktop copy on the phone follows the same rules.

*Settings > Tabs* shows tabs as icons or text, hides them, and puts them in order. Hidden ones keep their pages, and still go with the whole project.

## Run

```sh
npm install         # Node 24 or newer
npm run dev        # opens to phones on the same network
npm test
npm run speech     # once: downloads the speech engine and model (about 170 MB)
npm run android    # builds, and copies the app into android/
cd android && ./gradlew assembleRelease
npm run ios        # on a Mac: the same for ios/, to open in Xcode
```

## Builds on GitHub

The *Apprentice* workflow (`.github/workflows/apprentice.yml`) builds the app for both phones, for a version tag or when started by hand on the Actions tab. The builds are attached to the run under *Artifacts*. A push to `main` only runs the *Tests* workflow.

- **Android:** a version tag also puts the `.apk` on the release. Releases are signed with the app's own key, saved as the repository secrets `ANDROID_KEYSTORE` (the PKCS #12 file in base64, alias `apprentice`) and `ANDROID_KEYSTORE_PASSWORD`. **Keep a backup of both.** Android only updates an app signed with the same key; without it, people would have to uninstall the app, which deletes their writing.
- **iPhone:** an unsigned `.ipa`, for [AltStore](https://altstore.io), which signs it with your own Apple ID. A version tag puts it on the release with `altstore.json` (`scripts/altstore.py`), the list AltStore reads. In AltStore, add this source once, and new versions show up there:

  `https://novelsurgeon.com/altstore.json`

  It leads to the newest release's copy (`website/_redirects`). With a free Apple ID the app has to be refreshed in AltStore every 7 days.
