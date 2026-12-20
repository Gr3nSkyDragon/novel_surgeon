import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyzeBook } from "../analysis/client";
import type { BookStats, StatsChapterInput } from "../analysis/stats";
import { analyzeStats } from "../analysis/statsClient";
import { noteKey, type Finding, type FindingGroup } from "../analysis/types";
import { blocksFromFile, type Block } from "../model/blocks";
import { bookFromProject } from "../model/book";
import { addBookPage, backPages, bookPageLabel, hasBookPage, removeBookPage } from "../model/backPages";
import { bookAuthor, frontPages } from "../model/frontPages";
import { noteDay, writingDay } from "../model/goals";
import { pagePlan } from "../model/pageNumbers";
import { cachedWordCount } from "../model/wordcache";
import { INK, buildPrintHtml, type PrintLayout, type TrimSize } from "../model/exportPrint";
import { naturalOrder, pieceFromBlocks, previewSplit, splitBlocks, type ImportPiece, type SplitPreview } from "../model/importPlan";
import {
  addChapter,
  createEmptyProject,
  importIntoProject,
  manuscriptOrder,
  removeChapter,
  importPiecesIntoProject,
  cutChapter,
  restoreChapter,
  dropChapter,
  isCut,
  type ChapterSpot,
  renameChapter,
} from "../model/project";
import { moveNotePins } from "../model/notePins";
import { createSample } from "../model/sample";
import { ASSETS_DIR, defaultTheme, pageInk, paperColor, type BookPageKind, type Project } from "../model/types";
import { createLibraryProject, deleteLibraryProject, libraryStore, listLibrary, listShelves, renameLibraryProject, restoreFromBin, saveShelves, type LibraryProject } from "../storage/library";
import { moveBookToShelf } from "../model/shelves";
import { memoryStore } from "../storage/memory";
import { loadStudio, saveStudio } from "../storage/projectIO";
import { createSaver, type SaveState, type Saver } from "../storage/saver";
import { hashBytes, isTauri, type ProjectStore } from "../storage/store";
import { loadBookArt } from "../model/ornaments";
import { canvasBytes } from "../model/raster";
import { holdBook, loadCollection, useOwnArt } from "./ownArt";
import { dropFontUrl, dropLetter, pageStyleVars, resolvePage, type PageStyle } from "../model/pageStyle";
import { adoptLegacyTheme, currentAppearance } from "./appearance";
import { deskGoals } from "./deskGoals";
import { requestCaret } from "./caret";
import { HistoryRecorder } from "./historyRecorder";
import { verifyLog, type WritingHistory } from "../model/history";
import { reportHtml, usualPaper, type Paper, type Report } from "../model/report";

export type View = "manuscript" | "outline" | "brainstorm" | "mood" | "analysis";

export const VIEWS: { id: View; label: string }[] = [
  { id: "manuscript", label: "Write" },
  { id: "outline", label: "Outline" },
  { id: "brainstorm", label: "Idea board" },
  { id: "mood", label: "Mood board" },
  { id: "analysis", label: "Insights" },
];

type ImportPrompt = {
  name: string;
  blocks: Block[];
  preview: SplitPreview;
};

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
  /** Where stepping should start (Insights' "Show" picks a chapter). */
  startChapterId: string | null;
  /** Bumped each time the bar is (re)opened, to refocus it and restart from the top. */
  serial: number;
} | null;

type UndoEntry = { project: Project; texts: Record<string, string>; label: string; key?: string; at: number };

export type ChangeOptions = {
  /** Shown in the toast after undoing; also used as the default undo label. */
  label?: string;
  /** Rapid edits with the same key (typing in one field) become one undo step. */
  coalesce?: string;
};

/** A document in the print preview: the book, or a report about it. */
export type PrintJob = { kind: "book"; html: string; mode: "regular" | "kdp" } | { kind: ReportKind; html: string; paper: Paper };

/** The pages of the desk that export as a document of their own. */
export type ReportKind = "outline" | "insights";

type StudioState = {
  project: Project | null;
  texts: Record<string, string>;
  view: View;
  activeChapterId: string | null;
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
  setSpotlight: (spotlight: { label: string; terms: string[] } | null, options?: { chapterId?: string }) => void;
  /** Open (or refocus) the find bar, optionally with a word to look for. */
  openFind: (query?: string) => void;
  updateFind: (patch: Partial<Pick<NonNullable<Spotlight>, "query" | "caseSensitive" | "wholeWord">>) => void;
  openSample: () => void;
  newProject: (title: string, shelfId?: string) => Promise<void>;
  renameProject: (title: string, id?: string) => Promise<void>;
  openProject: () => Promise<void>;
  openLibraryProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  refreshProjects: () => void;
  closeProject: () => Promise<void>;
  saveNow: () => Promise<void>;
  /** Write everything that is still waiting. False if it could not be saved. */
  saveAll: () => Promise<boolean>;
  saveToFolder: () => Promise<void>;
  importFile: (file: File) => Promise<void>;
  /** Several files at once: each is a chapter, or an act if it holds its own chapter headings. */
  importFiles: (files: File[]) => Promise<void>;
  updateText: (id: string, prose: string) => void;
  changeProject: (recipe: (project: Project) => Project, options?: ChangeOptions) => void;
  createChapter: (afterId?: string) => string | null;
  /** Split the open chapter at the caret: the rest becomes the next chapter. */
  splitChapter: (id: string, before: string, after: string) => string | null;
  renameChapter: (id: string, title: string) => void;
  deleteChapter: (id: string) => void;
  /** Move a chapter to Cut Content (out of the manuscript, kept in the book). */
  cutChapter: (id: string) => void;
  /** Bring a chapter back from Cut Content to the end of the manuscript. */
  restoreChapter: (id: string) => void;
  /** Drag and drop: put a chapter at a spot in an act or in Cut Content. */
  dropChapter: (id: string, spot: ChapterSpot) => void;
  /** Open a front or back page, adding it to the book if it is not there yet. */
  openBookPage: (kind: BookPageKind) => void;
  /** Take a front or back page out of the book. Its wording is kept for if it comes back. */
  removeBookPage: (kind: BookPageKind) => void;
  /** The book as a Word file, set like the printed one. */
  exportDocx: () => Promise<void>;
  /** The book as a plain Word manuscript. */
  exportManuscript: () => Promise<void>;
  exportEpub: () => Promise<void>;
  openPrint: (trim: TrimSize, layout?: PrintLayout, mode?: "regular" | "kdp") => Promise<void>;
  /** The outline or the Insights report, as a Word file or in the print preview. */
  exportReport: (kind: ReportKind, format: "docx" | "pdf", paper?: Paper) => Promise<void>;
  /** The idea or mood board that is open, whole. */
  exportBoard: (format: "png" | "pdf") => Promise<void>;
  storeImage: (bytes: Uint8Array, mime: string) => Promise<string | null>;
};

export type StudioValue = StudioState & StudioActions;

const StateContext = createContext<StudioState | null>(null);
const ActionsContext = createContext<StudioActions | null>(null);

const DEFAULT_GROUPS: Record<FindingGroup, boolean> = {
  repetition: true,
  style: true,
  rhythm: true,
  dialogue: true,
  narrative: true,
};

const UNDO_LIMIT = 60;
const COALESCE_MS = 1200;

export function StudioProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<ProjectStore | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [view, setViewState] = useState<View>("manuscript");
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [bookPage, setBookPage] = useState<BookPageKind | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [redoStack, setRedoStack] = useState<UndoEntry[]>([]);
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

  // Everything the stable actions need to read lives in this ref, so the
  // actions object never changes and memoized views do not re-render.
  const live = useRef({ project, texts, store, undoStack, redoStack, importPrompt, projects, libraryId, view });
  const lastProseAt = useRef(0);
  const recorder = useRef<HistoryRecorder | null>(null);
  const savingToFolder = useRef(false);
  live.current = { project, texts, store, undoStack, redoStack, importPrompt, projects, libraryId, view };
  const saver = useRef<Saver | null>(null);
  const toastSeq = useRef(0);

  const actions = useMemo<StudioActions>(() => {
    // Going to a chapter always leaves the front or back page that was open.
    const activate: typeof setActiveChapterId = (id) => {
      setActiveChapterId(id);
      setBookPage(null);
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
          fail(reason, "The projects folder could not be read.");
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
          if (state === "error" && message) setError(`Saving paused: ${message}. Novel Surgeon will keep trying.`);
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
      void refreshAssets(nextStore, nextProject, setAssetUrls);
    };

    const reset = () => {
      void recorder.current?.dispose();
      recorder.current = null;
      saver.current?.dispose();
      saver.current = null;
      setProject(null);
      setStore(null);
      setLibraryId(null);
      setTexts({});
      setUndoStack([]);
      setRedoStack([]);
      activate(null);
      setImportPrompt(null);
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
    const commit = (next: Project, nextTexts?: Record<string, string>, options: ChangeOptions = {}) => {
      const current = live.current;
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
        if (options.coalesce && top?.key === options.coalesce && now - top.at < COALESCE_MS) {
          return [...stack.slice(0, -1), { ...top, at: now }];
        }
        return [...stack, { project: previous, texts: current.texts, label: options.label ?? "change", key: options.coalesce, at: now }].slice(-UNDO_LIMIT);
      });
      setRedoStack([]);
      setProject(next);
      live.current = { ...live.current, project: next };
      if (nextTexts) {
        setTexts(nextTexts);
        live.current = { ...live.current, texts: nextTexts };
      }
      saver.current?.schedule();
    };

    const undo = () => {
      const current = live.current;
      const entry = current.undoStack[current.undoStack.length - 1];
      if (!entry || !current.project) return;
      // Prose typed since then stays; only texts of chapters that were removed come back.
      const restoredTexts = { ...current.texts };
      for (const chapter of entry.project.chapters) {
        if (restoredTexts[chapter.id] === undefined) restoredTexts[chapter.id] = entry.texts[chapter.id] ?? "";
      }
      // The notes come back pinned where they were, so carry them across what was typed since.
      let scratch = entry.project.scratch;
      for (const chapter of entry.project.chapters) {
        scratch = scratch && moveNotePins(scratch, chapter.id, entry.texts[chapter.id] ?? "", restoredTexts[chapter.id] ?? "");
      }
      const restored = scratch === entry.project.scratch ? entry.project : { ...entry.project, scratch };
      setUndoStack((stack) => stack.slice(0, -1));
      setRedoStack((stack) => [...stack, { project: current.project!, texts: current.texts, label: entry.label, at: Date.now() }].slice(-UNDO_LIMIT));
      setProject(restored);
      setTexts(restoredTexts);
      live.current = { ...live.current, project: restored, texts: restoredTexts };
      saver.current?.schedule(150);
      notify(`Undid ${entry.label}`);
    };

    const redo = () => {
      const current = live.current;
      const entry = current.redoStack[current.redoStack.length - 1];
      if (!entry || !current.project) return;
      setRedoStack((stack) => stack.slice(0, -1));
      setUndoStack((stack) => [...stack, { project: current.project!, texts: current.texts, label: entry.label, at: Date.now() }].slice(-UNDO_LIMIT));
      setProject(entry.project);
      setTexts(entry.texts);
      live.current = { ...live.current, project: entry.project, texts: entry.texts };
      saver.current?.schedule(150);
      notify(`Redid ${entry.label}`);
    };

    const openFromImport = (drafts: ReturnType<typeof splitBlocks>, source: string) => {
      const current = live.current;
      if (!current.project) return;
      const empty = !Object.values(current.texts).some((text) => text.trim());
      const imported = importIntoProject(current.project, drafts, current.texts, empty);
      recorder.current?.imported(current.texts, imported.texts);
      commit(imported.project, imported.texts, { label: `import of ${source}` });
      activate(manuscriptOrder(imported.project)[0] ?? null);
      setViewState("manuscript");
      notify(`Imported ${drafts.length} chapter${drafts.length === 1 ? "" : "s"} from ${source}`);
    };

    /** Everything besides the chapters that a finished book needs, gathered from the project and the app's own files. */
    const dressing = async (current: Project) => {
      const page = resolvePage(current.theme.page);
      const accent = currentAppearance().accent;
      const art = await loadBookArt(page, { ink: INK, accent });
      return { page, accent, art, front: frontPages(current), back: backPages(current), pages: pagePlan(current) };
    };

    /** The drop cap's font, to carry inside a file. Nothing if drop caps are off or use a font of the computer's own. */
    const loadDropFont = async (page: PageStyle): Promise<Uint8Array | undefined> => {
      const font = page.dropCap === "off" ? undefined : dropLetter(page, "A").font;
      if (!font?.file) return undefined;
      const response = await fetch(dropFontUrl(font));
      if (!response.ok) throw new Error("The drop cap font could not be loaded.");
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
        analyzeBook(input).catch((reason: unknown) => ({ findings: [], note: reason instanceof Error ? reason.message : "Blue Pencil could not read this book." })),
        history ? verifyLog(history.log) : undefined,
      ]);
      const dismissed = new Set(book.dismissedNotes ?? []);
      const findings = notes.findings.filter((finding) => !dismissed.has(noteKey(finding)));
      return insightsReport({ project: book, stats, findings, findingsNote: notes.note, history, chain });
    };

    const downloadBook = async (kind: "docx" | "manuscript" | "epub") => {
      const current = live.current;
      if (!current.project) return;
      const book = bookFromProject(current.project, current.texts);
      const slug = fileName(current.project.title);
      try {
        const { page, accent, art, front, back } = await dressing(current.project);
        if (kind === "epub") {
          const { buildEpub } = await import("../model/exportEpub");
          const bytes = await buildEpub(current.project.title, book, { front, back, author: bookAuthor(current.project), page, accent, art, dropFont: await loadDropFont(page) });
          await saveBytes(`${slug}.epub`, bytes, "application/epub+zip");
        } else {
          const { buildDocx } = await import("../model/exportDocx");
          const design = kind === "docx" ? { page, accent, art, dropFont: await loadDropFont(page) } : undefined;
          const bytes = await buildDocx(current.project.title, book, { front, back, design });
          await saveBytes(kind === "docx" ? `${slug}.docx` : `${slug}-manuscript.docx`, bytes, DOCX_TYPE);
        }
        notify(kind === "epub" ? "Exported an EPUB for KDP" : "Exported a Word file");
      } catch (reason) {
        fail(reason, "Could not export.");
      }
    };

    return {
      setView: (next) => setViewState(next),
      selectChapter: (id, options) => {
        activate(id);
        if (options?.scroll) {
          if (live.current.view !== "manuscript") setViewState("manuscript");
          // The chapter's editor puts the cursor at its start and scrolls its title to the top.
          requestCaret(id, { kind: "start" });
        }
      },
      dismissError: () => setError(null),
      notify,
      dismissToast: (id) => setToasts((current) => current.filter((toast) => toast.id !== id)),
      undo,
      redo,
      getHistory: () => recorder.current?.snapshot() ?? null,
      undoIfNewer: () => {
        const top = live.current.undoStack[live.current.undoStack.length - 1];
        if (!top || top.at <= lastProseAt.current) return false;
        undo();
        return true;
      },
      cancelImport: () => setImportPrompt(null),
      confirmImport: (level) => {
        const prompt = live.current.importPrompt;
        if (!prompt) return;
        setImportPrompt(null);
        openFromImport(splitBlocks(prompt.blocks, level), prompt.name);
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
        activate(finding.chapterId);
        setViewState("manuscript");
        requestCaret(finding.chapterId, { kind: "note", finding });
      },
      dismissNote: (finding) => {
        const current = live.current.project;
        if (!current) return;
        const key = noteKey(finding);
        const dismissed = current.dismissedNotes ?? [];
        if (dismissed.includes(key)) return;
        commit({ ...current, dismissedNotes: [...dismissed, key] }, undefined, { label: "dismissing a note" });
        notify("Note dismissed", { action: { label: "Undo", run: undo } });
      },
      restoreNotes: () => {
        const current = live.current.project;
        if (!current || !current.dismissedNotes?.length) return;
        const count = current.dismissedNotes.length;
        commit({ ...current, dismissedNotes: [] }, undefined, { label: "restoring notes" });
        notify(count === 1 ? "1 dismissed note is back" : `${count} dismissed notes are back`);
      },
      dismissCallout: (key) => {
        const current = live.current.project;
        if (!current) return;
        const dismissed = current.dismissedCallouts ?? [];
        if (dismissed.includes(key)) return;
        commit({ ...current, dismissedCallouts: [...dismissed, key] }, undefined, { label: "dismissing a suggestion" });
        notify("Suggestion hidden for this book", { action: { label: "Undo", run: undo } });
      },
      restoreCallouts: () => {
        const current = live.current.project;
        if (!current || !current.dismissedCallouts?.length) return;
        const count = current.dismissedCallouts.length;
        commit({ ...current, dismissedCallouts: [] }, undefined, { label: "restoring suggestions" });
        notify(count === 1 ? "1 hidden suggestion is back" : `${count} hidden suggestions are back`);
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
          startChapterId: options?.chapterId ?? null,
          serial: (previous?.serial ?? 0) + 1,
        }));
        setViewState("manuscript");
      },
      openFind: (query) => {
        setBookPage(null);
        setSelectedFindingId(null);
        setSpotlightState((previous) => ({
          origin: "find",
          label: "",
          terms: [],
          query: query ?? (previous?.origin === "find" ? previous.query : ""),
          caseSensitive: previous?.origin === "find" ? previous.caseSensitive : false,
          wholeWord: previous?.origin === "find" ? previous.wholeWord : false,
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
          adopt(nextStore, sample.project, sample.texts, "Sample book is open in memory.");
        });
      },
      newProject: async (title, shelfId) => {
        try {
          const name = title.trim() || "Untitled";
          const createdFolder = await createLibraryProject(name);
          const created = createEmptyProject(name);
          const nextStore = libraryStore(createdFolder);
          await saveStudio(nextStore, created.project, created.texts);
          if (shelfId) {
            const shelves = await listShelves();
            if (shelves.some((shelf) => shelf.id === shelfId)) await saveShelves(moveBookToShelf(shelves, createdFolder.id, shelfId));
          }
          adopt(nextStore, created.project, created.texts, `Created ${created.project.title}.`);
          setLibraryId(createdFolder.id);
          refreshProjects();
        } catch (reason) {
          fail(reason, "Could not create a project.");
        }
      },
      renameProject: async (title, id) => {
        const name = title.trim();
        if (!name) return;
        try {
          const current = live.current;
          const libraryId = id ?? current.libraryId;
          if (current.project && (!id || id === current.libraryId)) {
            commit({ ...current.project, title: name }, undefined, { label: "book rename" });
          }
          if (libraryId) await renameLibraryProject(libraryId, name);
          refreshProjects();
        } catch (reason) {
          fail(reason, "Could not rename that book.");
        }
      },
      closeProject: async () => {
        const current = live.current;
        if (current.store?.kind === "memory") {
          const ok = window.confirm("This book is only in memory. Close it without saving?");
          if (!ok) return;
        }
        try {
          await saver.current?.flush();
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
          if (!listing) throw new Error("That project is no longer in the Novel Surgeon folder.");
          const nextStore = libraryStore(listing);
          const loaded = await loadStudio(nextStore);
          adopt(nextStore, loaded.project, loaded.texts, `Opened ${loaded.project.title}`);
          setLibraryId(listing.id);
        } catch (reason) {
          fail(reason, "Could not open that project.");
        }
      },
      deleteProject: async (id) => {
        try {
          if (live.current.libraryId === id) reset();
          const title = live.current.projects.find((book) => book.id === id)?.title ?? "Book";
          const entry = await deleteLibraryProject(id);
          refreshProjects();
          notify(`Moved “${title}” to Deleted`, entry ? {
            action: {
              label: "Undo",
              run: () => {
                void restoreFromBin([entry]).then(() => refreshProjects());
              },
            },
          } : undefined);
        } catch (reason) {
          fail(reason, "Could not delete that project.");
        }
      },
      refreshProjects,
      openProject: async () => {
        try {
          const opened = await openFolderStore("");
          if (!opened) return;
          const loaded = await loadStudio(opened.store);
          adopt(opened.store, loaded.project, loaded.texts, `Opened ${loaded.project.title}`);
        } catch (reason) {
          if (reason instanceof DOMException && reason.name === "AbortError") return;
          fail(reason, "Could not open that folder.");
        }
      },
      saveNow: async () => {
        try {
          await saver.current?.flush();
          notify(live.current.store?.kind === "memory" ? "In memory only." : "Saved");
        } catch (reason) {
          fail(reason, "Could not save the project.");
        }
      },
      saveAll: async () => {
        try {
          await saver.current?.flush();
          return true;
        } catch (reason) {
          fail(reason, "Could not save the project.");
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
          // Edits typed while the copy was being written are kept and saved right after.
          const latest = live.current;
          adopt(nextStore, current.project, current.texts, `Saved as ${createdFolder.title}`, true);
          if (latest.project && (latest.project !== current.project || latest.texts !== current.texts)) {
            setProject(latest.project);
            setTexts(latest.texts);
            live.current = { ...live.current, project: latest.project, texts: latest.texts };
            saver.current?.schedule(0);
          }
          setLibraryId(createdFolder.id);
          refreshProjects();
        } catch (reason) {
          fail(reason, "Could not save the folder.");
        } finally {
          savingToFolder.current = false;
        }
      },
      importFile: async (file) => {
        if (!live.current.project) {
          setError("Open or create a project before importing.");
          return;
        }
        try {
          const blocks = await blocksFromFile(file.name, await file.arrayBuffer());
          const preview = previewSplit(blocks);
          if (preview.auto && preview.choices[0]) {
            openFromImport(splitBlocks(blocks, preview.choices[0].level), file.name);
            return;
          }
          setImportPrompt({ name: file.name, blocks, preview });
        } catch (reason) {
          fail(reason, `Could not read ${file.name}.`);
        }
      },
      importFiles: async (files) => {
        if (files.length === 1) {
          await actions.importFile(files[0]);
          return;
        }
        if (!live.current.project || files.length === 0) {
          if (!live.current.project) setError("Open or create a project before importing.");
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
        const pieces = read.filter((item): item is ImportPiece => typeof item !== "string");
        const failed = read.filter((item): item is string => typeof item === "string");
        if (failed.length) setError(`Could not read ${failed.join(", ")}. The other files were imported.`);
        if (pieces.length === 0) return;
        const current = live.current;
        if (!current.project) return;
        const empty = !Object.values(current.texts).some((text) => text.trim());
        const imported = importPiecesIntoProject(current.project, pieces, current.texts, empty);
        recorder.current?.imported(live.current.texts, imported.texts);
        commit(imported.project, imported.texts, { label: `import of ${pieces.length} files` });
        const firstNew = imported.project.chapters.find((chapter) => !current.project?.chapters.some((item) => item.id === chapter.id));
        activate(firstNew?.id ?? manuscriptOrder(imported.project)[0] ?? null);
        setViewState("manuscript");
        const actNote = imported.acts ? `, ${imported.acts} as new act${imported.acts === 1 ? "" : "s"}` : "";
        notify(`Imported ${pieces.length} files: ${imported.chapters} chapter${imported.chapters === 1 ? "" : "s"}${actNote}`, {
          action: { label: "Undo", run: undo },
        });
      },
      updateText: (id, prose) => {
        lastProseAt.current = Date.now();
        const before = live.current.texts[id] ?? "";
        recorder.current?.edit(before, prose);
        const nextTexts = { ...live.current.texts, [id]: prose };
        live.current = { ...live.current, texts: nextTexts };
        setTexts(nextTexts);
        // Notes pinned in this chapter move with their words. Not an undo step of its own.
        const { project: book } = live.current;
        const notes = book?.scratch && moveNotePins(book.scratch, id, before, prose);
        if (book && notes !== book.scratch) {
          const moved = { ...book, scratch: notes };
          live.current = { ...live.current, project: moved };
          setProject(moved);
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
      createChapter: (afterId) => {
        const current = live.current;
        if (!current.project) return null;
        const added = addChapter(current.project);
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
        commit(next, { ...current.texts, [added.id]: "" }, { label: "new chapter" });
        activate(added.id);
        return added.id;
      },
      splitChapter: (id, before, after) => {
        const current = live.current;
        if (!current.project) return null;
        const added = addChapter(current.project);
        let next = added.project;
        if (next.acts.some((act) => act.chapterIds.includes(id))) {
          next = {
            ...next,
            acts: next.acts.map((act) => {
              if (!act.chapterIds.includes(id)) return { ...act, chapterIds: act.chapterIds.filter((chapterId) => chapterId !== added.id) };
              const ids = act.chapterIds.filter((chapterId) => chapterId !== added.id);
              ids.splice(ids.indexOf(id) + 1, 0, added.id);
              return { ...act, chapterIds: ids };
            }),
          };
        }
        commit(next, { ...current.texts, [id]: before, [added.id]: after }, { label: "new chapter" });
        activate(added.id);
        return added.id;
      },
      renameChapter: (id, title) => {
        const current = live.current.project;
        if (!current) return;
        commit(renameChapter(current, id, title), undefined, { label: "chapter rename", coalesce: `rename:${id}` });
      },
      deleteChapter: (id) => {
        const current = live.current;
        if (!current.project) return;
        const title = current.project.chapters.find((chapter) => chapter.id === id)?.title ?? "Chapter";
        const next = removeChapter(current.project, id);
        const nextTexts = { ...current.texts };
        delete nextTexts[id];
        commit(next, nextTexts, { label: `deleting ${title}` });
        activate((active) => (active === id ? manuscriptOrder(next)[0] ?? null : active));
        const binned = live.current.store?.trash ? " (it waits in Deleted on the projects page)" : "";
        notify(`Deleted ${title}${binned}`, { action: { label: "Undo", run: undo } });
      },
      cutChapter: (id) => {
        const current = live.current.project;
        if (!current || isCut(current, id)) return;
        const title = current.chapters.find((chapter) => chapter.id === id)?.title ?? "Chapter";
        commit(cutChapter(current, id), undefined, { label: `cutting ${title}` });
        notify(`Moved “${title}” to Cut Content`, { action: { label: "Undo", run: undo } });
      },
      restoreChapter: (id) => {
        const current = live.current.project;
        if (!current || !isCut(current, id)) return;
        const title = current.chapters.find((chapter) => chapter.id === id)?.title ?? "Chapter";
        commit(restoreChapter(current, id), undefined, { label: `restoring ${title}` });
        notify(`Put “${title}” back at the end of the manuscript`, { action: { label: "Undo", run: undo } });
      },
      dropChapter: (id, spot) => {
        const current = live.current.project;
        if (!current) return;
        const next = dropChapter(current, id, spot);
        if (next !== current) commit(next, undefined, { label: "moving a chapter" });
      },
      openBookPage: (kind) => {
        const current = live.current.project;
        if (!current) return;
        if (!hasBookPage(current, kind)) commit(addBookPage(current, kind), undefined, { label: `adding the ${bookPageLabel(kind)}` });
        setSpotlightState(null);
        setViewState("manuscript");
        setBookPage(kind);
      },
      removeBookPage: (kind) => {
        const current = live.current.project;
        if (!current) return;
        commit(removeBookPage(current, kind), undefined, { label: `removing the ${bookPageLabel(kind)}` });
        setBookPage(null);
        notify(`Removed the ${bookPageLabel(kind)}.`, { action: { label: "Undo", run: undo } });
      },
      exportDocx: () => downloadBook("docx"),
      exportManuscript: () => downloadBook("manuscript"),
      exportEpub: () => downloadBook("epub"),
      openPrint: async (trim, layout = "book", mode = "kdp") => {
        const current = live.current;
        if (!current.project) return;
        try {
          const { title } = current.project;
          const book = bookFromProject(current.project, current.texts);
          const parts = await dressing(current.project);
          const nextTrim = mode === "regular" ? "letter" : trim;
          const nextLayout = mode === "regular" ? "page" : layout;
          setPrint({ kind: "book", mode, html: buildPrintHtml(title, book, nextTrim, { ...parts, layout: nextLayout, artUrl: printArtUrl }) });
        } catch (reason) {
          fail(reason, "Could not lay out the book.");
        }
      },
      exportReport: async (kind, format, paper = usualPaper()) => {
        if (kind === "insights") notify("Putting the report together…");
        try {
          const report = await makeReport(kind);
          if (!report) return;
          if (format === "pdf") {
            setPrint({ kind, paper, html: reportHtml(report, paper) });
            return;
          }
          const { buildReportDocx } = await import("../model/exportReportDocx");
          await saveBytes(`${fileName(report.title)}-${kind}.docx`, await buildReportDocx(report, paper), DOCX_TYPE);
          notify(kind === "outline" ? "Exported the outline" : "Exported the Insights report");
        } catch (reason) {
          fail(reason, "Could not export.");
        }
      },
      exportBoard: async (format) => {
        const title = live.current.project?.title;
        if (!title) return;
        try {
          const { boardPdf, drawBoard } = await import("../model/boardPicture");
          const picture = await drawBoard();
          if (!picture) {
            notify("This board is empty.");
            return;
          }
          const name = document.querySelector<HTMLElement>(".board-canvas")?.dataset.board || "board";
          const file = `${fileName(title)}-${fileName(name)}`;
          if (format === "pdf") await saveBytes(`${file}.pdf`, await boardPdf(picture, `${title}: ${name}`), "application/pdf");
          else await saveBytes(`${file}.png`, await canvasBytes(picture.canvas, "image/png"), "image/png");
          notify(`Exported ${name}`);
        } catch (reason) {
          fail(reason, "Could not export the board.");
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
    };
  }, []);

  useEffect(() => {
    actions.refreshProjects();
  }, [actions]);

  // Flush pending writes when the window is hidden or closed.
  useEffect(() => {
    const flush = () => {
      void saver.current?.flush().catch(() => undefined);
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
    const { vars, data } = pageStyleVars(resolvePage(theme.page));
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    for (const [name, value] of Object.entries(data)) root.dataset[name] = value;
  }, [project?.theme, ownArt]);

  // The writer's own ornaments and drop caps: first what this book carries, then the rest of the collection.
  const own = project?.own;
  useEffect(() => {
    const current = live.current;
    if (!current.project || !current.store) return;
    void holdBook(current.project, current.store).then((lost) => {
      if (lost.length) actions.notify(`Missing art: ${lost.join(", ")}.`);
      return loadCollection();
    });
  }, [store, own, actions]);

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
  useEffect(() => {
    if (!wantsFindings || analysisInput.length === 0) return;
    let canceled = false;
    const timer = window.setTimeout(() => {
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
          setAnalysisError(reason instanceof Error ? reason.message : "Blue Pencil could not read this book.");
        })
        .finally(() => {
          if (!canceled) setAnalyzing(false);
        });
    }, 1100);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
  }, [analysisInput, wantsFindings]);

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

  const top = undoStack[undoStack.length - 1];
  const dismissedNotes = project?.dismissedNotes;
  const visibleFindings = useMemo(() => {
    if (!dismissedNotes?.length) return findings;
    const dismissed = new Set(dismissedNotes);
    return findings.filter((finding) => !dismissed.has(noteKey(finding)));
  }, [findings, dismissedNotes]);
  const state = useMemo<StudioState>(
    () => ({
      project,
      texts,
      view,
      activeChapterId,
      bookPage: bookPage && project && hasBookPage(project, bookPage) ? bookPage : null,
      saveState,
      error,
      toasts,
      canUndo: undoStack.length > 0,
      undoLabel: top?.label ?? null,
      canRedo: redoStack.length > 0,
      redoLabel: redoStack[redoStack.length - 1]?.label ?? null,
      importPrompt,
      print,
      findings: visibleFindings,
      dismissedCount: findings.length - visibleFindings.length,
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
    }),
    [
      project,
      texts,
      view,
      activeChapterId,
      bookPage,
      saveState,
      error,
      toasts,
      undoStack.length,
      redoStack.length,
      top,
      importPrompt,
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
  const actions = useContext(ActionsContext);
  if (!state || !actions) throw new Error("Studio is not ready.");
  return useMemo(() => ({ ...state, ...actions }), [state, actions]);
}

/** Actions only. The object never changes, so memoized components stay put. */
export function useStudioActions(): StudioActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error("Studio is not ready.");
  return actions;
}

/** The regular expression a spotlight highlights, or null when there is nothing to look for. */
export function spotlightPattern(spotlight: Spotlight): RegExp | null {
  if (!spotlight) return null;
  if (spotlight.origin === "insight") return termPattern(spotlight.terms);
  const query = spotlight.query;
  if (!query.trim()) return null;
  const body = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['\u2019]").replace(/\s+/g, "\\s+");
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
    return { id, title: chapter?.title ?? "Chapter", prose: texts[id] ?? "", tagId: chapter?.colorTagId ?? null };
  });
}

function fileName(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "manuscript";
}

async function saveBytes(filename: string, bytes: Uint8Array, mime: string): Promise<void> {
  if (isTauri()) {
    const tauri = await import("../storage/tauri");
    await tauri.saveTauriFile(filename, bytes);
    return;
  }
  saveBlob(filename, new Blob([bytes.slice()], { type: mime }));
}

/** Hand a file to the writer as a download. */
function bookWords(project: Project, texts: Record<string, string>): number {
  return manuscriptOrder(project).reduce((sum, id) => sum + cachedWordCount(texts[id] ?? ""), 0);
}

function seedGoals(project: Project, texts: Record<string, string>): Project {
  return withDayCount(project, texts, true);
}

function withDayCount(project: Project, texts: Record<string, string>, seed = false): Project {
  const day = writingDay(new Date(), deskGoals().dayEndsAt);
  const total = bookWords(project, texts);
  const goals = noteDay(project.goals, day, total, seed || !project.goals?.days?.[day]);
  if (project.goals?.days?.[day]?.start === goals.days?.[day]?.start && project.goals?.days?.[day]?.end === goals.days?.[day]?.end) return project;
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
  if (isTauri()) {
    const tauri = await import("../storage/tauri");
    const folder = await tauri.pickTauriFolder();
    if (!folder) return null;
    return { store: tauri.tauriFolderStore(folder), label: folder.split(/[\\/]/).pop() || fallbackLabel };
  }
  const browser = await import("../storage/browser");
  const handle = await browser.pickBrowserFolder();
  return { store: browser.browserFolderStore(handle), label: handle.name || fallbackLabel };
}

async function refreshAssets(
  store: ProjectStore,
  project: Project,
  setAssetUrls: (urls: Record<string, string>) => void,
): Promise<void> {
  const names = new Set<string>();
  for (const board of project.boards) {
    for (const node of board.nodes) {
      if (node.image) names.add(node.image);
    }
  }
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
