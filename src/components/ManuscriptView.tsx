import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useState } from "react";
import { ContextMenu } from "./ContextMenu";
import { highlightNeedle } from "../analysis/normalize";
import type { Finding } from "../analysis/types";
import { docToProse, parseProse, proseToDoc, serializeInlines, wordCount, type EditorDoc } from "../model/markdown";
import { manuscriptOrder } from "../model/project";
import { useStudio } from "../state/studio";

const findingKey = new PluginKey<DecorationSet>("findings");

const findingHighlight = Extension.create({
  name: "findingHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: findingKey,
        state: {
          init: () => DecorationSet.empty,
          apply(transaction, old) {
            const excerpts = transaction.getMeta(findingKey) as string[] | undefined;
            if (!excerpts) return old.map(transaction.mapping, transaction.doc);
            return decorationsFor(transaction.doc, excerpts);
          },
        },
        props: {
          decorations(state) {
            return findingKey.getState(state) ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

export function ManuscriptView() {
  const studio = useStudio();
  const project = studio.project;
  if (!project) return null;
  const order = manuscriptOrder(project);
  const [menu, setMenu] = useState<{ x: number; y: number; chapterId: string; title: string } | null>(null);
  const activeFindings = studio.findings.filter(
    (finding) => finding.chapterId === studio.activeChapterId && studio.groups[finding.group],
  );
  return (
    <div className="workspace">
      <nav className="navigator" aria-label="Chapters">
        {project.acts.map((act) => (
          <section key={act.id}>
            <h2>{act.title}</h2>
            {act.chapterIds.map((id) => {
              const chapter = project.chapters.find((item) => item.id === id);
              if (!chapter) return null;
              const tag = project.colorTags.find((item) => item.id === chapter.colorTagId);
              return (
                <button
                  key={id}
                  className={id === studio.activeChapterId ? "nav-item active" : "nav-item"}
                  onClick={() => {
                    studio.selectChapter(id);
                    document.getElementById(`chapter-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ x: event.clientX, y: event.clientY, chapterId: id, title: chapter.title });
                  }}
                >
                  <span className="tag-splash nav-splash" style={{ background: tag?.hex ?? "transparent" }} title={tag?.name ?? "No tag"} />
                  <span>{chapter.title}</span>
                </button>
              );
            })}
          </section>
        ))}
      </nav>
      <div className="page-scroll">
        <article className="paper">
          {order.map((id) => {
            const chapter = project.chapters.find((item) => item.id === id);
            if (!chapter) return null;
            const prose = studio.texts[id] ?? "";
            return (
              <section key={id} id={`chapter-${id}`} className="chapter-block">
                <header className="chapter-head">
                  <h2>{chapter.title}</h2>
                  <span>{wordCount(prose).toLocaleString()} words</span>
                </header>
                {studio.activeChapterId === id ? (
                  <ChapterEditor
                    prose={prose}
                    findings={activeFindings}
                    onChange={(next) => studio.updateText(id, next)}
                    onFocus={() => studio.selectChapter(id)}
                  />
                ) : (
                  <button className="prose-button" onClick={() => studio.selectChapter(id)}>
                    <ProsePreview prose={prose} />
                  </button>
                )}
              </section>
            );
          })}
        </article>
      </div>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={[
            {
              label: "Delete chapter",
              onSelect: () => {
                if (window.confirm(`Delete ${menu.title}?`)) studio.deleteChapter(menu.chapterId);
              },
            },
          ]}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function ChapterEditor({
  prose,
  findings,
  onChange,
  onFocus,
}: {
  prose: string;
  findings: Finding[];
  onChange: (prose: string) => void;
  onFocus: () => void;
}) {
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
      findingHighlight,
    ],
    content: proseToDoc(prose),
    editorProps: { attributes: { class: "writing-surface", spellcheck: "true" } },
    onFocus,
    onUpdate: ({ editor: current }) => onChange(docToProse(current.getJSON() as EditorDoc)),
  });
  useEffect(() => {
    if (!editor) return;
    const excerpts = findings.map((finding) => highlightNeedle(finding)).filter((excerpt) => excerpt.length > 1);
    editor.view.dispatch(editor.state.tr.setMeta(findingKey, excerpts));
  }, [editor, findings]);
  if (!editor) return null;
  return (
    <div>
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

function EditorToolbar({ editor }: { editor: Editor }) {
  return (
    <div className="editor-toolbar">
      <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} aria-label="Bold">
        Bold
      </button>
      <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} aria-label="Italic">
        Italic
      </button>
      <button type="button" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        Scene break
      </button>
    </div>
  );
}

function ProsePreview({ prose }: { prose: string }) {
  const blocks = parseProse(prose);
  if (blocks.length === 0) return <p className="empty-prose">Click to start this chapter.</p>;
  return (
    <div className="prose-preview">
      {blocks.map((block, index) => {
        if (block.type === "scene") return <p key={index} className="scene">* * *</p>;
        if (block.type === "quote") return <blockquote key={index}>{serializeInlines(block.inlines)}</blockquote>;
        return <p key={index}>{serializeInlines(block.inlines)}</p>;
      })}
    </div>
  );
}

function decorationsFor(doc: { descendants: (callback: (node: { isText: boolean; text?: string }, pos: number) => void) => void }, excerpts: string[]): DecorationSet {
  const pieces: { from: number; text: string }[] = [];
  doc.descendants((node, pos) => {
    if (node.isText && node.text) pieces.push({ from: pos, text: node.text });
  });
  const full = pieces.map((piece) => piece.text).join("");
  const decorations: Decoration[] = [];
  for (const excerpt of excerpts) {
    const at = full.indexOf(excerpt);
    if (at < 0) continue;
    const end = at + excerpt.length;
    let cursor = 0;
    for (const piece of pieces) {
      const pieceEnd = cursor + piece.text.length;
      const start = Math.max(at, cursor);
      const stop = Math.min(end, pieceEnd);
      if (start < stop) {
        decorations.push(
          Decoration.inline(piece.from + (start - cursor), piece.from + (stop - cursor), { class: "finding-mark" }),
        );
      }
      cursor = pieceEnd;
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
