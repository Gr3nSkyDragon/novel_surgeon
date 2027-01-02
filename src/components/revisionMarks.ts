import { t } from "../i18n";
import { Extension, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { shownText } from "../model/markdown";
import type { Mark } from "../model/revisions";
import { blockText, docBlocks } from "./editorText";

/**
 * What the revision passes changed, in each pass's color (see model/revisions).
 * Drawn over the page, never part of the text. Words that went are written by
 * the style sheet, not put in the page, so notes still find their places.
 */
export type ShownMark = Mark & { color: string };

const marksKey = new PluginKey<DecorationSet>("revisionMarks");

export const revisionMarks = Extension.create({
  name: "revisionMarks",
  addProseMirrorPlugins: () => [
    new Plugin({
      key: marksKey,
      state: {
        init: () => DecorationSet.empty,
        apply(transaction, old) {
          const marks = transaction.getMeta(marksKey) as { marks: ShownMark[]; current: string | null } | undefined;
          return marks ? decorate(transaction.doc, marks.marks, marks.current) : old.map(transaction.mapping, transaction.doc);
        },
      },
      props: { decorations: (state) => marksKey.getState(state) },
    }),
  ],
});

export function setRevisionMarks(editor: Editor, marks: ShownMark[], current: string | null): void {
  if (editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(marksKey, { marks, current }).setMeta("addToHistory", false).setMeta("preventUpdate", true));
}

export const markClasses = (base: string, on: boolean) => (on ? `rev-mark ${base} rev-current` : `rev-mark ${base}`);

export function goneElement(mark: ShownMark, on: boolean): HTMLElement {
  const element = document.createElement(mark.whole ? "div" : "span");
  element.className = markClasses(mark.whole ? "rev-gone rev-gone-block" : "rev-gone", on);
  element.style.setProperty("--pass", mark.color);
  element.contentEditable = "false";
  element.dataset.mark = mark.id;
  element.dataset.gone = goneText(mark);
  return element;
}

/** What went, for showing: a scene break has no words of its own. */
export const goneText = (mark: Mark): string => (mark.was?.type === "scene" ? "* * *" : mark.was?.type === "picture" ? t("Picture") : mark.gone.map(shownText).join(""));

function decorate(doc: PmNode, marks: ShownMark[], current: string | null): DecorationSet {
  if (!marks.length) return DecorationSet.empty;
  const blocks = docBlocks(doc);
  const out: Decoration[] = [];
  marks.forEach((mark, index) => {
    const on = mark.id === current;
    const block = blocks[mark.block];
    if (mark.whole === "gone") {
      out.push(Decoration.widget(block ? block.pos : doc.content.size, () => goneElement(mark, on), { side: -1000 + index, key: `gone:${mark.id}:${mark.color}:${on}`, ignoreSelection: true }));
      return;
    }
    if (!block) return;
    const attributes = { style: `--pass: ${mark.color}`, "data-mark": mark.id };
    const words = blockText(doc, mark.block, blocks);
    if (block.node.type.name === "horizontalRule" || block.node.type.name === "picture" || !words) {
      out.push(Decoration.node(block.pos, block.pos + block.node.nodeSize, { ...attributes, class: markClasses("rev-new", on) }));
      return;
    }
    const from = words.posAt(mark.at);
    if (mark.gone.length) out.push(Decoration.widget(from, () => goneElement(mark, on), { side: -1, key: `gone:${mark.id}:${mark.color}:${on}`, ignoreSelection: true }));
    // Typing on at the end of a change is more of the same change.
    if (mark.length) out.push(Decoration.inline(from, words.posAt(mark.at + mark.length), { ...attributes, class: markClasses("rev-new", on) }, { inclusiveEnd: true }));
  });
  return DecorationSet.create(doc, out);
}
