import { t } from "../i18n";
import type { BoxArt } from "./boxArt";
import type { Clash } from "./clashes";
import type { ScriptInfo } from "./screenplay";
import type { Revision } from "./revisions";
import type { Version } from "./versions";
import type { TableRead } from "./speakers";
import type { Serial } from "./serial";
import type { Submission } from "./submission";
import type { EbookInfo } from "./ebook";
import type { Structure } from "./structures";
import type { SprintRecord } from "./sprints";
import type { PageStyle } from "./pageStyle";
import type { PaperbackCover } from "./paperback";
import type { PageHeaders, SheetSize, TrimSize } from "./exportPrint";
import type { KdpPaper } from "./kdpCover";
import type { Plotting } from "./plotting";
import type { Setup } from "./setups";
import type { StoryGraph } from "./storyGraph";
import type { StoryBible } from "./bible";
import type { AlmanacChoices } from "./almanac";
export const PROJECT_FILE = "project.json";
export const CHAPTERS_DIR = "chapters";
export const ASSETS_DIR = "assets";
export const BLUEPENCIL_FILE = "bluepencil.toml";

export type ChromeTheme = "dark" | "light";
export type PaperPreset = "white" | "cream" | "sepia" | "silver" | "gray" | "charcoal" | "midnight" | "espresso" | "graphite" | "black" | "custom";
export type Accent = "amber" | "blue" | "green" | "rose";

export type ThemeSettings = {
  /** Older books kept the desk look here; it now lives in the app (see state/appearance). */
  chrome: ChromeTheme;
  accent: Accent;
  paper: PaperPreset;
  paperHex: string;
  /** Typeface, spacing, paragraphs and drop caps for this book. */
  page?: Partial<PageStyle>;
};

export type Beat = {
  id: string;
  text: string;
  /**
   * Show this beat in its scene of the chapter, as a guide, while that scene
   * has no words yet. Turned off by itself once the writer writes there; the
   * beat stays in the outline. (Each beat is one scene; see model/beats.)
   */
  show?: boolean;
  /** Who, where, when and how far along (see model/scenes). */
  scene?: SceneDetails;
};

export type SceneStatus = "idea" | "draft" | "revised" | "done";

/** People and places are ids of Story Bible entries. */
export type SceneDetails = {
  pov?: string;
  place?: string;
  /** Who is there. */
  cast?: string[];
  /** When it happens in the story, in the writer's own words. */
  when?: string;
  /** Why it is out of the story's order, such as a flashback (see model/timeLabels). */
  label?: string;
  status?: SceneStatus;
  /** Plotlines this scene is on. With none of its own, it is on its chapter's. */
  lines?: string[];
  /** Who leaves the story for good here: a death, or a last goodbye. */
  leaves?: string[];
  /** What the scene does to the reader or the story (see SCENE_MARKS in model/scenes). */
  marks?: SceneMark[];
  /** With dramatic irony: what the reader knows and someone in the scene doesn't. */
  irony?: string;
  /** How it follows from the scene before it. */
  link?: SceneLink;
};

export type SceneMark = "irony" | "reversal";
export type SceneLink = "but" | "so" | "then";

export type Chapter = {
  id: string;
  title: string;
  filename: string;
  colorTagId: string | null;
  synopsis: string;
  beats: Beat[];
  /** Printed under the title. */
  subtitle?: string;
  /** A quotation before the first words, and who or what it is from. */
  epigraph?: { quote: string; source: string };
  /** Left out of the contents, as an interlude may be. */
  omitFromContents?: true;
};

export type Act = {
  id: string;
  title: string;
  chapterIds: string[];
};

export type ColorTag = {
  id: string;
  name: string;
  hex: string;
};

export type BoardNodeKind = "major" | "sub" | "image";

export type BoardNode = {
  id: string;
  kind: BoardNodeKind;
  label: string;
  text: string;
  tagIds: string[];
  x: number;
  y: number;
  image?: string;
  color?: string;
  w?: number;
  h?: number;
  /** Drawn larger or smaller than usual, to show what matters. */
  scale?: number;
};

/** Bubbles held together under a name, with an outline drawn around them. */
export type BoardGroup = { id: string; name: string; color: string; nodeIds: string[] };

export type BoardLink = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  bend?: { x: number; y: number };
};

export type Board = {
  id: string;
  name: string;
  /** There is one kind now. It stays in the file because older copies of the app need it (see parseBoards for the other). */
  kind: "brainstorm";
  nodes: BoardNode[];
  links?: BoardLink[];
  bends?: Record<string, { x: number; y: number }>;
  groups?: BoardGroup[];
};

export type FrontPageKind = "copyright" | "dedication" | "contents" | "maps";

export type CopyrightPage = {
  /** Taken out of the book, wording kept in case it comes back. */
  hidden?: boolean;
  author: string;
  year: string;
  publisher: string;
  edition: string;
  isbn: string;
  /** Free lines such as "Cover design by ...". */
  credits: string;
  /** Include the "work of fiction" paragraph. */
  fiction: boolean;
  /** Include the "no AI training" paragraph. */
  noAI: boolean;
  /** Set once the writer edits the wording directly; replaces the stock text. */
  text?: string;
  /** The publisher's logo, printed under the text. It stays when the wording is changed by hand. */
  logo?: PublisherLogo;
};

export type LogoSize = "small" | "medium" | "large";

/** A logo picture kept in the book's assets folder, as a PNG with its white background taken away. */
export type PublisherLogo = {
  /** Path inside the book's folder, such as "assets/1a2b….png". */
  file: string;
  /** The picture's size in dots, for its shape. */
  w: number;
  h: number;
  size: LogoSize;
  name: string;
};

export type DedicationPage = { hidden?: boolean; text: string };

/** A contents page built from the outline: act titles as sections, then the chapters in each. */
export type ContentsPage = { hidden?: boolean; heading?: string };

/** The Story Bible's maps, each on a page of its own (see model/maps). */
export type MapsPage = { hidden?: boolean; /** The family tree is with them (see model/familyTree). */ tree?: true };

/** Pages after the last chapter (see model/backPages). */
export type BackPageKind = "family" | "almanac" | "glossary" | "lexicon" | "about" | "website" | "works";

export type BackPage = {
  /** Taken out of the book, wording kept in case it comes back. */
  hidden?: boolean;
  /** Set once the writer changes the heading; replaces the stock one. */
  heading?: string;
  text: string;
  /** The web address, on the website page. */
  url?: string;
  /** How to say each name, after it: on the glossary, the almanac and the dictionary. */
  say?: boolean;
  /** The dictionary only: leaves out other forms and where words come from. */
  brief?: boolean;
  /** What goes in the Almanac (see model/almanac). */
  almanac?: AlmanacChoices;
};

/** A headpiece, tailpiece or scene break the writer added. Its picture is in the book's assets folder. */
export type OwnPiece = {
  id: string;
  name: string;
  use: "head" | "tail" | "scene";
  w: number;
  h: number;
  file: string;
  /** Printed in the ornament color, like the built-in ones, instead of its own colors. */
  tint: boolean;
};

/** Drop cap letters the writer added, made into a font in the book's assets folder. */
export type OwnFont = {
  id: string;
  name: string;
  file: string;
  /** Each letter's height above and depth below the baseline, and any reach to the left, in fractions of the font size. */
  letters: Record<string, number[]>;
  /** The capitals it has no drawing for. */
  missing: string;
};

export type FaceStyle = "regular" | "italic" | "bold" | "bold-italic";
/** One style of a typeface the writer added for the book's text, kept just as it came in the book's assets folder. Files with the same name make one typeface. */
export type OwnFace = {
  id: string;
  /** The typeface's name, as its own file gives it. */
  name: string;
  style: FaceStyle;
  file: string;
  /** One file that holds every weight. */
  varies?: boolean;
  /** Its maker doesn't allow it inside other files, so e-books and Word files go without it. */
  sealed?: boolean;
};

/** A message design the writer drew, kept as a PNG in the book's assets folder (see model/ownBoxes). Sides are top, right, bottom, left. */
export type OwnBox = {
  id: string;
  name: string;
  file: string;
  w: number;
  h: number;
  /** The dots from each edge that keep their shape. What is between them stretches. */
  cut: [number, number, number, number];
  /** The dots from each edge to the words. */
  frame: [number, number, number, number];
  /** How tall the whole picture is, in lines of words, before it stretches. */
  size: number;
  /** Drawn in the color of the words, instead of its own colors. */
  tint: boolean;
  /** Mirrored for a response. */
  flip: boolean;
};

/** Any page of the book that is not a chapter. */
export type BookPageKind = FrontPageKind | BackPageKind;

/** The parts of the desk that keep their own notes. Notes without one belong to the manuscript. */
export type NotePage = "outline" | "brainstorm" | "analysis" | "plotgrid" | "timeline" | "storygraph" | "plotlines" | "bible" | "research";

/** The place in the manuscript a note belongs to (see model/notePins). */
export type NotePin = {
  chapterId: string;
  /** Which paragraph, counting from 0. */
  block: number;
  /** Where in the paragraph's plain text, and how much of it. */
  at: number;
  length: number;
  /** The words there, to show in the note and to find the place again. */
  quote: string;
};

/** A note in the sidebar, typed or dictated. Never part of the manuscript. */
export type ScratchNote = { id: string; text: string; createdAt: number; color?: string; pin?: NotePin; page?: NotePage };

/** Words cut from a chapter and kept. Never part of the manuscript until they are put back. */
export type Passage = {
  id: string;
  /** Markdown, one block to a paragraph. */
  text: string;
  /** Spaces that were cut along with it, before and after. */
  pad: [string, string];
  /** Whether it began and ended in the middle of a paragraph. */
  open: [boolean, boolean];
  /** A space was put in to keep the sentences on either side apart. */
  joined: boolean;
  /** It was the end of its chapter, so it goes after the paragraph it is pinned to. */
  after?: boolean;
  createdAt: number;
  /** The title of its chapter at the time. */
  from: string;
  /** Where it goes back. Moves with the text around it, like a note's. */
  pin: NotePin;
};

/** Where the book has a turning point: a chapter, or one of its scenes by its beat. */
export type TurnPin = { chapterId: string; beatId?: string };

export type Project = {
  version: 1;
  title: string;
  chapters: Chapter[];
  acts: Act[];
  colorTags: ColorTag[];
  boards: Board[];
  theme: ThemeSettings;
  /**
   * Chapters set aside as "Cut Content", in order. They stay in the project
   * (saved under chapters/cut/) but are not part of the manuscript: no acts,
   * exports, word counts or Insights.
   */
  cut?: string[];
  /** Those of `cut` that are loose pages: writing with no place in the book yet, such as an old page of the scratchpad or one from Scribe. */
  loose?: string[];
  /** Passages cut out of chapters, newest first (see model/passages). */
  passages?: Passage[];
  /** Revision passes, and what each chapter said before them (see model/revisions). */
  revision?: Revision;
  /** Other versions of scenes and chapters, to put on the page in place of the one there (see model/versions). */
  versions?: Version[];
  /** The scratchpad: loose writing kept with the book, never part of it. */
  pad?: string;
  /** Keep "Chapter 12" titles counted in order. Unset until the writer chooses (see model/chapterNumbers). */
  autoNumber?: boolean;
  /** Pages before chapter one (see model/frontPages). */
  front?: { copyright?: CopyrightPage; dedication?: DedicationPage; contents?: ContentsPage; maps?: MapsPage };
  /** Word goals and the daily tally for this book (see model/goals). */
  goals?: import("./goals").BookGoals;
  /** Writing sprints finished in this book, oldest first (see model/sprints). */
  sprints?: SprintRecord[];
  /**
   * Printed page numbering. Page 1 starts on chapter 1 unless the writer chooses the prologue.
   * In an omnibus, later prologues carry on the roman numerals unless set to the book's page numbers.
   */
  print?: { pageOne?: "chapter1" | "prologue"; laterPrologues?: "carry" | "pages"; /** The paperback's size and paper, which its spine is measured from. */ trim?: TrimSize; paper?: KdpPaper; /** The paperback's page headers; the chapter's title when not set. */ headers?: PageHeaders; /** The page size of the Regular PDF; Letter when not set. */ sheet?: SheetSize };
  /** Off, the ebook cover is left out of the Word, EPUB, PDF and MP3 exports. */
  coverInExports?: boolean;
  /** The paperback's whole cover: back, spine and front (see model/paperback). */
  paperback?: PaperbackCover;
  /** Pages after the last chapter (see model/backPages). */
  back?: Partial<Record<BackPageKind, BackPage>>;
  /** Ornaments, drop caps, and message designs of the writer's own that this book uses (see state/ownArt). */
  own?: { pieces?: OwnPiece[]; fonts?: OwnFont[]; faces?: OwnFace[]; boxes?: OwnBox[]; /** The message designs drawn with AI that its words use. */ art?: BoxArt[] };
  /** When the book was created (milliseconds since the epoch). Older books may not have it. */
  createdAt?: number;
  /** The notes sidebar, newest note first. */
  scratch?: ScratchNote[];
  /** How names are said when the book is read aloud: the word, and a spelling that sounds right. */
  sayings?: { word: string; as: string }[];
  /** Words the spelling and grammar checks should take as right in this book. */
  dictionary?: string[];
  /** Set when this is a screenplay: its one chapter holds the script, as Fountain (see model/screenplay). */
  kind?: "screenplay";
  script?: ScriptInfo;
  /** A voice for each character when the book is read aloud (see model/speakers). */
  tableRead?: TableRead;
  /** Posting the book online, a chapter at a time (see model/serial). */
  serial?: Serial;
  /** The title page and header of a Standard Manuscript Format file, where the writer changed them. */
  submission?: Partial<Submission>;
  /** What an EPUB says about the book (see model/ebook). */
  ebook?: EbookInfo;
  /** The quotation marks smart punctuation types and exports print (see model/bookLanguage). Unset, they are left as typed. */
  quotes?: import("./bookLanguage").QuoteStyle;
  /** Line notes the writer dismissed, by noteKey(). */
  dismissedNotes?: string[];
  /**
   * "Worth a look" suggestions the writer dismissed for this book, by key.
   * Only hidden here: the checks themselves still run for every book.
   */
  dismissedCallouts?: string[];
  /** Genre the chapter-length chart compares with (an id from the Gutenberg baselines). */
  analysisGenre?: string;
  /** The story structure whose turning points are drawn on the charts (see model/pacing). */
  pacing?: string;
  /** The writer's own structure, when `pacing` is one, so the book has it wherever it goes. */
  ownStructure?: Structure;
  /** Turning points put on a chapter or scene by hand: by structure, then by the turning point's name. */
  turnPins?: Record<string, Record<string, TurnPin>>;
  /** The structural revision checklist: what is ticked and noted (see model/structuralPass). */
  structure?: Partial<Record<"filler" | "repeats" | "links" | "themes", { done?: boolean; note?: string }>>;
  /** The board that opens first, under `brainstorm`. */
  defaultBoardIds?: { brainstorm?: string };
  /** The story's own months, weeks and eras (see model/calendar). */
  calendar?: import("./calendar").StoryCalendar;
  /** Files, saved pages and links gathered for the book (see model/research). */
  research?: import("./research").ResearchItem[];
  /** The Plot Grid, Plotlines and the Timeline in the Idea Garden (see model/plotting). */
  plotting?: Plotting;
  /** Things planted in one scene and paid off in another (see model/setups). */
  setups?: Setup[];
  /** Idea Garden > Story Graph: scenes and chapters rated good or bad (see model/storyGraph). */
  storyGraph?: StoryGraph;
  /** The Story Bible: overview, themes, characters and the world (see model/bible). */
  bible?: StoryBible;
  /** Paragraphs changed both here and on the phone, waiting for a choice (see model/clashes). */
  clashes?: Clash[];
  /**
   * For books that travel to the phone app (see model/phone): each chapter as
   * it was when the phone opened it, and as the phone last had it when its
   * work was brought in. `desk` is the desktop that `base` came from, and
   * `others` is how the phone last had the book from any other desktop.
   */
  phone?: { base?: PhoneMarks; brought?: PhoneMarks; desk?: string; others?: Record<string, PhoneMarks> };
};

/** A fingerprint of a chapter's words, and its title. */
export type PhoneMark = {
  text: string;
  title: string;
  /** The words themselves, where a later version has to be set against them: a scratchpad page as it was put in, or a chapter as both last had it. */
  words?: string;
  /** What the phone had last sent of a chapter when it got this copy, so it is known which came later. */
  after?: string;
};
export type PhoneMarks = Record<string, PhoneMark>;

export type Rename = {
  from: string;
  to: string;
};

export const PAPER_COLORS: Record<Exclude<PaperPreset, "custom">, string> = {
  white: "#fffcf7",
  cream: "#f7f1e3",
  sepia: "#f4ecd8",
  silver: "#d2d1ce",
  gray: "#4a4b4f",
  charcoal: "#2a2b2e",
  midnight: "#1a2130",
  espresso: "#2b211b",
  graphite: "#161618",
  black: "#000000",
};

export const ACCENT_COLORS: Record<Accent, string> = {
  amber: "#c4842d",
  blue: "#3d7ea6",
  green: "#4f8f6a",
  rose: "#b85c6e",
};

export const DEFAULT_TAG_DEFS: { name: string; hex: string }[] = [
  { name: t("Rose"), hex: "#e11d48" },
  { name: t("Red"), hex: "#dc2626" },
  { name: t("Orange"), hex: "#ea580c" },
  { name: t("Amber"), hex: "#d97706" },
  { name: t("Gold"), hex: "#ca8a04" },
  { name: t("Lime"), hex: "#65a30d" },
  { name: t("Green"), hex: "#16a34a" },
  { name: t("Teal"), hex: "#0f766e" },
  { name: t("Cyan"), hex: "#0891b2" },
  { name: t("Blue"), hex: "#2563eb" },
  { name: t("Indigo"), hex: "#4f46e5" },
  { name: t("Violet"), hex: "#7c3aed" },
  { name: t("Magenta"), hex: "#c026d3" },
  { name: t("Pink"), hex: "#db2777" },
  { name: t("Slate"), hex: "#475569" },
  { name: t("Brown"), hex: "#92400e" },
];

export function defaultTheme(): ThemeSettings {
  return {
    chrome: "dark",
    accent: "amber",
    paper: "sepia",
    paperHex: PAPER_COLORS.sepia,
  };
}

export function paperColor(theme: ThemeSettings): string {
  if (theme.paper === "custom") return theme.paperHex || PAPER_COLORS.sepia;
  // A paper this version does not know (a book from a newer one) falls back to sepia.
  return PAPER_COLORS[theme.paper] ?? PAPER_COLORS.sepia;
}

const DARK_INK = { ink: "#2b2416", muted: "#6f6350" };
const LIGHT_INK = { ink: "#e6e1d6", muted: "#bdb4a5" };

/** Text colors for a page: whichever ink reads best on it, plus a quieter one for labels. */
export function pageInk(paper: string): { ink: string; muted: string; dark: boolean } {
  const dark = contrast(paper, LIGHT_INK.ink) > contrast(paper, DARK_INK.ink);
  return { ...(dark ? LIGHT_INK : DARK_INK), dark };
}

/** WCAG contrast ratio between two hex colors (1 to 21). */
export function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

function luminance(hex: string): number {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? [...raw].map((part) => part + part).join("") : raw;
  const [r, g, b] = [0, 2, 4].map((at) => {
    const value = Number.parseInt(full.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function inkForPaper(hex: string): string {
  const raw = hex.replace("#", "");
  const value = raw.length === 3 ? raw.split("").map((part) => part + part).join("") : raw;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.6 ? "#2b2416" : "#f6f1e7";
}

/** One style of a book's typeface, to carry inside an e-book or a Word file. */
export type TextFile = { style: FaceStyle; bytes: Uint8Array };
