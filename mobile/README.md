# Novel Surgeon Apprentice

A pocket companion to the desktop app, for getting ideas down while they are fresh. An early prototype.

- **Scratchpad** opens first, with the cursor ready.
- **Notes** are short and quick, typed or dictated. *Keep recording* saves the sound with a dictated note, to play back or share. Off, the sound is never saved.
- **Write** is a simplified version of the desktop's writing page: one chapter at a time, with bold, italics and scene breaks. Chapters can be added, renamed, moved and deleted, and numbered titles count themselves. *Read aloud* starts at the cursor and goes on through the book, with the voices on the phone that need no network. The book button opens the *reader*: the whole book as pages to turn, with a bookmark, text size, font and page color kept on the phone. Nothing can be edited there; *Edit here* goes back to Write at that page.
- **Outline** is numbered and lettered (1, a, i). Enter makes the next point: once for the same level, twice for a sub level, three times for one level up, four for two levels up, and so on to the top. Backspace takes a press back. Under the point are buttons to add one and to move or delete it, blank or not. *Settings*, at the foot of every page list, can also show an *Add* row that jumps straight to any level.
- **Brainstorm** is a freeform board. Ideas stay where they are put. Tap to add, drag to move an idea with what it is linked to, hold first to move it alone, rest it on another to link or unlink them, hold on empty space and circle ideas to select or group them, pinch to resize or zoom.

**Dictation** works in every mode. Words appear at each pause. "New paragraph", "open quote" and "close quote" work as on the desktop; in the Outline, "next point", "go deeper", "go back up" and "go to the top", said on their own, make the next point. It understands English and runs on the phone: sound is never sent anywhere. The engine is [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0) with the [Moonshine](https://github.com/moonshine-ai/moonshine) base English model (MIT).

*Send to desktop* works from every tab. Paired phones send straight to the desktop: open *Tools > Apprentice* there, scan its QR code once, and tap *Send now*. Otherwise share a file and pick it in the desktop's *Import Files*. Notes and scratchpad pages go into the open book's own, boards arrive as boards, and an outline opens in a dialog that shows what would change first. Sending a page again updates it; if the desktop changed it too, both versions are kept. A single chapter comes in as a new one each time.

The desktop listens only while *Tools > Apprentice* is open, and only to its own network. Everything is encrypted with the key in the QR code (`src/model/link.ts` on both sides; `electron/link.cjs` and `Wire.java` only carry the bytes).

**Desktop books** open from Write's book list, straight from a paired desktop or from the file it makes with *Tools > Export > Novel Surgeon Project*. The book's notes, scratchpad, outline and boards open in the other tabs (`src/model/pages.ts`). Text is shown plain, with no ornamentation. How the book looks (page style, ornaments, drop caps, fonts, front and back pages, covers) is remembered in the book's `look`, and put back untouched whenever the book leaves; its picture and font files stay in the original file, which is kept too. To bring the work home, send the whole book. The rules are in the desktop's `src/model/phone.ts`: only what changed on the phone comes in, a chapter changed in both places keeps the desktop's version and puts the phone's in Cut Content, and nothing is deleted. Moved chapters are carried over only by sending the outline. Opening a newer desktop copy on the phone follows the same rules.

## Run

```sh
npm install         # Node 24 or newer
npm run dev        # opens to phones on the same network
npm test
npm run speech     # once: downloads the speech engine and model (about 170 MB)
npm run android    # builds, and copies the app into android/
cd android && ./gradlew assembleDebug
```

The desktop's `src/model` is shared, so this folder has to stay inside the repo.
