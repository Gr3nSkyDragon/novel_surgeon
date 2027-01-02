import { t, tx } from "../i18n";
import { ProseTable } from "./ProseTable";
import { BookPageView } from "./BookPageView";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { Node as PmNode } from "@tiptap/pm/model";
import { liveWords, subscribeDictation } from "../dictation/dictation";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { highlightNeedle } from "../analysis/normalize";
import { grammarNow, ignoreRule, setGrammar } from "../state/grammar";
import { GROUP_COLORS, GROUP_LABELS, explainNote, type Finding } from "../analysis/types";
import { bookMatches, type BookMatch } from "../model/find";
import { NOTE_MARK, docToProse, docToSource, inlinesText, isBox, isSceneMarker, notesIn, lineBlocks, parseProse, serializeInlines, sourceToDoc, type EditorDoc, type EditorNode, type Inline } from "../model/markdown";
import { guideBeats } from "../model/beats";
import { locateQuote } from "../model/notePins";
import { initialOf } from "../model/pageStyle";
import { smarten } from "../model/punctuation";
import { joinSpoken } from "../model/scratch";
import { useSelectScroll } from "./selectScroll";
import { splitDoc } from "../model/splitChapter";
import { firstCountedId, prologueId } from "../model/chapterNumbers";
import { isCut, manuscriptOrder, setChapterColor } from "../model/project";
import type { Chapter, Beat, ColorTag } from "../model/types";
import { cachedWordCount } from "../model/wordcache";
import { currentAppearance, useAppearance } from "../state/appearance";
import { lendTyping, listenCaret, listenRewrite, requestCaret, type CaretRequest } from "../state/caret";
import { openChapterTool } from "../state/chapterTools";
import { usePlaceholderTick } from "../state/placeholder";
import { setNotesPanel } from "../state/notesPanel";
import { chaptersIn, setPageRange, usePageRange } from "../state/pageRange";
import { addScratchNote } from "../model/scratch";
import { lendCaret } from "../state/notePlaces";
import { requestEntry } from "../state/bibleNav";
import { spotlightPattern, useStudio, useStudioActions, type Spotlight } from "../state/studio";
import { blockText, centerCaret, docBlocks, docFor, editorDoc, editorProse, enterSceneBreak, isSource, markdownKeys, offsetIn, selectedSpots, showProse, smartPunctuation, typedMarkdown, type DocBlock } from "./editorText";
import { footnote } from "./footnote";
import { closeNameMenu, focusDimming, lendNames, nameMenuKey, nameMenuOf, nameSuggestions, takeName } from "./drafting";
import { ThesaurusCard, wordAt, type LookedUp } from "./Thesaurus";
import { suggestableNames } from "../model/nameSuggest";
import { FootnoteCard, FootnoteList, FootnoteSection, insertFootnote } from "./Footnotes";
import { box } from "./box";
import { PAD } from "../model/phone";
import { dictationAim, writeBeside } from "../state/pageDictation";
import { lendPictures } from "../state/pictureUrls";
import { asPng, fitted } from "./Portrait";
import { addPictures, inset, picture } from "./picture";
import { readPicture } from "../model/pictures";
import { PageMenu, menuAt } from "./BoxMenu";
import { PictureCard } from "./PictureCard";
import { PictureFigure } from "./PictureFigure";
import { EditorToolbar } from "./EditorToolbar";
import { table, tableKeys } from "./table";
import { verse, verseKeys } from "./verse";
import { copyForPosting } from "./SerialDialog";
import { MarkCard, marksOf, RevisionBar, useShownMarks } from "./RevisionBar";
import { goneText, revisionMarks, setRevisionMarks, type ShownMark } from "./revisionMarks";
import { versionsOf } from "../model/versions";
import { useRevising } from "../state/revising";
import { openingOf } from "../model/openings";
import { boxClassAt, sceneClass, verseClassAt, verseInlines } from "../model/book";
import { beatGuides, setBeatGuides } from "./beatGuides";
import { ChevronDownIcon, CloseIcon, MoreIcon, PlusIcon, SearchIcon } from "./Icons";
import { NotePins, pinnedNotes } from "./NotePins";
import { useDismiss } from "./useDismiss";
import { vimCursor, vimKey } from "./vimKeys";
import { findAgain, lendFinder, vimMode } from "../state/vim";

/** A line note pinned to a spot in the chapter: its block, and roughly how far into it. */
type NoteSpot = {
  id: string;
  color: string;
  block: number;
  at: number;
  needle: string;
  excerpt: string;
  /** Known to the letter, as LanguageTool tells it. */
  exact?: true;
};
type HighlightMeta = {
  notes: NoteSpot[];
  pattern: { source: string; flags: string } | null;
  focusId: string | null;
  /** The hit the find bar is on, drawn stronger than the rest. */
  current: { block: number; at: number; length: number } | null;
};

const MAX_MATCHES = 5000;

const highlightKey = new PluginKey<DecorationSet>("highlights");

const highlights = Extension.create({
  name: "highlights",
  addProseMirrorPlugins() {
    return [
      // Tag the opening paragraph with its first letter, so drop-cap spacing can
      // be tuned per letter shape (see OPEN_INITIALS).
      new Plugin({
        props: {
          decorations(state) {
            const top = state.doc.firstChild;
            const from = top?.type.name === "picture" ? top.nodeSize : 0;
            const first = from ? state.doc.maybeChild(1) : top;
            if (!first || first.type.name !== "paragraph") return null;
            const letter = initialOf(first.textContent);
            return letter ? DecorationSet.create(state.doc, [Decoration.node(from, from + first.nodeSize, { "data-initial": letter })]) : null;
          },
        },
      }),
      new Plugin({
        key: highlightKey,
        state: {
          init: () => DecorationSet.empty,
          apply(transaction, old) {
            const meta = transaction.getMeta(highlightKey) as HighlightMeta | undefined;
            if (!meta) return old.map(transaction.mapping, transaction.doc);
            return decorationsFor(transaction.doc, meta);
          },
        },
        props: {
          decorations(state) {
            return highlightKey.getState(state) ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

const liveKey = new PluginKey<string>("liveWords");

/** Words being dictated right now, shown at the cursor before they are part of the page. */
const liveWordsShown = Extension.create({
  name: "liveWords",
  addProseMirrorPlugins: () => [
    new Plugin<string>({
      key: liveKey,
      state: { init: () => "", apply: (transaction, old) => (transaction.getMeta(liveKey) as string | undefined) ?? old },
      props: {
        decorations(state) {
          const live = liveKey.getState(state);
          if (!live) return null;
          const { $from } = state.selection;
          const before = $from.parent.textBetween(0, $from.parentOffset, " ", " ");
          const joined = joinSpoken(before, live);
          const text = before.trim() && joined.startsWith(before) ? joined.slice(before.length) : live.replace(/^ +/, "");
          const words = document.createElement("span");
          words.className = "live-words";
          words.textContent = currentAppearance().smartPunctuation ? smarten(before + text).slice(smarten(before).length) : text;
          return DecorationSet.create(state.doc, [Decoration.widget($from.pos, words, { side: -1, key: `live:${text}` })]);
        },
      },
    }),
  ],
});

const PLAIN = { heading: false, bulletList: false, orderedList: false, code: false, codeBlock: false } as const;

/** Made once: a new list on every render would have each editor set itself up again. */
const EXTENSIONS = [StarterKit.configure(PLAIN), vimCursor, highlights, liveWordsShown, beatGuides, revisionMarks, smartPunctuation, typedMarkdown, verse, table, box, footnote, picture, inset, focusDimming, nameSuggestions];
/** The editor's own typing rules always convert; `typedMarkdown` can be turned off. */
const TYPING_RULES = [smartPunctuation, typedMarkdown];
/** Show Markdown: only paragraphs, with the marks typed in them. */
const SOURCE_EXTENSIONS = [StarterKit.configure({ ...PLAIN, bold: false, italic: false, underline: false, strike: false, blockquote: false, horizontalRule: false }), vimCursor, highlights, liveWordsShown, beatGuides, revisionMarks, smartPunctuation, markdownKeys, tableKeys, verseKeys, focusDimming, nameSuggestions];

/** What an open page needs from the book around it: a place for its pictures, and the Story Bible's names. */
export function useWritingDesk(): void {
  const studio = useStudio();
  const actions = useStudioActions();
  const project = studio.project;
  const { storeImage } = studio;
  useEffect(
    () =>
      lendPictures(async (file) => {
        try {
          const { bytes, mime } = await fitted(file, 2400);
          // Neither Kindle nor Word takes a WebP.
          const kept = mime === "image/webp" ? await asPng(bytes) : { bytes, mime };
          const { width, height } = await createImageBitmap(new Blob([kept.bytes.slice()], { type: kept.mime }));
          const src = await storeImage(kept.bytes, kept.mime);
          return src ? { src, ratio: Math.round((width / height) * 1000) / 1000 } : null;
        } catch {
          actions.notify(t("Couldn’t read {name}.", { name: file.name || t("that picture") }));
          return null;
        }
      }),
    [storeImage, actions],
  );
  // Every name the Story Bible knows, for finishing one as it is typed.
  useEffect(() => lendNames(project ? suggestableNames(project) : []), [project?.bible]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function ManuscriptView() {
  const studio = useStudio();
  const actions = useStudioActions();
  const project = studio.project;
  useWritingDesk();
  const order = useMemo(() => (project ? manuscriptOrder(project) : []), [project]);
  // A chapter from Cut Content opens on a page of its own, apart from the manuscript.
  // (Loose pages open on the scratchpad.)
  const cutId = project && studio.activeChapterId && isCut(project, studio.activeChapterId) ? studio.activeChapterId : null;
  const { typewriter, focusOn, continuous: whole } = useAppearance();
  const continuous = whole && !cutId;
  const range = usePageRange();
  const shown = useMemo(() => (cutId ? [cutId] : continuous ? chaptersIn(order, range) : order), [cutId, order, continuous, range]);
  // Going to a chapter outside the part being shown brings the whole book back.
  const outside = !!range && !!studio.activeChapterId && order.includes(studio.activeChapterId) && !shown.includes(studio.activeChapterId);
  useEffect(() => {
    if (outside) setPageRange(null);
  }, [outside]);
  const findingsBy = useMemo(() => {
    const by = new Map<string, Finding[]>();
    for (const finding of studio.findings) {
      if (!finding.chapterId || !studio.groups[finding.group] || (!continuous && finding.chapterId !== studio.activeChapterId)) continue;
      const list = by.get(finding.chapterId);
      if (list) list.push(finding);
      else by.set(finding.chapterId, [finding]);
    }
    return by;
  }, [studio.findings, studio.activeChapterId, studio.groups, continuous]);
  const chapterById = useMemo(() => new Map(project?.chapters.map((chapter) => [chapter.id, chapter]) ?? []), [project]);
  const tagById = useMemo(() => new Map(project?.colorTags.map((tag) => [tag.id, tag]) ?? []), [project]);
  const prologue = useMemo(() => (project ? prologueId(project) : null), [project]);
  const chapterOne = useMemo(() => (project ? firstCountedId(project) : null), [project]);
  const pattern = useMemo(() => spotlightPattern(studio.spotlight), [studio.spotlight]);
  const matches = useMemo(() => bookMatches(order, studio.texts, pattern, MAX_MATCHES), [order, studio.texts, pattern]);
  const [current, setCurrent] = useState<BookMatch | null>(null);
  // Vim's n and N go on with the last search after its bar is closed.
  const searched = useRef<RegExp | null>(null);
  if (pattern && studio.spotlight?.origin === "find") searched.current = pattern;
  const { texts } = studio;
  useEffect(
    () =>
      lendFinder(({ chapterId, block, at, direction }) => {
        const hits = bookMatches(order, texts, searched.current, MAX_MATCHES);
        if (!hits.length) return;
        const here = order.indexOf(chapterId);
        const from = (hit: BookMatch) => order.indexOf(hit.chapterId) - here || hit.block - block || hit.at - at;
        const hit = direction === 1 ? (hits.find((item) => from(item) > 0) ?? hits[0]) : (hits.filter((item) => from(item) < 0).at(-1) ?? hits[hits.length - 1]);
        requestCaret(hit.chapterId, { kind: "match", block: hit.block, at: hit.at, length: hit.length });
        if (hit.chapterId !== chapterId) actions.selectChapter(hit.chapterId);
      }),
    [order, texts, actions],
  );
  const revising = useRevising();
  const marks = useShownMarks(project, studio.texts);
  // Line notes step aside while changes are colored: two sets of highlights can’t be told apart.
  const coloring = revising.shown && !!project?.revision;
  const [tools, setTools] = useState<HTMLElement | null>(null);
  const pins = useMemo(() => pinnedNotes(project?.scratch), [project?.scratch]);
  const [page, setPage] = useState<HTMLDivElement | null>(null);
  useSelectScroll(page);
  if (!project) return null;
  if (studio.bookPage) {
    return (
      <div className="page-scroll">
        <BookPageView key={studio.bookPage} kind={studio.bookPage} backTo={cutId ? (order[0] ?? null) : (studio.activeChapterId ?? order[0] ?? null)} />
      </div>
    );
  }
  return (
    <div ref={setPage} className={["page-scroll", typewriter && "typewriter", focusOn !== "off" && "focus-dim"].filter(Boolean).join(" ")}>
      {studio.spotlight && (
        <FindBar
          spotlight={studio.spotlight}
          matches={matches}
          pattern={pattern}
          order={order}
          chapterTitle={(id) => chapterById.get(id)?.title ?? ""}
          activeId={studio.activeChapterId}
          current={current}
          onCurrent={setCurrent}
        />
      )}
      {revising.shown && !studio.spotlight && !cutId && <RevisionBar marks={marks} />}
      {cutId && (
        <div className="cut-banner" role="note">
          <div>
            <strong>{t("Cut Content")}</strong>
            <span className="muted">{t("Not part of the book.")}</span>
          </div>
          <button type="button" className="ghost small" onClick={() => studio.restoreChapter(cutId)}>
            {t("Put back in the manuscript")}
          </button>
          <button type="button" className="ghost small" onClick={() => studio.selectChapter(order[0] ?? cutId, { scroll: true })} disabled={order.length === 0}>
            {t("Back to the manuscript")}
          </button>
        </div>
      )}
      {continuous && (
        <div className="page-bar">
          <span className="page-bar-title">{chapterById.get(studio.activeChapterId ?? "")?.title || t("Untitled chapter")}</span>
          <span ref={setTools} />
        </div>
      )}
      <article className={cutId ? "paper cut-paper" : continuous ? "paper continuous" : "paper"}>
        {shown.map((id) => {
          const chapter = chapterById.get(id);
          if (!chapter) return null;
          return (
            <ChapterBlock
              key={id}
              id={id}
              index={cutId ? 0 : order.indexOf(id)}
              continuous={continuous}
              tools={tools}
              cut={!!cutId}
              title={chapter.title}
              subtitle={chapter.subtitle}
              epigraph={chapter.epigraph}
              tag={chapter.colorTagId ? tagById.get(chapter.colorTagId) : undefined}
              tags={project.colorTags}
              prologue={prologue === id}
              chapterOne={chapterOne === id}
              versions={project.versions?.length ? versionsOf(project, { chapterId: id }).length : 0}
              prose={studio.texts[id] ?? ""}
              beats={chapter.beats}
              active={studio.activeChapterId === id}
              findings={coloring ? EMPTY : (findingsBy.get(id) ?? EMPTY)}
              marks={cutId ? NO_MARKS : marksOf(marks, id)}
              markId={revising.current?.chapterId === id ? revising.current.id : null}
              spotlight={continuous || studio.activeChapterId === id ? studio.spotlight : null}
              current={studio.spotlight && current?.chapterId === id ? current : null}
            />
          );
        })}
        <NotePins notes={pins} />
        {!cutId && <AddChapterButton afterId={shown[shown.length - 1]} />}
      </article>
    </div>
  );
}

const EMPTY: Finding[] = [];
const NO_MARKS: ShownMark[] = [];

function AddChapterButton({ afterId }: { afterId?: string }) {
  const actions = useStudioActions();
  return (
    <button
      type="button"
      className="add-chapter"
      onClick={() => {
        const id = actions.createChapter(afterId);
        if (id) actions.selectChapter(id, { scroll: true });
      }}
    >
      <PlusIcon size={16} />{" "}{t("Add a chapter")}
    </button>
  );
}

/** On its own because it needs the whole book, which no chapter on the page should be drawn again for. */
function CopyForPosting({ chapterId, prose, onDone }: { chapterId: string; prose: string; onDone: () => void }) {
  const studio = useStudio();
  return (
    <button
      type="button"
      role="menuitem"
      title={t("Options are in Tools > Web Serial")}
      onClick={() => {
        onDone();
        const chapter = studio.project?.chapters.find((item) => item.id === chapterId);
        if (chapter) void copyForPosting(studio.project!, chapter, prose, studio);
      }}
    >
      {t("Copy for posting")}
    </button>
  );
}

/** One chapter or scratchpad page, with its title and its words. */
export const ChapterBlock = memo(function ChapterBlock({
  id,
  beside = false,
  index,
  continuous,
  tools,
  cut,
  loose = false,
  title,
  subtitle,
  epigraph,
  tag,
  tags,
  prologue,
  chapterOne,
  versions,
  prose,
  beats,
  active,
  findings,
  marks,
  markId,
  spotlight,
  current,
}: {
  id: string;
  /** In the side-by-side window. */
  beside?: boolean;
  index: number;
  /** The page is one long document: this chapter is open whenever it is near the screen. */
  continuous: boolean;
  /** Where the formatting buttons go on a continuous page, which has one set for every chapter. */
  tools: HTMLElement | null;
  cut: boolean;
  /** Outside the manuscript, as `cut` is, but a loose page. */
  loose?: boolean;
  title: string;
  subtitle: Chapter["subtitle"];
  epigraph: Chapter["epigraph"];
  tag?: ColorTag;
  tags: ColorTag[];
  /** The book's prologue, or the first chapter that is counted. */
  prologue: boolean;
  chapterOne: boolean;
  /** How many versions of the whole chapter there are. */
  versions: number;
  prose: string;
  /** The chapter's beats from the outline; shown ones are guides in their empty scenes. */
  beats: Beat[];
  active: boolean;
  findings: Finding[];
  /** What the revision passes changed here, and the change being looked at. */
  marks: ShownMark[];
  markId: string | null;
  spotlight: Spotlight;
  current: BookMatch | null;
}) {
  const actions = useStudioActions();
  const [editingTitle, setEditingTitle] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);
  useDismiss(menu, () => setMenu(false), menuRef);
  const words = cachedWordCount(prose);
  const notes = useMemo(() => notesIn(prose), [prose]);
  const { showMarkdown } = useAppearance();
  const section = useRef<HTMLElement>(null);
  const near = useNearScreen(section, continuous);
  // A chapter written in stays open, so what was typed there can still be undone.
  const [visited, setVisited] = useState(false);
  if (continuous && active && !visited) setVisited(true);
  const open = active || (continuous && (near || visited));
  /** The scratchpad itself, which has no name of its own to change, and is never deleted. */
  const pad = id === PAD;
  return (
    <section ref={section} id={`chapter-${id}`} className={["chapter-block", active ? "active" : "", continuous && near ? "near" : ""].filter(Boolean).join(" ")}>
      <div className={cut ? "chapter-top" : "chapter-top with-art"}>
      {!cut && <div className="chapter-headpiece before" aria-hidden="true" />}
      <header className="chapter-head">
        <span className="chapter-number" title={cut && !loose ? t("Cut Content") : undefined}>{loose ? "¶" : cut ? "✂" : index + 1}</span>
        <div className="chapter-title">
        {editingTitle ? (
          <input
            className="chapter-title-input"
            aria-label={t("Chapter title")}
            defaultValue={title}
            autoFocus
            onFocus={(event) => event.target.select()}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value && value !== title) actions.renameChapter(id, value);
              setEditingTitle(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") setEditingTitle(false);
            }}
          />
        ) : pad ? (
          <h2>{title}</h2>
        ) : (
          <h2 title={t("Click to rename")}>
            <button type="button" className="title-button" onClick={() => setEditingTitle(true)}>
              {title || t("Untitled chapter")}
            </button>
          </h2>
        )}
        </div>
        <div className="chapter-tools">
        {!loose && <ChapterTag chapterId={id} tag={tag} tags={tags} />}
        {versions > 1 && (
          <button type="button" className="tag-chip none" title={t("Compare or swap its versions")} onClick={() => openChapterTool({ kind: "versions", id })}>
            {tx("{versions} versions", { versions })}
          </button>
        )}
        <span className="chapter-meta">{t("{words} words", { words: words.toLocaleString() })}</span>
        {(!pad || words > 0) && <span className="popover-wrap" ref={menuRef}>
          <button
            type="button"
            className="icon-button paper-icon"
            aria-label={t("More for {title}", { title })}
            aria-expanded={menu}
            onClick={() => setMenu((open) => !open)}
          >
            <MoreIcon size={16} />
          </button>
          {menu && pad && (
            <div className="popover-menu right" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  const made = actions.newPadPage();
                  if (made) actions.selectChapter(made, { scroll: true });
                }}
              >
                {t("Move to Loose Pages")}
              </button>
            </div>
          )}
          {menu && !pad && (
            <div className="popover-menu right" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  setEditingTitle(true);
                }}
              >
                {t("Rename")}
              </button>
              {cut ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    if (loose) actions.makePageChapter(id);
                    else actions.restoreChapter(id);
                  }}
                >
                  {loose ? t("Make a chapter") : t("Put back in the manuscript")}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      const added = actions.createChapter(id);
                      if (added) actions.selectChapter(added, { scroll: true });
                    }}
                  >
                    {t("New chapter after this")}
                  </button>
                  {prologue && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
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
                        setMenu(false);
                        actions.makeChapterPrologue(id);
                      }}
                    >
                      {t("Make this a prologue")}
                    </button>
                  )}
                  {(["opening", "snapshots", "versions", "split", "merge", "export"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        openChapterTool({ kind, id });
                      }}
                    >
                      {kind === "opening" ? t("Subtitle and epigraph") : kind === "snapshots" ? t("Snapshots") : kind === "versions" ? t("Versions") : kind === "split" ? t("Split into chapters") : kind === "merge" ? t("Merge chapters") : t("Export")}
                    </button>
                  ))}
                  <CopyForPosting chapterId={id} prose={prose} onDone={() => setMenu(false)} />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      actions.cutChapter(id);
                    }}
                  >
                    {t("Move to Cut Content")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      actions.loosenChapter(id);
                    }}
                  >
                    {t("Move to Scratchpad")}
                  </button>
                </>
              )}
              <button
                type="button"
                role="menuitem"
                className="danger-text"
                onClick={() => {
                  setMenu(false);
                  actions.deleteChapter(id);
                }}
              >
                {loose ? t("Delete page") : t("Delete chapter")}
              </button>
            </div>
          )}
        </span>}
        </div>
      </header>
      {!cut && <div className="chapter-headpiece after" aria-hidden="true" />}
      </div>
      <OpeningLines chapterId={id} subtitle={subtitle} epigraph={epigraph} />
      {open ? (
        <ChapterEditor
          key={showMarkdown ? `${id}:markdown` : id}
          chapterId={id}
          active={active}
          beside={beside}
          continuous={continuous}
          tools={tools}
          cut={cut}
          source={showMarkdown}
          prose={prose}
          beats={beats}
          findings={findings}
          marks={marks}
          markId={markId}
          spotlight={spotlight}
          current={current}
          onChange={(next) => actions.updateText(id, next)}
          onFocus={() => {
            writeBeside(beside ? id : null);
            actions.selectChapter(id);
          }}
        />
      ) : (
        <button
          type="button"
          className="prose-button"
          aria-label={t("Edit {title}", { title })}
          onClick={(event) => {
            // Keyboard "clicks" have no position: start at the top. A real click
            // puts the cursor right where it landed.
            const top = event.currentTarget.getBoundingClientRect().top;
            requestCaret(
              id,
              event.detail === 0 ? { kind: "start" } : { kind: "point", x: event.clientX, y: event.clientY, previewTop: top },
            );
            actions.selectChapter(id);
          }}
        >
          <ProsePreview prose={prose} source={showMarkdown} beats={beats} marks={marks} />
          <FootnoteList notes={notes} />
        </button>
      )}
      {!cut && <div className="chapter-tailpiece" aria-hidden="true" />}
    </section>
  );
});

/** Whether a chapter is on the screen or within one screen of it. One only scrolled past is not worth opening. */
function useNearScreen(section: { current: HTMLElement | null }, watching: boolean): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = section.current;
    if (!watching || !element) {
      setNear(false);
      return;
    }
    let timer = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setNear(entry.isIntersecting), entry.isIntersecting ? 120 : 1000);
      },
      { root: element.closest(".page-scroll"), rootMargin: "100% 0px" },
    );
    observer.observe(element);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [section, watching]);
  return near;
}

/** The chapters open on a continuous page, and the order they were typed in, so Ctrl+Z can go back across them. */
const openEditors = new Map<string, Editor>();
let typedIn: string[] = [];

/** The words selected in an open page, as Markdown. Empty when none are. */
export function selectedProse(id: string): string {
  const editor = openEditors.get(id);
  if (!editor || editor.isDestroyed || editor.state.selection.empty) return "";
  const { from, to } = editor.state.selection;
  const doc = editor.state.doc.cut(from, to).toJSON() as EditorDoc;
  return (isSource(editor.schema) ? docToSource(doc) : docToProse(doc)).trim();
}

/** Nothing is left to undo in this chapter: undo the last typing in another. False if there is none. */
function undoElsewhere(chapterId: string, go: (id: string) => void): boolean {
  while (typedIn.length) {
    const id = typedIn[typedIn.length - 1];
    const editor = id === chapterId ? null : openEditors.get(id);
    if (editor && !editor.isDestroyed && editor.can().undo()) {
      go(id);
      editor.chain().focus().undo().scrollIntoView().run();
      return true;
    }
    typedIn = typedIn.slice(0, -1);
  }
  return false;
}

/** Where a key takes the cursor out of its chapter, on a continuous page: the chapter to go to, and where in it. Null when it stays. */
function wayOut(view: EditorView, chapterId: string, event: KeyboardEvent): { id: string; at: Extract<CaretRequest, { kind: "edge" }> } | null {
  const { doc, selection } = view.state;
  if (event.shiftKey || event.altKey || !selection.empty) return null;
  const order = [...(view.dom.closest(".page-scroll")?.querySelectorAll(".chapter-block") ?? [])].map((block) => block.id.slice("chapter-".length));
  const here = order.indexOf(chapterId);
  const atStart = selection.from <= TextSelection.atStart(doc).from;
  const atEnd = selection.from >= TextSelection.atEnd(doc).from;
  const { left, top } = view.coordsAtPos(selection.head);
  const to = (id: string | undefined, side: "top" | "bottom", x?: number, y?: number) => (id && id !== chapterId ? { id, at: { kind: "edge" as const, side, x, y } } : null);
  if (event.ctrlKey || event.metaKey) {
    if (event.key === "Home" && atStart) return to(order[0], "top");
    if (event.key === "End" && atEnd) return to(order[order.length - 1], "bottom");
    return null;
  }
  switch (event.key) {
    case "ArrowRight":
      return atEnd ? to(order[here + 1], "top") : null;
    case "ArrowLeft":
      return atStart ? to(order[here - 1], "bottom") : null;
    case "ArrowDown":
      return selection.$head.index(0) === doc.childCount - 1 && view.endOfTextblock("down") ? to(order[here + 1], "top", left) : null;
    case "ArrowUp":
      return selection.$head.index(0) === 0 && view.endOfTextblock("up") ? to(order[here - 1], "bottom", left) : null;
    case "PageDown":
    case "PageUp": {
      const down = event.key === "PageDown";
      const scroller = view.dom.closest(".page-scroll");
      if (!scroller) return null;
      // Only when a screenful leads out of this chapter; inside it, the browser does it.
      const reach = scroller.clientHeight * 0.85;
      const box = view.dom.getBoundingClientRect();
      if (down ? top + reach <= box.bottom : top - reach >= box.top) return null;
      const next = order[here + (down ? 1 : -1)];
      if (!next) return null;
      scroller.scrollTop += down ? reach : -reach;
      const spot = document.elementFromPoint(left, top)?.closest(".chapter-block");
      return to(spot && spot.id !== `chapter-${chapterId}` ? spot.id.slice("chapter-".length) : next, down ? "top" : "bottom", left, spot ? top : undefined);
    }
    default:
      return null;
  }
}

function ChapterEditor({
  chapterId,
  active,
  beside,
  continuous,
  tools,
  cut,
  source,
  prose,
  beats,
  findings,
  marks,
  markId,
  spotlight,
  current,
  onChange,
  onFocus,
}: {
  chapterId: string;
  /** The chapter being written. On a continuous page others are open beside it. */
  active: boolean;
  /** In the side-by-side window. */
  beside: boolean;
  continuous: boolean;
  tools: HTMLElement | null;
  cut: boolean;
  /** Show Markdown is on. Fixed for as long as this editor lives. */
  source: boolean;
  prose: string;
  beats: Beat[];
  findings: Finding[];
  marks: ShownMark[];
  markId: string | null;
  spotlight: Spotlight;
  current: BookMatch | null;
  onChange: (prose: string) => void;
  onFocus: () => void;
}) {
  const actions = useStudioActions();
  const activeRef = useRef(active);
  activeRef.current = active;
  // Serializing the document on every keystroke is the expensive part of typing,
  // so it waits for a short pause and is flushed on blur or when the editor closes.
  const pending = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const editorRef = useRef<Editor | null>(null);
  /** The writer has put the cursor in this chapter since it opened. */
  const visited = useRef(false);
  const enterRun = useRef(0);
  const enterKeys = useRef<(event: KeyboardEvent) => boolean>(() => false);
  // Only what the editor opens with; parsing the chapter again on every render is wasted work.
  const [content] = useState(() => docFor(source, prose));
  const [editorProps] = useState(() => ({
    attributes: { class: source ? "writing-surface markdown-source" : "writing-surface", "aria-label": t("Chapter text") },
    handleKeyDown: (_view: unknown, event: KeyboardEvent) => enterKeys.current(event),
    // Asked after each key that changes or moves in the text, but not for clicks.
    handleScrollToSelection: (view: EditorView) => {
      if (!currentAppearance().typewriter) return false;
      centerCaret(view);
      return true;
    },
    handleDOMEvents: {
      mousedown: () => {
        enterRun.current = 0;
        return false;
      },
    },
  }));
  const placeholderTick = usePlaceholderTick();
  const handledPlaceholder = useRef(placeholderTick);
  const flush = () => {
    if (pending.current === null) return;
    window.clearTimeout(pending.current);
    pending.current = null;
    const editor = editorRef.current;
    if (editor && !editor.isDestroyed) onChangeRef.current(editorProse(editor));
  };
  const flushNow = () => {
    if (pending.current !== null) {
      window.clearTimeout(pending.current);
      pending.current = null;
    }
    const editor = editorRef.current;
    if (editor && !editor.isDestroyed) onChangeRef.current(editorProse(editor));
  };
  const editor = useEditor({
    extensions: source ? SOURCE_EXTENSIONS : EXTENSIONS,
    enableInputRules: TYPING_RULES,
    enablePasteRules: TYPING_RULES,
    content,
    // The cursor is placed on purpose (see the caret requests below), never at the end by default.
    autofocus: false,
    editorProps,
    onFocus: () => {
      visited.current = true;
      onFocus();
    },
    onBlur: flush,
    onUpdate: () => {
      if (typedIn[typedIn.length - 1] !== chapterId) typedIn = [...typedIn, chapterId].slice(-200);
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = window.setTimeout(flush, 300);
    },
  });
  editorRef.current = editor;
  const pickPictures = useRef<HTMLInputElement>(null);
  const cutSelection = () => {
    const live = editorRef.current;
    if (!live || live.isDestroyed) return;
    const { from, to } = live.state.selection;
    const spots = selectedSpots(live.state.doc, from, to);
    if (!spots) return;
    visited.current = true;
    actions.cutPassage(chapterId, ...spots);
  };
  /** Where the footnote whose card is open stands. */
  const [noteAt, setNoteAt] = useState<number | null>(null);
  const addFootnote = () => {
    const live = editorRef.current;
    if (!live || live.isDestroyed) return;
    visited.current = true;
    setNoteAt(insertFootnote(live));
  };
  /** The open thesaurus, and the word it is about. */
  const [lookup, setLookup] = useState<{ at: LookedUp | null } | null>(null);
  const openThesaurus = (from?: { from: number; to: number }) => {
    const live = editorRef.current;
    if (!live || live.isDestroyed) return;
    visited.current = true;
    if (from) live.commands.setTextSelection(from);
    const at = wordAt(live);
    if (at) live.commands.setTextSelection({ from: at.from, to: at.to });
    setLookup({ at });
  };
  enterKeys.current = (event) => {
    const open = editorRef.current;
    if (open && !open.isDestroyed && nameMenuKey(open.view, event)) return true;
    if (event.key === "F7" && event.shiftKey) {
      event.preventDefault();
      if (!event.repeat) openThesaurus();
      return true;
    }
    if (
      open &&
      !open.isDestroyed &&
      vimKey(open, event, {
        openFind: () => actions.openFind(),
        findAgain: (direction) => {
          flush();
          const place = caretPlace(open, chapterId);
          findAgain({ chapterId, block: place.block, at: place.from, direction });
        },
        chapter: (direction) => {
          const order = [...(open.view.dom.closest(".page-scroll")?.querySelectorAll(".chapter-block") ?? [])].map((block) => block.id.replace(/^chapter-/, ""));
          const next = order[order.indexOf(chapterId) + direction];
          if (next) actions.selectChapter(next, { scroll: true });
        },
        undo: () => {
          if (!actions.undoIfNewer()) open.commands.undo();
        },
        redo: () => {
          if (!open.commands.redo()) actions.redo();
        },
      })
    ) {
      enterRun.current = 0;
      return true;
    }
    if (continuous && open && !open.isDestroyed && !event.isComposing) {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z" && !open.can().undo() && undoElsewhere(chapterId, actions.selectChapter)) {
        event.preventDefault();
        return true;
      }
      const way = wayOut(open.view, chapterId, event);
      if (way) {
        event.preventDefault();
        enterRun.current = 0;
        flush();
        actions.selectChapter(way.id);
        requestCaret(way.id, way.at);
        return true;
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === "x") {
      event.preventDefault();
      if (!event.repeat) cutSelection();
      return true;
    }
    if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === "KeyF") {
      event.preventDefault();
      if (!event.repeat) addFootnote();
      return true;
    }
    if (event.key === "Enter" && !source && !event.isComposing && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && editorRef.current && enterSceneBreak(editorRef.current)) {
      enterRun.current = 0;
      return true;
    }
    if (!currentAppearance().enterFlow || event.isComposing) return false;
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
      enterRun.current = 0;
      return false;
    }
    // Each step is a press of its own: holding the key down must not run off making chapters.
    if (event.repeat) return true;
    const live = editorRef.current;
    if (!live || live.isDestroyed) return false;
    const { state, view } = live;
    const { $from, empty } = state.selection;
    // Enter in a chapter with nothing in it yet (one press too many) does nothing.
    if (state.doc.childCount === 1 && state.doc.content.size === 2) {
      enterRun.current = 0;
      return true;
    }
    const atLineStart = empty && $from.depth === 1 && $from.parentOffset === 0;
    if (enterRun.current === 0 || !atLineStart) {
      enterRun.current = 1;
      return false;
    }
    if (enterRun.current === 1) {
      enterRun.current = 2;
      // Put in above this line, so the cursor stays where it is.
      view.dispatch(state.tr.insert($from.before(1), source ? state.schema.nodes.paragraph.create(null, state.schema.text("---")) : state.schema.nodes.horizontalRule.create()).scrollIntoView());
      return true;
    }
    enterRun.current = 0;
    // Cut Content has no next chapter to go on to.
    if (cut) return false;
    if (pending.current !== null) window.clearTimeout(pending.current);
    pending.current = null;
    const { before, after } = splitDoc(editorDoc(live), $from.index(0));
    actions.splitChapter(chapterId, before, after);
    return true;
  };
  useEffect(() => lendTyping(() => flush()), []);
  useEffect(() => (beside ? () => writeBeside(null) : undefined), [beside]);
  useEffect(() => {
    if (!editor) return;
    openEditors.set(chapterId, editor);
    return () => {
      if (openEditors.get(chapterId) === editor) openEditors.delete(chapterId);
    };
  }, [editor, chapterId]);
  useEffect(() => {
    if (editor) setBeatGuides(editor, beats);
  }, [editor, beats]);
  // Worked out from the saved words, so they are drawn again when those have caught up with the typing.
  const markKey = marks.map((mark) => mark.id + mark.color).join("\n");
  const settledProse = marks.length ? prose : "";
  useEffect(() => {
    if (editor && pending.current === null) setRevisionMarks(editor, marks, markId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, markKey, markId, settledProse]);
  useEffect(() => {
    if (!editor || !markId) return;
    const frame = requestAnimationFrame(() => {
      const element = editor.isDestroyed ? null : [...editor.view.dom.querySelectorAll<HTMLElement>(".rev-current")][0];
      if (element) settleInto(element, "center");
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, markId]);
  /** Where a box or a poem was right-clicked. */
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [picked, setPicked] = useState<{ mark: ShownMark; rect: DOMRect } | null>(null);
  useEffect(() => {
    if (!editor || placeholderTick === 0 || placeholderTick === handledPlaceholder.current) return;
    handledPlaceholder.current = placeholderTick;
    if (!activeRef.current) return;
    if (!editor.isFocused && !visited.current) editor.commands.focus("end");
    editor.chain().focus().insertContent("[DERF]").run();
    flushNow();
    const place = caretPlace(editor, chapterId);
    const at = Math.max(0, place.from - 6);
    let id = "";
    actions.changeProject(
      (current) => {
        const added = addScratchNote(current, "", {
          pin: { chapterId, block: place.block, at, length: 6, quote: "[DERF]" },
        });
        id = added.id;
        return added.project;
      },
      { label: "placeholder" },
    );
    setNotesPanel({ open: true, tab: "notes", chosen: id, focusId: id });
    // Only the latest Ctrl+Shift+P should insert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeholderTick]);
  useEffect(() => {
    // Closing or hiding the window: hand over the last words typed before the
    // book is saved. Capture runs ahead of the save itself (state/studio.tsx).
    const onLeave = () => flush();
    document.addEventListener("visibilitychange", onLeave, true);
    window.addEventListener("beforeunload", onLeave, true);
    return () => {
      document.removeEventListener("visibilitychange", onLeave, true);
      window.removeEventListener("beforeunload", onLeave, true);
      flush();
    };
  }, []);

  // Line notes are pinned by the line and column Blue Pencil reported, not by
  // searching the whole chapter for their words (which lands on the wrong copy).
  const spots = useMemo(() => spotsFor(prose, findings), [prose, findings]);
  const spotsRef = useRef(spots);
  spotsRef.current = spots;
  const focusId = useRef<string | null>(null);
  const regex = useMemo(() => spotlightPattern(spotlight), [spotlight]);
  const pattern = regex ? `${regex.flags}/${regex.source}` : null;
  const patternRef = useRef(regex);
  patternRef.current = regex;
  const currentRef = useRef(current);
  currentRef.current = current;

  const paint = (instance: Editor) => {
    if (instance.isDestroyed) return;
    const live = patternRef.current;
    const hit = currentRef.current;
    instance.view.dispatch(
      instance.state.tr.setMeta(highlightKey, {
        notes: spotsRef.current,
        pattern: live ? { source: live.source, flags: live.flags } : null,
        focusId: focusId.current,
        current: hit ? { block: hit.block, at: hit.at, length: hit.length } : null,
      } satisfies HighlightMeta),
    );
  };

  useEffect(() => {
    if (!editor) return;
    paint(editor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, spots, pattern]);

  // The find bar moved to a hit in this chapter: draw it and bring it into view.
  useEffect(() => {
    if (!editor || !current) return;
    paint(editor);
    requestAnimationFrame(() => {
      const element = editor.isDestroyed ? null : (editor.view.dom.querySelector(".spotlight-current") as HTMLElement | null);
      if (element) settleInto(element, "center");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, current]);

  // Words show at the cursor while they are being said.
  useEffect(() => {
    if (!editor) return;
    let shown = "";
    const show = (live: string) => {
      if (editor.isDestroyed || live === shown) return;
      shown = live;
      if (live && !visited.current) {
        editor.commands.focus("end");
        visited.current = true;
      }
      editor.view.dispatch(editor.state.tr.setMeta(liveKey, live));
      const words = live && editor.view.dom.querySelector(".live-words");
      if (words) words.scrollIntoView({ block: "nearest" });
    };
    const stop = subscribeDictation(() => {
      if (dictationAim() !== chapterId) return show("");
      const live = liveWords("page");
      if (live === shown) return;
      // Taken away in the same frame that the finished words go in.
      if (live) show(live);
      else requestAnimationFrame(() => show(liveWords("page")));
    });
    return () => {
      stop();
      show("");
    };
  }, [editor, chapterId]);

  // Put the cursor where the writer asked to go.
  useEffect(() => {
    if (!editor) return;
    let flashTimer = 0;
    const stop = listenCaret(chapterId, (request: CaretRequest) => {
      if (request.kind === "resume") {
        // Once the page has taken the editor in, but still ahead of the next key.
        queueMicrotask(() => {
          if (!editor.isDestroyed) resumeWriting(editor, request);
        });
        return;
      }
      requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        if (request.kind === "dictate") {
          if (!visited.current) {
            // Nowhere chosen yet in this chapter: carry on from its end.
            editor.commands.focus("end");
            visited.current = true;
          }
          dictateInto(editor, request.text);
          return;
        }
        if (request.kind === "insert") {
          insertText(editor, request, visited.current);
          actions.notify(visited.current ? t("Added at your cursor") : t("Added to the end of the chapter"));
          return;
        }
        flashTimer = applyCaret(editor, request, spotsRef.current, (id) => {
          focusId.current = id;
          paint(editor);
        });
      });
    });
    return () => {
      stop();
      window.clearTimeout(flashTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, chapterId]);

  // Words replaced, cut, put back or undone from outside the page.
  useEffect(() => {
    if (!editor) return;
    return listenRewrite(chapterId, (next) => {
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = null;
      if (!editor.isDestroyed) showProse(editor, next);
    });
  }, [editor, chapterId]);

  // New notes are pinned at this chapter's cursor, once the last typed words are in the book.
  useEffect(() => {
    // Notes are pinned in chapters and loose pages, and read aloud there, but not on the scratchpad itself.
    if (!editor || !active || beside || chapterId === PAD) return;
    return lendCaret(() => {
      if (!visited.current || editor.isDestroyed) return null;
      flush();
      return caretPlace(editor, chapterId);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, chapterId, active]);

  // Dimming follows the setting at once, not from the next key.
  const { focusOn } = useAppearance();
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta("addToHistory", false));
  }, [editor, focusOn]);

  // Hovering a highlight explains it.
  const [tip, setTip] = useState<{ finding: Finding; rect: DOMRect; mark: HTMLElement; word: string } | null>(null);
  const hideTimer = useRef(0);
  const keepTip = () => window.clearTimeout(hideTimer.current);
  const dropTip = () => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setTip(null), 220);
  };
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  if (!editor) return null;
  return (
    <div
      className="editor-wrap"
      onClick={(event) => {
        const number = (event.target as HTMLElement).closest<HTMLElement>("sup.fn");
        if (number && editor.view.dom.contains(number)) {
          const at = editor.view.posAtDOM(number, 0);
          setNoteAt([at, at - 1].find((pos) => pos >= 0 && editor.state.doc.nodeAt(pos)?.type.name === "footnote") ?? null);
          return;
        }
        const element = (event.target as HTMLElement).closest<HTMLElement>(".rev-mark[data-mark]");
        const mark = element && marks.find((item) => item.id === element.dataset.mark);
        // Selecting words in a change is not asking about it.
        setPicked(mark && window.getSelection()?.isCollapsed !== false ? { mark, rect: element.getBoundingClientRect() } : null);
      }}
      onContextMenu={(event) => {
        if (source || !menuAt(editor, event)) return;
        event.preventDefault();
        setMenu({ x: event.clientX, y: event.clientY });
      }}
      onKeyDown={() => picked && setPicked(null)}
      onMouseOver={(event) => {
        const mark = (event.target as HTMLElement).closest<HTMLElement>(".finding-mark[data-note]");
        if (!mark) return;
        const finding = findings.find((item) => item.id === mark.dataset.note);
        if (!finding) return;
        keepTip();
        if (tip?.finding.id !== finding.id) setTip({ finding, rect: mark.getBoundingClientRect(), mark, word: mark.textContent?.trim() ?? "" });
      }}
      onMouseOut={(event) => {
        if ((event.target as HTMLElement).closest(".finding-mark[data-note]")) dropTip();
      }}
    >
      {continuous ? active && tools && createPortal(<EditorToolbar editor={editor} onCut={chapterId === PAD ? undefined : cutSelection} onFootnote={addFootnote} onThesaurus={() => openThesaurus()} onImage={() => pickPictures.current?.click()} />, tools) : <EditorToolbar editor={editor} onCut={chapterId === PAD ? undefined : cutSelection} onFootnote={addFootnote} onThesaurus={() => openThesaurus()} onImage={() => pickPictures.current?.click()} />}
      <EditorContent editor={editor} />
      <FootnoteSection editor={editor} />
      <NameMenuCard editor={editor} />
      <input
        ref={pickPictures}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          visited.current = true;
          if (files.length) void addPictures(editor.view, files);
        }}
      />
      {!source && createPortal(<PictureCard editor={editor} />, document.body)}
      {menu && createPortal(<PageMenu editor={editor} at={menu} onClose={() => setMenu(null)} />, document.body)}
      {lookup && createPortal(<ThesaurusCard editor={editor} at={lookup.at} onClose={() => setLookup(null)} />, document.body)}
      {noteAt !== null && createPortal(<FootnoteCard key={noteAt} editor={editor} pos={noteAt} onClose={() => setNoteAt(null)} />, document.body)}
      {picked && createPortal(<MarkCard chapterId={chapterId} mark={picked.mark} rect={picked.rect} onClose={() => setPicked(null)} />, document.body)}
      {tip &&
        createPortal(
          <NoteCard
            finding={tip.finding}
            rect={tip.rect}
            onEnter={keepTip}
            onLeave={dropTip}
            onShow={() => {
              setTip(null);
              actions.showNote(tip.finding);
            }}
            onDismiss={() => {
              setTip(null);
              actions.dismissNote(tip.finding);
            }}
            onFix={(fix) => {
              const { mark } = tip;
              setTip(null);
              if (!mark.isConnected) return;
              const from = editor.view.posAtDOM(mark, 0);
              const spot = spots.find((item) => item.id === tip.finding.id);
              const range = spot && rangeFor(editor.state.doc, spot);
              // Only the words the note is about, if they are still there.
              if (!range || from < range.from || from > range.to) return;
              editor.view.dispatch(editor.state.tr.insertText(source ? serializeInlines([{ text: fix }]) : fix, range.from, range.to));
              editor.view.focus();
            }}
            onSynonyms={
              !tip.finding.fixes?.length &&
              /^\p{L}[\p{L}'’-]*$/u.test(tip.word)
                ? () => {
                    const mark = tip.mark;
                    setTip(null);
                    if (!mark.isConnected) return;
                    const from = editor.view.posAtDOM(mark, 0);
                    openThesaurus({ from, to: from + tip.word.length });
                  }
                : undefined
            }
          />,
          document.body,
        )}
    </div>
  );
}

function NoteCard({
  finding,
  rect,
  onEnter,
  onLeave,
  onShow,
  onDismiss,
  onSynonyms,
  onFix,
}: {
  finding: Finding;
  rect: DOMRect;
  onEnter: () => void;
  onLeave: () => void;
  onShow: () => void;
  onDismiss: () => void;
  onSynonyms?: () => void;
  onFix: (fix: string) => void;
}) {
  const actions = useStudioActions();
  const { rule, fixes = [] } = finding;
  const word = finding.spot?.text ?? "";
  const below = rect.bottom + 180 < window.innerHeight;
  const left = Math.min(Math.max(12, rect.left), window.innerWidth - 332);
  return (
    <div
      className="note-card"
      role="dialog"
      aria-label={t("Line note")}
      style={{ left, ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }), ["--note" as string]: GROUP_COLORS[finding.group] }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <span className="note-kind">
        <span className="note-dot" aria-hidden="true" /> {GROUP_LABELS[finding.group]}
        {finding.label && finding.label.toLowerCase() !== finding.group && <span className="muted"> · {finding.label}</span>}
      </span>
      <strong>{finding.message}</strong>
      {explainNote(finding) && <span className="note-why">{explainNote(finding)}</span>}
      {fixes.length > 0 && (
        <span className="row note-fixes">
          {fixes.map((fix) => (
            <button key={fix} type="button" className="small" onClick={() => onFix(fix)}>
              {fix || t("Take it out")}
            </button>
          ))}
        </span>
      )}
      <span className="row">
        {finding.spelling && (
          <button type="button" className="ghost small" onClick={() => actions.changeProject((draft) => ({ ...draft, dictionary: [...(draft.dictionary ?? []).filter((item) => item !== word), word] }), { label: t("the dictionary") })}>
            {t("Add to dictionary")}
          </button>
        )}
        {rule?.id && !finding.spelling && (
          <button
            type="button"
            className="ghost small"
            title={rule.label}
            onClick={() => {
              const before = grammarNow().ignored;
              ignoreRule(rule);
              actions.notify(t("That rule is ignored from now on."), { action: { label: t("Undo"), run: () => setGrammar({ ignored: before }) } });
            }}
          >
            {t("Ignore this rule")}
          </button>
        )}
        {onSynonyms && (
          <button type="button" className="ghost small" onClick={onSynonyms}>
            {t("Synonyms")}
          </button>
        )}
        <button type="button" className="ghost small" onClick={onShow}>
          {t("See it in Line notes")}
        </button>
        <button type="button" className="ghost small" onClick={onDismiss}>
          {t("Dismiss")}
        </button>
      </span>
    </div>
  );
}

function ChapterTag({ chapterId, tag, tags }: { chapterId: string; tag?: ColorTag; tags: ColorTag[] }) {
  const actions = useStudioActions();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useDismiss(open, () => setOpen(false), wrap);
  const pick = (tagId: string | null) => {
    actions.changeProject((project) => setChapterColor(project, chapterId, tagId), { label: t("chapter tag") });
    setOpen(false);
  };
  return (
    <span className="popover-wrap" ref={wrap}>
      <button
        type="button"
        className={tag ? "tag-chip" : "tag-chip none"}
        style={tag ? { background: tag.hex } : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t("Change tag")}
        onClick={() => setOpen((value) => !value)}
      >
        {tag?.name ?? t("No tag")}
      </button>
      {open && (
        <div className="popover-menu tag-menu" role="menu">
          <button type="button" role="menuitem" className={!tag ? "on" : ""} onClick={() => pick(null)}>
            <span className="tag-dot" />
            {t("No tag")}
          </button>
          {tags.map((item) => (
            <button key={item.id} type="button" role="menuitem" className={item.id === tag?.id ? "on" : ""} onClick={() => pick(item.id)}>
              <span className="tag-dot" style={{ background: item.hex }} />
              {item.name}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

/** Names from the Story Bible that what is being typed may be the start of. */
function NameMenuCard({ editor }: { editor: Editor }) {
  const menu = useEditorState({ editor, selector: ({ editor: page }) => (page.isDestroyed ? null : nameMenuOf(page.state)) });
  const open = !!menu;
  useEffect(() => {
    if (!open) return;
    const close = () => !editor.isDestroyed && closeNameMenu(editor.view);
    window.addEventListener("resize", close);
    document.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open, editor]);
  if (!menu || menu.to > editor.state.doc.content.size) return null;
  const { left, bottom, top } = editor.view.coordsAtPos(menu.from);
  const tall = 12 + menu.options.length * 34;
  return createPortal(
    <div className="popover-menu name-menu" role="listbox" aria-label={t("Names")} style={{ left: Math.min(left, window.innerWidth - 240), top: bottom + 4 + tall < window.innerHeight ? bottom + 4 : top - 4 - tall }} onPointerDown={(event) => event.stopPropagation()}>
      {menu.options.map((option, index) => (
        <button key={option} type="button" role="option" aria-selected={index === menu.index} className={index === menu.index ? "on" : ""} onMouseDown={(event) => event.preventDefault()} onClick={() => takeName(editor.view, option)}>
          {option} {index === menu.index && <kbd>{menu.chosen ? t("Enter") : t("Tab")}</kbd>}
        </button>
      ))}
    </div>,
    document.body,
  );
}

/** What stands under the title, changed in its dialog. */
function OpeningLines({ chapterId, subtitle, epigraph }: { chapterId: string } & Pick<Chapter, "subtitle" | "epigraph">) {
  const { subtitle: under, quote, source } = openingOf({ subtitle, epigraph });
  if (!under && !quote.length) return null;
  return (
    <button type="button" className="chapter-opening" title={t("Change the subtitle and epigraph")} onClick={() => openChapterTool({ kind: "opening", id: chapterId })}>
      {under && <span className="opening-subtitle">{under}</span>}
      {quote.length > 0 && (
        <span className="opening-epigraph">
          <i>{quote.join("\n")}</i>
          {source && <span>{source}</span>}
        </span>
      )}
    </button>
  );
}

/** A paragraph of the preview with what the passes changed in it. Laid out just as the editor does, so a click lands on the same word. */
function revised(inlines: Inline[], marks: ShownMark[]) {
  if (!marks.length) return styled(inlines);
  const out = [];
  const edges = [...new Set(marks.flatMap((mark) => [mark.at, mark.at + mark.length]))].sort((left, right) => left - right);
  let at = 0;
  const gone = (from: number) => marks.filter((mark) => mark.at === from && mark.gone.length && mark.whole !== "gone").map((mark) => <Gone key={mark.id} mark={mark} />);
  for (const [index, inline] of inlines.entries()) {
    const end = at + inline.text.length;
    const cuts = [at, ...edges.filter((edge) => edge > at && edge < end), end];
    for (let part = 0; part < cuts.length - 1; part += 1) {
      const [from, to] = [cuts[part], cuts[part + 1]];
      out.push(...gone(from));
      const mark = marks.find((item) => item.length && item.at <= from && item.at + item.length >= to);
      const words = styled([{ ...inline, text: inline.text.slice(from - at, to - at) }]);
      out.push(mark ? <span key={`${index}:${from}`} className="rev-mark rev-new" style={{ "--pass": mark.color } as React.CSSProperties}>{words}</span> : <Fragment key={`${index}:${from}`}>{words}</Fragment>);
    }
    at = end;
  }
  out.push(...gone(at));
  return out;
}

const Gone = ({ mark }: { mark: ShownMark }) => <span className={mark.whole ? "rev-mark rev-gone rev-gone-block" : "rev-mark rev-gone"} style={{ "--pass": mark.color } as React.CSSProperties} data-gone={goneText(mark)} />;

function styled(inlines: Inline[]) {
  return inlines.map(({ text, bold, italic, underline, strike, note }, index) => {
    const inside = note === undefined ? null : readPicture(note);
    if (inside) return <PictureFigure key={index} picture={inside} inset />;
    if (note !== undefined) return <sup key={index} className="fn">{NOTE_MARK}</sup>;
    let inner: React.ReactNode = italic ? <em>{text}</em> : text;
    if (bold) inner = <strong>{inner}</strong>;
    if (underline) inner = <u>{inner}</u>;
    return <Fragment key={index}>{strike ? <s>{inner}</s> : inner}</Fragment>;
  });
}

const ProsePreview = memo(function ProsePreview({ prose, source, beats, marks = NO_MARKS }: { prose: string; source: boolean; beats: Beat[]; marks?: ShownMark[] }) {
  const blocks = useMemo(() => parseProse(prose), [prose]);
  const guides = useMemo(() => guideBeats(beats, prose), [beats, prose]);
  if (guides.length) return <GuidedPreview prose={prose} source={source} guides={guides} />;
  if (blocks.length === 0) return <p className="empty-prose">{t("Start writing.")}</p>;
  if (source) {
    return (
      <div className="prose-preview markdown-source">
        {sourceToDoc(prose).content.map((line, index) => (
          <p key={index}>{line.content?.[0].text}</p>
        ))}
      </div>
    );
  }
  return (
    <div className="prose-preview">
      {blocks.map((block, index) => {
        const here = marks.filter((mark) => mark.block === index);
        const went = here.filter((mark) => mark.whole === "gone").map((mark) => <Gone key={mark.id} mark={mark} />);
        const shown = (element: React.ReactNode) => (went.length ? <Fragment key={index}>{went}{element}</Fragment> : element);
        if (block.type === "scene") return shown(<p key={index} className={here.some((mark) => mark.whole === "new") ? `${sceneClass(blocks, index)} scene-mark rev-mark rev-new` : `${sceneClass(blocks, index)} scene-mark`} style={{ "--pass": here.at(-1)?.color } as React.CSSProperties} />);
        if (block.type === "picture") return shown(<PictureFigure key={index} picture={block} className={here.some((mark) => mark.whole === "new") ? "rev-mark rev-new" : ""} />);
        if (block.type === "cell") return shown(<ProseTable key={index} blocks={blocks} index={index}>{(cell, at) => revised(cell.inlines, marks.filter((mark) => mark.block === at))}</ProseTable>);
        if (block.type === "quote") return shown(<blockquote key={index}>{revised(block.inlines, here)}</blockquote>);
        if (isBox(block.type)) return shown(<p key={index} className={boxClassAt(blocks, index)}>{revised(block.inlines, here)}</p>);
        if (block.type === "verse") {
          return shown(
            <div key={index} className={verseClassAt(blocks, index)}>
              <p>{here.length ? revised(block.inlines, here) : styled(verseInlines(block.inlines))}</p>
            </div>,
          );
        }
        return shown(
          <p key={index} data-initial={index === 0 || (index === 1 && blocks[0].type === "picture") ? initialOf(inlinesText(block.inlines)) : undefined}>
            {revised(block.inlines, here)}
          </p>,
        );
      })}
      {marks.filter((mark) => mark.whole === "gone" && mark.block >= blocks.length).map((mark) => <Gone key={mark.id} mark={mark} />)}
    </div>
  );
});

function FindBar({
  spotlight,
  matches,
  pattern,
  order,
  chapterTitle,
  activeId,
  current,
  onCurrent,
}: {
  spotlight: NonNullable<Spotlight>;
  matches: BookMatch[];
  pattern: RegExp | null;
  order: string[];
  chapterTitle: (id: string) => string;
  activeId: string | null;
  current: BookMatch | null;
  onCurrent: (match: BookMatch | null) => void;
}) {
  const actions = useStudioActions();
  const inputRef = useRef<HTMLInputElement>(null);
  const matchesRef = useRef(matches);
  matchesRef.current = matches;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  const isFind = spotlight.origin === "find";
  const index = current ? matches.findIndex((match) => match.chapterId === current.chapterId && match.block === current.block && match.at === current.at) : -1;

  const goTo = (match: BookMatch | undefined) => {
    if (!match) {
      onCurrent(null);
      return;
    }
    if (match.chapterId !== activeRef.current) actions.selectChapter(match.chapterId);
    onCurrent(match);
  };

  const step = (direction: 1 | -1) => {
    const list = matchesRef.current;
    if (list.length === 0) return;
    const from = index >= 0 ? index : direction === 1 ? -1 : 0;
    goTo(list[(from + direction + list.length) % list.length]);
  };

  const { smartPunctuation: smart } = useAppearance();
  const [replacement, setReplacement] = useState("");
  const replaceRef = useRef<HTMLInputElement>(null);
  /** Set when the Replace button opens the second box, to put the typing cursor where it is wanted. */
  const focusReplace = useRef(false);
  useEffect(() => {
    if (!focusReplace.current) return;
    focusReplace.current = false;
    (spotlight.query ? replaceRef : inputRef).current?.focus();
  }, [spotlight.replace, spotlight.query]);
  const typed = () => (smart ? smarten(replacement) : replacement);
  /** Where the last replacement ended, to go on to the next hit once the words have changed. */
  const replacedTo = useRef<{ chapterId: string; block: number; at: number } | null>(null);
  const replaceOne = () => {
    const hit = index >= 0 ? matches[index] : null;
    if (!hit) {
      step(1);
      return;
    }
    const text = typed();
    replacedTo.current = { chapterId: hit.chapterId, block: hit.block, at: hit.at + text.length };
    actions.replaceMatches([hit], text, !spotlight.caseSensitive);
  };
  useEffect(() => {
    const done = replacedTo.current;
    if (!done) return;
    replacedTo.current = null;
    const from = order.indexOf(done.chapterId);
    const next = matches.find((match) => {
      const at = order.indexOf(match.chapterId) - from;
      return at > 0 || (at === 0 && (match.block > done.block || (match.block === done.block && match.at >= done.at)));
    });
    goTo(next ?? matches[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches]);

  // A new search, or "Show" from Insights: jump to the first hit at or after
  // the starting chapter (the chosen one, or the chapter being written).
  const patternKey = `${spotlight.origin}|${spotlight.query}|${spotlight.terms.join("\u0001")}|${spotlight.caseSensitive}|${spotlight.wholeWord}|${spotlight.serial}`;
  useEffect(() => {
    const list = matchesRef.current;
    const startId = spotlight.startChapterId ?? activeRef.current;
    const startIndex = startId ? order.indexOf(startId) : 0;
    const first = list.find((match) => order.indexOf(match.chapterId) >= startIndex) ?? list[0];
    goTo(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patternKey]);

  // Opening the bar (Ctrl+F again included) puts the typing cursor in the box.
  useEffect(() => {
    if (!isFind) return;
    // With a search already typed, replacing starts at what to replace it with.
    const field = spotlight.replace && spotlight.query ? replaceRef.current : inputRef.current;
    field?.focus();
    field?.select();
  }, [spotlight.serial, isFind]);

  const close = (keepPlace: boolean) => {
    actions.setSpotlight(null);
    onCurrent(null);
    if (keepPlace && current) requestCaret(current.chapterId, { kind: "match", block: current.block, at: current.at, length: current.length });
  };

  const where = current ? chapterTitle(current.chapterId) : "";
  const status =
    matches.length === 0
      ? isFind && !spotlight.query.trim()
        ? t("Type to search the whole book")
        : t("No matches")
      : t("{x} of {x2}{x3}", { x: index >= 0 ? index + 1 : 0, x2: matches.length >= MAX_MATCHES ? `${MAX_MATCHES}+` : matches.length, x3: where ? ` · ${where}` : "" });

  return (
    <div className={isFind ? "spotlight-bar find-bar" : "spotlight-bar"} role="search">
      {isFind ? (
        <label className="find-field">
          <SearchIcon size={16} />
          <input
            ref={inputRef}
            type="search"
            aria-label={t("Find in book")}
            placeholder={t("Find in book")}
            value={spotlight.query}
            onChange={(event) => actions.updateFind({ query: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                step(event.shiftKey ? -1 : 1);
              } else if (event.key === "Escape") {
                event.preventDefault();
                close(true);
              }
            }}
          />
        </label>
      ) : (
        <>
          <span className="spotlight-swatch" aria-hidden="true" />
          <span className="spotlight-label">
            {t("Highlighting")}{" "}<strong>{spotlight.label}</strong>
          </span>
        </>
      )}
      {isFind && (
        <div className="segmented find-options" role="group" aria-label={t("Search options")}>
          <button type="button" className={spotlight.caseSensitive ? "on" : ""} aria-pressed={spotlight.caseSensitive} title={t("Match case")} onClick={() => actions.updateFind({ caseSensitive: !spotlight.caseSensitive })}>
            {t("Aa")}
          </button>
          <button type="button" className={spotlight.wholeWord ? "on" : ""} aria-pressed={spotlight.wholeWord} title={t("Whole words only")} onClick={() => actions.updateFind({ wholeWord: !spotlight.wholeWord })}>
            {t("Whole word")}
          </button>
        </div>
      )}
      {isFind && (
        <button
          type="button"
          className={spotlight.replace ? "small replace-toggle on" : "small replace-toggle"}
          aria-expanded={spotlight.replace}
          title={spotlight.replace ? t("Hide replace") : t("Find and replace (Ctrl+H)")}
          onClick={() => {
            if (!spotlight.replace) focusReplace.current = true;
            actions.updateFind({ replace: !spotlight.replace });
          }}
        >
          {t("Replace")}
        </button>
      )}
      <span className="find-status" aria-live="polite">
        {status}
      </span>
      <div className="find-steps">
        <button type="button" className="icon-button" aria-label={t("Previous match (Shift+Enter)")} title={t("Previous (Shift+Enter)")} disabled={matches.length === 0} onClick={() => step(-1)}>
          <ChevronDownIcon size={16} style={{ transform: "rotate(180deg)" }} />
        </button>
        <button type="button" className="icon-button" aria-label={t("Next match (Enter)")} title={t("Next (Enter)")} disabled={matches.length === 0} onClick={() => step(1)}>
          <ChevronDownIcon size={16} />
        </button>
      </div>
      {!isFind && (
        <button
          type="button"
          className="ghost small"
          onClick={() => {
            const back = spotlight.returnTo;
            if (back?.entryId) requestEntry(back.entryId);
            actions.setView(back?.view ?? "analysis");
          }}
        >
          {tx("Back to {label}", { label: spotlight.returnTo?.label ?? t("Insights") })}
        </button>
      )}
      <button type="button" className="icon-button" aria-label={isFind ? t("Close search (Esc)") : t("Stop highlighting")} onClick={() => close(true)}>
        <CloseIcon size={14} />
      </button>
      {isFind && spotlight.replace && (
        <div className="replace-row">
          <label className="find-field">
            <input
              ref={replaceRef}
              type="text"
              aria-label={t("Replace with")}
              placeholder={t("Replace with")}
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  replaceOne();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  close(true);
                }
              }}
            />
          </label>
          <button type="button" className="small" disabled={matches.length === 0} title={t("Replace this one and go to the next (Enter)")} onClick={replaceOne}>
            {t("Replace one")}
          </button>
          <button
            type="button"
            className="small"
            disabled={matches.length === 0 || !pattern}
            title={t("Replace every match in the manuscript")}
            onClick={() => {
              if (pattern) actions.replaceAll(pattern, typed(), !spotlight.caseSensitive);
            }}
          >
            {t("Replace all")}
          </button>
        </div>
      )}
    </div>
  );
}

/** Pin each note to its block and approximate offset using Blue Pencil's line and column. */
function spotsFor(prose: string, findings: Finding[]): NoteSpot[] {
  if (findings.length === 0) return [];
  const lines = lineBlocks(prose);
  const spots: NoteSpot[] = [];
  for (const finding of findings) {
    if (finding.spot) {
      const { block, at, text } = finding.spot;
      spots.push({ id: finding.id, color: GROUP_COLORS[finding.group], block, at, needle: text, excerpt: "", exact: true });
      continue;
    }
    const place = lines[finding.line - 1];
    if (!place) continue;
    const column = finding.column - 1;
    // In a table, the cell it is in, or the last one before it.
    const cell = Math.max(0, (place.cells?.filter(({ from }) => column >= from).length ?? 0) - 1);
    spots.push({
      id: finding.id,
      color: GROUP_COLORS[finding.group],
      block: place.block + cell,
      at: Math.max(0, place.cells ? column - place.cells[cell].from : place.offset + column),
      needle: highlightNeedle(finding),
      excerpt: finding.excerpt.trim(),
    });
  }
  return spots;
}

/** Where the cursor is, counted the way notes are pinned. */
function caretPlace(editor: Editor, chapterId: string) {
  const { doc, selection } = editor.state;
  const blocks = docBlocks(doc);
  const texts = blocks.map((_, index) => blockText(doc, index, blocks)!.text.replaceAll("\n", " "));
  // On an empty line: the words before it.
  const block = Math.max(0, blocks.filter(({ pos }) => pos <= selection.from).length - 1);
  const { top } = editor.view.coordsAtPos(selection.from);
  const end = texts[block]?.length ?? 0;
  const here = blocks[block];
  const inside = here && selection.from > here.pos && selection.from < here.pos + here.node.nodeSize;
  if (!inside) return { chapterId, texts, block, from: end, to: end, top };
  const words = blockText(doc, block, blocks)!;
  return { chapterId, texts, block, from: offsetIn(words, selection.from), to: offsetIn(words, selection.to), top };
}

type TextRange = { from: number; to: number };

/** The occurrence of `needle` in the note's block that sits closest to where Blue Pencil said it was. */
function rangeFor(doc: PmNode, spot: NoteSpot, blocks?: DocBlock[]): TextRange | null {
  const block = blockText(doc, spot.block, blocks);
  if (!block || !block.text) return null;
  const lower = block.text.toLowerCase();
  const nearest = (needle: string) => {
    if (!needle) return -1;
    const target = needle.toLowerCase();
    let best = -1;
    for (let at = lower.indexOf(target); at >= 0; at = lower.indexOf(target, at + 1)) {
      if (best < 0 || Math.abs(at - spot.at) < Math.abs(best - spot.at)) best = at;
    }
    return best;
  };
  for (const needle of [spot.needle, spot.excerpt]) {
    const at = nearest(needle);
    if (at >= 0) return { from: block.posAt(at), to: block.posAt(at + needle.length) };
  }
  return null;
}

/**
 * Glide an element into place. Chapters that swap between editor and preview,
 * and off-screen chapters still at their placeholder heights, move the layout
 * while the page scrolls, so the target is measured again on every frame and
 * the glide bends toward where it is now. It eases into its stop, and keeps
 * following for a moment after, instead of snapping to a corrected spot.
 */
function settleInto(element: HTMLElement, block: "start" | "center") {
  const scroller = element.closest<HTMLElement>(".page-scroll");
  if (!scroller) {
    element.scrollIntoView({ block, behavior: "smooth" });
    return;
  }
  glides.get(scroller)?.();
  const padding = parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
  /** Where the scroller should be for the element to sit in place, as the layout is now. */
  const goal = () => {
    const box = element.getBoundingClientRect();
    const frame = scroller.getBoundingClientRect();
    const offset = box.top - frame.top + scroller.scrollTop;
    const want = block === "start" ? offset - padding : offset + box.height / 2 - scroller.clientHeight / 2;
    return Math.max(0, Math.min(want, scroller.scrollHeight - scroller.clientHeight));
  };
  const from = scroller.scrollTop;
  const distance = Math.abs(goal() - from);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Longer trips take a little longer, but never drag on.
  const duration = calm ? 0 : Math.min(900, 280 + Math.sqrt(distance) * 9);
  /** After arriving, keep following late layout changes, gently, for this long. */
  const FOLLOW = 700;
  const began = performance.now();
  let frame = 0;
  let last = began;
  let frames = 0;
  // A window that is not on screen draws no frames: go straight there instead of not at all.
  const stalled = window.setTimeout(() => {
    if (frames > 0) return;
    scroller.scrollTop = goal();
    stop();
  }, 200);
  const stop = () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(stalled);
    scroller.removeEventListener("wheel", stop);
    scroller.removeEventListener("pointerdown", stop);
    scroller.removeEventListener("keydown", stop);
    glides.delete(scroller);
  };
  const step = (now: number) => {
    frames += 1;
    const elapsed = now - began;
    const target = goal();
    if (elapsed < duration) {
      // Ease out: quick to leave, soft to land. The path is drawn toward the target as it stands now.
      const t = elapsed / duration;
      const eased = 1 - Math.pow(1 - t, 3);
      scroller.scrollTop = from + (target - from) * eased;
    } else {
      // Close what gap is left a share at a time, so a chapter that loads late is a drift, not a jolt.
      const gap = target - scroller.scrollTop;
      const share = 1 - Math.pow(0.001, Math.min(64, now - last) / 1000 * 6);
      scroller.scrollTop = Math.abs(gap) < 0.5 ? target : scroller.scrollTop + gap * share;
    }
    last = now;
    if (elapsed < duration + FOLLOW) frame = requestAnimationFrame(step);
    else stop();
  };
  // The writer taking over the scroll ends the glide at once.
  scroller.addEventListener("wheel", stop, { passive: true });
  scroller.addEventListener("pointerdown", stop);
  scroller.addEventListener("keydown", stop);
  glides.set(scroller, stop);
  frame = requestAnimationFrame(step);
}

/** The glide running in each scroller, so a new one replaces it instead of fighting it. */
const glides = new WeakMap<HTMLElement, () => void>();

/** How far down the page the next line lands when writing moves on to a new chapter. */
const RESUME_AT = 0.4;

/** Puts the cursor at the start of a block at once, so the next key typed lands there. */
function resumeWriting(editor: Editor, { block, prose }: Extract<CaretRequest, { kind: "resume" }>): void {
  const { view } = editor;
  if (prose !== undefined) showProse(editor, prose);
  const { doc } = view.state;
  const at = docBlocks(doc)[block];
  const spot = at ? TextSelection.near(doc.resolve(at.pos), 1) : block === 0 ? TextSelection.atStart(doc) : TextSelection.atEnd(doc);
  view.dispatch(view.state.tr.setSelection(spot));
  view.focus();
  if (currentAppearance().typewriter) {
    centerCaret(view);
    return;
  }
  const scroller = view.dom.closest(".page-scroll");
  if (!scroller) return;
  // Not animated: the writer is already typing.
  const page = scroller.getBoundingClientRect();
  const { top } = view.coordsAtPos(view.state.selection.from);
  const wanted = page.top + page.height * RESUME_AT;
  if (top > wanted || top < page.top) scroller.scrollTop += top - wanted;
}

/**
 * Words just dictated, typed in at the cursor: a space where they would touch
 * the word before, curly quotes when smart punctuation is on, and a new
 * paragraph wherever the writer said "new paragraph".
 */
function dictateInto(editor: Editor, spoken: string): void {
  const { smartPunctuation: smart } = currentAppearance();
  spoken.split(/\n\n+/).forEach((part, index) => {
    const chain = editor.chain().focus();
    if (index > 0) chain.splitBlock();
    chain.run();
    if (!part.trim()) return;
    const { $from } = editor.state.selection;
    const before = $from.parent.textBetween(0, $from.parentOffset, " ", " ");
    const joined = joinSpoken(before, part);
    let added = before.trim() && joined.startsWith(before) ? joined.slice(before.length) : part.trimStart();
    if (smart) added = smarten(before + added).slice(smarten(before).length);
    if (added) editor.chain().focus().insertContent({ type: "text", text: added }).scrollIntoView().run();
  });
}

/** Put a note in the chapter, at the cursor or after the last line. */
function insertText(editor: Editor, { text, markdown }: Extract<CaretRequest, { kind: "insert" }>, atCursor: boolean): void {
  const { smartPunctuation: smart, markdownMode } = currentAppearance();
  const words = smart && !markdown ? smarten(text) : text;
  const lines = words.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const content =
    markdown || markdownMode || isSource(editor.schema)
      ? docFor(isSource(editor.schema), lines.join("\n\n")).content
      : lines.map((line): EditorNode => ({ type: "paragraph", content: [{ type: "text", text: line }] }));
  const { doc, selection } = editor.state;
  const last = doc.lastChild;
  if (!atCursor) {
    // An empty last paragraph (a new chapter) is filled rather than skipped.
    const end = doc.content.size;
    const spare = last?.type.name === "paragraph" && last.content.size === 0;
    editor.chain().insertContentAt(spare ? { from: end - last.nodeSize, to: end } : end, content).focus("end").scrollIntoView().run();
    return;
  }
  const only = content.length === 1 && content[0].type === "paragraph" ? content[0].content : null;
  if (!only) {
    editor.chain().insertContentAt({ from: selection.from, to: selection.to }, content).focus().scrollIntoView().run();
    return;
  }
  // A single paragraph flows into the sentence around it, with spaces where words would touch.
  const before = selection.$from.parent.textBetween(0, selection.$from.parentOffset).slice(-1);
  const after = selection.$to.parent.textBetween(selection.$to.parentOffset, selection.$to.parent.content.size).slice(0, 1);
  const space = { type: "text", text: " " };
  const inline = [...(/\S/.test(before) ? [space] : []), ...only, ...(/[\p{L}\p{N}"\u201c]/u.test(after) ? [space] : [])];
  editor.chain().insertContentAt({ from: selection.from, to: selection.to }, inline).focus().scrollIntoView().run();
}

/** Move the cursor as asked. Returns a timer id for the note flash, if any. */
function applyCaret(editor: Editor, request: Exclude<CaretRequest, { kind: "insert" | "resume" | "dictate" }>, spots: NoteSpot[], flash: (id: string | null) => void): number {
  const view = editor.view;
  const section = view.dom.closest(".chapter-block") as HTMLElement | null;
  const focusAt = (pos: number) => {
    const safe = Math.max(1, Math.min(pos, view.state.doc.content.size - 1));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, safe)));
    view.focus();
  };

  if (request.kind === "edge") {
    const { doc } = view.state;
    const edge = (request.side === "top" ? TextSelection.atStart(doc) : TextSelection.atEnd(doc)).from;
    let pos = edge;
    if (request.x !== undefined) {
      const line = view.coordsAtPos(edge);
      const box = view.dom.getBoundingClientRect();
      const y = request.y !== undefined ? Math.min(Math.max(request.y, box.top + 2), box.bottom - 2) : (line.top + line.bottom) / 2;
      pos = view.posAtCoords({ left: Math.min(Math.max(request.x, box.left + 1), box.right - 1), top: y })?.pos ?? edge;
    }
    view.dispatch(view.state.tr.setSelection(TextSelection.near(doc.resolve(Math.min(pos, doc.content.size)), request.side === "top" ? 1 : -1)).scrollIntoView());
    view.focus();
    return 0;
  }

  if (request.kind === "start") {
    // A new chapter is still being named in the sidebar.
    if (!document.activeElement?.matches(".chapter-rename")) focusAt(1);
    if (section) settleInto(section, "start");
    return 0;
  }

  if (request.kind === "point") {
    // The editor replaced the preview; scroll by however much the text moved so
    // the spot that was clicked is still under the pointer, then put the cursor there.
    const scroller = view.dom.closest(".page-scroll");
    const shift = view.dom.getBoundingClientRect().top - request.previewTop;
    if (scroller && Math.abs(shift) > 1) scroller.scrollTop += shift;
    const hit = view.posAtCoords({ left: request.x, top: request.y });
    focusAt(hit ? hit.pos : 1);
    return 0;
  }

  if (request.kind === "place") {
    const { doc } = view.state;
    const block = blockText(doc, request.pin.block) ?? blockText(doc, 0);
    const pos = block ? block.posAt(locateQuote(block.text, request.pin)) : 1;
    focusAt(pos);
    const { node } = view.domAtPos(view.state.selection.from);
    const element = node instanceof HTMLElement ? node : node.parentElement;
    if (element) settleInto(element, "center");
    return 0;
  }

  if (request.kind === "match") {
    // Closing the find bar: leave the cursor on the hit, selected, so typing replaces it.
    const block = blockText(view.state.doc, request.block);
    if (!block) return 0;
    const from = block.posAt(request.at);
    const to = block.posAt(request.at + request.length);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, currentAppearance().vimKeys && vimMode() !== "writing" ? from : Math.max(from, to))).scrollIntoView());
    view.focus();
    return 0;
  }

  const spot = spots.find((item) => item.id === request.finding.id);
  const range = spot ? rangeFor(view.state.doc, spot) : null;
  const block = spot ? blockText(view.state.doc, spot.block) : null;
  const pos = range?.from ?? (block ? block.start + 1 : 1);
  focusAt(pos);
  flash(request.finding.id);
  requestAnimationFrame(() => {
    const target = view.dom.querySelector(".finding-focus") ?? (view.domAtPos(pos).node as HTMLElement | null);
    const element = target instanceof HTMLElement ? target : target?.parentElement;
    if (element) settleInto(element, "center");
  });
  return window.setTimeout(() => flash(null), 2600);
}

function decorationsFor(doc: PmNode, meta: HighlightMeta): DecorationSet {
  const decorations: Decoration[] = [];
  const blocks = docBlocks(doc);
  // One note inside another has its own words to itself, and the longer one the rest: the page can only tell one note for each word.
  const notes = meta.notes.flatMap((spot) => {
    const range = rangeFor(doc, spot, blocks);
    return range && range.from < range.to ? [{ spot, ...range }] : [];
  });
  const size = (note: TextRange) => note.to - note.from;
  const taken: TextRange[] = [];
  for (const { spot, from, to } of notes.sort((a, b) => size(a) - size(b) || Number(!a.spot.exact) - Number(!b.spot.exact))) {
    const inside = taken.filter((range) => range.from < to && range.to > from).sort((a, b) => a.from - b.from);
    const attributes = {
      class: spot.id === meta.focusId ? "finding-mark finding-focus" : "finding-mark",
      style: `--note: ${spot.color}`,
      "data-note": spot.id,
    };
    let at = from;
    for (const range of [...inside, { from: to, to }]) {
      if (range.from > at) decorations.push(Decoration.inline(at, range.from, attributes));
      at = Math.max(at, range.to);
    }
    taken.push({ from, to });
  }
  if (meta.pattern) {
    const pattern = new RegExp(meta.pattern.source, meta.pattern.flags.includes("g") ? meta.pattern.flags : `${meta.pattern.flags}g`);
    const current = meta.current;
    for (let index = 0; index < blocks.length; index += 1) {
      const block = blockText(doc, index, blocks);
      if (!block) continue;
      for (const match of block.text.matchAll(pattern)) {
        if (!match[0]) continue;
        const at = match.index ?? 0;
        const isCurrent = current !== null && current.block === index && current.at === at;
        decorations.push(
          Decoration.inline(block.posAt(at), block.posAt(at + match[0].length), { class: isCurrent ? "spotlight-mark spotlight-current" : "spotlight-mark" }),
        );
      }
    }
  }
  try {
    return DecorationSet.create(doc, decorations);
  } catch {
    return DecorationSet.empty;
  }
}

/** A chapter that is not open, with its shown beats in the scenes still waiting for words. */
function GuidedPreview({ prose, source, guides }: { prose: string; source: boolean; guides: { beat: Beat; scene: number }[] }) {
  // The chapter's own words, scene by scene, so each guide lands in its scene.
  const scenes: string[] = [""];
  for (const line of prose.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    if (isSceneMarker(line)) scenes.push("");
    else scenes[scenes.length - 1] += `${line}\n\n`;
  }
  const last = Math.max(scenes.length - 1, ...guides.map((guide) => guide.scene));
  const parts = [];
  for (let scene = 0; scene <= last; scene += 1) {
    if (scene > 0) parts.push(source ? <p key={`b${scene}`}>---</p> : <p key={`b${scene}`} className="scene scene-mark" />);
    const words = scenes[scene]?.trim();
    const guide = guides.find((item) => item.scene === scene);
    if (words) parts.push(<ProsePreview key={`s${scene}`} prose={words} source={source} beats={NO_BEATS} />);
    else if (guide) parts.push(<p key={`g${scene}`} className="beat-guide beat-guide-text">{guide.beat.text}</p>);
  }
  return <div className="prose-preview">{parts}</div>;
}

const NO_BEATS: Beat[] = [];
