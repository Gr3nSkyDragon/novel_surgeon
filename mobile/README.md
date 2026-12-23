# Novel Surgeon Mobile

A pocket companion to the desktop app, for getting ideas down while they are fresh. An early prototype.

- **Scratchpad** opens first, with the cursor ready.
- **Notes** are short and quick, typed or dictated. *Keep recording* saves the sound with a dictated note, to play back or share. Off, the sound is never saved.
- **Write** is a simplified version of the desktop's writing page: one chapter at a time, with bold, italics and scene breaks. Chapters can be added, renamed, moved and deleted, and numbered titles count themselves. *Read aloud* starts at the cursor and goes on through the book, with the voices on the phone that need no network.
- **Outline** is numbered and lettered (1, a, i). Enter makes the next point: once for the same level, twice for a sub level, three times for one level up, four for two levels up, and so on to the top. Backspace takes a press back. The strip under the point jumps straight to any level.
- **Brainstorm** is a freeform board. Ideas stay where they are put. Tap to add, drag to move an idea with what it is linked to, hold first to move it alone, rest it on another to link or unlink them, hold on empty space and circle ideas to select or group them, pinch to resize or zoom.

**Dictation** works in every mode. Words appear at each pause. "New paragraph", "open quote" and "close quote" work as on the desktop; in the Outline, "next point", "go deeper", "go back up" and "go to the top", said on their own, make the next point. It understands English and runs on the phone: sound is never sent anywhere. The engine is [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0) with the [Moonshine](https://github.com/moonshine-ai/moonshine) base English model (MIT).

*Send to desktop* copies or shares an outline as a Markdown list, which the desktop's *Outline > From an outline…* reads. From Write, it shares a chapter or the book as Markdown for the desktop's *Import Files*, or the book as a `.novelsurgeon` file for *Import a project*. A shared chapter comes in as a new one each time.

**Desktop books** open from Write's book list, from the file the desktop makes with *Tools > Export > Novel Surgeon Project*. They show as plain text; the book's design, pictures and planning pages stay in the file and go back as they came. To bring the work home, share the book file and pick it in the desktop's *Import Files* with the book open. The rules are in the desktop's `src/model/phone.ts`: only chapters changed on the phone come in, a chapter changed in both places keeps the desktop's version and puts the phone's in Cut Content, and nothing is deleted. Moves are not carried over. Opening a newer desktop copy on the phone follows the same rules.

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
