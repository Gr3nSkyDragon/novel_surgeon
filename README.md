# Novel Surgeon

A local writing desk for a book stored as a folder of Markdown chapters.

## Install

Windows and Mac installers are on the [Releases page](https://github.com/Gr3nSkyDragon/novel_surgeon/releases). Windows also has a standalone `.exe` that runs without installing. The `.apk` there is Apprentice, for Android 8 or newer. On an iPhone, add `https://novelsurgeon.com/altstore.json` as a source in [AltStore](https://altstore.io).

They are not signed with a paid certificate yet, so the first launch needs a nudge. On Windows choose *More info*, then *Run anyway*. On a Mac open *System Settings > Privacy & Security* and choose *Open Anyway*.

New versions download by themselves and wait. A green *Restart to Update* appears in the sidebar; nothing is installed, and the app never restarts, until you choose it. Your work is saved first. On Windows a small window shows the install's progress until the new version opens. Turn this off under *Settings > Desk*. Version 0.1.0 does not have this yet, so update that one by hand.

Desk settings (theme, switches, goals, reading voice) are also copied to `settings.json` in the books folder, so an update or a reinstall that clears the app's own storage puts them back as they were.

## Run from source

```powershell
npm install
npm run desktop
```

That opens Novel Surgeon in its own window. To use a browser instead, run `npm run dev` and open http://127.0.0.1:1420. `Open the sample book` opens a book in memory until you save it to your library.

## Where books are kept

New books are created in `Documents\Novel Surgeon`, and the welcome page lists every book there. Books can be grouped onto named shelves. Right-click a shelf to bundle its books into an omnibus, after putting them in the order you want. Deleting a book moves it to a `Deleted` folder until you empty it. `Open a book folder from somewhere else` opens a book stored anywhere.

**Backups are automatic.** The whole book is copied the first time you open it each day, and again when you close it (or the app), if anything has changed. The newest five copies are kept, then one a day for a week and one a week for two months. *Settings > Backups* lists the open book's, as does *Backups* in the *Revisions* menu, or in any book's right-click menu on the welcome page: *Restore* puts the whole book back, keeping it as it was as one more backup, and *Open as a copy* adds the old version to your library as a book of its own. They are ordinary book folders in `Documents\Novel Surgeon\Backups`. A deleted book takes its backups with it to `Deleted`. A book opened from another folder is backed up the same way in the desktop app, though not when the desk runs in a browser.

The phone app keeps backups of its own, in a separate folder on the phone: see [mobile/README.md](mobile/README.md).

**Keep them somewhere else.** Those backups start out on the same disk as your books. *Where backups go*, under that list in *Settings > Backups*, sends new ones to a folder you choose, such as one on another drive or one that syncs, in a `Novel Surgeon Backups` folder there. *Back up every book now* fills it straight away. Copies made before stay where they were, and can still be restored. While the drive is unplugged, copies go beside your books instead. The choice is kept in `backup-place.json`, and books opened from elsewhere in `outside-books.json`, both beside your books.

The app used to be called Bookplate. If you have a `Documents\Bookplate` folder and no `Documents\Novel Surgeon`, it keeps using the old one. To move over, close the app and rename the folder.

## Exporting

Tools > Export offers what the page you are on can make:

| Page | Exports |
|---|---|
| Write | The novel as a Word document, as a finished book or in Standard Manuscript Format, an EPUB, a Markdown file, a regular PDF, a paperback PDF for KDP, an MP3 audiobook, or the whole project |
| Outline | The outline as Word or PDF |
| Board | The whole board as a PNG picture or a PDF |
| Insights | A report with every figure, as Word or PDF |
| Plot Grid, Plotlines, Timeline, Story Graph, Story Bible | The whole project, which carries them |

Fonts, drop caps and ornaments are embedded in the exported files.

**Standard Manuscript Format** is one of the two layouts *Word Document* offers, for sending to agents and editors: letter pages with one-inch margins, 12-point Times New Roman or Courier New, double-spaced, `#` for a scene break, and each chapter a third of the way down a new page. The title page has your contact details, a rounded word count, the title and your name. Every page after it has your last name, the title and the page number at the top. Your design, cover, and front and back pages are left out. The details are saved with the book.

The PDFs open in a preview with two buttons. *Print* sends the pages to a printer. *Save .pdf* saves them as a PDF file straight away, at the book's page size. In a browser, where the app can't save one itself, *Save .pdf* opens the print window instead: choose *Save as PDF* there. The paperback cover's blank template has the same two buttons.

A book with an ebook cover carries it into the Word files, EPUB, regular PDF and MP3s. *Include the cover* in the Export menu, or in *Settings > This book*, leaves it out. *Chapters*, in the same menu, exports one chapter or several bundled together; *Export* in a chapter's own menu starts with that chapter picked.

The regular PDF comes in Letter, A4, A5 or B5. The paperback has KDP's usual sizes in inches, and the European ones: A4, A5, B5, the A, B and C formats, Royal, and a few more. KDP prints them all, but doesn't list every one; the preview says which to enter there as a custom size.

*Headers*, in the paperback's preview, sets what runs along the top of the pages: the chapter's title on both sides, the book's title on the left and the chapter's on the right, or nothing. The first page of a chapter never has one. The choice is saved with the book.

### The paperback's cover

**Book Preview** (*Tools > Book Preview*, while writing) shows the book as it will print, held open at two facing pages, starting at the chapter you are on. Click a page, press the arrow keys, or drag the slider to turn pages; a line on the contents page goes to its chapter. These are the pages of the paperback PDF, so the trim size, paper, and *Save .pdf* are right there. *Book*, next to the zoom buttons, gives the same view of a Regular PDF.

KDP takes a paperback's cover as a PDF of its own: back, spine and front on one sheet. *Tools > Export > Paperback for KDP > Cover* measures it from the trim size, the paper and the number of pages, and offers:

- **From the ebook cover.** The ebook cover becomes the front, with a solid color for the spine and back. The title and author on the spine are rotated or horizontal, each with a font and color of its own. The back can have words, with or without a shaded background. A publisher logo from the copyright page can go on the back, in any corner, and at the foot of the spine. Everything keeps clear of KDP's barcode.
- **My finished cover.** A PDF, which is saved untouched, or a picture. Either is checked against the size this book needs.
- **Blank template.** A guide to design over in another program.

*Save the cover with the pages* saves it each time the pages are printed or saved. KDP prints nothing on the spine of a book under 79 pages, so there it is left plain.

A project exports as one `.novelsurgeon` file with everything in it: chapters, notes, boards, pictures and writing history. *Import a project* on the welcome page adds it to the library of another copy of the app. It is an ordinary zip of the book's folder, so it can be opened without the app too.

*Import from Scrivener*, on the same page, turns a `.scriv` project (Scrivener 1, 2 or 3) into a new book. Choose its folder, a zip of it, or drop it in. Parts become acts, folders become chapters, and each document in one becomes a scene, with its synopsis and status in the Outline. Document notes and comments go to the chapter's notes, folders named for characters, places, things or groups fill the Story Bible, and research goes on the Scratchpad. A label with a character's name sets the scene's point of view. What Scrivener leaves out of its compile goes to Cut Content. Pictures, PDFs and what is in Scrivener's Trash stay behind. The Scrivener project isn't changed.

## Writing

- **Chapters** named "Chapter 12" or "Chapter Twelve: The Storm" renumber themselves as chapters are added, moved, merged and split. Other titles are never touched. Turn it off under *Settings > This book*. A prologue can become Chapter 1, and Chapter 1 can become a prologue, from the chapter menu; the numbered titles after it shift to match. Prologues are recognized however they are told apart: "First Prologue", "Prologue II", "The Ferryman Prologue".
- **Split and merge** are in each chapter's menu. A chapter can be split in several places at once, at its scene breaks, or at headings like "Chapter 2" inside it.
- **Continuous page**: the menu at the top of the Write page turns the manuscript into one long document. Every chapter near the screen is open for writing at once, the arrow keys, Page Down and Ctrl+End carry the cursor from one chapter into the next, and one set of formatting buttons serves them all. Show the whole book, one act, or any run of chapters. Chapters stay chapters: titles, pinned notes, line notes, saving and Ctrl+Z work as before, with Ctrl+Z going back across chapters in the order they were written in. A text selection still stays inside one chapter.
- ***Revisions***, at the top of every page, has every way back to how the book was: this chapter's snapshots and versions, the book's revision passes, Cut Content, backups, and the writing history in Insights.
- **Revision passes**: *Revision passes*, in that menu, starts a pass, such as Structure or Dialogue, and backs the book up first. From then on everything you change is colored as that pass's work, however it changed: typed, replaced, restored, or brought in from the phone. Only *Rename everywhere* leaves no marks. Start the next pass and its changes get a color of their own on top. Step through the changes to *Keep* or *Put back* each one, or click one on the page to see what it said before. A pass's own menu hides its changes, stops marking, keeps everything and finishes the pass, or puts everything back. The marks are never in your chapters' files or exports.
- **Versions** are in the *Revisions* menu and each chapter's own, and in a scene's details for one scene. Write a scene or chapter another way without losing the first, compare the two word by word, and *Put on the page* to swap them, as often as you like. The words that were on the page are kept in the other's place.
- **Snapshots** are in the same two menus. Save the chapter under a name before a big revision, then compare any snapshot with the chapter as it is now, word by word, or restore it. Restoring saves the words that were there as a snapshot first, and can be undone. They travel with an exported project, and to the phone and back.
- **Footnotes** go in with Ctrl+Alt+F or the footnote button on a chapter's toolbar. They number themselves, and are listed under the chapter, where you can change them. Clicking a number opens one too. *Settings > Desk* hides the list. Word gets real footnotes at the foot of the page. EPUBs link to a list at the end of the chapter, and PDFs, Markdown and web serial posts have that list too. In the chapter file one is written `^[like this]`. They are left out of word counts, Insights and reading aloud.
- **Thesaurus**: Shift+F7, or the arrows on a chapter's toolbar, lists other words for the selected one, or the one the cursor is in, sorted by meaning and in the same form: "walked" gets "strolled". Click one to put it in. A line note about a single word has a *Synonyms* button. It needs no connection.
- **Import Files**, at the bottom of the sidebar, reads Word (`.docx`), Markdown, `.rtf` and plain text, one or several at a time. Headings become chapters, and parts become acts. Bold, italics, quotations, poetry (from Markdown and this app's own Word files) and scene breaks are kept. Each list item and table row becomes a paragraph, and links keep their words. If there are footnotes, it asks whether to keep them as footnotes or make them notes pinned beside the text, which are never exported. Pictures are left out.
- **Poetry** starts with Ctrl+Shift+Enter, or the poetry button on a chapter's toolbar for the selected paragraphs. Lines are set in from the margins, and italic until you take that off. Enter makes a line, Enter again a new stanza, and once more goes back to prose. Every export keeps the lines, stanzas and spaces at the start of a line. In the chapter file each line starts with `|`.
- **Cut a passage** with the scissors button or Ctrl+Shift+X. It waits under *Cut Content* in the sidebar and can go back where it was, or in at your cursor.
- **Find and replace** (Ctrl+F, then *Replace*, or Ctrl+H) works across the whole book, and one undo takes back a *Replace all*.
- **The scratchpad** (Ctrl+Shift+K, or *Tools > Scratchpad*) opens in the notes panel: loose writing, typed or dictated, kept with the book and left out of the finished pages. *Full page* opens it as a sheet of paper like the manuscript, with dictation (Ctrl+Shift+D). *Back to the manuscript* (or Esc, or Ctrl+Shift+K) returns to where you were, and *Back to the panel* puts it beside your writing again. *Make a chapter* turns the selected words, or all of it, into a new chapter.

*Settings > Desk* has the rest, off until you turn them on: **smart punctuation** (curly quotes, dashes and ellipses), **typewriter scrolling**, **Show Markdown**, and a **daily mood log**.

**Focus on** *Paragraph* or *Sentence*, there too, dims everything but the one you are writing. It works with typewriter scrolling and in minimal mode.

**Suggest Story Bible names** offers the names and other names in your Story Bible as you begin to type one, so an invented name is always spelled the same. Tab takes the first, the arrow keys and Enter another, and Esc closes the list.

**Markdown mode** is on to begin with: `**bold**`, `*italics*`, `> ` for a quotation and `---` for a scene break turn into the real thing, and Backspace right after brings the symbols back. With it off, they are ordinary characters and stay as typed. **Show Markdown** is separate: the page shows the symbols themselves instead of the formatting. Where your own symbols could be mistaken for Markdown, the chapter file has a backslash before them.

**Spellcheck** can be turned off in the same place. Minimal mode has its own switch, off to begin with: move the mouse while in minimal mode, or look under *Settings > Minimal mode*.

**Page zoom.** Ctrl+= and Ctrl+- make the writing page larger or smaller, text, margins and width together, from 50% to 250%; Ctrl+0 puts it back. Ctrl and the mouse wheel (or a touchpad pinch) over the page do the same, and *Tools > Zoom* has buttons for it. Minimal mode keeps its own zoom, so a page made large for a full screen is back to its usual size when you leave.

The mood log asks how you are the first time you open a book each day, with the weather and temperature if you like. It is kept on this computer in `mood-log.json` beside your books, not inside any of them. Read or edit it under *Tools > Mood Log*.

**Sprints** time one sitting and count the words it adds. Start one from *Tools > Sprints*: choose one of the timers, or type your own length, and a word target if you like. *Save timer* keeps a length you typed, the × on a timer takes it away, and *Reset timers* brings back the first six. The time left shows in the top bar, and a soft chime sounds when it is up. Finished sprints are kept with the book, and the sprint window lists your recent and best ones. Turn on *Sprint dashboard mode* (in Settings, or in the sprint window) to keep the timer and this sprint's words and pace at the top of the notes panel, beside the goals box if *Goals dashboard mode* is on too. Drag a card by its handle, or use the arrow keys on the handle, to put the cards in the order you like.

**Acts** can be started from the sidebar: *Add an act* at the foot of the chapter list, or *New act from here* in a chapter's menu, which begins an act at that chapter.

**Vim keys** (*Settings > Desk > Writing*) bring Vim's normal and insert modes to the writing page, with its common motions, edits, and search. The keys are listed under *Shortcuts*.

**The desk's colors** are under *Settings > Desk > Theme*, light and dark, with a *Custom* scheme to pick your own.

**Scene cards.** On the Outline page, *Index cards* and then *Scenes* shows a card for every scene: what happens, its POV, cast, place, time, status and plotlines. Drag a card anywhere in the book, and the scene's words move with it, in one step you can undo. Filter the cards by plotline, POV or status, and color them by any of those or by the chapter's tag.

**Setups and payoffs.** In a scene's *Details*, *Set something up* names what is planted there and links it to the scene that pays it off; from the later scene, *Pay something off* does the same. The link holds wherever either scene is moved. The details also say who leaves the story for good in a scene, and which plotlines it is on.

**Story structures.** *From an outline* on the Outline page can start from the Three-Act Structure, Freytag's Pyramid, Save the Cat, the Hero's Journey, the Seven-Point Structure, the Story Circle, Romancing the Beat or the Story Spine: a chapter for each beat, what usually happens there as its synopsis, and a first scene marked *Idea*. Change it before or after laying it out. In a book that already has writing, the structure goes after your chapters and nothing is cut.

The *Idea Garden* in the sidebar holds the Board, the Plot Grid, Plotlines, the Story Graph, and the Timeline. Click it to fold them away.

**Getting around.** Ctrl+1 to Ctrl+5 go to the sidebar's top level: Write, Outline, Story Bible, Idea Garden and Insights. Ctrl+4 opens the Idea Garden and puts the keyboard on the page you used there last; the Up and Down arrows move between its pages, Enter opens one, and Left goes back up to the Idea Garden. The arrows move through the rest of the sidebar the same way.

The **Board** is for loose ideas, in words, pictures, or both. Keep as many boards as you like, each in its own tab; the Brainstorm and Mood Board pages of earlier versions are all here now. Double-click an empty spot for a note, or use the toolbar to add a topic, a note, or pictures. Any idea can take a picture: select it and click *Picture*, paste one, or drop one on it. Click or right-click an idea for its menu; *Color* there opens the colors. Drag from a dot on an idea's edge to connect it to another. Dragging an idea brings along everything it is connected to, as in Apprentice; hold Alt to move it alone. Ctrl+click or Shift+drag selects several, to color, group, or delete them together, *Tidy* them until none overlap, or connect two. A group has a name and an outline, and *Select* beside its name picks up everything in it. *Duplicate board*, in a tab's menu, makes a copy to try something else on.

The **Plot Grid** has a row for each chapter, under its act, and a column for each plotline: the mystery, the romance, a character's arc. Each cell says what that thread does in that chapter. The arrow keys move between cells, like a spreadsheet, once the caret reaches the edge of a cell's text. *One for each tag* makes a plotline for each tag your chapters carry, named and colored like it. Chapters you add, move or cut show up, move or go here on their own, and clicking a chapter opens it in Write.

**Plotlines** draws the Plot Grid's plotlines as a subway map. Each plotline is a colored line running left to right across the chapters, in reading order and grouped by act, with a stop at each chapter it passes through. A chapter on several plotlines joins their stops with a bar, so you can see where threads meet, run side by side, or go quiet for a stretch. Click an empty place on a line to put that chapter on it. Click a stop to write what the plotline does there (the same words as its Plot Grid cell), mark it a key moment (drawn as a diamond), or take the chapter off the line. A chapter with words in its Plot Grid cell is a stop already. *Show or hide* picks the lines to draw, *Notes at stops* prints each stop's first line beside it, *Horizontal* and *Vertical* turn the map to run across the page or down it, and dragging the background pans the map. Right-click a stop, or a plotline's name or line, to select it; right-click more to add to the selection, then press Delete (or the *Delete* button) to remove them all, with Undo. *List* shows each plotline's chapters one under another instead.

The **Timeline** puts the chapters in the order things happen in the story, which need not be the order they are read: a flashback can go back to where it belongs. Drag a card, or use its arrows, to move it in time; the manuscript stays as it is. Each chapter has a *When*, in your own words ("Day 3, dawn", "Spring 1888"). A chapter that happens earlier or later than it is read says so, and *Label* on its card says why: flashback, flash-forward, parallel, frame, dream, or a word of your own. The scenes listed on the card take labels too, for a flashback inside a chapter. *Add event* puts in something that has no chapter of its own, such as backstory. *By plotline* gives each plotline from the Plot Grid a lane of its own. *Reading order* shows the chapters as they are read, and there moving a card moves the chapter in the manuscript itself. *Horizontal* and *Vertical* run time across the page or down it.

The **Story Graph** draws the rise and fall of the whole novel. Rate how each chapter leaves things, from Terrible (−2) through Bad, Mixed, Good to Amazing (+2), and the line adds them up chapter by chapter. *Ascending* or *Descending* says which way things are heading as the chapter ends, and bends that stretch of the line: a terrible chapter that ends on an upturn dips below where it lands and climbs back. Click a rating again to clear it. Under the graph are where the story ends up and its highest and lowest points; hovering a dot or a row shows which chapter is which.

## The Story Bible

The **Story Bible** (Ctrl+3) sits beside the Outline. It holds what the book is about but isn't an outline. Relationships are under *Characters*, and Maps and the Glossary under *World*. It has:

- **Overview**: the logline, premise, elevator pitch, central conflict, stakes and ending; the themes, each with how it shows and the chapters where it does; the subplots, which are the Plot Grid's plotlines with a description; and the tone, point of view and comparable titles.
- **Characters**: everyone in the story, grouped main, side and minor. Each has a role, a line saying who they are, other names, and a sheet. The **short** sheet asks what they want, what they need, their flaw and their arc. The **comprehensive** one adds looks, personality, motivation, backstory and relationships. Choose the book's sheet at the top of the list; any character can use the other one. Switching never loses what was written.
- **World**: places, races, things, groups and terms, each with fields of its own. A race has what they look like, where they live, their ways and beliefs, gifts and limits, lifespan, and how they get on with other peoples.
- **Relationships**: a map of who knows whom. Drag from a dot on one person to another to link them, then say how: ally, enemy, family, romance, or only knows, with a note. Two people can have more than one link. The same links are on each entry's page, under *Who they know*.
- **Maps**: pictures of the story's world. Click a map to drop a pin, then link it to one of the World's places, or type words of its own. A pin follows its place through a rename, and a place's page shows which maps it is on. Drag a pin to move it, or use the arrow keys.
- **Appearances**: every character, world entry, or plotline against every chapter, with how often each is named. An absence of three chapters or more between two appearances is marked. A scene's details count as well as the prose: a dot is someone in a scene who isn't named there, and an outline is a point of view.
- **Glossary**: every entry A to Z with its one line, which is its definition.

Every entry has a main picture at the top, shown small in the list, and **Reference images** at the bottom of its page; the Overview has reference images too. Click to add them, or drop them in.

Any entry can have fields of its own, renamed and moved as you like. *Add fields from a template* adds a set: Want and need, Looks, Voice and speech, Backstory, Arc, or your own. *Import from a file* reads a character sheet in Markdown, text or Word, whose headings (or lines) become the fields. *Keep these fields as a template* saves an entry's own fields. Your templates are kept on this computer and offered in every book.

Each entry's page shows where it is **named in the manuscript**: how often, in which chapters, and its first appearance. *Light them up in the manuscript* highlights every mention, and the bar's back button returns to the entry. Names are found as whole words, by the name and its other names. *Only with a capital* tells Rose from rose, and *Not in* leaves out phrases that aren't the name ("Saint Street" for a character called Saint). *How it's said* tells Read Aloud and the audiobooks how to say an invented name. Under the list, *Named in the book, no entry yet* offers the names Insights finds that have no entry. Click one to add it, or the cross to stop offering it.

The ⋯ menu on an entry's page has the rest. *Rename everywhere* changes a name in the manuscript (Cut Content too), the outline with its setups, the Plot Grid and Timeline, the Story Bible, the boards and notes, and the paperback's back cover together. It also covers what you might bring back later: other versions, cut passages, and what a revision pass would put back. Snapshots and backups stay as they were, and so do the pages before and after the story. It suggests the short forms, shows every place first so you can untick what isn't the name, and is undone in one step. Names are matched with their capitals, so renaming Rose leaves "she rose" alone, and a last name someone else shares is left for you to add.

**If you write first and plan later**, *Fill in from the manuscript* (in the Story Bible, or *From the manuscript* on the Outline page) reads the draft and offers what it finds:

- **Characters and world**: who and where the book names, with the short forms and titles of one person put together. Each can be changed to another kind, or marked as another name for someone.
- **Scenes**: a beat for every scene, with its opening words, point of view, place, who is there, when, and *Drafted*. If the book is told by an "I", say who that is and their scenes follow.
- **Relationships**: ties the prose states ("Mara's brother Julian"), a shared last name, and people who keep turning up together, as *Knows*.
- **Overview**: the point of view and tense.

Untick anything that is wrong. Guesses it is unsure of start unticked. It never changes what you have filled in, it can be undone in one step, and it can be run again as the draft grows. It works by rules, on your own computer, with no AI, so it can't say what the story means: loglines, themes, wants, flaws and descriptions are left to you. It reads English best.

**The printed glossary.** Switch on *In the printed glossary* for the entries that should be in it (or use *Print everything* on the Glossary tab). Then add the *Glossary* back page. It prints those entries A to Z, each name in bold with its one line, after the last chapter, in the Word files, EPUB, PDFs and Markdown. A glossary page with no entries is left out.

**Printed maps.** Tick *Print at the front of the book* under a map, or add *Maps* under *Front Pages*. Each map gets a page of its own before the first chapter, with its name above it and its pins and their names drawn in. Turn *Print the pins* off for a map that already has its names on it.

**The Almanac** is a back page made from the Timeline and the Story Bible: dated events and chapters in story order, then places, races, groups, characters, things and terms, each with its one line, and the World's details below. Choose which parts go in, and leave out any single entry with *Choose entries*. A character's sheet and an entry's notes are never printed, since they give the story away. Maps and the Almanac are in the Word files, EPUB, PDFs, KDP pages and Markdown (where a map is its name and a list of its pins).

## A series

Books that belong together go on one shelf. *Series*, beside the shelf's name (or the shelf's name on a book's Story Bible page), opens them as one story:

- **Story Bible**: every character, place and thing from every book, with the ones that are the same put together. They are matched by name or other name; *The same as…* joins two the books call differently, and the ⋯ menu tells two apart that only share a name. A detail the books agree on is one box, and changing it changes every book. Where they say different things, each book's words are shown, with *Use in every book*. *Fill in what a book is missing* copies what one book has and another lacks, and never writes over anything.
- **Timeline**: the chapters and events of every book on one line. The books follow one another until you move a card or choose *Put in date order*, so a prequel or a book set at the same time can sit where it belongs. A move that changes the order inside one book changes that book's own Timeline.
- **Appearances**: who and what is in each chapter of the series, or, *By book*, in how many chapters of each book.
- **Continuity**: what only shows with the books side by side: someone back after leaving the story in an earlier book, facts that differ, a shared plotline that is dropped, dates that run backwards. Between books only dates with a year are compared, since "Day 3" can start over.

*Rename everywhere* covers the whole series, from here or from inside a book, and shows every place in every book first. Every book is backed up before it changes, and one Undo takes it all back.

**Keep entries the same in every book**, at the top of the page, is off until you turn it on. Then what you change about an entry while writing one book goes to the others that have it, a few seconds later. Only where they said the same thing, or nothing: words that differ on purpose stay different. Each book keeps a Story Bible of its own, so it can still be moved, exported or opened alone. *More in* the shelf, at the foot of the Characters and World lists, brings in people and places the other books already have, pictures and relationships included.

## Book design

*Settings > Ornaments* puts a headpiece at the top of each chapter, a tailpiece below it, and a mark at each scene break. All are scaled to fit the text column. Right-click one to move it to another group, such as a headpiece you would rather use as a tailpiece. *Settings > Drop cap* has typefaces and illustrated alphabets. Scene breaks can also be a typed mark, such as a fleuron (❦), a florette (✿) or a fleur-de-lis (⚜), set in a small font that goes into the e-book and Word file with it, so e-readers without those characters still show them. Where they all come from is listed in [public/ornaments](public/ornaments/README.md), [public/fonts/dropcaps](public/fonts/dropcaps/README.md) and [public/fonts/symbols](public/fonts/symbols/README.md).

Chapter titles can be at the left, center or right, and above, on or below the headpiece. A title stays on one line unless it is wider than the page. A title on the art can have a blurred or solid patch behind it so it stays readable, or nothing, for a headpiece drawn with a space for the title. In an EPUB a title on its art becomes part of the picture, since e-readers cannot place text over one; the words are still there for the contents page and screen readers.

The contents page shows where each chapter starts as printed, and *Page 1 starts on* picks the prologue or Chapter 1. With Chapter 1, prologues get roman numerals. In an omnibus, each book's prologue carries the numerals on from the last (if the first ends on iv, the next starts on v), or can take the book's own page numbers instead.

Both have *Add your own*. Ornaments can be any picture: the white around it is trimmed, and it prints in the ornament color or in its own colors. Drop caps can be a font file, or pictures of letters named after their letter (`B.png`); they print in one color. What you add is offered in every book on this computer, and copied into each book that uses it. Only add art you have the right to publish.

Front pages (copyright, dedication, maps) and back pages (almanac, glossary, about the author, author website, other works) are in the sidebar, around the chapters. The copyright page can carry a publisher logo, in small, medium or large, printed under its text in every export.

## Notes and dictation

The Notes button in the top bar opens a sidebar of notes, kept with the book but never part of it. *Tools > Goals* opens the goals window. Turn on **dashboard mode** there, or under *Settings > Desk*, for a small goals box at the top of the notes panel, with today's pace, words left to the daily and book goals, and the last two weeks. Your notes stay below it. **Milestones**, in the goals window, are the points on the way to a finished book: "First draft done", "Off to beta readers". Each can have a date, and a target of words in the book or chapters finished. One with a target ticks itself off when the book gets there and keeps the day, even if you cut words later; the rest you tick yourself. With a word target and a date, it says how many words a day would get you there. The next one due shows in the goals box too. They are kept with the book.

A new note (Ctrl+Shift+L) is pinned to your cursor, or to the words you have selected. While you are on the manuscript, *On this page* shows only the notes for the text on screen, each beside its line, and they come and go as you scroll. Pins stay with their words when you edit around them. *All* lists every note, in a pile for each chapter. Notes can be colored, and each one has a flag in the page's margin.

The panel's **Reference** tab keeps something beside the page while you write: another chapter, a Story Bible entry with its pictures, the outline, or a board. *Open beside the page*, in the menu of a chapter or an entry, puts it there.

Each beat on the Outline page is one scene. *Details* gives it a point of view, a place, who is there, when it happens, its label on the Timeline, and a status, with people and places from the Story Bible. Once filled in, they show as one line under the beat.

For writers who plan first, *From an outline…* on the Outline page builds the acts and chapters from an outline: pasted, or opened from a Markdown, text or Word file. Acts and chapters can be headings, a nested list, or lines such as "Act One" and "Chapter 3: The Storm"; bullet points under a chapter become its beats and other lines its synopsis. Every chapter starts empty, ready to write.

The same button brings the manuscript in line with an outline that has changed, and *Start from this book's outline* gives the current one to edit. Chapters are matched by title, or by what the title says besides its number, so a chapter keeps its words when the outline moves or renumbers it. Nothing is written over: a chapter with words that the new outline leaves out moves to Cut Content, and the dialog lists every such chapter before anything changes. It can be undone.

On the Outline, click a chapter's tag bubble to see every tag in its own color with its name on it, and pick one. *Edit tags* (also at the foot of those choices) names and colors the tags; it stays at the top of the screen while you scroll, and closes with its × or Done. The chapter list in the sidebar shows each tag as a small colored dot; turn on *Settings > Desk > Tag names in the chapter list* to show named bubbles there instead, which change the tag when clicked. *Group by tags* shows the chapters under their tags instead of their acts, in the book's order; the acts are left as they are, and clicking it again brings them back.

The Outline, each board and Insights keep notes of their own: open the sidebar there to see them.

Press Dictate (or Ctrl+Shift+D from anywhere in a book) and talk; your words show as you say them and settle when you pause. *Settings > Desk > Show dictated words as you speak* turns that off, so each phrase appears at the pause instead. *Put in chapter* copies a note in at your cursor.

To dictate straight into the chapter, turn on *Tools > Dictate* on the writing page. What you say is typed in at your cursor, or at the end of the chapter if you have not clicked in it yet; say "new paragraph" to start one. A bar at the foot of the page shows it is listening; press Stop there, or Ctrl+Shift+D, to finish.

Spoken commands: "new paragraph", "open quote" and "close quote".

Dictation understands English. It runs OpenAI's Whisper model on your own computer, so audio is never sent anywhere or saved. The model (about 80 MB) is downloaded from Hugging Face the first time.

## The phone app, Apprentice

Apprentice is a lite studio for the phone, made for capturing notes and ideas while they are fresh. It can also plan: scene cards with their point of view, place, cast, time and status, setups and payoffs, relationships in the Story Bible, and chapter snapshots. It is not the full suite: revision passes, other versions, book design, and publishing stay on the desktop.

Apprentice is laid out in projects, as this app is. Receiving a book puts the whole project on the phone: its chapters, notes, scratchpad, outline, boards, Story Bible, and snapshots. Each project keeps its own, and nothing is shared between them. A book with a cover shows it there. Ideas that belong to no book go in *Loose pages*, and can be moved into a project later.

Work from Novel Surgeon Apprentice, the phone app, comes into the open book, either as a file through *Import Files* or straight over your home network:

1. Open *Tools > Apprentice* here. On the phone, tap the desktop button at the top.
2. Choose *Send over Wi-Fi*, or *Receive over Wi-Fi* to get the open project. *Whole project* sends everything back at once; an outline you changed opens here for you to look over first. The phone finds the computer by itself. The first time, check that both show the same number and click *Allow* on the computer. If the phone can't find it, scan the code in the window instead.

The phone also picks up this app's theme and accent color, unless it has its own set. Its source, and how to build it, are in [mobile](mobile/README.md).

Only what changed on the phone comes in, and nothing you wrote is deleted. (A setup or a relationship removed on the phone goes here too, unless it was changed here since.) A chapter changed in both places keeps this version, with the phone's put in *Cut Content*; notes, boards, and Story Bible fields changed in both places keep both. Sending something again updates it. Pictures added on the phone, to a board or the Story Bible, come with it. Scenes come in one detail at a time, and one moved on the phone brings its words. Of two choices, such as a scene’s status or an entry’s main picture, the one here stands. An outline opens for you to look over first. Undo takes any of it back, except snapshots, which are only ever added.

The app listens only while that window is open, only to its own network, and everything sent is encrypted with the key in the code.

## Screenplays

*Novels | Screenplays* at the top of the projects page switches between your books and your scripts. A screenplay is a project like a book, with the same autosave, backups and Deleted bin. This part is on the desktop only.

**Writing.** Pages are US Letter in 12-point Courier Prime, 54 lines to a page, and break on the screen where they break in the PDF. `(MORE)` and `(CONT'D)` are put in for you.

- *Enter* goes on to what usually comes next: action after a heading, dialogue after a name, action after dialogue.
- *Tab* finishes a heading, place, time or name from the ones already in the script. On an empty line of action it starts a character's name, and after a name it starts a parenthetical.
- Typing `INT.` or `EXT.` starts a scene, and `CUT TO:` becomes a transition.
- *Ctrl+1* to *Ctrl+7* (*Cmd* on a Mac), or the list in the sidebar, choose what a line is: scene heading, action, character, parenthetical, dialogue, transition, shot.

The sidebar lists the scenes with their lengths in eighths of a page. Drag one to move it, or press *Alt+Up* and *Alt+Down*; *Ctrl+Z* puts it back. The bottom bar counts pages and scenes, and gives the running time at about a minute a page.

**Outline** shows a card for each scene: heading, length, cast and your own notes. Dragging a card moves the scene in the script. A script can also be started here, by adding cards first and writing them later.

**Title page** is filled in where the words will print. Your name and contact details are remembered for the next script.

**Import and export.** *Import a script* opens Fountain (`.fountain`), Final Draft (`.fdx`) and PDF files, and Fountain text can be pasted there or straight into the page. *Export* saves the same three. A PDF holds only words on a page, so what each line is comes from where it stands; look an imported one over. A scan has no words in it and can't be read. Card notes travel in Fountain and Final Draft files. Two people speaking at once are imported one after the other.

## Posting a book online

*Copy for posting*, in a chapter’s menu, puts the chapter on the clipboard ready for a web serial site or forum. *Tools > Web Serial* has the choices: rich text, clean HTML or plain text, whether the title goes above it, and a note to add above or below every chapter.

The same window plans the releases. Pick the days you post on, and *Fill in dates* gives each chapter not posted yet the next one, in order; any date can be changed by hand. Tick chapters off as they go up. It counts the finished chapters you have waiting and says how long they cover you, up to the first unfinished one. A chapter counts as finished when all its scenes are marked done, or when you tick it. You can ask for a warning when too few are waiting. Novel Surgeon doesn’t post anything itself.

## Reading aloud and MP3s

*Read Aloud* (Ctrl+Shift+Space) reads the book from your cursor, or from the top of the page, and highlights each line as it goes. The bar at the bottom steps between lines and has the voice, the speed, and *How names are said*, where you can spell out an invented name the way it sounds (`KEE-va`) or give it in the International Phonetic Alphabet (`/ˈkiːvə/`). The *How it’s said* field in the Story Bible takes both too, and its *IPA* button has the letters a keyboard doesn’t.

*Table read*, in the same menu and in the MP3 window, gives the narrator and each character a voice of their own. Characters come from the Story Bible, and their lines are the words in quotation marks. A line’s speaker comes from its tag (“said Mara”); one without a tag is a guess from the lines around it, and *Who says what* lists the guesses, chapter by chapter, so you can put any right. *Cast everyone* picks voices for you. It needs the natural voices, and uses the same sayings for names.

*Tools > Export > MP3 Audiobook* reads the whole book, or the chapters you pick, into MP3 files: one for each chapter in a zip, or one for the whole book with chapter marks. It runs in the background while you write. Finished chapters are kept on your computer, so after a stop, or a change to one chapter, only what is missing is read again.

The natural voices are [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0). They run on your own computer, on the graphics card where that is quicker, so the manuscript is never sent anywhere. The model (about 330 MB) is downloaded from Hugging Face the first time. The voices that came with your computer also work for reading aloud, without a download, but cannot make MP3s. What the pronunciation lists and the MP3 encoder are built on is listed in [public/voice](public/voice/README.md).

## Insights

Its tabs are in groups: *Overview*, *Prose* (word choice, filter words, style, rhythm and dialogue), *Story* (structure and tags, POV and cast, voices, continuity), *Line notes* and *History*.

**Continuity**, one of its tabs, looks for places where the plan contradicts itself: someone in a scene after they leave the story, the same person in two places at one moment, dates that run backwards on the Timeline (a scene labelled a flashback or a dream is no mistake), a plotline that drops off and never comes back, a main character who vanishes, and allies or enemies who never share a scene. It goes by what you have filled in (scene details, the Plot Grid, the Timeline, relationships), not by reading the prose for meaning, so the more there is, the more it can find. It reads times such as "Day 3, dawn" or "12 March 1888, 6 pm" and ignores vaguer ones. Hide anything that is meant to be that way. The same tab lists every setup with its payoff. The first few of these also show under *Worth a look*.

Insights reads the whole book and shows its word choice, filter words, style, rhythm and structure, next to measured figures from published fiction. *Filter words* lists every "she saw", "he felt" and "seemed" in the narration, in its sentence. *Word choice* also lists your unique words, the ones that show up exactly once in the whole book, often a typo or a spelling that drifted; click one to find it. Where the figures come from is at the bottom of the page.

*POV & cast* works from the scene details in the Outline. It shows what share of the words each point of view carries, the whole book as one strip with every switch from one to the next, and a table of who shares scenes with whom, down to which ones.

*Voices* compares how your characters talk: how long their lines are, how often they say "don't" where they could say "do not", how much they ask and exclaim, the words they use most, and the words that are theirs far more than anyone else's. It finds who says what the way the table read does, and what you put right there counts here too. Characters with fewer than ten lines are shown paler, since that is too few to go by.

*Turning points*, on the chapter-length chart in *Structure & tags* and on the Story Graph, draws where a story structure’s beats would fall in your book: its midpoint at half of the words, say, wherever that lands. When a chapter or scene is named for one, it shows where yours is. *Acts* shows each act’s share. They are rules of thumb, not targets.

## What a project folder contains

`project.json` keeps the order, tags, outline, boards, notes and theme. `chapters/` holds one Markdown file per chapter, with a zero-padded prefix so the files stay in reading order. `snapshots/` holds a Markdown file for each saved snapshot, in a folder for each chapter. `bluepencil.toml` points the Blue Pencil CLI at those chapters. Board and Story Bible pictures live in `assets/`.

## Planned later

Nothing cloud or account based is planned.

[StoryLine](https://github.com/PixeroJan/obsidian-storyline) by Jan Sandström, a planning plugin for Obsidian, is the repo to borrow from and adapt. It is MIT licensed, so its code can be reused as long as its copyright notice comes along. Its Plotgrid, Storyline and Timeline views gave the ideas for the Plot Grid, Plotlines and Timeline, and its codex, relationship map and cascading rename the ideas for the Story Bible's; no code has been taken from it yet.

## Credits

- [Blue Pencil](https://github.com/writerslogic/bluepencil) by David Condrey, WritersLogic (Apache 2.0) finds the repetition, filter words and rhythm behind Insights and the line notes.
- [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad (Apache 2.0), as converted by [onnx-community](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), is the voice of *Read Aloud* and the audiobooks. The pronunciation lists and MP3 encoder are credited in [public/voice](public/voice/README.md).
- [Whisper](https://github.com/openai/whisper) by OpenAI (MIT) does the dictation.
- [Courier Prime](https://quoteunquoteapps.com/courierprime/) (SIL Open Font License) is the typeface of the screenplay pages, and [pdf.js](https://github.com/mozilla/pdf.js) by Mozilla (Apache 2.0) reads scripts from PDFs. Scripts are saved as [Fountain](https://fountain.io).
- [WordNet 3.1](https://wordnet.princeton.edu) by Princeton University ([WordNet License](public/thesaurus/LICENSE.txt)) is the thesaurus, packed by `scripts/build_thesaurus.mjs`.
- [NEO](https://github.com/hughhowey/neo) by Hugh Howey and [BYOK Studio](https://byok.io/studio) are writing apps that inspired features here, such as poetry and the screenplay pages from NEO. None of their code is used.
- [StoryLine](https://github.com/PixeroJan/obsidian-storyline) by Jan Sandström (MIT), a planning plugin for Obsidian, inspired the Plot Grid, Plotlines, the Timeline and the Story Bible. None of its code is used yet.

- The story structures are named for the writers who set them down: Gustav Freytag (Freytag's Pyramid), Blake Snyder (*Save the Cat!*), Joseph Campbell and Christopher Vogler (the Hero's Journey), Dan Wells (Seven-Point Structure), Dan Harmon (the Story Circle), Gwen Hayes (*Romancing the Beat*) and Kenn Adams (the Story Spine). The descriptions are Novel Surgeon's own.

The apps and models are also listed in the app under *Settings > Credits*, and each structure's author where you pick it.

## Checks

```powershell
npm test
npm run build
```

## The website

`website/` is the home page: `index.html`, `style.css`, `site.js`, and the pictures. It has no build step, so open `index.html` in a browser to see it. The screenshots use a made-up book.

To host it on Cloudflare Pages, connect this repository with:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Build command | *leave empty* |
| Root directory | `website` |
| Build output directory | `/` |

Every push to `main` then updates the site. Its download buttons lead to the newest release, so they need no change for a new version.

## Making a release

Raise the version in `package.json`, then push a version tag. Installed copies find the release by its number, so it must be higher than the last one:

```powershell
git tag v0.7.0
git push origin v0.7.0
```

GitHub Actions builds the Windows and Mac apps and publishes a release with them, including a standalone Windows exe beside the Setup installer. If GitHub has no Mac free to build on, the release starts again by itself, up to 20 attempts over about 5 hours; a failed test or build is not retried. The tag needs its own push: a plain `git push` leaves it behind. A push to `main` only runs the tests. To get the apps without a release, choose *Run workflow* for *Build* on the Actions tab, then download them from the run's *Artifacts*. `npm run release` builds the apps for the computer you are on, in `release/`.

The packaged app is the Electron one.
