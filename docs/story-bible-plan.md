# Story Bible plan

A place for what a book *is* rather than the order it happens in: its theme, premise and main plot, its characters, and the places, things and words of its world. The glossary grows out of the same entries, and can be printed at the back of the book.

Decided on 2026-12-22:

- **Its own page.** *Story Bible* in the sidebar, next to Outline, with tabs: **Overview**, **Characters**, **World** and **Glossary**.
- **One list of entries.** Characters, places, things, groups and terms are all entries with a kind. Characters have extra fields. One glossary, one name finder and one rename cover them all.
- **Character sheets are short or comprehensive, by choice.** A short sheet can take more fields from a template, built in or imported.
- **The glossary can be printed** as an optional back page. You choose which entries go in; full pages stay private.

## The page

- Sidebar: *Story Bible*, between Outline and the Idea Garden. Ctrl+8 (1 to 7 are taken).
- It keeps notes of its own in the notes panel, like the Outline and the boards.
- *Tools > Export* offers the whole project from here, and later a Word or PDF "bible" for your own use.

## Overview tab

All optional, each a free text field:

- **Logline**: the book in one sentence.
- **Premise**: what if…, and what it sets in motion.
- **Themes**: a list. Each theme has a statement ("Grief can't be outrun"), how it shows, and optionally the chapters where it is strongest.
- **Main plot**: the central conflict, what is at stake, how it ends.
- **Subplots**: the Plot grid's plotlines, each with a description. They are the same plotlines: a description written here shows in the Plot grid, and the other way around.
- **Tone and genre**, **Point of view and tense**, **Comparable titles**.

## Entries

```ts
type EntryKind = "character" | "place" | "thing" | "group" | "term"; // custom kinds later, maybe
type Entry = {
  id: string;
  kind: EntryKind;
  name: string;
  aliases: string[];        // other names, found in the prose too
  summary: string;          // one line: the glossary definition, and the card's tagline
  page: string;             // the full page, free text
  fields: { id: string; label: string; value: string }[]; // structured fields, in order
  sheet?: "short" | "full"; // characters only; the book's default when unset
  role?: string;            // Protagonist, Antagonist, Mentor, Love interest, Foil… or your own
  tier?: "main" | "side" | "minor";
  inGlossary?: boolean;     // goes in the printed glossary
  say?: string;             // how it is said: feeds Read Aloud
  matchCase?: boolean;      // only match "Rose" with a capital (so "rose" the verb is left alone)
  exclude?: string[];       // phrases that contain the name but aren't it ("Saint" vs "Dawnguard Saint")
};
```

Kept in the book's `project.json` with the rest of its planning. If pages grow large, they can move to a file of their own (`bible.json`) without changing anything you see.

## Characters tab

- Cards grouped **Main**, **Side** and **Minor**, each with name, role and one line. Click one to open its page.
- **Short sheet:** role, main/side/minor, one line, *want*, *need*, *flaw*, *arc*, then the free page.
- **Comprehensive sheet:** sections drawn from StoryLine's character sheet: basics (age, occupation, where from), looks, personality (strengths, flaws, fears, belief, misbelief), motivation (inner and outer), backstory (formative memories, accomplishments, secrets), and relationships.
- **Choosing:** a book-wide default under *Settings > This book*, and each character can switch on its own page. Switching never loses anything: fields hidden by the short sheet keep their words and come back when switched again.
- **Templates for short sheets:** *Add fields from a template…*
  - Built in: *Want and need*, *Looks*, *Voice and speech*, *Backstory*, *Arc* (start, turn, end).
  - **Import**: a Markdown, text or Word file. Its headings (or, with none, its lines) become fields, so a character sheet from another app or a writing book comes straight in.
  - Imported templates are kept and offered in every book on this computer, like your own ornaments.

## World tab

- Entries grouped by kind: **Places**, **Things**, **Groups**, **Terms**.
- The same page layout as a character, with a few suggested fields for each kind (a place's region and what it's like; a group's leader and aims; a term's meaning and usage), and the same templates.

## Glossary tab

- Every entry A to Z: name, kind and its one line. Filter by kind; search.
- An **In the printed glossary** check on each, and *Add all* or *Clear* for a kind.
- The one line is the definition, so writing a glossary entry and writing the card's tagline are the same job.

## Order of work

All seven steps are built, one commit each.

1. **Model**: entries, Overview fields, plotline descriptions, templates; parsing and tests.
2. **The page and Overview**: sidebar entry, tabs, Overview fields, plotline descriptions shared with the Plot grid.
3. **Characters and World**: cards, entry pages, short and comprehensive sheets, the book's default.
4. **Templates**: built-ins, import from a file, kept across books.
5. **Glossary tab**.
6. **Printed glossary**: a *Glossary* back page in the Word, EPUB, PDF and Markdown exports.
7. **In the manuscript**:
   - each page lists the chapters a name appears in, and where it first appears;
   - *Names without an entry*: the capitalized names Insights already spots ("Add Mara as a character?");
   - *How it is said* feeds Read Aloud's pronunciations.

Later, each its own piece of work: rename a name everywhere (with a preview, and undo), suggest names while typing, a relationship map, plot-hole checks (a character in a chapter after they died), and a picture for each entry.

## Borrowed from StoryLine

[StoryLine](https://github.com/PixeroJan/obsidian-storyline) (MIT) is where the ideas come from: `models/Character.ts` for the roles and the comprehensive sheet's sections, `models/Codex.ts` for kinds, other names, case and exclusions, and `services/LinkScanner.ts` for finding names in the prose. Code copied from it carries its MIT notice and a credit.

## Still to decide

For now, the five kinds are fixed, the comprehensive sheet's sections are fixed (fields of an entry's own can be added to any sheet), and the printed glossary runs A to Z. Still open:

- Should you be able to add kinds of your own (Creatures, Spells…)?
- Should the comprehensive sheet's sections be editable?
- Should a printed glossary be able to group entries by kind?
