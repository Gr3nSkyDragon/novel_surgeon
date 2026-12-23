# Novel Surgeon Mobile

A pocket companion to the desktop app, for getting ideas down while they are fresh. An early prototype.

- **Scratchpad** opens first, with the cursor ready.
- **Outline** is numbered and lettered (1, a, i). Enter makes the next point: once for the same level, twice for a sub level, three times for one level up, four for two levels up, and so on to the top. Backspace takes a press back. The strip under the point jumps straight to any level.
- **Brainstorm** is a freeform board. Ideas stay where they are put. Tap to add, drag to move an idea with what it is linked to, hold first to move it alone, rest it on another to link or unlink them, hold on empty space and circle ideas to select or group them, pinch to resize or zoom.

*Send to desktop* copies or shares an outline as a Markdown list, which the desktop's *Outline > From an outline…* reads.

## Run

```sh
npm install         # Node 24 or newer
npm run dev        # opens to phones on the same network
npm test
npm run android    # builds, and copies the app into android/
cd android && ./gradlew assembleDebug
```

The desktop's `src/model` is shared, so this folder has to stay inside the repo.
