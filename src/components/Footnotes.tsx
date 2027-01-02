import { t, tx } from "../i18n";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { useLayoutEffect, useRef } from "react";
import { bareText, inlinesText, noteInlines } from "../model/markdown";
import { useAppearance } from "../state/appearance";
import { isSource } from "./editorText";
import { useDismiss } from "./useDismiss";

/** A chapter's footnotes: the list under its text, and the card that opens on a number. */

type Placed = { pos: number; text: string };

function placed(editor: Editor): Placed[] {
  const found: Placed[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "footnote") found.push({ pos, text: String(node.attrs.text ?? "") });
  });
  return found;
}

function write(editor: Editor, pos: number, text: string): void {
  if (editor.state.doc.nodeAt(pos)?.type.name !== "footnote") return;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { text: text.replace(/\s*\n\s*/g, " ") }));
}

function remove(editor: Editor, pos: number): void {
  if (editor.state.doc.nodeAt(pos)?.type.name !== "footnote") return;
  const tr = editor.state.tr.delete(pos, pos + 1);
  editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, pos)));
}

/** Puts a new footnote at the cursor, after any selected words. Its place, or null where the Markdown itself is on show and it is written there. */
export function insertFootnote(editor: Editor): number | null {
  const { state, view } = editor;
  const { to } = state.selection;
  if (isSource(editor.schema)) {
    const tr = state.tr.insertText("^[]", to);
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, to + 2)).scrollIntoView());
    view.focus();
    return null;
  }
  if (!state.doc.resolve(to).parent.isTextblock) return null;
  const tr = state.tr.insert(to, state.schema.nodes.footnote.create({ text: "" }));
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, to + 1)).scrollIntoView());
  return to;
}

function NoteField({ editor, note, number, focus, onDone }: { editor: Editor; note: Placed; number: number; focus?: boolean; onDone?: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [note.text]);
  useLayoutEffect(() => {
    if (focus) field.current?.focus();
  }, [focus]);
  return (
    <textarea
      ref={field}
      rows={1}
      aria-label={t("Footnote {number}", { number })}
      placeholder={t("Write the footnote")}
      value={note.text}
      onChange={(event) => write(editor, note.pos, event.target.value)}
      onKeyDown={(event) => {
        const box = event.currentTarget;
        const command = event.ctrlKey || event.metaKey;
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          if (onDone) onDone();
          else editor.chain().focus().setTextSelection(note.pos + 1).run();
        } else if (command && event.key.toLowerCase() === "z") {
          // The words are in the chapter, so its own undo takes them back.
          event.preventDefault();
          if (event.shiftKey) editor.commands.redo();
          else editor.commands.undo();
        } else if (command && event.key.toLowerCase() === "i") {
          event.preventDefault();
          const [from, to] = [box.selectionStart, box.selectionEnd];
          write(editor, note.pos, `${note.text.slice(0, from)}*${note.text.slice(from, to)}*${note.text.slice(to)}`);
          requestAnimationFrame(() => box.setSelectionRange(from + 1, to + 1));
        }
      }}
    />
  );
}

/** The footnotes of the chapter being written, to read and change in place. */
export function FootnoteSection({ editor }: { editor: Editor }) {
  const { footnotes } = useAppearance();
  const notes = useEditorState({ editor, selector: ({ editor: page }) => (page.isDestroyed ? [] : placed(page)) });
  if (!footnotes || !notes.length || isSource(editor.schema)) return null;
  return (
    <section className="footnotes" aria-label={t("Footnotes")}>
      {notes.map((note, index) => (
        <div key={index} className="footnote-row">
          <button type="button" className="footnote-number" title={t("Go to it in the text")} aria-label={t("Go to Footnote {index} in the Text", { index: index + 1 })} onClick={() => editor.chain().focus().setTextSelection(note.pos + 1).scrollIntoView().run()}>
            {index + 1}
          </button>
          <NoteField editor={editor} note={note} number={index + 1} />
          <button type="button" className="ghost small footnote-delete" aria-label={t("Delete Footnote {index}", { index: index + 1 })} onClick={() => remove(editor, note.pos)}>
            {t("Delete")}
          </button>
        </div>
      ))}
    </section>
  );
}

/** The same list under a chapter that is not open. */
export function FootnoteList({ notes }: { notes: string[] }) {
  const { footnotes, showMarkdown } = useAppearance();
  if (!footnotes || showMarkdown || !notes.length) return null;
  return (
    <div className="footnotes">
      {notes.map((note, index) => (
        <div key={index} className="footnote-row">
          <span className="footnote-number">{index + 1}</span>
          <span className="footnote-text">{bareText(inlinesText(noteInlines(note)))}</span>
        </div>
      ))}
    </div>
  );
}

/** Beside a footnote's number: its words. One closed with nothing in it is taken out again. */
export function FootnoteCard({ editor, pos, onClose }: { editor: Editor; pos: number; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const notes = useEditorState({ editor, selector: ({ editor: page }) => (page.isDestroyed ? [] : placed(page)) });
  const index = notes.findIndex((note) => note.pos === pos);
  const note = notes[index];
  const close = (back: boolean) => {
    const text = editor.state.doc.nodeAt(pos)?.attrs.text as string | undefined;
    if (text !== undefined && !text.trim()) remove(editor, pos);
    if (back) editor.chain().focus().setTextSelection(Math.min(text?.trim() ? pos + 1 : pos, editor.state.doc.content.size)).run();
    onClose();
  };
  useDismiss(true, () => close(!!card.current?.contains(document.activeElement)), card);
  if (!note) return null;
  const rect = editor.view.coordsAtPos(pos);
  const below = rect.bottom + 190 < window.innerHeight;
  return (
    <div ref={card} className="note-card footnote-card" role="dialog" aria-label={t("Footnote {index}", { index: index + 1 })} style={{ left: Math.min(Math.max(12, rect.left - 20), window.innerWidth - 332), ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }) }}>
      <span className="note-kind">{tx("Footnote {index}", { index: index + 1 })}</span>
      <NoteField editor={editor} note={note} number={index + 1} focus onDone={() => close(true)} />
      <span className="row">
        <button type="button" className="ghost small" onClick={() => close(true)}>
          {t("Done")}
        </button>
        <button
          type="button"
          className="ghost small"
          onClick={() => {
            remove(editor, pos);
            editor.commands.focus();
            onClose();
          }}
        >
          {t("Delete")}
        </button>
      </span>
    </div>
  );
}
