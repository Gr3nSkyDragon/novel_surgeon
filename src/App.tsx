import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Home } from "./components/Home";
import {
  BooksIcon,
  BulbIcon,
  ChartIcon,
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  DownloadIcon,
  ImageIcon,
  KeyboardIcon,
  ListIcon,
  MoreIcon,
  PenIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SidebarIcon,
  UndoIcon,
  UploadIcon,
} from "./components/Icons";
import { ManuscriptView } from "./components/ManuscriptView";
import { SettingsDialog } from "./components/SettingsDialog";
import { TRIM_SIZES, type PrintLayout, type TrimSize } from "./model/exportPrint";
import type { ColorTag, Act, Chapter } from "./model/types";
import { cachedWordCount } from "./model/wordcache";
import { setAppearance, useAppearance } from "./state/appearance";
import { StudioProvider, VIEWS, useStudio, useStudioActions, type View } from "./state/studio";

// The manuscript is the landing view; everything else loads on first visit.
const OutlineView = lazy(() => import("./components/OutlineView").then((module) => ({ default: module.OutlineView })));
const BoardView = lazy(() => import("./components/BoardView").then((module) => ({ default: module.BoardView })));
const InsightsView = lazy(() => import("./components/InsightsView").then((module) => ({ default: module.InsightsView })));

const VIEW_ICONS: Record<View, typeof PenIcon> = {
  manuscript: PenIcon,
  outline: ListIcon,
  brainstorm: BulbIcon,
  mood: ImageIcon,
  analysis: ChartIcon,
};

export function App() {
  return (
    <StudioProvider>
      <Shell />
    </StudioProvider>
  );
}

function Shell() {
  const studio = useStudio();
  const appearance = useAppearance();
  const collapsed = appearance.sidebar === "collapsed";
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  useShortcuts(() => setShortcutsOpen(true));
  if (!studio.project) {
    return (
      <>
        <Home />
        <Toasts />
      </>
    );
  }
  return (
    <div className={collapsed ? "app sidebar-collapsed" : "app"}>
      <Sidebar
        collapsed={collapsed}
        title={studio.project.title}
        acts={studio.project.acts}
        chapters={studio.project.chapters}
        colorTags={studio.project.colorTags}
        texts={studio.texts}
        view={studio.view}
        activeChapterId={studio.activeChapterId}
        onShortcuts={() => setShortcutsOpen(true)}
      />
      <div className="main">
        <TopBar />
        {studio.error && (
          <div className="banner" role="alert">
            <span>{studio.error}</span>
            <button type="button" className="ghost" onClick={studio.dismissError}>
              Dismiss
            </button>
          </div>
        )}
        <Suspense fallback={<div className="view-loading">Opening…</div>}>
          {studio.view === "manuscript" && <ManuscriptView />}
          {studio.view === "outline" && <OutlineView />}
          {studio.view === "brainstorm" && <BoardView key="brainstorm" kind="brainstorm" />}
          {studio.view === "mood" && <BoardView key="mood" kind="mood" />}
          {studio.view === "analysis" && <InsightsView />}
        </Suspense>
      </div>
      {studio.importPrompt && <ImportDialog />}
      {studio.printHtml && <PrintDialog html={studio.printHtml} onClose={studio.closePrint} />}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      <Toasts />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                             */
/* ------------------------------------------------------------------ */

const Sidebar = memo(function Sidebar({
  collapsed,
  title,
  acts,
  chapters,
  colorTags,
  texts,
  view,
  activeChapterId,
  onShortcuts,
}: {
  collapsed: boolean;
  title: string;
  acts: Act[];
  chapters: Chapter[];
  colorTags: ColorTag[];
  texts: Record<string, string>;
  view: View;
  activeChapterId: string | null;
  onShortcuts: () => void;
}) {
  const actions = useStudioActions();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const total = useMemo(() => chapters.reduce((sum, chapter) => sum + cachedWordCount(texts[chapter.id] ?? ""), 0), [chapters, texts]);
  const byId = useMemo(() => new Map(chapters.map((chapter) => [chapter.id, chapter])), [chapters]);
  const tagById = useMemo(() => new Map(colorTags.map((tag) => [tag.id, tag])), [colorTags]);
  const showActs = acts.length > 1;

  if (collapsed) {
    return (
      <aside className="sidebar rail" aria-label="Book">
        <button type="button" className="rail-button" title="Show the sidebar (Ctrl+\\)" aria-label="Show the sidebar" onClick={() => setAppearance({ sidebar: "open" })}>
          <SidebarIcon />
        </button>
        <button type="button" className="rail-button" title="Back to the library" aria-label="Back to the library" onClick={() => void actions.closeProject()}>
          <BooksIcon />
        </button>
        <nav className="rail-nav" aria-label="Views">
          {VIEWS.map((item, index) => {
            const Icon = VIEW_ICONS[item.id];
            return (
              <button
                key={item.id}
                type="button"
                className={view === item.id ? "rail-button active" : "rail-button"}
                aria-current={view === item.id ? "page" : undefined}
                aria-label={item.label}
                title={`${item.label} (Ctrl+${index + 1})`}
                onClick={() => actions.setView(item.id)}
              >
                <Icon />
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          className="rail-button"
          title="New chapter"
          aria-label="New chapter"
          onClick={() => {
            const id = actions.createChapter(activeChapterId ?? undefined);
            if (id) actions.selectChapter(id, { scroll: true });
          }}
        >
          <PlusIcon />
        </button>
      </aside>
    );
  }

  return (
    <aside className="sidebar" aria-label="Book">
      <div className="sidebar-top">
        <button type="button" className="back-link" onClick={() => void actions.closeProject()}>
          <ChevronLeftIcon size={16} /> <BooksIcon size={16} /> Library
        </button>
        <button type="button" className="icon-button" title="Hide the sidebar (Ctrl+\\)" aria-label="Hide the sidebar" onClick={() => setAppearance({ sidebar: "collapsed" })}>
          <SidebarIcon size={17} />
        </button>
      </div>
      <div className="book-heading">
        <strong title={title}>{title}</strong>
        <span className="muted">
          {total.toLocaleString()} words · {chapters.length} chapter{chapters.length === 1 ? "" : "s"}
        </span>
      </div>
      <nav className="nav" aria-label="Views">
        {VIEWS.map((item, index) => {
          const Icon = VIEW_ICONS[item.id];
          return (
            <button
              key={item.id}
              type="button"
              className={view === item.id ? "nav-link active" : "nav-link"}
              aria-current={view === item.id ? "page" : undefined}
              title={`${item.hint} (Ctrl+${index + 1})`}
              onClick={() => actions.setView(item.id)}
            >
              <Icon />
              <span>{item.label}</span>
              <kbd>{index + 1}</kbd>
            </button>
          );
        })}
      </nav>

      <div className="chapters-head">
        <span>Chapters</span>
        <button
          type="button"
          className="icon-button"
          aria-label="New chapter"
          title="New chapter"
          onClick={() => {
            const id = actions.createChapter(activeChapterId ?? undefined);
            if (id) {
              actions.selectChapter(id, { scroll: true });
              setRenaming(id);
            }
          }}
        >
          <PlusIcon size={16} />
        </button>
      </div>
      <div className="chapter-list">
        {acts.map((act) => (
          <div key={act.id} className="chapter-group">
            {showActs && <div className="act-label">{act.title}</div>}
            {act.chapterIds.map((id) => {
              const chapter = byId.get(id);
              if (!chapter) return null;
              const tag = chapter.colorTagId ? tagById.get(chapter.colorTagId) : undefined;
              const active = id === activeChapterId && view === "manuscript";
              if (renaming === id) {
                return (
                  <input
                    key={id}
                    className="chapter-rename"
                    aria-label="Chapter name"
                    defaultValue={chapter.title}
                    autoFocus
                    onFocus={(event) => event.target.select()}
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value && value !== chapter.title) actions.renameChapter(id, value);
                      setRenaming(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                      if (event.key === "Escape") setRenaming(null);
                    }}
                  />
                );
              }
              return (
                <div key={id} className={active ? "chapter-link active" : "chapter-link"}>
                  <button
                    type="button"
                    className="chapter-open"
                    onClick={() => actions.selectChapter(id, { scroll: true })}
                    onDoubleClick={() => setRenaming(id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setMenuFor(id);
                    }}
                    title="Click to open · double-click to rename"
                  >
                    <span className="tag-dot" style={{ background: tag?.hex ?? "transparent" }} title={tag?.name ?? "No tag"} />
                    <span className="chapter-name">{chapter.title || "Untitled chapter"}</span>
                    <span className="chapter-words">{shortCount(cachedWordCount(texts[id] ?? ""))}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-button chapter-more"
                    aria-label={`More for ${chapter.title}`}
                    onClick={() => setMenuFor(menuFor === id ? null : id)}
                    onBlur={() => window.setTimeout(() => setMenuFor((current) => (current === id ? null : current)), 150)}
                  >
                    <MoreIcon size={16} />
                  </button>
                  {menuFor === id && (
                    <div className="popover-menu chapter-menu" role="menu">
                      <button type="button" role="menuitem" onClick={() => setRenaming(id)}>
                        Rename
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          const added = actions.createChapter(id);
                          if (added) {
                            actions.selectChapter(added, { scroll: true });
                            setRenaming(added);
                          }
                        }}
                      >
                        New chapter after this
                      </button>
                      <button type="button" role="menuitem" className="danger-text" onClick={() => actions.deleteChapter(id)}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="sidebar-foot">
        <label className="foot-button" title="Bring in a .docx, .md, .txt or .rtf file">
          <UploadIcon size={16} /> Import a file
          <input
            type="file"
            accept=".docx,.md,.markdown,.txt,.rtf"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void actions.importFile(file);
            }}
          />
        </label>
        <button type="button" className="foot-button" onClick={onShortcuts}>
          <KeyboardIcon size={16} /> Shortcuts
        </button>
      </div>
    </aside>
  );
});

function shortCount(value: number): string {
  if (value < 1000) return String(value);
  return `${(value / 1000).toFixed(value < 10000 ? 1 : 0)}k`;
}

/* ------------------------------------------------------------------ */
/* Top bar                                                             */
/* ------------------------------------------------------------------ */

function TopBar() {
  const studio = useStudio();
  const [exportOpen, setExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const current = VIEWS.find((item) => item.id === studio.view);
  return (
    <header className="topbar">
      <div className="view-title">
        <h1>{current?.label}</h1>
        <span className="muted">{current?.hint}</span>
      </div>
      <div className="top-actions">
        <SaveIndicator />
        <button
          type="button"
          className="ghost"
          disabled={!studio.canUndo}
          onClick={studio.undo}
          title={studio.undoLabel ? `Undo ${studio.undoLabel} (Ctrl+Z)` : "Nothing to undo"}
        >
          <UndoIcon size={16} /> Undo
        </button>
        {studio.inMemory && (
          <button type="button" className="primary" onClick={() => void studio.saveToFolder()}>
            Save to my library
          </button>
        )}
        <div className="popover-wrap">
          <button type="button" className="ghost" aria-expanded={exportOpen} onClick={() => setExportOpen((open) => !open)}>
            <DownloadIcon size={16} /> Export
          </button>
          {exportOpen && (
            <Popover onClose={() => setExportOpen(false)}>
              <div className="popover-menu wide" role="menu">
                <button type="button" role="menuitem" onClick={() => { setExportOpen(false); void studio.exportDocx(); }}>
                  <strong>Word document</strong>
                  <span className="muted">.docx for editors and agents</span>
                </button>
                <button type="button" role="menuitem" onClick={() => { setExportOpen(false); void studio.exportEpub(); }}>
                  <strong>EPUB e-book</strong>
                  <span className="muted">Ready for Kindle Direct Publishing</span>
                </button>
                <button type="button" role="menuitem" onClick={() => { setExportOpen(false); studio.openPrint("trade"); }}>
                  <strong>Print-ready PDF</strong>
                  <span className="muted">Pick a trim size and preview pages</span>
                </button>
              </div>
            </Popover>
          )}
        </div>
        <button type="button" className="icon-button" aria-label="Find in book" title="Find in book (Ctrl+F)" onClick={() => studio.openFind()}>
          <SearchIcon />
        </button>
        <div className="popover-wrap">
          <button
            type="button"
            className="icon-button"
            aria-label="Settings"
            title="Settings: theme, page and drop caps"
            aria-haspopup="dialog"
            onClick={() => setSettingsOpen((open) => !open)}
          >
            <SettingsIcon />
          </button>
          {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
        </div>
      </div>
    </header>
  );
}

function SaveIndicator() {
  const studio = useStudio();
  if (studio.inMemory) return <span className="save-state warn" title="This sample is not saved to disk">In memory only</span>;
  const label =
    studio.saveState === "saving" || studio.saveState === "pending"
      ? "Saving…"
      : studio.saveState === "error"
        ? "Retrying save…"
        : "Saved";
  return (
    <span className={`save-state ${studio.saveState}`} role="status" aria-live="polite" title="Bookplate saves as you type (Ctrl+S saves now)">
      {studio.saveState === "saved" && <CheckIcon size={14} />}
      {label}
    </span>
  );
}

function Popover({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.parentElement?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div ref={ref} className="popover">
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts, dialogs, shortcuts                                          */
/* ------------------------------------------------------------------ */

function Toasts() {
  const studio = useStudio();
  if (studio.toasts.length === 0) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {studio.toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.tone ?? "info"}`}>
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.action?.run();
                studio.dismissToast(toast.id);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" className="icon-button" aria-label="Dismiss" onClick={() => studio.dismissToast(toast.id)}>
            <CloseIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function appearanceSidebar(): string {
  return document.querySelector(".app.sidebar-collapsed") ? "collapsed" : "open";
}

function useShortcuts(openHelp: () => void) {
  const actions = useStudioActions();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && !event.shiftKey && !event.altKey && /^[1-5]$/.test(event.key)) {
        event.preventDefault();
        actions.setView(VIEWS[Number(event.key) - 1].id);
        return;
      }
      if (mod && event.key === "\\") {
        event.preventDefault();
        setAppearance({ sidebar: appearanceSidebar() === "collapsed" ? "open" : "collapsed" });
        return;
      }
      if (mod && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        // Searching for the word under a selection is the common case.
        const selected = window.getSelection()?.toString().trim() ?? "";
        actions.openFind(selected && selected.length <= 80 && !selected.includes("\n") ? selected : undefined);
        return;
      }
      if (mod && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void actions.saveNow();
        return;
      }
      if (mod && !event.shiftKey && event.key.toLowerCase() === "z" && !isTyping(event.target)) {
        event.preventDefault();
        actions.undo();
        return;
      }
      if (event.key === "?" && !isTyping(event.target)) {
        event.preventDefault();
        openHelp();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions, openHelp]);
}

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const rows: [string, string][] = [
    ["Ctrl + 1 … 5", "Switch between Write, Outline, Idea board, Mood board and Insights"],
    ["Ctrl + F", "Find in the whole book; Enter and Shift + Enter step through the matches, Esc closes"],
    ["Ctrl + S", "Save right now (Bookplate also saves as you type)"],
    ["Ctrl + \\", "Hide or show the sidebar"],
    ["Ctrl + Z", "Undo the last change to the outline, boards or chapters"],
    ["Ctrl + B / Ctrl + I", "Bold and italic while writing"],
    ["Double-click", "On a board: add a note. On a bubble: edit it. On a chapter name: rename it"],
    ["Tab", "On a board: add a bubble connected to the selected one"],
    ["Enter / F2", "On a board: edit the selected bubble"],
    ["Delete", "On a board: remove the selected bubble or line (Undo brings it back)"],
    ["?", "Show this list"],
  ];
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        <dl className="shortcut-list">
          {rows.map(([keys, text]) => (
            <div key={keys}>
              <dt><kbd>{keys}</kbd></dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function ImportDialog() {
  const studio = useStudio();
  const prompt = studio.importPrompt;
  if (!prompt) return null;
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="import-title">
      <div className="modal">
        <h2 id="import-title">Where do your chapters start?</h2>
        <p className="muted">{prompt.name} could be split a few ways. Pick the headings that begin each chapter.</p>
        <div className="choices">
          {prompt.preview.choices.map((choice) => (
            <button key={choice.level} type="button" onClick={() => studio.confirmImport(choice.level)}>
              <strong>{choice.label}</strong>
              <span className="muted">{choice.titles.slice(0, 6).join(" · ")}</span>
            </button>
          ))}
        </div>
        <button type="button" className="ghost" onClick={studio.cancelImport}>
          Cancel
        </button>
      </div>
    </div>
  );
}

type PreviewZoom = "fit" | "spread" | 0.5 | 0.75 | 1;

function PrintDialog({ html, onClose }: { html: string; onClose: () => void }) {
  const studio = useStudio();
  const [trim, setTrim] = useState<TrimSize>("trade");
  const [layout, setLayout] = useState<PrintLayout>("book");
  const [zoom, setZoom] = useState<PreviewZoom>("fit");
  const [margins, setMargins] = useState(false);
  const [busy, setBusy] = useState(true);
  const [pages, setPages] = useState(0);
  const [failed, setFailed] = useState(false);
  const [pageWidth, setPageWidth] = useState(0);
  const [hostWidth, setHostWidth] = useState(0);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let destroy = () => {};
    setBusy(true);
    setFailed(false);
    const parsed = new DOMParser().parseFromString(html, "text/html");
    // Paged.js flows the *children* of what it is given, so hand it a holder
    // with the .book-print wrapper inside: the wrapper is then carried onto
    // every page and the print styles (all scoped to .book-print) apply.
    const content = document.createElement("div");
    const book = parsed.querySelector(".book-print");
    if (book) content.appendChild(document.importNode(book, true));
    else content.innerHTML = `<div class="book-print">${parsed.body.innerHTML}</div>`;
    const css = parsed.querySelector("style")?.textContent ?? "";
    // Each layout run gets its own box, so a slow earlier run never draws into a newer one.
    const target = document.createElement("div");
    target.className = "print-pages";
    host.replaceChildren(target);
    void import("pagedjs")
      .then(async ({ Previewer }) => {
        if (cancelled) return;
        const previewer = new Previewer();
        destroy = () => previewer.polisher.destroy();
        // Paged.js only applies @page rules (trim size, margins, running heads)
        // from the stylesheets it is handed, so pass the book's CSS directly.
        const flow = await previewer.preview(content, [{ [`${location.origin}/bookplate-print.css`]: css }], target);
        if (cancelled) return;
        setPages(flow.total ?? target.querySelectorAll(".pagedjs_page").length);
        setPageWidth((target.querySelector(".pagedjs_page") as HTMLElement | null)?.offsetWidth ?? 0);
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        target.replaceChildren(content);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
      destroy();
      target.remove();
    };
  }, [html]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(() => setHostWidth(host.clientWidth));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const rebuild = (nextTrim: TrimSize, nextLayout: PrintLayout) => studio.openPrint(nextTrim, nextLayout);
  const scale =
    zoom === "fit" ? (pageWidth ? Math.min(1, (hostWidth - 48) / pageWidth) : 1) : zoom === "spread" ? (pageWidth ? Math.min(1, (hostWidth - 72) / (pageWidth * 2)) : 0.5) : zoom;
  const trimLabel = TRIM_SIZES.find((item) => item.id === trim)?.label ?? "";

  return (
    <div className="modal-back print-back" role="dialog" aria-modal="true" aria-labelledby="print-title" onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <div className="print-panel">
        <div className="toolbar">
          <h2 id="print-title">Print-ready PDF</h2>
          <label className="field-inline">
            Trim size
            <select
              value={trim}
              onChange={(event) => {
                const next = event.target.value as TrimSize;
                setTrim(next);
                rebuild(next, layout);
              }}
            >
              {TRIM_SIZES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field-inline" title="Book style indents, justifies and hyphenates, like a printed novel. Your font, indent size and drop cap always carry over.">
            Layout
            <select
              value={layout}
              onChange={(event) => {
                const next = event.target.value as PrintLayout;
                setLayout(next);
                rebuild(trim, next);
              }}
            >
              <option value="book">Book style</option>
              <option value="page">Match my page settings</option>
            </select>
          </label>
          <span className="spacer" />
          <button type="button" className="primary" onClick={() => window.print()} disabled={busy}>
            Print or save as PDF
          </button>
          <button type="button" className="ghost icon-button" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="toolbar print-subbar">
          <span className="muted small" aria-live="polite">
            {busy ? "Laying out pages…" : failed ? "Couldn't lay out pages, so this is a plain preview." : `${trimLabel} · ${pages} ${pages === 1 ? "page" : "pages"}`}
          </span>
          <span className="spacer" />
          <label className="toggle-line small-toggle">
            <input type="checkbox" checked={margins} onChange={(event) => setMargins(event.target.checked)} />
            <span className="switch" aria-hidden="true" />
            Show margins
          </label>
          <div className="segmented" role="group" aria-label="Zoom">
            {(
              [
                ["fit", "Fit"],
                ["spread", "Spreads"],
                [0.5, "50%"],
                [0.75, "75%"],
                [1, "100%"],
              ] as [PreviewZoom, string][]
            ).map(([value, label]) => (
              <button key={String(value)} type="button" className={zoom === value ? "on" : ""} aria-pressed={zoom === value} onClick={() => setZoom(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div
          ref={hostRef}
          className={`paged-preview${margins ? " show-margins" : ""}${zoom === "spread" ? " spreads" : ""}`}
          style={{ "--preview-zoom": scale } as CSSProperties}
          tabIndex={0}
          aria-label="Page preview"
        />
      </div>
    </div>
  );
}
