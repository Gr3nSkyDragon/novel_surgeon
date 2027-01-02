import { t, tn, tx } from "./i18n";
import { Dialog } from "./components/Dialog";
import { EpubExport } from "./components/EpubExport";
import { WordExport } from "./components/WordExport";
import { Suspense, lazy, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { lexiconSpellings } from "./model/lexicon";
import { lengthFlag, lengthNorm, type LengthFlag } from "./analysis/chapterLength";
import { useFitBeside, useSafeHover } from "./components/flyout";
import { ChapterTools } from "./components/ChapterTools";
import { Home } from "./components/Home";
import { Fleming } from "./components/Fleming";
import { insertBefore, placeAt, useDragSlide } from "./components/dragSlide";
import { useDragScroll } from "./components/dragScroll";
import {
  BooksIcon,
  BulbIcon,
  ChartIcon,
  TableIcon,
  GraphIcon,
  SubwayIcon,
  TimelineIcon,
  OpenBookIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  KeyboardIcon,
  ListIcon,
  MoreIcon,
  PenIcon,
  PhoneIcon,
  PlusIcon,
  ScissorsIcon,
  SearchIcon,
  SettingsIcon,
  ShrinkIcon,
  FitIcon,
  SidebarIcon,
  ResearchIcon,
  ScratchpadIcon,
  BesideIcon,
  StickyNoteIcon,
  UndoIcon,
  RedoIcon,
  UploadIcon,
  SproutIcon,
} from "./components/Icons";
import { AudiobookDialog } from "./components/AudiobookDialog";
import { SerialDialog } from "./components/SerialDialog";
import { TableReadDialog } from "./components/TableReadDialog";
import { AudiobookButton, ReadAloud, toggleReading, useReadingShortcut } from "./components/ReadAloud";
import { UpdateButton, Updates } from "./components/Updates";
import { ManuscriptView } from "./components/ManuscriptView";
import { MoodLogDialog, MoodPrompt } from "./components/MoodLog";
import { MinimalFloats } from "./components/MinimalFloats";
import { NotesSidebar } from "./components/NotesSidebar";
import { PageDictation } from "./components/PageDictation";
import { TagPicker } from "./components/TagPicker";
import { usePageZoom, useWheelZoom, useZoomFlash, zoomPage } from "./components/pageZoom";
import { SPRINT_EVENT, SprintDialog, SprintKeeper, SprintPill } from "./components/Sprints";
import { BoxDesigner } from "./components/BoxDesigner";
import { ClashesDialog } from "./components/ClashesDialog";
import { openClashes } from "./state/clashesOpen";
import { clashesOf } from "./model/clashes";
import { PhoneDialog, openPhone, openScribe } from "./components/PhoneDialog";
import { NotesImportDialog } from "./components/NotesImportDialog";
import { LessonsHere } from "./components/Lessons";
import { LESSONS } from "./model/lessons";
import { Palette, openPalette, type Command } from "./components/Palette";
import { pickFile } from "./components/pickFile";
import { setRevising } from "./state/revising";
import { openScratchpad, ScratchpadPage, splitFrom, toggleScratchpad } from "./components/Scratchpad";
import { bookKey, ReferencePane } from "./components/ReferencePane";
import { padBeside, pinReference, setPadBeside, showBeside, useReference } from "./state/reference";
import { BackupsDialog } from "./components/Backups";
import { RevisionsMenu } from "./components/RevisionsMenu";
import { PageViewDialog } from "./components/PageViewDialog";
import { SeriesKeeper, useSeriesPlace } from "./state/series";
import { SettingsDialog } from "./components/SettingsDialog";
import { GoalsDialog } from "./components/GoalsDialog";
import { stopDictation } from "./dictation/dictation";
import { PAGE_HEADERS, SHEET_SIZES, TRIM_GROUPS, TRIM_SIZES, kdpCustomSize, type PrintLayout, type SheetSize, type TrimSize, type PageHeaders } from "./model/exportPrint";
import { fillBookPages, pagePlan } from "./model/pageNumbers";
import { layOutBook } from "./model/bookLayout";
import { bookAuthor } from "./model/frontPages";
import { KDP_PAPERS, coverSize, kdpCoverHtml, type KdpPaper } from "./model/kdpCover";
import { coverInExports } from "./model/cover";
import { hasPaperback } from "./model/paperback";
import { MadeCover, ReadyCoverPage } from "./components/PaperbackCover";
import { useHasCover } from "./state/coverPicture";
import { BACK_PAGES } from "./model/backPages";
import { FRONT_PAGES } from "./model/frontPages";
import { passageTitle } from "./model/passages";
import type { ColorTag, Act, Chapter, BookPageKind, Passage, Project } from "./model/types";
import { cachedWordCount } from "./model/wordcache";
import { currentAppearance, setAppearance, useAppearance, type MinimalPart } from "./state/appearance";
import { useVimMode } from "./state/vim";
import { openChapterTool } from "./state/chapterTools";
import { keepSettings } from "./state/keptSettings";
import { focusSoon } from "./components/focusSoon";
import { pageDictating, stopPageDictation, togglePageDictation, usePageDictation } from "./state/pageDictation";
import { askMood } from "./state/mood";
import { BookTurner } from "./components/BookTurner";
import { COVER_OPENING, clampOpening, facingPages, lastOpening, openingOf } from "./model/spreads";
import { canSavePdf, saveHtmlPdf, savePagesPdf, teachSpelling } from "./state/pdfSave";
import { notesPanel, setLayout, setNotesPanel, setSidebar, useNotesPanel, useSidebar, type Layout } from "./state/notesPanel";
import { requestPlaceholder } from "./state/placeholder";
import { readFrom, stopReading, useReading } from "./state/readAloud";
import { stopAudiobook } from "./state/audiobook";
import { enterMinimal, exitMinimal, toggleMinimal } from "./state/minimal";
import { PAPERS, type Paper } from "./model/report";
import { StudioProvider, VIEWS, partTitle, useStudio, useStudioActions, type PrintJob, type StudioActions, type View } from "./state/studio";
import { useDismiss } from "./components/useDismiss";
import { firstCountedId, prologueId } from "./model/chapterNumbers";
import { PAD } from "./model/phone";
import { addAct, looseOrder, manuscriptOrder, onlyChapters, renameAct, setChapterColor, startActAt, type ChapterSpot } from "./model/project";

// The manuscript is the landing view; everything else loads on first visit.
const OutlineView = lazy(() => import("./components/OutlineView").then((module) => ({ default: module.OutlineView })));
const BoardView = lazy(() => import("./components/BoardView").then((module) => ({ default: module.BoardView })));
const PlotlinesView = lazy(() => import("./components/PlotlinesView").then((module) => ({ default: module.PlotlinesView })));
const StoryGraphView = lazy(() => import("./components/StoryGraphView").then((module) => ({ default: module.StoryGraphView })));
const PlotGridView = lazy(() => import("./components/PlotGridView").then((module) => ({ default: module.PlotGridView })));
const TimelineView = lazy(() => import("./components/TimelineView").then((module) => ({ default: module.TimelineView })));
const StoryBibleView = lazy(() => import("./components/StoryBibleView").then((module) => ({ default: module.StoryBibleView })));
const SeriesPage = lazy(() => import("./components/SeriesPage").then((module) => ({ default: module.SeriesPage })));
const ScriptDesk = lazy(() => import("./components/script/ScriptDesk").then((module) => ({ default: module.ScriptDesk })));
const ResearchPage = lazy(() => import("./components/Research").then((module) => ({ default: module.ResearchPage })));
const InsightsView = lazy(() => import("./components/InsightsView").then((module) => ({ default: module.InsightsView })));

const VIEW_ICONS: Record<View, typeof PenIcon> = {
  manuscript: PenIcon,
  outline: ListIcon,
  brainstorm: BulbIcon,
  analysis: ChartIcon,
  plotgrid: TableIcon,
  storygraph: GraphIcon,
  plotlines: SubwayIcon,
  timeline: TimelineIcon,
  bible: OpenBookIcon,
  scratchpad: ScratchpadIcon,
  research: ResearchIcon,
};

export function App() {
  return (
    <StudioProvider>
      <Shell />
      <Fleming />
      {/* Outside the pages: a phone can open a book, and still waits for its answer. */}
      <PhoneDialog />
      <ClashesDialog />
      <BoxDesigner />
    </StudioProvider>
  );
}

function Shell() {
  const studio = useStudio();
  const appearance = useAppearance();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const openTable = useCallback(() => setTableOpen(true), []);
  const openAudio = useCallback(() => setAudioOpen(true), []);
  const { open: notesOpen, tab } = useNotesPanel();
  const series = useSeriesPlace();
  const onScratchpad = studio.view === "scratchpad";
  useReadingShortcut(studio.activeChapterId, onScratchpad && studio.padPageId !== PAD ? studio.padPageId : null);
  const pinned = useReference(studio.project ? bookKey(studio.libraryId, studio.project) : "");
  // The scratchpad is in one place at a time: with the page taken over by it, it isn't beside it too.
  const split = notesOpen && tab === "reference" && !(onScratchpad && pinned?.kind === "pad");
  const layout: Layout = split ? (pinned?.kind === "pad" ? "pad" : "beside") : onScratchpad ? "scratchpad" : "alone";
  const sidebar = useSidebar(layout);
  const beside = notesOpen && tab === "notes" ? "notes" : split ? "beside" : null;
  useLayoutEffect(() => {
    setLayout(layout);
    setPadBeside(layout === "pad" && !!studio.project);
  });
  const openHelp = useCallback(() => setShortcutsOpen(true), []);
  const script = studio.project?.kind === "screenplay";
  useShortcuts(openHelp, !script);
  useWheelZoom();
  const bookOpen = !!studio.project;
  const ownWords = useMemo(() => [...new Set([...lexiconSpellings(studio.project), ...(studio.project?.dictionary ?? [])])].join("\n"), [studio.project]);
  useEffect(() => teachSpelling(ownWords ? ownWords.split("\n") : []), [ownWords]);
  useEffect(() => {
    // The next book has other notes.
    if (bookOpen) return;
    setNotesPanel({ chosen: null, hovered: null, focusId: null });
    // Its MP3 is for this book; what is finished is kept for next time.
    setAudioOpen(false);
    stopAudiobook();
  }, [bookOpen]);
  useEffect(() => {
    // Closing the notes (or the book) always turns the microphone off.
    // Words said to a page go on being written there.
    const hush = () => {
      if (!pageDictating()) stopDictation();
    };
    if (!notesOpen || !bookOpen) hush();
    return hush;
  }, [notesOpen, bookOpen, tab]);
  useEffect(() => {
    // Read as the book opens, so turning it on in Settings doesn't ask right then.
    if (bookOpen && !script && currentAppearance().moodLog) void askMood();
  }, [bookOpen, script]);
  // Minimal mode belongs to the writing page and the scratchpad: leaving them (another view, or the library) ends it.
  const writing = studio.view === "manuscript" || onScratchpad;
  const minimal = appearance.minimal && !!studio.project && writing;
  useEffect(() => {
    if (appearance.minimal && (!studio.project || !writing)) exitMinimal();
  }, [appearance.minimal, studio.project, writing]);
  if (!studio.project) {
    return (
      <>
        {series ? (
          <Suspense fallback={<div className="view-loading">{t("Opening…")}</div>}>
            <SeriesPage key={series.shelfId} place={series} />
          </Suspense>
        ) : (
          <Home />
        )}
        <Updates />
        <Toasts />
      </>
    );
  }
  if (script) {
    return (
      <>
        <Suspense fallback={<div className="view-loading">{t("Opening…")}</div>}>
          <ScriptDesk key={studio.project.chapters[0]?.id} project={studio.project} />
        </Suspense>
        <Updates />
        <Toasts />
      </>
    );
  }
  return (
    <div className={appClass(sidebar, minimal, appearance.minimalKeep, beside, appearance.besideSwapped, layout === "pad" ? (appearance.hideLoose ? "hidden" : appearance.looseSidebar) : "hidden")}>
      {sidebar !== "hidden" && <Sidebar
        collapsed={sidebar === "collapsed"}
        title={studio.project.title}
        acts={studio.project.acts}
        cut={studio.project.cut}
        loose={studio.project.loose}
        passages={studio.project.passages}
        chapters={studio.project.chapters}
        colorTags={studio.project.colorTags}
        texts={studio.texts}
        view={studio.view}
        activeChapterId={studio.activeChapterId}
        padPageId={studio.padPageId}
        padWords={studio.view === "scratchpad" ? cachedWordCount(studio.project.pad ?? "") : 0}
        onShortcuts={() => setShortcutsOpen(true)}
        front={studio.project.front}
        back={studio.project.back}
        bookPage={studio.bookPage}
        onAudio={openAudio}
      />}
      <div className="main">
        <TopBar onAudio={openAudio} />
        {studio.error && (
          <div className="banner" role="alert">
            <span>{studio.error}</span>
            <button type="button" className="ghost" onClick={studio.dismissError}>
              {t("Dismiss")}
            </button>
          </div>
        )}
        <Suspense fallback={<div className="view-loading">{t("Opening…")}</div>}>
          {studio.view === "manuscript" && <ManuscriptView />}
          {studio.view === "outline" && <OutlineView />}
          {studio.view === "bible" && <StoryBibleView />}
          {studio.view === "brainstorm" && <BoardView />}
          {studio.view === "plotgrid" && <PlotGridView />}
          {studio.view === "storygraph" && <StoryGraphView />}
          {studio.view === "plotlines" && <PlotlinesView />}
          {studio.view === "timeline" && <TimelineView />}
          {studio.view === "analysis" && <InsightsView />}
          {studio.view === "scratchpad" && <ScratchpadPage />}
          {studio.view === "research" && <ResearchPage />}
        </Suspense>
      </div>
      {beside === "notes" ? <NotesSidebar /> : beside && <ReferencePane looseSidebar={!appearance.hideLoose && <LooseSidebar collapsed={appearance.looseSidebar === "collapsed"} />} />}
      <ChapterTools />
      <MoodPrompt />
      <SprintKeeper />
      <SeriesKeeper />
      <PageDictation />
      <ZoomBadge />
      {studio.importPrompt && <ImportDialog />}
      {studio.titlePrompt && <TitleImportDialog />}
      {studio.notePrompt && <NoteImportDialog />}
      {studio.print && <PrintDialog job={studio.print} onClose={studio.closePrint} />}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {minimal && <MinimalChrome keep={appearance.minimalKeep} />}
      {minimal && <MinimalFloats keep={appearance.minimalKeep} />}
      <ReadAloud onTableRead={openTable} />
      {audioOpen && <AudiobookDialog onClose={() => setAudioOpen(false)} onTableRead={openTable} />}
      {tableOpen && <TableReadDialog onClose={() => setTableOpen(false)} />}
      <Updates />
      <Toasts />
    </div>
  );
}

type Shown = "open" | "collapsed" | "hidden";
function appClass(sidebar: Shown, minimal: boolean, keep: MinimalPart[], beside: "notes" | "beside" | null, swapped: boolean, loose: Shown): string {
  const names = ["app"];
  if (beside) names.push("with-notes");
  if (beside === "beside") {
    names.push("with-beside", `loose-${loose}`);
    if (swapped) names.push("swapped");
  }
  if (sidebar !== "open") names.push(`sidebar-${sidebar}`);
  if (minimal) {
    names.push("minimal");
    for (const part of keep) names.push(`keep-${part}`);
  }
  return names.join(" ");
}

/**
 * What minimal mode puts on top of the page: the way out (always), plus the
 * word count if the writer chose to keep it, and a word if saving fails. The way out
 * fades away while typing and comes back when the mouse moves.
 */
function MinimalChrome({ keep }: { keep: MinimalPart[] }) {
  const studio = useStudio();
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    let timer = 0;
    const hush = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      setQuiet(true);
    };
    const wake = () => {
      setQuiet(false);
      window.clearTimeout(timer);
    };
    window.addEventListener("keydown", hush);
    window.addEventListener("mousemove", wake);
    // Start visible so the writer sees where the way out is, then settle down.
    timer = window.setTimeout(() => setQuiet(true), 2500);
    return () => {
      window.removeEventListener("keydown", hush);
      window.removeEventListener("mousemove", wake);
      window.clearTimeout(timer);
    };
  }, []);
  const spelling = keep.includes("spelling");
  const showCounts = keep.includes("counts");
  const showTrouble = studio.saveState === "error" && !keep.includes("topbar");
  const onPad = studio.view === "scratchpad";
  const pageId = onPad ? studio.padPageId : studio.activeChapterId;
  const pageWords = cachedWordCount((pageId === PAD ? studio.project?.pad : studio.texts[pageId ?? ""]) ?? "");
  const bookWords = useMemo(
    () => (showCounts && studio.project ? manuscriptOrder(studio.project).reduce((sum, id) => sum + cachedWordCount(studio.texts[id] ?? ""), 0) : 0),
    [showCounts, studio.project, studio.texts],
  );
  return (
    <>
      <button
        type="button"
        className={quiet ? "minimal-exit quiet" : "minimal-exit"}
        onClick={exitMinimal}
        title={t("Leave minimal mode (Esc or Ctrl+Shift+M)")}
        aria-label={t("Leave minimal mode")}
      >
        <ShrinkIcon size={17} />
        <span>{t("Leave minimal mode")}</span>
      </button>
      <button
        type="button"
        className={quiet ? "minimal-exit minimal-spelling quiet" : "minimal-exit minimal-spelling"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setAppearance({ minimalKeep: spelling ? keep.filter((part) => part !== "spelling") : [...keep, "spelling"] })}
      >
        {spelling ? t("Spellcheck on") : t("Spellcheck off")}
      </button>
      {(showCounts || showTrouble) && (
        <div className="minimal-status" aria-live="off">
          {showCounts && (
            <span>
              {onPad ? t("{pageWords} words on this page · {bookWords} in the book", { pageWords: pageWords.toLocaleString(), bookWords: bookWords.toLocaleString() }) : t("{pageWords} words in this chapter · {bookWords} in the book", { pageWords: pageWords.toLocaleString(), bookWords: bookWords.toLocaleString() })}
            </span>
          )}
          {showTrouble && <SaveTrouble />}
        </div>
      )}
    </>
  );
}

function BookTitle({ title }: { title: string }) {
  const actions = useStudioActions();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  if (!editing) {
    return (
      <button type="button" className="book-title-button" title={t("Click to rename this book")} onClick={() => { setDraft(title); setEditing(true); }}>
        {title}
      </button>
    );
  }
  return (
    <input
      className="book-title-input"
      aria-label={t("Book title")}
      value={draft}
      autoFocus
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        setEditing(false);
        if (draft.trim() && draft.trim() !== title) void actions.renameProject(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setDraft(title);
          setEditing(false);
        }
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                             */
/* ------------------------------------------------------------------ */

const NO_PASSAGES: Passage[] = [];

const Sidebar = memo(function Sidebar({
  collapsed,
  title,
  acts,
  cut,
  loose,
  passages = NO_PASSAGES,
  chapters,
  colorTags,
  texts,
  view,
  activeChapterId,
  padPageId,
  padWords,
  onShortcuts,
  front,
  back,
  bookPage,
  onAudio,
}: {
  collapsed: boolean;
  title: string;
  acts: Act[];
  cut: string[] | undefined;
  loose: string[] | undefined;
  passages: Passage[] | undefined;
  chapters: Chapter[];
  colorTags: ColorTag[];
  texts: Record<string, string>;
  view: View;
  activeChapterId: string | null;
  padPageId: string;
  /** Words on the scratchpad itself, while it is open. */
  padWords: number;
  onShortcuts: () => void;
  front: Project["front"];
  /** The front page that is open, if any. */
  back: Project["back"];
  bookPage: BookPageKind | null;
  onAudio: () => void;
}) {
  const actions = useStudioActions();
  const { cutOpen } = useAppearance();
  const onPad = view === "scratchpad";
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const cutIds = useMemo(() => {
    const ids = new Set(chapters.map((chapter) => chapter.id));
    const aside = (cut ?? []).filter((id) => ids.has(id));
    return aside.filter((id) => !loose?.includes(id));
  }, [cut, loose, chapters]);
  const inBook = useMemo(() => chapters.filter((chapter) => !cut?.includes(chapter.id)), [chapters, cut]);
  const total = useMemo(() => inBook.reduce((sum, chapter) => sum + cachedWordCount(texts[chapter.id] ?? ""), 0), [inBook, texts]);
  // What a usual chapter is for this book; null (no flags) until there is enough of it.
  const norm = useMemo(() => lengthNorm(inBook.map((chapter) => cachedWordCount(texts[chapter.id] ?? ""))), [inBook, texts]);
  const byId = useMemo(() => new Map(chapters.map((chapter) => [chapter.id, chapter])), [chapters]);
  const tagById = useMemo(() => new Map(colorTags.map((tag) => [tag.id, tag])), [colorTags]);
  const prologue = useMemo(() => prologueId({ chapters, acts, cut }), [chapters, acts, cut]);
  const chapterOne = useMemo(() => firstCountedId({ chapters, acts, cut }), [chapters, acts, cut]);
  // Act names always show, so any act can be renamed (double-click) right here.
  const showActs = acts.length > 0;
  const [renamingAct, setRenamingAct] = useState<string | null>(null);

  const list = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<ChapterSpot>(list, (id, spot) => {
    const ids = spot.kind === "cut" ? cutIds : spot.kind === "loose" ? [] : (acts.find((act) => act.id === spot.actId)?.chapterIds ?? []);
    actions.dropChapter(id, { ...spot, index: insertBefore(spot.index, ids.indexOf(id)) });
  });
  useDragScroll(list, !!slide.drag);
  const spot = slide.drag?.spot;

  const row = (id: string, spot: ChapterSpot) => {
    const chapter = byId.get(id);
    if (!chapter) return null;
    const aside = spot.kind !== "act";
    if (renaming === id) {
      return <RenameChapter key={id} id={id} title={chapter.title} onDone={() => setRenaming(null)} />;
    }
    return (
      <SidebarChapter
        key={id}
        id={id}
        title={chapter.title}
        tag={chapter.colorTagId ? tagById.get(chapter.colorTagId) : undefined}
        tags={colorTags}
        prologue={prologue === id}
        chapterOne={chapterOne === id}
        startsAct={acts.some((act) => act.chapterIds[0] === id)}
        words={cachedWordCount(texts[id] ?? "")}
        stray={aside ? null : lengthFlag(cachedWordCount(texts[id] ?? ""), norm)}
        typical={norm?.typical ?? 0}
        active={id === activeChapterId && view === "manuscript" && !bookPage}
        aside={spot.kind === "act" ? undefined : spot.kind}
        menuOpen={menuFor === id}
        away={slide.away(id)}
        onMenu={(open) => setMenuFor(open ? id : null)}
        onRename={() => {
          setMenuFor(null);
          setRenaming(id);
        }}
        onDragStart={(event) => {
          setMenuFor(null);
          event.dataTransfer.setData("text/plain", chapter.title);
          slide.start(event, id, spot);
        }}
        onDragEnd={slide.cancel}
        onNewAct={() => {
          setMenuFor(null);
          let created: string | null = null;
          actions.changeProject(
            (current) => {
              const result = startActAt(current, id, t("New act"));
              created = result.id;
              return result.project;
            },
            { label: t("new act") },
          );
          setRenamingAct(created);
        }}
        onNewAfter={() => {
          setMenuFor(null);
          const added = actions.createChapter(id);
          if (added) {
            actions.selectChapter(added, { scroll: true });
            setRenaming(added);
          }
        }}
      />
    );
  };

  if (collapsed) {
    return (
      <aside className="sidebar rail" aria-label={t("Book")}>
        <button type="button" className="rail-button" title={t("Show the sidebar (Ctrl+\\\\)")} aria-label={t("Show the sidebar")} onClick={() => setSidebar("open")}>
          <SidebarIcon />
        </button>
        <button type="button" className="rail-button" title={t("Back to the library")} aria-label={t("Back to the library")} onClick={() => void actions.closeProject()}>
          <BooksIcon />
        </button>
        <ViewNav rail view={view} setView={actions.setView} />
        <button
          type="button"
          className="rail-button"
          title={onPad ? t("New page") : t("New chapter")}
          aria-label={onPad ? t("New page") : t("New chapter")}
          onClick={() => {
            const id = onPad ? actions.createLoosePage("", "") : actions.createChapter(activeChapterId ?? undefined);
            if (id) actions.selectChapter(id, { scroll: true });
          }}
        >
          <PlusIcon />
        </button>
        <AudiobookButton className="rail-button" compact onOpen={onAudio} />
        <UpdateButton className="rail-button" compact />
      </aside>
    );
  }

  return (
    <aside className="sidebar" aria-label={t("Book")}>
      <div className="sidebar-top">
        <button type="button" className="back-link" onClick={() => void actions.closeProject()}>
          <ChevronLeftIcon size={16} /> <BooksIcon size={16} />{" "}{t("Library")}
        </button>
        <button type="button" className="icon-button" title={t("Hide the sidebar ({keys})", { keys: "Ctrl+\\" })} aria-label={t("Hide the sidebar")} onClick={() => setSidebar("collapsed")}>
          <SidebarIcon size={17} />
        </button>
      </div>
      <div className="book-heading">
        <BookTitle title={title} />
        <span className="muted">
          {tn(inBook.length, "{total} words · {inBook} chapter", "{total} words · {inBook} chapters", { total: total.toLocaleString(), inBook: inBook.length })}
        </span>
      </div>
      <ViewNav view={view} setView={actions.setView} />

      {onPad ? <LooseList project={{ chapters, cut, loose }} texts={texts} active={padPageId} padWords={padWords} colorTags={colorTags} /> : <>
      <div className="chapters-head">
        <span>{t("Chapters")}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={t("New chapter")}
          title={t("New chapter")}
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
      <div ref={list} className="chapter-list" {...slide.area}>
        <PagesList kind="front" pages={front} open={view === "manuscript" ? bookPage : null} />
        {acts.map((act) => (
          <div key={act.id} className="chapter-group" onDragOver={(event) => slide.over(event, { kind: "act", actId: act.id, index: placeAt(event.currentTarget, ".chapter-link", event) })}>
            {showActs &&
              (renamingAct === act.id ? (
                <input
                  className="chapter-rename act-rename"
                  aria-label={t("Act name")}
                  defaultValue={act.title}
                  autoFocus
                  onFocus={(event) => event.target.select()}
                  onBlur={(event) => {
                    const value = event.target.value.trim();
                    if (value && value !== act.title) {
                      actions.changeProject((current) => renameAct(current, act.id, value), { label: t("act rename") });
                    }
                    setRenamingAct(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                    if (event.key === "Escape") setRenamingAct(null);
                  }}
                />
              ) : (
                <div
                  className="act-label"
                  data-slide=""
                  onDoubleClick={() => setRenamingAct(act.id)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setRenamingAct(act.id);
                  }}
                  title={t("Double-click to rename this act")}
                >
                  {act.title}
                </div>
              ))}
            {slide.fill(act.chapterIds, (id) => id, spot?.kind === "act" && spot.actId === act.id ? spot.index : null, (id, index) => row(id, { kind: "act", actId: act.id, index }))}
          </div>
        ))}
        <button
          type="button"
          className="add-act"
          data-slide=""
          onClick={() =>
            actions.changeProject(
              (current) => {
                const next = addAct(current, t("New act"));
                setRenamingAct(next.acts[next.acts.length - 1].id);
                return next;
              },
              { label: t("new act") },
            )
          }
        >
          <PlusIcon size={12} />{" "}{t("Add an act")}
        </button>
        <div data-slide="">
          <PagesList kind="back" pages={back} open={view === "manuscript" ? bookPage : null} />
        </div>
        <div
          data-slide=""
          className={["cut-section", slide.drag && !cutIds.includes(slide.drag.id) ? "drag-target" : "", spot?.kind === "cut" ? "drop-active" : ""].filter(Boolean).join(" ")}
          onDragOver={(event) => slide.over(event, { kind: "cut", index: cutOpen ? Math.min(cutIds.length, placeAt(event.currentTarget, ".chapter-link:not(.passage)", event)) : cutIds.length })}
        >
          <button
            type="button"
            className="cut-head"
            aria-expanded={cutOpen}
            onClick={() => setAppearance({ cutOpen: !cutOpen })}
            title={t("Chapters and passages set aside")}
          >
            <ChevronDownIcon size={14} className={cutOpen ? "" : "turned"} />
            <span>{t("Cut Content")}</span>
            {cutIds.length + passages.length > 0 && <span className="cut-count">{cutIds.length + passages.length}</span>}
          </button>
          {cutOpen && slide.fill(cutIds, (id) => id, spot?.kind === "cut" ? spot.index : null, (id, index) => row(id, { kind: "cut", index }))}
          {cutOpen &&
            passages.map((passage) => (
              <div key={passage.id} data-slide="" className="chapter-link is-cut passage">
                <button type="button" className="chapter-link-open" title={t("A passage from “{from}”", { from: passage.from })} onClick={() => openChapterTool({ kind: "passage", id: passage.id })}>
                  <ScissorsIcon size={12} className="passage-icon" />
                  <span className="chapter-name">{passageTitle(passage)}</span>
                  <span className="chapter-words">{shortCount(cachedWordCount(passage.text))}</span>
                </button>
              </div>
            ))}
          {slide.drag && !cutOpen ? (
            <p className="cut-empty">{t("Drop here to move it to Cut Content.")}</p>
          ) : (
            cutOpen && !slide.drag && cutIds.length + passages.length === 0 && <p className="cut-empty">{t("Drag a chapter here, or select words and press Ctrl+Shift+X.")}</p>
          )}
        </div>
      </div>
      </>}

      <div className="sidebar-foot">
        <AudiobookButton className="foot-button" onOpen={onAudio} />
        <UpdateButton className="foot-button" />
        <label className="foot-button" data-tour="import" title={t("Import .docx, .md, .txt, .rtf, or Apprentice files")}>
          <UploadIcon size={16} />{" "}{t("Import Files")}
          <input
            type="file"
            multiple
            accept=".docx,.md,.markdown,.txt,.rtf,.novelsurgeon"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (files.length) void actions.importFiles(files);
            }}
          />
        </label>
        <button type="button" className="foot-button" onClick={onShortcuts}>
          <KeyboardIcon size={16} />{" "}{t("Shortcuts")}
        </button>
      </div>
    </aside>
  );
});

/** The scratchpad's pages, listed as the chapters are. Drag one to move it. */
function LooseList({ project, texts, active, padWords, colorTags }: { project: Pick<Project, "chapters" | "cut" | "loose">; texts: Record<string, string>; active: string; padWords: number; colorTags: ColorTag[] }) {
  const actions = useStudioActions();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const ids = useMemo(() => looseOrder(project as Project), [project.chapters, project.cut, project.loose]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<number>(list, (id, index) => actions.dropChapter(id, { kind: "loose", index: insertBefore(index, ids.indexOf(id)) }));
  useDragScroll(list, !!slide.drag);
  return (
    <>
      <div className="chapters-head">
        <span>{t("Loose Pages")}</span>
        <button
          type="button"
          className="icon-button"
          aria-label={t("New page")}
          title={t("New page")}
          onClick={() => {
            const id = actions.createLoosePage("", "");
            if (!id) return;
            actions.selectChapter(id, { scroll: true });
            setRenaming(id);
          }}
        >
          <PlusIcon size={16} />
        </button>
      </div>
      <div ref={list} className="chapter-list" {...slide.area} onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, ".chapter-link:not(.pad-link)", event))}>
        <div className={active === PAD ? "chapter-link pad-link active" : "chapter-link pad-link"}>
          <button type="button" className="chapter-link-open" onClick={() => actions.selectChapter(PAD, { scroll: true })}>
            <ScratchpadIcon size={14} />
            <span className="chapter-name">{t("Scratchpad")}</span>
            <span className="chapter-words">{shortCount(padWords)}</span>
          </button>
        </div>
        {slide.fill(ids, (id) => id, slide.drag?.spot, (id, index) => {
          const page = project.chapters.find((chapter) => chapter.id === id)!;
          if (renaming === id) return <RenameChapter key={id} id={id} title={page.title} onDone={() => setRenaming(null)} />;
          return (
            <SidebarChapter
              key={id}
              id={id}
              title={page.title}
              tag={colorTags.find((tag) => tag.id === page.colorTagId)}
              tags={colorTags}
              prologue={false}
              chapterOne={false}
              startsAct={false}
              words={cachedWordCount(texts[id] ?? "")}
              stray={null}
              typical={0}
              active={id === active}
              aside="loose"
              menuOpen={menuFor === id}
              away={slide.away(id)}
              onMenu={(open) => setMenuFor(open ? id : null)}
              onRename={() => {
                setMenuFor(null);
                setRenaming(id);
              }}
              onDragStart={(event) => {
                setMenuFor(null);
                event.dataTransfer.setData("text/plain", page.title);
                slide.start(event, id, index);
              }}
              onDragEnd={slide.cancel}
              onNewAct={() => {}}
              onNewAfter={() => {}}
            />
          );
        })}
      </div>
    </>
  );
}

/** The loose pages' own sidebar, while the scratchpad is beside the writing. */
function LooseSidebar({ collapsed }: { collapsed: boolean }) {
  const studio = useStudio();
  const project = studio.project!;
  if (collapsed) {
    return (
      <aside className="sidebar rail" aria-label={t("Loose Pages")}>
        <button type="button" className="rail-button" title={t("Show Loose Pages")} aria-label={t("Show Loose Pages")} onClick={() => setAppearance({ looseSidebar: "open" })}>
          <SidebarIcon />
        </button>
        <button
          type="button"
          className="rail-button"
          title={t("New page")}
          aria-label={t("New page")}
          onClick={() => {
            const id = studio.createLoosePage("", "");
            if (id) studio.selectChapter(id, { scroll: true });
          }}
        >
          <PlusIcon />
        </button>
      </aside>
    );
  }
  return (
    <aside className="sidebar" aria-label={t("Loose Pages")}>
      <div className="sidebar-top loose-top">
        <button type="button" className="icon-button" title={t("Hide Loose Pages")} aria-label={t("Hide Loose Pages")} onClick={() => setAppearance({ looseSidebar: "collapsed" })}>
          <SidebarIcon size={17} />
        </button>
      </div>
      <LooseList project={project} texts={studio.texts} active={studio.padPageId} padWords={cachedWordCount(project.pad ?? "")} colorTags={project.colorTags} />
    </aside>
  );
}

/** A chapter's name being changed in its list. */
function RenameChapter({ id, title, onDone }: { id: string; title: string; onDone: () => void }) {
  const actions = useStudioActions();
  return (
    <input
      className="chapter-rename"
      aria-label={t("Name")}
      defaultValue={title}
      autoFocus
      onFocus={(event) => event.target.select()}
      onBlur={(event) => {
        const value = event.target.value.trim();
        if (value && value !== title) actions.renameChapter(id, value);
        onDone();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") onDone();
      }}
    />
  );
}

/** On its own because it needs the whole book, which no row of the list should be drawn again for. */
function OpenBeside({ id, onDone }: { id: string; onDone: () => void }) {
  const { libraryId, project } = useStudio();
  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        onDone();
        showBeside(bookKey(libraryId, project!), { kind: "chapter", id });
      }}
    >
      {t("Open beside the page")}
    </button>
  );
}

/** One chapter in the sidebar. Drag it anywhere in the list; the ⋯ menu closes when you click elsewhere. */
function SidebarChapter({
  id,
  title,
  tag,
  tags,
  prologue,
  chapterOne,
  startsAct,
  words,
  stray,
  typical,
  active,
  aside,
  menuOpen,
  away,
  onMenu,
  onRename,
  onNewAfter,
  onNewAct,
  onDragStart,
  onDragEnd,
}: {
  id: string;
  title: string;
  tag?: ColorTag;
  tags: ColorTag[];
  /** The book's prologue, or the first chapter that is counted. */
  prologue: boolean;
  chapterOne: boolean;
  startsAct: boolean;
  words: number;
  /** Set when the chapter is much shorter or longer than this book's usual chapter. */
  stray: LengthFlag | null;
  typical: number;
  active: boolean;
  /** Set when it is outside the manuscript. */
  aside?: "cut" | "loose";
  menuOpen: boolean;
  away: string;
  onMenu: (open: boolean) => void;
  onRename: () => void;
  onNewAfter: () => void;
  onNewAct: () => void;
  onDragStart: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
}) {
  const actions = useStudioActions();
  const menuRef = useRef<HTMLSpanElement>(null);
  useDismiss(menuOpen, () => onMenu(false), menuRef);
  // Named tag bubbles, which change the tag, or small dots that only show it (Settings > Desk > Sidebar).
  const { chapterTagNames } = useAppearance();
  const classes = ["chapter-link"];
  if (active) classes.push("active");
  if (aside === "cut") classes.push("is-cut");
  return (
    <div className={classes.join(" ") + away} data-slide="" data-chapter-row={id} draggable onDragStart={onDragStart} onDragEnd={onDragEnd}>
      {chapterTagNames && (
        <TagPicker
          variant="chip"
          tag={tag}
          tags={tags}
          label={title}
          onPick={(tagId) => actions.changeProject((project) => setChapterColor(project, id, tagId), { label: t("chapter tag") })}
        />
      )}
      <button
        type="button"
        className={chapterTagNames ? "chapter-link-open with-tag" : "chapter-link-open"}
        onClick={() => actions.selectChapter(id, { scroll: true })}
        onDoubleClick={onRename}
        onContextMenu={(event) => {
          event.preventDefault();
          onMenu(true);
        }}
        title={aside === "cut" ? t("Cut Content") : undefined}
      >
        {!chapterTagNames && <span className="tag-dot" style={{ background: tag?.hex ?? "transparent" }} title={tag?.name ?? t("No tag")} />}
        <span className="chapter-name">{title || t("Untitled chapter")}</span>
        <span
          className={stray ? `chapter-words stray ${stray.side}${stray.far ? " far" : ""}` : "chapter-words"}
          title={stray ? (stray.far ? t("{words} words: very {side} for this book, where a typical chapter is about {typical}", { words: words.toLocaleString(), side: stray.side, typical: typical.toLocaleString() }) : t("{words} words: {side} for this book, where a typical chapter is about {typical}", { words: words.toLocaleString(), side: stray.side, typical: typical.toLocaleString() })) : undefined}
        >
          {shortCount(words)}
        </span>
      </button>
      <span ref={menuRef} className="chapter-menu-wrap">
        <button type="button" className="icon-button chapter-more" aria-label={t("More for {title}", { title })} aria-expanded={menuOpen} onClick={() => onMenu(!menuOpen)}>
          <MoreIcon size={16} />
        </button>
        {menuOpen && (
          <ChapterMenu onClose={() => onMenu(false)}>
            <button type="button" role="menuitem" onClick={onRename}>
              {t("Rename")}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onMenu(false);
                actions.openPage(id);
                void readFrom({ chapterId: id, block: -1, at: 0 });
              }}
            >
              {t("Read aloud")}
            </button>
            {aside ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onMenu(false);
                  if (aside === "loose") actions.makePageChapter(id);
                  else actions.restoreChapter(id);
                }}
              >
                {aside === "cut" ? t("Put back in the manuscript") : t("Make a chapter")}
              </button>
            ) : (
              <>
                <button type="button" role="menuitem" onClick={onNewAfter}>
                  {t("New chapter after this")}
                </button>
                {prologue && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onMenu(false);
                      actions.makePrologueChapter(id);
                    }}
                  >
                    {t("Make this Chapter 1")}
                  </button>
                )}
                {chapterOne && !prologue && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onMenu(false);
                      actions.makeChapterPrologue(id);
                    }}
                  >
                    {t("Make this a prologue")}
                  </button>
                )}
                {!startsAct && (
                  <button
                    type="button"
                    role="menuitem"
                    title={t("Starts a new act at this chapter")}
                    onClick={() => {
                      onMenu(false);
                      onNewAct();
                    }}
                  >
                    {t("New act from here")}
                  </button>
                )}
                <OpenBeside id={id} onDone={() => onMenu(false)} />
                {(["snapshots", "versions", "split", "merge", "export"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    role="menuitem"
                    data-tour={`chapter-${kind}`}
                    onClick={() => {
                      onMenu(false);
                      openChapterTool({ kind, id });
                    }}
                  >
                    {kind === "snapshots" ? t("Snapshots") : kind === "versions" ? t("Versions") : kind === "split" ? t("Split into chapters") : kind === "merge" ? t("Merge chapters") : t("Export")}
                  </button>
                ))}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onMenu(false);
                    actions.cutChapter(id);
                  }}
                >
                  {t("Move to Cut Content")}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onMenu(false);
                    actions.loosenChapter(id);
                  }}
                >
                  {t("Move to Scratchpad")}
                </button>
              </>
            )}
            {aside === "loose" && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onMenu(false);
                  actions.cutChapter(id);
                }}
              >
                {t("Move to Cut Content")}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="danger-text"
              onClick={() => {
                onMenu(false);
                actions.deleteChapter(id);
              }}
            >
              {t("Delete")}
            </button>
          </ChapterMenu>
        )}
      </span>
    </div>
  );
}

/** Floats over the page, so the end of the chapter list doesn't cut it off, and opens upward where there is no room below. */
function ChapterMenu({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const menu = ref.current;
    const button = menu?.parentElement?.getBoundingClientRect();
    if (!menu || !button) return;
    menu.style.left = menu.style.top = "0px";
    const { x, y, width, height } = menu.getBoundingClientRect();
    const below = button.bottom + 4;
    const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, Math.min(button.top - 4, window.innerHeight - 8) - height);
    menu.style.left = `${Math.max(8, button.right - width) - x}px`;
    menu.style.top = `${top - y}px`;
    const list = menu.closest(".chapter-list");
    const away = () => close.current();
    list?.addEventListener("scroll", away);
    window.addEventListener("resize", away);
    return () => {
      list?.removeEventListener("scroll", away);
      window.removeEventListener("resize", away);
    };
  }, []);
  return (
    <div ref={ref} className="popover-menu chapter-menu" role="menu">
      {children}
    </div>
  );
}

const PAGE_LISTS = {
  front: { title: t("Front Pages"), rows: FRONT_PAGES, flag: "frontOpen" },
  back: { title: t("Back Pages"), rows: BACK_PAGES, flag: "backOpen" },
} as const;

/** The pages around the chapters: front pages above them, back pages below. Ones not in the book yet show as "Add ..." rows. */
function PagesList({ kind, pages, open }: { kind: "front" | "back"; pages: Partial<Record<BookPageKind, { hidden?: boolean }>> | undefined; open: BookPageKind | null }) {
  const actions = useStudioActions();
  const list = PAGE_LISTS[kind];
  const unfolded = useAppearance()[list.flag];
  return (
    <div className="front-section">
      <button
        type="button"
        className="cut-head"
        aria-expanded={unfolded}
        onClick={() => setAppearance({ [list.flag]: !unfolded })}
      >
        <ChevronDownIcon size={14} className={unfolded ? "" : "turned"} />
        <span>{list.title}</span>
      </button>
      {unfolded &&
        list.rows.map((page) => {
          const inBook = !!pages?.[page.id] && !pages[page.id]?.hidden;
          return (
            <div key={page.id} className={open === page.id ? "chapter-link active" : "chapter-link"}>
              <button type="button" className={inBook ? "chapter-link-open" : "chapter-link-open front-add"} onClick={() => actions.openBookPage(page.id)}>
                {inBook ? <span className="tag-dot" /> : <PlusIcon size={12} />}
                <span className="chapter-name">{inBook ? page.label : t("Add {label}", { label: page.label.toLowerCase() })}</span>
              </button>
            </div>
          );
        })}
    </div>
  );
}

function shortCount(value: number): string {
  if (value < 1000) return String(value);
  return `${(value / 1000).toFixed(value < 10000 ? 1 : 0)}k`;
}

/* ------------------------------------------------------------------ */
/* Top bar                                                             */
/* ------------------------------------------------------------------ */

/** What Tools > Export offers: always the page the writer is looking at. `hint` shows only when the mouse rests on one. */
function exportsFor(view: View, actions: StudioActions, onAudio: () => void, onWord: () => void, onEpub: () => void, chapterId: string | null): { name: string; hint: string; run: () => Promise<void> }[] {
  switch (view) {
    case "manuscript":
      return [
        { name: t("Word Document"), hint: t("As designed, or for submission"), run: async () => onWord() },
        { name: t("EPUB E-Book"), hint: t("For Kindle Direct Publishing"), run: async () => onEpub() },
        { name: t("Markdown"), hint: t("The whole book as one .md file"), run: actions.exportMarkdown },
        { name: t("Regular PDF"), hint: t("Letter, A4, A5 or B5 pages"), run: () => actions.openPrint(undefined, "page", "regular") },
        { name: t("Paperback for KDP"), hint: t("Trim size, preview, and the cover"), run: () => actions.openPrint(undefined, "book", "kdp") },
        {
          name: t("Chapters"),
          hint: t("One chapter, or several in one file"),
          run: async () => {
            if (chapterId) openChapterTool({ kind: "export", id: chapterId });
          },
        },
        { name: "MP3 Audiobook", hint: t("Whole book or selected chapters"), run: async () => onAudio() },
        { name: t("Novel Surgeon Project"), hint: t("Everything"), run: () => actions.exportProject() },
      ];
    case "outline":
    case "analysis": {
      const kind = view === "outline" ? "outline" : "insights";
      return [
        { name: t("Word Document"), hint: "", run: () => actions.exportReport(kind, "docx") },
        { name: t("PDF"), hint: t("With a preview"), run: () => actions.exportReport(kind, "pdf") },
      ];
    }
    case "brainstorm":
      return [
        { name: t("PNG Image"), hint: t("Whole board"), run: () => actions.exportBoard("png") },
        { name: t("PDF"), hint: t("Whole board"), run: () => actions.exportBoard("pdf") },
      ];
    case "plotgrid":
    case "timeline":
    case "storygraph":
    case "plotlines":
    case "research":
    case "bible":
      // Part of the book's planning: it goes wherever the book goes.
      return [{ name: t("Novel Surgeon Project"), hint: t("Everything"), run: () => actions.exportProject() }];
    case "scratchpad":
      // Loose writing goes into the book, and out with it, only once it is a chapter.
      return [{ name: t("Novel Surgeon Project"), hint: t("Everything"), run: () => actions.exportProject() }];
  }
}

function TopBar({ onAudio }: { onAudio: () => void }) {
  const reading = useReading();
  const { open: notesOpen, tab } = useNotesPanel();
  const studio = useStudio();
  const reference = useReference(studio.project ? bookKey(studio.libraryId, studio.project) : "");
  const [serialOpen, setSerialOpen] = useState(false);
  const [wordOpen, setWordOpen] = useState(false);
  const [epubOpen, setEpubOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  /** The menu folded out beside Tools. */
  const [flyout, setFlyout] = useState<"revisions" | "export" | null>(null);
  const pointAt = useSafeHover(flyout, setFlyout, ".tools-menu", ".tools-menu .export-flyout");
  const [pageViewOpen, setPageViewOpen] = useState(false);
  const [backupsOpen, setBackupsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [sprintOpen, setSprintOpen] = useState(false);
  const dictatingPage = usePageDictation();
  const pageZoom = usePageZoom();
  const [moodOpen, setMoodOpen] = useState(false);
  const [notesImport, setNotesImport] = useState(false);
  // The sprint dashboard, the top-bar timer and the sprint messages open the sprint window too.
  useEffect(() => {
    const sprint = () => setSprintOpen(true);
    window.addEventListener(SPRINT_EVENT, sprint);
    return () => window.removeEventListener(SPRINT_EVENT, sprint);
  }, []);
  const closeTools = () => {
    setToolsOpen(false);
    setFlyout(null);
  };
  const tool = (name: string, run: () => void, title?: string, tour?: string) => (
    <button
      type="button"
      role="menuitem"
      data-tour={tour}
      title={title}
      onMouseEnter={() => pointAt(null)}
      // The page keeps its cursor, for reading aloud from it.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        closeTools();
        run();
      }}
    >
      {name}
    </button>
  );
  const folded = (id: "revisions" | "export", name: string, menu: ReactNode) => (
    <div className="tools-export" onMouseEnter={() => pointAt(id)}>
      <button type="button" role="menuitem" data-tour={`menu-${id}`} aria-haspopup="menu" aria-expanded={flyout === id} onClick={() => setFlyout(id)}>
        <ChevronLeftIcon size={14} /> {name}
      </button>
      {flyout === id && menu}
    </div>
  );
  const writing = studio.view === "manuscript";
  const onPad = studio.view === "scratchpad";
  /** The page reading aloud begins with. The scratchpad itself isn't read. */
  const readId = onPad && studio.padPageId !== PAD ? studio.padPageId : studio.activeChapterId;
  const goMinimal = () => {
    if (!onPad) studio.setView("manuscript");
    enterMinimal();
  };
  const split = notesOpen && tab === "reference" && !(onPad && !padBeside() && reference?.kind === "pad");
  const openSplit = () => splitFrom(studio, () => studio.project && pinReference(bookKey(studio.libraryId, studio.project), { kind: "pad" }));
  const current = VIEWS.find((item) => item.id === studio.view);
  const activeId = studio.activeChapterId ?? studio.project?.chapters[0]?.id ?? null;
  const beside = (kind: "research" | "outline" | "bible" | "analysis" | "pad") => studio.project && showBeside(bookKey(studio.libraryId, studio.project), { kind });
  const commands: Command[] = [
    ...NAV_ORDER.map((id) => ({ name: VIEWS.find((item) => item.id === id)!.label, keys: id === "scratchpad" ? "Ctrl+Shift+K" : shortcutOf(id) ? `Ctrl+${shortcutOf(id)}` : t("Page"), ...(id === "research" ? { also: "files links pdf" } : {}), run: () => (id === "scratchpad" ? openScratchpad(studio) : studio.setView(id)) })),
    { name: t("New chapter"), run: () => { const id = studio.createChapter(studio.activeChapterId ?? undefined); if (id) studio.selectChapter(id, { scroll: true }); } },
    { name: t("New note"), keys: "Ctrl+Shift+L", run: () => setNotesPanel({ open: true, tab: "notes", add: notesPanel().add + 1 }) },
    { name: t("Find in book"), keys: "Ctrl+F", run: () => studio.openFind() },
    { name: t("Find and replace"), keys: "Ctrl+H", run: () => studio.openFind(undefined, true) },
    { name: t("Scratchpad beside the page"), also: "side by side split", run: () => { studio.setView("manuscript"); beside("pad"); } },
    { name: t("Side by side"), also: "split screen reference beside", run: openSplit },
    { name: t("Research beside the page"), also: "reference files links pdf", run: () => beside("research") },
    { name: t("Outline beside the page"), also: "reference", run: () => beside("outline") },
    { name: t("Story Bible beside the page"), also: "reference", run: () => beside("bible") },
    { name: t("Insights beside the page"), also: "reference", run: () => beside("analysis") },
    { name: t("Minimal mode"), keys: "Ctrl+Shift+M", also: "focus", run: goMinimal },
    { name: reading.open ? t("Stop reading") : t("Read aloud"), keys: "Ctrl+Shift+Space", run: () => (reading.open ? stopReading() : toggleReading(reading, readId)) },
    { name: t("Page view"), also: "font size width", run: () => { if (!onPad) studio.setView("manuscript"); setPageViewOpen(true); } },
    ...(activeId ? [{ name: t("Snapshots"), also: "history versions", run: () => openChapterTool({ kind: "snapshots", id: activeId }) }, { name: t("Versions"), also: "draft alternative", run: () => openChapterTool({ kind: "versions", id: activeId }) }] : []),
    { name: t("Revision passes"), also: "track changes", run: () => { studio.setView("manuscript"); setRevising({ shown: true, current: null }); } },
    { name: t("Bring in a review"), also: "word comments import tracked changes", run: () => pickFile(".docx", (file) => void studio.importReview(file)) },
    ...(studio.project && clashesOf(studio.project).length ? [{ name: t("Desktop or phone"), also: "compare conflicts sync", run: openClashes }] : []),
    { name: t("Import notes"), also: "obsidian markdown folder", run: () => setNotesImport(true) },
    { name: t("Goals"), run: () => setGoalsOpen(true) },
    { name: t("Sprints"), also: "timer", run: () => setSprintOpen(true) },
    { name: t("Mood Log"), run: () => setMoodOpen(true) },
    { name: t("Scribe"), also: "handwriting missives", run: openScribe },
    { name: t("Apprentice"), also: "phone send receive", run: openPhone },
    { name: t("Web Serial"), run: () => setSerialOpen(true) },
    { name: t("Book Preview"), run: () => void studio.openPrint(undefined, "book", "kdp") },
    ...(studio.backupId ? [{ name: t("Backups"), run: () => setBackupsOpen(true) }] : []),
    ...exportsFor("manuscript", studio, onAudio, () => setWordOpen(true), () => setEpubOpen(true), activeId).map((item) => ({ name: item.name, keys: t("Export"), also: `export ${item.name}`, run: () => void item.run() })),
    { name: t("Settings"), run: () => setSettingsOpen(true) },
    ...LESSONS.map((lesson) => ({ name: t("Learn: {title}", { title: lesson.title }), keys: t("Lesson"), quiet: true as const, also: `${lesson.title} ${lesson.find} how to learn`, run: () => void studio.openLesson(lesson.id) })),
    { name: t("Back to the library"), also: "close book home shelf", run: () => void studio.closeProject() },
  ];
  const exports = exportsFor(studio.view, studio, onAudio, () => setWordOpen(true), () => setEpubOpen(true), studio.activeChapterId ?? studio.project?.chapters[0]?.id ?? null);
  return (
    <header className="topbar">
      <div className="view-title">
        <h1>{current?.label}</h1>
      </div>
      <div className="top-actions">
        {(writing || onPad) && <VimBadge />}
        <SaveTrouble />
        <button type="button" className="icon-button" aria-label={t("Find in book")} title={t("Find in book (Ctrl+F)")} onClick={() => studio.openFind()}>
          <SearchIcon />
        </button>
        <button
          type="button"
          className="icon-button"
          disabled={!studio.canUndo}
          onClick={studio.undo}
          aria-label={t("Undo")}
          title={studio.undoLabel ? t("Undo {undoLabel} (Ctrl+Z)", { undoLabel: studio.undoLabel }) : t("Nothing to undo")}
        >
          <UndoIcon size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          disabled={!studio.canRedo}
          onClick={studio.redo}
          aria-label={t("Redo")}
          title={studio.redoLabel ? t("Redo {redoLabel} (Ctrl+Y)", { redoLabel: studio.redoLabel }) : t("Nothing to redo")}
        >
          <RedoIcon size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t("Minimal mode")}
          title={t("Minimal mode (Ctrl+Shift+M)")}
          onClick={goMinimal}
        >
          <FitIcon />
        </button>
        {studio.inMemory && (
          <button type="button" className="primary" onClick={() => void studio.saveToFolder()}>
            {t("Save to my library")}
          </button>
        )}
        <button type="button" className={split ? "icon-button beside-toggle on" : "icon-button beside-toggle"} aria-label={t("Side by side")} aria-pressed={split} title={split ? t("Close side by side") : t("Side by side")} onClick={() => (split ? setNotesPanel({ open: false }) : openSplit())}>
          <BesideIcon />
        </button>
        <button
          type="button"
          className={notesOpen && tab === "notes" ? "ghost notes-toggle on" : "ghost notes-toggle"}
          data-tour="notes"
          aria-pressed={notesOpen && tab === "notes"}
          title={notesOpen && tab === "notes" ? t("Hide notes") : t("Notes (Ctrl+Shift+L)")}
          onClick={() => setNotesPanel({ open: !(notesOpen && tab === "notes"), tab: "notes" })}
        >
          <StickyNoteIcon size={17} /> <span className="top-label">{t("Notes")}</span>
        </button>
        <button type="button" className="icon-button" aria-label={t("Apprentice")} title={t("Apprentice: send to or receive from the phone")} onClick={openPhone}>
          <PhoneIcon />
        </button>
        <SprintPill />
        {pageViewOpen && <PageViewDialog onClose={() => setPageViewOpen(false)} />}
        {backupsOpen && studio.backupId && studio.project && <BackupsDialog id={studio.backupId} title={studio.project.title} onClose={() => setBackupsOpen(false)} />}
        {wordOpen && <WordExport onClose={() => setWordOpen(false)} />}
        {epubOpen && <EpubExport onClose={() => setEpubOpen(false)} />}
        {serialOpen && <SerialDialog onClose={() => setSerialOpen(false)} />}
        {goalsOpen && <GoalsDialog onClose={() => setGoalsOpen(false)} />}
        {/* In the body, since minimal mode opens it while the top bar is away. */}
        {sprintOpen && createPortal(<SprintDialog onClose={() => setSprintOpen(false)} />, document.body)}
        {notesImport && <NotesImportDialog into="open" onClose={() => setNotesImport(false)} />}
        <Palette commands={commands} />
        {moodOpen && <MoodLogDialog onClose={() => setMoodOpen(false)} />}
        <div className="popover-wrap">
          <button
            type="button"
            className={reading.open || toolsOpen ? "ghost notes-toggle on" : "ghost"}
            aria-expanded={toolsOpen}
            aria-haspopup="menu"
            data-tour="tools"
            title={t("Tools")}
            onClick={() => {
              setToolsOpen((open) => !open);
              setFlyout(null);
            }}
          >
            {t("Tools")}{" "}<ChevronDownIcon size={14} />
          </button>
          {toolsOpen && (
            <Popover onClose={closeTools}>
              <div className="popover-menu tools-menu" role="menu">
                {(writing || onPad) && (
                  <div role="group" aria-label={t("Page")}>
                    <p className="menu-label">{t("Page")}</p>
                    {(!onPad || readId === studio.padPageId || reading.open) && tool(reading.open ? t("Stop Reading") : t("Read Aloud"), () => (reading.open ? stopReading() : toggleReading(reading, readId)))}
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={dictatingPage}
                      className="menu-check"
                      title={t("Type by speaking (Ctrl+Shift+D)")}
                      onMouseEnter={() => pointAt(null)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        closeTools();
                        togglePageDictation();
                      }}
                    >
                      {t("Dictate")}
                      <span className="menu-check-mark" aria-hidden="true">{dictatingPage ? "✓" : ""}</span>
                    </button>
                    {tool(t("Page View"), () => setPageViewOpen(true))}
                    <div className="menu-zoom" role="group" aria-label={t("Page zoom")} onMouseEnter={() => pointAt(null)}>
                      <span>{t("Zoom")}</span>
                      <button type="button" className="ghost small" aria-label={t("Zoom out (Ctrl+-)")} title={t("Zoom out (Ctrl+-)")} onClick={() => zoomPage(-1)}>
                        −
                      </button>
                      <button type="button" className="ghost small" aria-label={t("Usual size (Ctrl+0)")} title={t("Usual size (Ctrl+0)")} onClick={() => zoomPage(0)}>
                        {Math.round(pageZoom * 100)}%
                      </button>
                      <button type="button" className="ghost small" aria-label={t("Zoom in (Ctrl+=)")} title={t("Zoom in (Ctrl+=)")} onClick={() => zoomPage(1)}>
                        +
                      </button>
                    </div>
                  </div>
                )}
                {tool(t("Go to Anything"), openPalette, "Ctrl+P")}
                <div role="group" aria-label={t("Writing")}>
                  <p className="menu-label">{t("Writing")}</p>
                  {tool("Scratchpad", () => !onPad && toggleScratchpad(studio), "Ctrl+Shift+K")}
                  {tool("Scribe", openScribe, t("Read handwritten missives"), "scribe")}
                  {tool("Goals", () => setGoalsOpen(true))}
                  {tool("Sprints", () => setSprintOpen(true))}
                  {tool(t("Mood Log"), () => setMoodOpen(true))}
                </div>
                <div role="group" aria-label={t("Book")}>
                  <p className="menu-label">{t("Book")}</p>
                  {folded("revisions", "Revisions", <RevisionsMenu onPick={closeTools} onBackups={() => setBackupsOpen(true)} />)}
                  {writing && tool(t("Book Preview"), () => void studio.openPrint(undefined, "book", "kdp"), t("Read the book as printed, two pages at a time"), "book-preview")}
                  {tool(t("Web Serial"), () => setSerialOpen(true), t("Post the book online a chapter at a time"))}
                  {tool(t("Import Notes"), () => setNotesImport(true), t("An Obsidian vault, or a folder of Markdown"))}
                  {folded("export", "Export", (
                    <ExportFlyout>
                      {exports.map((item) => (
                        <button
                          key={item.name}
                          type="button"
                          role="menuitem"
                          title={item.hint || undefined}
                          onClick={() => {
                            closeTools();
                            void item.run();
                          }}
                        >
                          {item.name}
                        </button>
                      ))}
                      {writing && <CoverChoice />}
                    </ExportFlyout>
                  ))}
                </div>
              </div>
            </Popover>
          )}
        </div>
        <div className="popover-wrap">
          <button
            type="button"
            className="icon-button"
            aria-label={t("Settings")}
            title={t("Settings")}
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

/** With Vim keys on, whether the keys move the cursor or write. */
function VimBadge() {
  const { vimKeys } = useAppearance();
  const mode = useVimMode();
  if (!vimKeys) return null;
  return (
    <span className={`vim-badge ${mode}`} role="status" title={mode === "writing" ? t("Esc to move around") : t("i to write")}>
      {mode === "writing" ? t("Writing") : mode === "selecting" ? t("Selecting") : t("Moving")}
    </span>
  );
}

/** Saving is quiet unless something is wrong. */
function SaveTrouble() {
  const { saveState, inMemory } = useStudio();
  if (saveState !== "error" || inMemory) return null;
  return (
    <span className="save-state error" role="status">
      {t("Can’t save. Trying again…")}
    </span>
  );
}

/** The Board and the other pages for gathering ideas, kept under one heading so more planning pages can join them without crowding the list. */
const GARDEN: View[] = ["scratchpad", "research", "brainstorm", "plotgrid", "plotlines", "storygraph", "timeline"];
const GARDEN_KEY = "novel-surgeon.ideaGarden";
/** The sidebar's order. */
const NAV_ORDER: View[] = ["manuscript", "outline", ...GARDEN, "bible", "analysis"];
/** The sidebar's top level, in order: Ctrl+1 to Ctrl+5. The Idea Garden's pages are reached from it with the arrow keys. */
type TopItem = View | "garden";
const TOP: TopItem[] = ["manuscript", "outline", "garden", "bible", "analysis"];
/** Ctrl+3 asks the sidebar to take the keyboard to the Idea Garden; canceled when the sidebar is there to do it. */
const GARDEN_EVENT = "novel-surgeon:idea-garden";
/** The Idea Garden page opened last, which Ctrl+3 puts the keyboard on. */
let lastGarden: View = GARDEN[0];

/** The number Ctrl goes with, for a top-level item; none for the Idea Garden's own pages. */
const shortcutOf = (id: TopItem) => {
  const at = TOP.indexOf(id);
  return at < 0 ? null : at + 1;
};

/** Up and Down move between the sidebar's items, Right opens the Idea Garden, Left goes back up to it. */
function navKeys(event: ReactKeyboardEvent<HTMLElement>, onOpenGarden: (open: boolean) => void) {
  const here = document.activeElement as HTMLElement | null;
  if (!here || !event.currentTarget.contains(here) || here.tagName !== "BUTTON") return;
  const scope = here.closest(".garden-flyout") ?? event.currentTarget;
  const buttons = [...scope.querySelectorAll<HTMLButtonElement>("button[data-nav]")];
  const at = buttons.indexOf(here as HTMLButtonElement);
  if (at < 0) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    buttons[(at + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length].focus();
  } else if (event.key === "ArrowRight" && here.dataset.nav === "garden") {
    event.preventDefault();
    onOpenGarden(true);
  } else if (event.key === "ArrowLeft" && here.classList.contains("nested")) {
    event.preventDefault();
    event.currentTarget.querySelector<HTMLButtonElement>('button[data-nav="garden"]')?.focus();
  }
}

/** The views: Write, Outline, the Idea Garden (its pages folded under a caret), the Story Bible, Insights. Ctrl+1 to Ctrl+5 go to each; the arrow keys go on from there. */
function ViewNav({ view, setView, rail }: { view: View; setView: (view: View) => void; rail?: boolean }) {
  const onView = (id: View) => (id === "scratchpad" ? openScratchpad({ view, setView }) : setView(id));
  const inGarden = GARDEN.includes(view);
  if (inGarden) lastGarden = view;
  // Folded until the writer opens it; after that it stays as they last left it.
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(GARDEN_KEY) === "open";
    } catch {
      return false;
    }
  });
  const [flyout, setFlyout] = useState(false);
  const openGarden = (next: boolean) => {
    if (open === next) return;
    setOpen(next);
    try {
      localStorage.setItem(GARDEN_KEY, next ? "open" : "closed");
    } catch {
      // Storage refused: the choice still holds until the app closes.
    }
    keepSettings();
  };
  // Ctrl+3: open the Idea Garden and put the keyboard on the page last used there.
  const toggle = () => openGarden(!open);
  useEffect(() => {
    const onGarden = (event: Event) => {
      event.preventDefault();
      if (rail) setFlyout(true);
      else openGarden(true);
      focusSoon(`${rail ? ".garden-flyout " : ".nav "}button[data-nav="${lastGarden}"]`);
    };
    window.addEventListener(GARDEN_EVENT, onGarden);
    return () => window.removeEventListener(GARDEN_EVENT, onGarden);
  });
  const item = (id: View, nested = false) => {
    const { label } = VIEWS.find((entry) => entry.id === id)!;
    const Icon = VIEW_ICONS[id];
    const number = shortcutOf(id);
    const title = number ? `${label} (Ctrl+${number})` : id === "scratchpad" ? t("Scratchpad (Ctrl+Shift+K)") : label;
    if (rail) {
      return (
        <button key={id} type="button" data-nav={id} className={view === id ? "rail-button active" : "rail-button"} aria-current={view === id ? "page" : undefined} aria-label={label} title={title} onClick={() => onView(id)}>
          <Icon />
        </button>
      );
    }
    return (
      <button
        key={id}
        type="button"
        data-nav={id}
        className={["nav-link", nested ? "nested" : "", view === id ? "active" : ""].filter(Boolean).join(" ")}
        aria-current={view === id ? "page" : undefined}
        title={title}
        onClick={() => onView(id)}
      >
        <Icon />
        <span>{label}</span>
        {number && <kbd>{number}</kbd>}
      </button>
    );
  };
  const garden = rail ? (
    <div key="garden" className="popover-wrap">
      <button
        type="button"
        className={inGarden || flyout ? "rail-button active" : "rail-button"}
        aria-label={t("Idea Garden")}
        aria-haspopup="menu"
        aria-expanded={flyout}
        data-nav="garden"
        title={t("Idea Garden (Ctrl+3)")}
        onClick={() => setFlyout(!flyout)}
      >
        <SproutIcon />
      </button>
      {flyout && (
        <Popover onClose={() => setFlyout(false)}>
          <div className="popover-menu garden-flyout" role="menu" aria-label={t("Idea Garden")}>
            {GARDEN.map((id) => {
              const Icon = VIEW_ICONS[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  data-nav={id}
                  className={view === id ? "on" : ""}
                  onClick={() => {
                    setFlyout(false);
                    onView(id);
                  }}
                >
                  <Icon size={16} /> {VIEWS.find((entry) => entry.id === id)!.label}
                </button>
              );
            })}
          </div>
        </Popover>
      )}
    </div>
  ) : (
    <div key="garden" className="nav-group" role="group" aria-label={t("Idea Garden")}>
      <button type="button" data-nav="garden" className={inGarden && !open ? "nav-link active" : "nav-link"} aria-expanded={open} title={t("Idea Garden (Ctrl+3, then the arrow keys)")} onClick={toggle}>
        <SproutIcon />
        <span>{t("Idea Garden")}</span>
        <kbd>{shortcutOf("garden")}</kbd>
        <ChevronRightIcon size={14} className={open ? "nav-caret open" : "nav-caret"} />
      </button>
      {open && GARDEN.map((id) => item(id, true))}
    </div>
  );
  const items = NAV_ORDER.flatMap((id) => (id === GARDEN[0] ? [garden] : GARDEN.includes(id) ? [] : [item(id)]));
  return (
    <nav className={rail ? "rail-nav" : "nav"} aria-label={t("Views")} onKeyDown={(event) => navKeys(event, rail ? setFlyout : openGarden)}>
      {items}
    </nav>
  );
}

function ExportFlyout({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDivElement>(null);
  useFitBeside(menu);
  return (
    <div ref={menu} className="popover-menu export-flyout" role="menu" aria-label={t("Export")}>
      {children}
    </div>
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
          <button type="button" className="icon-button" aria-label={t("Dismiss")} onClick={() => studio.dismissToast(toast.id)}>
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

/** The writing page's zoom, shown for a moment after it changes. */
function ZoomBadge() {
  const shown = useZoomFlash();
  const zoom = usePageZoom();
  if (!shown) return null;
  return (
    <div className="zoom-badge" role="status">
      {tx("Zoom {round}%", { round: Math.round(zoom * 100) })}
    </div>
  );
}

function useShortcuts(openHelp: () => void, on: boolean) {
  const actions = useStudioActions();
  const studio = useStudio();
  const latest = useRef(studio);
  latest.current = studio;
  useEffect(() => {
    // A screenplay has keys of its own: there, Ctrl+1 to Ctrl+7 choose what a line is.
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && !event.shiftKey && !event.altKey && /^[1-5]$/.test(event.key)) {
        event.preventDefault();
        const top = TOP[Number(event.key) - 1];
        if (top !== "garden") actions.setView(top);
        // The sidebar takes the keyboard to the Idea Garden; with no sidebar showing, open its last page.
        else if (window.dispatchEvent(new Event(GARDEN_EVENT, { cancelable: true }))) lastGarden === "scratchpad" ? openScratchpad({ view: latest.current.view, setView: actions.setView }) : actions.setView(lastGarden);
        return;
      }
      // Ctrl+= and Ctrl+- zoom the writing page; Ctrl+0 puts it back. Elsewhere they keep their usual job.
      if (mod && !event.altKey && (["=", "+", "-", "_", "0"].includes(event.key) || ["NumpadAdd", "NumpadSubtract", "Numpad0"].includes(event.code))) {
        const step = event.key === "0" || event.code === "Numpad0" ? 0 : event.key === "-" || event.key === "_" || event.code === "NumpadSubtract" ? -1 : 1;
        if (zoomPage(step)) event.preventDefault();
        return;
      }
      if (mod && event.shiftKey && !event.altKey && event.key.toLowerCase() === "m") {
        event.preventDefault();
        if (!document.querySelector(".app")) return;
        if (latest.current.view !== "scratchpad") actions.setView("manuscript");
        toggleMinimal();
        return;
      }
      if (mod && event.shiftKey && !event.altKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (event.repeat || !document.querySelector(".app")) return;
        actions.setView("manuscript");
        setNotesPanel({ open: true, tab: "notes" });
        requestPlaceholder();
        return;
      }
      if (mod && event.shiftKey && !event.altKey && ["d", "l"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        if (event.repeat || !document.querySelector(".app")) return;
        const { dictate, add } = notesPanel();
        // Dictating into the chapter: the same keys stop it.
        if (event.key.toLowerCase() === "d" && pageDictating()) {
          stopPageDictation();
          return;
        }
        // On the scratchpad, dictation goes there, and everywhere else into a note.
        if (event.key.toLowerCase() === "d" && (latest.current.view === "scratchpad" || document.activeElement?.closest(".scratchpad-page"))) {
          togglePageDictation();
          return;
        }
        setNotesPanel({ open: true, tab: "notes", ...(event.key.toLowerCase() === "d" ? { dictate: dictate + 1 } : { add: add + 1 }) });
        return;
      }
      if (mod && event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (event.repeat || !document.querySelector(".app")) return;
        toggleScratchpad(latest.current);
        return;
      }
      if (event.key === "Escape" && document.querySelector(".app.minimal") && !document.querySelector(".modal-back, .find-bar, .popover-menu, .note-card")) {
        exitMinimal();
        return;
      }
      if (mod && event.key === "\\") {
        event.preventDefault();
        setSidebar();
        return;
      }
      if (mod && !event.shiftKey && !event.altKey && ["f", "h"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        const replace = event.key.toLowerCase() === "h" || undefined;
        // Searching for the word under a selection is the common case.
        const selected = window.getSelection()?.toString().trim() ?? "";
        actions.openFind(selected && selected.length <= 80 && !selected.includes("\n") ? selected : undefined, replace);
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
      if (mod && !event.altKey && (event.key.toLowerCase() === "y" || (event.shiftKey && event.key.toLowerCase() === "z")) && !isTyping(event.target)) {
        event.preventDefault();
        actions.redo();
        return;
      }
      if (event.key === "?" && !isTyping(event.target)) {
        event.preventDefault();
        openHelp();
      }
    };
    // Ctrl+Z in the page normally undoes typing, but a rename or move made
    // after the last typing should come undone first. The capture phase runs
    // before the text editor sees the key.
    const onUndoKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod || event.shiftKey || event.key.toLowerCase() !== "z") return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.isContentEditable) return;
      if (actions.undoIfNewer()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keydown", onUndoKey, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keydown", onUndoKey, true);
    };
  }, [actions, openHelp, on]);
}

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const { vimKeys } = useAppearance();
  const rows: [string, string][] = [
    [t("Ctrl + 1 … 5"), t("Write, Outline, Idea Garden, Story Bible, Insights")],
    ["↑ ↓ then Enter", t("In the sidebar: move between pages, and open one (after Ctrl + 3, the Idea Garden's)")],
    [t("Ctrl + P"), t("Go to anything, or find words in every book")],
    [t("Ctrl + F"), t("Find in book")],
    [t("Ctrl + H"), t("Find and replace")],
    [t("Ctrl + Shift + X"), t("Move the selected words to Cut Content")],
    [t("Ctrl + Shift + P"), t("Insert a [DERF] placeholder")],
    [t("Ctrl + Shift + L"), t("New note")],
    [t("Ctrl + Shift + K"), t("Scratchpad")],
    [t("Ctrl + Shift + D"), t("Dictate a note, or on the Scratchpad")],
    [t("Ctrl + Shift + Space"), t("Read aloud")],
    [t("Ctrl + Shift + M"), t("Minimal mode")],
    [t("Ctrl + = / Ctrl + -"), t("Zoom the writing page in and out (or Ctrl and the mouse wheel)")],
    [t("Ctrl + 0"), t("Writing page back to its usual size")],
    [t("Ctrl + S"), t("Save now")],
    [t("Ctrl + \\"), t("Hide or show the sidebar")],
    [t("Ctrl + Z"), t("Undo")],
    [t("Ctrl + Y"), t("Redo")],
    [t("Ctrl + B / I / U"), t("Bold, italic, and underline")],
    [t("Ctrl + Shift + S"), t("Strikethrough")],
    [t("Ctrl + Shift + Enter"), t("A line of poetry")],
    [t("Ctrl + L / E / R"), t("Poetry left, center, or right; Ctrl + L / R for a message or response")],
    ["Tab", t("Indent poetry, or switch a message to a response")],
    [t("Ctrl + Alt + F"), t("Add a footnote")],
    [t("Shift + F7"), t("Thesaurus")],
    [t("Double-click"), t("Add a board note, edit a bubble, rename a chapter")],
    ["Tab", t("Add a connected bubble")],
    [t("Enter / F2"), t("Edit the selected bubble")],
    ["Delete", t("Remove the selected bubble or line")],
    ["?", t("Show this list")],
  ];
  const vim: [string, string][] = [
    [t("Esc"), t("Move around the page")],
    ["i a / I A", t("Write here, or at the start or end of the paragraph")],
    ["o O", t("Write in a new paragraph, below or above")],
    ["h j k l", t("Left, down, up, and right")],
    ["w b e", t("By word")],
    ["0 $", t("Start and end of the line")],
    ["( ) { }", t("By sentence, and by paragraph")],
    ["gg G", t("Top and end of the chapter")],
    ["[[ ]]", t("Last and next chapter")],
    [t("Ctrl + D / Ctrl + U"), t("Half a screen down and up")],
    ["v", "Select; then d, c, or y"],
    ["d c y", t("Delete, change, or copy, as in dw or d)")],
    ["dd cc yy", t("The same for the whole paragraph")],
    ["x r D C", "Delete or replace a letter; delete or change the rest of the paragraph"],
    ["p P", t("Put back what was last taken, after or before")],
    ["u / Ctrl + R", t("Undo and redo")],
    ["/ n N", t("Find, then the next or last match")],
    ["3w, 2dd", t("A number first repeats a key")],
  ];
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="shortcuts-title">{t("Keyboard shortcuts")}</h2>
          <button type="button" className="icon-button" aria-label={t("Close")} onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        <LessonsHere onPick={onClose} />
        <dl className="shortcut-list">
          {rows.map(([keys, text]) => (
            <div key={keys}>
              <dt><kbd>{keys}</kbd></dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        {vimKeys && (
          <>
            <h3>{t("Vim keys")}</h3>
            <dl className="shortcut-list">
              {vim.map(([keys, text]) => (
                <div key={keys}>
                  <dt><kbd>{keys}</kbd></dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
    </div>
  );
}

function ImportDialog() {
  const studio = useStudio();
  const prompt = studio.importPrompt;
  if (!prompt) return null;
  return (
    <Dialog title={t("Where do your chapters start?")} onClose={studio.cancelImport}>
      <p className="muted">{t("Pick the headings that start each chapter.")}</p>
      <div className="choices">
        {prompt.preview.choices.map((choice) => (
          <button key={choice.level} type="button" onClick={() => studio.confirmImport(choice.level)}>
            <strong>{choice.label}</strong>
            <span className="muted">{choice.titles.slice(0, 6).join(" · ")}</span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

/** What to call the chapters being imported. */
function TitleImportDialog() {
  const studio = useStudio();
  const prompt = studio.titlePrompt;
  if (!prompt) return null;
  return (
    <Dialog title={prompt.choices[0].titles.length === 1 ? t("Chapter title") : t("Chapter titles")} onClose={studio.cancelImport}>
      <div className="choices">
        {prompt.choices.map((choice, at) => (
          <button key={choice.label} type="button" autoFocus={at === 0} onClick={choice.choose}>
            <strong>{choice.label}</strong>
            <span className="muted">{choice.titles.slice(0, 6).join(" · ")}</span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

/** What becomes of the footnotes in a file being imported. */
function NoteImportDialog() {
  const studio = useStudio();
  const prompt = studio.notePrompt;
  if (!prompt) return null;
  return (
    <Dialog title={tn(prompt.count, "There is a footnote", "There are {count} footnotes", { count: prompt.count.toLocaleString() })} onClose={studio.cancelImport}>
      <p className="muted">{tn(prompt.count, "In {name}. Where should it go?", "In {name}. Where should they go?", { name: prompt.name })}</p>
      <div className="choices">
        <button type="button" autoFocus onClick={() => prompt.choose("footnotes")}>
          <strong>{t("Keep as footnotes")}</strong>
          <span className="muted">{t("Printed with the book.")}</span>
        </button>
        <button type="button" onClick={() => prompt.choose("pinned")}>
          <strong>{t("Make them pinned notes")}</strong>
          <span className="muted">{t("Only for you. Never exported.")}</span>
        </button>
      </div>
    </Dialog>
  );
}

/** In the Export menu, when the book has an ebook cover: whether it goes along. */
function CoverChoice() {
  const { project, store, changeProject } = useStudio();
  if (!useHasCover(store) || !project) return null;
  const on = coverInExports(project);
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      className="menu-check export-cover"
      title={t("For Word, EPUB, Regular PDF, and MP3.")}
      onClick={() => changeProject((current) => ({ ...current, coverInExports: on ? false : undefined }), { label: t("the cover in exports") })}
    >
      {t("Include the cover")}
      <span className="menu-check-mark" aria-hidden="true">{on ? "✓" : ""}</span>
    </button>
  );
}

type PreviewZoom = "book" | "fit" | "spread" | 0.5 | 0.75 | 1;

function PrintDialog({ job, onClose }: { job: PrintJob; onClose: () => void }) {
  const { html } = job;
  const studio = useStudio();
  const project = studio.project;
  const mode = job.kind === "book" ? job.mode : "kdp";
  const part = job.kind === "book" ? job.part : undefined;
  const trim: TrimSize = job.kind === "book" ? job.trim : "letter";
  const layout: PrintLayout = job.kind === "book" ? job.layout : "book";
  const paper: KdpPaper = project?.print?.paper ?? "cream";
  const [cover, setCover] = useState(job.kind === "book" && !!job.onCover);
  const [coverTab, setCoverTab] = useState<"made" | "ready" | "template">(project?.paperback?.kind ?? "made");
  const template = useRef<HTMLIFrameElement>(null);
  const [zoom, setZoom] = useState<PreviewZoom>(job.kind === "book" && mode === "kdp" ? "book" : "fit");
  const [opening, setOpening] = useState(0);
  // The chapter the book is open at, to find again when the pages are laid out anew. It starts at the one being written.
  const openAt = useRef<string | null>(studio.activeChapterId);
  const [margins, setMargins] = useState(false);
  const [busy, setBusy] = useState(true);
  const [pages, setPages] = useState(0);
  const [failed, setFailed] = useState(false);
  const [pageWidth, setPageWidth] = useState(0);
  const [pageHeight, setPageHeight] = useState(0);
  const [hostWidth, setHostWidth] = useState(0);
  const [hostHeight, setHostHeight] = useState(0);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let canceled = false;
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
    // The book is cut into pages from one measured column, in a moment; the short reports still go through Paged.js.
    const laidOut =
      job.kind === "book"
        ? layOutBook(html, target).then((count) => {
            if (canceled) return;
            setPages(count);
            // Read from the layout, not the page: the open book hides every page but two.
            const inches = (name: string) => (Number.parseFloat(target.style.getPropertyValue(name)) || 0) * 96;
            setPageWidth(inches("--pagedjs-width"));
            setPageHeight(inches("--pagedjs-height"));
            const sheets = [...target.querySelectorAll(".pagedjs_page")];
            const chapterAt = (sheet: Element) => sheet.querySelector<HTMLElement>("article.chapter[data-chapter]")?.dataset.chapter;
            const at = openAt.current ? sheets.findIndex((sheet) => chapterAt(sheet) === openAt.current) : -1;
            // A book at its first chapter opens at the front, with its title page.
            setOpening(at < 0 || !sheets.slice(0, at).some(chapterAt) ? 0 : openingOf(at));
            if (studio.project) fillBookPages(target, pagePlan(part ? onlyChapters(studio.project, part.ids, part.pages) : studio.project));
          })
        : pagedPreview();
    void laidOut
      .catch(() => {
        if (canceled) return;
        setFailed(true);
        target.replaceChildren(content);
      })
      .finally(() => {
        if (!canceled) setBusy(false);
      });
    function pagedPreview() {
      return import("pagedjs").then(async ({ Previewer }) => {
        if (canceled) return;
        const previewer = new Previewer();
        destroy = () => {
          // Each page watches its own size; stop that before the pages go, or every one logs an error.
          for (const page of previewer.chunker?.pages ?? []) page.removeListeners();
          previewer.polisher.destroy();
        };
        // Paged.js only applies @page rules (trim size, margins, running heads)
        // from the stylesheets it is handed, so pass the book's CSS directly.
        const flow = await previewer.preview(content, [{ [`${location.origin}/novel-surgeon-print.css`]: css }], target);
        if (canceled) return;
        setPages(flow.total ?? target.querySelectorAll(".pagedjs_page").length);
        setPageWidth((target.querySelector(".pagedjs_page") as HTMLElement | null)?.offsetWidth ?? 0);
      });
    }
    return () => {
      canceled = true;
      destroy();
      target.remove();
    };
  }, [html]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(() => {
      setHostWidth(host.clientWidth);
      setHostHeight(host.clientHeight);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const setPrint = (patch: NonNullable<Project["print"]>, label: string) => studio.changeProject((current) => ({ ...current, print: { ...current.print, ...patch } }), { label });
  const rebuild = (nextTrim: TrimSize, nextLayout: PrintLayout) => studio.openPrint(nextTrim, nextLayout, mode, false, part);

  // The ebook cover goes in front once the pages are laid out, so it takes no page number and shifts no page from left to right.
  const ebookCover = job.kind === "book" ? job.cover : undefined;
  const withCover = !!ebookCover && coverInExports(project);
  useEffect(() => {
    const sheets = hostRef.current?.querySelector(".pagedjs_pages");
    if (busy || !withCover || !ebookCover || !sheets) return;
    const url = URL.createObjectURL(new Blob([ebookCover as BlobPart], { type: "image/jpeg" }));
    const page = document.createElement("div");
    page.className = "print-cover";
    const picture = document.createElement("img");
    picture.src = url;
    picture.alt = t("Cover");
    page.appendChild(picture);
    sheets.prepend(page);
    return () => {
      page.remove();
      URL.revokeObjectURL(url);
    };
  }, [busy, html, withCover, ebookCover]);

  // The book held open: only the two facing pages show. Printing and the PDF still take every page.
  const openBook = zoom === "book" && job.kind === "book" && !failed;
  const shownOpening = clampOpening(opening, pages, withCover);
  useEffect(() => {
    const host = hostRef.current;
    if (busy || !openBook || !host) return;
    const sheets = host.querySelectorAll<HTMLElement>(".pagedjs_page");
    const open = shownOpening === COVER_OPENING ? [host.querySelector<HTMLElement>(".print-cover")] : facingPages(shownOpening, pages).map((page) => (page === null ? null : sheets[page]));
    for (const sheet of open) sheet?.classList.add("is-open");
    openAt.current = open.map((sheet) => sheet?.querySelector<HTMLElement>("article.chapter[data-chapter]")?.dataset.chapter).find(Boolean) ?? null;
    return () => {
      for (const sheet of open) sheet?.classList.remove("is-open");
    };
  }, [busy, openBook, shownOpening, pages, html, withCover, ebookCover]);
  useEffect(() => {
    if (openBook && !busy && !cover) hostRef.current?.focus({ preventScroll: true });
  }, [openBook, busy, cover]);
  const turnTo = (next: number) => setOpening(clampOpening(next, pages, withCover));
  const onPreviewKey = (event: ReactKeyboardEvent) => {
    if (!openBook || busy || event.ctrlKey || event.metaKey || event.altKey) return;
    const to = { ArrowRight: shownOpening + 1, PageDown: shownOpening + 1, " ": shownOpening + 1, ArrowLeft: shownOpening - 1, PageUp: shownOpening - 1, Home: COVER_OPENING, End: lastOpening(pages) }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    turnTo(to);
  };
  const onPreviewClick = (event: ReactMouseEvent) => {
    if (!openBook || busy || !(event.target instanceof Element)) return;
    // A line of the contents page goes to its chapter; anywhere else turns the page on that side.
    const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (link) {
      event.preventDefault();
      const page = hostRef.current?.querySelector(`[id="${CSS.escape(link.hash.slice(1))}"]`)?.closest(".pagedjs_page");
      if (page) turnTo(openingOf([...(hostRef.current?.querySelectorAll(".pagedjs_page") ?? [])].indexOf(page)));
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    turnTo(shownOpening + (event.clientX < box.left + box.width / 2 ? -1 : 1));
  };

  const hasEbookCover = useHasCover(studio.store);
  const wrap = useMemo(() => coverSize(trim, paper, pages), [trim, paper, pages]);
  const wrapReady = job.kind === "book" && mode === "kdp" && hasPaperback(project?.paperback, !!hasEbookCover);
  const saveWrap = wrapReady && !project?.paperback?.skip;
  const measured = !busy && !failed && pages > 0;
  const openTab = (tab: typeof coverTab) => {
    setCoverTab(tab);
    // What is being looked at is what gets exported, once there is something to export.
    const next = project?.paperback;
    if (next && tab !== "template" && next.kind !== tab && (tab === "made" || next.ready)) studio.changeProject((current) => (current.paperback ? { ...current, paperback: { ...current.paperback, kind: tab } } : current), { label: t("the paperback cover") });
  };
  const print = () => {
    // KDP takes the cover as a file of its own, so it is saved beside the pages.
    if (saveWrap && measured) window.addEventListener("afterprint", () => void studio.exportPaperbackCover(wrap), { once: true });
    window.print();
  };
  const bookTitle = project?.title?.trim() || t("Untitled");
  const pdfName =
    job.kind === "book" ? (mode === "regular" ? (part && project ? partTitle(onlyChapters(project, part.ids, part.pages)) : bookTitle) : t("{bookTitle} paperback", { bookTitle })) : `${bookTitle} ${job.kind === "outline" ? "outline" : t("Insights report")}`;
  const savePdf = async () => {
    try {
      const done = await savePagesPdf(pdfName);
      if (done === "printed") {
        // Only the print window can make a PDF here: it saves the cover itself once that closes, as Print does.
        if (saveWrap && measured) void studio.exportPaperbackCover(wrap);
        return;
      }
      if (done === "canceled") return;
      studio.notify(t("Saved the PDF"));
      if (saveWrap && measured) await studio.exportPaperbackCover(wrap);
    } catch {
      studio.notify(t("Could not save the PDF."), { tone: "error" });
    }
  };
  const saveTemplate = async () => {
    if (!project) return;
    const html = kdpCoverHtml({ trim, paper, pages, title: project.title ?? "", author: bookAuthor(project) });
    try {
      if ((await saveHtmlPdf(t("{bookTitle} cover template", { bookTitle }), html, template.current)) === "saved") studio.notify(t("Saved the cover template"));
    } catch {
      studio.notify(t("Could not save the cover template."), { tone: "error" });
    }
  };
  const pdfHint = canSavePdf() ? t("Save the pages as a PDF file") : t("Opens the print window: choose Save as PDF there");
  const scale =
    zoom === "book" ? (pageWidth && pageHeight ? Math.max(0.1, Math.min(1.5, (hostWidth - 48) / (pageWidth * 2), (hostHeight - 40) / pageHeight)) : 1) : zoom === "fit" ? (pageWidth ? Math.min(1, (hostWidth - 48) / pageWidth) : 1) : zoom === "spread" ? (pageWidth ? Math.min(1, (hostWidth - 72) / (pageWidth * 2)) : 0.5) : zoom;
  const customSize = job.kind === "book" && mode === "kdp" ? kdpCustomSize(trim) : null;
  const trimLabel = (job.kind === "book" ? TRIM_SIZES.find((item) => item.id === trim) : PAPERS.find((item) => item.id === job.paper))?.label ?? "";

  return (
    <div className="modal-back print-back" role="dialog" aria-modal="true" aria-labelledby="print-title" onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <div className="print-panel">
        <div className="toolbar">
          <h2 id="print-title">{job.kind === "book" ? (mode === "regular" ? t("Regular PDF") : t("Paperback for KDP")) : job.kind === "outline" ? t("Outline") : t("Insights report")}</h2>
          {job.kind !== "book" ? (
            <label className="field-inline">
              {t("Paper")}
              <select value={job.paper} onChange={(event) => void studio.exportReport(job.kind, "pdf", event.target.value as Paper)}>
                {PAPERS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          ) : mode === "regular" ? (
            <label className="field-inline" title={t("The pages match your page settings.")}>
              {t("Page size")}
              <select
                value={trim}
                onChange={(event) => {
                  const next = event.target.value as SheetSize;
                  setPrint({ sheet: next }, t("the page size"));
                  rebuild(next, layout);
                }}
              >
                {SHEET_SIZES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
          <>
          <label className="field-inline">
            {t("Trim size")}
            <select
              value={trim}
              onChange={(event) => {
                const next = event.target.value as TrimSize;
                setPrint({ trim: next }, t("the trim size"));
                rebuild(next, layout);
              }}
            >
              {TRIM_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.sizes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field-inline">
            {t("Paper")}
            <select value={paper} onChange={(event) => setPrint({ paper: event.target.value as KdpPaper }, t("the paper"))}>
              {KDP_PAPERS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <div className="segmented" role="group" aria-label={t("Show")}>
            <button type="button" className={cover ? "" : "on"} aria-pressed={!cover} onClick={() => setCover(false)}>
              {t("Pages")}
            </button>
            <button type="button" className={cover ? "on" : ""} aria-pressed={cover} onClick={() => setCover(true)}>
              {t("Cover")}
            </button>
          </div>
          </>
          )}
          <span className="spacer" />
          {!cover ? (
            <>
              <button type="button" className="primary" onClick={print} disabled={busy} title={t("Print the pages")}>
                {t("Print")}
              </button>
              <button type="button" onClick={() => void savePdf()} disabled={busy} title={pdfHint}>
                Save .pdf
              </button>
            </>
          ) : coverTab === "template" ? (
            <>
              <button type="button" className="primary" onClick={() => template.current?.contentWindow?.print()} disabled={!measured} title={t("Print the cover template")}>
                {t("Print")}
              </button>
              <button type="button" onClick={() => void saveTemplate()} disabled={!measured} title={canSavePdf() ? t("Save the cover template as a PDF file") : t("Opens the print window: choose Save as PDF there")}>
                Save .pdf
              </button>
            </>
          ) : (
            <button type="button" className="primary" onClick={() => void studio.exportPaperbackCover(wrap)} disabled={!measured || !wrapReady || project?.paperback?.kind !== coverTab} title={t("Save the cover as a PDF file")}>
              Save .pdf
            </button>
          )}
          <button type="button" className="ghost icon-button" onClick={onClose} aria-label={t("Close")}>
            <CloseIcon />
          </button>
        </div>
        <div className="toolbar print-subbar">
          <span className="muted small" aria-live="polite">
            {busy
              ? t("Laying out pages…")
              : failed
                ? t("Couldn't lay out pages. This is a plain preview.")
                : cover
                  ? tn(pages, "{width} × {height} in · {spine} in spine for {pages} page", "{width} × {height} in · {spine} in spine for {pages} pages", { width: wrap.width.toFixed(3), height: wrap.height.toFixed(3), spine: wrap.spine.toFixed(3), pages })
                  : tn(pages, "{trimLabel} · {pages} page{x}{x2}", "{trimLabel} · {pages} pages{x}{x2}", { trimLabel, pages, x: withCover ? t(" and the cover") : "", x2: customSize ? t(" · on KDP, a custom size of {customSize}", { customSize }) : "" })}
          </span>
          {cover && (
            <div className="segmented" role="group" aria-label={t("Which cover")}>
              {(
                [
                  ["made", t("From the ebook cover")],
                  ["ready", t("My finished cover")],
                  ["template", t("Blank template")],
                ] as const
              ).map(([tab, label]) => (
                <button key={tab} type="button" className={coverTab === tab ? "on" : ""} aria-pressed={coverTab === tab} onClick={() => openTab(tab)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <span className="spacer" />
          {!cover && ebookCover && (
            <label className="toggle-line small-toggle">
              <input
                type="checkbox"
                checked={withCover}
                onChange={(event) => {
                  const on = event.target.checked;
                  studio.changeProject((current) => ({ ...current, coverInExports: on ? undefined : false }), { label: t("the cover in exports") });
                }}
              />
              <span className="switch" aria-hidden="true" />
              {t("Include the cover")}
            </label>
          )}
          {wrapReady && (
            <label className="toggle-line small-toggle" title={t("A separate PDF, as KDP wants")}>
              <input
                type="checkbox"
                checked={saveWrap}
                onChange={(event) => {
                  const skip = !event.target.checked;
                  studio.changeProject((current) => (current.paperback ? { ...current, paperback: { ...current.paperback, skip: skip || undefined } } : current), { label: t("the paperback cover") });
                }}
              />
              <span className="switch" aria-hidden="true" />
              {t("Save the cover with the pages")}
            </label>
          )}
          {!cover && (
          <>
          {mode === "kdp" && job.kind === "book" && (
            <label className="field-inline" title={t("Book style indents, justifies, and hyphenates.")}>
              {t("Layout")}
              <select
                value={layout}
                onChange={(event) => {
                  const next = event.target.value as PrintLayout;
                  rebuild(trim, next);
                }}
              >
                <option value="book">{t("Book style")}</option>
                <option value="page">{t("Match my page settings")}</option>
              </select>
            </label>
          )}
          {mode === "kdp" && job.kind === "book" && (
            <label className="field-inline" title={t("Never on a chapter’s first page")}>
              {t("Headers")}
              <select
                value={project?.print?.headers ?? "chapter"}
                onChange={(event) => {
                  setPrint({ headers: event.target.value as PageHeaders }, t("the page headers"));
                  rebuild(trim, layout);
                }}
              >
                {PAGE_HEADERS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="toggle-line small-toggle">
            <input type="checkbox" checked={margins} onChange={(event) => setMargins(event.target.checked)} />
            <span className="switch" aria-hidden="true" />
            {t("Show margins")}
          </label>
          <div className="segmented" role="group" aria-label={t("Zoom")}>
            {(
              [
                ...(job.kind === "book" ? [["book", "Book"]] : []),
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
          </>
          )}
        </div>
        {cover && !measured && <p className="muted wrap-empty">{busy ? t("Counting pages for the spine…") : t("Couldn’t count the pages to measure the spine.")}</p>}
        {cover && measured && coverTab === "made" && <MadeCover size={wrap} />}
        {cover && measured && coverTab === "ready" && <ReadyCoverPage size={wrap} />}
        {cover && measured && coverTab === "template" && (
          <iframe
            ref={template}
            className="cover-template"
            title={t("KDP cover template")}
            srcDoc={kdpCoverHtml({
              trim,
              paper,
              pages,
              title: studio.project?.title ?? "",
              author: studio.project ? bookAuthor(studio.project) : "",
            })}
          />
        )}
        <div
          ref={hostRef}
          className={`paged-preview${cover ? " is-behind" : ""}${margins ? " show-margins" : ""}${zoom === "spread" ? " spreads" : ""}${openBook ? " open-book" : ""}${openBook && mode === "kdp" && paper === "cream" ? " cream" : ""}`}
          style={{ "--preview-zoom": scale } as CSSProperties}
          tabIndex={0}
          aria-label={t("Page preview")}
          aria-hidden={cover}
          onKeyDown={onPreviewKey}
          onClick={onPreviewClick}
        />
        {openBook && measured && !cover && <BookTurner opening={shownOpening} pages={pages} cover={withCover} onTurn={turnTo} />}
      </div>
    </div>
  );
}
