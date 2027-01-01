import { bible } from "./bible";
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
 * To add one, give it a title, what to do in seven words or fewer, what to
 * light up (deepest first: the first one on the screen is lit), and how the app
 * knows it was done. lessons.test checks that whatever is lit is still in the app.
 */

export type LessonView = "manuscript" | "scratchpad" | "outline" | "brainstorm" | "plotgrid" | "plotlines" | "storygraph" | "timeline" | "bible" | "analysis";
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
export type LessonGroup = "Plan" | "Write" | "Edit" | "Publish";
export type Lesson = {
  id: string;
  group: LessonGroup;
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
const settings = (section: string): Light[] => [{ at: `[data-tour="settings-${section}"]:not(.on)` }, { at: '.topbar [aria-label="Settings"]' }];
const toolbar = (label: string): Light[] => [{ at: `.editor-toolbar [aria-label="${label}"]` }, { at: '[aria-label="Show the formatting bar"]' }];
const theirs = (at: string, says?: string): Light => ({ at, says, theirs: true });
/** The page, for the reader to type on or choose words from. A chapter opens for typing when it is pressed. */
const page: Light[] = [theirs('.ProseMirror[contenteditable="true"]'), theirs(".prose-button")];
const besideButton: Light = { at: ".beside-toggle" };

/* ---------- What the book has ---------- */

const people = (project: Project) => bible(project).entries.filter((entry) => entry.kind === "character" && entry.name.trim()).length;
const picturesOf = (project: Project) => bible(project).entries.map((entry) => [entry.picture, entry.images]);
const words = (texts: Record<string, string>) => Object.values(texts).join(" ").split(/\s+/).filter(Boolean).length;
const WRITTEN: Lesson["needs"] = { has: (_, texts) => words(texts) >= 300, say: "This needs a few pages of writing to look at." };
const SCENES: Lesson["needs"] = { has: (project) => project.chapters.some((chapter) => chapter.beats.some((beat) => beat.text.trim())), say: "This needs a beat in the Outline.", first: "beats" };
const PEOPLE: Lesson["needs"] = { has: (project) => people(project) > 0, say: "This needs a character in the Story Bible.", first: "characters" };
const LINES: Lesson["needs"] = { has: (project) => plotting(project).lines.length > 0, say: "This needs a plotline.", first: "plotlines" };

/** A page of Insights, and a way from it to the manuscript. */
const insight = (id: string, title: string, find: string, tab: [string, string], goal: string, say: string, then?: Ask): Lesson => ({
  id,
  group: "Edit",
  title,
  find,
  needs: WRITTEN,
  asks: [{ goal, say, view: "analysis", tab, sees: { at: `[data-tab="${tab[1]}"].active` } }, ...(then ? [then] : [])],
});
const show = (tab: [string, string], within = ""): Ask => ({ goal: "Press Show to find them", say: "They light up in the manuscript.", view: "analysis", tab, lights: [{ at: `${within}.show-button` }], sees: { at: ".spotlight-bar:not(.find-bar):not(.revision-bar)" } });

/** In Scribe, or on the way to it. */
const scribe = (...lights: Light[]): Light[] => [...lights, { at: '[data-tour="scribe"]' }, tools];

/** Two books on one shelf is what both a series and an omnibus start from. */
const shelved: Ask = {
  goal: "Put two books on one shelf",
  say: "You need two books. Add a shelf, then drag them onto it.",
  lights: [theirs(".shelf-add"), theirs(".shelf:has([data-shelf]) .shelf-row:not([data-shelf]) .book-card:not(.new-book)"), theirs("[data-shelf] .new-book"), { at: '[data-tour="add-shelf"]' }],
  sees: { at: ".shelf-series" },
};

export const LESSONS: Lesson[] = [
  /* ---------- Plan ---------- */
  {
    id: "structures",
    group: "Plan",
    title: "Outlines and structures",
    find: "story structure template three act import outline paste beats",
    asks: [
      { goal: "Open From an outline", say: "Paste an outline you have, or start from a story structure.", view: "outline", lights: [{ at: '[data-tour="from-outline"]' }], sees: { at: ".outline-dialog" } },
      { goal: "Pick a structure to look at", say: "Nothing changes until you press Lay out the manuscript.", view: "outline", lights: [theirs('.outline-dialog [aria-label="Start from a story structure"]'), { at: '[data-tour="from-outline"]' }], sees: { at: ".outline-dialog .primary:not(:disabled)" } },
    ],
  },
  {
    id: "beats",
    group: "Plan",
    title: "Beats and scene details",
    find: "scene who where when pov point of view status beat",
    asks: [
      { goal: "Add a beat to a chapter", say: "A beat is one thing that happens. It can show in the chapter until you write it.", view: "outline", typed: true, lights: [theirs(".beat-row input.card-text[value=\"\"]"), { at: '[data-tour="add-beat"]' }], changes: (project) => project.chapters.flatMap((chapter) => chapter.beats.filter((beat) => beat.text.trim()).length) },
      { goal: "Open its details, and fill one in", say: "Who, where, and when are what Continuity and the Timeline go by.", view: "outline", typed: true, lights: [theirs('[data-tour="when"]'), { at: '[data-tour="details"]' }], changes: (project) => project.chapters.flatMap((chapter) => chapter.beats.map((beat) => beat.scene)) },
    ],
  },
  {
    id: "moving",
    group: "Plan",
    title: "Moving chapters",
    find: "reorder rearrange drag order chapter",
    needs: { has: (project) => manuscriptOrder(project).length > 1, say: "This needs two chapters." },
    asks: [
      { goal: "Drag a chapter in the Outline", say: "The book moves with it.", view: "outline", lights: [theirs(".chapter-card")], changes: manuscriptOrder },
      { goal: "Drag one in the sidebar", say: "This works wherever you are in the book.", lights: [theirs(".sidebar [data-chapter-row]"), { at: '.sidebar [aria-label="Show the sidebar"]' }], changes: manuscriptOrder },
    ],
  },
  {
    id: "tags",
    group: "Plan",
    title: "Chapter tags",
    find: "color tag label group by tags",
    asks: [
      { goal: "Give a chapter a tag", say: "Tags can mean anything: a point of view, a place, a draft.", view: "outline", lights: [{ at: ".tag-choice:not(.none):not(.on)" }, { at: ".tag-splash" }], changes: (project) => project.chapters.map((chapter) => chapter.colorTagId) },
      { goal: "Group the Outline by tags", view: "outline", lights: [{ at: '[data-tour="by-tags"]:not(.on)' }], sees: { at: '[data-tour="by-tags"].on' } },
      { goal: "Turn it off again", view: "outline", lights: [{ at: '[data-tour="by-tags"].on' }], sees: { at: '[data-tour="by-tags"]:not(.on)' } },
    ],
  },
  {
    id: "cards",
    group: "Plan",
    title: "Index cards",
    find: "corkboard cards scenes rows",
    asks: [
      { goal: "Turn on Index cards", view: "outline", lights: [{ at: '[data-tour="cards"]:not(.on)' }], sees: { at: '[data-tour="cards"].on' } },
      { goal: "Switch the cards to Scenes", say: "Drag a card to move it, in either kind.", view: "outline", lights: [{ at: ".segmented button:not(.on)", says: "Scenes" }], sees: { at: ".segmented button.on", says: "Scenes" } },
      { goal: "Go back to the plain Outline", view: "outline", lights: [{ at: '[data-tour="cards"].on' }], sees: { at: '[data-tour="cards"]:not(.on)' } },
    ],
  },
  {
    id: "board",
    group: "Plan",
    title: "Board",
    find: "brainstorm mind map bubbles ideas connect",
    asks: [
      { goal: "Add two ideas to a board", say: "Drag them anywhere. Double-click one to edit it.", view: "brainstorm", lights: [{ at: ".board-toolbar button" }, { at: ".board-welcome .primary" }], sees: { at: ".react-flow__node ~ .react-flow__node" } },
      { goal: "Connect one idea to another", say: "Pull a line from the dot on its edge, or press it and add a connected one.", view: "brainstorm", lights: [{ at: '[title="Add a connected bubble (Tab)"]' }, theirs(".react-flow__node")], changes: (project) => project.boards.map((board) => board.links?.length ?? 0) },
    ],
  },
  {
    id: "plotlines",
    group: "Plan",
    title: "Plotlines",
    find: "thread subplot subway map stops arc",
    asks: [
      { goal: "Name a plotline", view: "plotlines", typed: true, say: "It is a thread that runs through the book.", lights: [{ at: ".plot-empty .primary" }, theirs("[data-plotline-name]"), { at: '[data-tour="add-plotline"]' }], changes: (project) => plotting(project).lines.map((line) => line.name) },
      { goal: "Give it a stop in a chapter", say: "Press any spot on its line. A stop can have a note on what happens there.", view: "plotlines", lights: [{ at: '[data-tour="subway-map"]:not(.on)' }, { at: ".subway-spot" }], changes: (project) => plotting(project).lines.map((line) => lineStops(project, line.id).length) },
    ],
  },
  {
    id: "plotgrid",
    group: "Plan",
    title: "Plot Grid",
    find: "spreadsheet table series grid rowling chapter by plotline",
    needs: LINES,
    asks: [{ goal: "Say what a plotline does somewhere", say: "Chapters go down, and plotlines go across.", view: "plotgrid", typed: true, lights: [theirs("textarea[data-grid-cell]")], changes: plotting }],
  },
  {
    id: "timeline",
    group: "Plan",
    title: "Timeline",
    find: "flashback order dates when chronology events",
    asks: [
      { goal: "Say when a chapter happens", say: "Use a date, or your own words.", view: "timeline", typed: true, lights: [theirs(".story-when")], changes: plotting },
      { goal: "Switch to Reading order", say: "Story order is how it happened. Reading order is how it’s told.", view: "timeline", lights: [{ at: ".segmented button:not(.on)", says: "Reading order" }], sees: { at: ".segmented button.on", says: "Reading order" } },
    ],
  },
  {
    id: "storygraph",
    group: "Plan",
    title: "Story Graph",
    find: "shape emotion ups downs vonnegut man in a hole pacing",
    asks: [{ goal: "Rate two chapters", say: "Good or bad for the hero. The line shows the shape of the story.", view: "storygraph", lights: [{ at: ".story-graph-rating button:not(.on)" }, { at: ".story-graph-open" }], changes: (project) => project.storyGraph }],
  },
  {
    id: "setups",
    group: "Plan",
    title: "Setups and payoffs",
    find: "foreshadow plant clue chekhov gun twist red herring open question",
    needs: SCENES,
    asks: [
      { goal: "Set something up in a beat", say: "Something planted now that matters later: a clue, a promise, or a gun on the wall.", view: "outline", lights: [{ at: ".setup-add button" }, { at: '[data-tour="details"]' }], changes: (project) => project.setups?.length ?? 0 },
      { goal: "Name it, and choose its payoff", say: "Continuity, in Insights, lists whatever is still waiting.", view: "outline", typed: true, lights: [theirs(".setup-row"), { at: '[data-tour="details"]' }], changes: (project) => project.setups },
    ],
  },
  {
    id: "fillin",
    group: "Plan",
    title: "Fill in from the manuscript",
    find: "autofill story bible find characters names detect automatic",
    needs: WRITTEN,
    asks: [
      { goal: "Let the Story Bible read your pages", say: "It looks for who, where, and when.", view: "bible", lights: [{ at: ".bible-autofill" }], sees: { at: ".rename-dialog, [data-tour='nothing-found']" } },
      { goal: "Look over what it found", say: "Untick anything wrong, then fill it in. Or close it, and nothing changes.", lights: [theirs(".rename-dialog")], changes: (project) => bible(project).entries.length, sees: { at: "body:not(:has(.rename-dialog)) .app" } },
    ],
  },
  {
    id: "characters",
    group: "Plan",
    title: "Character sheets",
    find: "people cast profile add character",
    asks: [{ goal: "Add a character, and name them", view: "bible", tab: ["Characters", "characters"], typed: true, lights: [theirs(".bible-entry-name:placeholder-shown"), { at: ".bible-add-menu button" }, { at: '[data-tour="add-character"]' }], changes: people }],
  },
  {
    id: "relationships",
    group: "Plan",
    title: "Relationships",
    find: "family enemies allies links who knows who",
    needs: { has: (project) => people(project) >= 2, say: "This needs two characters in the Story Bible.", first: "characters" },
    asks: [
      { goal: "Add someone this character knows", view: "bible", tab: ["Characters", "characters"], lights: [theirs('[aria-label="Add someone they know"]'), { at: ".bible-list-item" }], changes: (project) => bible(project).relations },
      { goal: "See everyone on the map", view: "bible", tab: ["Characters", "relationships"], sees: { at: '[data-tab="relationships"].active' } },
    ],
  },
  {
    id: "world",
    group: "Plan",
    title: "Places and things",
    find: "worldbuilding location setting race group term magic",
    asks: [{ goal: "Add a place, and name it", view: "bible", tab: ["World", "world"], typed: true, lights: [theirs(".bible-entry-name:placeholder-shown"), { at: ".bible-add-menu button" }, { at: '[data-tour="add-world"]' }], changes: (project) => bible(project).entries.filter((entry) => entry.kind !== "character" && entry.name.trim()).length }],
  },
  {
    id: "maps",
    group: "Plan",
    title: "Maps",
    find: "map maker draw world fantasy coast pin",
    asks: [
      { goal: "Start a map", say: "You can draw one here, or add a picture of one.", view: "bible", tab: ["World", "maps"], lights: [{ at: "button", says: "Draw a map" }], sees: { at: ".map-maker" } },
      { goal: "Draw some land", say: "Drag across the sheet. Stamps, Lines, and Words go on top.", lights: [theirs(".mm-stage canvas")], sees: { at: '.mm-top [aria-label="Undo"]:not(:disabled)' } },
      { goal: "Press Done to keep it", say: "Places in your Story Bible can be pinned to it.", lights: [{ at: ".mm-top .primary" }], changes: (project) => bible(project).maps },
    ],
  },
  {
    id: "charts",
    group: "Plan",
    title: "Charts",
    find: "star chart constellation solar system planet galaxy space sky moon orbit",
    asks: [
      { goal: "Start a star chart", say: "Solar systems and star systems start here too.", view: "bible", tab: ["World", "charts"], lights: [{ at: "button", says: "Star chart" }], sees: { at: ".chart-maker" } },
      { goal: "Put down some stars", say: "Click for one, or drag to scatter them. Lines joins them, and Library has the real constellations.", lights: [theirs(".mm-stage canvas")], sees: { at: '.mm-top [aria-label="Undo"]:not(:disabled)' } },
      { goal: "Press Done to keep it", say: "Places in your Story Bible can be pinned to it.", lights: [{ at: ".mm-top .primary" }], changes: (project) => bible(project).maps },
    ],
  },
  {
    id: "pictures",
    group: "Plan",
    title: "Reference pictures",
    find: "image photo face portrait inspiration moodboard character",
    needs: PEOPLE,
    asks: [{ goal: "Add a picture to a character", say: "The top one is their portrait. Reference images, at the bottom, can hold as many as you like.", view: "bible", tab: ["Characters", "characters"], lights: [theirs(".bible-entry-head .portrait"), { at: ".bible-list-item" }], changes: (project) => picturesOf(project) }],
  },
  {
    id: "glossary",
    group: "Plan",
    title: "Glossary",
    find: "back page terms pronunciation almanac names",
    needs: { has: (project) => bible(project).entries.length > 0, say: "This needs someone or something in the Story Bible.", first: "characters" },
    asks: [{ goal: "Choose what goes in the glossary", say: "Ticked entries print at the back, once the book has a glossary page.", view: "bible", tab: ["World", "glossary"], lights: [{ at: ".bible-gloss-print input" }], changes: (project) => bible(project).entries }],
  },
  {
    id: "appearances",
    group: "Plan",
    title: "Appearances",
    find: "who is in which chapter cast mentions",
    needs: { has: (project) => bible(project).entries.length > 0, say: "This needs someone in the Story Bible.", first: "characters" },
    asks: [{ goal: "See who is in which chapter", say: "The numbers are how often each name is used.", view: "bible", lights: [{ at: '[data-tab-group="Appearances"]' }], sees: { at: '[data-tab-group="Appearances"].active' } }],
  },

  {
    id: "series",
    group: "Plan",
    title: "Series",
    find: "shelf trilogy sequel shared story bible books together",
    home: true,
    asks: [shelved, { goal: "Open Series, beside the shelf’s name", say: "One Story Bible and timeline for every book on the shelf.", lights: [{ at: ".shelf-series" }], sees: { at: ".series-page" } }],
  },

  /* ---------- Write ---------- */
  {
    id: "goto",
    group: "Write",
    title: "Go to Anything",
    find: "command palette search jump ctrl p",
    asks: [{ goal: "Open Go to Anything", say: "Ctrl+P opens it, too. Type a chapter, a character, a command, or a lesson.", lights: tool("Go to Anything"), sees: { at: ".palette" } }],
  },
  {
    id: "minimal",
    group: "Write",
    title: "Minimal mode",
    find: "focus distraction free full screen hide",
    asks: [
      { goal: "Hide everything but the page", say: "Settings has what else to hide.", view: "manuscript", lights: [{ at: '.topbar [aria-label="Minimal mode"]' }], sees: { at: ".app.minimal" } },
      { goal: "Press Esc to bring it back", view: "manuscript", lights: [], sees: { at: ".app:not(.minimal)" } },
    ],
  },
  {
    id: "dictation",
    group: "Write",
    title: "Dictation",
    find: "speak voice microphone talk speech to text",
    asks: [{ goal: "Turn on Dictate, in Tools", say: "What you say is typed at the cursor. It’s English only, and the first use downloads 80 MB.", view: "manuscript", lights: tool("Dictate"), sees: { at: ".page-dictation" } }],
  },
  {
    id: "notes",
    group: "Write",
    title: "Notes",
    find: "sticky note comment margin sidebar",
    asks: [{ goal: "Write a note", say: "Notes stay out of the book. Each page of the app keeps its own.", typed: true, lights: [theirs(".notes-sidebar textarea"), { at: ".notes-actions .primary" }, { at: '[data-tour="notes"]' }], changes: (project) => project.scratch }],
  },
  {
    id: "scratchpad",
    group: "Write",
    title: "Scratchpad",
    find: "loose writing jot draft page",
    asks: [{ goal: "Jot something down", say: "It can go in a chapter when it’s ready. Loose pages sit in the sidebar.", typed: true, view: "scratchpad", lights: [theirs("#chapter-pad .ProseMirror"), theirs("#chapter-pad .prose-button")], changes: (project) => project.pad }],
  },
  {
    id: "reference",
    group: "Write",
    title: "Side by side",
    find: "reference beside research split screen outline side pdf link scratchpad",
    asks: [{ goal: "Show something beside the page", say: "The Scratchpad, your outline, a character, or another chapter. Drag the edge to resize it.", view: "manuscript", lights: [theirs(".reference-pick select"), besideButton], sees: { at: ".reference-pane[data-shown]" } }],
  },
  {
    id: "research",
    group: "Write",
    title: "Research",
    find: "pdf link website files sources save",
    asks: [
      { goal: "Show Research beside the page", view: "manuscript", lights: [theirs(".reference-pick select"), besideButton], sees: { at: ".research" } },
      { goal: "Add a file or a link", say: "PDFs, pictures, saved web pages, and text all work.", view: "manuscript", lights: [theirs(".research-link"), theirs(".research-add"), besideButton], changes: (project) => project.research },
    ],
  },
  {
    id: "cuts",
    group: "Write",
    title: "Cut Content",
    find: "delete keep passage remove save darlings",
    needs: WRITTEN,
    asks: [
      { goal: "Select a sentence, and cut it", say: "The scissors move it to Cut Content, where nothing is lost.", view: "manuscript", lights: [{ at: '.editor-toolbar [aria-label="Move to Cut Content"]:not(:disabled)' }, ...page], changes: (project) => project.passages?.length ?? 0 },
      { goal: "Put it back", say: "Undo does it, and so does its ⋯ in Cut Content.", view: "manuscript", lights: [{ at: '.topbar [aria-label="Undo"]:not(:disabled)' }], changes: (project) => project.passages?.length ?? 0 },
    ],
  },
  {
    id: "find",
    group: "Write",
    title: "Find and replace",
    find: "search change word everywhere ctrl f",
    asks: [
      { goal: "Open Find in book", lights: [{ at: '.topbar [aria-label="Find in book"]' }], sees: { at: ".find-bar" } },
      { goal: "Look for a word, and press Replace", say: "Undo takes back every replacement at once.", view: "manuscript", lights: [theirs('.find-bar [aria-label="Find in book"]:placeholder-shown'), { at: ".find-bar .replace-toggle:not(.on)" }, { at: '.topbar [aria-label="Find in book"]' }], sees: { at: ".find-bar .replace-toggle.on" } },
    ],
  },
  {
    id: "placeholders",
    group: "Write",
    title: "Placeholders",
    find: "derf tk gap missing fill in later",
    asks: [{ goal: "Mark a gap to fill later", say: "It leaves [DERF] on the page, which Find can take you back to.", view: "manuscript", lights: [...toolbar("[DERF] placeholder"), ...page], changes: (_, texts) => Object.values(texts).join("").split("[DERF]").length }],
  },
  {
    id: "thesaurus",
    group: "Write",
    title: "Thesaurus",
    find: "synonym another word shift f7",
    needs: WRITTEN,
    asks: [{ goal: "Select a word, and look it up", say: "Press a synonym to swap it in.", view: "manuscript", lights: [...toolbar("Thesaurus"), ...page], sees: { at: ".thesaurus-card" } }],
  },
  {
    id: "footnotes",
    group: "Write",
    title: "Footnotes",
    find: "note bottom of page citation",
    asks: [{ goal: "Add a footnote", say: "It goes where the cursor is, and prints at the foot of the page.", view: "manuscript", lights: [...toolbar("Footnote"), ...page], changes: (_, texts) => Object.values(texts).map((text) => notesIn(text).length) }],
  },
  {
    id: "pageart",
    group: "Write",
    title: "Pictures in chapters",
    find: "image illustration photo insert drawing",
    asks: [{ goal: "Put a picture on the page", say: "Press it afterward to resize it or move it to one side.", view: "manuscript", lights: [{ at: '.editor-toolbar [aria-label="Picture"]', theirs: true }, { at: '[aria-label="Show the formatting bar"]' }, ...page], changes: (_, texts) => picturesIn(Object.values(texts)).length }],
  },
  {
    id: "boxes",
    group: "Write",
    title: "Messages, letters, and boxes",
    find: "text message bubble chat phone letter system litrpg stat",
    asks: [{ goal: "Put a message or box in", say: "For text messages, letters, and system boxes.", view: "manuscript", lights: [{ at: ".box-menu .box-arts button" }, ...toolbar("Bubbles and boxes"), ...page], changes: (_, texts) => Object.values(texts).join("") }],
  },
  {
    id: "goals",
    group: "Write",
    title: "Goals and milestones",
    find: "daily word count target streak deadline",
    asks: [
      { goal: "Open Goals, in Tools", lights: tool("Goals"), sees: { at: ".goals-dialog" } },
      { goal: "Set a daily goal", say: "You set it once, and each book counts its own words toward it.", typed: true, lights: [theirs(".goals-dialog .front-field input"), ...tool("Goals")], sees: { at: ".goals-dialog .front-field:first-of-type input:not(:placeholder-shown)" } },
      { goal: "Add a milestone", say: "A point to reach by a date, such as the end of act one.", typed: true, lights: [{ at: ".goals-dialog button", says: "Add a milestone" }, ...tool("Goals")], changes: (project) => project.goals?.milestones },
    ],
  },
  {
    id: "sprints",
    group: "Write",
    title: "Sprints",
    find: "timer pomodoro race focus minutes",
    asks: [{ goal: "Start a sprint", say: "Pick a length, and write until the time is up. You can stop it early.", lights: [{ at: ".sprint-dialog .primary" }, ...tool("Sprints")], sees: { at: ".sprint-pill-clock" } }],
  },
  {
    id: "mood",
    group: "Write",
    title: "Mood Log",
    find: "diary feeling journal day",
    asks: [{ goal: "Open the Mood Log", say: "One entry a day, on how the writing felt. It never goes out with a book.", lights: tool("Mood Log"), sees: { at: ".mood-dialog" } }],
  },
  {
    id: "look",
    group: "Write",
    title: "Paper and typeface",
    find: "font size color theme dark page spacing",
    asks: [{ goal: "Change the paper or the typeface", say: "This is how the book looks. Desk is how the app looks.", lights: [theirs(".settings-dialog .swatches, .settings-dialog [aria-label='Text typeface']"), ...settings("page")], changes: (project) => project.theme }],
  },
  {
    id: "vim",
    group: "Write",
    title: "Vim keys",
    find: "keyboard modal hjkl markdown editor",
    asks: [{ goal: "Turn on Vim keys, in Desk", say: "Esc moves, and i writes. Press ? for the rest. The same switch turns them off.", view: "manuscript", lights: [{ at: ".settings-dialog .toggle-line:not(:has(input:checked))", says: "Vim keys" }, ...settings("desk")], sees: { at: ".vim-badge" } }],
  },
  {
    id: "scribe",
    group: "Write",
    title: "Scribe",
    find: "handwriting missive photo notebook paper transcribe",
    asks: [
      { goal: "Open Scribe, in Tools", say: "It turns missives, photos of your handwriting, into text. Nothing leaves your computer.", lights: scribe(), sees: { at: ".modal.scribe" } },
      { goal: "Add a photo or PDF", say: "Crop it, and press Add missive. Apprentice, on your phone, can send them, too.", lights: scribe(theirs(".scribe .dialog-actions"), theirs(".scribe-add")), sees: { at: ".scribe-page-card, .scribe-desk" } },
      { goal: "Open it, and read the missive", say: "This needs the installed app. The reader is downloaded once.", lights: scribe(theirs(".scribe-words"), theirs(".scribe-page-card")), sees: { at: '.scribe-words [aria-label="Words"]' } },
      { goal: "Correct the words, and save them", say: "They can go to the Scratchpad, Loose Pages, Chapters, or the Outline.", lights: scribe(theirs(".scribe-words .dialog-actions"), theirs(".scribe-page-card")), changes: (project) => [project.pad, project.chapters.length] },
    ],
  },
  {
    id: "apprentice",
    group: "Write",
    title: "Apprentice",
    find: "phone mobile sync android send receive pair",
    asks: [{ goal: "Open Apprentice, in the top bar", say: "It’s the phone app. Pair it here, then send books back and forth.", lights: [{ at: '.topbar [aria-label="Apprentice"]' }], sees: { at: ".phone-dialog" } }],
  },
  {
    id: "importing",
    group: "Write",
    title: "Import your writing",
    find: "docx word markdown rtf txt open bring in existing",
    asks: [{ goal: "Import a file", say: "Word, Markdown, rich text, and plain text all work. It’s added to this book, and your file isn’t touched.", typed: true, lights: [theirs(".modal .choices button"), theirs('[data-tour="import"]')], changes: (project) => project.chapters.length }],
  },
  {
    id: "screenplays",
    group: "Write",
    title: "Screenplays",
    find: "script film movie fountain final draft adapt dialogue",
    home: true,
    asks: [
      { goal: "Turn to Screenplays", say: "They have a page of their own.", lights: [{ at: ".home-switch button:not([aria-selected='true'])", says: "Screenplays" }], sees: { at: '.home-switch[data-page="screenplays"]' } },
      { goal: "Start a new screenplay", say: "Below are ways to import a script or adapt one of your novels.", lights: [theirs(".script-tile.new form"), { at: ".script-tile.new button" }], sees: { at: ".script-desk" } },
    ],
  },

  /* ---------- Edit ---------- */
  {
    id: "linenotes",
    group: "Edit",
    title: "Line notes",
    find: "proofread underline suggestions grammar repeated dismiss",
    needs: WRITTEN,
    asks: [
      { goal: "Open Line notes, in Insights", say: "Every underline in the manuscript, in one list.", view: "analysis", lights: [{ at: '[data-tab-group="Line notes"]' }], sees: { at: '[data-tab-group="Line notes"].active' } },
      { goal: "Dismiss one you don’t agree with", say: "It won’t be marked again. Press a note to go to it.", view: "analysis", lights: [{ at: ".finding-row .dismiss" }, { at: '[data-tab-group="Line notes"]' }], changes: (project) => project.dismissedNotes?.length ?? 0 },
    ],
  },
  insight("wordchoice", "Word choice", "overused repeated words unique vocabulary", ["Prose", "words"], "Open Word choice, in Prose", "The words you lean on, beside how often published novels use them.", show(["Prose", "words"])),
  insight("filters", "Filter words", "saw felt heard noticed distance deep pov", ["Prose", "filters"], "Open Filter words, in Prose", "“She saw” and “he felt” put someone between the reader and the scene.", show(["Prose", "filters"])),
  insight("style", "Style", "adverbs passive voice weak verbs", ["Prose", "style"], "Open Style, in Prose", "Adverbs, passive voice, and other habits. Not all of them need fixing.", show(["Prose", "style"])),
  insight("rhythm", "Rhythm and dialogue", "sentence length variety said tags", ["Prose", "rhythm"], "Open Rhythm & dialogue, in Prose", "How long your sentences run, and how much of the book is talk."),
  insight("shape", "Structure and tags", "chapter length longest shortest pacing", ["Story", "structure"], "Open Structure & tags, in Story", "Chapter lengths side by side. Press a bar to read about that chapter."),
  insight("cast", "POV and cast", "point of view balance who scenes together", ["Story", "balance"], "Open POV & cast, in Story", "Who carries the book, and who shares scenes. It reads your scene details."),
  insight("voices", "Voices", "dialogue compare characters talk speech", ["Story", "dialogue"], "Open Voices, in Story", "Whether your characters sound different from each other."),
  insight("checklist", "Structural checklist", "revision developmental edit filler theme", ["Story", "continuity"], "Open Continuity, in Story", "The checklist is at the bottom.", {
    goal: "Note one thing to fix",
    view: "analysis",
    tab: ["Story", "continuity"],
    typed: true,
    lights: [theirs('textarea[aria-label$="what to fix"]')],
    changes: (project) => project.structure,
  }),
  insight("continuity", "Continuity", "contradiction two places at once plot hole dates check", ["Story", "continuity"], "Open Continuity, in Story", "Contradictions in your plan, and setups with no payoff. It goes by your scene details."),
  {
    id: "rename",
    group: "Edit",
    title: "Rename",
    find: "change name everywhere character replace",
    needs: PEOPLE,
    asks: [{ goal: "Rename someone everywhere", say: "It’s in the ⋯ on their page. Undo puts the old name back.", view: "bible", tab: ["Characters", "characters"], typed: true, lights: [theirs('.rename-dialog [data-tour="new-name"]'), { at: '[data-tour="rename-everywhere"]' }, { at: '.bible-entry-head [aria-label="More"]' }, { at: ".bible-list-item" }], changes: (project) => bible(project).entries.map((entry) => entry.name) }],
  },
  {
    id: "snapshots",
    group: "Edit",
    title: "Snapshots",
    find: "save copy restore old version history undo get words back",
    needs: WRITTEN,
    asks: [
      { goal: "Open Snapshots, in Revisions", say: "A snapshot is a copy of the chapter you’re in.", view: "manuscript", lights: [{ at: '[data-tour="revisions-snapshots"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], sees: { at: ".snapshot-new" } },
      { goal: "Save one", say: "Take one before a big change.", view: "manuscript", lights: [{ at: ".snapshot-new .primary:not(:disabled)" }], sees: { at: '.snapshots-dialog ul[aria-label="Snapshots"] li' } },
      { goal: "Change a line on the page", say: "Anything you like. The snapshot has the old words.", view: "manuscript", typed: true, lights: page, changes: (_, texts) => texts },
      { goal: "Restore the snapshot", say: "The words there now are saved as a snapshot first.", view: "manuscript", lights: [{ at: '.snapshots-dialog [data-tour="restore"]:not(:disabled)' }, { at: '.snapshots-dialog ul[aria-label="Snapshots"] .snapshot-pick' }, { at: '[data-tour="revisions-snapshots"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], sees: { at: ".toast", says: "Restored" } },
    ],
  },
  {
    id: "versions",
    group: "Edit",
    title: "Versions",
    find: "alternate draft swap another way rewrite scene compare",
    needs: WRITTEN,
    asks: [
      { goal: "Open Versions, in Revisions", say: "For trying a scene or chapter another way, and keeping both.", view: "manuscript", lights: [{ at: '[data-tour="revisions-versions"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], sees: { at: ".versions-tools" } },
      { goal: "Make a new version", say: "It starts as a copy of the page. Write in it there.", view: "manuscript", lights: [{ at: ".versions-tools .primary" }], changes: (project) => project.versions?.length ?? 0 },
      { goal: "Put another version on the page", say: "The words there now are kept as a version, so you can swap back.", view: "manuscript", lights: [{ at: '[data-tour="put-on-page"]' }, { at: '.snapshots-dialog ul[aria-label="Versions"] .snapshot-pick[aria-pressed="false"]' }, { at: '[data-tour="revisions-versions"]:not(:disabled)' }, { at: '[data-tour="menu-revisions"]' }, tools], changes: (project) => project.versions?.filter((version) => version.onPage).map((version) => version.id) },
    ],
  },
  {
    id: "split",
    group: "Edit",
    title: "Split and merge",
    find: "divide join combine chapters two",
    needs: WRITTEN,
    asks: [
      { goal: "Split a chapter in two", say: "It’s in the ⋯ beside the chapter’s name.", view: "manuscript", lights: [{ at: ".split-dialog .primary:not(:disabled)" }, { at: '[data-tour="split-scenes"]' }, { at: ".split-dialog .split-here:not(.on)" }, { at: '[data-tour="chapter-split"]' }, { at: ".chapter-link.active .chapter-more" }], changes: (project) => manuscriptOrder(project).length },
      { goal: "Merge them again", say: "Merge chapters is in the same ⋯. Undo works, too.", view: "manuscript", lights: [{ at: ".stack-dialog:not(.split-dialog) .primary:not(:disabled)" }, { at: '[data-tour="chapter-merge"]' }, { at: ".chapter-link.active .chapter-more" }], changes: (project) => manuscriptOrder(project).length },
    ],
  },
  {
    id: "review",
    group: "Edit",
    title: "Bring in a review",
    find: "word comments tracked changes editor beta reader critique feedback",
    needs: WRITTEN,
    asks: [{ goal: "Choose the file you got back", say: "A Word file you exported, with someone’s comments or changes. Each one comes in for you to keep or put back.", lights: revisions("Bring in a review").map((light, index) => (index ? light : { ...light, theirs: true as const })), changes: (project, texts) => [project.scratch, project.revision, texts] }],
  },
  {
    id: "passes",
    group: "Edit",
    title: "Revision passes",
    find: "track changes color mark keep reject",
    needs: WRITTEN,
    asks: [
      { goal: "Start a pass, in Revisions", say: "Everything you change is colored until you settle it.", lights: [{ at: ".pass-ideas button" }, ...revisions("Revision passes")], sees: { at: ".revision-bar .pass-chip" } },
      { goal: "Change a few words", say: "The bar at the top goes from change to change, to keep each or put it back.", view: "manuscript", typed: true, lights: page, changes: (_, texts) => Object.values(texts).join("\n") },
    ],
  },
  {
    id: "readaloud",
    group: "Edit",
    title: "Read Aloud",
    find: "listen voice text to speech hear",
    needs: WRITTEN,
    asks: [{ goal: "Open Read Aloud, in Tools", say: "It starts at the cursor. The natural voices are a download, and the computer’s own need none.", view: "manuscript", lights: tool("Read Aloud"), sees: { at: ".reader" } }],
  },
  {
    id: "tableread",
    group: "Edit",
    title: "Table Read",
    find: "voices characters cast act out audio play",
    needs: WRITTEN,
    asks: [
      { goal: "Choose voices, in MP3 Audiobook", say: "Read Aloud’s settings have it, too. The voices are a 340 MB download, once.", view: "manuscript", lights: [{ at: ".audio-modal button", says: "Choose voices" }, ...exporting("MP3 Audiobook")], sees: { at: ".modal.table-read" } },
      { goal: "Give a character a voice", say: "Who says what, below, is where to correct a line.", lights: [{ at: ".table-read-head button", says: "Cast everyone" }, theirs(".table-read-voices")], changes: (project) => project.tableRead },
    ],
  },
  {
    id: "backups",
    group: "Edit",
    title: "Backups",
    find: "restore lost recover yesterday old copy save",
    asks: [{ goal: "Open Backups, in Revisions", say: "Books are backed up by themselves. A backup opens as a copy, or replaces the book.", lights: revisions("Backups"), sees: { at: ".modal-back h2", says: "Backups" } }],
  },
  {
    id: "history",
    group: "Edit",
    title: "Writing history",
    find: "words by day log progress streak chart",
    asks: [{ goal: "Open Writing history, in Revisions", lights: revisions("Writing history"), sees: { at: '[data-tab-group="History"].active' } }],
  },

  /* ---------- Publish ---------- */
  {
    id: "pages",
    group: "Publish",
    title: "Front and back pages",
    find: "dedication copyright contents about the author almanac isbn",
    asks: [{ goal: "Add a page, such as a dedication", say: "Front Pages and Back Pages are in the sidebar.", lights: [{ at: ".front-section .front-add" }, { at: '.front-section .cut-head[aria-expanded="false"]' }], changes: (project) => [project.front, project.back] }],
  },
  {
    id: "ornaments",
    group: "Publish",
    title: "Ornaments and drop caps",
    find: "decorate chapter heading scene break flourish initial letter design",
    asks: [{ goal: "Choose an ornament or drop cap", say: "Settings has both. They print, and they show on the page.", lights: [{ at: ".settings-dialog .ornament-tile:not(.on, .add)" }, ...settings("ornaments")], changes: (project, texts) => marksOf(project, texts).look }],
  },
  {
    id: "cover",
    group: "Publish",
    title: "Ebook cover",
    find: "front picture crop kindle art jacket",
    asks: [{ goal: "Add a cover picture", say: "You need a picture of your own. It can be cropped here.", lights: [{ at: ".cover-dialog .primary:not(:disabled)" }, theirs(".cover-dialog"), { at: '[data-tour="add-cover"]' }, ...settings("book")], sees: { at: ".book-cover-row .has-picture" } }],
  },
  {
    id: "word",
    group: "Publish",
    title: "Word document",
    find: "export docx agent editor submission manuscript format",
    asks: [{ goal: "Open Word Document, in Export", say: "Standard Manuscript Format is what agents and editors ask for.", view: "manuscript", lights: exporting("Word Document"), sees: { at: ".modal h2", says: "Word Document" } }],
  },
  {
    id: "epub",
    group: "Publish",
    title: "Ebook",
    find: "export epub kindle kdp kobo",
    asks: [{ goal: "Open EPUB E-Book, in Export", say: "What you fill in here is what stores and readers show.", view: "manuscript", lights: exporting("EPUB E-Book"), sees: { at: ".modal h2", says: "EPUB E-Book" } }],
  },
  {
    id: "chapters",
    group: "Publish",
    title: "Export chapters",
    find: "one chapter sample markdown pdf some",
    asks: [{ goal: "Open Chapters, in Export", say: "For a sample, a critique partner, or one act.", view: "manuscript", lights: exporting("Chapters"), sees: { at: ".modal h2", says: "Export chapters" } }],
  },
  {
    id: "paperback",
    group: "Publish",
    title: "Paperback",
    find: "print kdp trim size spine cover wrap",
    asks: [
      { goal: "Open Book Preview, in Tools", view: "manuscript", lights: tool("Book Preview"), sees: { at: ".print-back" } },
      { goal: "Look at the cover", say: "The spine is as wide as the pages make it.", view: "manuscript", lights: [{ at: ".print-back .segmented button:not(.on)", says: "Cover" }, ...tool("Book Preview")], sees: { at: ".print-back .segmented button.on", says: "Cover" } },
    ],
  },
  {
    id: "audiobook",
    group: "Publish",
    title: "Audiobook",
    find: "mp3 listen export voice narrate",
    asks: [{ goal: "Open MP3 Audiobook, in Export", say: "Good for listening to a draft away from the desk.", view: "manuscript", lights: exporting("MP3 Audiobook"), sees: { at: ".modal h2", says: "MP3 audiobook" } }],
  },
  {
    id: "serial",
    group: "Publish",
    title: "Web Serial",
    find: "royal road wattpad substack post schedule chapter",
    asks: [{ goal: "Open Web Serial, in Tools", say: "Set the days you post, and copy each chapter when it’s due.", view: "manuscript", lights: tool("Web Serial"), sees: { at: ".modal.serial" } }],
  },
  {
    id: "omnibus",
    group: "Publish",
    title: "Omnibus",
    find: "box set bundle collection one volume combine books",
    home: true,
    asks: [shelved, { goal: "Right-click the shelf: Make an omnibus", say: "It makes one new book from all of them. The originals stay as they are.", lights: [{ at: ".popover-menu button", says: "Make an omnibus" }, theirs("[data-shelf] .shelf-row-head")], sees: { at: ".omnibus-dialog" } }],
  },
];

export const LESSON_GROUPS: LessonGroup[] = ["Plan", "Write", "Edit", "Publish"];
export const lessonById = (id: string): Lesson | undefined => LESSONS.find((lesson) => lesson.id === id);
/** The lessons that begin on a page of the app. Exporting isn't about the page. */
export const lessonsFor = (view: string): Lesson[] => LESSONS.filter((lesson) => lesson.asks[0].view === view && lesson.group !== "Publish");
/** What each part of the tutorial leaves the reader with. */
export const SUGGESTED: Record<Part, string[]> = { create: ["plotlines", "scribe", "goals"], polish: ["versions", "readaloud", "series"] };
/** The one after it in its group. */
export function lessonAfter(id: string): Lesson | undefined {
  const lesson = lessonById(id);
  const next = LESSONS[LESSONS.findIndex((item) => item.id === id) + 1];
  // Going on never closes the book.
  return next?.group === lesson?.group && next?.home === lesson?.home ? next : undefined;
}

const GARDEN = new Set<string>(["brainstorm", "plotgrid", "plotlines", "storygraph", "timeline"]);
/** What to light for a step: its own things on its page, or else the way there. */
export function lightsOf(ask: Ask, view: string): Light[] {
  const back: Light[] = [{ at: ".minimal-exit" }, { at: '[aria-label="Show the sidebar"]' }];
  if (ask.view && ask.view !== view) return [{ at: `[data-nav="${ask.view}"]` }, ...(GARDEN.has(ask.view) ? [{ at: '[data-nav="garden"]' }] : []), ...back];
  const [group, tab] = ask.tab ?? [];
  return [...(tab ? [{ at: `[data-tab="${tab}"]:not(.active)` }, { at: `[data-tab-group="${group}"]:not(.active)` }] : []), ...(ask.lights ?? []), ...back];
}

/** What a step watches, to tell whether it has changed. */
export const watched = (ask: Ask, project: Project, texts: Record<string, string>): string => JSON.stringify(ask.changes?.(project, texts)) ?? "";

/** Only chapters in the book count as its writing. */
export const pagesOf = (project: Project, texts: Record<string, string>): Record<string, string> => Object.fromEntries(manuscriptOrder(project).map((id) => [id, texts[id] ?? ""]));
