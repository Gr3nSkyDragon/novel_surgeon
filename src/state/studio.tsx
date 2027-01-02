import { t, tn } from "../i18n";
import { outlineAs } from "./outlineAs";
import { outlineOf } from "../model/outlinePlan";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyzeBook } from "../analysis/client";
import type { OutlinePlan } from "../model/outlinePlan";
import type { BookStats, StatsChapterInput } from "../analysis/stats";
import { analyzeStats } from "../analysis/statsClient";
import { grammarFindings, ownWords, paragraphsOf, readParagraphs } from "../analysis/grammar";
import { noteKey, type Finding, type FindingGroup } from "../analysis/types";
import { askGrammar, grammarNow, openGrammar, useGrammar } from "./grammar";
import { folderChooser } from "./pdfSave";
import { savedContact } from "./scriptContact";
import { submissionOf } from "../model/submission";
import { pinFootnotes } from "../model/footnotes";
import { blocksFromFile, type Block } from "../model/blocks";
import { bookFromProject, type BookChapter } from "../model/book";
import { addBookPage, backPages, bookPageLabel, hasBookPage, removeBookPage } from "../model/backPages";
import { settleBeats } from "../model/beats";
import { moveScene, type SceneSpot } from "../model/corkboard";
import { withIdentifier } from "../model/ebook";
import { bookAuthor, frontPages, type BookPage } from "../model/frontPages";
import { COVER_FILE, coverInExports } from "../model/cover";
import type { CoverSize } from "../model/kdpCover";
import { noteDay, reachMilestones, writingDay } from "../model/goals";
import { finishedChapters } from "../model/serial";
import { bookLanguage, languageFonts, languageIndent, quotePages } from "../model/bookLanguage";
import { applyBookLanguage } from "./bookSheet";
import { pagePlan } from "../model/pageNumbers";
import { cachedWordCount } from "../model/wordcache";
import { INK, buildPrintHtml, printedEms, type PrintLayout, type TrimSize } from "../model/exportPrint";
import { naturalOrder, oneChapterOnly, ownHeading, pieceFromBlocks, previewSplit, splitBlocks, titleFromFilename, type ImportPiece, type SplitPreview } from "../model/importPlan";
import { nextChapterTitle } from "../model/chapterNumbers";
import { FIRST, atHome, marksOf, partOf, type Part, type Start } from "../model/tutorial";
import { createPracticeDraft } from "../model/practiceDraft";
import { lessonById } from "../model/lessons";
import { startLesson } from "./lesson";
import { stopReading } from "./readAloud";
import { exitMinimal } from "./minimal";
import { setTutorial, tutorial } from "./tutorial";
import {
  addChapter,
  createEmptyProject,
  importIntoProject,
  manuscriptOrder,
  onlyChapters,
  removeChapter,
  importPiecesIntoProject,
  cutChapter,
  restoreChapter,
  dropChapter,
  isCut,
  isLoose,
  loosenChapter,
  type ChapterSpot,
  renameChapter,
  withFilenames,
} from "../model/project";
import { keepOutline, keepProse, movePad, padProse, turnPad } from "../model/keepAs";
import { chapterToPrologue, keepNumbered, numberChapters, prologueToChapter, respectNumbers } from "../model/chapterNumbers";
import { bundleOmnibus } from "../model/omnibus";
import { bookMatches, matchCase, replaceEdits, type BookMatch } from "../model/find";
import { bookPictures, entryById } from "../model/bible";
import { drawMap } from "./mapArt";
import { renameEverywhere, type NamePair } from "../model/rename";
import { cutPassage, returnPassage, type Spot } from "../model/passages";
import { cutAt, joinProse, mergeProject, splitProject, textsAfterUndo, type SplitPart } from "../model/splitChapter";
import { picturesIn } from "../model/pictures";
import { pictureUrl, setPictureUrls } from "./pictureUrls";
import { PAD, PICTURE_PATH, bringHome, firstSeen, homecomingText, joinOutline, pagesFirstSeen, sameOutline, readPages, sameBook, stateOf, takePages } from "../model/phone";
import { deskId } from "./deskId";
import type { Message, SyncAsk } from "../model/link";
import { openClashes } from "./clashesOpen";
import { setPhoneOutline } from "./phoneOutline";
import { applyEdits, carryPins, diffEdit, type WordsChange } from "../model/words";
import { notesIn, parseProse } from "../model/markdown";
import { createSample } from "../model/sample";
import { ASSETS_DIR, defaultTheme, pageInk, paperColor, type BookPageKind, type Project, type TextFile } from "../model/types";
import { copyBackup, createLibraryProject, deleteLibraryProject, libraryStore, listLibrary, listShelfState, listShelves, makeBackup, outsideProject, renameLibraryProject, restoreBackup, restoreFromBin, saveShelfState, saveShelves, type LibraryProject } from "../storage/library";
import { moveBookToShelf } from "../model/shelves";
import { memoryStore } from "../storage/memory";
import { CHAPTERS_DIR, PROJECT_FILE } from "../model/types";
import { joinChapterFile } from "../model/markdown";
import type { ScrivenerFiles } from "../model/importScrivener";
import type { FolderUse, Vault } from "../model/importNotes";
import { notesSaid } from "../components/NotesImportDialog";
import { layOut } from "../model/scriptPages";
import { buildFountain, emptyTitlePage, scenesOf, type ReadScript } from "../model/screenplay";
import { scrivenerSaid } from "../components/ScrivenerDialog";
import { BOOK_FILE_EXTENSION, packBook, unpackBook, writeBook, type BookFile } from "../storage/bookFile";
import { loadStudio, saveStudio } from "../storage/projectIO";
import { filesByPath, takeSnapshots } from "../model/phoneSnapshots";
import { addResearch, researchKind, type ResearchItem } from "../model/research";
import { asResearch, keepResearch } from "../storage/research";
import { REVIEW_SNAPSHOT, SNAPSHOTS_DIR, listSnapshots, saveSnapshot, snapshotChapters, snapshotFiles, type Snapshot } from "../storage/snapshots";
import { createSaver, type SaveState, type Saver } from "../storage/saver";
import { base64ToBytes, hashBytes, type ProjectStore } from "../storage/store";
import { loadBookArt, needsSceneFont, sceneFontUrl } from "../model/ornaments";
import { canvasBytes } from "../model/raster";
import { carryArt, carryBoxes, holdBook, loadCollection, useOwnArt } from "./ownArt";
import { dropFontUrl, dropLetter, fontById, pageStyleVars, resolvePage, type PageStyle } from "../model/pageStyle";
import { adoptLegacyTheme, currentAppearance } from "./appearance";
import { deskGoals } from "./deskGoals";
import { setNotesPanel } from "./notesPanel";
import { padBeside } from "./reference";
import { setRevising } from "./revising";
import { carryBases, chapterMarks, touch } from "../model/revisions";
import { swapVersion } from "../model/versions";
import { broughtAlong } from "../model/adapt";
import { requestCaret, settleTyping, showRewrites } from "./caret";
import { copyPictures, settleSeries } from "./series";
import { HistoryRecorder } from "./historyRecorder";
import { verifyLog, type WritingHistory } from "../model/history";
import { reportHtml, usualPaper, type Paper, type Report } from "../model/report";

/** The Board goes by "brainstorm", its old name, which the notes in every book use. */
export type View = "manuscript" | "outline" | "brainstorm" | "analysis" | "plotgrid" | "timeline" | "bible" | "storygraph" | "plotlines" | "scratchpad" | "research";

export const VIEWS: { id: View; label: string }[] = [
  { id: "manuscript", label: t("Write") },
  { id: "scratchpad", label: t("Scratchpad") },
  { id: "research", label: t("Research") },
  { id: "outline", label: t("Outline") },
  { id: "brainstorm", label: t("Board") },
  { id: "analysis", label: t("Insights") },
  { id: "plotgrid", label: t("Plot Grid") },
  { id: "timeline", label: t("Timeline") },
  { id: "bible", label: t("Story Bible") },
  { id: "storygraph", label: t("Story Graph") },
  { id: "plotlines", label: t("Plotlines") },
];

type ImportPrompt = {
  name: string;
  blocks: Block[];
  preview: SplitPreview;
};

/** Files with footnotes are read, and wait here while the writer says what becomes of them. */
export type NotePrompt = { name: string; count: number; choose: (how: "footnotes" | "pinned") => void };

/** Imported chapters wait here while the writer says what to call them. */
export type TitlePrompt = { choices: { label: string; titles: string[]; choose: () => void }[] };

export type Toast = {
  id: number;
  message: string;
  tone?: "info" | "error";
  action?: { label: string; run: () => void };
};

/** Words the manuscript should light up, chosen from the Insights view. */
/**
 * Words lit up in the manuscript, with a bar to step through them: either a
 * search the writer typed (Ctrl+F) or a word or phrase picked from Insights.
 */
export type Spotlight = {
  origin: "find" | "insight";
  /** What the bar says is highlighted (Insights only). */
  label: string;
  /** Insights: the exact words or phrases. */
  terms: string[];
  /** Find: what was typed. */
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  /** The bar also offers to replace what it finds. */
  replace: boolean;
  /** Where stepping should start (Insights' "Show" picks a chapter). */
  startChapterId: string | null;
  /** Bumped each time the bar is (re)opened, to refocus it and restart from the top. */
  serial: number;
  /** Where the bar's back button goes: Insights unless another page lit the words up (the Story Bible, at an entry). */
  returnTo?: SpotlightReturn;
} | null;

export type SpotlightReturn = { view: View; label: string; entryId?: string };

type UndoEntry = { project: Project; texts: Record<string, string>; label: string; key?: string; at: number; words?: WordsChange; /** Set when the change touched the scratchpad, which is otherwise left as it is. */ pad?: { from: string; to: string } };

export type ChangeOptions = {
  /** Shown in the toast after undoing; also used as the default undo label. */
  label?: string;
  /** Rapid edits with the same key (typing in one field) become one undo step. */
  coalesce?: string;
  /** With `coalesce`: however far apart the edits are, such as all of one sitting with a drawing. */
  together?: boolean;
  /** Set when the change moved or rewrote words, so undoing it keeps what was typed since. */
  words?: WordsChange;
  /** The change is to the revision marks themselves, so it is not one to mark. */
  revising?: boolean;
};

/** A document in the print preview: the book, or a report about it. */
export type ChapterFormat = "docx" | "manuscript" | "review" | "epub" | "markdown" | "pdf";
/** Some of the book's chapters, with or without its front and back pages. */
export type BookPart = { ids: string[]; pages: boolean };

export type PrintJob =
  | {
      kind: "book";
      html: string;
      mode: "regular" | "kdp";
      trim: TrimSize;
      layout: PrintLayout;
      /** Open on the paperback's cover rather than its pages. */
      onCover?: boolean;
      /** The ebook cover, for the front of a Regular PDF. */
      cover?: Uint8Array;
      /** Only some of the chapters. */
      part?: BookPart;
    }
  | { kind: ReportKind; html: string; paper: Paper };

/** The pages of the desk that export as a document of their own. */
export type ReportKind = "outline" | "insights";

type StudioState = {
  project: Project | null;
  texts: Record<string, string>;
  view: View;
  activeChapterId: string | null;
  /** The page open on the scratchpad: a loose page, or PAD for the scratchpad itself. */
  padPageId: string;
  /** The front or back page open in the writing tab, if one is. */
  bookPage: BookPageKind | null;
  saveState: SaveState;
  error: string | null;
  toasts: Toast[];
  canUndo: boolean;
  undoLabel: string | null;
  canRedo: boolean;
  redoLabel: string | null;
  importPrompt: ImportPrompt | null;
  notePrompt: NotePrompt | null;
  titlePrompt: TitlePrompt | null;
  /** What the print preview is showing. */
  print: PrintJob | null;
  /** Line notes, without the ones the writer dismissed. */
  findings: Finding[];
  dismissedCount: number;
  /** Set when a note should be shown in Insights → Line notes. */
  noteFocus: { id: string; at: number } | null;
  analysisError: string | null;
  analysisNote: string | null;
  analyzing: boolean;
  stats: BookStats | null;
  statsBusy: boolean;
  groups: Record<FindingGroup, boolean>;
  selectedFindingId: string | null;
  spotlight: Spotlight;
  assetUrls: Record<string, string>;
  inMemory: boolean;
  /** Where the open book's files live (for its cover). */
  store: ProjectStore | null;
  projects: LibraryProject[];
  projectsLoaded: boolean;
  projectsRoot: string;
  libraryId: string | null;
  /** What the open book's backups are kept under: its library id, or the id of one opened from another folder. */
  backupId: string | null;
};

export type StudioActions = {
  setView: (view: View) => void;
  selectChapter: (id: string, options?: { scroll?: boolean }) => void;
  dismissError: () => void;
  notify: (message: string, options?: Omit<Toast, "id" | "message">) => void;
  dismissToast: (id: number) => void;
  undo: () => void;
  redo: () => void;
  /**
   * Ctrl+Z inside the page: when the newest change is an outline-level one
   * (a rename, a move, a delete) made after the last typing, undo that and
   * return true; otherwise leave it to the text editor and return false.
   */
  undoIfNewer: () => boolean;
  /** The open book's writing history so far (a copy), or null before it loads. */
  getHistory: () => WritingHistory | null;
  cancelImport: () => void;
  confirmImport: (level: number) => void;
  closePrint: () => void;
  toggleGroup: (group: FindingGroup) => void;
  selectFinding: (finding: Finding) => void;
  dismissNote: (finding: Finding) => void;
  restoreNotes: () => void;
  /** Hide one "Worth a look" suggestion for this book (undoable). */
  dismissCallout: (key: string) => void;
  /** Bring back every dismissed "Worth a look" suggestion. */
  restoreCallouts: () => void;
  showNote: (finding: Finding) => void;
  setSpotlight: (spotlight: { label: string; terms: string[] } | null, options?: { chapterId?: string; returnTo?: SpotlightReturn }) => void;
  /** Open (or refocus) the find bar, optionally with a word to look for. */
  openFind: (query?: string, replace?: boolean) => void;
  updateFind: (patch: Partial<Pick<NonNullable<Spotlight>, "query" | "caseSensitive" | "wholeWord" | "replace">>) => void;
  openSample: () => void;
  newProject: (title: string, shelfId?: string, /** Puts something in the new book before it opens. */ dress?: (store: ProjectStore) => Promise<void>) => Promise<void>;
  /** A part of Fleming's tutorial, in a new book. */
  openTutorial: (start: Start) => Promise<void>;
  /** Starts a lesson from More to try, in the open book, in `book`, or else in the practice draft. */
  openLesson: (id: string, options?: { book?: string; then?: string }) => Promise<void>;
  /** A part of the tutorial, in the book it was left in. */
  resumeTutorial: (part: Part) => Promise<void>;
  /** Bind these books, in this order, into a new omnibus on the same shelf. */
  bundleShelf: (title: string, bookIds: string[], shelfId?: string) => Promise<void>;
  renameProject: (title: string, id?: string) => Promise<void>;
  openProject: () => Promise<void>;
  openLibraryProject: (id: string) => Promise<void>;
  /** Copy a whole book to its backups now. */
  makeBackup: (id: string) => Promise<void>;
  /** Put a whole book back to a backup, keeping it as it is now as another. False if that could not be done. */
  restoreBackup: (id: string, stamp: string) => Promise<boolean>;
  /** Open a backup as a book of its own. */
  copyBackup: (id: string, stamp: string) => Promise<boolean>;
  deleteProject: (id: string) => Promise<void>;
  refreshProjects: () => void;
  /** Starts a screenplay, empty or from a script that was read in. */
  newScript: (title: string, source?: ReadScript, /** The novel it is made from. */ novel?: { project: Project; store: ProjectStore }) => Promise<void>;
  closeProject: () => Promise<void>;
  saveNow: () => Promise<void>;
  /** Write everything that is still waiting. False if it could not be saved. */
  saveAll: () => Promise<boolean>;
  saveToFolder: () => Promise<void>;
  importFile: (file: File) => Promise<void>;
  /** Several files at once: each is a chapter, or an act if it holds its own chapter headings. */
  importFiles: (files: File[]) => Promise<void>;
  /**
   * Bring the phone's work in, from a file the phone app shares: the whole book, or pages of notes, boards or outline.
   * It goes to its own book, opened if it has to be. A book that isn't on this desktop yet is added.
   */
  importFromPhone: (file: File) => Promise<{ ok: boolean; said: string }>;
  updateText: (id: string, prose: string) => void;
  changeProject: (recipe: (project: Project) => Project, options?: ChangeOptions) => void;
  /** A new chapter after `afterId`, or at the end of `actId`, or at the end of the book. */
  createChapter: (afterId?: string, actId?: string) => string | null;
  /** A new chapter holding this text, after the open one when it is in the manuscript. */
  createChapterFromText: (text: string, afterId?: string) => string | null;
  /** A page of its own outside the manuscript. It isn't opened. */
  createLoosePage: (text: string, title: string) => string | null;
  /** Prose from elsewhere as a chapter at the end of the book. It isn't opened. */
  appendChapter: (text: string) => string | null;
  /** A nested list onto the end of the outline, as chapters with beats. False when there was nothing in it. */
  appendOutline: (list: string) => boolean;
  /** Puts the scratchpad's page with the loose ones, for a clean one. */
  newPadPage: () => string | null;
  /** Moves a page of the scratchpad onto the end of a chapter. */
  addPageTo: (chapterId: string, pageId: string) => void;
  /** Makes a chapter of a page of the scratchpad, after the open chapter, and opens it. */
  makePageChapter: (pageId: string) => void;
  /** Takes a chapter out of the book, to be a page of the scratchpad. */
  loosenChapter: (id: string) => void;
  /** Opens a chapter, or a page of the scratchpad, where it is written. The cursor is left to `requestCaret`. */
  openPage: (id: string) => void;
  /** Turn a prologue into chapter 1, and recount the numbered titles after it. */
  makePrologueChapter: (id: string) => void;
  /** Turn chapter 1 into a prologue, and recount the numbered titles after it. */
  makeChapterPrologue: (id: string) => void;
  /** Split the open chapter: the rest becomes the next chapter, and the cursor goes on in it. */
  splitChapter: (id: string, before: string, after: string) => string | null;
  /** Cut a chapter into several, with a new one starting at each of these blocks. */
  splitChapterAt: (id: string, blocks: number[]) => void;
  /** Join chapters into the first one, with or without a scene break where they met. */
  mergeChapters: (ids: string[], scenes: boolean) => void;
  /** Move a scene, its beat and its words together, to another place in the book. */
  moveScene: (from: SceneSpot, to: SceneSpot) => void;
  /** Keep "Chapter 12" titles counted in order, starting now. */
  setAutoNumber: (on: boolean) => void;
  /** Put new words in place of these search hits. Returns how many were replaced. */
  replaceMatches: (matches: BookMatch[], replacement: string, keepCase: boolean) => number;
  /** Put new words in place of every hit in the manuscript. */
  replaceAll: (pattern: RegExp, replacement: string, keepCase: boolean) => void;
  /** Give a Story Bible entry new names everywhere but in the places skipped, as one step. Returns how many places changed. */
  renameEntry: (entryId: string, pairs: NamePair[], skipped: Set<string>) => number;
  /** A snapshot of every chapter that has changed since its last one. */
  snapshotBook: (name: string) => Promise<void>;
  /** New words for one chapter, as one step that can be undone. Notes keep their places. */
  rewriteChapter: (chapterId: string, prose: string, label: string, change?: (project: Project) => Project) => void;
  /** Put a chapter back to a snapshot. The words there now are saved as a snapshot first. False if that could not be done, and nothing changed. */
  restoreSnapshot: (chapterId: string, snapshot: Snapshot) => Promise<boolean>;
  /** Settle changes of a revision pass: a new book, and the new words of the chapters that change. One step that can be undone. */
  reviseWords: (change: (project: Project, texts: Record<string, string>) => { project: Project; texts: Record<string, string> }, label: string) => void;
  /** Put another version of a scene or chapter on the page, keeping the one that was there. */
  swapVersion: (id: string) => void;
  /** Take the words between two places out of a chapter and keep them in Cut Content. */
  cutPassage: (chapterId: string, from: Spot, to: Spot) => void;
  /** Put a cut passage back where it came from. */
  returnPassage: (id: string) => void;
  deletePassage: (id: string) => void;
  renameChapter: (id: string, title: string) => void;
  deleteChapter: (id: string) => void;
  /** Lay the manuscript out as an outline has it (see model/outlinePlan), as one step that can be undone. */
  applyOutline: (plan: OutlinePlan) => void;
  /** Move a chapter to Cut Content (out of the manuscript, kept in the book). */
  cutChapter: (id: string) => void;
  /** Bring a chapter back from Cut Content to the end of the manuscript. */
  restoreChapter: (id: string) => void;
  /** Drag and drop: put a chapter at a spot in an act, in Cut Content, or among the loose pages. */
  dropChapter: (id: string, spot: ChapterSpot) => void;
  /** Open a front or back page, adding it to the book if it is not there yet. */
  openBookPage: (kind: BookPageKind) => void;
  /** Take a front or back page out of the book. Its wording is kept for if it comes back. */
  removeBookPage: (kind: BookPageKind) => void;
  /** The book as a Word file, set like the printed one. */
  exportDocx: () => Promise<void>;
  /** Some of the chapters, in the book's order, as one file. */
  exportChapters: (ids: string[], kind: ChapterFormat, pages: boolean) => Promise<void>;
  /** The book as a plain Word manuscript. */
  exportManuscript: () => Promise<void>;
  /** A Word file with tracked changes on, and a snapshot of each chapter as it was sent. */
  exportReview: () => Promise<void>;
  /** Brings a marked-up Word copy back: its changes as a revision pass, its comments as pinned notes. */
  importReview: (file: File) => Promise<void>;
  exportEpub: () => Promise<void>;
  /** The book as one Markdown file. */
  exportMarkdown: () => Promise<void>;
  /** The whole project in one file, to open in another copy of Novel Surgeon. From the library, name the book. */
  exportProject: (book?: LibraryProject) => Promise<void>;
  /** The open book as a file, for the phone app to fetch. */
  bookForPhone: () => Promise<{ name: string; bytes: Uint8Array } | null>;
  /** What the phone gets when it asks by itself for the news of a book: nothing new, the book, or why not now. What it sends comes in first. */
  syncPhone: (ask: SyncAsk, file: Uint8Array<ArrayBuffer>) => Promise<{ reply: Message; file?: Uint8Array }>;
  /** Add an exported project to the library and open it. */
  importProject: (file: File) => Promise<void>;
  /** The book already here that this file is a copy of, and whether the file comes from the phone. */
  findCopy: (file: File) => Promise<{ title: string; id: string; phone: boolean } | null>;
  /** A Scrivener project as a new book. Resolves to what went wrong, if anything did. */
  importScrivener: (files: ScrivenerFiles) => Promise<string | null>;
  /** A folder of notes, as a new book or into the open one. What went wrong, or null. */
  importNotes: (vault: Vault, uses: Map<string, FolderUse>, asBook: boolean) => Promise<string | null>;
  /** Without a size, the one this book last used for this kind of PDF. */
  openPrint: (trim?: TrimSize, layout?: PrintLayout, mode?: "regular" | "kdp", onCover?: boolean, part?: BookPart) => Promise<void>;
  /** Save the paperback's cover as the separate PDF that KDP asks for. */
  exportPaperbackCover: (size: CoverSize) => Promise<void>;
  /** The outline or the Insights report, as a Word file or in the print preview. */
  exportReport: (kind: ReportKind, format: "docx" | "pdf", paper?: Paper) => Promise<void>;
  /** The board that is open, whole. */
  exportBoard: (format: "png" | "pdf") => Promise<void>;
  storeImage: (bytes: Uint8Array, mime: string) => Promise<string | null>;
  /** Keeps files with the book as research. Returns the ids of what was added; what can't be shown is left out, and said. */
  addResearchFiles: (files: File[]) => Promise<string[]>;
  readFile: (path: string) => Promise<Uint8Array | null>;
};

export type StudioValue = StudioState & StudioActions;

/** The state with the actions beside it, put together once for everything that reads it. */
const StateContext = createContext<StudioValue | null>(null);
const ActionsContext = createContext<StudioActions | null>(null);

/** A book's files as they are kept in a new place. What a phone remembers of other desktops stays with the phone. */
function asNew(files: BookFile["files"], { phone, createdAt }: Project): BookFile["files"] {
  return files.map((file) => {
    if (file.path !== PROJECT_FILE) return file;
    const raw = JSON.parse(new TextDecoder().decode(file.bytes)) as Project;
    // A second copy is another book, so it can't share the first one's identifier.
    const ebook = createdAt === raw.createdAt ? raw.ebook : { ...raw.ebook, id: undefined };
    return { ...file, bytes: new TextEncoder().encode(JSON.stringify({ ...raw, ebook, createdAt, phone: phone?.brought && { brought: phone.brought } }, null, 2)) };
  });
}

const DEFAULT_GROUPS: Record<FindingGroup, boolean> = {
  repetition: true,
  style: true,
  rhythm: true,
  dialogue: true,
  narrative: true,
  grammar: true,
};

const NO_FINDINGS: Finding[] = [];
const UNDO_LIMIT = 60;
const RESEARCH_LIMIT = 200 * 1024 * 1024;
const COALESCE_MS = 1200;

export function StudioProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<ProjectStore | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [view, setViewState] = useState<View>("manuscript");
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [padPageId, setPadPageId] = useState<string>(PAD);
  const [bookPage, setBookPage] = useState<BookPageKind | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [redoStack, setRedoStack] = useState<UndoEntry[]>([]);
  const [notePrompt, setNotePrompt] = useState<NotePrompt | null>(null);
  const [titlePrompt, setTitlePrompt] = useState<TitlePrompt | null>(null);
  const [importPrompt, setImportPrompt] = useState<ImportPrompt | null>(null);
  const [print, setPrint] = useState<PrintJob | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisNote, setAnalysisNote] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [stats, setStats] = useState<BookStats | null>(null);
  const [statsBusy, setStatsBusy] = useState(false);
  const [groups, setGroups] = useState(DEFAULT_GROUPS);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [noteFocus, setNoteFocus] = useState<{ id: string; at: number } | null>(null);
  const [spotlight, setSpotlightState] = useState<Spotlight>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const [projects, setProjects] = useState<LibraryProject[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [projectsRoot, setProjectsRoot] = useState("");
  const [libraryId, setLibraryId] = useState<string | null>(null);
  /** The open book is in a folder outside the library. */
  const [outsideId, setOutsideId] = useState<string | null>(null);

  // Everything the stable actions need to read lives in this ref, so the
  // actions object never changes and memoized views do not re-render.
  const outsideFolder = useRef<string | null>(null);
  const live = useRef({ project, texts, store, undoStack, redoStack, importPrompt, projects, libraryId, backupId: libraryId ?? outsideId, view, activeChapterId, padPageId });
  const lastProseAt = useRef(0);
  const recorder = useRef<HistoryRecorder | null>(null);
  const savingToFolder = useRef(false);
  live.current = { project, texts, store, undoStack, redoStack, importPrompt, projects, libraryId, backupId: libraryId ?? outsideId, view, activeChapterId, padPageId };
  const saver = useRef<Saver | null>(null);
  const toastSeq = useRef(0);

  const actions = useMemo<StudioActions>(() => {
    /** Whether this is a page of the scratchpad, not a chapter. */
    const onPad = (id: string) => id === PAD || (!!live.current.project && isLoose(live.current.project, id));
    /** The scratchpad as it is now, in a book as it was. */
    const keepPad = (book: Project, pad: string): Project => ((book.pad ?? "") === pad ? book : { ...book, pad: pad || undefined });
    const openPage = (id: string) => {
      activate(id);
      setViewState((now) => (!onPad(id) ? "manuscript" : padBeside() && now !== "scratchpad" ? now : "scratchpad"));
    };
    // Going to a chapter always leaves the front or back page that was open.
    const activate: typeof setActiveChapterId = (id) => {
      // A page of the scratchpad opens there, and the chapter being written stays open.
      if (typeof id === "string" && onPad(id)) {
        setPadPageId(id);
        live.current = { ...live.current, padPageId: id };
        return;
      }
      setActiveChapterId(id);
      setBookPage(null);
    };

    /** Save a book that came from outside as a folder of its own, and open it. */
    /** Finishes with the open book before another takes its place. False if the writer would rather keep it. */
    const putAway = async (): Promise<boolean> => {
      const open = live.current;
      if (!open.project) return true;
      if (open.store?.kind === "memory" && !window.confirm(t("This book is only in memory. Close it without saving?"))) return false;
      settleTyping();
      await settleSeries();
      await saver.current?.flush();
      await recorder.current?.flush();
      if (open.backupId) await makeBackup(open.backupId, "close").catch(() => undefined);
      return true;
    };
    const addBook = async (title: string, files: BookFile["files"], said: (title: string) => string) => {
      const createdFolder = await createLibraryProject(title);
      const nextStore = libraryStore(createdFolder);
      try {
        await writeBook(nextStore, files);
      } catch (reason) {
        await deleteLibraryProject(createdFolder.id).catch(() => null);
        throw reason;
      }
      const loaded = await loadStudio(nextStore);
      adopt(nextStore, loaded.project, loaded.texts, said(loaded.project.title));
      setLibraryId(createdFolder.id);
      refreshProjects();
    };
    const bookFiles = (book: Project, words: Record<string, string>): BookFile["files"] => {
      const encode = (text: string) => new TextEncoder().encode(text);
      return [{ path: PROJECT_FILE, bytes: encode(JSON.stringify(book, null, 2)) }, ...book.chapters.map((chapter) => ({ path: `${CHAPTERS_DIR}/${chapter.filename}`, bytes: encode(joinChapterFile(chapter.id, words[chapter.id] ?? "")) }))];
    };
    /** A book with files put in its research, and the files to be saved with it. Any that can't be shown are left out. */
    const gathered = async (book: Project, sources: { name: string; read: () => Promise<ArrayBuffer> }[]) => {
      let next = book;
      const files: BookFile["files"] = [];
      for (const { name, read } of sources) {
        const bytes = researchKind(name) ? new Uint8Array(await read()) : null;
        const item = bytes && bytes.length <= RESEARCH_LIMIT ? await asResearch(name, bytes).catch(() => null) : null;
        if (!item) continue;
        next = addResearch(next, item).project;
        files.push({ path: item.file!, bytes: bytes! });
      }
      return { project: next, files };
    };
    /** Opens the one book in the library that fits, unless it is open already. Says what is wrong when there are several. */
    const openMatching = async (fits: (book: Project) => boolean): Promise<"open" | "none" | "many"> => {
      if (live.current.project && fits(live.current.project)) return "open";
      const found = await matching(fits);
      if (found.length !== 1) return found.length ? "many" : "none";
      settleTyping();
      await saver.current?.flush();
      await recorder.current?.flush();
      await actions.openLibraryProject(found[0].id);
      if (!live.current.project || !fits(live.current.project)) throw new Error(t("Could not open that book."));
      return "open";
    };
    const matching = async (fits: (book: Project) => boolean): Promise<LibraryProject[]> => {
      const { projects: listed } = await listLibrary();
      const fitting = await Promise.all(
        listed.map(async (item) => {
          try {
            return fits(JSON.parse((await libraryStore(item).readText(PROJECT_FILE)) ?? "") as Project);
          } catch {
            return false;
          }
        }),
      );
      return listed.filter((_, index) => fitting[index]);
    };
    const notify: StudioActions["notify"] = (message, options = {}) => {
      const id = ++toastSeq.current;
      setToasts((current) => [...current.slice(-2), { id, message, ...options }]);
      window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), options.action ? 7000 : 3500);
    };

    const fail = (reason: unknown, fallback: string) => {
      setError(reason instanceof Error ? reason.message : fallback);
    };

    const refreshProjects = () => {
      void listLibrary()
        .then((listing) => {
          setProjects(listing.projects);
          setProjectsRoot(listing.root);
          setProjectsLoaded(true);
        })
        .catch((reason: unknown) => {
          setProjects([]);
          setProjectsLoaded(true);
          fail(reason, t("The projects folder could not be read."));
        });
    };

    const startHistory = (nextStore: ProjectStore, nextProject: Project) => {
      void recorder.current?.dispose();
      recorder.current = new HistoryRecorder(
        nextStore,
        () => {
          const current = live.current;
          return current.project ? manuscriptOrder(current.project).map((id) => current.texts[id] ?? "").join("\n\n") : "";
        },
        nextProject.createdAt ?? Date.now(),
      );
    };

    const startSaver = (nextStore: ProjectStore, nextProject: Project, nextTexts: Record<string, string>) => {
      saver.current?.dispose();
      const created = createSaver(
        nextStore,
        () => (live.current.project ? { project: live.current.project, texts: live.current.texts } : null),
        (state, message) => {
          setSaveState(state);
          if (state === "error" && message) setError(t("Saving paused: {message}. Novel Surgeon will keep trying.", { message }));
          if (state === "saved") setError((current) => (current?.startsWith("Saving paused") ? null : current));
        },
      );
      created.prime({ project: nextProject, texts: nextTexts });
      saver.current = created;
    };

    const adopt = (
      nextStore: ProjectStore,
      nextProject: Project,
      nextTexts: Record<string, string>,
      note: string,
      /** Same book in a new home (Save to my library): keep the writer where they are. */
      sameBook = false,
    ) => {
      const seeded = seedGoals(nextProject, nextTexts);
      startSaver(nextStore, seeded, nextTexts);
      if (sameBook && recorder.current) recorder.current.moveTo(nextStore);
      else startHistory(nextStore, seeded);
      setStore(nextStore);
      setLibraryId(null);
      setOutsideId(null);
      setProject(seeded);
      setTexts(nextTexts);
      live.current = { ...live.current, project: seeded, texts: nextTexts, store: nextStore };
      if (sameBook) {
        notify(note);
        return;
      }
      setUndoStack([]);
      setRedoStack([]);
      activate(manuscriptOrder(nextProject)[0] ?? null);
      setViewState("manuscript");
      setSaveState("saved");
      setError(null);
      setFindings([]);
      setStats(null);
      setSpotlightState(null);
      notify(note);
      void refreshAssets(nextStore, nextProject, nextTexts, setAssetUrls);
    };

    /** Opens a book from any folder. One that turns out to be in the library opens as itself. */
    const openOutside = async (folder: string) => {
      const book = await outsideProject(folder);
      if (!book.id.startsWith("~")) return actions.openLibraryProject(book.id);
      await settleSeries();
      const nextStore = libraryStore(book);
      const loaded = await loadStudio(nextStore);
      await makeBackup(book.id, "daily").catch(() => undefined);
      adopt(nextStore, loaded.project, loaded.texts, t("Opened {title}", { title: loaded.project.title }));
      setOutsideId(book.id);
      outsideFolder.current = book.folder;
    };
    const reopen = (id: string) => (id.startsWith("~") && outsideFolder.current ? openOutside(outsideFolder.current) : actions.openLibraryProject(id));

    const reset = () => {
      void recorder.current?.dispose();
      recorder.current = null;
      saver.current?.dispose();
      saver.current = null;
      setProject(null);
      setStore(null);
      setLibraryId(null);
      setOutsideId(null);
      setTexts({});
      setUndoStack([]);
      setRedoStack([]);
      activate(null);
      setPadPageId(PAD);
      setImportPrompt(null);
      setNotePrompt(null);
      setPrint(null);
      dropPrintArt();
      setFindings([]);
      setStats(null);
      setAnalysisNote(null);
      setAnalysisError(null);
      setAnalyzing(false);
      setSelectedFindingId(null);
      setSpotlightState(null);
      setAssetUrls((current) => {
        for (const url of Object.values(current)) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
        return {};
      });
      setViewState("manuscript");
      setError(null);
    };

    /** Applies a new project (and optionally texts), records undo, and schedules a save. */
    const commit = (changed: Project, nextTexts?: Record<string, string>, options: ChangeOptions = {}) => {
      const current = live.current;
      const ordered = current.project ? inOrder(current.project, changed) : changed;
      const moved = options.revising || options.words?.kind === "split" || options.words?.kind === "merge";
      const next = nextTexts && !moved ? touch(ordered, current.texts, nextTexts) : ordered;
      if (!current.store || !current.project || next === current.project) {
        if (nextTexts && current.project) {
          setTexts(nextTexts);
          live.current = { ...live.current, texts: nextTexts };
          saver.current?.schedule();
        }
        return;
      }
      const previous = current.project;
      const now = Date.now();
      setUndoStack((stack) => {
        const top = stack[stack.length - 1];
        const pad = (previous.pad ?? "") === (next.pad ?? "") ? undefined : { from: previous.pad ?? "", to: next.pad ?? "" };
        if (options.coalesce && top?.key === options.coalesce && (options.together || now - top.at < COALESCE_MS)) {
          return [...stack.slice(0, -1), { ...top, at: now, pad: pad ? { from: top.pad?.from ?? pad.from, to: pad.to } : top.pad }];
        }
        return [...stack, { project: previous, texts: current.texts, label: options.label ?? "change", key: options.coalesce, at: now, words: options.words, pad }].slice(-UNDO_LIMIT);
      });
      setRedoStack([]);
      setProject(next);
      live.current = { ...live.current, project: next };
      if (nextTexts) {
        setTexts(nextTexts);
        live.current = { ...live.current, texts: nextTexts };
      }
      if (previous.pad !== next.pad) showRewrites({ [PAD]: padProse(next.pad ?? "") });
      saver.current?.schedule();
    };

    /** Each open chapter's editor holds its own copy of the words; this hands them new ones. */
    const showWords = showRewrites;

    /** Rewrites chapters in place, as one step that can be undone. */
    const rewrite = (chapters: Record<string, { text: string; back: ReturnType<typeof applyEdits>["back"] }>, label: string, change: (project: Project) => Project = (project) => project, revising?: boolean) => {
      const { project: book, texts: prose } = live.current;
      if (!book) return;
      let next: Project = { ...book };
      const nextTexts = { ...prose };
      const words: WordsChange = { kind: "edits", chapters: {} };
      for (const [id, { text, back }] of Object.entries(chapters)) {
        next = carryPins(next, id, prose[id] ?? "", text);
        nextTexts[id] = text;
        words.chapters[id] = { after: text, back };
      }
      commit(change(next), nextTexts, { label, words, revising });
      showWords(nextTexts);
    };

    const replaceMatches: StudioActions["replaceMatches"] = (matches, replacement, keepCase) => {
      settleTyping();
      const chapters = Object.fromEntries(
        [...new Set(matches.map((match) => match.chapterId))].map((id) => {
          const before = live.current.texts[id] ?? "";
          const hits = matches.filter((match) => match.chapterId === id);
          return [id, applyEdits(before, replaceEdits(before, hits, (found) => (keepCase ? matchCase(found, replacement) : replacement)))];
        }),
      );
      if (matches.length) rewrite(chapters, tn(matches.length, "replacing a match", "replacing {matches} matches", { matches: matches.length.toLocaleString() }));
      return matches.length;
    };

    /** When undo or redo takes the open chapter away, the one before it opens instead, so there is always somewhere to write. */
    const stayOpen = (before: Project, after: Project) => {
      const open = live.current.activeChapterId;
      const left = manuscriptOrder(after);
      if (!open || left.includes(open)) return;
      const was = manuscriptOrder(before);
      if (!was.includes(open)) return;
      activate(was.slice(0, was.indexOf(open)).reverse().find((id) => left.includes(id)) ?? left[0] ?? null);
    };

    const undo = () => {
      settleTyping();
      const current = live.current;
      const entry = current.undoStack[current.undoStack.length - 1];
      if (!entry || !current.project) return;
      const { project: older, texts: restoredTexts } = textsAfterUndo(entry, current.texts);
      const pad = current.project.pad ?? "";
      const restored = keepPad(carryBases(older, current.project, restoredTexts), entry.pad ? movePad(pad, entry.pad.to, entry.pad.from) : pad);
      showRewrites({ [PAD]: padProse(restored.pad ?? "") });
      setUndoStack((stack) => stack.slice(0, -1));
      setRedoStack((stack) => [...stack, { project: current.project!, texts: current.texts, label: entry.label, at: Date.now(), words: entry.words, pad: entry.pad }].slice(-UNDO_LIMIT));
      setProject(restored);
      setTexts(restoredTexts);
      live.current = { ...live.current, project: restored, texts: restoredTexts };
      saver.current?.schedule(150);
      if (entry.words?.kind === "split") {
        const { from, added } = entry.words;
        if (current.activeChapterId === from || added.includes(current.activeChapterId ?? "")) {
          activate(from);
          if (current.view === "manuscript") requestCaret(from, { kind: "resume", block: parseProse(current.texts[from] ?? "").length, prose: restoredTexts[from] });
        } else showWords(restoredTexts);
      } else {
        showWords(restoredTexts);
        stayOpen(current.project, restored);
      }
      notify(t("Undid {label}", { label: entry.label }));
    };

    const redo = () => {
      settleTyping();
      const current = live.current;
      const entry = current.redoStack[current.redoStack.length - 1];
      if (!entry || !current.project) return;
      const now = current.project.pad ?? "";
      const again = keepPad(entry.project, entry.pad ? movePad(now, entry.pad.from, entry.pad.to) : now);
      showRewrites({ [PAD]: padProse(again.pad ?? "") });
      setRedoStack((stack) => stack.slice(0, -1));
      setUndoStack((stack) => [...stack, { project: current.project!, texts: current.texts, label: entry.label, at: Date.now(), words: entry.words, pad: entry.pad }].slice(-UNDO_LIMIT));
      setProject(again);
      setTexts(entry.texts);
      live.current = { ...live.current, project: again, texts: entry.texts };
      saver.current?.schedule(150);
      if (entry.words?.kind === "split" && current.activeChapterId === entry.words.from) {
        const [next] = entry.words.added;
        showWords(entry.texts);
        activate(next);
        if (current.view === "manuscript") requestCaret(next, { kind: "resume", block: 0 });
      } else if (entry.words?.kind === "merge" && entry.words.parts.some((part) => part.id === current.activeChapterId)) {
        showWords(entry.texts);
        activate(entry.words.into);
      } else {
        showWords(entry.texts);
        stayOpen(current.project, again);
      }
      notify(t("Redid {label}", { label: entry.label }));
    };

    /** Puts the parts of a chapter in chapters of their own, after it. Returns the new ones. */
    const split = (book: Project, prose: Record<string, string>, id: string, before: string, parts: SplitPart[], label: string): string[] => {
      const { project: next, change } = splitProject(book, id, before, parts);
      const added = Object.fromEntries(change.added.map((chapterId, index) => [chapterId, parts[index].prose]));
      commit(next, { ...prose, [id]: before, ...added }, { label, words: change });
      return change.added;
    };

    /** Goes on with an import once it is known whether its footnotes stay footnotes or become pinned notes. */
    const askNotes = (chapters: string[], name: string, go: (how: "footnotes" | "pinned") => void) => {
      const count = chapters.reduce((sum, text) => sum + notesIn(text).length, 0);
      if (!count) return go("footnotes");
      setNotePrompt({
        name,
        count,
        choose: (how) => {
          setNotePrompt(null);
          go(how);
        },
      });
    };
    /** Turns the footnotes of the chapters an import brought into notes pinned beside the text. */
    const settleNotes = <T extends { project: Project; texts: Record<string, string> }>(imported: T, before: Record<string, string>, how: "footnotes" | "pinned"): T =>
      how === "footnotes" ? imported : { ...imported, ...pinFootnotes(imported.project, imported.texts, Object.keys(imported.texts).filter((id) => imported.texts[id] !== before[id])) };

    /** Asks what to call imported chapters, unless every answer is the same. */
    const askTitles = (options: { label: string; titles: string[] }[], go: (titles: string[]) => void) => {
      const different = options.filter((option, at) => options.findIndex((other) => other.titles.join("\n") === option.titles.join("\n")) === at);
      if (different.length < 2) return go(options[0].titles);
      setTitlePrompt({
        choices: different.map((option) => ({
          ...option,
          choose: () => {
            setTitlePrompt(null);
            go(option.titles);
          },
        })),
      });
    };
    const begun = () => Object.values(live.current.texts).some((text) => text.trim());

    /** A document that is one chapter of a book already begun can be called after the document. */
    const importDocument = (blocks: Block[], level: number, name: string) => {
      const drafts = splitBlocks(blocks, level);
      const book = live.current.project;
      if (!book || drafts.length !== 1 || drafts[0].act || !begun()) return openFromImport(drafts, name);
      const heading = ownHeading(blocks);
      askTitles(
        [
          { label: t("Document name"), titles: [titleFromFilename(name)] },
          heading ? { label: t("Heading"), titles: [heading] } : { label: t("Next chapter"), titles: [nextChapterTitle(book)] },
        ],
        ([title]) => openFromImport([{ ...drafts[0], title }], name),
      );
    };

    const openFromImport = (drafts: ReturnType<typeof splitBlocks>, source: string) => askNotes(drafts.map((draft) => draft.markdown), source, (how) => addDrafts(drafts, source, how));
    const addDrafts = (drafts: ReturnType<typeof splitBlocks>, source: string, how: "footnotes" | "pinned") => {
      const current = live.current;
      if (!current.project) return;
      const empty = !Object.values(current.texts).some((text) => text.trim());
      const imported = settleNotes(importIntoProject(current.project, drafts, current.texts, empty), current.texts, how);
      if (empty) imported.project = respectNumbers(imported.project);
      recorder.current?.imported(current.texts, imported.texts);
      commit(imported.project, imported.texts, { label: t("import of {source}", { source }) });
      activate(manuscriptOrder(imported.project)[0] ?? null);
      setViewState("manuscript");
      notify(tn(drafts.length, "Imported {drafts} chapter from {source}", "Imported {drafts} chapters from {source}", { drafts: drafts.length, source }));
    };

    /** Everything besides the chapters that a finished book needs, gathered from the project and the app's own files. */
    const dressing = async (current: Project, store: ProjectStore | null) => {
      const page = resolvePage(current.theme.page);
      const accent = currentAppearance().accent;
      // Titles are measured in the text's typeface, so it has to be in first.
      const face = fontById(page.font);
      if (face.faces) await Promise.all(["", "italic ", "bold "].map((style) => document.fonts.load(t("{style}16px {stack}", { style, stack: face.stack })).catch(() => undefined)));
      const art = await loadBookArt(page, { ink: INK, accent });
      return { page, accent, art, front: await withMaps(await withLogo(quotePages(frontPages(current), current.quotes), store), store), back: await withMaps(quotePages(backPages(current), current.quotes), store), pages: pagePlan(current), language: bookLanguage(current) };
    };

    /** The pictures in these chapters, read from the book's folder. The writer is told of any whose file is gone. */
    const chapterPictures = async (book: BookChapter[], store: ProjectStore | null): Promise<Record<string, Uint8Array>> => {
      const names = new Set(book.flatMap((chapter) => chapter.blocks.flatMap((block) => (block.type === "picture" ? [block.src] : []))));
      const found: Record<string, Uint8Array> = {};
      for (const name of names) {
        const bytes = await store?.readBytes(name).catch(() => null);
        if (bytes) found[name] = bytes;
      }
      const lost = names.size - Object.keys(found).length;
      if (lost) notify(tn(lost, "A picture’s file is missing, so it was left out.", "{lost} pictures’ files are missing, so they were left out.", { lost }));
      return found;
    };

    /** The ebook cover, if the book has one and the writer hasn't left it out of exports. */
    const exportCover = async (current: Project, store: ProjectStore | null): Promise<Uint8Array | undefined> =>
      coverInExports(current) ? ((await store?.readBytes(COVER_FILE).catch(() => null)) ?? undefined) : undefined;

    /** The copyright page's logo, read from the book's folder. A logo whose file is gone is left out, and the writer is told. */
    const withLogo = async (front: BookPage[], store: ProjectStore | null): Promise<BookPage[]> =>
      Promise.all(
        front.map(async (item) => {
          if (!item.logo) return item;
          const bytes = await store?.readBytes(item.logo.file).catch(() => null);
          if (bytes) return { ...item, logo: { ...item.logo, bytes } };
          notify(t("The publisher logo “{name}” is missing and was left out. Choose it again on the copyright page.", { name: item.logo.name }));
          return { ...item, logo: undefined };
        }),
      );

    /** The maps page's pictures, with their pins drawn on. A map whose picture is gone is left out, and the writer is told. */
    const withMaps = async (front: BookPage[], store: ProjectStore | null): Promise<BookPage[]> => {
      const pages = await Promise.all(
        front.map(async (item) => {
          if (!item.maps) return item;
          const drawn = await Promise.all(
            item.maps.map(async (map) => {
              const bytes = map.svg ? new Uint8Array() : await store?.readBytes(map.file).catch(() => null);
              const picture = bytes && (await drawMap(map, bytes).catch(() => null));
              if (picture) return [{ ...map, bytes: picture }];
              notify((map.chart ? t("The picture of the chart “{name}” is missing, so it was left out. Add it again in the Story Bible.", { name: map.name || t("Untitled") }) : t("The picture of the map “{name}” is missing, so it was left out. Add it again in the Story Bible.", { name: map.name || t("Untitled") })));
              return [];
            }),
          );
          return { ...item, maps: drawn.flat() };
        }),
      );
      return pages.filter((item) => !item.maps || item.maps.length > 0);
    };

    /** The drop cap's font, to carry inside a file. Nothing if drop caps are off or use a font of the computer's own. */
    const loadDropFont = async (page: PageStyle): Promise<Uint8Array | undefined> => {
      const font = page.dropCap === "off" ? undefined : dropLetter(page, "A").font;
      if (!font?.file) return undefined;
      const response = await fetch(dropFontUrl(font));
      if (!response.ok) throw new Error(t("The drop cap font could not be loaded."));
      return new Uint8Array(await response.arrayBuffer());
    };

    /** The text's typeface, to carry inside a file. Nothing for one of the computer's own, or one whose maker doesn't allow it. */
    const loadTextFont = async (page: PageStyle): Promise<TextFile[]> =>
      Promise.all(
        (fontById(page.font).faces ?? [])
          .filter((face) => !face.sealed)
          .map(async ({ style, url }) => {
            const response = await fetch(url.startsWith("blob:") ? url : `${import.meta.env.BASE_URL}${url}`);
            if (!response.ok) throw new Error(t("The book’s typeface could not be loaded."));
            return { style, bytes: new Uint8Array(await response.arrayBuffer()) };
          }),
      );

    /** The scene marks font, when the book's scene break is a typed mark that needs it. */
    const loadSceneFont = async (page: PageStyle): Promise<Uint8Array | undefined> => {
      if (!needsSceneFont(page)) return undefined;
      const response = await fetch(sceneFontUrl());
      if (!response.ok) throw new Error(t("The scene break font could not be loaded."));
      return new Uint8Array(await response.arrayBuffer());
    };

    /** Puts a report together. The Insights one reads the book afresh, so it never shows figures from before the last edit. */
    const makeReport = async (kind: ReportKind): Promise<Report | null> => {
      const { project: book, texts: prose } = live.current;
      if (!book) return null;
      if (kind === "outline") {
        const { outlineReport } = await import("../model/outlineReport");
        return outlineReport(book, prose);
      }
      const input = statsInput(book, prose);
      const history = recorder.current?.snapshot() ?? null;
      const [{ insightsReport }, stats, notes, chain] = await Promise.all([
        import("../model/insightsReport"),
        analyzeStats(input, "report"),
        // The rest of the report is worth having even if the line notes fail.
        analyzeBook(input).catch((reason: unknown) => ({ findings: [], note: reason instanceof Error ? reason.message : t("Blue Pencil could not read this book.") })),
        history ? verifyLog(history.log) : undefined,
      ]);
      const dismissed = new Set(book.dismissedNotes ?? []);
      const findings = notes.findings.filter((finding) => !dismissed.has(noteKey(finding)));
      return insightsReport({ project: book, texts: live.current.texts, stats, findings, findingsNote: notes.note, history, chain });
    };

    const downloadBook = async (kind: Exclude<ChapterFormat, "pdf">, part?: BookPart) => {
      const current = live.current;
      if (!current.project) return;
      const whole = current.project;
      const project = part ? onlyChapters(whole, part.ids, part.pages) : whole;
      const book = bookFromProject(project, current.texts, kind === "review");
      const slug = fileName(part ? partTitle(project) : whole.title);
      try {
        if (kind === "markdown") {
          const { buildMarkdown } = await import("../model/exportMarkdown");
          const markdown = buildMarkdown(project, current.texts);
          await saveBytes(`${slug}.md`, new TextEncoder().encode(markdown), "text/markdown");
          notify(t("Exported a Markdown file"));
          return;
        }
        const { page, accent, art, front, back, language } = await dressing(project, current.store);
        const cover = part && !part.pages ? undefined : await exportCover(project, current.store);
        const pictures = await chapterPictures(book, current.store);
        if (kind === "epub") {
          const { buildEpub } = await import("../model/exportEpub");
          const bytes = await buildEpub(project.title, book, { info: part ? { ...whole.ebook, id: undefined } : whole.ebook, front, back, author: bookAuthor(whole), page, accent, art, dropFont: await loadDropFont(page), sceneFont: await loadSceneFont(page), textFont: await loadTextFont(page), cover, pictures });
          await saveBytes(`${slug}.epub`, bytes, "application/epub+zip");
        } else {
          const { buildDocx } = await import("../model/exportDocx");
          const design = kind === "docx" ? { page, accent, art, dropFont: await loadDropFont(page), sceneFont: await loadSceneFont(page), textFont: await loadTextFont(page) } : undefined;
          const submission = kind === "manuscript" ? submissionOf(whole, bookAuthor(whole), savedContact().contact) : undefined;
          const bytes = await buildDocx(project.title, book, submission ? { submission, language } : kind === "review" ? { review: true, pictures, language } : { front, back, design, cover, pictures, language });
          // What was sent, so that what comes back can be told from work done since.
          if (kind === "review" && current.store) await snapshotChapters(current.store, current.texts, book.map((chapter) => chapter.id), REVIEW_SNAPSHOT, true);
          await saveBytes(kind === "docx" ? `${slug}.docx` : `${slug}-${kind}.docx`, bytes, DOCX_TYPE);
        }
        notify(kind === "epub" ? (part ? t("Exported an EPUB") : t("Exported an EPUB for KDP")) : kind === "manuscript" ? t("Exported a Word file in Standard Manuscript Format") : kind === "review" ? t("Exported a review copy") : t("Exported a Word file"));
      } catch (reason) {
        fail(reason, t("Could not export."));
      }
    };

    const layOutBook: StudioActions["openPrint"] = async (trim, layout = "book", mode = "kdp", onCover = false, part) => {
      const current = live.current;
      if (!current.project) return;
      try {
        const project = part ? onlyChapters(current.project, part.ids, part.pages) : current.project;
        const { title } = project;
        const book = bookFromProject(project, current.texts);
        const parts = await dressing(project, current.store);
        const nextTrim = trim ?? (mode === "regular" ? (current.project.print?.sheet ?? "letter") : (current.project.print?.trim ?? "trade"));
        const nextLayout = mode === "regular" ? "page" : layout;
        // Read whether or not it is wanted, since the preview can turn it on and off.
        const cover = mode === "regular" && (!part || part.pages) ? ((await current.store?.readBytes(COVER_FILE).catch(() => null)) ?? undefined) : undefined;
        const urls = Object.fromEntries(picturesIn(book.map((chapter) => current.texts[chapter.id] ?? "")).map((path) => [path, pictureUrl(path) ?? ""]));
        setPrint({ kind: "book", mode, trim: nextTrim, layout: nextLayout, onCover, cover, part, html: buildPrintHtml(title, book, nextTrim, { ...parts, layout: nextLayout, headers: mode === "kdp" ? current.project.print?.headers : undefined, artUrl: printArtUrl, pictures: urls }) });
      } catch (reason) {
        fail(reason, t("Could not lay out the book."));
      }
    };

    return {
      setView: (next) => setViewState(next),
      selectChapter: (id, options) => {
        activate(id);
        if (options?.scroll) {
          setViewState((now) => (!onPad(id) ? "manuscript" : padBeside() && now !== "scratchpad" ? now : "scratchpad"));
          // The chapter's editor puts the cursor at its start and scrolls its title to the top. The scratchpad goes on from its end.
          requestCaret(id, id === PAD ? { kind: "edge", side: "bottom" } : { kind: "start" });
        }
      },
      openPage,
      dismissError: () => setError(null),
      notify,
      dismissToast: (id) => setToasts((current) => current.filter((toast) => toast.id !== id)),
      undo,
      redo,
      getHistory: () => recorder.current?.snapshot() ?? null,
      undoIfNewer: () => {
        settleTyping();
        const top = live.current.undoStack[live.current.undoStack.length - 1];
        if (!top || top.at < lastProseAt.current) return false;
        undo();
        return true;
      },
      cancelImport: () => {
        setImportPrompt(null);
        setNotePrompt(null);
        setTitlePrompt(null);
      },
      confirmImport: (level) => {
        const prompt = live.current.importPrompt;
        if (!prompt) return;
        setImportPrompt(null);
        importDocument(prompt.blocks, level, prompt.name);
      },
      closePrint: () => {
        setPrint(null);
        dropPrintArt();
      },
      toggleGroup: (group) => setGroups((current) => ({ ...current, [group]: !current[group] })),
      selectFinding: (finding) => {
        setSelectedFindingId(finding.id);
        setSpotlightState(null);
        if (!finding.chapterId) return;
        openPage(finding.chapterId);
        requestCaret(finding.chapterId, { kind: "note", finding });
      },
      dismissNote: (finding) => {
        const current = live.current.project;
        if (!current) return;
        const key = noteKey(finding);
        const dismissed = current.dismissedNotes ?? [];
        if (dismissed.includes(key)) return;
        commit({ ...current, dismissedNotes: [...dismissed, key] }, undefined, { label: t("dismissing a note") });
        notify(t("Note dismissed"), { action: { label: t("Undo"), run: undo } });
      },
      restoreNotes: () => {
        const current = live.current.project;
        if (!current || !current.dismissedNotes?.length) return;
        const count = current.dismissedNotes.length;
        commit({ ...current, dismissedNotes: [] }, undefined, { label: t("restoring notes") });
        notify(tn(count, "1 dismissed note is back", "{count} dismissed notes are back", { count }));
      },
      dismissCallout: (key) => {
        const current = live.current.project;
        if (!current) return;
        const dismissed = current.dismissedCallouts ?? [];
        if (dismissed.includes(key)) return;
        commit({ ...current, dismissedCallouts: [...dismissed, key] }, undefined, { label: t("dismissing a suggestion") });
        notify(t("Suggestion hidden for this book"), { action: { label: t("Undo"), run: undo } });
      },
      restoreCallouts: () => {
        const current = live.current.project;
        if (!current || !current.dismissedCallouts?.length) return;
        const count = current.dismissedCallouts.length;
        commit({ ...current, dismissedCallouts: [] }, undefined, { label: t("restoring suggestions") });
        notify(tn(count, "1 hidden suggestion is back", "{count} hidden suggestions are back", { count }));
      },
      showNote: (finding) => {
        setSelectedFindingId(finding.id);
        setViewState("analysis");
        setNoteFocus({ id: finding.id, at: Date.now() });
      },
      setSpotlight: (next, options) => {
        if (!next) {
          setSpotlightState(null);
          return;
        }
        setSelectedFindingId(null);
        setBookPage(null);
        // The find bar in the manuscript steps to the first match from here.
        setSpotlightState((previous) => ({
          origin: "insight",
          label: next.label,
          terms: next.terms,
          query: previous?.query ?? "",
          caseSensitive: false,
          wholeWord: true,
          replace: false,
          startChapterId: options?.chapterId ?? null,
          serial: (previous?.serial ?? 0) + 1,
          returnTo: options?.returnTo,
        }));
        setViewState("manuscript");
      },
      openFind: (query, replace) => {
        setBookPage(null);
        setSelectedFindingId(null);
        setSpotlightState((previous) => ({
          origin: "find",
          label: "",
          terms: [],
          query: query ?? (previous?.origin === "find" ? previous.query : ""),
          caseSensitive: previous?.origin === "find" ? previous.caseSensitive : false,
          wholeWord: previous?.origin === "find" ? previous.wholeWord : false,
          replace: replace ?? (previous?.origin === "find" && previous.replace),
          startChapterId: null,
          serial: (previous?.serial ?? 0) + 1,
        }));
        setViewState("manuscript");
      },
      updateFind: (patch) => setSpotlightState((previous) => (previous ? { ...previous, origin: "find", ...patch } : previous)),
      openSample: () => {
        const sample = createSample();
        const nextStore = memoryStore();
        void saveStudio(nextStore, sample.project, sample.texts).then(() => {
          adopt(nextStore, sample.project, sample.texts, t("Sample book is open in memory."));
        });
      },
      newProject: async (title, shelfId, dress) => {
        try {
          const name = title.trim() || t("Untitled");
          const createdFolder = await createLibraryProject(name);
          const created = createEmptyProject(name);
          const nextStore = libraryStore(createdFolder);
          await saveStudio(nextStore, created.project, created.texts);
          await dress?.(nextStore);
          if (shelfId) {
            const shelves = await listShelves();
            if (shelves.some((shelf) => shelf.id === shelfId)) await saveShelves(moveBookToShelf(shelves, createdFolder.id, shelfId));
          }
          adopt(nextStore, created.project, created.texts, t("Created {title}.", { title: created.project.title }));
          setLibraryId(createdFolder.id);
          refreshProjects();
        } catch (reason) {
          fail(reason, t("Could not create a project."));
        }
      },
      openTutorial: async (start) => {
        try {
          if (!(await putAway())) return;
          setNotesPanel({ open: false });
          const created = start === "practice" ? createPracticeDraft() : createEmptyProject(start === "own" ? "My Manuscript" : "My Draft");
          const createdFolder = await createLibraryProject(created.project.title);
          const nextStore = libraryStore(createdFolder);
          await saveStudio(nextStore, created.project, created.texts);
          adopt(nextStore, created.project, created.texts, t("Created {title}.", { title: created.project.title }));
          setLibraryId(createdFolder.id);
          const { runs } = tutorial();
          setTutorial({ ...tutorial(), offered: true, runs: { ...runs, [partOf(start)]: { status: "going", start, ...(start === "own" && runs.polish?.start === "practice" && runs.polish.status === "done" && { again: true }), made: created.project.createdAt, book: createdFolder.id, scene: FIRST[start], before: marksOf(created.project, created.texts) } } });
          refreshProjects();
        } catch (reason) {
          fail(reason, t("Could not open the tutorial."));
        }
      },
      openLesson: async (id, { book, then } = {}) => {
        try {
          if (lessonById(id)?.home) {
            if (live.current.project) await actions.closeProject();
            return startLesson(id, then);
          }
          if (!live.current.project) {
            const { runs, draft } = tutorial();
            const kept = [book, draft, runs.polish?.start === "practice" ? runs.polish.book : undefined].find((item) => item && live.current.projects.some((project) => project.id === item));
            if (kept) await actions.openLibraryProject(kept);
            else {
              const { project, texts } = createPracticeDraft();
              const folder = await createLibraryProject(project.title);
              const nextStore = libraryStore(folder);
              await saveStudio(nextStore, project, texts);
              adopt(nextStore, project, texts, t("Created {title}.", { title: project.title }));
              setLibraryId(folder.id);
              setTutorial({ ...tutorial(), offered: true, draft: folder.id });
              refreshProjects();
            }
          }
          // The bar of the last search takes the place of the toolbar, and of the revision passes.
          actions.setSpotlight(null);
          stopReading();
          exitMinimal();
          setNotesPanel({ open: false });
          startLesson(id, then);
        } catch (reason) {
          fail(reason, t("Could not open the lesson."));
        }
      },
      resumeTutorial: async (part) => {
        const run = tutorial().runs[part];
        if (!run?.book) return;
        try {
          if (atHome(run.scene)) {
            if (live.current.project) await actions.closeProject();
            const before = tutorial();
            return setTutorial({ ...before, runs: { ...before.runs, [part]: { ...run, status: "going" } } });
          }
          if (live.current.libraryId !== run.book) {
            if (!(await putAway())) return;
            await actions.openLibraryProject(run.book);
          }
          if (live.current.project?.createdAt !== run.made) return;
          const before = tutorial();
          setTutorial({ ...before, runs: { ...before.runs, [part]: { ...run, status: "going" } } });
        } catch (reason) {
          fail(reason, t("Could not open the tutorial."));
        }
      },
      newScript: async (title, source, novel) => {
        try {
          const name = (source?.titlePage.title ?? title).replace(/\s+/g, " ").trim() || t("Untitled");
          const createdFolder = await createLibraryProject(name);
          const created = createEmptyProject(name);
          const [chapter] = created.project.chapters;
          const { title: _title, ...page } = source?.titlePage ?? {};
          // A script that came with a title page keeps to it; a new one starts with the writer's own details.
          const titlePage = { ...emptyTitlePage(name), ...(source ? {} : savedContact()), ...page };
          const along = novel && broughtAlong(novel.project);
          const project: Project = { ...created.project, ...along?.more, kind: "screenplay", chapters: [{ ...chapter, title: t("Script"), filename: "001-script.md" }], script: { titlePage, showTitlePage: true, ...(source ? { pages: layOut(source.lines).pages.length, scenes: scenesOf(source.lines).length } : {}), ...(source?.omitted.length ? { omitted: source.omitted } : {}) } };
          const nextStore = libraryStore(createdFolder);
          const words = { [chapter.id]: source ? buildFountain(source.lines).trim() : "" };
          for (const path of along?.pictures ?? []) {
            const bytes = await novel!.store.readBytes(path).catch(() => null);
            if (bytes) await nextStore.writeBytes(path, bytes);
          }
          await saveStudio(nextStore, project, words);
          adopt(nextStore, project, words, source && !novel ? t("Imported {name}", { name }) : t("Created {name}", { name }));
          setLibraryId(createdFolder.id);
          refreshProjects();
        } catch (reason) {
          fail(reason, t("Could not create a screenplay."));
        }
      },
      bundleShelf: async (title, bookIds, shelfId) => {
        try {
          const name = title.trim() || t("Omnibus");
          if (bookIds.length < 2) throw new Error(t("An omnibus needs at least two books."));
          if (live.current.libraryId && bookIds.includes(live.current.libraryId)) {
            settleTyping();
            await saver.current?.flush();
          }
          const listing = await listLibrary();
          const books = [];
          const stores: ProjectStore[] = [];
          for (const id of bookIds) {
            const listed = listing.projects.find((item) => item.id === id);
            if (!listed) throw new Error(t("One of those books is no longer in the library."));
            stores.push(libraryStore(listed));
            books.push(await loadStudio(stores[stores.length - 1]));
          }
          const bundled = bundleOmnibus(name, books);
          const createdFolder = await createLibraryProject(name);
          const nextStore = libraryStore(createdFolder);
          await copyPictures(picturesIn(Object.values(bundled.texts)), nextStore, stores);
          // Once the omnibus is open, it takes along the message designs its words use.
          await Promise.all(books.map(({ project: book }, at) => holdBook(book, stores[at])));
          await saveStudio(nextStore, bundled.project, bundled.texts);
          if (shelfId) {
            const state = await listShelfState();
            if (state.shelves.some((shelf) => shelf.id === shelfId)) {
              await saveShelfState({ shelves: moveBookToShelf(state.shelves, createdFolder.id, shelfId), order: state.order });
            }
          }
          adopt(nextStore, bundled.project, bundled.texts, t("Created {title}.", { title: bundled.project.title }));
          setLibraryId(createdFolder.id);
          refreshProjects();
        } catch (reason) {
          fail(reason, t("Could not make the omnibus."));
        }
      },
      renameProject: async (title, id) => {
        const name = title.trim();
        if (!name) return;
        try {
          const current = live.current;
          const libraryId = id ?? current.libraryId;
          if (current.project && (!id || id === current.libraryId)) {
            commit({ ...current.project, title: name }, undefined, { label: t("book rename") });
          }
          if (libraryId) await renameLibraryProject(libraryId, name);
          refreshProjects();
        } catch (reason) {
          fail(reason, t("Could not rename that book."));
        }
      },
      closeProject: async () => {
        const current = live.current;
        if (current.store?.kind === "memory") {
          const ok = window.confirm(t("This book is only in memory. Close it without saving?"));
          if (!ok) return;
        }
        try {
          settleTyping();
          await settleSeries();
          await saver.current?.flush();
          await recorder.current?.flush();
          if (current.backupId) await makeBackup(current.backupId, "close");
        } catch {
          // The saver reports its own errors; closing should still work.
        }
        reset();
        refreshProjects();
      },
      openLibraryProject: async (id) => {
        try {
          const listing =
            live.current.projects.find((item) => item.id === id) ?? (await listLibrary()).projects.find((item) => item.id === id);
          if (!listing) throw new Error(t("That project is no longer in the Novel Surgeon folder."));
          // The last book may still be telling this one what changed.
          await settleSeries();
          const nextStore = libraryStore(listing);
          // Copied before today's first change, while it is read. A book that can't be copied still opens.
          const [loaded] = await Promise.all([loadStudio(nextStore), makeBackup(listing.id, "daily").catch(() => undefined)]);
          adopt(nextStore, loaded.project, loaded.texts, t("Opened {title}", { title: loaded.project.title }));
          setLibraryId(listing.id);
        } catch (reason) {
          fail(reason, t("Could not open that project."));
        }
      },
      makeBackup: async (id) => {
        try {
          if (live.current.backupId === id) {
            settleTyping();
            await saver.current?.flush();
            await recorder.current?.flush();
          }
          notify((await makeBackup(id, "asked")) ? t("Backed up") : t("Nothing has changed since the last backup"));
        } catch (reason) {
          fail(reason, t("Could not back up that book."));
        }
      },
      restoreBackup: async (id, stamp) => {
        const open = live.current.backupId === id;
        try {
          if (open) {
            settleTyping();
            await saver.current?.flush();
            // Nothing of the open book may be written after its files are replaced.
            await recorder.current?.dispose();
            recorder.current = null;
            saver.current?.dispose();
            saver.current = null;
          }
          await restoreBackup(id, stamp);
        } catch (reason) {
          // The book is as it was; open it again so it saves again.
          if (open) await reopen(id);
          fail(reason, t("Could not restore that backup."));
          return false;
        }
        if (open) await reopen(id);
        refreshProjects();
        notify(t("Restored the backup. The book as it was is in Backups too."));
        return true;
      },
      copyBackup: async (id, stamp) => {
        try {
          const made = await copyBackup(id, stamp);
          if (live.current.project) await actions.closeProject();
          refreshProjects();
          await actions.openLibraryProject(made.id);
          return true;
        } catch (reason) {
          fail(reason, t("Could not open that backup."));
          return false;
        }
      },
      deleteProject: async (id) => {
        try {
          if (live.current.libraryId === id) reset();
          const title = live.current.projects.find((book) => book.id === id)?.title ?? t("Book");
          const entry = await deleteLibraryProject(id);
          refreshProjects();
          notify(t("Moved “{title}” to Deleted", { title }), entry ? {
            action: {
              label: t("Undo"),
              run: () => {
                void restoreFromBin([entry]).then(() => refreshProjects());
              },
            },
          } : undefined);
        } catch (reason) {
          fail(reason, t("Could not delete that project."));
        }
      },
      refreshProjects,
      openProject: async () => {
        try {
          const choose = folderChooser();
          if (choose) {
            const folder = await choose(t("Open a book folder"));
            if (folder) await openOutside(folder);
            return;
          }
          const opened = await openFolderStore("");
          if (!opened) return;
          const loaded = await loadStudio(opened.store);
          adopt(opened.store, loaded.project, loaded.texts, t("Opened {title}", { title: loaded.project.title }));
        } catch (reason) {
          if (reason instanceof DOMException && reason.name === "AbortError") return;
          fail(reason, t("Could not open that folder."));
        }
      },
      saveNow: async () => {
        try {
          await saver.current?.flush();
          notify(live.current.store?.kind === "memory" ? t("In memory only.") : t("Saved"));
        } catch (reason) {
          fail(reason, t("Could not save the project."));
        }
      },
      saveAll: async () => {
        try {
          settleTyping();
          await settleSeries();
          await saver.current?.flush();
          return true;
        } catch (reason) {
          fail(reason, t("Could not save the project."));
          return false;
        }
      },
      saveToFolder: async () => {
        const current = live.current;
        // One copy per click, however fast the clicks (or Enter presses) come.
        if (!current.store || !current.project || current.store.kind !== "memory" || savingToFolder.current) return;
        savingToFolder.current = true;
        try {
          const createdFolder = await createLibraryProject(current.project.title);
          const nextStore = libraryStore(createdFolder);
          await saveStudio(nextStore, current.project, current.texts);
          const assets = await current.store.list(ASSETS_DIR);
          await Promise.all(
            assets.map(async (name) => {
              const bytes = await current.store!.readBytes(`${ASSETS_DIR}/${name}`);
              if (bytes) await nextStore.writeBytes(`${ASSETS_DIR}/${name}`, bytes);
            }),
          );
          for (const { path, text } of await snapshotFiles(current.store, current.project.chapters.map((chapter) => chapter.id))) await nextStore.writeText(path, text);
          // Edits typed while the copy was being written are kept and saved right after.
          const latest = live.current;
          adopt(nextStore, current.project, current.texts, t("Saved as {title}", { title: createdFolder.title }), true);
          if (latest.project && (latest.project !== current.project || latest.texts !== current.texts)) {
            setProject(latest.project);
            setTexts(latest.texts);
            live.current = { ...live.current, project: latest.project, texts: latest.texts };
            saver.current?.schedule(0);
          }
          setLibraryId(createdFolder.id);
          refreshProjects();
        } catch (reason) {
          fail(reason, t("Could not save the folder."));
        } finally {
          savingToFolder.current = false;
        }
      },
      importFile: async (file) => {
        if (!live.current.project) {
          setError(t("Open or create a book first."));
          return;
        }
        try {
          const blocks = await blocksFromFile(file.name, await file.arrayBuffer());
          const preview = previewSplit(blocks);
          if (preview.auto && preview.choices[0]) {
            importDocument(blocks, preview.choices[0].level, file.name);
            return;
          }
          if (oneChapterOnly(blocks, preview)) {
            importDocument(blocks, 0, file.name);
            return;
          }
          setImportPrompt({ name: file.name, blocks, preview });
        } catch (reason) {
          fail(reason, t("Could not read {name}.", { name: file.name }));
        }
      },
      importFiles: async (files) => {
        const home = files.filter((file) => file.name.toLowerCase().endsWith(BOOK_FILE_EXTENSION));
        if (home.length) {
          if (home.length < files.length) setError(t("Import phone files separately from other files."));
          else for (const file of home) await actions.importFromPhone(file);
          return;
        }
        if (files.length === 1) {
          await actions.importFile(files[0]);
          return;
        }
        if (!live.current.project || files.length === 0) {
          if (!live.current.project) setError(t("Open or create a book first."));
          return;
        }
        const ordered = naturalOrder(files);
        const read = await Promise.all(
          ordered.map(async (file) => {
            try {
              return pieceFromBlocks(file.name, await blocksFromFile(file.name, await file.arrayBuffer()));
            } catch {
              return file.name;
            }
          }),
        );
        const found = read.filter((item): item is ImportPiece => typeof item !== "string");
        const failed = read.filter((item): item is string => typeof item === "string");
        if (failed.length) setError(t("Could not read {failed}. The other files were imported.", { failed: failed.join(", ") }));
        if (found.length === 0) return;
        const singles = found.filter((piece) => piece.kind === "chapter");
        const headings = singles.map((piece) => piece.title);
        const names = singles.map((piece) => titleFromFilename(piece.source));
        askTitles(begun() ? [{ label: t("Document names"), titles: names }, { label: t("Headings"), titles: headings }] : [{ label: t("Headings"), titles: headings }], (titles) => {
        const pieces = found.map((piece) => (piece.kind === "chapter" ? { ...piece, title: titles[singles.indexOf(piece)] } : piece));
        const chapters = pieces.flatMap((piece) => (piece.kind === "act" ? piece.chapters.map((chapter) => chapter.markdown) : [piece.markdown]));
        askNotes(chapters, t("{pieces} files", { pieces: pieces.length }), (how) => {
        const current = live.current;
        if (!current.project) return;
        const empty = !Object.values(current.texts).some((text) => text.trim());
        const imported = settleNotes(importPiecesIntoProject(current.project, pieces, current.texts, empty), current.texts, how);
        if (empty) imported.project = respectNumbers(imported.project);
        recorder.current?.imported(live.current.texts, imported.texts);
        commit(imported.project, imported.texts, { label: t("import of {pieces} files", { pieces: pieces.length }) });
        const firstNew = imported.project.chapters.find((chapter) => !current.project?.chapters.some((item) => item.id === chapter.id));
        activate(firstNew?.id ?? manuscriptOrder(imported.project)[0] ?? null);
        setViewState("manuscript");
        const actNote = imported.acts ? tn(imported.acts, ", {acts} as new act", ", {acts} as new acts", { acts: imported.acts }) : "";
        notify(tn(imported.chapters, "Imported {pieces} files: {chapters} chapter{actNote}", "Imported {pieces} files: {chapters} chapters{actNote}", { pieces: pieces.length, chapters: imported.chapters, actNote }), {
          action: { label: t("Undo"), run: undo },
        });
        });
        });
      },
      updateText: (id, prose) => {
        lastProseAt.current = Date.now();
        if (id === PAD) {
          const { project: book } = live.current;
          if (!book || padProse(book.pad ?? "") === prose) return;
          const next = { ...book, pad: prose || undefined };
          live.current = { ...live.current, project: next };
          setProject(next);
          if (live.current.redoStack.length) setRedoStack([]);
          saver.current?.schedule(500);
          return;
        }
        const before = live.current.texts[id] ?? "";
        recorder.current?.edit(before, prose);
        const nextTexts = { ...live.current.texts, [id]: prose };
        live.current = { ...live.current, texts: nextTexts };
        setTexts(nextTexts);
        // New words are a new direction: redoing what came before them would throw them away.
        if (before !== prose && live.current.redoStack.length) setRedoStack([]);
        // Notes pinned in this chapter move with their words. Not an undo step of its own.
        const { project: book } = live.current;
        const moved = book && touch(carryPins(book, id, before, prose), { [id]: before }, { [id]: prose });
        if (moved && moved !== book) {
          live.current = { ...live.current, project: moved };
          setProject(moved);
        }
        // A beat shown in a scene that now has words was written over: it stops showing, and stays in the outline.
        const settled = live.current.project && settleBeats(live.current.project, id, before, prose);
        if (settled && settled !== live.current.project) {
          live.current = { ...live.current, project: settled };
          setProject(settled);
        }
        const latest = live.current.project;
        if (latest) {
          const counted = withDayCount(latest, nextTexts);
          if (counted !== latest) {
            live.current = { ...live.current, project: counted };
            setProject(counted);
          }
        }
        saver.current?.schedule(500);
      },
      changeProject: (recipe, options) => {
        const current = live.current.project;
        if (!current) return;
        commit(recipe(current), undefined, options);
      },
      createChapter: (afterId, actId) => {
        const current = live.current;
        if (!current.project) return null;
        const added = addChapter(current.project, undefined, actId);
        let next = added.project;
        // Next to the open chapter; from Cut Content (which is in no act) it goes at the end instead.
        if (afterId && next.acts.some((act) => act.chapterIds.includes(afterId))) {
          next = {
            ...next,
            acts: next.acts.map((act) => {
              if (!act.chapterIds.includes(afterId)) return { ...act, chapterIds: act.chapterIds.filter((id) => id !== added.id) };
              const ids = act.chapterIds.filter((id) => id !== added.id);
              ids.splice(ids.indexOf(afterId) + 1, 0, added.id);
              return { ...act, chapterIds: ids };
            }),
          };
        }
        commit(next, { ...current.texts, [added.id]: "" }, { label: t("new chapter") });
        activate(added.id);
        return added.id;
      },
      createChapterFromText: (text, afterId) => {
        const current = live.current;
        if (!current.project) return null;
        const added = addChapter(current.project);
        let next = added.project;
        if (afterId && next.acts.some((act) => act.chapterIds.includes(afterId))) {
          next = {
            ...next,
            acts: next.acts.map((act) => {
              if (!act.chapterIds.includes(afterId)) return { ...act, chapterIds: act.chapterIds.filter((id) => id !== added.id) };
              const ids = act.chapterIds.filter((id) => id !== added.id);
              ids.splice(ids.indexOf(afterId) + 1, 0, added.id);
              return { ...act, chapterIds: ids };
            }),
          };
        }
        commit(next, { ...current.texts, [added.id]: text.trim() }, { label: t("new chapter") });
        activate(added.id);
        return added.id;
      },
      createLoosePage: (text, title) => {
        const current = live.current;
        if (!current.project) return null;
        const kept = keepProse(current.project, current.texts, "loose", text, title);
        commit(kept.project, kept.texts, { label: t("new loose page") });
        return kept.id!;
      },
      appendChapter: (text) => {
        const current = live.current;
        if (!current.project) return null;
        const kept = keepProse(current.project, current.texts, "chapter", text);
        commit(kept.project, kept.texts, { label: t("new chapter") });
        return kept.id!;
      },
      appendOutline: (list) => {
        const current = live.current;
        if (!current.project) return false;
        const kept = keepOutline(current.project, current.texts, list, outlineAs());
        if (kept.project === current.project) return false;
        commit(kept.project, kept.texts, { label: t("adding to the outline") });
        // The blank chapter that made way may have been the open one.
        const { activeChapterId } = live.current;
        if (activeChapterId && !kept.project.chapters.some((chapter) => chapter.id === activeChapterId)) activate(manuscriptOrder(kept.project)[0]);
        return true;
      },
      newPadPage: () => {
        const current = live.current;
        const kept = current.project && turnPad(current.project, current.texts);
        if (!kept) return null;
        commit(kept.project, kept.texts, { label: t("a new scratchpad page") });
        return kept.id!;
      },
      addPageTo: (chapterId, pageId) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        const chapter = book?.chapters.find((item) => item.id === chapterId);
        if (!book || !chapter) return;
        const title = chapter.title.trim() || t("Untitled chapter");
        const label = t("adding a page to {title}", { title });
        if (pageId === PAD) {
          const words = padProse(book.pad ?? "");
          if (!words) return;
          const before = prose[chapterId] ?? "";
          rewrite({ [chapterId]: applyEdits(before, [diffEdit(before, [before.trim(), words].filter(Boolean).join("\n\n"))]) }, label, (project) => ({ ...project, pad: undefined }));
        } else {
          const { project: merged, prose: whole, change } = mergeProject(book, [chapterId, pageId], prose, false);
          const nextTexts = { ...prose, [chapterId]: whole };
          delete nextTexts[pageId];
          commit({ ...merged, cut: merged.cut?.filter((id) => id !== pageId), loose: merged.loose?.filter((id) => id !== pageId) }, nextTexts, { label, words: change });
          showWords(nextTexts);
        }
        notify(t("Added to the end of “{title}”", { title }), { action: { label: t("Undo"), run: undo } });
      },
      makePageChapter: (pageId) => {
        settleTyping();
        const { project: book, texts: prose, activeChapterId: open } = live.current;
        if (!book) return;
        const act = book.acts.find((item) => open && item.chapterIds.includes(open));
        const at = act ? act.chapterIds.indexOf(open!) + 1 : undefined;
        let id = pageId;
        if (pageId === PAD) {
          const words = padProse(book.pad ?? "");
          if (!words) return;
          const added = addChapter(book, undefined, act?.id);
          id = added.id;
          const placed = act ? dropChapter(added.project, id, { kind: "act", actId: act.id, index: at! }) : added.project;
          commit({ ...placed, pad: undefined }, { ...prose, [id]: words }, { label: t("making a chapter of the scratchpad") });
        } else commit(restoreChapter(book, pageId, act?.id, at), undefined, { label: t("making a chapter of a page") });
        openPage(id);
        requestCaret(id, { kind: "start" });
        notify(t("Now a chapter"), { action: { label: t("Undo"), run: undo } });
      },
      loosenChapter: (id) => {
        const { project: book, activeChapterId: open } = live.current;
        if (!book) return;
        const next = loosenChapter(book, id);
        commit(next, undefined, { label: t("moving a chapter to the scratchpad") });
        if (open === id) {
          const order = manuscriptOrder(book);
          const left = manuscriptOrder(next);
          activate(order.slice(0, order.indexOf(id)).reverse().find((item) => left.includes(item)) ?? left[0] ?? null);
        }
        notify(t("Moved to the Scratchpad"), { action: { label: t("Undo"), run: undo } });
      },
      makePrologueChapter: (id) => {
        const current = live.current.project;
        if (!current) return;
        const next = prologueToChapter(current, id);
        if (next !== current) commit(next, undefined, { label: t("making a chapter of the prologue") });
      },
      makeChapterPrologue: (id) => {
        const current = live.current.project;
        if (!current) return;
        const next = chapterToPrologue(current, id);
        if (next !== current) commit(next, undefined, { label: t("making a prologue") });
      },
      splitChapter: (id, before, after) => {
        // The last words typed go in first, so undoing the split does not undo them.
        const whole = joinProse(before, after);
        if (live.current.texts[id] !== whole) actions.updateText(id, whole);
        const { project: book, texts: prose } = live.current;
        if (!book) return null;
        const added = split(book, prose, id, before, [{ prose: after, glue: "" }], t("new chapter"));
        showWords(live.current.texts);
        activate(added[0]);
        requestCaret(added[0], { kind: "resume", block: 0 });
        return added[0];
      },
      splitChapterAt: (id, blocks) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        if (!book) return;
        const { before, parts } = cutAt(prose[id] ?? "", blocks);
        if (parts.length === 0) return;
        split(book, prose, id, before, parts, t("splitting a chapter"));
        showWords(live.current.texts);
        notify(t("Split into {parts} chapters", { parts: parts.length + 1 }), { action: { label: t("Undo"), run: undo } });
      },
      mergeChapters: (ids, scenes) => {
        settleTyping();
        const { project: book, texts: prose, activeChapterId: open, view: page } = live.current;
        if (!book || ids.length < 2) return;
        const { project: next, prose: whole, change } = mergeProject(book, ids, prose, scenes);
        const nextTexts = { ...prose, [ids[0]]: whole };
        for (const id of ids.slice(1)) delete nextTexts[id];
        commit(next, nextTexts, { label: t("merging chapters"), words: change });
        if (open && ids.includes(open)) {
          if (open === ids[0]) showWords(nextTexts);
          else {
            activate(ids[0]);
            const at = change.kind === "merge" ? change.parts.find((part) => part.id === open)!.from : 0;
            if (page === "manuscript") requestCaret(ids[0], { kind: "resume", block: parseProse(whole.slice(0, at)).length, prose: whole });
          }
        } else showWords(nextTexts);
        notify(t("Merged {ids} chapters", { ids: ids.length }), { action: { label: t("Undo"), run: undo } });
      },
      moveScene: (from, to) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        const move = book && moveScene(book, prose, from, to);
        if (!move) return;
        const nextTexts = { ...prose, ...Object.fromEntries(Object.entries(move.chapters).map(([id, { text }]) => [id, text])) };
        commit(move.project, nextTexts, { label: t("moving a scene"), words: move.change });
        if (Object.keys(move.chapters).length) {
          showWords(nextTexts);
          if (from.chapterId !== to.chapterId) notify(t("Moved the scene and its words"), { action: { label: t("Undo"), run: undo } });
        }
      },
      setAutoNumber: (on) => {
        const current = live.current.project;
        if (!current) return;
        const next = { ...current, autoNumber: on };
        commit(on ? numberChapters(next) : next, undefined, { label: t("chapter numbering") });
      },
      replaceMatches,
      replaceAll: (pattern, replacement, keepCase) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        if (!book) return;
        const matches = bookMatches(manuscriptOrder(book), prose, pattern);
        if (matches.length === 0) return;
        replaceMatches(matches, replacement, keepCase);
        const chapters = new Set(matches.map((match) => match.chapterId)).size;
        notify(tn(chapters, "Replaced {matches} in {chapters} chapter", "Replaced {matches} in {chapters} chapters", { matches: matches.length.toLocaleString(), chapters }), { action: { label: t("Undo"), run: undo } });
      },
      renameEntry: (entryId, pairs, skipped) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        const entry = book && entryById(book, entryId);
        if (!book || !entry) return 0;
        const { project: change, edits, count } = renameEverywhere(book, prose, entry, pairs, skipped);
        if (!count) return 0;
        const chapters = Object.fromEntries(Object.entries(edits).map(([id, list]) => [id, applyEdits(prose[id] ?? "", list)]));
        // Chapter files are named after their titles, which may have changed too.
        // What chapters said before each revision pass is renamed along with them, so the new name is not one of the pass's changes.
        rewrite(chapters, t("renaming “{name}”", { name: entry.name.trim() }), (project) => withFilenames(change(project)).project, true);
        return count;
      },
      reviseWords: (change, label) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        if (!book) return;
        const { project: revised, texts: changed } = change(book, prose);
        let next = revised;
        const nextTexts = { ...prose };
        const words: WordsChange = { kind: "edits", chapters: {} };
        for (const [id, after] of Object.entries(changed)) {
          const { text, back } = applyEdits(prose[id] ?? "", [diffEdit(prose[id] ?? "", after)]);
          next = carryPins(next, id, prose[id] ?? "", text);
          nextTexts[id] = text;
          words.chapters[id] = { after: text, back };
        }
        // Words that come back were written before: they are not today's writing.
        recorder.current?.imported(prose, nextTexts);
        commit(next, nextTexts, { label, words, revising: true });
        showWords(nextTexts);
      },
      swapVersion: (id) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        const swap = book && swapVersion(book, prose, id);
        if (!swap) return;
        const before = prose[swap.chapterId] ?? "";
        recorder.current?.imported({ [swap.chapterId]: before }, { [swap.chapterId]: swap.prose });
        rewrite({ [swap.chapterId]: applyEdits(before, [diffEdit(before, swap.prose)]) }, t("swapping versions"), (project) => ({ ...project, versions: swap.project.versions }));
        notify(t("Swapped"), { action: { label: t("Undo"), run: undo } });
      },
      snapshotBook: async (name) => {
        settleTyping();
        const { store: home, project: book, texts: prose } = live.current;
        if (!home || !book) return;
        try {
          await snapshotChapters(home, prose, manuscriptOrder(book), name);
        } catch (reason) {
          fail(reason, t("The chapters’ snapshots could not be saved."));
        }
      },
      rewriteChapter: (chapterId, prose, label, change) => {
        settleTyping();
        const before = live.current.texts[chapterId];
        if (before === undefined) return;
        recorder.current?.imported({ [chapterId]: before }, { [chapterId]: prose });
        rewrite({ [chapterId]: applyEdits(before, [diffEdit(before, prose)]) }, label, change);
      },
      restoreSnapshot: async (chapterId, snapshot) => {
        settleTyping();
        const { store: home } = live.current;
        const now = live.current.texts[chapterId];
        if (!home || now === undefined) return false;
        const label = snapshot.name || t("an earlier version");
        try {
          if (now.trim()) await saveSnapshot(home, chapterId, t("Before restoring “{label}”", { label }), now);
        } catch (reason) {
          fail(reason, t("Could not save the words that are there now, so nothing was restored."));
          return false;
        }
        const before = live.current.texts[chapterId];
        // Another book was opened, or the chapter went, while that was being written.
        if (live.current.store !== home || before === undefined) return false;
        recorder.current?.imported({ [chapterId]: before }, { [chapterId]: snapshot.prose });
        const { text, back } = applyEdits(before, [diffEdit(before, snapshot.prose)]);
        rewrite({ [chapterId]: { text, back } }, t("restoring a snapshot"));
        notify(t("Restored “{label}”", { label }), { action: { label: t("Undo"), run: undo } });
        return true;
      },
      cutPassage: (chapterId, from, to) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        const before = prose[chapterId] ?? "";
        const title = book?.chapters.find((chapter) => chapter.id === chapterId)?.title ?? "";
        const cut = cutPassage(before, chapterId, title, from, to);
        if (!cut) return;
        const { text, back } = applyEdits(before, [diffEdit(before, cut.prose)]);
        rewrite({ [chapterId]: { text, back } }, t("cutting a passage"), (project) => ({ ...project, passages: [cut.passage, ...(project.passages ?? [])] }));
        notify(t("Moved to Cut Content"), { action: { label: t("Undo"), run: undo } });
      },
      returnPassage: (id) => {
        settleTyping();
        const { project: book, texts: prose } = live.current;
        const passage = book?.passages?.find((item) => item.id === id);
        if (!book || !passage) return;
        const { chapterId } = passage.pin;
        const before = prose[chapterId];
        if (before === undefined) return;
        const back = returnPassage(before, passage);
        const edits = applyEdits(before, [diffEdit(before, back.prose)]);
        rewrite({ [chapterId]: edits }, t("putting a passage back"), (project) => ({ ...project, passages: project.passages?.filter((item) => item.id !== id) }));
        openPage(chapterId);
        requestCaret(chapterId, { kind: "place", pin: { chapterId, ...back.spot, length: 0, quote: "" } });
        notify(t("Put back where it was"), { action: { label: t("Undo"), run: undo } });
      },
      deletePassage: (id) => {
        const current = live.current.project;
        if (!current) return;
        commit({ ...current, passages: current.passages?.filter((item) => item.id !== id) }, undefined, { label: t("deleting a passage") });
        notify(t("Passage deleted"), { action: { label: t("Undo"), run: undo } });
      },
      renameChapter: (id, title) => {
        const current = live.current.project;
        if (!current) return;
        commit(renameChapter(current, id, title), undefined, { label: t("chapter rename"), coalesce: `rename:${id}` });
      },
      deleteChapter: (id) => {
        const current = live.current;
        if (!current.project) return;
        const title = current.project.chapters.find((chapter) => chapter.id === id)?.title ?? t("Chapter");
        const next = removeChapter(current.project, id);
        const nextTexts = { ...current.texts };
        delete nextTexts[id];
        commit(next, nextTexts, { label: t("deleting {title}", { title }) });
        activate((active) => (active === id ? manuscriptOrder(next)[0] ?? null : active));
        const binned = live.current.store?.trash ? " (it waits in Deleted on the projects page)" : "";
        notify(t("Deleted {title}{binned}", { title, binned }), { action: { label: t("Undo"), run: undo } });
      },
      applyOutline: (plan) => {
        settleTyping();
        const current = live.current.project;
        if (!current) return;
        commit(plan.project, plan.texts, { label: t("laying out from the outline") });
        const order = manuscriptOrder(plan.project);
        activate((active) => (active && order.includes(active) ? active : order[0] ?? null));
        const { added, chapters } = plan.counts;
        const cut = plan.cut.length ? t(", {cut} moved to Cut Content", { cut: plan.cut.length }) : "";
        notify(tn(chapters, "Laid out {chapters} chapter from the outline ({added} new{cut})", "Laid out {chapters} chapters from the outline ({added} new{cut})", { chapters, added, cut }), { action: { label: t("Undo"), run: undo } });
      },
      cutChapter: (id) => {
        const current = live.current.project;
        if (!current || (isCut(current, id) && !isLoose(current, id))) return;
        const title = current.chapters.find((chapter) => chapter.id === id)?.title ?? t("Chapter");
        commit(cutChapter(current, id), undefined, { label: t("cutting {title}", { title }) });
        notify(t("Moved “{title}” to Cut Content", { title }), { action: { label: t("Undo"), run: undo } });
      },
      restoreChapter: (id) => {
        const current = live.current.project;
        if (!current || !isCut(current, id)) return;
        const title = current.chapters.find((chapter) => chapter.id === id)?.title ?? t("Chapter");
        commit(restoreChapter(current, id), undefined, { label: t("restoring {title}", { title }) });
        notify((isLoose(current, id) ? t("Put “{title}” at the end of the manuscript", { title }) : t("Put “{title}” back at the end of the manuscript", { title })), { action: { label: t("Undo"), run: undo } });
      },
      dropChapter: (id, spot) => {
        const current = live.current.project;
        if (!current) return;
        const next = dropChapter(current, id, spot);
        if (next !== current) commit(next, undefined, { label: t("moving a chapter") });
      },
      openBookPage: (kind) => {
        const current = live.current.project;
        if (!current) return;
        if (!hasBookPage(current, kind)) commit(addBookPage(current, kind), undefined, { label: t("adding the {bookPageLabel}", { bookPageLabel: bookPageLabel(kind) }) });
        setSpotlightState(null);
        setViewState("manuscript");
        setBookPage(kind);
      },
      removeBookPage: (kind) => {
        const current = live.current.project;
        if (!current) return;
        commit(removeBookPage(current, kind), undefined, { label: t("removing the {bookPageLabel}", { bookPageLabel: bookPageLabel(kind) }) });
        setBookPage(null);
        notify(t("Removed the {bookPageLabel}.", { bookPageLabel: bookPageLabel(kind) }), { action: { label: t("Undo"), run: undo } });
      },
      exportDocx: () => downloadBook("docx"),
      exportChapters: async (ids, kind, pages) => {
        const part = { ids, pages };
        await (kind === "pdf" ? layOutBook(undefined, "page", "regular", false, part) : downloadBook(kind, part));
      },
      exportManuscript: () => downloadBook("manuscript"),
      exportReview: () => downloadBook("review"),
      importReview: async (file) => {
        settleTyping();
        const { store: home, project: opened } = live.current;
        if (!home || !opened) return;
        try {
          const { applyReview, matchParts, readReview, sentVersion, withReview } = await import("../model/reviewDocx");
          const review = await readReview(await file.arrayBuffer());
          const sent: Record<string, string> = {};
          const homes = matchParts(opened, live.current.texts, review.parts);
          for (const [index, id] of homes.entries()) {
            const version = id && sentVersion(review.parts[index], await listSnapshots(home, id));
            if (id && version !== undefined && version !== null) sent[id] = version;
          }
          // Reading takes a moment, and the writer may have gone on, or left the book.
          settleTyping();
          const { project: book, texts: before } = live.current;
          if (!book || live.current.store !== home) return;
          const result = applyReview(book, before, review, sent);
          const changed = Object.keys(result.texts);
          const lost = result.lost.length ? t(" Not found in this book: {lost}{x}.", { lost: result.lost.slice(0, 3).join(", "), x: result.lost.length > 3 ? t(" and {lost} more", { lost: result.lost.length - 3 }) : "" }) : "";
          if (!changed.length && !result.notes.length) return notify(lost ? t("Nothing was brought in.{lost}", { lost }) : t("That file has no comments or changes."));
          if (changed.length) await snapshotChapters(home, before, changed, t("Before the review"));
          const by = review.authors.length > 0 && review.authors.length < 3 ? t("{authors}’s review", { authors: review.authors.join(" and ") }) : t("Review");
          recorder.current?.imported(before, { ...before, ...result.texts });
          rewrite(Object.fromEntries(changed.map((id) => [id, applyEdits(before[id] ?? "", [diffEdit(before[id] ?? "", result.texts[id])])])), t("bringing in a review"), (project) => withReview(project, before, result.texts, result, by), true);
          const after = live.current;
          const marks = changed.reduce((sum, id) => sum + (after.project ? chapterMarks(after.project, after.texts, id).length : 0), 0);
          if (live.current.view !== "manuscript") setViewState("manuscript");
          if (changed.length) setRevising({ shown: true, current: null });
          if (result.notes.length) setNotesPanel({ open: true, tab: "notes", mode: "all" });
          const said = [marks ? `${marks.toLocaleString()} ${marks === 1 ? "change" : "changes"}` : "", result.comments ? `${result.comments.toLocaleString()} ${result.comments === 1 ? "comment" : "comments"}` : ""].filter(Boolean).join(" and ");
          notify(`${by}: ${said || t("suggestions in the notes")}.${result.clashes ? tn(result.clashes, " {clashes} met your own changes and is in the notes.", " {clashes} met your own changes and are in the notes.", { clashes: result.clashes }) : ""}${lost}`, { action: { label: t("Undo"), run: undo } });
        } catch (reason) {
          fail(reason, t("That file could not be read."));
        }
      },
      exportEpub: () => downloadBook("epub"),
      exportMarkdown: () => downloadBook("markdown"),
      exportProject: async (listed) => {
        try {
          let { store: from, project: book } = live.current;
          if (listed) {
            from = libraryStore(listed);
            book = (await loadStudio(from)).project;
          } else {
            settleTyping();
            await saver.current?.flush();
            await recorder.current?.flush();
            book = live.current.project;
          }
          if (!from || !book) return;
          await saveBytes(`${fileName(book.title)}${BOOK_FILE_EXTENSION}`, await packBook(from, book, { desk: deskId() }), "application/octet-stream");
          notify(t("Exported {title}", { title: book.title }));
        } catch (reason) {
          fail(reason, t("Could not export the project."));
        }
      },
      bookForPhone: async () => {
        settleTyping();
        await saver.current?.flush();
        await recorder.current?.flush();
        const { store: from, project: book } = live.current;
        return from && book ? { name: book.title, bytes: await packBook(from, book, { phone: true, desk: deskId() }) } : null;
      },
      syncPhone: async (ask, file) => {
        const open = () => {
          const { project: book } = live.current;
          return book && sameBook(book, { createdAt: ask.book.createdAt, chapters: ask.book.chapters.map((id) => ({ id })) }) ? book : null;
        };
        if (!open()) return { reply: { type: "wait", why: "closed" } };
        // Never under the writer's hands.
        if (Date.now() - lastProseAt.current < 4000) return { reply: { type: "wait", why: "busy" } };
        if (file.length && !(await actions.importFromPhone(new File([file], ask.name ?? "phone.novelsurgeon"))).ok) return { reply: { type: "wait", why: "busy" } };
        settleTyping();
        if (!open()) return { reply: { type: "wait", why: "closed" } };
        if (ask.hold || stateOf({ project: open()!, texts: live.current.texts }) === ask.state) return { reply: { type: "synced", state: ask.state, file: false, assets: [] } };
        await saver.current?.flush();
        await recorder.current?.flush();
        const { store: from, project: book, texts: words } = live.current;
        if (!from || !book || !open()) return { reply: { type: "wait", why: "closed" } };
        const bytes = await packBook(from, book, { phone: true, desk: deskId(), without: ask.assets });
        // Written on while it was being packed: the next round has all of it.
        if (live.current.project !== book || live.current.texts !== words) return { reply: { type: "wait", why: "busy" } };
        return { reply: { type: "synced", state: stateOf({ project: book, texts: words }), file: true, assets: (await from.list(ASSETS_DIR)).map((name) => `${ASSETS_DIR}/${name}`) }, file: bytes };
      },
      importFromPhone: async (file) => {
        /** Board pictures this book does not have yet. Their names come from their contents, so one that does not match is left out. */
        const bringPictures = async (pictures: { path: string; bytes: Uint8Array }[]) => {
          const into = live.current.store;
          if (!into) return;
          for (const { path, bytes } of pictures) {
            if (!PICTURE_PATH.test(path) || path.slice(ASSETS_DIR.length + 1).split(".")[0] !== (await hashBytes(bytes))) continue;
            if (!(await into.readBytes(path))) await into.writeBytes(path, bytes);
            const url = into.urlFor?.(path) ?? URL.createObjectURL(new Blob([bytes.slice()], { type: `image/${path.split(".")[1].replace("jpg", "jpeg")}` }));
            setAssetUrls((urls) => (urls[path] ? urls : { ...urls, [path]: url }));
          }
        };
        try {
          const bytes = await file.arrayBuffer();
          const pages = new Uint8Array(bytes)[0] === 123 ? readPages(new TextDecoder().decode(bytes)) : null;
          if (pages) {
            const refuse = (said: string) => {
              setError(said);
              return { ok: false, said };
            };
            const { book: from } = pages;
            if (from && (await openMatching((book) => book.chapters.some((chapter) => from.chapters.includes(chapter.id)))) === "many") return refuse(t("There are several copies of “{title}” on the desktop. Open the right one, then try again.", { title: from.title }));
            settleTyping();
            const current = live.current.project;
            if (!current) return refuse(t("Open a book on the desktop first."));
            if (pages.book && !pages.book.chapters.some((id) => current.chapters.some((chapter) => chapter.id === id))) return refuse(t("“{title}” isn't on this desktop yet. Send the whole project first.", { title: pages.book.title }));
            const { project: next, news } = takePages(current, pages, pagesFirstSeen(pages, deskId()));
            await bringPictures(Object.entries(pages.pictures ?? {}).map(([path, data]) => ({ path, bytes: base64ToBytes(data) })));
            if (news.length) commit(next, undefined, { label: t("bringing in work from the phone") });
            const outline = pages.outline && joinOutline(next, pages.outline);
            // Sent again with nothing new in it, there is nothing to look over.
            const reviewing = !!outline && !sameOutline(outline, outlineOf(next));
            if (reviewing) {
              setPhoneOutline(outline);
              setViewState("outline");
            }
            const report = { updated: [], added: [], both: [], kept: [], removed: [], clashes: 0, also: news };
            const said = reviewing ? t("The outline is ready to review on the desktop.") : homecomingText(report);
            if (!reviewing) notify(said, news.length ? { action: { label: t("Undo"), run: undo } } : {});
            return { ok: true, said };
          }
          const { project: theirs, files } = await unpackBook(bytes);
          const away = memoryStore();
          await writeBook(away, files);
          const { texts: words } = await loadStudio(away);
          const where = await openMatching((book) => sameBook(book, theirs));
          if (where === "many") {
            const said = t("There are several copies of “{title}” on the desktop. Open the right one, then try again.", { title: theirs.title });
            setError(said);
            return { ok: false, said };
          }
          if (where === "none") {
            settleTyping();
            await saver.current?.flush();
            await recorder.current?.flush();
            await addBook(theirs.title, asNew(files, theirs), (title) => t("Added {title}", { title }));
            return { ok: true, said: t("Added “{title}” to the desktop.", { title: theirs.title }) };
          }
          settleTyping();
          const current = live.current;
          if (!current.project) throw new Error(t("Open a book first."));
          const home = bringHome({ project: current.project, texts: current.texts }, { project: theirs, texts: words }, deskId());
          const { texts: nextTexts, report } = home;
          let next = home.project;
          const into = current.store;
          if (into) {
            const ids = next.chapters.map((chapter) => chapter.id);
            const own = filesByPath(await snapshotFiles(into, ids));
            const decode = new TextDecoder();
            const sent = filesByPath(files.filter((item) => item.path.startsWith(`${SNAPSHOTS_DIR}/`)).map((item) => ({ path: item.path, text: decode.decode(item.bytes) })));
            const brought = { ...next.phone?.brought };
            const took = takeSnapshots(own, sent, firstSeen(theirs, current.project, deskId()), brought);
            for (const [path, text] of Object.entries(took.write)) await into.writeText(path, text);
            // The writer may have gone on typing, or to another book, in the meantime.
            settleTyping();
            if (live.current.store !== into || live.current.project !== current.project || live.current.texts !== current.texts) {
              notify(t("The book changed while the phone’s work was coming in. Send it again."));
              return { ok: false, said: t("The book on the desktop changed just then. Send it again.") };
            }
            next = { ...next, phone: { ...next.phone, brought } };
            report.also.push(...took.news);
          }
          const news = report.updated.length + report.added.length + report.both.length + report.removed.length + report.clashes + report.also.length > 0;
          if (news) {
            const shown = new Set(bookPictures(next, nextTexts));
            await bringPictures(files.filter((item) => shown.has(item.path)));
            recorder.current?.imported(current.texts, nextTexts);
            commit(next, nextTexts, { label: t("bringing in work from the phone") });
            showWords(nextTexts);
          }
          notify(homecomingText(report), report.clashes ? { action: { label: t("Compare"), run: openClashes } } : news ? { action: { label: t("Undo"), run: undo } } : {});
          return { ok: true, said: homecomingText(report) };
        } catch (reason) {
          fail(reason, t("Could not read {name}.", { name: file.name }));
          return { ok: false, said: t("The desktop could not read that.") };
        }
      },
      importScrivener: async (source) => {
        try {
          const { readScrivener } = await import("../model/importScrivener");
          const { title, project: book, texts: words, report, research } = await readScrivener(source);
          const kept = await gathered(book, research);
          report.research = kept.files.length;
          report.skipped += research.length - kept.files.length;
          await addBook(title, [...bookFiles(kept.project, words), ...kept.files], () => scrivenerSaid(title, report));
          return null;
        } catch (reason) {
          return reason instanceof Error ? reason.message : t("Could not import that project.");
        }
      },
      importNotes: async (vault, uses, asBook) => {
        try {
          const { importNotes, researchFrom, withPictures } = await import("../model/importNotes");
          settleTyping();
          const { store: home, project: open, texts: before } = live.current;
          if (!asBook && (!home || !open)) return t("There is no book open.");
          const read = await importNotes(vault, uses, asBook ? null : { project: open!, texts: before });
          const files: BookFile["files"] = [];
          const pictures: { note: string; path: string }[] = [];
          for (const { note, name, bytes } of read.pictures) {
            const path = `${ASSETS_DIR}/${await hashBytes(bytes)}.${/\.(png|webp|gif)$/i.exec(name)?.[1].toLowerCase() ?? "jpg"}`;
            files.push({ path, bytes });
            pictures.push({ note, path });
          }
          const kept = await gathered(withPictures(read.project, pictures), researchFrom(vault, uses));
          files.push(...kept.files);
          read.report.research = kept.files.length;
          const said = notesSaid(vault.name, read.report);
          if (asBook) {
            await addBook(vault.name, [...bookFiles(kept.project, read.texts), ...files], () => said);
            return null;
          }
          await writeBook(home!, files);
          // Reading takes a moment. Anything written meanwhile would be lost under it.
          settleTyping();
          if (live.current.store !== home) return t("Another book was opened meanwhile, so nothing was imported.");
          if (live.current.project !== open || live.current.texts !== before) return t("The book changed meanwhile, so nothing was imported. Try again.");
          recorder.current?.imported(before, read.texts);
          commit(kept.project, read.texts, { label: t("importing notes") });
          void refreshAssets(home!, kept.project, read.texts, setAssetUrls);
          notify(said, { action: { label: t("Undo"), run: undo } });
          return null;
        } catch (reason) {
          return reason instanceof Error ? reason.message : t("Could not import those notes.");
        }
      },
      findCopy: async (file) => {
        try {
          const { project: book } = await unpackBook(await file.arrayBuffer());
          const [found] = await matching((other) => sameBook(other, book));
          return found ? { title: found.title, id: found.id, phone: !!book.phone?.base || (!!book.phone?.brought && !book.phone.desk) } : null;
        } catch {
          // Importing it says what is wrong with it.
          return null;
        }
      },
      importProject: async (file) => {
        try {
          const { project: book, files } = await unpackBook(await file.arrayBuffer());
          // A second copy is a book of its own, so the phone's work still finds the first.
          const twin = (await matching((other) => sameBook(other, book))).length > 0;
          await addBook(book.title, asNew(files, twin ? { ...book, createdAt: Date.now() } : book), (title) => t("Imported {title}", { title }));
        } catch (reason) {
          fail(reason, t("Could not import that project."));
        }
      },
      openPrint: layOutBook,
      exportPaperbackCover: async (size) => {
        const { project: book, store } = live.current;
        if (!book || !store) return;
        try {
          const { paperbackPdf } = await import("./paperbackArt");
          await saveBytes(`${fileName(book.title)}-paperback-cover.pdf`, await paperbackPdf(book, store, size), "application/pdf");
          notify(t("Saved the paperback cover"));
        } catch (reason) {
          fail(reason, t("Could not save the paperback cover."));
        }
      },
      exportReport: async (kind, format, paper = usualPaper()) => {
        if (kind === "insights") notify(t("Putting the report together…"));
        try {
          const report = await makeReport(kind);
          if (!report) return;
          if (format === "pdf") {
            setPrint({ kind, paper, html: reportHtml(report, paper) });
            return;
          }
          const { buildReportDocx } = await import("../model/exportReportDocx");
          await saveBytes(`${fileName(report.title)}-${kind}.docx`, await buildReportDocx(report, paper), DOCX_TYPE);
          notify(kind === "outline" ? t("Exported the outline") : t("Exported the Insights report"));
        } catch (reason) {
          fail(reason, t("Could not export."));
        }
      },
      exportBoard: async (format) => {
        const title = live.current.project?.title;
        if (!title) return;
        try {
          const { boardPdf, drawBoard } = await import("../model/boardPicture");
          const picture = await drawBoard();
          if (!picture) {
            notify(t("This board is empty."));
            return;
          }
          const name = document.querySelector<HTMLElement>(".board-canvas")?.dataset.board || "board";
          const file = `${fileName(title)}-${fileName(name)}`;
          if (format === "pdf") await saveBytes(`${file}.pdf`, await boardPdf(picture, `${title}: ${name}`), "application/pdf");
          else await saveBytes(`${file}.png`, await canvasBytes(picture.canvas, "image/png"), "image/png");
          notify(t("Exported {name}", { name }));
        } catch (reason) {
          fail(reason, t("Could not export the board."));
        }
      },
      storeImage: async (bytes, mime) => {
        const current = live.current;
        if (!current.store) return null;
        const extension = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : mime.includes("gif") ? "gif" : "jpg";
        const path = `${ASSETS_DIR}/${await hashBytes(bytes)}.${extension}`;
        await current.store.writeBytes(path, bytes);
        const url = current.store.urlFor?.(path) ?? URL.createObjectURL(new Blob([bytes.slice()], { type: mime }));
        setAssetUrls((currentUrls) => ({ ...currentUrls, [path]: url }));
        return path;
      },
      addResearchFiles: async (files) => {
        const home = live.current.store;
        if (!home) return [];
        const kept: Omit<ResearchItem, "id" | "at">[] = [];
        const left: string[] = [];
        for (const file of files) {
          try {
            const item = researchKind(file.name) && file.size <= RESEARCH_LIMIT ? await keepResearch(home, file.name, new Uint8Array(await file.arrayBuffer())) : null;
            if (item) kept.push(item);
            else left.push(file.name);
          } catch {
            left.push(file.name);
          }
        }
        if (live.current.store !== home || !live.current.project) return [];
        const ids: string[] = [];
        actions.changeProject((project) => {
          ids.length = 0;
          return kept.reduce((next, item) => {
            const added = addResearch(next, item);
            ids.push(added.id);
            return added.project;
          }, project);
        }, { label: tn(kept.length, "adding research", "adding {kept} files", { kept: kept.length }) });
        if (left.length) notify(t("Could not add {left}{x}.", { left: left.slice(0, 3).join(", "), x: left.length > 3 ? t(" and {left} more", { left: left.length - 3 }) : "" }));
        return ids;
      },
      readFile: async (path) => (await live.current.store?.readBytes(path)) ?? null,
    };
  }, []);

  useEffect(() => {
    actions.refreshProjects();
  }, [actions]);

  // A book left open for days still gets its daily copy.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const { backupId: id } = live.current;
      if (id) void Promise.resolve(saver.current?.flush()).then(() => makeBackup(id, "daily")).catch(() => undefined);
    }, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Flush pending writes when the window is hidden or closed.
  useEffect(() => {
    const flush = () => {
      void saver.current?.flush().catch(() => undefined);
      void settleSeries();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // The page (paper, type, paragraphs, drop caps) belongs to the book; the desk
  // itself (theme, accent) is an app-wide choice applied in state/appearance.
  const ownArt = useOwnArt();
  // Pictures that came with words from elsewhere, such as an older snapshot, are looked for once.
  const sought = useRef<{ store: ProjectStore | null; paths: Set<string> }>({ store: null, paths: new Set() });
  useEffect(() => setPictureUrls(assetUrls), [assetUrls]);
  useEffect(() => {
    if (!store || !project) return;
    if (sought.current.store !== store) sought.current = { store, paths: new Set() };
    const missing = picturesIn(Object.values(texts)).filter((path) => !assetUrls[path] && !sought.current.paths.has(path));
    if (!missing.length) return;
    missing.forEach((path) => sought.current.paths.add(path));
    void refreshAssets(store, project, texts, setAssetUrls);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, texts, assetUrls]);

  const hasProject = !!project;
  useEffect(() => {
    if (project) adoptLegacyTheme(project.theme.chrome, project.theme.accent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasProject]);
  useEffect(() => {
    const theme = project?.theme ?? defaultTheme();
    const root = document.documentElement;
    root.dataset.paper = theme.paper;
    const paper = paperColor(theme);
    const { ink, muted } = pageInk(paper);
    root.style.setProperty("--paper", paper);
    root.style.setProperty("--ink", ink);
    root.style.setProperty("--paper-muted", muted);
    const language = applyBookLanguage(project, ":root :is(.writing-surface, .prose-preview, .split-text, .page-sample, .footnotes, .front-text, .chapter-title)");
    const { vars, data } = pageStyleVars(resolvePage(theme.page), printedEms(project?.print?.trim ?? "trade"));
    vars["--page-font"] = languageFonts(vars["--page-font"], language);
    vars["--page-indent"] = languageIndent(language) ?? vars["--page-indent"];
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    for (const [name, value] of Object.entries(data)) root.dataset[name] = value;
  }, [project?.theme, project?.print?.trim, project?.ebook?.language, project?.quotes, ownArt]);

  // The writer's own ornaments and drop caps: first what this book carries, then the rest of the collection.
  const own = project?.own;
  useEffect(() => {
    const current = live.current;
    if (!current.project || !current.store) return;
    void holdBook(current.project, current.store).then((lost) => {
      if (lost.length) actions.notify(t("Missing art: {lost}.", { lost: lost.join(", ") }));
      return loadCollection();
    });
  }, [store, own, actions]);
  // A message design used in the words comes along in the book's folder, however it got there. It isn't a step to undo.
  useEffect(() => {
    const current = live.current;
    if (!store || current.store !== store || !current.project) return;
    const words = Object.values(texts);
    const [found, art] = [carryBoxes(current.project, words), carryArt(current.project, words)];
    if (!found && !art) return;
    void Promise.all((found?.files ?? []).map(({ path, bytes }) => store.writeBytes(path, bytes))).then(() => {
      if (live.current.store !== store || !live.current.project) return;
      const next = { ...live.current.project, own: { ...live.current.project.own, ...(found && { boxes: found.boxes }), ...(art && { art }) } };
      live.current = { ...live.current, project: next };
      setProject(next);
      saver.current?.schedule();
    }, () => actions.notify(t("Couldn’t copy your design into this book’s folder.")));
  }, [store, texts, own, ownArt, actions]);

  // Analysis only depends on chapter order, titles, tags and prose. A board or
  // synopsis edit leaves this key alone, so nothing is re-read.
  const shapeKey = useMemo(() => {
    if (!project) return "";
    return manuscriptOrder(project)
      .map((id) => {
        const chapter = project.chapters.find((item) => item.id === id);
        return `${id}\u0001${chapter?.title ?? ""}\u0001${chapter?.colorTagId ?? ""}`;
      })
      .join("\u0002");
  }, [project]);

  const analysisInput = useMemo(() => {
    const current = live.current.project;
    if (!current || !shapeKey) return [];
    return statsInput(current, texts);
  }, [shapeKey, texts]);

  const wantsFindings = view === "manuscript" || view === "analysis";
  /** The book whose first reading has begun. That one needn't wait for a pause in the typing. */
  const readBefore = useRef<typeof store>(null);
  useEffect(() => {
    if (!wantsFindings || analysisInput.length === 0) return;
    let canceled = false;
    const timer = window.setTimeout(() => {
      readBefore.current = store;
      setAnalyzing(true);
      void analyzeBook(analysisInput)
        .then((next) => {
          if (canceled) return;
          setFindings(next.findings);
          setAnalysisNote(next.note);
          setAnalysisError(null);
        })
        .catch((reason: unknown) => {
          if (canceled) return;
          setAnalysisNote(null);
          setAnalysisError(reason instanceof Error ? reason.message : t("Blue Pencil could not read this book."));
        })
        .finally(() => {
          if (!canceled) setAnalyzing(false);
        });
    }, readBefore.current === store ? 1100 : 200);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [analysisInput, wantsFindings, store]);

  useEffect(() => {
    if (view !== "analysis" || analysisInput.length === 0) return;
    let canceled = false;
    const timer = window.setTimeout(() => {
      setStatsBusy(true);
      void analyzeStats(analysisInput)
        .then((next) => {
          if (!canceled) setStats(next);
        })
        .catch(() => {
          if (!canceled) setStats(null);
        })
        .finally(() => {
          if (!canceled) setStatsBusy(false);
        });
    }, stats ? 600 : 0);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
    // `stats` only picks the delay; it must not retrigger the run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysisInput, view]);

  const grammar = useGrammar();
  const [grammarNotes, setGrammarNotes] = useState<Finding[]>(NO_FINDINGS);
  const hasBook = !!project;
  const script = project?.kind === "screenplay";
  const known = useMemo(() => (project && grammar.on ? [...ownWords(project)].sort().join("\n") : ""), [project?.bible, project?.dictionary, grammar.on]); // eslint-disable-line react-hooks/exhaustive-deps
  const grammarOpen = grammar.on && grammar.status === "up" && !script;
  useEffect(() => {
    // Started with the first book, not with the app.
    if (hasBook && grammarNow().on && grammarNow().status === "off") void openGrammar();
  }, [hasBook]);
  useEffect(() => {
    if (!grammarOpen || !wantsFindings || analysisInput.length === 0) {
      if (!grammarOpen) setGrammarNotes(NO_FINDINGS);
      return;
    }
    let canceled = false;
    const own = new Set(known.split("\n"));
    const show = () => !canceled && setGrammarNotes(analysisInput.flatMap((chapter) => grammarFindings(chapter, grammar, own)));
    show();
    const timer = window.setTimeout(async () => {
      // The chapter being written first.
      const active = live.current.activeChapterId;
      const order = [...analysisInput].sort((a, b) => Number(b.id === active) - Number(a.id === active));
      try {
        for (const chapter of order) {
          await readParagraphs(paragraphsOf(chapter.prose), grammar, askGrammar, () => !canceled);
          if (canceled) return;
          show();
        }
      } catch {
        // Settings says what went wrong.
      }
    }, 1100);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [analysisInput, wantsFindings, grammarOpen, known, grammar.port, grammar.language, grammar.motherTongue, grammar.picky, grammar.ignored]); // eslint-disable-line react-hooks/exhaustive-deps

  const top = undoStack[undoStack.length - 1];
  const dismissedNotes = project?.dismissedNotes;
  const allFindings = useMemo(() => {
    if (!grammarNotes.length) return findings;
    // With the rest of each chapter's notes, and first among them.
    const order = new Map(analysisInput.map((chapter, index) => [chapter.id, index]));
    const place = (finding: Finding) => order.get(finding.chapterId ?? "") ?? order.size;
    return [...grammarNotes, ...findings].sort((a, b) => place(a) - place(b));
  }, [findings, grammarNotes, analysisInput]);
  const visibleFindings = useMemo(() => {
    if (!dismissedNotes?.length) return allFindings;
    const dismissed = new Set(dismissedNotes);
    return allFindings.filter((finding) => !dismissed.has(noteKey(finding)));
  }, [allFindings, dismissedNotes]);
  const state = useMemo<StudioValue>(
    () => ({
      ...actions,
      project,
      texts,
      view,
      activeChapterId,
      padPageId: project && isLoose(project, padPageId) ? padPageId : PAD,
      bookPage: bookPage && project && hasBookPage(project, bookPage) ? bookPage : null,
      saveState,
      error,
      toasts,
      canUndo: undoStack.length > 0,
      undoLabel: top?.label ?? null,
      canRedo: redoStack.length > 0,
      redoLabel: redoStack[redoStack.length - 1]?.label ?? null,
      importPrompt,
      notePrompt,
      titlePrompt,
      print,
      findings: visibleFindings,
      dismissedCount: allFindings.length - visibleFindings.length,
      noteFocus,
      analysisError,
      analysisNote,
      analyzing,
      stats,
      statsBusy,
      groups,
      selectedFindingId,
      spotlight,
      assetUrls,
      inMemory: store?.kind === "memory",
      store,
      projects,
      projectsLoaded,
      projectsRoot,
      libraryId,
      backupId: libraryId ?? outsideId,
    }),
    [
      actions,
      project,
      texts,
      view,
      activeChapterId,
      padPageId,
      bookPage,
      saveState,
      error,
      toasts,
      undoStack.length,
      redoStack.length,
      top,
      importPrompt,
      notePrompt,
      titlePrompt,
      print,
      visibleFindings,
      findings,
      noteFocus,
      analysisError,
      analysisNote,
      analyzing,
      stats,
      statsBusy,
      groups,
      selectedFindingId,
      spotlight,
      assetUrls,
      store,
      store,
      projects,
      projectsLoaded,
      projectsRoot,
      libraryId,
      outsideId,
    ],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={state}>{children}</StateContext.Provider>
    </ActionsContext.Provider>
  );
}

/** Everything: state and actions. Re-renders on any state change. */
export function useStudio(): StudioValue {
  const state = useContext(StateContext);
  if (!state) throw new Error(t("Studio is not ready."));
  return state;
}

/** Actions only. The object never changes, so memoized components stay put. */
export function useStudioActions(): StudioActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error(t("Studio is not ready."));
  return actions;
}

/** The regular expression a spotlight highlights, or null when there is nothing to look for. */
export function spotlightPattern(spotlight: Spotlight): RegExp | null {
  if (!spotlight) return null;
  if (spotlight.origin === "insight") return termPattern(spotlight.terms);
  const query = spotlight.query;
  if (!query.trim()) return null;
  // However a mark was typed, it finds the straight and the curly ones.
  const body = query
    .replace(/\u2026/g, "...")
    .replace(/\u2014/g, "--")
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/['\u2018\u2019]/g, "['\u2018\u2019]")
    .replace(/["\u201c\u201d]/g, '["\u201c\u201d]')
    .replace(/\\\.\\\.\\\./g, "(?:\\.\\.\\.|\u2026)")
    .replace(/--/g, "(?:--|\u2014)")
    .replace(/\s+/g, "\\s+");
  const source = spotlight.wholeWord ? `(?<![\\p{L}\\p{N}'\u2019])(?:${body})(?![\\p{L}\\p{N}])` : body;
  try {
    return new RegExp(source, spotlight.caseSensitive ? "gu" : "giu");
  } catch {
    return null;
  }
}

export function termPattern(terms: string[]): RegExp | null {
  const cleaned = terms.map((term) => term.trim()).filter(Boolean);
  if (cleaned.length === 0) return null;
  const body = cleaned
    .sort((left, right) => right.length - left.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['\u2019]").replace(/\s+/g, "\\s+"))
    .join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}'\u2019])(?:${body})(?![\\p{L}\\p{N}])`, "giu");
}

/** A changed book with its chapters' numbers and file names in the order they now come in. */
function inOrder(before: Project, after: Project): Project {
  if (before === after || manuscriptOrder(before).join() === manuscriptOrder(after).join()) return after;
  const numbered = keepNumbered(before, after);
  return numbered === after ? withFilenames(after).project : numbered;
}

const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Addresses of the drawings in the print preview, freed when it closes. The same drawing always gets the same one. */
const printArt = new Map<string, string>();

function printArtUrl(svg: string): string {
  const known = printArt.get(svg);
  if (known) return known;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  printArt.set(svg, url);
  return url;
}

function dropPrintArt(): void {
  for (const url of printArt.values()) URL.revokeObjectURL(url);
  printArt.clear();
}

/** What the analysis reads: the manuscript's chapters, in order. */
function statsInput(project: Project, texts: Record<string, string>): StatsChapterInput[] {
  return manuscriptOrder(project).map((id) => {
    const chapter = project.chapters.find((item) => item.id === id);
    return { id, title: chapter?.title ?? t("Chapter"), prose: texts[id] ?? "", tagId: chapter?.colorTagId ?? null };
  });
}

/** What a file of some of the chapters is called: the chapter itself, or how many there are. */
export function partTitle(part: Project): string {
  const ids = manuscriptOrder(part);
  const only = ids.length === 1 && part.chapters.find((chapter) => chapter.id === ids[0])?.title.trim();
  return `${part.title.trim() || t("Untitled")} ${only || t("{ids} chapters", { ids: ids.length })}`;
}

function fileName(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "manuscript";
}

async function saveBytes(filename: string, bytes: Uint8Array, mime: string): Promise<void> {
  saveBlob(filename, new Blob([bytes.slice()], { type: mime }));
}

/** Hand a file to the writer as a download. */
function bookWords(project: Project, texts: Record<string, string>): number {
  return manuscriptOrder(project).reduce((sum, id) => sum + cachedWordCount(texts[id] ?? ""), 0);
}

function seedGoals(project: Project, texts: Record<string, string>): Project {
  return withIdentifier(withDayCount(project, texts, true));
}

function withDayCount(project: Project, texts: Record<string, string>, seed = false): Project {
  const day = writingDay(new Date(), deskGoals().dayEndsAt);
  const total = bookWords(project, texts);
  const counted = noteDay(project.goals, day, total, seed || !project.goals?.days?.[day]);
  const goals = counted.milestones ? reachMilestones(counted, { words: total, chapters: finishedChapters(project) }, day) : counted;
  if (goals.milestones === project.goals?.milestones && project.goals?.days?.[day]?.start === goals.days?.[day]?.start && project.goals?.days?.[day]?.end === goals.days?.[day]?.end) return project;
  return { ...project, goals };
}

export function saveBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function openFolderStore(fallbackLabel: string): Promise<{ store: ProjectStore; label: string } | null> {
  const browser = await import("../storage/browser");
  const handle = await browser.pickBrowserFolder();
  return { store: browser.browserFolderStore(handle), label: handle.name || fallbackLabel };
}

async function refreshAssets(
  store: ProjectStore,
  project: Project,
  texts: Record<string, string>,
  setAssetUrls: (urls: Record<string, string>) => void,
): Promise<void> {
  const names = new Set([...bookPictures(project, texts), ...picturesIn((project.passages ?? []).map((passage) => passage.text))]);
  const logo = project.front?.copyright?.logo?.file;
  if (logo) names.add(logo);
  const urls: Record<string, string> = {};
  if (store.urlFor) {
    for (const path of names) urls[path] = store.urlFor(path);
    setAssetUrls(urls);
    return;
  }
  await Promise.all(
    [...names].map(async (path) => {
      const bytes = await store.readBytes(path);
      if (!bytes) return;
      const type = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : path.endsWith(".gif") ? "image/gif" : "image/jpeg";
      urls[path] = URL.createObjectURL(new Blob([bytes.slice()], { type }));
    }),
  );
  setAssetUrls(urls);
}
