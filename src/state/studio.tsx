import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyzeBook } from "../analysis/client";
import type { BookStats } from "../analysis/stats";
import { analyzeStats } from "../analysis/statsClient";
import { noteKey, type Finding, type FindingGroup } from "../analysis/types";
import { blocksFromFile, type Block } from "../model/blocks";
import { bookFromProject } from "../model/book";
import { buildPrintHtml, type PrintLayout, type TrimSize } from "../model/exportPrint";
import { previewSplit, splitBlocks, type SplitPreview } from "../model/importPlan";
import {
  addChapter,
  createEmptyProject,
  importIntoProject,
  manuscriptOrder,
  removeChapter,
  renameChapter,
} from "../model/project";
import { createSample } from "../model/sample";
import { ASSETS_DIR, defaultTheme, type Project } from "../model/types";
import { createLibraryProject, deleteLibraryProject, libraryStore, listLibrary, type LibraryProject } from "../storage/library";
import { memoryStore } from "../storage/memory";
import { loadStudio, saveStudio } from "../storage/projectIO";
import { createSaver, type SaveState, type Saver } from "../storage/saver";
import { hashBytes, isTauri, type ProjectStore } from "../storage/store";
import { pageStyleVars, resolvePage } from "../model/pageStyle";
import { adoptLegacyTheme, currentAppearance } from "./appearance";
import { requestCaret } from "./caret";

export type View = "manuscript" | "outline" | "brainstorm" | "mood" | "analysis";

export const VIEWS: { id: View; label: string; hint: string }[] = [
  { id: "manuscript", label: "Write", hint: "Your chapters, one long page" },
  { id: "outline", label: "Outline", hint: "Acts, chapters, synopses and beats" },
  { id: "brainstorm", label: "Idea board", hint: "Map characters, plots and themes" },
  { id: "mood", label: "Mood board", hint: "Pictures that set the tone" },
  { id: "analysis", label: "Insights", hint: "Word use, style and rhythm" },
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

type StudioState = {
  project: Project | null;
  texts: Record<string, string>;
  view: View;
  activeChapterId: string | null;
  saveState: SaveState;
  error: string | null;
  toasts: Toast[];
  canUndo: boolean;
  undoLabel: string | null;
  importPrompt: ImportPrompt | null;
  printHtml: string | null;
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
  projects: LibraryProject[];
  projectsLoaded: boolean;
  projectsRoot: string;
  libraryId: string | null;
};

type StudioActions = {
  setView: (view: View) => void;
  selectChapter: (id: string, options?: { scroll?: boolean }) => void;
  dismissError: () => void;
  notify: (message: string, options?: Omit<Toast, "id" | "message">) => void;
  dismissToast: (id: number) => void;
  undo: () => void;
  cancelImport: () => void;
  confirmImport: (level: number) => void;
  closePrint: () => void;
  toggleGroup: (group: FindingGroup) => void;
  selectFinding: (finding: Finding) => void;
  dismissNote: (finding: Finding) => void;
  restoreNotes: () => void;
  showNote: (finding: Finding) => void;
  setSpotlight: (spotlight: { label: string; terms: string[] } | null, options?: { chapterId?: string }) => void;
  /** Open (or refocus) the find bar, optionally with a word to look for. */
  openFind: (query?: string) => void;
  updateFind: (patch: Partial<Pick<NonNullable<Spotlight>, "query" | "caseSensitive" | "wholeWord">>) => void;
  openSample: () => void;
  newProject: (title: string) => Promise<void>;
  openProject: () => Promise<void>;
  openLibraryProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  refreshProjects: () => void;
  closeProject: () => Promise<void>;
  saveNow: () => Promise<void>;
  saveToFolder: () => Promise<void>;
  importFile: (file: File) => Promise<void>;
  updateText: (id: string, prose: string) => void;
  changeProject: (recipe: (project: Project) => Project, options?: ChangeOptions) => void;
  createChapter: (afterId?: string) => string | null;
  renameChapter: (id: string, title: string) => void;
  deleteChapter: (id: string) => void;
  exportDocx: () => Promise<void>;
  exportEpub: () => Promise<void>;
  openPrint: (trim: TrimSize, layout?: PrintLayout) => void;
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
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [importPrompt, setImportPrompt] = useState<ImportPrompt | null>(null);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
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
  const live = useRef({ project, texts, store, undoStack, importPrompt, projects, libraryId, view });
  const savingToFolder = useRef(false);
  live.current = { project, texts, store, undoStack, importPrompt, projects, libraryId, view };
  const saver = useRef<Saver | null>(null);
  const toastSeq = useRef(0);

  const actions = useMemo<StudioActions>(() => {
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

    const startSaver = (nextStore: ProjectStore, nextProject: Project, nextTexts: Record<string, string>) => {
      saver.current?.dispose();
      const created = createSaver(
        nextStore,
        () => (live.current.project ? { project: live.current.project, texts: live.current.texts } : null),
        (state, message) => {
          setSaveState(state);
          if (state === "error" && message) setError(`Saving paused: ${message}. Bookplate will keep trying.`);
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
      startSaver(nextStore, nextProject, nextTexts);
      setStore(nextStore);
      setLibraryId(null);
      setProject(nextProject);
      setTexts(nextTexts);
      live.current = { ...live.current, project: nextProject, texts: nextTexts, store: nextStore };
      if (sameBook) {
        notify(note);
        return;
      }
      setUndoStack([]);
      setActiveChapterId(manuscriptOrder(nextProject)[0] ?? null);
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
      saver.current?.dispose();
      saver.current = null;
      setProject(null);
      setStore(null);
      setLibraryId(null);
      setTexts({});
      setUndoStack([]);
      setActiveChapterId(null);
      setImportPrompt(null);
      setPrintHtml(null);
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
      setUndoStack((stack) => stack.slice(0, -1));
      setProject(entry.project);
      setTexts(restoredTexts);
      live.current = { ...live.current, project: entry.project, texts: restoredTexts };
      saver.current?.schedule(150);
      notify(`Undid ${entry.label}`);
    };

    const openFromImport = (drafts: ReturnType<typeof splitBlocks>, source: string) => {
      const current = live.current;
      if (!current.project) return;
      const empty = !Object.values(current.texts).some((text) => text.trim());
      const imported = importIntoProject(current.project, drafts, current.texts, empty);
      commit(imported.project, imported.texts, { label: `import of ${source}` });
      setActiveChapterId(manuscriptOrder(imported.project)[0] ?? null);
      setViewState("manuscript");
      notify(`Imported ${drafts.length} chapter${drafts.length === 1 ? "" : "s"} from ${source}`);
    };

    const downloadBook = async (kind: "docx" | "epub") => {
      const current = live.current;
      if (!current.project) return;
      const book = bookFromProject(current.project, current.texts);
      const slug = current.project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "manuscript";
      try {
        if (kind === "docx") {
          const { buildDocx } = await import("../model/exportDocx");
          const bytes = await buildDocx(current.project.title, book);
          await saveBytes(`${slug}.docx`, bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        } else {
          const { buildEpub } = await import("../model/exportEpub");
          const bytes = await buildEpub(current.project.title, book);
          await saveBytes(`${slug}.epub`, bytes, "application/epub+zip");
        }
        notify(kind === "docx" ? "Exported a Word file" : "Exported an EPUB for KDP");
      } catch (reason) {
        fail(reason, "Could not export.");
      }
    };

    return {
      setView: (next) => setViewState(next),
      selectChapter: (id, options) => {
        setActiveChapterId(id);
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
      cancelImport: () => setImportPrompt(null),
      confirmImport: (level) => {
        const prompt = live.current.importPrompt;
        if (!prompt) return;
        setImportPrompt(null);
        openFromImport(splitBlocks(prompt.blocks, level), prompt.name);
      },
      closePrint: () => setPrintHtml(null),
      toggleGroup: (group) => setGroups((current) => ({ ...current, [group]: !current[group] })),
      selectFinding: (finding) => {
        setSelectedFindingId(finding.id);
        setSpotlightState(null);
        if (!finding.chapterId) return;
        setActiveChapterId(finding.chapterId);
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
          adopt(nextStore, sample.project, sample.texts, "The sample book is open. It lives in memory until you save it.");
        });
      },
      newProject: async (title) => {
        try {
          const name = title.trim() || "Untitled";
          const createdFolder = await createLibraryProject(name);
          const created = createEmptyProject(name);
          const nextStore = libraryStore(createdFolder);
          await saveStudio(nextStore, created.project, created.texts);
          adopt(nextStore, created.project, created.texts, `Created ${created.project.title}. Start typing on the page.`);
          setLibraryId(createdFolder.id);
          refreshProjects();
        } catch (reason) {
          fail(reason, "Could not create a project.");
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
          if (!listing) throw new Error("That project is no longer in the Bookplate folder.");
          const nextStore = libraryStore(listing);
          const loaded = await loadStudio(nextStore);
          adopt(nextStore, loaded.project, loaded.texts, `Welcome back to ${loaded.project.title}`);
          setLibraryId(listing.id);
        } catch (reason) {
          fail(reason, "Could not open that project.");
        }
      },
      deleteProject: async (id) => {
        try {
          if (live.current.libraryId === id) reset();
          await deleteLibraryProject(id);
          refreshProjects();
          notify("Book deleted");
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
          notify(live.current.store?.kind === "memory" ? "The sample is in memory. Use Save to folder to keep it." : "Everything is saved");
        } catch (reason) {
          fail(reason, "Could not save the project.");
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
          adopt(nextStore, current.project, current.texts, `Saved to your Bookplate folder as ${createdFolder.title}`, true);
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
      updateText: (id, prose) => {
        const nextTexts = { ...live.current.texts, [id]: prose };
        live.current = { ...live.current, texts: nextTexts };
        setTexts(nextTexts);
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
        if (afterId) {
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
        setActiveChapterId(added.id);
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
        setActiveChapterId((active) => (active === id ? manuscriptOrder(next)[0] ?? null : active));
        notify(`Deleted ${title}`, { action: { label: "Undo", run: undo } });
      },
      exportDocx: () => downloadBook("docx"),
      exportEpub: () => downloadBook("epub"),
      openPrint: (trim, layout = "book") => {
        const current = live.current;
        if (!current.project) return;
        setPrintHtml(
          buildPrintHtml(current.project.title, bookFromProject(current.project, current.texts), trim, {
            page: resolvePage(current.project.theme.page),
            layout,
            accent: currentAppearance().accent,
          }),
        );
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
  const hasProject = !!project;
  useEffect(() => {
    if (project) adoptLegacyTheme(project.theme.chrome, project.theme.accent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasProject]);
  useEffect(() => {
    const theme = project?.theme ?? defaultTheme();
    const root = document.documentElement;
    root.dataset.paper = theme.paper;
    const paper = theme.paper === "custom" ? theme.paperHex : paperPreset(theme.paper);
    root.style.setProperty("--paper", paper);
    root.style.setProperty("--ink", ink(paper));
    root.style.setProperty("--paper-muted", mutedInk(paper));
    const { vars, data } = pageStyleVars(resolvePage(theme.page));
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    for (const [name, value] of Object.entries(data)) root.dataset[name] = value;
  }, [project?.theme]);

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
    return manuscriptOrder(current).map((id) => {
      const chapter = current.chapters.find((item) => item.id === id);
      return { id, title: chapter?.title ?? "Chapter", prose: texts[id] ?? "", tagId: chapter?.colorTagId ?? null };
    });
  }, [shapeKey, texts]);

  const wantsFindings = view === "manuscript" || view === "analysis";
  useEffect(() => {
    if (!wantsFindings || analysisInput.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setAnalyzing(true);
      void analyzeBook(analysisInput)
        .then((next) => {
          if (cancelled) return;
          setFindings(next.findings);
          setAnalysisNote(next.note);
          setAnalysisError(null);
        })
        .catch((reason: unknown) => {
          if (cancelled) return;
          setAnalysisNote(null);
          setAnalysisError(reason instanceof Error ? reason.message : "Blue Pencil could not read this book.");
        })
        .finally(() => {
          if (!cancelled) setAnalyzing(false);
        });
    }, 1100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [analysisInput, wantsFindings]);

  useEffect(() => {
    if (view !== "analysis" || analysisInput.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setStatsBusy(true);
      void analyzeStats(analysisInput)
        .then((next) => {
          if (!cancelled) setStats(next);
        })
        .catch(() => {
          if (!cancelled) setStats(null);
        })
        .finally(() => {
          if (!cancelled) setStatsBusy(false);
        });
    }, stats ? 600 : 0);
    return () => {
      cancelled = true;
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
      saveState,
      error,
      toasts,
      canUndo: undoStack.length > 0,
      undoLabel: top?.label ?? null,
      importPrompt,
      printHtml,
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
      saveState,
      error,
      toasts,
      undoStack.length,
      top,
      importPrompt,
      printHtml,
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

async function saveBytes(filename: string, bytes: Uint8Array, mime: string): Promise<void> {
  if (isTauri()) {
    const tauri = await import("../storage/tauri");
    await tauri.saveTauriFile(filename, bytes);
    return;
  }
  const blob = new Blob([bytes.slice()], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

function paperPreset(paper: Project["theme"]["paper"]): string {
  if (paper === "white") return "#fffcf7";
  if (paper === "cream") return "#f7f1e3";
  return "#f4ecd8";
}

function mutedInk(hex: string): string {
  return ink(hex) === "#2b2416" ? "#7a6d58" : "#b9ad99";
}

function ink(hex: string): string {
  const raw = hex.replace("#", "");
  const red = Number.parseInt(raw.slice(0, 2), 16);
  const green = Number.parseInt(raw.slice(2, 4), 16);
  const blue = Number.parseInt(raw.slice(4, 6), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.62 ? "#2b2416" : "#f6f1e7";
}
