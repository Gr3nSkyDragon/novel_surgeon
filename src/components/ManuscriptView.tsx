import { BookPageView } from "./BookPageView";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { highlightNeedle } from "../analysis/normalize";
import { GROUP_COLORS, GROUP_LABELS, explainNote, type Finding } from "../analysis/types";
import { docToProse, lineBlocks, parseProse, proseToDoc, serializeInlines, serializeProse, type EditorDoc, type Inline, type ProseBlock } from "../model/markdown";
import { locateQuote } from "../model/notePins";
import { initialOf } from "../model/pageStyle";
import { isCut, manuscriptOrder, setChapterColor } from "../model/project";
import type { ColorTag } from "../model/types";
import { cachedWordCount } from "../model/wordcache";
import { currentAppearance } from "../state/appearance";
import { listenCaret, requestCaret, type CaretRequest } from "../state/caret";
import { requestPlaceholder, usePlaceholderTick } from "../state/placeholder";
import { setNotesPanel } from "../state/notesPanel";
import { addScratchNote } from "../model/scratch";
import { lendCaret } from "../state/notePlaces";
import { spotlightPattern, useStudio, useStudioActions, type Spotlight } from "../state/studio";
import { ChevronDownIcon, CloseIcon, FlagIcon, MoreIcon, PlusIcon, SearchIcon } from "./Icons";
import { NotePins, pinnedNotes } from "./NotePins";
import { useDismiss } from "./useDismiss";

/** A line note pinned to a spot in the chapter: its block, and roughly how far into it. */
type NoteSpot = { id: string; color: string; block: number; at: number; needle: string; excerpt: string };
/** One search or spotlight hit: a block of a chapter and a span of its plain text. */
export type BookMatch = { chapterId: string; block: number; at: number; length: number };

type HighlightMeta = {
  notes: NoteSpot[];
  pattern: { source: string; flags: string } | null;
  focusId: string | null;
  /** The hit the find bar is on, drawn stronger than the rest. */
  current: { block: number; at: number; length: number } | null;
};

const MAX_MATCHES = 5000;

/** Every hit of a pattern in the book, in reading order, measured on the same plain text the editor holds. */
function bookMatches(order: string[], texts: Record<string, string>, pattern: RegExp | null): BookMatch[] {
  if (!pattern) return [];
  const matches: BookMatch[] = [];
  for (const chapterId of order) {
    const blocks = parseProse(texts[chapterId] ?? "");
    for (let block = 0; block < blocks.length; block += 1) {
      const item = blocks[block];
      if (item.type === "scene") continue;
      const text = item.inlines.map((inline) => inline.text).join("");
      pattern.lastIndex = 0;
      for (const match of text.matchAll(pattern)) {
        if (!match[0]) continue;
        matches.push({ chapterId, block, at: match.index ?? 0, length: match[0].length });
        if (matches.length >= MAX_MATCHES) return matches;
      }
    }
  }
  return matches;
}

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
            const first = state.doc.firstChild;
            if (!first || first.type.name !== "paragraph") return null;
            const letter = initialOf(first.textContent);
            return letter ? DecorationSet.create(state.doc, [Decoration.node(0, first.nodeSize, { "data-initial": letter })]) : null;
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

export function ManuscriptView() {
  const studio = useStudio();
  const project = studio.project;
  const order = useMemo(() => (project ? manuscriptOrder(project) : []), [project]);
  // A chapter from Cut Content opens on a page of its own, apart from the manuscript.
  const cutId = project && studio.activeChapterId && isCut(project, studio.activeChapterId) ? studio.activeChapterId : null;
  const shown = useMemo(() => (cutId ? [cutId] : order), [cutId, order]);
  const activeFindings = useMemo(
    () => studio.findings.filter((finding) => finding.chapterId === studio.activeChapterId && studio.groups[finding.group]),
    [studio.findings, studio.activeChapterId, studio.groups],
  );
  const chapterById = useMemo(() => new Map(project?.chapters.map((chapter) => [chapter.id, chapter]) ?? []), [project]);
  const tagById = useMemo(() => new Map(project?.colorTags.map((tag) => [tag.id, tag]) ?? []), [project]);
  const pattern = useMemo(() => spotlightPattern(studio.spotlight), [studio.spotlight]);
  const matches = useMemo(() => bookMatches(order, studio.texts, pattern), [order, studio.texts, pattern]);
  const [current, setCurrent] = useState<BookMatch | null>(null);
  const pins = useMemo(() => pinnedNotes(project?.scratch), [project?.scratch]);
  if (!project) return null;
  if (studio.bookPage) {
    return (
      <div className="page-scroll">
        <BookPageView key={studio.bookPage} kind={studio.bookPage} backTo={cutId ? (order[0] ?? null) : (studio.activeChapterId ?? order[0] ?? null)} />
      </div>
    );
  }
  return (
    <div className="page-scroll">
      {studio.spotlight && (
        <FindBar
          spotlight={studio.spotlight}
          matches={matches}
          order={order}
          chapterTitle={(id) => chapterById.get(id)?.title ?? ""}
          activeId={studio.activeChapterId}
          current={current}
          onCurrent={setCurrent}
        />
      )}
      {cutId && (
        <div className="cut-banner" role="note">
          <div>
            <strong>Cut Content</strong>
            <span className="muted">Not part of the book.</span>
          </div>
          <button type="button" className="ghost small" onClick={() => studio.restoreChapter(cutId)}>
            Put back in the manuscript
          </button>
          <button type="button" className="ghost small" onClick={() => studio.selectChapter(order[0] ?? cutId, { scroll: true })} disabled={order.length === 0}>
            Back to the manuscript
          </button>
        </div>
      )}
      <article className={cutId ? "paper cut-paper" : "paper"}>
        {shown.map((id, index) => {
          const chapter = chapterById.get(id);
          if (!chapter) return null;
          return (
            <ChapterBlock
              key={id}
              id={id}
              index={index}
              cut={!!cutId}
              title={chapter.title}
              tag={chapter.colorTagId ? tagById.get(chapter.colorTagId) : undefined}
              tags={project.colorTags}
              prose={studio.texts[id] ?? ""}
              active={studio.activeChapterId === id}
              findings={studio.activeChapterId === id ? activeFindings : EMPTY}
              spotlight={studio.activeChapterId === id ? studio.spotlight : null}
              current={studio.spotlight && current?.chapterId === id ? current : null}
            />
          );
        })}
        <NotePins notes={pins} />
        {!cutId && <AddChapterButton afterId={order[order.length - 1]} />}
      </article>
    </div>
  );
}

const EMPTY: Finding[] = [];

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
      <PlusIcon size={16} /> Add a chapter
    </button>
  );
}

const ChapterBlock = memo(function ChapterBlock({
  id,
  index,
  cut,
  title,
  tag,
  tags,
  prose,
  active,
  findings,
  spotlight,
  current,
}: {
  id: string;
  index: number;
  cut: boolean;
  title: string;
  tag?: ColorTag;
  tags: ColorTag[];
  prose: string;
  active: boolean;
  findings: Finding[];
  spotlight: Spotlight;
  current: BookMatch | null;
}) {
  const actions = useStudioActions();
  const [editingTitle, setEditingTitle] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);
  useDismiss(menu, () => setMenu(false), menuRef);
  const words = cachedWordCount(prose);
  return (
    <section id={`chapter-${id}`} className={active ? "chapter-block active" : "chapter-block"}>
      {!cut && <div className="chapter-headpiece" aria-hidden="true" />}
      <header className="chapter-head">
        <span className="chapter-number" title={cut ? "Cut Content" : undefined}>{cut ? "✂" : index + 1}</span>
        {editingTitle ? (
          <input
            className="chapter-title-input"
            aria-label="Chapter title"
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
        ) : (
          <h2 title="Click to rename">
            <button type="button" className="title-button" onClick={() => setEditingTitle(true)}>
              {title || "Untitled chapter"}
            </button>
          </h2>
        )}
        <ChapterTag chapterId={id} tag={tag} tags={tags} />
        <span className="chapter-meta">{words.toLocaleString()} words</span>
        <span className="popover-wrap" ref={menuRef}>
          <button
            type="button"
            className="icon-button paper-icon"
            aria-label={`More for ${title}`}
            aria-expanded={menu}
            onClick={() => setMenu((open) => !open)}
          >
            <MoreIcon size={16} />
          </button>
          {menu && (
            <div className="popover-menu right" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  setEditingTitle(true);
                }}
              >
                Rename
              </button>
              {cut ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    actions.restoreChapter(id);
                  }}
                >
                  Put back in the manuscript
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
                    New chapter after this
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      actions.cutChapter(id);
                    }}
                  >
                    Move to Cut Content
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
                Delete chapter
              </button>
            </div>
          )}
        </span>
      </header>
      {active ? (
        <ChapterEditor
          key={id}
          chapterId={id}
          prose={prose}
          findings={findings}
          spotlight={spotlight}
          current={current}
          onChange={(next) => actions.updateText(id, next)}
          onFocus={() => actions.selectChapter(id)}
        />
      ) : (
        <button
          type="button"
          className="prose-button"
          aria-label={`Edit ${title}`}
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
          <ProsePreview prose={prose} />
        </button>
      )}
      {!cut && <div className="chapter-tailpiece" aria-hidden="true" />}
    </section>
  );
});

function ChapterEditor({
  chapterId,
  prose,
  findings,
  spotlight,
  current,
  onChange,
  onFocus,
}: {
  chapterId: string;
  prose: string;
  findings: Finding[];
  spotlight: Spotlight;
  current: BookMatch | null;
  onChange: (prose: string) => void;
  onFocus: () => void;
}) {
  const actions = useStudioActions();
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
  const placeholderTick = usePlaceholderTick();
  const handledPlaceholder = useRef(placeholderTick);
  const flush = () => {
    if (pending.current === null) return;
    window.clearTimeout(pending.current);
    pending.current = null;
    const editor = editorRef.current;
    if (editor && !editor.isDestroyed) onChangeRef.current(docToProse(editor.getJSON() as EditorDoc));
  };
  const flushNow = () => {
    if (pending.current !== null) {
      window.clearTimeout(pending.current);
      pending.current = null;
    }
    const editor = editorRef.current;
    if (editor && !editor.isDestroyed) onChangeRef.current(docToProse(editor.getJSON() as EditorDoc));
  };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        bulletList: false,
        orderedList: false,
        code: false,
        codeBlock: false,
        strike: false,
      }),
      highlights,
    ],
    content: proseToDoc(prose),
    // The cursor is placed on purpose (see the caret requests below), never at the end by default.
    autofocus: false,
    editorProps: {
      attributes: { class: "writing-surface", spellcheck: "true", "aria-label": "Chapter text" },
      handleKeyDown: (_view, event) => enterKeys.current(event),
    },
    onFocus: () => {
      visited.current = true;
      onFocus();
    },
    onBlur: flush,
    onUpdate: () => {
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = window.setTimeout(flush, 300);
    },
  });
  editorRef.current = editor;
  enterKeys.current = (event) => {
    if (!currentAppearance().enterFlow) return false;
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
      enterRun.current = 0;
      return false;
    }
    const currentEditor = editorRef.current;
    if (!currentEditor || currentEditor.isDestroyed) return false;
    const { empty, $from } = currentEditor.state.selection;
    if (!empty) {
      enterRun.current = 0;
      return false;
    }
    const emptyPara = $from.parent.type.name === "paragraph" && $from.parent.content.size === 0;
    if (enterRun.current >= 2 && emptyPara) {
      enterRun.current = 0;
      flushNow();
      const prose = docToProse(currentEditor.getJSON() as EditorDoc);
      const place = caretPlace(currentEditor, chapterId);
      const split = splitProseAt(prose, place.block, place.from);
      const before = split.before.replace(/\n\n---$/, "").trim();
      actions.splitChapter(chapterId, before, split.after);
      return true;
    }
    if (enterRun.current >= 1 && emptyPara) {
      enterRun.current = 2;
      currentEditor.chain().focus().setHorizontalRule().run();
      return true;
    }
    enterRun.current = 1;
    return false;
  };
  useEffect(() => {
    if (!editor || placeholderTick === 0 || placeholderTick === handledPlaceholder.current) return;
    handledPlaceholder.current = placeholderTick;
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
    setNotesPanel({ open: true, chosen: id, focusId: id });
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

  // Put the cursor where the writer asked to go.
  useEffect(() => {
    if (!editor) return;
    let flashTimer = 0;
    const stop = listenCaret(chapterId, (request: CaretRequest) => {
      requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        if (request.kind === "insert") {
          insertText(editor, request.text, visited.current);
          actions.notify(visited.current ? "Added at your cursor" : "Added to the end of the chapter");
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

  // New notes are pinned at this chapter's cursor, once the last typed words are in the book.
  useEffect(() => {
    if (!editor) return;
    return lendCaret(() => {
      if (!visited.current || editor.isDestroyed) return null;
      flush();
      return caretPlace(editor, chapterId);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, chapterId]);

  // Hovering a highlight explains it.
  const [tip, setTip] = useState<{ finding: Finding; rect: DOMRect } | null>(null);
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
      onMouseOver={(event) => {
        const mark = (event.target as HTMLElement).closest<HTMLElement>(".finding-mark[data-note]");
        if (!mark) return;
        const finding = findings.find((item) => item.id === mark.dataset.note);
        if (!finding) return;
        keepTip();
        if (tip?.finding.id !== finding.id) setTip({ finding, rect: mark.getBoundingClientRect() });
      }}
      onMouseOut={(event) => {
        if ((event.target as HTMLElement).closest(".finding-mark[data-note]")) dropTip();
      }}
    >
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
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
}: {
  finding: Finding;
  rect: DOMRect;
  onEnter: () => void;
  onLeave: () => void;
  onShow: () => void;
  onDismiss: () => void;
}) {
  const below = rect.bottom + 180 < window.innerHeight;
  const left = Math.min(Math.max(12, rect.left), window.innerWidth - 332);
  return (
    <div
      className="note-card"
      role="dialog"
      aria-label="Line note"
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
      <span className="row">
        <button type="button" className="ghost small" onClick={onShow}>
          See it in Line notes
        </button>
        <button type="button" className="ghost small" onClick={onDismiss}>
          Dismiss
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
    actions.changeProject((project) => setChapterColor(project, chapterId, tagId), { label: "chapter tag" });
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
        title="Change tag"
        onClick={() => setOpen((value) => !value)}
      >
        {tag?.name ?? "No tag"}
      </button>
      {open && (
        <div className="popover-menu tag-menu" role="menu">
          <button type="button" role="menuitem" className={!tag ? "on" : ""} onClick={() => pick(null)}>
            <span className="tag-dot" />
            No tag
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

function EditorToolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({ bold: current.isActive("bold"), italic: current.isActive("italic") }),
  });
  return (
    <div className="editor-toolbar" role="toolbar" aria-label="Formatting">
      <button
        type="button"
        className={state.bold ? "toolbar-mark on" : "toolbar-mark"}
        aria-pressed={state.bold}
        title="Bold (Ctrl+B)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <strong>B</strong>
      </button>
      <button
        type="button"
        className={state.italic ? "toolbar-mark on" : "toolbar-mark"}
        aria-pressed={state.italic}
        title="Italic (Ctrl+I)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <em>I</em>
      </button>
      <button
        type="button"
        className="toolbar-icon"
        aria-label="Insert a scene break"
        title="Insert a scene break"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      >
        ⁂
      </button>
      <button
        type="button"
        className="toolbar-icon"
        aria-label="Insert a [DERF] placeholder"
        title="Insert a [DERF] placeholder (Ctrl+Shift+P)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          editor.commands.focus();
          requestPlaceholder();
        }}
      >
        <FlagIcon size={16} />
      </button>
    </div>
  );
}

const ProsePreview = memo(function ProsePreview({ prose }: { prose: string }) {
  const blocks = useMemo(() => parseProse(prose), [prose]);
  if (blocks.length === 0) return <p className="empty-prose">Start writing.</p>;
  return (
    <div className="prose-preview">
      {blocks.map((block, index) => {
        if (block.type === "scene") return <p key={index} className="scene scene-mark" />;
        if (block.type === "quote") return <blockquote key={index}>{serializeInlines(block.inlines)}</blockquote>;
        const text = serializeInlines(block.inlines);
        return (
          <p key={index} data-initial={index === 0 ? initialOf(text) : undefined}>
            {text}
          </p>
        );
      })}
    </div>
  );
});

function FindBar({
  spotlight,
  matches,
  order,
  chapterTitle,
  activeId,
  current,
  onCurrent,
}: {
  spotlight: NonNullable<Spotlight>;
  matches: BookMatch[];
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
    inputRef.current?.focus();
    inputRef.current?.select();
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
        ? "Type to search the whole book"
        : "No matches"
      : `${index >= 0 ? index + 1 : 0} of ${matches.length >= MAX_MATCHES ? `${MAX_MATCHES}+` : matches.length}${where ? ` · ${where}` : ""}`;

  return (
    <div className={isFind ? "spotlight-bar find-bar" : "spotlight-bar"} role="search">
      {isFind ? (
        <label className="find-field">
          <SearchIcon size={16} />
          <input
            ref={inputRef}
            type="search"
            aria-label="Find in book"
            placeholder="Find in book"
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
            Highlighting <strong>{spotlight.label}</strong>
          </span>
        </>
      )}
      {isFind && (
        <div className="segmented find-options" role="group" aria-label="Search options">
          <button type="button" className={spotlight.caseSensitive ? "on" : ""} aria-pressed={spotlight.caseSensitive} title="Match case" onClick={() => actions.updateFind({ caseSensitive: !spotlight.caseSensitive })}>
            Aa
          </button>
          <button type="button" className={spotlight.wholeWord ? "on" : ""} aria-pressed={spotlight.wholeWord} title="Whole words only" onClick={() => actions.updateFind({ wholeWord: !spotlight.wholeWord })}>
            Whole word
          </button>
        </div>
      )}
      <span className="find-status" aria-live="polite">
        {status}
      </span>
      <div className="find-steps">
        <button type="button" className="icon-button" aria-label="Previous match (Shift+Enter)" title="Previous (Shift+Enter)" disabled={matches.length === 0} onClick={() => step(-1)}>
          <ChevronDownIcon size={16} style={{ transform: "rotate(180deg)" }} />
        </button>
        <button type="button" className="icon-button" aria-label="Next match (Enter)" title="Next (Enter)" disabled={matches.length === 0} onClick={() => step(1)}>
          <ChevronDownIcon size={16} />
        </button>
      </div>
      {!isFind && (
        <button type="button" className="ghost small" onClick={() => actions.setView("analysis")}>
          Back to Insights
        </button>
      )}
      <button type="button" className="icon-button" aria-label={isFind ? "Close search (Esc)" : "Stop highlighting"} onClick={() => close(true)}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

/** Pin each note to its block and approximate offset using Blue Pencil's line and column. */
function spotsFor(prose: string, findings: Finding[]): NoteSpot[] {
  if (findings.length === 0) return [];
  const lines = lineBlocks(prose);
  const spots: NoteSpot[] = [];
  for (const finding of findings) {
    const place = lines[finding.line - 1];
    if (!place) continue;
    spots.push({
      id: finding.id,
      color: GROUP_COLORS[finding.group],
      block: place.block,
      at: Math.max(0, place.offset + finding.column - 1),
      needle: highlightNeedle(finding),
      excerpt: finding.excerpt.trim(),
    });
  }
  return spots;
}

/** Which of the editor's blocks are saved (empty paragraphs are not), so block numbers match the saved text. */
function savedBlocks(doc: PmNode): number[] {
  const saved: number[] = [];
  doc.forEach((node, _offset, index) => {
    if (node.type.name === "horizontalRule" || node.textContent.trim()) saved.push(index);
  });
  return saved;
}

/** Where the cursor is, counted the way notes are pinned. */
function splitProseAt(prose: string, block: number, at: number): { before: string; after: string } {
  const blocks = parseProse(prose);
  if (blocks.length === 0) return { before: "", after: "" };
  const index = Math.max(0, Math.min(block, blocks.length - 1));
  const current = blocks[index];
  if (current.type === "scene") {
    return { before: serializeProse(blocks.slice(0, index + 1)), after: serializeProse(blocks.slice(index + 1)) };
  }
  const [left, right] = splitInlines(current.inlines, at);
  const beforeBlocks: ProseBlock[] = [...blocks.slice(0, index)];
  if (left.length) beforeBlocks.push({ ...current, inlines: left });
  const afterBlocks: ProseBlock[] = [];
  if (right.length) afterBlocks.push({ ...current, inlines: right });
  afterBlocks.push(...blocks.slice(index + 1));
  return { before: serializeProse(beforeBlocks), after: serializeProse(afterBlocks) };
}

function splitInlines(inlines: Inline[], at: number): [Inline[], Inline[]] {
  const left: Inline[] = [];
  const right: Inline[] = [];
  let seen = 0;
  for (const inline of inlines) {
    const next = seen + inline.text.length;
    if (next <= at) left.push(inline);
    else if (seen >= at) right.push(inline);
    else {
      const cut = at - seen;
      if (cut > 0) left.push({ ...inline, text: inline.text.slice(0, cut) });
      if (cut < inline.text.length) right.push({ ...inline, text: inline.text.slice(cut) });
    }
    seen = next;
  }
  return [left, right];
}

function caretPlace(editor: Editor, chapterId: string) {
  const { doc, selection } = editor.state;
  const saved = savedBlocks(doc);
  const texts = saved.map((index) => (blockText(doc, index)?.text ?? "").replaceAll("\n", " "));
  const child = selection.$from.index(0);
  // On an empty line: the words before it.
  const block = Math.max(0, saved.filter((index) => index <= child).length - 1);
  const { top } = editor.view.coordsAtPos(selection.from);
  const end = texts[block]?.length ?? 0;
  const node = saved[block] === child ? blockText(doc, child) : null;
  if (!node) return { chapterId, texts, block, from: end, to: end, top };
  const offset = (pos: number) => {
    let at = 0;
    while (at < end && node.posAt(at) < pos) at += 1;
    return at;
  };
  return { chapterId, texts, block, from: offset(selection.from), to: offset(selection.to), top };
}

type TextRange = { from: number; to: number };

/** Text of one top-level block, with a way back from text offsets to document positions. */
function blockText(doc: PmNode, index: number): { text: string; start: number; posAt: (offset: number) => number } | null {
  if (index < 0 || index >= doc.childCount) return null;
  let start = 0;
  for (let i = 0; i < index; i += 1) start += doc.child(i).nodeSize;
  const node = doc.child(index);
  const pieces: { from: number; text: string }[] = [];
  node.descendants((child, pos) => {
    if (child.isText && child.text) pieces.push({ from: start + 1 + pos, text: child.text });
    else if (child.type.name === "hardBreak") pieces.push({ from: start + 1 + pos, text: "\n" });
  });
  const text = pieces.map((piece) => piece.text).join("");
  const posAt = (offset: number) => {
    let cursor = 0;
    for (const piece of pieces) {
      if (offset <= cursor + piece.text.length) return piece.from + (offset - cursor);
      cursor += piece.text.length;
    }
    const last = pieces[pieces.length - 1];
    return last ? last.from + last.text.length : start + 1;
  };
  return { text, start, posAt };
}

/** The occurrence of `needle` in the note's block that sits closest to where Blue Pencil said it was. */
function rangeFor(doc: PmNode, spot: NoteSpot): TextRange | null {
  const block = blockText(doc, spot.block);
  if (!block || !block.text) return null;
  const lower = block.text.toLowerCase();
  const nearest = (needle: string) => {
    if (needle.length < 2) return -1;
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
 * Smooth-scroll an element into place, then correct the landing once the
 * scroll settles. Chapters that swap between editor and preview, and
 * off-screen chapters measured by placeholder heights, move the layout during
 * the animation, so the first target is often a little off.
 */
function settleInto(element: HTMLElement, block: ScrollLogicalPosition) {
  const scroller = element.closest(".page-scroll");
  element.scrollIntoView({ block, behavior: "smooth" });
  if (!scroller) return;
  let userMoved = false;
  const onUser = () => (userMoved = true);
  const settle = () => {
    window.clearTimeout(fallback);
    scroller.removeEventListener("scrollend", settle);
    scroller.removeEventListener("wheel", onUser);
    scroller.removeEventListener("pointerdown", onUser);
    if (!userMoved) element.scrollIntoView({ block, behavior: "instant" });
  };
  scroller.addEventListener("wheel", onUser, { passive: true });
  scroller.addEventListener("pointerdown", onUser);
  scroller.addEventListener("scrollend", settle);
  // If nothing needed to scroll there is no scrollend; settle anyway.
  const fallback = window.setTimeout(settle, 1200);
}

/** Move the cursor as asked. Returns a timer id for the note flash, if any. */
/** Put a note in the chapter, at the cursor or after the last line. */
function insertText(editor: Editor, text: string, atCursor: boolean): void {
  const content = proseToDoc(text.replace(/\n+/g, "\n\n")).content ?? [];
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

function applyCaret(editor: Editor, request: Exclude<CaretRequest, { kind: "insert" }>, spots: NoteSpot[], flash: (id: string | null) => void): number {
  const view = editor.view;
  const section = view.dom.closest(".chapter-block") as HTMLElement | null;
  const focusAt = (pos: number) => {
    const safe = Math.max(1, Math.min(pos, view.state.doc.content.size - 1));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, safe)));
    view.focus();
  };

  if (request.kind === "start") {
    focusAt(1);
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
    const block = blockText(doc, savedBlocks(doc)[request.pin.block] ?? 0);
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
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, Math.max(from, to))));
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
  for (const spot of meta.notes) {
    const range = rangeFor(doc, spot);
    if (!range || range.from >= range.to) continue;
    const focused = spot.id === meta.focusId;
    decorations.push(
      Decoration.inline(range.from, range.to, {
        class: focused ? "finding-mark finding-focus" : "finding-mark",
        style: `--note: ${spot.color}`,
        "data-note": spot.id,
      }),
    );
  }
  if (meta.pattern) {
    const pattern = new RegExp(meta.pattern.source, meta.pattern.flags.includes("g") ? meta.pattern.flags : `${meta.pattern.flags}g`);
    const current = meta.current;
    for (let index = 0; index < doc.childCount; index += 1) {
      const block = blockText(doc, index);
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
