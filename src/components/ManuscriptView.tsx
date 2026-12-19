import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { highlightNeedle } from "../analysis/normalize";
import type { Finding } from "../analysis/types";
import { docToProse, parseProse, proseToDoc, serializeInlines, type EditorDoc } from "../model/markdown";
import { manuscriptOrder } from "../model/project";
import type { ColorTag } from "../model/types";
import { cachedWordCount } from "../model/wordcache";
import { termPattern, useStudio, useStudioActions, type Spotlight } from "../state/studio";
import { CloseIcon, MoreIcon, PlusIcon } from "./Icons";

type HighlightMeta = { excerpts: string[]; pattern: string | null };

const highlightKey = new PluginKey<DecorationSet>("highlights");

const highlights = Extension.create({
  name: "highlights",
  addProseMirrorPlugins() {
    return [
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
  const activeFindings = useMemo(
    () => studio.findings.filter((finding) => finding.chapterId === studio.activeChapterId && studio.groups[finding.group]),
    [studio.findings, studio.activeChapterId, studio.groups],
  );
  const chapterById = useMemo(() => new Map(project?.chapters.map((chapter) => [chapter.id, chapter]) ?? []), [project]);
  const tagById = useMemo(() => new Map(project?.colorTags.map((tag) => [tag.id, tag]) ?? []), [project]);
  if (!project) return null;
  return (
    <div className="page-scroll">
      {studio.spotlight && <SpotlightBar spotlight={studio.spotlight} order={order} texts={studio.texts} activeId={studio.activeChapterId} />}
      <article className="paper">
        {order.map((id, index) => {
          const chapter = chapterById.get(id);
          if (!chapter) return null;
          return (
            <ChapterBlock
              key={id}
              id={id}
              index={index}
              title={chapter.title}
              tag={chapter.colorTagId ? tagById.get(chapter.colorTagId) : undefined}
              prose={studio.texts[id] ?? ""}
              active={studio.activeChapterId === id}
              findings={studio.activeChapterId === id ? activeFindings : EMPTY}
              spotlight={studio.activeChapterId === id ? studio.spotlight : null}
            />
          );
        })}
        <AddChapterButton afterId={order[order.length - 1]} />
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
  title,
  tag,
  prose,
  active,
  findings,
  spotlight,
}: {
  id: string;
  index: number;
  title: string;
  tag?: ColorTag;
  prose: string;
  active: boolean;
  findings: Finding[];
  spotlight: Spotlight;
}) {
  const actions = useStudioActions();
  const [editingTitle, setEditingTitle] = useState(false);
  const [menu, setMenu] = useState(false);
  const words = cachedWordCount(prose);
  return (
    <section id={`chapter-${id}`} className={active ? "chapter-block active" : "chapter-block"}>
      <header className="chapter-head">
        <span className="chapter-number">{index + 1}</span>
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
        {tag && <span className="tag-chip" style={{ background: tag.hex }}>{tag.name}</span>}
        <span className="chapter-meta">{words.toLocaleString()} words</span>
        <span className="popover-wrap">
          <button
            type="button"
            className="icon-button paper-icon"
            aria-label={`More for ${title}`}
            onClick={() => setMenu((open) => !open)}
            onBlur={() => window.setTimeout(() => setMenu(false), 150)}
          >
            <MoreIcon size={16} />
          </button>
          {menu && (
            <div className="popover-menu right" role="menu">
              <button type="button" role="menuitem" onClick={() => setEditingTitle(true)}>
                Rename
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const added = actions.createChapter(id);
                  if (added) actions.selectChapter(added, { scroll: true });
                }}
              >
                New chapter after this
              </button>
              <button type="button" role="menuitem" className="danger-text" onClick={() => actions.deleteChapter(id)}>
                Delete chapter
              </button>
            </div>
          )}
        </span>
      </header>
      {active ? (
        <ChapterEditor
          key={id}
          prose={prose}
          findings={findings}
          spotlight={spotlight}
          onChange={(next) => actions.updateText(id, next)}
          onFocus={() => actions.selectChapter(id)}
        />
      ) : (
        <button type="button" className="prose-button" onClick={() => actions.selectChapter(id)} aria-label={`Edit ${title}`}>
          <ProsePreview prose={prose} />
        </button>
      )}
    </section>
  );
});

function ChapterEditor({
  prose,
  findings,
  spotlight,
  onChange,
  onFocus,
}: {
  prose: string;
  findings: Finding[];
  spotlight: Spotlight;
  onChange: (prose: string) => void;
  onFocus: () => void;
}) {
  // Serializing the document on every keystroke is the expensive part of typing,
  // so it waits for a short pause and is flushed on blur or when the editor closes.
  const pending = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const editorRef = useRef<Editor | null>(null);
  const flush = () => {
    if (pending.current === null) return;
    window.clearTimeout(pending.current);
    pending.current = null;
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
    autofocus: "end",
    editorProps: { attributes: { class: "writing-surface", spellcheck: "true", "aria-label": "Chapter text" } },
    onFocus,
    onBlur: flush,
    onUpdate: () => {
      if (pending.current !== null) window.clearTimeout(pending.current);
      pending.current = window.setTimeout(flush, 300);
    },
  });
  editorRef.current = editor;
  useEffect(() => () => flush(), []);

  const pattern = useMemo(() => (spotlight ? termPattern(spotlight.terms)?.source ?? null : null), [spotlight]);
  useEffect(() => {
    if (!editor) return;
    const excerpts = findings.map((finding) => highlightNeedle(finding)).filter((excerpt) => excerpt.length > 1);
    editor.view.dispatch(editor.state.tr.setMeta(highlightKey, { excerpts, pattern } satisfies HighlightMeta));
    if (pattern) {
      requestAnimationFrame(() => editor.view.dom.querySelector(".spotlight-mark")?.scrollIntoView({ block: "center", behavior: "smooth" }));
    }
  }, [editor, findings, pattern]);
  if (!editor) return null;
  return (
    <div className="editor-wrap">
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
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
        className={state.bold ? "on" : ""}
        aria-pressed={state.bold}
        title="Bold (Ctrl+B)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <strong>B</strong>
      </button>
      <button
        type="button"
        className={state.italic ? "on" : ""}
        aria-pressed={state.italic}
        title="Italic (Ctrl+I)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <em>I</em>
      </button>
      <button
        type="button"
        title="Insert a scene break"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      >
        ⁂ Scene break
      </button>
    </div>
  );
}

const ProsePreview = memo(function ProsePreview({ prose }: { prose: string }) {
  const blocks = useMemo(() => parseProse(prose), [prose]);
  if (blocks.length === 0) return <p className="empty-prose">Click here to start writing this chapter.</p>;
  return (
    <div className="prose-preview">
      {blocks.map((block, index) => {
        if (block.type === "scene") return <p key={index} className="scene">⁂</p>;
        if (block.type === "quote") return <blockquote key={index}>{serializeInlines(block.inlines)}</blockquote>;
        return <p key={index}>{serializeInlines(block.inlines)}</p>;
      })}
    </div>
  );
});

function SpotlightBar({
  spotlight,
  order,
  texts,
  activeId,
}: {
  spotlight: NonNullable<Spotlight>;
  order: string[];
  texts: Record<string, string>;
  activeId: string | null;
}) {
  const actions = useStudioActions();
  const counts = useMemo(() => {
    const pattern = termPattern(spotlight.terms);
    return order.map((id) => (pattern ? (texts[id] ?? "").match(pattern)?.length ?? 0 : 0));
  }, [spotlight, order, texts]);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const here = activeId ? counts[order.indexOf(activeId)] ?? 0 : 0;
  const nextIndex = (() => {
    const start = activeId ? order.indexOf(activeId) : -1;
    for (let step = 1; step <= order.length; step += 1) {
      const index = (start + step) % order.length;
      if (counts[index] > 0) return index;
    }
    return -1;
  })();
  return (
    <div className="spotlight-bar" role="status">
      <span className="spotlight-swatch" aria-hidden="true" />
      <span>
        Highlighting <strong>{spotlight.label}</strong>: {here} in this chapter, {total} in the book
      </span>
      {nextIndex >= 0 && order[nextIndex] !== activeId && (
        <button type="button" className="ghost small" onClick={() => actions.selectChapter(order[nextIndex], { scroll: true })}>
          Next chapter with it
        </button>
      )}
      <button type="button" className="ghost small" onClick={() => actions.setView("analysis")}>
        Back to Insights
      </button>
      <button type="button" className="icon-button" aria-label="Stop highlighting" onClick={() => actions.setSpotlight(null)}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

type DocLike = { descendants: (callback: (node: { isText: boolean; text?: string }, pos: number) => void) => void };

function decorationsFor(doc: DocLike, meta: HighlightMeta): DecorationSet {
  const pieces: { from: number; text: string }[] = [];
  doc.descendants((node, pos) => {
    if (node.isText && node.text) pieces.push({ from: pos, text: node.text });
  });
  const full = pieces.map((piece) => piece.text).join("");
  const ranges: { at: number; end: number; className: string }[] = [];
  for (const excerpt of meta.excerpts) {
    const at = full.indexOf(excerpt);
    if (at >= 0) ranges.push({ at, end: at + excerpt.length, className: "finding-mark" });
  }
  if (meta.pattern) {
    const pattern = new RegExp(meta.pattern, "giu");
    for (const match of full.matchAll(pattern)) {
      const at = match.index ?? 0;
      ranges.push({ at, end: at + match[0].length, className: "spotlight-mark" });
    }
  }
  const decorations: Decoration[] = [];
  for (const range of ranges) {
    let cursor = 0;
    for (const piece of pieces) {
      const pieceEnd = cursor + piece.text.length;
      const start = Math.max(range.at, cursor);
      const stop = Math.min(range.end, pieceEnd);
      if (start < stop) {
        decorations.push(Decoration.inline(piece.from + (start - cursor), piece.from + (stop - cursor), { class: range.className }));
      }
      cursor = pieceEnd;
      if (cursor >= range.end) break;
    }
  }
  decorations.sort((left, right) => left.from - right.from);
  const kept: Decoration[] = [];
  let lastEnd = -1;
  for (const decoration of decorations) {
    if (decoration.from < lastEnd) continue;
    kept.push(decoration);
    lastEnd = decoration.to;
  }
  try {
    return DecorationSet.create(doc as never, kept);
  } catch {
    return DecorationSet.empty;
  }
}
