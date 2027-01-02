import { t } from "../i18n";
import { bible } from "./bible";
import { inGarden } from "./garden";
import { bookLanguage } from "./bookLanguage";
import { lineStops, plotting } from "./plotting";
import { notesIn } from "./markdown";
import { picturesIn } from "./pictures";
import { manuscriptOrder } from "./project";
import { marksOf, type Light, type Part } from "./tutorial";
import type { Project } from "./types";

/**
 * More to try: short lessons for what Fleming's tutorial leaves out. They run
 * in the book that is open, in any order, and nothing depends on them.
 *
 * To add one, put its id under a topic in LESSON_TOPICS, and give it a title, what to do in seven words or fewer, what to
 * light up (deepest first: the first one on the screen is lit), and how the app
 * knows it was done. lessons.test checks that whatever is lit is still in the app.
 */

export type LessonView = "manuscript" | "scratchpad" | "outline" | "brainstorm" | "plotgrid" | "plotlines" | "storygraph" | "timeline" | "bible" | "analysis" | "research";
export type Ask = {
  /** Seven words or fewer. */
  goal: string;
  say?: string;
  /** The page it is on. Without one, any page will do. */
  view?: LessonView;
  /** The tab it is on, with the group it is under. */
  tab?: [group: string, tab: string];
  lights?: Light[];
  /** Done when one of these is on the screen, */
  sees?: Light;
  /** or when this part of the book is no longer as it was. */
  changes?: (project: Project, texts: Record<string, string>) => unknown;
  /** Typed, so it is left to settle first. */
  typed?: true;
};
export type Lesson = {
  id: string;
  title: string;
  /** Other words it may be looked for by, in Go to Anything. */
  find: string;
  asks: Ask[];
  /** What the book has to have first, and the lesson that gives it, if there is one. */
  /** On the projects page, where the shelves and screenplays are. The open book closes first. */
  home?: true;
  needs?: { has: (project: Project, texts: Record<string, string>) => boolean; say: string; first?: string };
};

/* ---------- Where things are ---------- */

const tools: Light = { at: '[data-tour="tools"]' };
const tool = (says: string): Light[] => [{ at: ".tools-menu button", says }, tools];
const revisions = (says: string): Light[] => [{ at: ".history-menu button", says }, { at: '[data-tour="menu-revisions"]' }, tools];
const exporting = (says: string): Light[] => [{ at: ".export-flyout:not(.history-menu) button", says }, { at: '[data-tour="menu-export"]' }, tools];
const settings = (section: string): Light[] => [{ at: `[data-tour="settings-${section}"]:not(.on)` }, { at: `.topbar [aria-label="${t("Settings")}"]` }];
const toolbar = (label: string): Light[] => [{ at: `.editor-toolbar [aria-label="${label}"]` }, { at: `[aria-label="${t("Show the Formatting Bar")}"]` }];
const theirs = (at: string, says?: string): Light => ({ at, says, theirs: true });
/** The page, for the reader to type on or choose words from. A chapter opens for typing when it is pressed. */
const page: Light[] = [theirs('.ProseMirror[contenteditable="true"]'), theirs(".prose-button")];
const besideButton: Light = { at: ".beside-toggle" };

/* ---------- What the book has ---------- */

const people = (project: Project) => bible(project).entries.filter((entry) => entry.kind === "character" && entry.name.trim()).length;
const picturesOf = (project: Project) => bible(project).entries.map((entry) => [entry.picture, entry.images]);
const words = (texts: Record<string, string>) => Object.values(texts).join(" ").split(/\s+/).filter(Boolean).length;
const WRITTEN: Lesson["needs"] = { has: (_, texts) => words(texts) >= 300, say: t("This needs a few pages of writing to look at.") };
const SCENES: Lesson["needs"] = { has: (project) => project.chapters.some((chapter) => chapter.beats.some((beat) => beat.text.trim())), say: t("This needs a beat in the Outline."), first: "beats" };
const PEOPLE: Lesson["needs"] = { has: (project) => people(project) > 0, say: t("This needs a character in the Story Bible."), first: "characters" };
const LINES: Lesson["needs"] = { has: (project) => plotting(project).lines.length > 0, say: t("This needs a plotline."), first: "plotlines" };

/** A page of Insights, and a way from it to the manuscript. */
const insight = (id: string, title: string, find: string, tab: [string, string], goal: string, say: string, then?: Ask): Lesson => ({
  id,
  title,
  find,
  needs: WRITTEN,
  asks: [{ goal, say, view: "analysis", tab, sees: { at: `[data-tab="${tab[1]}"].active` } }, ...(then ? [then] : [])],
});
const show = (tab: [string, string], within = ""): Ask => ({ goal: t("Press Show to find them"), say: t("They light up in the manuscript."), view: "analysis", tab, lights: [{ at: `${within}.show-button` }], sees: { at: ".spotlight-bar:not(.find-bar):not(.revision-bar)" } });

/** In Scribe, or on the way to it. */
const scribe = (...lights: Light[]): Light[] => [...lights, { at: '[data-tour="scribe"]' }, tools];

/** Two books on one shelf is what both a series and an omnibus start from. */
const shelved: Ask = {
  goal: t("Put two books on one shelf"),
  say: t("You need two books. Add a shelf, then drag them onto it."),
  lights: [theirs(".shelf-add"), theirs(".shelf:has([data-shelf]) .shelf-row:not([data-shelf]) .book-card:not(.new-book)"), theirs("[data-shelf] .new-book"), { at: '[data-tour="add-shelf"]' }],
  sees: { at: ".shelf-series" },
};

export const LESSONS: Lesson[] = [
  /* ---------- Plan ---------- */
  {
    id: "structures",
    title: t("Outlines and Structures"),
    find: "story structure template three act import outline paste beats",
    asks: [
      { goal: t("Open From an Outline"), say: t("Paste an outline you have, or start from a story structure."), view: "outline", lights: [{ at: '[data-tour="from-outline"]' }], sees: { at: ".outline-dialog" } },
      { goal: t("Pick a structure to look at"), say: t("Nothing changes until you press Lay Out the Manuscript."), view: "outline", lights: [theirs(`.outline-dialog [aria-label="${t("Start from a Story Structure")}"]`), { at: '[data-tour="from-outline"]' }], sees: { at: ".outline-dialog .primary:not(:disabled)" } },
    ],
  },
  {
    id: "beats",
    title: t("Beats and Scene Details"),
    find: "scene who where when pov point of view status beat",
    asks: [
      { goal: t("Add a beat to a chapter"), say: t("A beat is one thing that happens. It can show in the chapter until you write it."), view: "outline", typed: true, lights: [theirs(".beat-row input.card-text[value=\"\"]"), { at: '[data-tour="add-beat"]' }], changes: (project) => project.chapters.flatMap((chapter) => chapter.beats.filter((beat) => beat.text.trim()).length) },
      { goal: t("Open its details, and fill one in"), say: t("Who, where, and when are what Continuity and the Timeline go by."), view: "outline", typed: true, lights: [theirs('[data-tour="when"]'), { at: '[data-tour="details"]' }], changes: (project) => project.chapters.flatMap((chapter) => chapter.beats.map((beat) => beat.scene)) },
    ],
  },
  {
    id: "moving",
    title: t("Moving Chapters"),
    find: "reorder rearrange drag order chapter",
    needs: { has: (project) => manuscriptOrder(project).length > 1, say: t("This needs two chapters.") },
    asks: [
      { goal: t("Drag a chapter in the Outline"), say: t("The book moves with it."), view: "outline", lights: [theirs(".chapter-card")], changes: manuscriptOrder },
      { goal: t("Drag one in the sidebar"), say: t("This works wherever you are in the book."), lights: [theirs(".sidebar [data-chapter-row]"), { at: `.sidebar [aria-label="${t("Show the Sidebar")}"]` }], changes: manuscriptOrder },
    ],
  },
  {
    id: "tags",
    title: t("Chapter Tags"),
    find: "color tag label group by tags",
    asks: [
      { goal: t("Give a chapter a tag"), say: t("Tags can mean anything: a point of view, a place, a draft."), view: "outline", lights: [{ at: ".tag-choice:not(.none):not(.on)" }, { at: ".tag-splash" }], changes: (project) => project.chapters.map((chapter) => chapter.colorTagId) },
      { goal: t("Group the Outline by tags"), view: "outline", lights: [{ at: '[data-tour="by-tags"]:not(.on)' }], sees: { at: '[data-tour="by-tags"].on' } },
      { goal: t("Turn it off again"), view: "outline", lights: [{ at: '[data-tour="by-tags"].on' }], sees: { at: '[data-tour="by-tags"]:not(.on)' } },
    ],
  },
  {
    id: "cards",
    title: t("Index Cards"),
    find: "corkboard cards scenes rows",
    asks: [
      { goal: t("Turn on Index Cards"), view: "outline", lights: [{ at: '[data-tour="cards"]:not(.on)' }], sees: { at: '[data-tour="cards"].on' } },
      { goal: t("Switch the cards to Scenes"), say: t("Drag a card to move it, in either kind."), view: "outline", lights: [{ at: ".segmented button:not(.on)", says: t("Scenes") }], sees: { at: ".segmented button.on", says: t("Scenes") } },
      { goal: t("Go back to the plain Outline"), view: "outline", lights: [{ at: '[data-tour="cards"].on' }], sees: { at: '[data-tour="cards"]:not(.on)' } },
    ],
  },
  {
    id: "board",
    title: t("Board"),
    find: "brainstorm mind map bubbles ideas connect",
    asks: [
      { goal: t("Add two ideas to a board"), say: t("Drag them anywhere. Double-click one to edit it."), view: "brainstorm", lights: [{ at: ".board-toolbar button" }, { at: ".board-welcome .primary" }], sees: { at: ".react-flow__node ~ .react-flow__node" } },
      { goal: t("Connect one idea to another"), say: t("Pull a line from the dot on its edge, or press it and add a connected one."), view: "brainstorm", lights: [{ at: `[title="${t("Add a Connected Bubble (Tab)")}"]` }, theirs(".react-flow__node")], changes: (project) => project.boards.map((board) => board.links?.length ?? 0) },
    ],
  },
  {
    id: "plotlines",
    title: t("Plotlines"),
    find: "thread subplot subway map stops arc",
    asks: [
      { goal: t("Name a plotline"), view: "plotlines", typed: true, say: t("It is a thread that runs through the book."), lights: [{ at: ".plot-empty .primary" }, theirs("[data-plotline-name]"), { at: '[data-tour="add-plotline"]' }], changes: (project) => plotting(project).lines.map((line) => line.name) },
      { goal: t("Give it a stop in a chapter"), say: t("Press any spot on its line. A stop can have a note on what happens there."), view: "plotlines", lights: [{ at: '[data-tour="subway-map"]:not(.on)' }, { at: ".subway-spot" }], changes: (project) => plotting(project).lines.map((line) => lineStops(project, line.id).length) },
    ],
  },
  {
    id: "plotgrid",
    title: t("Plot Grid"),
    find: "spreadsheet table series grid rowling chapter by plotline",
    needs: LINES,
    asks: [{ goal: t("Say what a plotline does somewhere"), say: t("Chapters go down, and plotlines go across."), view: "plotgrid", typed: true, lights: [theirs("textarea[data-grid-cell]")], changes: plotting }],
  },
  {
    id: "timeline",
    title: t("Timeline"),
    find: "flashback order dates when chronology events",
    asks: [
      { goal: t("Say when a chapter happens"), say: t("Use a date, or your own words."), view: "timeline", typed: true, lights: [theirs(".story-when")], changes: plotting },
      { goal: t("Switch to Reading Order"), say: t("Story order is how it happened. Reading order is how it’s told."), view: "timeline", lights: [{ at: ".segmented button:not(.on)", says: t("Reading Order") }], sees: { at: ".segmented button.on", says: t("Reading Order") } },
    ],
  },
  {
    id: "storygraph",
    title: t("Story Graph"),
    find: "shape emotion ups downs vonnegut man in a hole pacing",
    asks: [{ goal: t("Rate two chapters"), say: t("Good or bad for the hero. The line shows the shape of the story."), view: "storygraph", lights: [{ at: ".story-graph-rating button:not(.on)" }, { at: ".story-graph-open" }], changes: (project) => project.storyGraph }],
  },
  {
    id: "setups",
    title: t("Setups and Payoffs"),
    find: "foreshadow plant clue chekhov gun twist red herring open question",
    needs: SCENES,
    asks: [
      { goal: t("Set something up in a beat"), say: t("Something planted now that matters later: a clue, a promise, or a gun on the wall."), view: "outline", lights: [{ at: ".setup-add button" }, { at: '[data-tour="details"]' }], changes: (project) => project.setups?.length ?? 0 },
      { goal: t("Name it, and choose its payoff"), say: t("Continuity, in Insights, lists whatever is still waiting."), view: "outline", typed: true, lights: [theirs(".setup-row"), { at: '[data-tour="details"]' }], changes: (project) => project.setups },
    ],
  },
  {
    id: "fillin",
    title: t("Fill In from the Manuscript"),
    find: "autofill story bible find characters names detect automatic",
    needs: WRITTEN,
    asks: [
      { goal: t("Let the Story Bible read your pages"), say: t("It looks for who, where, and when."), view: "bible", lights: [{ at: ".bible-autofill" }], sees: { at: ".rename-dialog, [data-tour='nothing-found']" } },
      { goal: t("Look over what it found"), say: t("Untick anything wrong, then fill it in. Or close it, and nothing changes."), lights: [theirs(".rename-dialog")], changes: (project) => bible(project).entries.length, sees: { at: "body:not(:has(.rename-dialog)) .app" } },
    ],
  },
  {
    id: "characters",
    title: t("Character Sheets"),
    find: "people cast profile add character",
    asks: [{ goal: t("Add a character, and name them"), view: "bible", tab: [t("Characters"), "characters"], typed: true, lights: [theirs(".bible-entry-name:placeholder-shown"), { at: ".bible-add-menu button" }, { at: '[data-tour="add-character"]' }], changes: people }],
  },
  {
    id: "relationships",
    title: t("Relationships"),
    find: "family enemies allies links who knows who",
    needs: { has: (project) => people(project) >= 2, say: t("This needs two characters in the Story Bible."), first: "characters" },
    asks: [
      { goal: t("Add someone this character knows"), view: "bible", tab: [t("Characters"), "characters"], lights: [theirs(`[aria-label="${t("Add Someone They Know")}"]`), { at: ".bible-list-item" }], changes: (project) => bible(project).relations },
      { goal: t("See everyone on the map"), view: "bible", tab: [t("Characters"), "relationships"], sees: { at: '[data-tab="relationships"].active' } },
    ],
  },
  {
    id: "familytree",
    title: t("Family Tree"),
    find: "genealogy dynasty parents children marriage house generations",
    needs: { has: (project) => people(project) >= 2, say: t("This needs two characters in the Story Bible."), first: "characters" },
    asks: [
      { goal: t("Say how two people are related"), say: t("Parents, marriages, and groups draw the tree."), view: "bible", tab: [t("Characters"), "family"], lights: [theirs(`[aria-label="${t("Who")}"]`)], changes: (project) => bible(project).relations },
      { goal: t("Arrange it by house"), say: t("A house is a group someone belongs to."), view: "bible", tab: [t("Characters"), "family"], lights: [{ at: `[aria-label="${t("Arranged By")}"] button:not(.on)` }], changes: (project) => bible(project).tree?.by },
    ],
  },
  {
    id: "world",
    title: t("Places and Things"),
    find: "worldbuilding location setting race group term magic",
    asks: [{ goal: t("Add a place, and name it"), view: "bible", tab: [t("World"), "world"], typed: true, lights: [theirs(".bible-entry-name:placeholder-shown"), { at: ".bible-add-menu button" }, { at: '[data-tour="add-world"]' }], changes: (project) => bible(project).entries.filter((entry) => entry.kind !== "character" && entry.name.trim()).length }],
  },
  {
    id: "owntypes",
    title: t("Your Own Types"),
    find: "custom fields template culture ship spell god entry subgroup folder",
    asks: [{ goal: t("Add a type, such as Ship"), say: t("Each entry of that type starts with its fields. A type can be shared as a file."), view: "bible", tab: [t("World"), "world"], lights: [{ at: ".entry-type-add button" }, { at: ".bible-add-menu button", says: t("Your Own Types") }, { at: ".bible-add-menu button", says: t("Edit Types") }, { at: '[data-tour="add-world"]' }], changes: (project) => bible(project).types?.length ?? 0 }],
  },
  {
    id: "maps",
    title: t("Maps"),
    find: "map maker draw world fantasy coast pin",
    asks: [
      { goal: t("Start a map"), say: t("You can draw one here, or add a picture of one."), view: "bible", tab: [t("World"), "maps"], lights: [{ at: "button", says: t("Draw a Map") }], sees: { at: ".map-maker" } },
      { goal: t("Draw some land"), say: t("Drag across the sheet. Stamps, Lines, and Words go on top."), lights: [theirs(".mm-stage canvas")], sees: { at: `.mm-top [aria-label="${t("Undo")}"]:not(:disabled)` } },
      { goal: t("Press Done to keep it"), say: t("Places in your Story Bible can be pinned to it."), lights: [{ at: ".mm-top .primary" }], changes: (project) => bible(project).maps },
    ],
  },
  {
    id: "charts",
    title: t("Charts"),
    find: "star chart constellation solar system planet galaxy space sky moon orbit",
    asks: [
      { goal: t("Start a star chart"), say: t("Solar systems and star systems start here too."), view: "bible", tab: [t("World"), "charts"], lights: [{ at: "button", says: t("Star Chart") }], sees: { at: ".chart-maker" } },
      { goal: t("Put down some stars"), say: t("Click for one, or drag to scatter them. Lines joins them, and Library has the real constellations."), lights: [theirs(".mm-stage canvas")], sees: { at: `.mm-top [aria-label="${t("Undo")}"]:not(:disabled)` } },
      { goal: t("Press Done to keep it"), say: t("Places in your Story Bible can be pinned to it."), lights: [{ at: ".mm-top .primary" }], changes: (project) => bible(project).maps },
    ],
  },
  {
    id: "languages",
    title: t("Invented Languages"),
    find: "conlang dictionary lexicon words pronunciation ipa glossary",
    asks: [
      { goal: t("Add a language"), view: "bible", tab: [t("World"), "languages"], lights: [{ at: ".lexicon button", says: t("Add Language") }], changes: (project) => bible(project).languages?.length ?? 0 },
      { goal: t("Add a word to it"), say: t("Spelling and Read Aloud learn it, and it can print in a dictionary at the back."), view: "bible", tab: [t("World"), "languages"], lights: [{ at: ".lexicon button", says: t("Add Word") }], changes: (project) => bible(project).languages?.map((language) => language.words.length) },
    ],
  },
  {
    id: "stats",
    title: t("Character Stats"),
    find: "litrpg progression level skills inventory rpg game sheet formula",
    needs: PEOPLE,
    asks: [
      { goal: t("Start with the Usual Stats"), say: t("A stat can have a formula, such as CON * 10."), view: "bible", tab: [t("Characters"), "stats"], lights: [{ at: ".stats-page .primary" }], changes: (project) => bible(project).stats?.stats.length ?? 0 },
      { goal: t("Add a character to them"), say: t("Then add what changes, and the chapter it changes in."), view: "bible", tab: [t("Characters"), "stats"], lights: [theirs(`.stats-page [aria-label="${t("Add a Character")}"]`)], changes: (project) => bible(project).stats?.tracks.length ?? 0 },
    ],
  },
  {
    id: "pictures",
    title: t("Reference Pictures"),
    find: "image photo face portrait inspiration moodboard character",
    needs: PEOPLE,
    asks: [{ goal: t("Add a picture to a character"), say: t("The top one is their portrait. Reference images, at the bottom, can hold as many as you like."), view: "bible", tab: [t("Characters"), "characters"], lights: [theirs(".bible-entry-head .portrait"), { at: ".bible-list-item" }], changes: (project) => picturesOf(project) }],
  },
  {
    id: "glossary",
    title: t("Glossary"),
    find: "back page terms pronunciation almanac names",
    needs: { has: (project) => bible(project).entries.length > 0, say: t("This needs someone or something in the Story Bible."), first: "characters" },
    asks: [{ goal: t("Choose what goes in the glossary"), say: t("Ticked entries print at the back, once the book has a glossary page."), view: "bible", tab: [t("World"), "glossary"], lights: [{ at: ".bible-gloss-print input" }], changes: (project) => bible(project).entries }],
  },
  {
    id: "appearances",
    title: t("Where a Character Appears"),
    find: "who is in which chapter cast mentions",
    needs: { has: (project) => bible(project).entries.length > 0, say: t("This needs someone in the Story Bible."), first: "characters" },
    asks: [{ goal: t("See who is in which chapter"), say: t("The numbers are how often each name is used."), view: "bible", lights: [{ at: `[data-tab-group="${t("Appearances")}"]` }], sees: { at: `[data-tab-group="${t("Appearances")}"].active` } }],
  },

  {
    id: "series",
    title: t("Series"),
    find: "shelf trilogy sequel shared story bible books together",
    home: true,
    asks: [shelved, { goal: t("Open Series, beside the shelf’s name"), say: t("One Story Bible and timeline for every book on the shelf."), lights: [{ at: ".shelf-series" }], sees: { at: ".series-page" } }],
  },

  /* ---------- Write ---------- */
  {
    id: "goto",
    title: t("Go to Anything"),
    find: "command palette search jump ctrl p",
    asks: [{ goal: t("Open Go to Anything"), say: t("Ctrl+P opens it, too. Type a chapter, a character, a command, or a lesson."), lights: tool(t("Go to Anything")), sees: { at: ".palette" } }],
  },
  {
    id: "minimal",
    title: t("Minimal Mode"),
    find: "focus distraction free full screen hide",
    asks: [
      { goal: t("Hide everything but the page"), say: t("Settings has what else to hide."), view: "manuscript", lights: [{ at: `.topbar [aria-label="${t("Minimal Mode")}"]` }], sees: { at: ".app.minimal" } },
      { goal: t("Press Esc to bring it back"), view: "manuscript", lights: [], sees: { at: ".app:not(.minimal)" } },
    ],
  },
  {
    id: "dictation",
    title: t("Dictation"),
    find: "speak voice microphone talk speech to text",
    asks: [{ goal: t("Turn on Dictate, in Tools"), say: t("What you say is typed at the cursor. It’s English only, and the first use downloads 80 MB."), view: "manuscript", lights: tool(t("Dictate")), sees: { at: ".page-dictation" } }],
  },
  {
    id: "notes",
    title: t("Notes"),
    find: "sticky note comment margin sidebar",
    asks: [{ goal: t("Write a Note"), say: t("Notes stay out of the book. Each page of the app keeps its own."), typed: true, lights: [theirs(".notes-sidebar textarea"), { at: ".notes-actions .primary" }, { at: '[data-tour="notes"]' }], changes: (project) => project.scratch }],
  },
  {
    id: "scratchpad",
    title: t("Scratchpad"),
    find: "loose writing jot draft page",
    asks: [{ goal: t("Jot something down"), say: t("It can go in a chapter when it’s ready. Loose Pages sit in the sidebar."), typed: true, view: "scratchpad", lights: [theirs("#chapter-pad .ProseMirror"), theirs("#chapter-pad .prose-button")], changes: (project) => project.pad }],
  },
  {
    id: "reference",
    title: t("Split View"),
    find: "reference beside research split screen outline side pdf link scratchpad",
    asks: [{ goal: t("Show something beside the page"), say: t("The Scratchpad, your outline, a character, or another chapter. Drag the edge to resize it."), view: "manuscript", lights: [theirs(".reference-pick select"), besideButton], sees: { at: ".reference-pane[data-shown]" } }],
  },
  {
    id: "research",
    title: t("Research"),
    find: "pdf link website files sources save",
    asks: [
      { goal: t("Add a file or a link"), say: t("PDFs, pictures, saved web pages, and text all work."), view: "research", lights: [theirs(".research-link"), theirs(".research-add")], changes: (project) => project.research },
    ],
  },
  {
    id: "cuts",
    title: t("Cut Content"),
    find: "delete keep passage remove save darlings",
    needs: WRITTEN,
    asks: [
      { goal: t("Select a sentence, and cut it"), say: t("The scissors move it to Cut Content, where nothing is lost."), view: "manuscript", lights: [{ at: `.editor-toolbar [aria-label="${t("Move to Cut Content")}"]:not(:disabled)` }, ...page], changes: (project) => project.passages?.length ?? 0 },
      { goal: t("Put It Back"), say: t("Undo does it, and so does its ⋯ in Cut Content."), view: "manuscript", lights: [{ at: `.topbar [aria-label="${t("Undo")}"]:not(:disabled)` }], changes: (project) => project.passages?.length ?? 0 },
    ],
  },
  {
    id: "find",
    title: t("Find and Replace"),
    find: "search change word everywhere ctrl f",
    asks: [
      { goal: t("Open Find in Book"), lights: [{ at: `.topbar [aria-label="${t("Find in Book")}"]` }], sees: { at: ".find-bar" } },
      { goal: t("Look for a word, and press Replace"), say: t("Undo takes back every replacement at once."), view: "manuscript", lights: [theirs(`.find-bar [aria-label="${t("Find in Book")}"]:placeholder-shown`), { at: ".find-bar .replace-toggle:not(.on)" }, { at: `.topbar [aria-label="${t("Find in Book")}"]` }], sees: { at: ".find-bar .replace-toggle.on" } },
    ],
  },
  {
    id: "placeholders",
    title: t("Placeholders"),
    find: "derf tk gap missing fill in later",
    asks: [{ goal: t("Mark a gap to fill later"), say: t("It leaves [DERF] on the page, which Find can take you back to."), view: "manuscript", lights: [...toolbar("[DERF] Placeholder"), ...page], changes: (_, texts) => Object.values(texts).join("").split("[DERF]").length }],
  },
  {
    id: "thesaurus",
    title: t("Thesaurus"),
    find: "synonym another word shift f7",
    needs: WRITTEN,
    asks: [{ goal: t("Select a word, and look it up"), say: t("Press a synonym to swap it in."), view: "manuscript", lights: [...toolbar("Thesaurus"), ...page], sees: { at: ".thesaurus-card" } }],
  },
  {
    id: "footnotes",
    title: t("Footnotes"),
    find: "note bottom of page citation",
    asks: [{ goal: t("Add a Footnote"), say: t("It goes where the cursor is, and prints at the foot of the page."), view: "manuscript", lights: [...toolbar("Footnote"), ...page], changes: (_, texts) => Object.values(texts).map((text) => notesIn(text).length) }],
  },
  {
    id: "pageart",
    title: t("Pictures in Chapters"),
    find: "image illustration photo insert drawing",
    asks: [{ goal: t("Put a picture on the page"), say: t("Press it afterward to resize it or move it to one side."), view: "manuscript", lights: [{ at: `.editor-toolbar [aria-label="${t("Picture")}"]`, theirs: true }, { at: `[aria-label="${t("Show the Formatting Bar")}"]` }, ...page], changes: (_, texts) => picturesIn(Object.values(texts)).length }],
  },
  {
    id: "boxes",
    title: t("Messages, Letters, and Boxes"),
    find: "text message bubble chat phone letter system litrpg stat",
    asks: [{ goal: t("Put a message or box in"), say: t("For text messages, letters, and system boxes."), view: "manuscript", lights: [{ at: ".box-menu .box-arts button" }, ...toolbar(t("Bubbles and Boxes")), ...page], changes: (_, texts) => Object.values(texts).join("") }],
  },
  {
    id: "tables",
    title: t("Tables"),
    find: "table rows columns grid stat sheet litrpg",
    asks: [{ goal: t("Put a table on the page"), say: t("Tab goes to the next cell. It works in a system box, too."), view: "manuscript", lights: [...toolbar(t("Table")), ...page], changes: (_, texts) => Object.values(texts).join("\n").split("\n").filter((line) => line.startsWith("|")).length }],
  },
  {
    id: "booklanguage",
    title: t("Language and Quotation Marks"),
    find: "guillemets german french japanese arabic hebrew right to left rtl quotes translate",
    asks: [{ goal: t("Change the quotation marks"), say: t("Typing and exports follow the language here, and so does which way the page reads."), lights: [theirs(".settings-dialog .settings-group select"), ...settings("book")], changes: (project) => [bookLanguage(project), project.quotes] }],
  },
  {
    id: "goals",
    title: t("Goals and Milestones"),
    find: "daily word count target streak deadline",
    asks: [
      { goal: t("Open Goals, in Tools"), lights: tool(t("Goals")), sees: { at: ".goals-dialog" } },
      { goal: t("Set a daily goal"), say: t("You set it once, and each book counts its own words toward it."), typed: true, lights: [theirs(".goals-dialog .front-field input"), ...tool(t("Goals"))], sees: { at: ".goals-dialog .front-field:first-of-type input:not(:placeholder-shown)" } },
      { goal: t("Add a Milestone"), say: t("A point to reach by a date, such as the end of act one."), typed: true, lights: [{ at: ".goals-dialog button", says: t("Add a Milestone") }, ...tool(t("Goals"))], changes: (project) => project.goals?.milestones },
    ],
  },
  {
    id: "sprints",
    title: t("Sprints"),
    find: "timer pomodoro race focus minutes",
    asks: [{ goal: t("Start a sprint"), say: t("Pick a length, and write until the time is up. You can stop it early."), lights: [{ at: ".sprint-dialog .primary" }, ...tool(t("Sprints"))], sees: { at: ".sprint-pill-clock" } }],
  },
  {
    id: "mood",
    title: t("Mood Log"),
    find: "diary feeling journal day",
    asks: [{ goal: t("Open the Mood Log"), say: t("One entry a day, on how the writing felt. It never goes out with a book."), lights: tool(t("Mood Log")), sees: { at: ".mood-dialog" } }],
  },
  {
    id: "look",
    title: t("Paper and Typeface"),
    find: "font size color theme dark page spacing",
    asks: [{ goal: t("Change the paper or the typeface"), say: t("This is how the book looks. Desk is how the app looks."), lights: [theirs(`.settings-dialog .swatches, .settings-dialog [aria-label="${t("Text Typeface")}"]`), ...settings("page")], changes: (project) => project.theme }],
  },
  {
    id: "vim",
    title: t("Vim Keys"),
    find: "keyboard modal hjkl markdown editor",
    asks: [{ goal: t("Turn on Vim Keys, under Writing"), say: t("Esc moves, and i writes. Press ? for the rest. The same switch turns them off."), view: "manuscript", lights: [{ at: ".settings-dialog .toggle-line:not(:has(input:checked))", says: t("Vim Keys") }, ...settings("writing")], sees: { at: ".vim-badge" } }],
  },
  {
    id: "scribe",
    title: t("Handwriting with Scribe"),
    find: "handwriting missive photo notebook paper transcribe",
    asks: [
      { goal: t("Open Scribe, in Tools"), say: t("It turns missives, photos of your handwriting, into text. Nothing leaves your computer."), lights: scribe(), sees: { at: ".modal.scribe" } },
      { goal: t("Add a photo or PDF"), say: t("Crop it, and press Add Missive. Apprentice, on your phone, can send them, too."), lights: scribe(theirs(".scribe .dialog-actions"), theirs(".scribe-add")), sees: { at: ".scribe-page-card, .scribe-desk" } },
      { goal: t("Open it, and read the missive"), say: t("This needs the installed app. The reader is downloaded once."), lights: scribe(theirs(".scribe-words"), theirs(".scribe-page-card")), sees: { at: `.scribe-words [aria-label="${t("Words")}"]` } },
      { goal: t("Correct the words, and save them"), say: t("They can go to the Scratchpad, Loose Pages, Chapters, or the Outline."), lights: scribe(theirs(".scribe-words .dialog-actions"), theirs(".scribe-page-card")), changes: (project) => [project.pad, project.chapters.length] },
    ],
  },
  {
    id: "apprentice",
    title: t("Pair Your Phone"),
    find: "phone mobile sync android send receive pair",
    asks: [{ goal: t("Open Apprentice, in the top bar"), say: t("It’s the phone app. Pair it here, then send books back and forth."), lights: [{ at: `.topbar [aria-label="${t("Apprentice")}"]` }], sees: { at: ".phone-dialog" } }],
  },
  {
    id: "importing",
    title: t("Import Your Writing"),
    find: "docx word markdown rtf txt open bring in existing",
    asks: [{ goal: t("Import a file"), say: t("Word, Markdown, rich text, and plain text all work. It’s added to this book, and your file isn’t touched."), typed: true, lights: [theirs(".modal .choices button"), theirs('[data-tour="import"]')], changes: (project) => project.chapters.length }],
  },
  {
    id: "screenplays",
    title: t("Screenplays"),
    find: "script film movie fountain final draft adapt dialogue",
    home: true,
    asks: [
      { goal: t("Turn to Screenplays"), say: t("They have a page of their own."), lights: [{ at: ".home-switch button:not([aria-selected='true'])", says: t("Screenplays") }], sees: { at: '.home-switch[data-page="screenplays"]' } },
      { goal: t("Start a new screenplay"), say: t("Below are ways to import a script or adapt one of your novels."), lights: [theirs(".script-tile.new form"), { at: ".script-tile.new button" }], sees: { at: ".script-desk" } },
    ],
  },

  /* ---------- Edit ---------- */
  {
    id: "linenotes",
    title: t("Line Notes"),
    find: "proofread underline suggestions grammar repeated dismiss",
    needs: WRITTEN,
    asks: [
      { goal: t("Open Line Notes, in Insights"), say: t("Every underline in the manuscript, in one list."), view: "analysis", lights: [{ at: `[data-tab-group="${t("Line Notes")}"]` }], sees: { at: `[data-tab-group="${t("Line Notes")}"].active` } },
      { goal: t("Dismiss one you don’t agree with"), say: t("It won’t be marked again. Press a note to go to it."), view: "analysis", lights: [{ at: ".finding-row .dismiss" }, { at: `[data-tab-group="${t("Line Notes")}"]` }], changes: (project) => project.dismissedNotes?.length ?? 0 },
    ],
  },
  insight("wordchoice", t("Word Choice"), "overused repeated words unique vocabulary", [t("Prose"), "words"], t("Open Word Choice, in Prose"), t("The words you lean on, beside how often published novels use them."), show([t("Prose"), "words"])),
  insight("filters", t("Filter Words"), "saw felt heard noticed distance deep pov", [t("Prose"), "filters"], t("Open Filter Words, in Prose"), t("“She saw” and “he felt” put someone between the reader and the scene."), show([t("Prose"), "filters"])),
  insight("style", t("Adverbs and Passive Voice"), "adverbs passive voice weak verbs", [t("Prose"), "style"], t("Open Style, in Prose"), t("Adverbs, passive voice, and other habits. Not all of them need fixing."), show([t("Prose"), "style"])),
  insight("rhythm", t("Rhythm and Dialogue"), "sentence length variety said tags", [t("Prose"), "rhythm"], t("Open Rhythm & Dialogue, in Prose"), t("How long your sentences run, and how much of the book is talk.")),
  insight("shape", t("Chapter Lengths"), "chapter length longest shortest pacing", [t("Story"), "structure"], t("Open Structure & Tags, in Story"), t("Chapter lengths side by side. Press a bar to read about that chapter.")),
  insight("cast", t("POV and Cast"), "point of view balance who scenes together", [t("Story"), "balance"], t("Open POV & Cast, in Story"), t("Who carries the book, and who shares scenes. It reads your scene details.")),
  insight("voices", t("Character Voices"), "dialogue compare characters talk speech", [t("Story"), "dialogue"], t("Open Voices, in Story"), t("Whether your characters sound different from each other.")),
  insight("checklist", t("Structural Checklist"), "revision developmental edit filler theme", [t("Story"), "continuity"], t("Open Continuity, in Story"), t("The checklist is at the bottom."), {
    goal: t("Note one thing to fix"),
    view: "analysis",
    tab: [t("Story"), "continuity"],
    typed: true,
    lights: [theirs(`textarea[aria-label$="${t("what to fix")}"]`)],
    changes: (project) => project.structure,
  }),
  insight("continuity", t("Continuity"), "contradiction two places at once plot hole dates check", [t("Story"), "continuity"], t("Open Continuity, in Story"), t("Contradictions in your plan, and setups with no payoff. It goes by your scene details.")),
  {
    id: "rename",
    title: t("Rename"),
    find: "change name everywhere character replace",
    needs: PEOPLE,
    asks: [{ goal: t("Rename someone everywhere"), say: t("It’s in the ⋯ on their page. Undo puts the old name back."), view: "bible", tab: [t("Characters"), "characters"], typed: true, lights: [theirs('.rename-dialog [data-tour="new-name"]'), { at: '[data-tour="rename-everywhere"]' }, { at: `.bible-entry-head [aria-label="${t("More")}"]` }, { at: ".bible-list-item" }], changes: (project) => bible(project).entries.map((entry) => entry.name) }],
  },
  {
    id: "snapshots",
    title: t("Snapshots"),
    find: "save copy restore old version history undo get words back",
    needs: WRITTEN,
    asks: [
      { goal: t("Open Snapshots, in Revisions"), say: t("A snapshot is a copy of the chapter you’re in."), view: "manuscript", lights: [{ at: '[data-tour="revisions-snapshots"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], sees: { at: ".snapshot-new" } },
      { goal: t("Save one"), say: t("Take one before a big change."), view: "manuscript", lights: [{ at: ".snapshot-new .primary:not(:disabled)" }], sees: { at: `.snapshots-dialog ul[aria-label="${t("Snapshots")}"] li` } },
      { goal: t("Change a line on the page"), say: t("Anything you like. The snapshot has the old words."), view: "manuscript", typed: true, lights: page, changes: (_, texts) => texts },
      { goal: t("Restore the snapshot"), say: t("The words there now are saved as a snapshot first."), view: "manuscript", lights: [{ at: '.snapshots-dialog [data-tour="restore"]:not(:disabled)' }, { at: `.snapshots-dialog ul[aria-label="${t("Snapshots")}"] .snapshot-pick` }, { at: '[data-tour="revisions-snapshots"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], sees: { at: ".toast", says: t("Restored") } },
    ],
  },
  {
    id: "grammar",
    title: t("Grammar"),
    find: "harper grammar check mistakes homophones english second language",
    asks: [{ goal: t("Turn on Grammar Check, under Writing"), say: t("It runs on this computer. Nothing you write is sent anywhere."), lights: [{ at: ".settings-dialog .toggle-line:not(:has(input:checked))", says: t("Grammar Check") }, ...settings("writing")], sees: { at: ".settings-dialog .toggle-line:has(input:checked)", says: t("Grammar Check") } }],
  },
  {
    id: "versions",
    title: t("Versions"),
    find: "alternate draft swap another way rewrite scene compare",
    needs: WRITTEN,
    asks: [
      { goal: t("Open Versions, in Revisions"), say: t("For trying a scene or chapter another way, and keeping both."), view: "manuscript", lights: [{ at: '[data-tour="revisions-versions"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], sees: { at: ".versions-tools" } },
      { goal: t("Make a new version"), say: t("It starts as a copy of the page. Write in it there."), view: "manuscript", lights: [{ at: ".versions-tools .primary" }], changes: (project) => project.versions?.length ?? 0 },
      { goal: t("Put another version on the page"), say: t("The words there now are kept as a version, so you can swap back."), view: "manuscript", lights: [{ at: '[data-tour="put-on-page"]' }, { at: `.snapshots-dialog ul[aria-label="${t("Versions")}"] .snapshot-pick[aria-pressed="false"]` }, { at: '[data-tour="revisions-versions"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], changes: (project) => project.versions?.filter((version) => version.onPage).map((version) => version.id) },
    ],
  },
  {
    id: "split",
    title: t("Split and Merge"),
    find: "divide join combine chapters two",
    needs: WRITTEN,
    asks: [
      { goal: t("Split a chapter in two"), say: t("It’s in the ⋯ beside the chapter’s name."), view: "manuscript", lights: [{ at: ".split-dialog .primary:not(:disabled)" }, { at: '[data-tour="split-scenes"]' }, { at: ".split-dialog .split-here:not(.on)" }, { at: '[data-tour="chapter-split"]' }, { at: ".chapter-link.active .chapter-more" }], changes: (project) => manuscriptOrder(project).length },
      { goal: t("Merge them again"), say: t("Merge Chapters is in the same ⋯. Undo works, too."), view: "manuscript", lights: [{ at: ".stack-dialog:not(.split-dialog) .primary:not(:disabled)" }, { at: '[data-tour="chapter-merge"]' }, { at: ".chapter-link.active .chapter-more" }], changes: (project) => manuscriptOrder(project).length },
    ],
  },
  {
    id: "review",
    title: t("Bring In a Review"),
    find: "word comments tracked changes editor beta reader critique feedback",
    needs: WRITTEN,
    asks: [{ goal: t("Choose the file you got back"), say: t("A Word file you exported, with someone’s comments or changes. Each one comes in for you to keep or put back."), lights: revisions(t("Bring In a Review")).map((light, index) => (index ? light : { ...light, theirs: true as const })), changes: (project, texts) => [project.scratch, project.revision, texts] }],
  },
  {
    id: "passes",
    title: t("Revision Passes"),
    find: "track changes color mark keep reject",
    needs: WRITTEN,
    asks: [
      { goal: t("Start a pass, in Revisions"), say: t("Everything you change is colored until you settle it."), lights: [{ at: ".pass-ideas button" }, ...revisions(t("Revision Passes"))], sees: { at: ".revision-bar .pass-chip" } },
      { goal: t("Change a few words"), say: t("The bar at the top goes from change to change, to keep each or put it back."), view: "manuscript", typed: true, lights: page, changes: (_, texts) => Object.values(texts).join("\n") },
    ],
  },
  {
    id: "readaloud",
    title: t("Read Aloud"),
    find: "listen voice text to speech hear",
    needs: WRITTEN,
    asks: [{ goal: t("Open Read Aloud, in Tools"), say: t("It starts at the cursor. The natural voices are a download, and the computer’s own need none."), view: "manuscript", lights: tool(t("Read Aloud")), sees: { at: ".reader" } }],
  },
  {
    id: "tableread",
    title: t("Table Read"),
    find: "voices characters cast act out audio play",
    needs: WRITTEN,
    asks: [
      { goal: t("Press Choose Voices, in MP3 Audiobook"), say: t("Read Aloud’s settings have it, too. The voices are a 340 MB download, once."), view: "manuscript", lights: [{ at: ".audio-modal button", says: t("Choose Voices") }, ...exporting(t("MP3 Audiobook"))], sees: { at: ".modal.table-read" } },
      { goal: t("Give a character a voice"), say: t("Who says what, below, is where to correct a line."), lights: [{ at: ".table-read-head button", says: t("Cast Everyone") }, theirs(".table-read-voices")], changes: (project) => project.tableRead },
    ],
  },
  {
    id: "git",
    title: t("Version Control with Git"),
    find: "commit repository version control history github",
    asks: [{ goal: t("Find Git, under Books and Backups"), say: t("It commits the book’s folder for you, on this computer. It needs Git installed."), lights: settings("backups"), sees: { at: ".settings-group h3", says: t("Git") } }],
  },
  {
    id: "backups",
    title: t("Backups"),
    find: "restore lost recover yesterday old copy save",
    asks: [{ goal: t("Open Backups, in Revisions"), say: t("Books are backed up by themselves. A backup opens as a copy, or replaces the book."), lights: revisions(t("Backups")), sees: { at: ".modal-back h2", says: t("Backups") } }],
  },
  {
    id: "history",
    title: t("Writing History"),
    find: "words by day log progress streak chart",
    asks: [{ goal: t("Open Writing History, in Revisions"), lights: revisions(t("Writing History")), sees: { at: `[data-tab-group="${t("History")}"].active` } }],
  },

  /* ---------- Publish ---------- */
  {
    id: "pages",
    title: t("Front and Back Pages"),
    find: "dedication copyright contents about the author almanac isbn",
    asks: [{ goal: t("Add a page, such as a dedication"), say: t("Front Pages and Back Pages are in the sidebar."), lights: [{ at: ".front-section .front-add" }, { at: '.front-section .cut-head[aria-expanded="false"]' }], changes: (project) => [project.front, project.back] }],
  },
  {
    id: "ornaments",
    title: t("Ornaments and Drop Caps"),
    find: "decorate chapter heading scene break flourish initial letter design",
    asks: [{ goal: t("Choose an ornament or drop cap"), say: t("Settings has both. They print, and they show on the page."), lights: [{ at: ".settings-dialog .ornament-tile:not(.on, .add)" }, ...settings("ornaments")], changes: (project, texts) => marksOf(project, texts).look }],
  },
  {
    id: "cover",
    title: t("Ebook Cover"),
    find: "front picture crop kindle art jacket",
    asks: [{ goal: t("Add a cover picture"), say: t("You need a picture of your own. It can be cropped here."), lights: [{ at: ".cover-dialog .primary:not(:disabled)" }, theirs(".cover-dialog"), { at: '[data-tour="add-cover"]' }, ...settings("book")], sees: { at: ".book-cover-row .has-picture" } }],
  },
  {
    id: "word",
    title: t("Word Document"),
    find: "export docx agent editor submission manuscript format",
    asks: [{ goal: t("Open Word Document, in Export"), say: t("Standard Manuscript Format is what agents and editors ask for."), view: "manuscript", lights: exporting(t("Word Document")), sees: { at: ".modal h2", says: t("Word Document") } }],
  },
  {
    id: "epub",
    title: t("Ebook"),
    find: "export epub kindle kdp kobo",
    asks: [{ goal: t("Open EPUB E-Book, in Export"), say: t("What you fill in here is what stores and readers show."), view: "manuscript", lights: exporting(t("EPUB E-Book")), sees: { at: ".modal h2", says: t("EPUB E-Book") } }],
  },
  {
    id: "chapters",
    title: t("Export Chapters"),
    find: "one chapter sample markdown pdf some",
    asks: [{ goal: t("Open Chapters, in Export"), say: t("For a sample, a critique partner, or one act."), view: "manuscript", lights: exporting(t("Chapters")), sees: { at: ".modal h2", says: t("Export Chapters") } }],
  },
  {
    id: "paperback",
    title: t("Paperback"),
    find: "print kdp trim size spine cover wrap",
    asks: [
      { goal: t("Open Book Preview, in Tools"), view: "manuscript", lights: tool(t("Book Preview")), sees: { at: ".print-back" } },
      { goal: t("Look at the cover"), say: t("The spine is as wide as the pages make it."), view: "manuscript", lights: [{ at: ".print-back .segmented button:not(.on)", says: t("Cover") }, ...tool(t("Book Preview"))], sees: { at: ".print-back .segmented button.on", says: t("Cover") } },
    ],
  },
  {
    id: "audiobook",
    title: t("Audiobook"),
    find: "mp3 listen export voice narrate",
    asks: [{ goal: t("Open MP3 Audiobook, in Export"), say: t("Good for listening to a draft away from the desk."), view: "manuscript", lights: exporting(t("MP3 Audiobook")), sees: { at: ".modal h2", says: t("MP3 Audiobook") } }],
  },
  {
    id: "serial",
    title: t("Web Serial"),
    find: "royal road wattpad substack post schedule chapter",
    asks: [{ goal: t("Open Web Serial, in Tools"), say: t("Set the days you post, and copy each chapter when it’s due."), view: "manuscript", lights: tool(t("Web Serial")), sees: { at: ".modal.serial" } }],
  },
  {
    id: "omnibus",
    title: t("Omnibus"),
    find: "box set bundle collection one volume combine books",
    home: true,
    asks: [shelved, { goal: t("Right-click the shelf: Make an Omnibus"), say: t("It makes one new book from all of them. The originals stay as they are."), lights: [{ at: ".popover-menu button", says: t("Make an Omnibus") }, theirs("[data-shelf] .shelf-row-head")], sees: { at: ".omnibus-dialog" } }],
  },
];

/** The lessons, a few to a topic, in the order they are best taken. Every lesson is in one. */
export type LessonTopic = { id: string; title: string; lessons: string[] };
export const LESSON_STAGES: { title: string; topics: LessonTopic[] }[] = [
  {
    title: t("Start"),
    topics: [{ id: "desk", title: t("Set Up Your Desk"), lessons: ["importing", "goto", "look", "reference", "minimal", "apprentice", "backups", "vim", "git"] }],
  },
  {
    title: t("Plan"),
    topics: [
      { id: "outline", title: t("Outline the Book"), lessons: ["structures", "beats", "moving", "cards", "tags", "fillin", "board"] },
      { id: "plot", title: t("Follow the Plot"), lessons: ["plotlines", "plotgrid", "timeline", "setups", "storygraph"] },
      { id: "characters", title: t("Know Your Characters"), lessons: ["characters", "relationships", "familytree", "stats", "pictures", "appearances"] },
      { id: "world", title: t("Build the World"), lessons: ["world", "owntypes", "maps", "charts", "languages", "glossary"] },
    ],
  },
  {
    title: t("Write"),
    topics: [
      { id: "draft", title: t("Get Words Down"), lessons: ["scratchpad", "notes", "placeholders", "thesaurus", "find", "cuts", "research", "dictation"] },
      { id: "format", title: t("Dress the Page"), lessons: ["footnotes", "pageart", "boxes", "tables", "scribe", "booklanguage"] },
      { id: "habit", title: t("Keep a Habit"), lessons: ["goals", "sprints", "history", "mood"] },
    ],
  },
  {
    title: t("Edit"),
    topics: [
      { id: "prose", title: t("Polish the Prose"), lessons: ["linenotes", "grammar", "wordchoice", "filters", "style", "rhythm"] },
      { id: "story", title: t("Test the Story"), lessons: ["continuity", "checklist", "shape", "cast", "voices"] },
      { id: "revise", title: t("Revise Safely"), lessons: ["snapshots", "versions", "passes", "split", "rename", "review"] },
      { id: "listen", title: t("Hear It Read"), lessons: ["readaloud", "tableread"] },
    ],
  },
  {
    title: t("Publish"),
    topics: [
      { id: "design", title: t("Design the Book"), lessons: ["pages", "ornaments", "cover"] },
      { id: "export", title: t("Export and Share"), lessons: ["word", "epub", "paperback", "audiobook", "serial", "chapters"] },
      { id: "beyond", title: t("Beyond One Novel"), lessons: ["series", "omnibus", "screenplays"] },
    ],
  },
];
export const LESSON_TOPICS: LessonTopic[] = LESSON_STAGES.flatMap(({ topics }) => topics);
export const lessonById = (id: string): Lesson | undefined => LESSONS.find((lesson) => lesson.id === id);
const EXPORTING = LESSON_TOPICS.find(({ id }) => id === "export")!.lessons;
/** The lessons that begin on a page of the app. Exporting isn't about the page. */
export const lessonsFor = (view: string): Lesson[] => LESSONS.filter((lesson) => lesson.asks[0].view === view && !EXPORTING.includes(lesson.id));
/** What each part of the tutorial leaves the reader with. */
export const SUGGESTED: Record<Part, string[]> = { create: ["plotlines", "scribe", "goals"], polish: ["versions", "readaloud", "series"] };
/** The one after it in its topic. */
export function lessonAfter(id: string): Lesson | undefined {
  const lessons = LESSON_TOPICS.find((topic) => topic.lessons.includes(id))?.lessons ?? [];
  const next = lessonById(lessons[lessons.indexOf(id) + 1] ?? "");
  // Going on never closes the book.
  return next?.home === lessonById(id)?.home ? next : undefined;
}

/** What to light for a step: its own things on its page, or else the way there. */
export function lightsOf(ask: Ask, view: string): Light[] {
  const back: Light[] = [{ at: ".minimal-exit" }, { at: `[aria-label="${t("Show the Sidebar")}"]` }];
  if (ask.view && ask.view !== view) return [{ at: `[data-nav="${ask.view}"]` }, ...(inGarden(ask.view) ? [{ at: '[data-nav="garden"]' }] : []), ...back];
  const [group, tab] = ask.tab ?? [];
  return [...(tab ? [{ at: `[data-tab="${tab}"]:not(.active)` }, { at: `[data-tab-group="${group}"]:not(.active)` }] : []), ...(ask.lights ?? []), ...back];
}

/** What a step watches, to tell whether it has changed. */
export const watched = (ask: Ask, project: Project, texts: Record<string, string>): string => JSON.stringify(ask.changes?.(project, texts)) ?? "";

/** Only chapters in the book count as its writing. */
export const pagesOf = (project: Project, texts: Record<string, string>): Record<string, string> => Object.fromEntries(manuscriptOrder(project).map((id) => [id, texts[id] ?? ""]));
