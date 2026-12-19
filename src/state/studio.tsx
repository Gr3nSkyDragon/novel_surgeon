import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyzeProse } from "../analysis/client";
import type { Finding, FindingGroup } from "../analysis/types";
import { blocksFromFile, type Block } from "../model/blocks";
import { bookFromProject } from "../model/book";
import { buildDocx } from "../model/exportDocx";
import { buildEpub } from "../model/exportEpub";
import { buildPrintHtml, type TrimSize } from "../model/exportPrint";
import { previewSplit, splitBlocks, type SplitPreview } from "../model/importPlan";
import {
  addChapter,
  createEmptyProject,
  filenameRenames,
  importIntoProject,
  manuscriptOrder,
  removeChapter,
} from "../model/project";
import { createSample } from "../model/sample";
import { ASSETS_DIR, defaultTheme, type Project } from "../model/types";
import { memoryStore } from "../storage/memory";
import { loadStudio, saveChapter, saveStudio } from "../storage/projectIO";
import { hashBytes, isTauri, type ProjectStore } from "../storage/store";

type View = "manuscript" | "outline" | "brainstorm" | "mood" | "analysis";

type ImportPrompt = {
  name: string;
  blocks: Block[];
  preview: SplitPreview;
};

type StudioValue = {
  project: Project | null;
  texts: Record<string, string>;
  view: View;
  setView: (view: View) => void;
  activeChapterId: string | null;
  selectChapter: (id: string) => void;
  status: string;
  error: string | null;
  dismissError: () => void;
  canUndo: boolean;
  undo: () => void;
  importPrompt: ImportPrompt | null;
  cancelImport: () => void;
  confirmImport: (level: number) => void;
  printHtml: string | null;
  closePrint: () => void;
  findings: Finding[];
  analysisError: string | null;
  groups: Record<FindingGroup, boolean>;
  toggleGroup: (group: FindingGroup) => void;
  selectedFindingId: string | null;
  selectFinding: (finding: Finding) => void;
  assetUrls: Record<string, string>;
  inMemory: boolean;
  openSample: () => void;
  newProject: () => Promise<void>;
  openProject: () => Promise<void>;
  saveToFolder: () => Promise<void>;
  importFile: (file: File) => Promise<void>;
  updateText: (id: string, prose: string) => void;
  changeProject: (recipe: (project: Project) => Project) => void;
  createChapter: () => void;
  deleteChapter: (id: string) => void;
  exportDocx: () => Promise<void>;
  exportEpub: () => Promise<void>;
  openPrint: (trim: TrimSize) => void;
  storeImage: (bytes: Uint8Array, mime: string) => Promise<string | null>;
};

const StudioContext = createContext<StudioValue | null>(null);

const holder = {
  current: {
    project: null as Project | null,
    texts: {} as Record<string, string>,
    setStatus: (_status: string) => {},
    setError: (_error: string | null) => {},
  },
};

const DEFAULT_GROUPS: Record<FindingGroup, boolean> = {
  repetition: true,
  style: true,
  rhythm: true,
  dialogue: true,
  narrative: true,
};

export function StudioProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<ProjectStore | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [view, setView] = useState<View>("manuscript");
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [status, setStatus] = useState("No project open");
  const [error, setError] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<Project[]>([]);
  const [importPrompt, setImportPrompt] = useState<ImportPrompt | null>(null);
  const [printHtml, setPrintHtml] = useState<string | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [groups, setGroups] = useState(DEFAULT_GROUPS);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({});
  const snapshot = useRef({ project, texts, store });
  snapshot.current = { project, texts, store };
  holder.current = { project, texts, setStatus, setError };
  const saveTimer = useRef<number | null>(null);

  const adopt = useCallback((nextStore: ProjectStore, nextProject: Project, nextTexts: Record<string, string>, note: string) => {
    setStore(nextStore);
    setProject(nextProject);
    setTexts(nextTexts);
    setUndoStack([]);
    setActiveChapterId(manuscriptOrder(nextProject)[0] ?? null);
    setStatus(note);
    setError(null);
    void refreshAssets(nextStore, nextProject, setAssetUrls);
  }, []);

  useEffect(() => {
    const theme = project?.theme ?? defaultTheme();
    document.documentElement.dataset.chrome = theme.chrome;
    document.documentElement.dataset.paper = theme.paper;
    document.documentElement.style.setProperty("--accent", accentColor(theme.accent));
    const paper = theme.paper === "custom" ? theme.paperHex : paperPreset(theme.paper);
    document.documentElement.style.setProperty("--paper", paper);
    document.documentElement.style.setProperty("--ink", ink(paper));
  }, [project?.theme]);

  useEffect(() => {
    if (!project || !activeChapterId) return;
    const prose = texts[activeChapterId] ?? "";
    const timer = window.setTimeout(() => {
      analyzeProse(prose)
        .then((next) => {
          setFindings(next);
          setAnalysisError(null);
        })
        .catch((reason: unknown) => {
          setFindings([]);
          setAnalysisError(reason instanceof Error ? reason.message : "Blue Pencil could not read this chapter.");
        });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [activeChapterId, project, texts]);

  const commit = useCallback((next: Project, nextTexts?: Record<string, string>) => {
    const current = snapshot.current;
    if (!current.store || !current.project) return;
    const previous = current.project;
    const textsNow = nextTexts ?? current.texts;
    const renames = filenameRenames(previous, next);
    const structureChanged =
      JSON.stringify(previous.acts) !== JSON.stringify(next.acts) ||
      manuscriptOrder(previous).join() !== manuscriptOrder(next).join();
    if (structureChanged) setUndoStack((stack) => [...stack, previous].slice(-30));
    setProject(next);
    if (nextTexts) setTexts(nextTexts);
    setStatus(current.store.kind === "memory" ? "Sample updated in memory" : "Saved");
    void saveStudio(current.store, next, textsNow, renames, previous).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Could not save the project.");
    });
  }, []);

  const updateText = useCallback((id: string, prose: string) => {
    setTexts((current) => ({ ...current, [id]: prose }));
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const current = snapshot.current;
      if (!current.store || !current.project) return;
      void saveChapter(current.store, current.project, id, prose).catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Could not save the chapter.");
      });
    }, 400);
  }, []);

  const value = useMemo<StudioValue>(() => {
    return {
      project,
      texts,
      view,
      setView,
      activeChapterId,
      selectChapter: setActiveChapterId,
      status,
      error,
      dismissError: () => setError(null),
      canUndo: undoStack.length > 0,
      undo: () => {
        const previous = undoStack[undoStack.length - 1];
        const current = snapshot.current;
        if (!previous || !current.project || !current.store) return;
        setUndoStack((stack) => stack.slice(0, -1));
        setProject(previous);
        void saveStudio(current.store, previous, current.texts, filenameRenames(current.project, previous), current.project);
        setStatus("Restored the previous order");
      },
      importPrompt,
      cancelImport: () => setImportPrompt(null),
      confirmImport: (level) => {
        const current = snapshot.current;
        if (!importPrompt || !current.project) return;
        const drafts = splitBlocks(importPrompt.blocks, level);
        const empty = !Object.values(current.texts).some((text) => text.trim());
        const imported = importIntoProject(current.project, drafts, current.texts, empty);
        setImportPrompt(null);
        commit(imported.project, imported.texts);
        setActiveChapterId(manuscriptOrder(imported.project)[0] ?? null);
        setStatus(`Imported ${drafts.length} chapter${drafts.length === 1 ? "" : "s"}`);
      },
      printHtml,
      closePrint: () => setPrintHtml(null),
      findings,
      analysisError,
      groups,
      toggleGroup: (group) => setGroups((current) => ({ ...current, [group]: !current[group] })),
      selectedFindingId,
      selectFinding: (finding) => {
        setSelectedFindingId(finding.id);
        if (activeChapterId) setView("manuscript");
      },
      assetUrls,
      inMemory: store?.kind === "memory",
      openSample: () => {
        const sample = createSample();
        const nextStore = memoryStore();
        void saveStudio(nextStore, sample.project, sample.texts).then(() => {
          adopt(nextStore, sample.project, sample.texts, "Sample is open in memory");
        });
      },
      newProject: async () => {
        try {
          const opened = await openFolderStore(folderNameFallback("Untitled"));
          if (!opened) return;
          const created = createEmptyProject(opened.label);
          await saveStudio(opened.store, created.project, created.texts);
          adopt(opened.store, created.project, created.texts, `Created ${opened.label}`);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "Could not create a project.");
        }
      },
      openProject: async () => {
        try {
          const opened = await openFolderStore("");
          if (!opened) return;
          const loaded = await loadStudio(opened.store);
          adopt(opened.store, loaded.project, loaded.texts, `Opened ${loaded.project.title}`);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "Could not open that folder.");
        }
      },
      saveToFolder: async () => {
        const current = snapshot.current;
        if (!current.store || !current.project) return;
        try {
          const opened = await openFolderStore(current.project.title);
          if (!opened) return;
          await saveStudio(opened.store, current.project, current.texts);
          const assets = await current.store.list(ASSETS_DIR);
          for (const name of assets) {
            const bytes = await current.store.readBytes(`${ASSETS_DIR}/${name}`);
            if (bytes) await opened.store.writeBytes(`${ASSETS_DIR}/${name}`, bytes);
          }
          adopt(opened.store, current.project, current.texts, `Saved to ${opened.label}`);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "Could not save the folder.");
        }
      },
      importFile: async (file) => {
        const current = snapshot.current;
        if (!current.project) {
          setError("Open or create a project before importing.");
          return;
        }
        const blocks = await blocksFromFile(file.name, await file.arrayBuffer());
        const preview = previewSplit(blocks);
        if (preview.auto && preview.choices[0]) {
          const drafts = splitBlocks(blocks, preview.choices[0].level);
          const empty = !Object.values(current.texts).some((text) => text.trim());
          const imported = importIntoProject(current.project, drafts, current.texts, empty);
          commit(imported.project, imported.texts);
          setActiveChapterId(manuscriptOrder(imported.project)[0] ?? null);
          setStatus(`Imported ${drafts.length} chapters from ${file.name}`);
          return;
        }
        setImportPrompt({ name: file.name, blocks, preview });
      },
      updateText,
      changeProject: (recipe) => {
        const current = snapshot.current.project;
        if (!current) return;
        commit(recipe(current));
      },
      createChapter: () => {
        const current = snapshot.current;
        if (!current.project) return;
        const added = addChapter(current.project);
        commit(added.project, { ...current.texts, [added.id]: "" });
        setActiveChapterId(added.id);
      },
      deleteChapter: (id) => {
        const current = snapshot.current;
        if (!current.project) return;
        const next = removeChapter(current.project, id);
        const nextTexts = { ...current.texts };
        delete nextTexts[id];
        commit(next, nextTexts);
        setActiveChapterId(manuscriptOrder(next)[0] ?? null);
      },
      exportDocx: () => downloadBook("docx"),
      exportEpub: () => downloadBook("epub"),
      openPrint: (trim) => {
        const current = snapshot.current;
        if (!current.project) return;
        setPrintHtml(buildPrintHtml(current.project.title, bookFromProject(current.project, current.texts), trim));
      },
      storeImage: async (bytes, mime) => {
        const current = snapshot.current;
        if (!current.store) return null;
        const extension = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
        const path = `${ASSETS_DIR}/${await hashBytes(bytes)}.${extension}`;
        await current.store.writeBytes(path, bytes);
        const url = URL.createObjectURL(new Blob([bytes.slice()], { type: mime }));
        setAssetUrls((currentUrls) => ({ ...currentUrls, [path]: url }));
        return path;
      },
    };
  }, [
    project,
    texts,
    view,
    activeChapterId,
    status,
    error,
    undoStack,
    importPrompt,
    printHtml,
    findings,
    analysisError,
    groups,
    selectedFindingId,
    assetUrls,
    store,
    adopt,
    commit,
    updateText,
  ]);

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioValue {
  const value = useContext(StudioContext);
  if (!value) throw new Error("Studio is not ready.");
  return value;
}

async function downloadBook(kind: "docx" | "epub"): Promise<void> {
  const current = holder.current;
  if (!current.project) return;
  const book = bookFromProject(current.project, current.texts);
  const slug = current.project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "manuscript";
  try {
    if (kind === "docx") {
      const bytes = await buildDocx(current.project.title, book);
      await saveBytes(
        `${slug}-draft2digital.docx`,
        bytes,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      );
    } else {
      const bytes = await buildEpub(current.project.title, book);
      await saveBytes(`${slug}.epub`, bytes, "application/epub+zip");
    }
    current.setStatus(kind === "docx" ? "Exported a Draft2Digital Word file" : "Exported a KDP EPUB");
  } catch (reason) {
    current.setError(reason instanceof Error ? reason.message : "Could not export.");
  }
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
  URL.revokeObjectURL(url);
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

function folderNameFallback(name: string): string {
  return name;
}

async function refreshAssets(
  store: ProjectStore,
  project: Project,
  setAssetUrls: (urls: Record<string, string>) => void,
): Promise<void> {
  const urls: Record<string, string> = {};
  const names = new Set<string>();
  for (const board of project.boards) {
    for (const node of board.nodes) {
      if (node.image) names.add(node.image);
    }
  }
  for (const path of names) {
    const bytes = await store.readBytes(path);
    if (!bytes) continue;
    const type = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
    urls[path] = URL.createObjectURL(new Blob([bytes.slice()], { type }));
  }
  setAssetUrls(urls);
}

function accentColor(accent: Project["theme"]["accent"]): string {
  if (accent === "blue") return "#3d7ea6";
  if (accent === "green") return "#4f8f6a";
  if (accent === "rose") return "#b85c6e";
  return "#c4842d";
}

function paperPreset(paper: Project["theme"]["paper"]): string {
  if (paper === "white") return "#fffcf7";
  if (paper === "cream") return "#f7f1e3";
  if (paper === "custom") return "#f4ecd8";
  return "#f4ecd8";
}

function ink(hex: string): string {
  const raw = hex.replace("#", "");
  const red = Number.parseInt(raw.slice(0, 2), 16);
  const green = Number.parseInt(raw.slice(2, 4), 16);
  const blue = Number.parseInt(raw.slice(4, 6), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.62 ? "#2b2416" : "#f6f1e7";
}
